import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { digest, replay } from '../src/sim/replay.ts';
import { describeEvent } from '../src/sim/events.ts';
import { step } from '../src/sim/step.ts';
import { advanceRng, oddsOf, rollEncounter, zoneAt, type EncounterTable } from '../src/world/encounters.ts';
import { readFileSync } from 'node:fs';
import { bootFromDisk, projectDir, readProject } from './support/project.ts';

const TABLE: EncounterTable = {
  zone: 1,
  chance: 0.25,
  entries: [
    { species: 'a', weight: 6, level: { min: 2, max: 5 } },
    { species: 'b', weight: 3, level: { min: 4, max: 4 } },
    { species: 'c', weight: 1, level: { min: 10, max: 12 } },
  ],
};
const N = 40000;

/** Many rolls, chained through the generator state the way the game chains them. */
function manyRolls(table: EncounterTable, seed: number, n: number) {
  let rngState = seed;
  const met = new Map<string, number>();
  const levels = new Map<string, Set<number>>();
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const r = rollEncounter(table, rngState);
    rngState = r.rngState;
    if (!r.result) continue;
    hits++;
    met.set(r.result.species, (met.get(r.result.species) ?? 0) + 1);
    if (!levels.has(r.result.species)) levels.set(r.result.species, new Set());
    levels.get(r.result.species)!.add(r.result.level);
  }
  return { hits, met, levels };
}

test('species frequencies match the weights within 1.5 percentage points over 40000 rolls', () => {
  const { hits, met } = manyRolls({ ...TABLE, chance: 1 }, 7, N);
  assert.equal(hits, N);
  for (const [species, share] of oddsOf(TABLE)) {
    const seen = (met.get(species) ?? 0) / N;
    assert.ok(Math.abs(seen - share) < 0.015, `${species}: saw ${seen.toFixed(4)}, weight says ${share}`);
  }
});

test('the step chance is respected, and a chance of 0 or 1 is exact', () => {
  const { hits } = manyRolls(TABLE, 99, N);
  assert.ok(Math.abs(hits / N - 0.25) < 0.015, `met something ${hits} of ${N} times`);
  assert.equal(manyRolls({ ...TABLE, chance: 0 }, 5, 2000).hits, 0);
  assert.equal(manyRolls({ ...TABLE, chance: 1 }, 5, 2000).hits, 2000);
});

test('levels stay inside each entry\'s range and reach both ends', () => {
  const { levels } = manyRolls({ ...TABLE, chance: 1 }, 3, 5000);
  assert.deepEqual([...levels.get('a')!].sort(), [2, 3, 4, 5]);
  assert.deepEqual([...levels.get('b')!], [4]);
  assert.deepEqual([...levels.get('c')!].sort(), [10, 11, 12]);
});

test('a roll is pure: the same table and state give the same outcome and next state', () => {
  const a = rollEncounter({ ...TABLE, chance: 1 }, 1234);
  assert.deepEqual(rollEncounter({ ...TABLE, chance: 1 }, 1234), a);
  assert.notEqual(a.rngState, 1234);
  assert.equal(advanceRng(0xfffffff0, 1), (0xfffffff0 + 0x6d2b79f5) >>> 0, 'the state wraps at 32 bits');
});

// ---- In the game ------------------------------------------------------------

type Met = { species: string; level: number; x: number; y: number; zone: number; known: boolean };

/** Walk the starter east along its row for a while and back, collecting the encounters. */
function walk(state: GameState, steps: number): Met[] {
  const met: Met[] = [];
  for (let i = 0; i < steps; i++) {
    const dir = Math.floor(i / 240) % 2 === 0 ? 1 : -1;
    step(state, { ...IDLE, axisX: dir }, 1 / 60);
    for (const e of state.events) if (e.type === 'encounter') met.push({ species: e.species, level: e.level, x: e.x, y: e.y, zone: e.zone, known: e.known });
    state.events.length = 0;
  }
  return met;
}

/** A starter game with every grass zone made certain, so a short walk meets something. */
function certainGame(): GameState {
  const { state } = bootFromDisk();
  const tables = state.encounters.tables.map(t => ({ ...t, chance: 1 }));
  // These tests are about the rolls, not what follows them: no battle data, so no battle freezes the walk.
  return { ...state, encounters: { ...state.encounters, tables, rng: state.encounters.seed }, battleData: null };
}

/** Put the player on a tall grass tile of a zone and walk across a run of grass tiles. */
function grassRun(state: GameState): { x: number; y: number } {
  const { map } = state;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width - 4; x++) {
      if ([0, 1, 2, 3, 4].every(k => zoneAt(map, x + k, y) !== 0)) return { x, y };
    }
  }
  throw new Error('the starter has no run of five grass tiles');
}

test('the same seed and path give the same encounters, and a different seed another', () => {
  const run = (rng?: number) => {
    const state = certainGame();
    const at = grassRun(state);
    state.player.x = at.x + 0.5;
    state.player.y = at.y + 0.5;
    state.watch.tile = at.y * state.map.width + at.x;
    if (rng !== undefined) state.encounters.rng = rng;
    return walk(state, 60);
  };
  const first = run();
  assert.ok(first.length >= 3, `a walk over grass met ${first.length} things`);
  assert.deepEqual(run(), first);
  assert.notDeepEqual(run(424242).map(m => `${m.species}${m.level}`), first.map(m => `${m.species}${m.level}`));
});

test('with a chance of 1 every tile entered in a zone meets something, and no other tile does', () => {
  const state = certainGame();
  const at = grassRun(state);
  state.player.x = at.x + 0.5;
  state.player.y = at.y + 0.5;
  state.watch.tile = at.y * state.map.width + at.x;
  let inZone = 0;
  let met = 0;
  for (let i = 0; i < 720; i++) {
    step(state, { ...IDLE, axisX: Math.floor(i / 240) % 2 === 0 ? 1 : -1 }, 1 / 60);
    for (const e of state.events) {
      if (e.type === 'tile-entered' && zoneAt(state.map, e.x, e.y) !== 0) inZone++;
      if (e.type === 'encounter') {
        met++;
        assert.equal(zoneAt(state.map, e.x, e.y), e.zone);
      }
    }
    state.events.length = 0;
  }
  assert.ok(met > 0, 'the walk crossed some grass');
  assert.equal(met, inZone);
});

test('the known flag follows exploration of the tile', () => {
  const state = certainGame();
  const at = grassRun(state);
  const enter = (explored: number): Met => {
    state.events.length = 0;
    state.player.x = at.x + 0.5;
    state.player.y = at.y + 0.5;
    state.watch.tile = at.y * state.map.width + at.x;
    const next = at.x + 1;
    state.field.values.fill(explored);
    state.player.angle = 0;
    // Holding east walks the player onto the next tile (a tile is about fourteen steps at a walk).
    for (let i = 0; i < 12 && !state.events.some(ev => ev.type === 'encounter'); i++) {
      state.field.values.fill(explored); // the sight of the steps on the way would otherwise raise it
      step(state, { ...IDLE, axisX: 1 }, 1 / 60);
    }
    const e = state.events.find(ev => ev.type === 'encounter');
    assert.ok(e && e.type === 'encounter', 'an encounter was raised');
    return e as unknown as Met;
  };
  assert.equal(enter(0).known, false, 'unseen ground gives an unknown creature');
  assert.equal(enter(state.tuning.stages.mono - 0.05).known, false, 'below the Mono start is still unknown');
  assert.equal(enter(0.9).known, true, 'explored ground gives a known creature');
});

test('the generator state is part of the digest, the save and the restart', () => {
  const state = certainGame();
  const at = grassRun(state);
  state.player.x = at.x + 0.5;
  state.player.y = at.y + 0.5;
  state.watch.tile = at.y * state.map.width + at.x;
  const before = digest(state);
  walk(state, 30);
  assert.notEqual(state.encounters.rng, state.encounters.seed);
  const { project } = bootFromDisk();
  const data = saveGame(state, project);
  assert.equal(data.encounterRng, state.encounters.rng);
  const loaded = loadGame(JSON.parse(JSON.stringify(data)), project, state.map, state.tuning);
  assert.equal(loaded.encounters.rng, state.encounters.rng);
  assert.equal(loaded.encounters.rng, state.encounters.rng);
  assert.notEqual(digest(state), before);
  // An old save has no generator state: it loads with the project's seed.
  const { encounterRng: _gone, ...old } = data;
  assert.equal(loadGame(old, project, state.map, state.tuning).encounters.rng, state.encounters.seed);
  assert.throws(() => loadGame({ ...data, encounterRng: -1 }, project, state.map, state.tuning), /encounterRng/);
});

test('the committed recording replays to its stored digest with encounters on', () => {
  const { stored, maps } = readProject();
  const recording = JSON.parse(JSON.stringify(readProjectRecording()));
  assert.equal(replay(stored as never, recording, maps).digest, recording.digest);
});

function readProjectRecording(): unknown {
  return JSON.parse(readFileSync(projectDir() + '/recordings/walk.json', 'utf8'));
}

test('the meadow has three tables, painted by region, and Mistling lives in every one; the other maps add four more', () => {
  const { project, state } = bootFromDisk();
  assert.deepEqual(project.encounters?.map(t => t.zone), [1, 2, 3, 4, 5, 6, 7]);
  for (const t of project.encounters!.filter(t => t.zone <= 3)) assert.ok(t.entries.some(e => e.species === 'mistling'), `zone ${t.zone} has Mistling`);
  const top = (zone: number) => [...project.encounters!.find(t => t.zone === zone)!.entries].sort((a, b) => b.weight - a.weight)[0]!.species;
  assert.deepEqual([1, 2, 3].map(top), ['fernwick', 'brookit', 'cindrel']);
  // Every painted tile lies in the region its zone names.
  for (let i = 0; i < state.map.encounters!.length; i++) {
    const zone = state.map.encounters![i]!;
    if (zone) assert.equal(state.map.regions[i]! + 1, zone);
  }
});

test('describeEvent says what was met', () => {
  assert.match(describeEvent({ type: 'encounter', species: 'fernwick', level: 3, x: 1, y: 2, zone: 1, known: true }), /fernwick at level 3/);
  assert.match(describeEvent({ type: 'encounter', species: 'fernwick', level: 3, x: 1, y: 2, zone: 1, known: false }), /unknown creature/);
});

// ---- Validation -------------------------------------------------------------

function withEncounters(encounters: unknown): { path: string; message: string }[] {
  const { stored, maps } = readProject();
  return validateProject({ ...stored, encounters }, undefined, maps).filter(p => p.path.startsWith('encounters'));
}
const entry = (over: Record<string, unknown> = {}) => ({ species: 'fernwick', weight: 2, level: { min: 2, max: 5 }, ...over });
const table = (over: Record<string, unknown> = {}) => ({ zone: 1, chance: 0.1, entries: [entry()], ...over });

test('encounter tables validate: good ones pass, each fault is reported at its path', () => {
  assert.deepEqual(withEncounters([table(), table({ zone: 2 })]), []);
  assert.deepEqual(withEncounters([]), []);
  const paths = (v: unknown) => withEncounters(v).map(p => p.path);
  assert.deepEqual(paths([table({ entries: [entry({ species: 'nope' })] })]), ['encounters[0].entries[0].species']);
  assert.deepEqual(paths([table({ entries: [entry({ weight: 0 })] })]), ['encounters[0].entries[0].weight']);
  assert.deepEqual(paths([table({ entries: [entry({ weight: -3 })] })]), ['encounters[0].entries[0].weight']);
  assert.deepEqual(paths([table({ entries: [entry({ level: { min: 0, max: 5 } })] })]), ['encounters[0].entries[0].level.min']);
  assert.deepEqual(paths([table({ entries: [entry({ level: { min: 2, max: 51 } })] })]), ['encounters[0].entries[0].level.max']);
  assert.deepEqual(paths([table({ entries: [entry({ level: { min: 6, max: 5 } })] })]), ['encounters[0].entries[0].level']);
  assert.deepEqual(paths([table(), table()]), ['encounters[1].zone']);
  assert.deepEqual(paths([table({ zone: 0 })]), ['encounters[0].zone']);
  assert.deepEqual(paths([table({ chance: 1.5 })]), ['encounters[0].chance']);
  assert.deepEqual(paths([table({ entries: [] })]), ['encounters[0].entries']);
  assert.deepEqual(paths('x'), ['encounters']);
});
