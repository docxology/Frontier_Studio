// W-06: warps, doors and interiors. The starter has a meadow with a door and a hut behind it.
// Each map keeps its own exploration; walking onto a warp tile (and only walking) switches maps.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cueForEvent } from '../src/audio/mapping.ts';
import { validateMap } from '../src/content/map.ts';
import { type Project, validateProject } from '../src/content/project.ts';
import { checkWarpShapes } from '../src/content/warps.ts';
import { hasRoofs } from '../src/render/atmosphere.ts';
import { type Frame, createFrame } from '../src/render/frame.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { describeEvent } from '../src/sim/events.ts';
import { GENERATED, mapsOf, switchMap } from '../src/sim/maps.ts';
import { digest, replay, restart } from '../src/sim/replay.ts';
import { loadGame, saveGame, SAVE_FORMAT } from '../src/sim/save.ts';
import { IDLE, type GameState, type Intent, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { worldDigest } from '../src/sim/worldsave.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import type { ExplorationField } from '../src/world/exploration.ts';
import { kindAt, solidAt } from '../src/world/map.ts';
import { isWalkStep, warpAt } from '../src/world/warps.ts';
import { bootFromDisk, coreStarter, readProject } from './support/project.ts';
import { migrateSave } from '../src/runtime/storage.ts';

const DT = 1 / 60;
const run = (state: GameState, steps: number, intent: Intent = IDLE): void => {
  for (let i = 0; i < steps; i++) step(state, intent, DT);
};
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);
const at = (state: GameState, x: number, y: number, angle = 0): void => void Object.assign(state.player, { x, y, angle });
/** How much of a map has been seen: the sum of its exploration. */
const explored = (field: ExplorationField): number => field.values.reduce((a, b) => a + b, 0);
const tileOf = (state: GameState): string => `${Math.floor(state.player.x)},${Math.floor(state.player.y)}`;
const NORTH = { ...IDLE, axisY: -1 };
const SOUTH = { ...IDLE, axisY: 1 };

/** Walk with `intent` until the current map changes or `limit` steps pass. */
function walkUntilSwitch(state: GameState, intent: Intent, limit = 120): void {
  const was = state.world.current;
  for (let i = 0; i < limit && state.world.current === was; i++) step(state, intent, DT);
}

/** Standing just south of the meadow's door, facing north; the door is at (21, 5). */
const atMeadowDoor = (): GameState => {
  const { state } = bootFromDisk();
  at(state, 21.5, 6.5, -Math.PI / 2);
  return state;
};

test('the starter has a meadow and a hut, then the maps of the rest of the game, and the game begins on the meadow', () => {
  const { state, project } = bootFromDisk();
  const maps = ['meadow', 'hut', 'reedway', 'lanternford', 'cinderstair', 'glasswell'];
  assert.deepEqual(project.world, { maps, start: { map: 'meadow', x: 10, y: 18 } });
  assert.deepEqual(Object.keys(state.world.maps), maps);
  assert.equal(state.world.current, 'meadow');
  assert.equal(state.world.start, 'meadow');
  assert.deepEqual(mapsOf(state.map).map(m => m.name), maps);
  // The top-level fields are the current map's own objects, so everything that reads them keeps working.
  const slot = state.world.maps.meadow!;
  assert.ok(slot.map === state.map && slot.field === state.field && slot.entities === state.entities && slot.watch === state.watch && slot.litBeacons === state.litBeacons && slot.story === state.story);
  const hut = state.world.maps.hut!;
  assert.equal(hut.map.width, 16);
  assert.ok(hasRoofs(hut.map), 'the hut has roofed floor kinds, so first person draws a ceiling');
  assert.deepEqual([hut.map.entities?.map(e => e.id)], [['hearth-note']]);
  assert.equal(kindAt(state.map, 21, 5).key, 'door');
  assert.equal(solidAt(state.map, 21, 5), false);
  assert.equal(kindAt(hut.map, 7, 10).key, 'door');
  assert.equal(kindAt(hut.map, 7, 7).key, 'floor');
});

test('warpAt finds the warp on a tile, and a walk is a step to a neighbouring tile', () => {
  const { state } = bootFromDisk();
  assert.deepEqual(warpAt(state.map.warps, 21, 5), { x: 21, y: 5, to: { map: 'hut', x: 7, y: 9, facing: 'north' } });
  assert.equal(warpAt(state.map.warps, 21, 6), null);
  assert.equal(warpAt(undefined, 0, 0), null);
  assert.equal(isWalkStep(21, 6, 21, 5), true);
  assert.equal(isWalkStep(20, 6, 21, 5), true, 'diagonal');
  assert.equal(isWalkStep(10, 18, 21, 5), false, 'carried, not walked');
});

test('walking through the door and back keeps each map\'s exploration, and places the player where the warps say', () => {
  const state = atMeadowDoor();
  const meadowField = state.field;
  run(state, 30); // look at the meadow for half a second
  drain(state);
  walkUntilSwitch(state, NORTH);
  const meadowSeen = explored(state.world.maps.meadow!.field);
  assert.ok(meadowSeen > 0);
  const meadowValues = Float64Array.from(state.world.maps.meadow!.field.values);
  assert.equal(state.world.current, 'hut');
  assert.equal(state.map.width, 16, 'the state now reads the hut');
  assert.equal(tileOf(state), '7,9');
  assert.ok(Math.abs(state.player.angle + Math.PI / 2) < 1e-9, 'facing north');
  assert.ok(state.field === state.world.maps.hut!.field && state.field !== meadowField);
  assert.equal(explored(state.field), 0, 'the hut has not been seen yet');
  run(state, 120);
  const hutSeen = explored(state.field);
  assert.ok(hutSeen > 0, 'standing in the hut explores the hut');
  assert.deepEqual(Array.from(meadowField.values), Array.from(meadowValues), 'the meadow kept what it had while the player was inside');

  // Walk south out through the hut's door: back on the meadow, below its door, facing south.
  walkUntilSwitch(state, SOUTH);
  assert.equal(state.world.current, 'meadow');
  assert.equal(tileOf(state), '21,6');
  assert.ok(Math.abs(state.player.angle - Math.PI / 2) < 1e-9, 'facing south');
  assert.ok(state.field === meadowField && state.map === state.world.maps.meadow!.map);
  assert.equal(explored(state.field), meadowSeen);
  assert.ok(explored(state.world.maps.hut!.field) >= hutSeen, 'the hut keeps its own');
});

test('arriving on a warp does not set it off; walking onto it later does', () => {
  const state = atMeadowDoor();
  walkUntilSwitch(state, NORTH);
  assert.equal(tileOf(state), '7,9');
  // The hut's own door is the tile south of the arrival: standing still, and being placed, change nothing.
  run(state, 240);
  assert.equal(state.world.current, 'hut');
  // A player placed by the script step onto a warp tile (not a walk) does not warp either.
  at(state, 7.5, 5.5);
  run(state, 5);
  at(state, 7.5, 10.5);
  run(state, 5);
  assert.equal(state.world.current, 'hut', 'carried onto the door tile, not walked');
  // Stepping off and walking back on does.
  at(state, 7.5, 9.5);
  run(state, 2);
  walkUntilSwitch(state, SOUTH);
  assert.equal(state.world.current, 'meadow');
  assert.equal(tileOf(state), '21,6');
  run(state, 240);
  assert.equal(state.world.current, 'meadow', 'and arriving back does not send the player in again');
});

test('the events come in order: the tile, leaving, arriving', () => {
  const state = atMeadowDoor();
  drain(state);
  walkUntilSwitch(state, NORTH);
  const all = drain(state);
  assert.deepEqual(all.filter(e => e.type !== 'stage-reached').map(e => e.type).slice(-3), ['tile-entered', 'map-left', 'map-entered']);
  const left = all.find(e => e.type === 'map-left')!;
  const entered = all.find(e => e.type === 'map-entered')!;
  assert.deepEqual(left, { type: 'map-left', map: 'meadow', to: 'hut' });
  assert.deepEqual(entered, { type: 'map-entered', map: 'hut', from: 'meadow', x: 7, y: 9, region: 0 });
  assert.deepEqual(all.filter(e => e.type === 'tile-entered').at(-1), { type: 'tile-entered', x: 21, y: 5 });
  assert.match(describeEvent(left), /left map 'meadow' for 'hut'/);
  assert.match(describeEvent(entered), /entered map 'hut' from 'meadow' at 7,9/);
  // Music follows the region of the new map: the arrival is announced like a new region (src/audio/engine.ts starts that region's tune), leaving is silent.
  assert.equal(cueForEvent(entered), 'region-enter');
  assert.equal(cueForEvent(left), null);
});

test('the hut has its own sign, and it is read with the hut\'s story', () => {
  const state = atMeadowDoor();
  walkUntilSwitch(state, NORTH);
  assert.deepEqual(state.entities.map(e => e.id), ['hearth-note']);
  assert.equal(state.world.maps.meadow!.entities.some(e => e.id === 'keeper'), true, 'the meadow keeps its own people');
  at(state, 8.5, 7.5, -Math.PI / 2); // under the sign at (8, 6), facing it
  drain(state);
  step(state, { ...IDLE, interact: true }, DT);
  const said = drain(state).flatMap(e => (e.type === 'dialogue-requested' ? [e] : []));
  assert.equal(said.length, 1);
  assert.match(said[0]!.pages[0]!, /Trim the wick short/);
});

test('both views draw the hut, and first person puts a ceiling over its roofed floor', () => {
  const state = atMeadowDoor();
  walkUntilSwitch(state, NORTH);
  state.field.values.fill(1);
  at(state, 7.5, 7.5, -Math.PI / 2);
  const top = createFrame(240, 160);
  drawTopDown(state, top);
  state.view = 'firstperson';
  const first = createFrame(160, 100);
  drawFirstPerson(state, first);
  const outside = atMeadowDoor();
  outside.view = 'firstperson';
  outside.field.values.fill(1);
  const sky = createFrame(160, 100);
  drawFirstPerson(outside, sky);
  const rows = (f: Frame, y: number) => Array.from(f.data.subarray(y * f.width * 4, (y + 1) * f.width * 4));
  assert.notDeepEqual(rows(first, 5), rows(sky, 5), 'above the horizon the hut shows a ceiling where the meadow shows sky');
});

// ---- Scripts ----------------------------------------------------------------------------------

function withEvents(events: unknown[]): GameState {
  const { stored, maps } = readProject();
  const project = structuredClone(stored) as Record<string, any>;
  project.events = [...project.events, ...events];
  return bootProject(project, { maps: structuredClone(maps) }).state;
}

test('a script\'s warp step can take the player to another map, and the script goes on there', () => {
  const state = withEvents([{ id: 'go-in', trigger: { kind: 'enter', x: 12, y: 18 }, steps: [{ do: 'warp', x: 8, y: 8, map: 'hut', facing: 'west' }, { do: 'say', pages: ['It is warmer in here.'] }, { do: 'set', flag: 'met-keeper' }] }]);
  drain(state);
  at(state, 11.5, 18.5);
  run(state, 1);
  walkUntilSwitch(state, { ...IDLE, axisX: 1 }, 60);
  const events = drain(state);
  assert.equal(state.world.current, 'hut');
  assert.equal(tileOf(state), '8,8');
  assert.ok(Math.abs(state.player.angle - Math.PI) < 1e-9, 'facing west');
  assert.deepEqual(events.filter(e => e.type.startsWith('map-')).map(e => e.type), ['map-left', 'map-entered']);
  // The script is still running: it waits for the box, and the box is asked for from the new map.
  const said = events.filter(e => e.type === 'dialogue-requested');
  assert.equal(said.length, 1);
  run(state, 30);
  assert.equal(state.progress.flags['met-keeper'], 0, 'waiting');
  step(state, { ...IDLE, confirm: true }, DT);
  assert.equal(state.progress.flags['met-keeper'], 1, 'the script finished after the warp');
  assert.equal(state.progress.runner.script, null);
  assert.equal(state.world.current, 'hut');
  // And a same-map warp is still only a move.
  const plain = withEvents([{ id: 'hop', trigger: { kind: 'enter', x: 12, y: 18 }, steps: [{ do: 'warp', x: 30, y: 18, map: 'meadow' }] }]);
  at(plain, 11.5, 18.5);
  for (let i = 0; i < 60 && plain.player.x < 25; i++) step(plain, { ...IDLE, axisX: 1 }, DT);
  assert.equal(plain.world.current, 'meadow');
  assert.equal(tileOf(plain), '30,18');
  assert.deepEqual(drain(plain).filter(e => e.type.startsWith('map-')), []);
});

test('switchMap refuses a map the game does not have and a tile outside the map', () => {
  const { state } = bootFromDisk();
  assert.throws(() => switchMap(state, 'attic', 1, 1), /no map 'attic'.*meadow, hut/);
  assert.throws(() => switchMap(state, 'hut', 16, 3), /outside map 'hut', which is 16 by 16/);
  assert.equal(state.world.current, 'meadow');
  assert.deepEqual(drain(state), [], 'a refusal raises nothing');
});

// ---- Saving ---------------------------------------------------------------------------------------

/** A save round-trips through JSON, as it does in storage. */
const viaJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

test('saving on the second map and loading restores both maps and the current one', () => {
  const { state, project } = bootFromDisk();
  run(state, 90); // the meadow explored from the start
  at(state, 21.5, 6.5, -Math.PI / 2);
  walkUntilSwitch(state, NORTH);
  const meadowValues = Array.from(state.world.maps.meadow!.field.values);
  run(state, 60);
  state.litBeacons.add(3 * state.map.width + 3); // a beacon cell in the hut, only to see it come back
  const hut = state.world.maps.hut!;
  hut.entities[0]!.facing = 1;
  const data = saveGame(state, project) as unknown as Record<string, any>;
  assert.equal(data.format, SAVE_FORMAT, 'the save format is unchanged: the new fields are optional');
  assert.equal(data.map, 'hut');
  assert.deepEqual(Object.keys(data.maps), ['meadow']);
  assert.equal(data.width, 16);

  const back = loadGame(viaJson(data), project, state.map);
  assert.equal(back.world.current, 'hut');
  assert.equal(back.map.width, 16);
  assert.ok(back.field === back.world.maps.hut!.field && back.map === back.world.maps.hut!.map && back.entities === back.world.maps.hut!.entities);
  assert.deepEqual(back.litBeacons, state.litBeacons);
  assert.equal(back.entities[0]!.facing, 1);
  const close = (a: ArrayLike<number>, b: ArrayLike<number>) => Array.from(a).every((v, i) => Math.abs(v - b[i]!) <= 1 / 255);
  assert.ok(close(back.world.maps.hut!.field.values, state.field.values), 'the hut field');
  assert.ok(close(back.world.maps.meadow!.field.values, meadowValues), 'the meadow field');
  assert.ok(explored(back.world.maps.meadow!.field) > 0);
  assert.equal(tileOf(back), tileOf(state));
  // Given the hut's map or the meadow's, it is the same game.
  const again = loadGame(viaJson(data), project, back.world.maps.meadow!.map);
  assert.equal(again.world.current, 'hut');
  // Play goes on from the loaded game: out the door and back into the meadow with what was saved.
  walkUntilSwitch(back, SOUTH);
  assert.equal(back.world.current, 'meadow');
  assert.ok(close(back.field.values, meadowValues));
  // Saved again from the meadow, the hut is the other map, and the current one is not written twice.
  const second = saveGame(back, project);
  assert.equal(second.map, 'meadow');
  assert.deepEqual(Object.keys(second.maps ?? {}), ['hut']);
});

test('a save made before warps loads as the start map\'s state', () => {
  const { state, project } = bootFromDisk();
  run(state, 60);
  const data = viaJson(saveGame(state, project)) as Record<string, any>;
  assert.equal('map' in data || 'maps' in data, true, 'a two-map project writes the current map');
  delete data.map;
  delete data.maps;
  const old = loadGame(migrateSave(data), project, state.map);
  assert.equal(old.world.current, 'meadow');
  assert.equal(explored(old.field) > 0, true);
  assert.equal(explored(old.world.maps.hut!.field), 0);
  // An old save is also the start map's when the game being played has since gone inside.
  at(state, 21.5, 6.5, -Math.PI / 2);
  walkUntilSwitch(state, NORTH);
  assert.equal(loadGame(data, project, state.map).world.current, 'meadow');
});

test('a save that does not fit the maps is refused with the reasons', () => {
  const { state, project } = bootFromDisk();
  const data = viaJson(saveGame(state, project)) as Record<string, any>;
  assert.throws(() => loadGame({ ...data, map: 'attic' }, project, state.map), /map 'attic', which this game does not have/);
  assert.throws(() => loadGame({ ...data, maps: { hut: { width: 3, height: 3, litBeacons: [], entities: [], field: '' } } }, project, state.map), /maps\.hut is for a map of 3 by 3 tiles/);
  assert.throws(() => loadGame({ ...data, maps: { meadow: {} } }, project, state.map), /maps\.meadow names a map that is not one of the other maps/);
  assert.throws(() => loadGame({ ...data, maps: { hut: { width: 16, height: 16, litBeacons: [999], entities: [{ id: 'ghost', x: 1, y: 1, facing: 0 }], field: '!' } } }, project, state.map), /not valid base64[\s\S]*litBeacons must list cell indices inside the map[\s\S]*names 'ghost'/);
});

// ---- Restart and the digest -------------------------------------------------------------------------

test('restart from inside the hut puts the game back on the meadow, every map fresh', () => {
  const { state, project } = bootFromDisk();
  const goes = state;
  at(goes, 21.5, 6.5, -Math.PI / 2);
  walkUntilSwitch(goes, NORTH);
  run(goes, 60);
  walkUntilSwitch(goes, SOUTH);
  walkUntilSwitch(goes, NORTH);
  run(goes, 30);
  restart(goes, project);
  assert.equal(goes.world.current, 'meadow');
  assert.ok(goes.field === goes.world.maps.meadow!.field && goes.map === goes.world.maps.meadow!.map);
  assert.equal(explored(goes.field), 0);
  assert.equal(explored(goes.world.maps.hut!.field), 0);
  assert.equal(digest(goes), digest(bootFromDisk().state));
});

test('the digest is as it was for a game that stays on its start map, and differs once another map has been touched', () => {
  const { state } = bootFromDisk();
  run(state, 200, { ...IDLE, axisX: 1 });
  assert.equal(worldDigest(state), '');
  const before = digest(state);
  const moved = bootFromDisk().state;
  run(moved, 200, { ...IDLE, axisX: 1 });
  assert.equal(digest(moved), before, 'a map nobody visited adds nothing');
  at(state, 21.5, 6.5, -Math.PI / 2);
  walkUntilSwitch(state, NORTH);
  assert.match(worldDigest(state), /^at:hut;m:meadow:/);
  walkUntilSwitch(state, SOUTH);
  assert.match(worldDigest(state), /^m:hut:/, 'back on the start map, the hut that was visited still counts');
  const first = digest(state);
  assert.equal(digest(state), first);
  // The committed recording never leaves the start map, so its digest is the one stored with it (tests/replay.test.ts); here, the same through replay.
  const { stored, maps } = readProject();
  const recording = JSON.parse(readFileSync(new URL('../projects/starter/recordings/walk.json', import.meta.url), 'utf8'));
  assert.equal(replay(stored as Project, recording, maps).digest, recording.digest);
});

test('a project of one map is unchanged: one slot, no new save fields, no extra digest', () => {
  const { stored, maps } = coreStarter();
  const project = structuredClone(stored) as Record<string, any>;
  project.world.maps = ['meadow'];
  const meadow = structuredClone(maps.meadow) as Record<string, any>;
  delete meadow.warps; // the door has nowhere to lead in a project of one map
  const { state } = bootProject(project, { maps: { meadow } });
  assert.deepEqual(Object.keys(state.world.maps), ['meadow']);
  run(state, 30);
  const data = saveGame(state, project as Project) as unknown as Record<string, unknown>;
  assert.equal('map' in data, false);
  assert.equal('maps' in data, false);
  assert.equal(worldDigest(state), '');
  // A generated world is one map too.
  const generated = bootProject({ ...stored, world: { generator: 'sample', seed: 9, width: 40, height: 24, regions: [{ name: 'Fernreach', hue: 128 }] }, tasks: undefined, events: undefined, start: undefined, encounters: undefined }).state;
  assert.deepEqual(Object.keys(generated.world.maps), [GENERATED]);
  assert.equal(generated.world.current, GENERATED);
});

// ---- Validation --------------------------------------------------------------------------------------------

function problems(patch: (project: Record<string, any>, maps: Record<string, any>) => void): string[] {
  const { stored, maps } = readProject();
  const project = structuredClone(stored) as Record<string, any>;
  const files = structuredClone(maps) as Record<string, any>;
  patch(project, files);
  return validateProject(project, generatorNames(), files).map(p => `${p.path}: ${p.message}`);
}

test('the starter validates, warps included', () => {
  assert.deepEqual(problems(() => undefined), []);
});

test('a bad warp is reported with a path into the map file', () => {
  const warp = (m: Record<string, any>, i = 0) => m.meadow.warps[i];
  assert.deepEqual(problems((_p, m) => (warp(m).to.map = 'attic')), ["maps/meadow.json#warps[0].to.map: no map named 'attic' is listed in world.maps"]);
  assert.deepEqual(problems((_p, m) => (warp(m).to.x = 16)), ["maps/meadow.json#warps[0].to.x: column 16 is outside map 'hut', which is 16 wide"]);
  assert.deepEqual(problems((_p, m) => (warp(m).to.y = 40)), ["maps/meadow.json#warps[0].to.y: row 40 is outside map 'hut', which is 16 high"]);
  // The wall of the hut (rock) is not somewhere to arrive; nor is the tile of a warp the player cannot walk onto.
  assert.deepEqual(problems((_p, m) => ((warp(m).to.x = 1), (warp(m).to.y = 1))), ["maps/meadow.json#warps[0].to: (1, 1) in map 'hut' is blocked; the player could not stand there"]);
  assert.deepEqual(problems((_p, m) => ((warp(m).x = 20), (warp(m).y = 5))), ['maps/meadow.json#warps[0]: the tile (20, 5) is blocked, so the player could never step onto this warp']);
  // Shape problems come from the map file itself.
  assert.deepEqual(validateMap({ ...(readProject().maps.meadow as Record<string, unknown>), warps: [{ x: 21, y: 5 }] }, { kinds: 10 }).map(p => p.path), ['warps[0].to']);
  assert.deepEqual(validateMap({ ...(readProject().maps.meadow as Record<string, unknown>), warps: 5 }, { kinds: 10 }).map(p => p.path), ['warps']);
  const bad: string[] = [];
  checkWarpShapes([{ x: 99, y: 1, to: { map: 'Hut', x: -1, y: 'a', facing: 'up', extra: 1 }, more: 1 }, { x: 2, y: 2, to: { map: 'hut', x: 1, y: 1 } }, { x: 2, y: 2, to: { map: 'hut', x: 1, y: 1 } }, 7], 60, 36, (p, m) => bad.push(`${p}: ${m}`));
  assert.deepEqual(bad.map(b => b.split(':')[0]), ['warps[0].more', 'warps[0].x', 'warps[0].to.extra', 'warps[0].to.map', 'warps[0].to.x', 'warps[0].to.y', 'warps[0].to.facing', 'warps[2]', 'warps[3]']);
});

test('a warp to the same map is allowed, and the checks follow it', () => {
  assert.deepEqual(problems((_p, m) => (m.hut.warps[0].to = { map: 'hut', x: 6, y: 6, facing: 'east' })), []);
});

test('a listed map that nothing leads to is a warning, and a warp reaches it', async () => {
  const { warnings } = await import('../src/studio/problems.ts');
  const { stored, maps } = readProject();
  const without = structuredClone(maps) as Record<string, any>;
  delete without.meadow.warps;
  assert.deepEqual(warnings(stored as unknown as Project, without).filter(w => w.path === 'world.maps[1]').length, 1, 'with no warp the hut cannot be reached');
  assert.deepEqual(warnings(stored as unknown as Project, maps).filter(w => w.path === 'world.maps[1]'), [], 'with the door it can');
  // A script's warp step reaches it too.
  const viaScript = structuredClone(stored) as Record<string, any>;
  viaScript.events = [...viaScript.events, { id: 'go', trigger: { kind: 'start' }, steps: [{ do: 'warp', x: 7, y: 9, map: 'hut' }] }];
  assert.deepEqual(warnings(viaScript as Project, without).filter(w => w.path === 'world.maps[1]'), []);
});
