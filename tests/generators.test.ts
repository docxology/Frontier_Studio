import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { generateWorld, generatorNames } from '../src/world/generators/index.ts';
import type { WorldMap } from '../src/world/map.ts';
import { generateSampleWorld } from '../src/world/generate.ts';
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

test('the registry lists sample and cave and refuses unknown names', () => {
  assert.deepEqual(generatorNames(), ['sample', 'cave']);
  assert.throws(() => generateWorld('nope', 1, options), /sample, cave/);
  assert.throws(() => generateWorld('toString', 1, options), /valid generators/);
});

test('the validator accepts registered names and rejects others, listing the valid ones', () => {
  const project = JSON.parse(readFileSync(new URL('../projects/starter/project.json', import.meta.url), 'utf8'));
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

for (const name of ['sample', 'cave']) {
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

test('different seeds give different caves', () => {
  assert.notDeepEqual(generateWorld('cave', 1, options).tiles, generateWorld('cave', 2, options).tiles);
});
