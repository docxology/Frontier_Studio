import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SIGHT_CAP } from '../src/reveal/reveal.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { createGame, step } from '../src/sim/step.ts';
import { createField, observe, observeSight, valueAt } from '../src/world/exploration.ts';
import type { WorldMap } from '../src/world/map.ts';
import { TILE } from '../src/world/tiles.ts';
import { eyeVisibleTiles, visibleTiles } from '../src/world/sight.ts';

/** A map from rows: '#' tree, '.' grass, '~' water. */
const mapOf = (rows: readonly string[]): WorldMap => {
  const height = rows.length;
  const width = rows[0]!.length;
  const tiles = new Uint8Array(width * height);
  rows.forEach((r, y) => [...r].forEach((c, x) => (tiles[y * width + x] = c === '#' ? TILE.tree! : c === '~' ? TILE.water! : TILE.grass!)));
  return { width, height, tiles, regions: new Uint8Array(width * height), regionTable: [{ id: 0, name: 'r', hue: 0 }], spawn: { x: 1.5, y: 1.5 } };
};
const has = (map: WorldMap, set: Int32Array, x: number, y: number): boolean => set.includes(y * map.width + x);

test('a wall between the player and a tile leaves the tile unseen', () => {
  const map = mapOf(['.........', '.........', '....#....', '.........', '.........']);
  const field = createField(9, 5);
  for (let i = 0; i < 200; i++) observeSight(field, map, 1.5, 2.5, 8, 0.1);
  assert.ok(valueAt(field, 3, 2) > 0, 'open ground in front of the wall is seen');
  assert.ok(valueAt(field, 4, 2) > 0, 'the wall that stops the view is seen');
  assert.equal(valueAt(field, 5, 2), 0, 'the tile behind the wall stays unseen');
  const plain = createField(9, 5);
  for (let i = 0; i < 200; i++) observe(plain, 1.5, 2.5, 8, 0.1);
  assert.ok(valueAt(plain, 5, 2) > 0, 'plain observe would have seen it');
});

test('water does not block sight', () => {
  const map = mapOf(['.......', '..~~~..', '.......']);
  assert.ok(has(map, visibleTiles(map, 0, 1, 6), 5, 1));
});

test('visibility between floor tiles is symmetric', () => {
  const map = mapOf([
    '###########',
    '#....#....#',
    '#.##.#.##.#',
    '#..#...#..#',
    '#.....#...#',
    '#.#.#...#.#',
    '#....#....#',
    '###########',
  ]);
  const floor = (x: number, y: number) => map.tiles[y * map.width + x] === TILE.grass;
  const sets = new Map<number, Int32Array>();
  const depth = 12;
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (floor(x, y)) sets.set(y * map.width + x, visibleTiles(map, x, y, depth));
  let pairs = 0;
  for (const [a, seenFromA] of sets) {
    for (const b of seenFromA) {
      if (!floor(b % map.width, Math.floor(b / map.width))) continue;
      pairs++;
      assert.ok(sets.get(b)!.includes(a), `${a} sees ${b} but not the reverse`);
    }
  }
  assert.ok(pairs > 100, 'the map exercises many pairs');
});

test('the visible set is deterministic and includes the origin', () => {
  const map = mapOf(['.....', '..#..', '.....']);
  const a = visibleTiles(map, 0, 0, 5);
  assert.deepEqual(Array.from(a), Array.from(visibleTiles(map, 0, 0, 5)));
  assert.ok(has(map, a, 0, 0));
});

test('seeing keeps the falloff and the sight cap', () => {
  const map = mapOf(['.......', '.......', '.......']);
  const field = createField(7, 3);
  observeSight(field, map, 3.5, 1.5, 3, 0.2);
  const centre = valueAt(field, 3, 1);
  assert.ok(Math.abs(centre - 0.2) < 1e-6, 'full amount at the observer');
  assert.ok(valueAt(field, 4, 1) < centre && valueAt(field, 4, 1) > 0, 'less toward the edge');
  assert.equal(valueAt(field, 0, 1), 0, 'beyond the radius nothing changes');
  for (let i = 0; i < 1000; i++) observeSight(field, map, 3.5, 1.5, 3, 0.1);
  assert.ok(Math.max(...field.values) <= SIGHT_CAP + 1e-6);
});

test('the cache is reused within a tile, refreshed on a new tile, and belongs to one game', () => {
  const map = mapOf(['.......', '.......', '.......']);
  const a = createField(7, 3);
  const b = createField(7, 3);
  observeSight(a, map, 1.2, 1.2, 3, 0.1);
  const first = a.sightCache;
  assert.ok(first);
  observeSight(a, map, 1.8, 1.7, 3, 0.1);
  assert.equal(a.sightCache, first, 'same tile, same cached set');
  observeSight(a, map, 2.5, 1.5, 3, 0.1);
  assert.notEqual(a.sightCache, first, 'a new tile recomputes');
  assert.equal(b.sightCache, null, 'another game is untouched');
});

test('the step sees through the sight pass: a walled-off region stays unseen while walking', () => {
  const map = mapOf(['#########', '#.......#', '#...#...#', '#.......#', '#########']);
  const state: GameState = createGame({ ...map, spawn: { x: 1.5, y: 2.5 } });
  for (let i = 0; i < 300; i++) step(state, IDLE, 1 / 60);
  assert.ok(valueAt(state.field, 3, 2) > 0);
  assert.equal(valueAt(state.field, 5, 2), 0);
});

test('the eye set holds the middle set, and adds ground only an eye off the tile middle could see', () => {
  const map = mapOf(['#######', '#.....#', '#.###.#', '#.....#', '#######']);
  const mid = new Set(visibleTiles(map, 1, 1, 8));
  const eye = new Set(eyeVisibleTiles(map, 1, 1, 8));
  for (const c of mid) assert.ok(eye.has(c), `${c} is in the middle's set but not the eye's`);
  assert.ok(eye.size >= mid.size);
});

test('an eye set never crosses a wall that fills the row', () => {
  const map = mapOf(['.....', '#####', '.....']);
  const eye = new Set(eyeVisibleTiles(map, 2, 0, 6));
  assert.ok(eye.has(1 * 5 + 2), 'the wall is seen');
  for (let x = 0; x < 5; x++) assert.equal(eye.has(2 * 5 + x), false, 'nothing behind the wall');
});

test('the eye set is deterministic', () => {
  const map = mapOf(['.....', '..#..', '.....']);
  assert.deepEqual(Array.from(eyeVisibleTiles(map, 0, 0, 5)), Array.from(eyeVisibleTiles(map, 0, 0, 5)));
});
