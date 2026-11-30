// The playtest's overlays and tools (S-09), on real frames and real games booted from the starter project.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bootFromDisk, gameFile, readProject } from './support/project.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { lineWidth } from '../src/render/text.ts';
import { record, restart, replay, REPLAY_DT, digest } from '../src/sim/replay.ts';
import { createGame, step } from '../src/sim/step.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { createEntity } from '../src/world/entities.ts';
import { kindAt, solidAt } from '../src/world/map.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { decodeMap, encodeMap } from '../src/content/map.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { drawOverlay, drawOverlays, heatDigits, OVERLAY_NAMES, sightCells, type OverlayName } from '../src/studio/playtest/overlays.ts';
import {
  bootCarrying, brushTiles, carryOver, checkRecordingText, checkTimeScale, clientToFrame, fillExploration, framePixelToTile, lineTiles, needsReboot,
  paintExploration, refusedWhileRecording, scaledSeconds, setAllBeacons, setBeacon, teleportTo,
} from '../src/studio/playtest/tools.ts';

const W = 240;
const H = 160;

/** A booted starter game with the player on an open tile, drawn top-down into a frame. */
function scene(): { state: GameState; base: Frame } {
  const { state } = bootFromDisk();
  const base = createFrame(W, H);
  drawTopDown(state, base);
  return { state, base };
}

const changed = (a: Frame, b: Frame): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const i = (y * a.width + x) * 4;
    if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) out.push([x, y]);
  }
  return out;
};
const copy = (f: Frame): Frame => ({ width: f.width, height: f.height, data: Uint8ClampedArray.from(f.data) });
const tileOf = (state: GameState, f: Frame, [x, y]: [number, number]) => framePixelToTile(state, f, x, y);

test('overlays that are off change nothing, and first person is left alone', () => {
  const { state, base } = scene();
  const f = copy(base);
  drawOverlays(f, state, new Set());
  assert.deepEqual(f.data, base.data);
  for (const name of OVERLAY_NAMES) {
    const fp = createFrame(160, 100);
    drawFirstPerson({ ...state, view: 'firstperson' }, fp);
    const before = copy(fp);
    assert.equal(drawOverlay(fp, { ...state, view: 'firstperson' }, name), false, `${name} draws nothing in first person`);
    assert.deepEqual(fp.data, before.data);
    assert.equal(drawOverlay(copy(base), state, name), true);
  }
});

test('overlays are not part of any golden frame', () => {
  const src = readFileSync(new URL('./golden/scenes.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /overlays|playtest/);
});

test('collision tints only solid tiles, and every solid tile on screen', () => {
  const { state, base } = scene();
  const f = copy(base);
  drawOverlay(f, state, 'collision');
  const px = changed(base, f);
  assert.ok(px.length > 0);
  for (const p of px) {
    const t = tileOf(state, f, p)!;
    assert.ok(t && solidAt(state.map, t.x, t.y), `pixel ${p} lies on a walkable tile`);
  }
  // Every solid tile whose middle is on screen has its middle pixel tinted.
  const hit = new Set(px.map(([x, y]) => `${x},${y}`));
  let checked = 0;
  for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) {
    const t = framePixelToTile(state, f, x, y);
    if (t && solidAt(state.map, t.x, t.y)) { assert.ok(hit.has(`${x},${y}`)); checked++; }
  }
  assert.ok(checked > 0);
});

test('the collision layer shows: a forced block and a forced walk-through are drawn on their own tiles', () => {
  const { state, base } = scene();
  const { map, player } = state;
  const tx = Math.floor(player.x) + 1;
  const ty = Math.floor(player.y);
  const cells = new Uint8Array(map.width * map.height);
  Object.assign(map, { collision: cells });
  const plain = copy(base);
  drawOverlay(plain, state, 'collision');
  cells[ty * map.width + tx] = 1;
  const forced = copy(base);
  drawOverlay(forced, state, 'collision');
  const diff = changed(plain, forced);
  assert.ok(diff.length > 0);
  for (const p of diff) assert.deepEqual(tileOf(state, forced, p), { x: tx, y: ty });
});

test('W-12: the collision and sight overlays draw ground levels and wall heights, once when both are on, and nothing on a map without them', () => {
  const { state, base } = scene();
  const { map, player } = state;
  const plain = copy(base);
  drawOverlay(plain, state, 'collision');
  const tx = Math.floor(player.x) + 1;
  const ty = Math.floor(player.y);
  const at = ty * map.width + tx;
  const heights = new Uint8Array(map.width * map.height);
  const levels = new Uint8Array(map.width * map.height);
  heights[at] = 8;
  levels[at - 1] = 2;
  Object.assign(map, { heights, levels });
  const marked = copy(base);
  drawOverlay(marked, state, 'collision');
  const diff = changed(plain, marked);
  assert.ok(diff.length > 0, 'a wall height and a level are drawn');
  const tiles = new Set(diff.map(p => { const t = tileOf(state, marked, p)!; return `${t.x},${t.y}`; }));
  assert.deepEqual([...tiles].sort(), [`${tx},${ty}`, `${tx - 1},${ty}`].sort(), 'only the two tiles that have a height are touched');
  const sight = copy(base);
  drawOverlay(sight, state, 'sight');
  const plainSight = copy(base);
  Object.assign(map, { heights: undefined, levels: undefined });
  drawOverlay(plainSight, state, 'sight');
  assert.ok(changed(plainSight, sight).length > 0, 'the sight overlay shows them too');
  Object.assign(map, { heights, levels });
  const both = copy(base);
  drawOverlays(both, state, new Set<OverlayName>(['collision', 'sight']));
  const collisionThenSight = copy(base);
  drawOverlay(collisionThenSight, state, 'collision');
  drawOverlay(collisionThenSight, state, 'sight');
  assert.notDeepEqual(both.data, collisionThenSight.data, 'the set draws the heights once, where the two in turn draw them twice');
});

test('the sight overlay tints exactly the tiles the step raises, and leaves the field alone', () => {
  const { state, base } = scene();
  const f = copy(base);
  const cache = state.field.sightCache;
  drawOverlay(f, state, 'sight');
  assert.equal(state.field.sightCache, cache, 'the field cache is not touched');
  const cells = new Set(sightCells(state));
  assert.ok(cells.size > 1);
  const px = changed(base, f);
  assert.ok(px.length > 0);
  for (const p of px) {
    const t = tileOf(state, f, p)!;
    assert.ok(cells.has(t.y * state.map.width + t.x), `pixel ${p} is outside the sight set`);
  }
  const touched = new Set(px.map(p => { const t = tileOf(state, f, p)!; return t.y * state.map.width + t.x; }));
  for (const c of cells) {
    const x = c % state.map.width;
    const y = Math.floor(c / state.map.width);
    const onScreen = Math.abs(x + 0.5 - state.player.x) < W / 32 - 1 && Math.abs(y + 0.5 - state.player.y) < H / 32 - 1;
    if (onScreen) assert.ok(touched.has(c), `sight tile ${x},${y} was not drawn`);
  }
});

test('exploration tints in-map tiles only, in heat order, with digits at 16 pixels a tile', () => {
  const { state, base } = scene();
  state.field.values.fill(0);
  const tx = Math.floor(state.player.x) + 2;
  const ty = Math.floor(state.player.y);
  state.field.values[ty * state.map.width + tx] = 0.5;
  const f = copy(base);
  drawOverlay(f, state, 'exploration');
  for (const p of changed(base, f)) assert.ok(tileOf(state, f, p), 'only tiles inside the map are tinted');
  assert.equal(heatDigits(0.5), '50');
  assert.equal(heatDigits(1), '99');
  assert.equal(heatDigits(0.074), '07');
  // The digits are the only difference between the 16 px and the 8 px picture inside the known tile.
  const small = copy(base);
  drawOverlay(small, state, 'exploration', { tilePx: 8 });
  assert.notDeepEqual(small.data, f.data);
});

test('entity ids and facing are drawn around each entity', () => {
  const { state, base } = scene();
  const tx = Math.floor(state.player.x) + 3;
  const ty = Math.floor(state.player.y) + 3;
  state.entities.length = 0;
  state.entities.push(createEntity({ id: 'beacon-keeper', kind: 'person', x: tx, y: ty, facing: 'east' }));
  const f = copy(base);
  drawOverlay(f, state, 'entities');
  const px = changed(base, f);
  assert.ok(px.length > 0);
  const left = state.player.x - W / 32;
  const top = state.player.y - H / 32;
  const x0 = Math.round((tx - left) * 16);
  const y0 = Math.round((ty - top) * 16);
  const chip = lineWidth('beacon-keep~') + 2;
  for (const [x, y] of px) {
    const inTile = x >= x0 && x < x0 + 16 + 12 && y >= y0 && y < y0 + 16; // the facing line may leave by the east edge
    const inLabel = x >= x0 - 1 && x < x0 + chip && y >= y0 - 12 && y < y0 - 1;
    assert.ok(inTile || inLabel, `pixel ${x},${y} is outside the entity's tile and label`);
  }
});

test('region borders and names: one region draws only its name; a name the font lacks does not throw', () => {
  const { state } = scene();
  state.map.regions.fill(0);
  const base = createFrame(W, H);
  drawTopDown(state, base);
  const f = copy(base);
  drawOverlay(f, state, 'regions');
  const name = state.map.regionTable[0]!.name;
  const px = changed(base, f);
  assert.ok(px.length > 0 && px.length <= (lineWidth(name) + 2) * 10, 'with one region only the label chip is drawn');
  const odd = { ...state, map: { ...state.map, regionTable: [{ ...state.map.regionTable[0]!, name: 'Café ☃' }, ...state.map.regionTable.slice(1)] } };
  assert.doesNotThrow(() => drawOverlay(copy(base), odd, 'regions'));
  // Several regions: borders appear, and only where a neighbour differs.
  const { state: multi, base: mbase } = scene();
  const g = copy(mbase);
  drawOverlay(g, multi, 'regions');
  assert.ok(changed(mbase, g).length > px.length - 1);
});

test('encounter zones tint only their tiles', () => {
  const { state, base } = scene();
  const { map } = state;
  const tx = Math.floor(state.player.x) + 2;
  const ty = Math.floor(state.player.y);
  const zones = new Uint8Array(map.width * map.height);
  zones[ty * map.width + tx] = 3;
  Object.assign(map, { encounters: zones });
  const f = copy(base);
  drawOverlay(f, state, 'encounters');
  const px = changed(base, f);
  assert.ok(px.length > 0);
  for (const p of px) assert.deepEqual(tileOf(state, f, p), { x: tx, y: ty });
  const none = copy(base);
  Object.assign(map, { encounters: undefined });
  drawOverlay(none, state, 'encounters');
  assert.deepEqual(none.data, base.data);
});

test('each overlay draws something different, and the set draws in a fixed order', () => {
  const { state, base } = scene();
  state.entities.push(createEntity({ id: 'a', kind: 'sign', x: Math.floor(state.player.x) + 1, y: Math.floor(state.player.y) + 1 }));
  const seen = new Set<string>();
  for (const name of OVERLAY_NAMES) {
    const f = copy(base);
    drawOverlay(f, state, name as OverlayName);
    seen.add(Buffer.from(f.data).toString('base64'));
  }
  assert.ok(seen.size >= 5);
  const a = copy(base);
  const b = copy(base);
  drawOverlays(a, state, new Set<OverlayName>(['sight', 'collision']));
  drawOverlays(b, state, new Set<OverlayName>(['collision', 'sight']));
  assert.deepEqual(a.data, b.data);
});

// ---- Tools ----

test('clicks map to tiles: the frame middle is the player, and the mapping matches what the view drew', () => {
  const { state } = scene();
  const rect = { left: 100, top: 50, width: 480, height: 320 };
  const frame = { width: W, height: H };
  assert.deepEqual(clientToFrame(rect, frame, 100 + 240, 50 + 160), { x: 120, y: 80 });
  assert.equal(clientToFrame(rect, frame, 99, 60), null);
  assert.equal(clientToFrame(rect, frame, 580, 60), null);
  assert.equal(clientToFrame({ ...rect, width: 0 }, frame, 100, 60), null);
  assert.deepEqual(framePixelToTile(state, frame, 120, 80), { x: Math.floor(state.player.x + 0.5 / 16), y: Math.floor(state.player.y + 0.5 / 16) });
  // One tile east is sixteen pixels east.
  const here = framePixelToTile(state, frame, 120, 80)!;
  const east = framePixelToTile(state, frame, 136, 80)!;
  assert.equal(east.x, here.x + 1);
  // Off the map is null.
  state.player.x = 0.5;
  state.player.y = 0.5;
  assert.deepEqual(framePixelToTile(state, frame, 0, 0), { x: 0, y: 0 }, 'at the map corner the camera stops, so the corner is the frame corner');
  const small = { ...state, map: { ...state.map, width: 4, height: 4 } };
  assert.equal(framePixelToTile(small, frame, 0, 0), null, 'a map smaller than the view is centred, and the area around it is off the map');
});

test('teleport lands in the middle of a walkable tile and refuses the rest', () => {
  const { state } = scene();
  const open = { x: Math.floor(state.map.spawn.x), y: Math.floor(state.map.spawn.y) };
  const angle = state.player.angle = 1.25;
  assert.deepEqual(teleportTo(state, open.x, open.y), { ok: true });
  assert.deepEqual([state.player.x, state.player.y, state.player.angle], [open.x + 0.5, open.y + 0.5, angle]);
  assert.equal(state.watch.tile, open.y * state.map.width + open.x);
  let wall: { x: number; y: number } | null = null;
  for (let y = 0; y < state.map.height && !wall; y++) for (let x = 0; x < state.map.width; x++) if (solidAt(state.map, x, y)) { wall = { x, y }; break; }
  const refused = teleportTo(state, wall!.x, wall!.y);
  assert.equal(refused.ok, false);
  assert.equal(teleportTo(state, -1, 0).ok, false);
  assert.equal(teleportTo(state, 0, state.map.height).ok, false);
});

test('the brush sets a disc of tiles, silently, and a drag leaves no gaps', () => {
  const { state } = scene();
  state.field.values.fill(0);
  const x = Math.floor(state.player.x);
  const y = Math.floor(state.player.y);
  assert.equal(brushTiles(state, x, y, 0).length, 1);
  assert.equal(brushTiles(state, x, y, 1).length, 5);
  assert.equal(brushTiles(state, 0, 0, 1).length, 3, 'clipped to the map');
  state.events.length = 0;
  const n = paintExploration(state, x, y, 2, 0.9);
  assert.equal(n, brushTiles(state, x, y, 2).length);
  assert.equal(state.field.values[y * state.map.width + x], Math.fround(0.9));
  assert.equal(state.field.values[y * state.map.width + x + 3], 0);
  assert.equal(state.events.length, 0);
  step(state, IDLE, REPLAY_DT);
  assert.equal(state.events.filter(e => e.type === 'stage-reached' && Math.abs(e.x - x) <= 2 && Math.abs(e.y - y) <= 2 && e.stage === 'spectrum').length, 0, 'painted stages are not announced');
  assert.equal(paintExploration(state, -3, -3, 1, 1), 0);
  assert.throws(() => paintExploration(state, x, y, -1, 0.5), RangeError);
  assert.throws(() => paintExploration(state, x, y, 1, 1.5), RangeError);
  assert.deepEqual(lineTiles(0, 0, 4, 0).map(t => t.x), [0, 1, 2, 3, 4]);
  assert.deepEqual(lineTiles(2, 2, 2, 2), [{ x: 2, y: 2 }]);
  const diag = lineTiles(0, 0, 5, 2);
  for (let i = 1; i < diag.length; i++) assert.ok(Math.abs(diag[i]!.x - diag[i - 1]!.x) <= 1 && Math.abs(diag[i]!.y - diag[i - 1]!.y) <= 1);
});

test('known and unknown everywhere, and beacons', () => {
  const { state } = scene();
  fillExploration(state, 1);
  assert.ok(state.field.values.every(v => v === 1));
  fillExploration(state, 0);
  assert.ok(state.field.values.every(v => v === 0));
  assert.ok(state.watch.stages.every(s => s === 0));
  let beacon: { x: number; y: number } | null = null;
  let plain: { x: number; y: number } | null = null;
  for (let y = 0; y < state.map.height; y++) for (let x = 0; x < state.map.width; x++) {
    if (kindAt(state.map, x, y).key === 'beacon') beacon ??= { x, y };
    else plain ??= { x, y };
  }
  assert.ok(beacon, 'the starter has a beacon');
  assert.equal(setBeacon(state, plain!.x, plain!.y, true).ok, false);
  assert.deepEqual(setBeacon(state, beacon.x, beacon.y, true), { ok: true });
  assert.ok(state.litBeacons.has(beacon.y * state.map.width + beacon.x));
  assert.deepEqual(setBeacon(state, beacon.x, beacon.y, false), { ok: true });
  assert.equal(state.litBeacons.size, 0);
  const n = setAllBeacons(state, true);
  assert.ok(n >= 1);
  assert.equal(state.litBeacons.size, n);
  setAllBeacons(state, false);
  assert.equal(state.litBeacons.size, 0);
});

test('the time scale changes how many fixed steps run, never their size', () => {
  const STEP = REPLAY_DT;
  const stepsIn = (scale: 0 | 1 | 2 | 4, frames: number, singles = 0) => {
    let owed = 0;
    let n = 0;
    for (let f = 0; f < frames; f++) {
      owed += scaledSeconds(STEP, scale, f === 0 ? singles : 0, STEP);
      while (owed >= STEP - 1e-12) { owed -= STEP; n++; }
    }
    return n;
  };
  assert.equal(stepsIn(1, 60), 60);
  assert.equal(stepsIn(2, 60), 120);
  assert.equal(stepsIn(4, 60), 240);
  assert.equal(stepsIn(0, 60), 0);
  assert.equal(stepsIn(0, 60, 1), 1, 'one single step while paused');
  assert.equal(checkTimeScale(4), 4);
  assert.throws(() => checkTimeScale(3), RangeError);
});

test('while recording, tools that break a replay are refused and 1x stays', () => {
  for (const tool of ['teleport', 'brush', 'beacons', 'exploration'] as const) {
    assert.equal(refusedWhileRecording(tool, false), null);
    assert.match(refusedWhileRecording(tool, true)!, /recording/);
  }
  assert.equal(refusedWhileRecording('time', true, 1), null);
  for (const s of [0, 2, 4] as const) assert.match(refusedWhileRecording('time', true, s)!, /1x/);
  assert.equal(refusedWhileRecording('time', false, 4), null);
});

test('a teleport really does make a recording unreplayable, which is why it is refused', () => {
  const { project, state } = bootFromDisk();
  restart(state, project);
  const rec = record(project, state);
  for (let i = 0; i < 30; i++) rec.step({ ...IDLE, axisX: 1 });
  teleportTo(state, Math.floor(state.map.spawn.x), Math.floor(state.map.spawn.y));
  const recording = rec.stop();
  const { maps } = readProject();
  assert.notEqual(replay(project, recording, maps).digest, recording.digest);
});

// ---- Recordings ----

test('a recording file is replayed and its digest compared', () => {
  const { stored, maps } = readProject();
  const { project } = bootFromDisk();
  const text = readFileSync(gameFile('recordings/walk.json'), 'utf8');
  const good = checkRecordingText(project, maps, text);
  assert.equal(good.ran, true);
  assert.equal(good.matched, true, good.message);
  assert.ok(good.state && good.steps > 0);
  assert.equal(digest(good.state, JSON.parse(text).format), good.actual);
  assert.match(good.message, /matched/);
  const bad = JSON.parse(text);
  bad.digest = '0000000000000000';
  const mismatch = checkRecordingText(project, maps, JSON.stringify(bad));
  assert.equal(mismatch.ran, true);
  assert.equal(mismatch.matched, false);
  assert.match(mismatch.message, /did NOT match/);
  assert.equal(checkRecordingText(project, maps, '{nope').ran, false);
  assert.match(checkRecordingText(project, maps, '{"format":9}').message, /Not a recording/);
  assert.match(checkRecordingText(project, maps, JSON.stringify({ ...JSON.parse(text), project: 'other' })).message, /other/);
  assert.ok(stored);
});

// ---- Carrying a game across an edit ----

const solidKind = (state: GameState) => (state.map.kinds ?? []).findIndex(k => k.solid && k.wall);

test('carryOver keeps position, facing, view, clock, exploration and beacons', () => {
  const a = bootFromDisk().state;
  const b = bootFromDisk().state;
  const at = { x: Math.floor(a.map.spawn.x), y: Math.floor(a.map.spawn.y) };
  Object.assign(a.player, { x: at.x + 0.3, y: at.y + 0.7, angle: 2 });
  a.view = 'firstperson';
  a.time = 9;
  a.field.values[100] = 0.77;
  a.litBeacons.add(5);
  assert.equal(carryOver(a, b), true);
  assert.deepEqual({ ...b.player }, { x: at.x + 0.3, y: at.y + 0.7, angle: 2 });
  assert.equal(b.view, 'firstperson');
  assert.equal(b.time, 9);
  assert.equal(b.field.values[100], a.field.values[100]);
  assert.equal(b.watch.tile, at.y * b.map.width + at.x);
  // Beacons survive only while the tile is still a beacon.
  const beaconCell = [...Array(b.map.width * b.map.height).keys()].find(i => kindAt(b.map, i % b.map.width, Math.floor(i / b.map.width)).key === 'beacon')!;
  const c = bootFromDisk().state;
  const d = bootFromDisk().state;
  c.litBeacons.add(beaconCell).add(5);
  carryOver(c, d);
  assert.deepEqual([...d.litBeacons], [beaconCell]);
});

test('carryOver gives up when the map size changed or the tile under the player became solid', () => {
  const a = bootFromDisk().state;
  const b = bootFromDisk().state;
  const before = { ...b.player };
  const small = createGame({ ...b.map, width: b.map.width - 1 });
  assert.equal(carryOver(a, small), false);
  const tx = Math.floor(a.player.x);
  const ty = Math.floor(a.player.y);
  b.map.tiles[ty * b.map.width + tx] = solidKind(b);
  assert.equal(carryOver(a, b), false);
  assert.deepEqual({ ...b.player }, before, 'nothing was written');
});

test('carryOver moves a player whose body now overlaps a new wall to the middle of their tile', () => {
  const a = bootFromDisk().state;
  const b = bootFromDisk().state;
  const x = Math.floor(a.map.spawn.x);
  const y = Math.floor(a.map.spawn.y);
  Object.assign(a.player, { x: x + 0.9, y: y + 0.5 });
  b.map.tiles[y * b.map.width + x + 1] = solidKind(b);
  assert.equal(carryOver(a, b), true);
  assert.deepEqual([b.player.x, b.player.y], [x + 0.5, y + 0.5]);
});

test('an edit through the store reboots with the new tile and the carried position, even when only the map files change', () => {
  const { stored, maps } = readProject();
  const store = createProjectStore(stored, generatorNames(), maps);
  let booted: unknown = Symbol('nothing booted yet');
  let bootedMaps: unknown = null;
  let game: ReturnType<typeof bootCarrying> | null = null;
  let boots = 0;
  const sync = () => {
    if (!needsReboot(store, booted, bootedMaps)) return;
    booted = store.value;
    bootedMaps = store.maps;
    game = bootCarrying(store, game, g => g.state);
    boots++;
  };
  store.subscribe(sync);
  sync();
  assert.equal(boots, 1);
  const here = { x: Math.floor(game!.state.map.spawn.x), y: Math.floor(game!.state.map.spawn.y) };
  Object.assign(game!.state.player, { x: here.x + 0.5, y: here.y + 0.5, angle: 1 });
  game!.state.field.values.fill(0.33);
  const name = stored.world.start.map as string;
  const decoded = decodeMap(maps[name]);
  const spot = { x: here.x + 3, y: here.y };
  const tree = game!.state.map.kinds!.findIndex(k => k.solid);
  assert.equal(game!.state.map.kinds![decoded.ground[spot.y * decoded.width + spot.x]!]!.solid, false, 'the spot is open ground before the edit');
  decoded.ground[spot.y * decoded.width + spot.x] = tree;
  store.updateMaps(current => ({ ...current, [name]: encodeMap(decoded) }));
  assert.equal(boots, 2, 'a change to the map files alone reboots the game');
  const now = game!.state;
  assert.equal(solidAt(now.map, spot.x, spot.y), true, 'the new tile is in the running game');
  assert.deepEqual([now.player.x, now.player.y, now.player.angle], [here.x + 0.5, here.y + 0.5, 1]);
  assert.equal(now.field.values[0], Math.fround(0.33));
  // A save that changes nothing does not reboot.
  store.markSaved();
  assert.equal(boots, 2);
  // Opening another project value with a different id starts from `resume`, not from the carried game.
  let resumed = 0;
  game = bootCarrying(store, { project: { ...game!.project, id: 'someone-else' }, state: now }, g => { resumed++; return g.state; });
  assert.equal(resumed, 1);
});

test('the store hands the playtest a new maps record on every map edit (the reboot test relies on it)', () => {
  const { stored, maps } = readProject();
  const store = createProjectStore(stored, generatorNames(), maps);
  const first = store.maps;
  store.updateMaps(current => ({ ...current }));
  assert.notEqual(store.maps, first);
});
