import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { SIGHT_CAP } from '../src/reveal/reveal.ts';
import { effectiveness } from '../src/rules/elements.ts';
import { ProjectError, bootProject } from '../src/runtime/boot.ts';
import { IDLE, type GameState, type Intent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { bloom, coverage, createField, observe, valueAt } from '../src/world/exploration.ts';
import { kindAt } from '../src/world/map.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { bootFromDisk, generatedStarter, readProject } from './support/project.ts';

const newGame = (): GameState => bootFromDisk().state;
const run = (state: GameState, intent: Intent, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) step(state, intent, 1 / 60);
};

test('seeing never lifts a tile past the sight cap; a deed does', () => {
  const field = createField(20, 20);
  for (let i = 0; i < 1000; i++) observe(field, 10, 10, 5, 0.1);
  assert.ok(Math.abs(valueAt(field, 10, 10) - SIGHT_CAP) < 1e-6);
  assert.ok(Math.max(...field.values) <= SIGHT_CAP + 1e-6);
  for (let i = 0; i < 1000; i++) bloom(field, 10, 10, 5, 0.1);
  assert.equal(valueAt(field, 10, 10), 1);
  assert.equal(valueAt(field, 0, 0), 0, 'outside the radius nothing changes');
  assert.equal(valueAt(field, -1, 5), 0, 'outside the map is unknown');
});

test('exploration never decreases', () => {
  const field = createField(12, 12);
  observe(field, 6, 6, 4, 0.3);
  const before = Float32Array.from(field.values);
  observe(field, 2, 2, 4, 0.01);
  bloom(field, 9, 9, 3, 0.01);
  field.values.forEach((v, i) => assert.ok(v >= before[i]!));
});

test('the starter project is valid and boots', () => {
  const { stored, maps } = readProject();
  assert.deepEqual(validateProject(stored, generatorNames(), maps), []);
  const state = newGame();
  assert.equal(kindAt(state.map, Math.floor(state.player.x), Math.floor(state.player.y)).solid, false);
  assert.equal(coverage(state.field, 0.01), 0);
});

test('a broken project reports every problem, not just the first', () => {
  const broken = generatedStarter() as { format: number; world: { width: number }; species: { moves: string[] }[] };
  broken.format = 99;
  broken.world.width = 3;
  broken.species[0]!.moves = ['no-such-move'];
  const paths = validateProject(broken).map(p => p.path);
  assert.deepEqual(paths, ['format', 'world.width', 'species[0].moves[0]']);
  assert.throws(() => bootProject(broken), ProjectError);
});

test('the same inputs give the same game', () => {
  const play = () => {
    const s = newGame();
    run(s, { ...IDLE, axisX: 1 }, 2);
    step(s, { ...IDLE, toggleView: true }, 1 / 60);
    run(s, { ...IDLE, axisY: -1, turn: 0.5 }, 2);
    return s;
  };
  const a = play();
  const b = play();
  assert.deepEqual(a.player, b.player);
  assert.deepEqual(a.field.values, b.field.values);
  assert.ok(coverage(a.field, 0.15) > 0);
});

test('switching the view changes nothing in the world', () => {
  const a = newGame();
  const b = newGame();
  step(a, { ...IDLE, toggleView: true }, 1 / 60);
  step(b, IDLE, 1 / 60);
  assert.equal(a.view, 'chase');
  assert.deepEqual(a.player, b.player);
  assert.deepEqual(a.field.values, b.field.values);
  assert.deepEqual(a.events, [{ type: 'view-changed', view: 'chase', from: 'topdown' }]);
});

test('the player cannot walk into anything solid', () => {
  for (const intent of [{ ...IDLE, axisX: -1 }, { ...IDLE, axisY: -1 }, { ...IDLE, axisX: 1, axisY: 1 }]) {
    const s = newGame();
    for (let i = 0; i < 60 * 40; i++) {
      step(s, intent, 1 / 60);
      assert.equal(kindAt(s.map, Math.floor(s.player.x), Math.floor(s.player.y)).solid, false);
    }
  }
});

test('standing on a beacon opens full colour around it and is reported once', () => {
  const s = newGame();
  const cell = s.map.tiles.findIndex((_, i) => kindAt(s.map, i % s.map.width, Math.floor(i / s.map.width)).key === 'beacon');
  assert.ok(cell >= 0, 'the sample world has a beacon');
  s.player.x = (cell % s.map.width) + 0.5;
  s.player.y = Math.floor(cell / s.map.width) + 0.5;
  run(s, IDLE, 6);
  assert.equal(valueAt(s.field, cell % s.map.width, Math.floor(cell / s.map.width)), 1);
  assert.equal(s.events.filter(e => e.type === 'beacon-lit').length, 1);
});

test('the hue chart is fair: the two directions of any pairing sum to two', () => {
  for (let a = 0; a < 360; a += 15) for (let d = 0; d < 360; d += 15) assert.ok(Math.abs(effectiveness(a, d) + effectiveness(d, a) - 2) < 1e-9);
  assert.equal(effectiveness(40, 40), 1);
  assert.equal(effectiveness(null, 200), 1);
  assert.ok(effectiveness(120, 0) > 1.4 && effectiveness(0, 120) < 0.6);
});
