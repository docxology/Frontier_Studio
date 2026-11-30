import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { GENERATED_UNDER as UNDER, generateWorld, generatorNames } from '../src/world/generators/index.ts';
import type { WorldMap } from '../src/world/map.ts';
import { generateSampleWorld } from '../src/world/generate.ts';
import { encodeMap, validateMap } from '../src/content/map.ts';
import { mapFromWorld } from '../src/world/authored.ts';
import { generatedStarter } from './support/project.ts';
import { hash } from '../src/core/rng.ts';
import { TILE, TILES } from '../src/world/tiles.ts';

const options = { width: 64, height: 40, regions: [{ name: 'A', hue: 10 }, { name: 'B', hue: 120 }, { name: 'C', hue: 240 }] };

/** Cells reachable from the spawn by 4-neighbour steps over non-solid tiles. */
function reach(map: WorldMap): Set<number> {
  const start = Math.floor(map.spawn.y) * map.width + Math.floor(map.spawn.x);
  const seen = new Set<number>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const i = queue.pop()!;
    const x = i % map.width;
    const y = Math.floor(i / map.width);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
      const n = ny * map.width + nx;
      if (!seen.has(n) && !TILES[map.tiles[n]!]!.solid) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

test('the registry lists the generators and refuses unknown names', () => {
  assert.deepEqual(generatorNames(), ['sample', 'cave', 'islands', 'town']);
  assert.throws(() => generateWorld('nope', 1, options), /sample, cave, islands, town/);
  assert.throws(() => generateWorld('toString', 1, options), /valid generators/);
});

test('the validator accepts registered names and rejects others, listing the valid ones', () => {
  const project = generatedStarter();
  const names = generatorNames();
  for (const generator of names) assert.deepEqual(validateProject({ ...project, world: { ...project.world, generator } }, names), []);
  const problems = validateProject({ ...project, world: { ...project.world, generator: 'maze' } }, names);
  assert.equal(problems.length, 1);
  assert.equal(problems[0]!.path, 'world.generator');
  for (const name of names) assert.ok(problems[0]!.message.includes(name));
  assert.deepEqual(validateProject(project), [], 'the default list is just sample');
  assert.equal(validateProject({ ...project, world: { ...project.world, generator: 'cave' } }).length, 1);
  assert.equal(bootProject({ ...project, world: { ...project.world, generator: 'cave' } }).state !== undefined, true);
  assert.throws(() => bootProject({ ...project, world: { ...project.world, generator: 'maze' } }), /cave/);
});

test('the sample generator is unchanged by going through the registry', () => {
  const a = generateWorld('sample', 7, options);
  const b = generateSampleWorld({ ...options, seed: 7 });
  assert.deepEqual(a.tiles, b.tiles);
  assert.deepEqual(a.spawn, b.spawn);
});

for (const name of ['sample', 'cave', 'islands', 'town']) {
  test(`${name}: deterministic, spawn on open ground connected to every beacon`, () => {
    for (let seed = 1; seed <= 40; seed++) {
      const map = generateWorld(name, seed, options);
      const again = generateWorld(name, seed, options);
      assert.deepEqual(map.tiles, again.tiles);
      assert.deepEqual(map.regions, again.regions);
      assert.deepEqual(map.spawn, again.spawn);
      assert.equal(map.tiles.length, options.width * options.height);
      const sx = Math.floor(map.spawn.x);
      const sy = Math.floor(map.spawn.y);
      assert.equal(TILES[map.tiles[sy * map.width + sx]!]!.solid, false, `seed ${seed}: spawn is open`);
      const seen = reach(map);
      const beacons = [...map.tiles].flatMap((t, i) => (t === TILE.beacon ? [i] : []));
      assert.ok(beacons.length >= options.regions.length, `seed ${seed}: a beacon per region`);
      for (const i of beacons) assert.ok(seen.has(i), `seed ${seed}: beacon at ${i} is reachable`);
    }
  });
}

test('different seeds give different worlds', () => {
  for (const name of ['cave', 'islands', 'town']) assert.notDeepEqual(generateWorld(name, 1, options).tiles, generateWorld(name, 2, options).tiles, name);
});

// ---- W-11: islands, cave and town, a thousand seeds each ---------------------------------------------

const SEEDS = 1000;
const REGIONS = [{ name: 'A', hue: 10 }, { name: 'B', hue: 120 }, { name: 'C', hue: 240 }, { name: 'D', hue: 300 }];
const SIZES = [
  { width: 64, height: 40, regions: REGIONS.slice(0, 3) },
  { width: 40, height: 30, regions: REGIONS },
  { width: 24, height: 18, regions: REGIONS.slice(0, 2) },
  { width: 16, height: 16, regions: REGIONS.slice(0, 1) },
];

/** The cell indices that hold a beacon. */
const beaconsOf = (map: WorldMap): number[] => [...map.tiles].flatMap((t, i) => (t === TILE.beacon ? [i] : []));

/** The size and regions a seed asks for: half the seeds take one of the fixed shapes, the others any size the format allows up to 80 by 48 and one to eight regions. */
function optionsFor(seed: number) {
  if (seed % 2 === 1) return SIZES[(seed >> 1) % SIZES.length]!;
  const hashed = (k: number) => Math.floor(hash(seed, k, 11) * 1e6);
  return { width: 16 + (hashed(1) % 65), height: 16 + (hashed(2) % 33), regions: Array.from({ length: 1 + (hashed(3) % 8) }, (_, i) => ({ name: `R${i}`, hue: (i * 37) % 360 })) };
}

for (const name of ['cave', 'islands', 'town']) {
  test(`${name}: a thousand seeds give the same map twice, a valid map, a start on open ground, a beacon in each region and every beacon reachable; a map too small is refused by name`, () => {
    const seen = new Set<string>();
    let made = 0;
    let refused = 0;
    const project = generatedStarter();
    for (let seed = 1; seed <= SEEDS; seed++) {
      const o = optionsFor(seed);
      let map: WorldMap;
      try {
        map = generateWorld(name, seed, o);
      } catch (error) {
        assert.ok(error instanceof RangeError && /needs a larger map/.test(error.message), `${name} ${seed} (${o.width} by ${o.height}, ${o.regions.length} regions): ${String(error)}`);
        assert.throws(() => generateWorld(name, seed, o), /needs a larger map/, 'refused the same way twice');
        refused++;
        continue;
      }
      made++;
      const again = generateWorld(name, seed, o);
      assert.deepEqual([map.tiles, map.regions, map.spawn], [again.tiles, again.regions, again.spawn], `${name} ${seed}: not the same twice`);
      assert.equal(map.width * map.height, map.tiles.length);
      assert.equal(map.regionTable.length, o.regions.length);
      const spawn = Math.floor(map.spawn.y) * map.width + Math.floor(map.spawn.x);
      assert.equal(TILES[map.tiles[spawn]!]!.solid, false, `${name} ${seed}: the start is open ground`);
      assert.notEqual(map.tiles[spawn], TILE.beacon, `${name} ${seed}: the start is not on a beacon`);
      const reached = reach(map);
      const beacons = beaconsOf(map);
      assert.equal(beacons.length, o.regions.length, `${name} ${seed}: one beacon for each region`);
      assert.deepEqual(beacons.map(i => map.regions[i]).sort(), o.regions.map((_, r) => r), `${name} ${seed}: each beacon stands in its own region`);
      for (const i of beacons) assert.ok(reached.has(i), `${name} ${seed}: the beacon at ${i} is reachable`);
      for (let r = 0; r < o.regions.length; r++) assert.ok(map.regions.includes(r), `${name} ${seed}: region ${r} has ground`);
      // Valid as a baked map file, and as the world of a project: the validator finds nothing to say.
      const source = mapFromWorld(map, UNDER);
      assert.deepEqual(validateMap(encodeMap({ ...source, name: 'baked', tileset: 'frontier', generated: { generator: name, seed }, regionIds: source.regionIds }), { kinds: TILES.length }), [], `${name} ${seed}: the baked map is valid`);
      assert.deepEqual(validateProject({ ...project, tasks: [], events: [], world: { generator: name, seed, width: o.width, height: o.height, regions: o.regions } }, generatorNames()), [], `${name} ${seed}: the project is valid`);
      if (seed % SIZES.length === 1 && o === SIZES[0]) seen.add(map.tiles.join());
    }
    assert.ok(made >= 700, `${name}: ${made} of ${SEEDS} seeds made a world; ${refused} were refused as too small`);
    assert.ok(seen.size > 100, `${name}: seeds give different maps (${seen.size})`);
  });

  test(`${name}: the map passes validation as a project's world, as a baked map file, and boots`, () => {
    const project = generatedStarter();
    for (const seed of [1, 2, 3, 20261124]) {
      const world = { ...project.world, generator: name, seed, width: 64, height: 40, regions: REGIONS.slice(0, 3) };
      const stored = { ...project, world, tasks: [], events: [] };
      assert.deepEqual(validateProject(stored, generatorNames()), [], `${name} ${seed}: the project is valid`);
      const { state } = bootProject(stored);
      assert.equal(state.map.width, 64);
      const map = generateWorld(name, seed, world);
      const file = encodeMap({ ...mapFromWorld(map, UNDER), name: 'baked', tileset: 'frontier', generated: { generator: name, seed }, regionIds: mapFromWorld(map, UNDER).regionIds });
      assert.deepEqual(validateMap(file), [], `${name} ${seed}: the baked map file is valid`);
    }
  });
}

test('a map too small for its regions is refused with a sentence, and the largest map is made', () => {
  const crowded = { width: 16, height: 16, regions: Array.from({ length: 12 }, (_, i) => ({ name: `R${i}`, hue: i * 20 })) };
  assert.throws(() => generateWorld('islands', 1, crowded), /needs a larger map/);
  assert.throws(() => generateWorld('town', 1, crowded), /needs a larger map/);
  assert.throws(() => generateWorld('cave', 1, crowded), /needs a larger map/);
  assert.throws(() => generateWorld('town', 1, { width: 16, height: 16, regions: REGIONS }), /needs a larger map/, 'four districts of four tiles do not fit a town');
  for (const name of ['islands', 'town', 'cave']) {
    const map = generateWorld(name, 7, { width: 255, height: 255, regions: REGIONS });
    assert.equal(map.tiles.length, 255 * 255);
    assert.equal(beaconsOf(map).length, REGIONS.length);
  }
});

test('the generators differ in kind: islands are mostly sea, a cave is rock with open tunnels, a town has walls and streets', () => {
  const share = (map: WorldMap, key: string) => [...map.tiles].filter(t => t === TILE[key]).length / map.tiles.length;
  assert.ok(share(generateWorld('islands', 5, options), 'water') > 0.4);
  assert.ok(share(generateWorld('cave', 5, options), 'rock') > 0.15);
  const town = generateWorld('town', 5, options);
  assert.ok(share(town, 'rock') > 0.2 && share(town, 'path') > 0.05);
});
