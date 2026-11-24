import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REVEAL_STAGES, stageOf } from '../src/reveal/reveal.ts';
import { digest } from '../src/sim/replay.ts';
import { requestDeed } from '../src/sim/deeds.ts';
import { SaveError, loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step, TUNING } from '../src/sim/step.ts';
import { attunement, attunementAll } from '../src/world/attunement.ts';
import { applyDeed, beaconDeed, captureDeed, taskDeed } from '../src/world/deeds.ts';
import { createField, observeSight } from '../src/world/exploration.ts';
import { TILE } from '../src/world/tiles.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { readProject } from './support/project.ts';

/** The starter without its tasks and events, so nothing but the deed under test touches the field. */
function bootFromDisk(): ReturnType<typeof bootProject> {
  const disk = readProject();
  const { tasks: _tasks, events: _events, ...stored } = disk.stored;
  return bootProject(stored, disk);
}

const DT = 1 / 60;

function onBeacon(): { state: GameState; project: ReturnType<typeof bootFromDisk>['project']; cell: number } {
  const { project, state } = bootFromDisk();
  const cell = state.map.tiles.findIndex(t => t === TILE.beacon);
  assert.ok(cell >= 0, 'the starter has a beacon');
  state.player.x = (cell % state.map.width) + 0.5;
  state.player.y = Math.floor(cell / state.map.width) + 0.5;
  return { project, state, cell };
}

test('a beacon through the deed path gives the field the old direct code gave', () => {
  const { state } = onBeacon();
  const sight = state.tuning.stages.spectrum - state.tuning.sightCapOffset;
  const ref = createField(state.map.width, state.map.height);
  const { map, player } = state;
  const cx = Math.floor(player.x);
  const cy = Math.floor(player.y);
  for (let n = 0; n < 300; n++) {
    step(state, IDLE, DT);
    // Old step, for a player who stands still on a beacon: sight, then bloom at the tile centre.
    observeSight(ref, map, player.x, player.y, TUNING.sightRadius, TUNING.sightRate * DT, sight);
    bloomOld(ref, cx + 0.5, cy + 0.5, TUNING.beaconRadius, TUNING.beaconRate * DT);
  }
  assert.deepEqual([...state.field.values], [...ref.values]);
  assert.ok(Math.max(...state.field.values) > sight, 'the beacon raised tiles past the sight cap');
  assert.equal(state.deeds.length, 0, 'nothing is left pending after a step');
});

function bloomOld(field: ReturnType<typeof createField>, cx: number, cy: number, radius: number, amount: number): void {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(field.width - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(field.height - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d >= radius) continue;
      const i = y * field.width + x;
      const v = field.values[i]!;
      if (v >= 1) continue;
      field.values[i] = Math.min(1, v + amount * (1 - d / radius));
    }
}

test('a beacon still lights once and raises an event', () => {
  const { state, cell } = onBeacon();
  step(state, IDLE, DT);
  step(state, IDLE, DT);
  assert.ok(state.litBeacons.has(cell));
  assert.equal(state.events.filter(e => e.type === 'beacon-lit').length, 1);
});

test('a region-filling deed brings every tile of the region, and no other, to 1', () => {
  const { state } = onBeacon();
  const region = state.map.regions[Math.floor(state.player.y) * state.map.width + Math.floor(state.player.x)]!;
  const before = Float32Array.from(state.field.values);
  requestDeed(state, taskDeed(region));
  assert.equal(state.deeds.length, 1);
  assert.deepEqual([...state.field.values], [...before], 'a request alone changes nothing');
  step(state, { ...IDLE }, DT);
  assert.equal(state.deeds.length, 0);
  let inside = 0;
  state.map.regions.forEach((r, i) => {
    if (r === region) {
      inside++;
      assert.equal(state.field.values[i], 1);
    } else assert.ok(state.field.values[i]! < 1, 'a tile of another region is not set to 1');
  });
  assert.ok(inside > 0 && inside < state.map.regions.length, 'the starter has more than one region');
  const direct = createField(state.map.width, state.map.height);
  applyDeed(direct, state.map, taskDeed(region), DT);
  direct.values.forEach((v, i) => assert.equal(v, state.map.regions[i] === region ? 1 : 0));
});

test('a capture deed applies once, by a quarter, within radius 3', () => {
  const { state } = bootFromDisk();
  state.player.x = 5.5;
  state.player.y = 5.5;
  const field = createField(state.map.width, state.map.height);
  const deed = captureDeed(20.5, 20.5);
  applyDeed(field, state.map, deed, DT);
  const first = Float32Array.from(field.values);
  assert.ok(Math.max(...first) <= 0.25 + 1e-6 && Math.max(...first) > 0.2);
  first.forEach((v, i) => {
    const d = Math.hypot((i % field.width) + 0.5 - 20.5, Math.floor(i / field.width) + 0.5 - 20.5);
    if (d >= 3) assert.equal(v, 0);
  });
  applyDeed(field, state.map, deed, 10);
  assert.ok(Math.max(...field.values) <= 0.5 + 1e-6, 'a long step does not scale a once-deed');
  // Through the game: requested once, applied at the next step, and not again.
  const sees = state.field.values[20 * state.map.width + 20]!;
  requestDeed(state, captureDeed(20.5, 20.5));
  step(state, IDLE, DT);
  const after = state.field.values[20 * state.map.width + 20]!;
  step(state, IDLE, DT);
  assert.ok(after - sees > 0.2 && after - sees <= 0.25 + 1e-6);
  assert.equal(state.field.values[20 * state.map.width + 20], after);
});

test('attunement shares sum to 1 per region and match a brute-force count', () => {
  const { state } = bootFromDisk();
  state.field.values.forEach((_, i) => (state.field.values[i] = ((i * 2654435761) % 1000) / 1000));
  const all = attunementAll(state.map, state.field, state.tuning);
  assert.equal(all.length, state.map.regionTable.length);
  for (const a of all) {
    assert.ok(Math.abs(a.shares.reduce((x, y) => x + y, 0) - 1) < 1e-9 || a.tiles === 0);
    const counts = REVEAL_STAGES.map(() => 0);
    let tiles = 0;
    state.map.regions.forEach((r, i) => {
      if (r !== a.region) return;
      tiles++;
      counts[REVEAL_STAGES.findIndex(s => s.name === stageOf(state.field.values[i]!, state.tuning))]!++;
    });
    assert.equal(a.tiles, tiles);
    a.shares.forEach((s, k) => assert.equal(s, tiles === 0 ? 0 : counts[k]! / tiles));
    assert.deepEqual(attunement(state.map, state.field, state.tuning, a.region), a);
  }
});

test('a game with an active deed saves, survives JSON and loads back', () => {
  const { project, state } = onBeacon();
  requestDeed(state, captureDeed(10.5, 10.5));
  requestDeed(state, taskDeed(0));
  const wire = JSON.parse(JSON.stringify(saveGame(state, project)));
  const back = loadGame(wire, project, state.map);
  assert.deepEqual(back.deeds, state.deeds);
  assert.notEqual(digest(back), digest(onBeacon().state), 'pending deeds are part of the digest');
  step(back, IDLE, DT);
  assert.equal(back.deeds.length, 0);
  assert.ok(back.field.values.every((v, i) => state.map.regions[i] !== 0 || v === 1), 'the pending task deed was applied after loading');
});

test('an old save without deeds loads, and a bad deed is refused', () => {
  const { project, state } = onBeacon();
  const data = JSON.parse(JSON.stringify(saveGame(state, project)));
  assert.equal('deeds' in data, false, 'no deeds, no field');
  assert.deepEqual(loadGame(data, project, state.map).deeds, []);
  assert.throws(() => loadGame({ ...data, deeds: [{ kind: 'nope' }] }, project, state.map), SaveError);
  assert.throws(() => loadGame({ ...data, deeds: [{ ...taskDeed(999) }] }, project, state.map), /deeds\[0\]/);
});

test('a state with no pending deeds digests as before', () => {
  const { state } = bootFromDisk();
  const plain = digest(state);
  requestDeed(state, beaconDeed(1, 1, 2, 0.5));
  assert.notEqual(digest(state), plain);
  state.deeds.length = 0;
  assert.equal(digest(state), plain);
});

test("a script's deed step opens ground through the deed path", () => {
  const disk = readProject();
  const full = bootProject(disk.stored, disk).state;
  const quiet = bootFromDisk().state;
  for (const s of [full, quiet]) {
    s.player.x = 10.5;
    s.player.y = 3.5;
    step(s, IDLE, DT);
    step(s, IDLE, DT);
  }
  // Five tiles from the beacon: the starter's task (done by lighting it) asks for a circle of radius 8, once.
  const cell = 3 * full.map.width + 15;
  assert.ok(full.field.values[cell]! > quiet.field.values[cell]! + 0.1, `${full.field.values[cell]} against ${quiet.field.values[cell]}`);
  assert.deepEqual(full.progress.done, ['light-fernreach']);
});
