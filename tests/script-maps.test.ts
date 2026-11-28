// A task, a beacon condition and a deed step can name their map (docs/SCRIPTS.md, "Which map a script speaks of"):
// they then act on that map whichever map the player stands on.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Project, validateProject } from '../src/content/project.ts';
import { parseBeacon } from '../src/content/script.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { describeEvent } from '../src/sim/events.ts';
import { getFlag, holds } from '../src/sim/flags.ts';
import { loadGame, saveGame, SaveError } from '../src/sim/save.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { switchMap } from '../src/sim/maps.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { readProject } from './support/project.ts';

const DT = 1 / 60;
const drain = (state: GameState): SimEvent[] => state.events.splice(0, state.events.length);

/** The starter with `tasks` and `events` added to its own, and the state of a game begun on it. */
function build(extra: { tasks?: unknown[]; events?: unknown[]; flags?: unknown[] } = {}): { project: Project; maps: Record<string, any>; state: GameState } {
  const { stored, maps } = readProject();
  const project = structuredClone(stored) as Record<string, any>;
  const files = structuredClone(maps) as Record<string, any>;
  project.flags = [...project.flags, { id: 'go', kind: 'flag' }, ...(extra.flags ?? [])];
  project.tasks = [...project.tasks, ...(extra.tasks ?? [])];
  project.events = [...project.events, ...(extra.events ?? [])];
  const { state } = bootProject(project, { maps: files });
  return { project: project as Project, maps: files, state };
}

const lit = (state: GameState, map: string, x: number, y: number): void => void state.world.maps[map]!.litBeacons.add(y * state.world.maps[map]!.map.width + x);
const sum = (values: ArrayLike<number>): number => Array.from(values).reduce((a, b) => a + b, 0);

// ---- Beacon names -----------------------------------------------------------------

test('a beacon name may say its map, and is read there wherever the player stands', () => {
  assert.deepEqual(parseBeacon('beacon:3,4'), { x: 3, y: 4, map: null });
  assert.deepEqual(parseBeacon('beacon:3,4@hut'), { x: 3, y: 4, map: 'hut' });
  assert.equal(parseBeacon('beacon:3,4@'), null);
  const { state } = build();
  lit(state, 'meadow', 10, 3);
  assert.equal(getFlag(state, 'beacon:10,3'), 1, 'a bare name reads the map being played, as always');
  switchMap(state, 'hut', 8, 7);
  assert.equal(getFlag(state, 'beacon:10,3'), 0, 'the hut has no such beacon lit');
  assert.equal(getFlag(state, 'beacon:10,3@meadow'), 1, 'a named map is read from anywhere');
  assert.equal(getFlag(state, 'beacon:10,3', 'meadow'), 1, 'a condition that speaks of a map reads its bare names there');
  assert.equal(getFlag(state, 'beacon:10,3@ghost'), 0, 'a map the game does not have has no beacon lit');
  assert.equal(getFlag(state, 'beacon:999,3@meadow'), 0, 'nor does a tile off the map');
  assert.equal(holds(state, { flag: 'beacon:10,3@meadow' }), true);
});

test('a flag trigger written with its map fires when that beacon is lit', () => {
  const { state } = build({ events: [{ id: 'lamp-talk', map: 'meadow', trigger: { kind: 'flag', flag: 'beacon:12,12@meadow' }, steps: [{ do: 'set', flag: 'go' }] }] });
  assert.equal(state.progress.flags.go, 0);
  Object.assign(state.player, { x: 12.5, y: 12.5 });
  // Light it the way the step does, by standing on a beacon tile: put one there.
  const tiles = state.map.tiles;
  const beaconKind = state.map.kinds!.findIndex(k => k.key === 'beacon');
  tiles[12 * state.map.width + 12] = beaconKind;
  step(state, IDLE, DT);
  assert.equal(state.progress.flags.go, 1, 'the event ran');
});

// ---- A task on another map -----------------------------------------------------------

const hutTask = (extra: Record<string, unknown> = {}) => ({
  id: 'hut-work', name: 'Hut work', region: null, map: 'hut', when: { flag: 'go' },
  done: [{ do: 'hide', entity: 'hearth-note' }, { do: 'deed', kind: 'bloom', place: { x: 8, y: 8 }, radius: 3, amount: 0.9 }],
  ...extra,
});

test('a task that names a map hides that map\'s entity and opens that map\'s exploration while the player is elsewhere', () => {
  const { state } = build({ tasks: [hutTask()] });
  assert.equal(state.world.current, 'meadow');
  const hut = state.world.maps.hut!;
  const meadowBefore = sum(state.field.values);
  const hutBefore = sum(hut.field.values);
  state.progress.flags.go = 1;
  step(state, IDLE, DT);
  step(state, IDLE, DT);
  assert.ok(state.progress.done.includes('hut-work'));
  assert.ok(!hut.entities.some(e => e.id === 'hearth-note'), 'the hut\'s hearth note is hidden');
  assert.ok(hut.hidden.some(e => e.id === 'hearth-note'), 'and kept aside, on the hut\'s own list');
  assert.ok(!state.progress.hidden.some(e => e.id === 'hearth-note'), 'not on the meadow\'s');
  assert.ok(sum(hut.field.values) > hutBefore + 1, 'the hut was opened by the deed');
  assert.ok(sum(state.field.values) < meadowBefore + 1, 'the meadow was not (only what the player\'s own sight adds)');
  const deedEvent = drain(state).find(e => e.type === 'deed-requested');
  assert.deepEqual(deedEvent && deedEvent.type === 'deed-requested' ? deedEvent.map : null, 'hut');
  assert.match(describeEvent(deedEvent!), /of map 'hut'/);
});

test('the same task with no map is still checked against the start map, so the hut\'s entity is refused', () => {
  assert.throws(() => build({ tasks: [hutTask({ map: undefined })] }), /map 'meadow' has no entity with the id 'hearth-note'/);
});

test('a bare beacon in a task\'s condition is a beacon of the task\'s map, not of where the player stands', () => {
  const { state } = build({ tasks: [{ id: 'lamp-task', name: 'Lamp', region: null, map: 'hut', when: { flag: 'beacon:5,5' }, done: [{ do: 'set', flag: 'go' }] }] });
  lit(state, 'meadow', 5, 5);
  step(state, IDLE, DT);
  assert.ok(!state.progress.done.includes('lamp-task'), 'the meadow\'s beacon at 5,5 is not the hut\'s');
  lit(state, 'hut', 5, 5);
  step(state, IDLE, DT);
  assert.ok(state.progress.done.includes('lamp-task'), 'the hut\'s is, though the player is on the meadow');
  assert.equal(state.progress.flags.go, 1);
});

test('a deed step may name a map in an event, and a deed saved before it applies keeps its map', () => {
  const { project, state } = build({ events: [{ id: 'far-bloom', trigger: { kind: 'start' }, steps: [{ do: 'deed', kind: 'bloom', map: 'hut', place: { x: 4, y: 4 }, radius: 2, amount: 0.8 }] }] });
  // The start event has run in createGame; its deed is still pending.
  assert.equal(state.deeds.length, 1);
  assert.equal(state.deeds[0]!.map, 'hut');
  const wire = JSON.parse(JSON.stringify(saveGame(state, project)));
  const back = loadGame(wire, project, state.map);
  assert.equal(back.deeds[0]!.map, 'hut');
  assert.throws(() => loadGame({ ...wire, deeds: [{ ...wire.deeds[0], map: 'ghost' }] }, project, state.map), (e: unknown) => e instanceof SaveError && /map must name a map/.test(e.message));
  const hutBefore = sum(state.world.maps.hut!.field.values);
  step(state, IDLE, DT);
  assert.ok(sum(state.world.maps.hut!.field.values) > hutBefore, 'the hut was opened');
  assert.equal(state.deeds.length, 0);
});

// ---- Validation ----------------------------------------------------------------------

function problems(edit: (project: Record<string, any>) => void): string[] {
  const { stored, maps } = readProject();
  const project = structuredClone(stored) as Record<string, any>;
  project.flags.push({ id: 'go', kind: 'flag' });
  edit(project);
  return validateProject(project, generatorNames(), maps).map(p => `${p.path}: ${p.message}`);
}

test('the starter validates unchanged, and a task or deed or beacon that names a map is checked against it', () => {
  assert.deepEqual(problems(() => undefined), []);
  assert.deepEqual(problems(p => p.tasks.push(hutTask())), []);
  assert.ok(problems(p => p.tasks.push(hutTask({ map: 'ghost' }))).some(m => /^tasks\[8\]\.map: no map named 'ghost'/.test(m)));
  const wrongEntity = problems(p => p.tasks.push(hutTask({ done: [{ do: 'hide', entity: 'keeper' }] })));
  assert.ok(wrongEntity.some(m => /map 'hut' has no entity with the id 'keeper'/.test(m)), 'entities are looked for on the task\'s map: ' + wrongEntity.join('|'));
  const outside = problems(p => p.tasks.push(hutTask({ done: [{ do: 'deed', kind: 'bloom', place: { x: 40, y: 8 }, radius: 3, amount: 0.9 }] })));
  assert.ok(outside.some(m => /outside map 'hut'/.test(m)));
  const deedMap = problems(p => p.events.push({ id: 'x', trigger: { kind: 'start' }, steps: [{ do: 'deed', kind: 'bloom', map: 'hut', place: { x: 40, y: 8 }, radius: 3, amount: 0.5 }] }));
  assert.ok(deedMap.some(m => /outside map 'hut'/.test(m)), 'the place is checked against the deed\'s map');
  assert.ok(problems(p => p.events.push({ id: 'x', trigger: { kind: 'start' }, steps: [{ do: 'deed', kind: 'bloom', map: 'ghost', place: { x: 4, y: 4 }, radius: 3, amount: 0.5 }] })).some(m => /ghost/.test(m)));
  assert.deepEqual(problems(p => (p.tasks[0].when = { flag: 'beacon:10,3@meadow' })), []);
  assert.ok(problems(p => (p.tasks[0].when = { flag: 'beacon:10,3@ghost' })).some(m => /no map named 'ghost'/.test(m)));
  assert.ok(problems(p => (p.tasks[0].when = { flag: 'beacon:99,3@hut' })).some(m => /outside map 'hut'/.test(m)));
  assert.ok(problems(p => (p.tasks[0].when = { flag: 'beacon:3,3@hut' })).length === 0);
  const trig = problems(p => p.events.push({ id: 'x', map: 'meadow', trigger: { kind: 'flag', flag: 'beacon:3,3@hut' }, steps: [{ do: 'end' }] }));
  assert.ok(trig.some(m => /cannot be set off by a beacon of map 'hut'/.test(m)));
});
