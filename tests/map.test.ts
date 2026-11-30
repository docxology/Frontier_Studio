import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLLISION, LAYER_NAMES, MAP_FORMAT, MapError, decodeMap, encodeMap, encodeRow, formatMap, parseRow, validateMap, NO_OBJECT } from '../src/content/map.ts';
import { migrate } from '../src/content/migrate.ts';
import { PROJECT_FORMAT, validateProject } from '../src/content/project.ts';
import { ProjectError, bootProject } from '../src/runtime/boot.ts';
import { NO_OBJECT as WORLD_NO_OBJECT, defaultKindDefs, mapFromWorld } from '../src/world/authored.ts';
import { generateSampleWorld } from '../src/world/generate.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { kindAt, solidAt } from '../src/world/map.ts';
import { TILES } from '../src/world/tiles.ts';
import { STARTER_GENERATOR, coreStarter, gameFile, generatedStarter } from './support/project.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { bake, bakeOver, handPlaced } from '../tools/bake-map.mjs';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const starterMap = (): Record<string, any> => structuredClone(coreStarter().maps.meadow as Record<string, any>);
const v1 = (): Record<string, any> => JSON.parse(readFileSync(new URL('./support/starter-v1.json', import.meta.url), 'utf8'));
// The starter's core lists a second map, the hut; every check of the meadow supplies it as it is.
const HUT = { hut: coreStarter().maps.hut };
const problemsFor = (map: unknown) => validateProject(coreStarter().stored, generatorNames(), { ...HUT, meadow: map });

test('rows round-trip through run-length coding, and single cells carry no count', () => {
  const row = [0, 0, 0, 4, 4, 1, 255, 255, 255, 255, 3];
  assert.equal(encodeRow(row), '0x3 4x2 1 255x4 3');
  assert.deepEqual(parseRow('0x3 4x2 1 255x4 3', row.length), row);
  assert.equal(encodeRow([]), '');
  for (const bad of ['0x', 'x3', '1x0', '300', '1 2 3', '0x3 0x3 0x3 0x3']) assert.equal(typeof parseRow(bad, 6), 'string', bad);
  assert.equal(typeof parseRow(5, 6), 'string');
});

test('a map file decodes and encodes back to the same bytes of text', () => {
  const text = readFileSync(gameFile('maps/meadow.json'), 'utf8');
  const file = JSON.parse(text);
  const decoded = decodeMap(file, { kinds: TILES.length + 2 }); // the built-in kinds and the starter's door and floor
  assert.equal(decoded.width * decoded.height, decoded.ground.length);
  assert.equal(formatMap(encodeMap(decoded)), text);
  assert.deepEqual(decodeMap(JSON.parse(formatMap(encodeMap(decoded))), { kinds: TILES.length + 2 }), decoded);
  assert.equal(file.format, MAP_FORMAT);
  assert.deepEqual(Object.keys(file.layers), [...LAYER_NAMES]);
  assert.equal(NO_OBJECT, WORLD_NO_OBJECT, 'content and world agree on the empty-object value');
});

test('a hand-built map survives encode and decode with every layer intact', () => {
  const width = 16;
  const height = 16;
  const cells = width * height;
  const layer = (f: (i: number) => number) => Uint8Array.from({ length: cells }, (_, i) => f(i));
  const map = {
    name: 'tiny', width, height, tileset: 'frontier', regions: [{ name: 'A', hue: 10 }, { name: 'B', hue: 200 }],
    ground: layer(i => i % 7), objects: layer(i => (i % 5 === 0 ? 4 : NO_OBJECT)), collision: layer(i => i % 3),
    regionIds: layer(i => (i % width < 8 ? 0 : 1)), encounters: layer(i => (i % 11 === 0 ? 9 : 0)),
  };
  const back = decodeMap(JSON.parse(JSON.stringify(encodeMap(map))), { kinds: 8 });
  assert.deepEqual(back, map);
});

test('a bad map file reports every problem with a path into the file', () => {
  const m = starterMap();
  m.format = 7;
  m.name = 'Bad Name';
  m.width = 8;
  m.regions[1].hue = 400;
  m.layers.ground[2] = '0x59';
  m.layers.ground[3] = '0x30 99x30';
  m.layers.objects.pop();
  m.layers.collision[0] = '3x60';
  m.layers.regions[5] = '9x60';
  m.layers.encounters[1] = 'nope';
  m.layers.walls = [];
  const paths = problemsFor(m).map(p => p.path);
  for (const path of ['maps/meadow.json#format', 'maps/meadow.json#name', 'maps/meadow.json#width', 'maps/meadow.json#regions[1].hue', 'maps/meadow.json#layers.objects', 'maps/meadow.json#layers.walls']) {
    assert.ok(paths.includes(path), `${path} in ${paths.join(', ')}`);
  }
  // With a bad width the rows cannot be measured, so the file reports the width and not a flood of row errors.
  assert.equal(paths.some(p => p.includes('layers.ground[')), false);

  const n = starterMap();
  n.layers.ground[3] = '0x30 99x30';
  n.layers.collision[0] = '3x60';
  n.layers.regions[5] = '9x60';
  n.layers.encounters[1] = 'nope';
  n.layers.ground[2] = '0x59';
  const found = problemsFor(n);
  assert.deepEqual(found.map(p => p.path), ['maps/meadow.json#layers.ground[2]', 'maps/meadow.json#layers.ground[3]', 'maps/meadow.json#layers.collision[0]', 'maps/meadow.json#layers.regions[5]', 'maps/meadow.json#layers.encounters[1]']);
  assert.match(found[0]!.message, /covers 59 cells, expected 60/);
  assert.match(found[1]!.message, /cell 30 holds 99; expected a tile kind id from 0 to 9/);
  assert.match(found[2]!.message, /0 \(the tile decides\), 1 \(blocked\) or 2 \(open\)/);
  assert.match(found[3]!.message, /region id from 0 to 2/);
  assert.match(found[4]!.message, /'nope'/);
  assert.deepEqual(validateMap(null), [{ path: '', message: 'a map file is a JSON object' }]);
  assert.throws(() => decodeMap(n, { kinds: 8 }), MapError);
});

test('the project checks its map files: missing, misnamed, unknown tileset, start tile', () => {
  const { stored } = coreStarter();
  const check = (maps: Record<string, unknown>, project: unknown = stored) => validateProject(project, generatorNames(), maps);
  assert.deepEqual(check({ ...HUT, meadow: starterMap() }), []);
  assert.deepEqual(check({}).map(p => p.path), ['world.maps[0]', 'world.maps[1]']);
  assert.deepEqual(validateProject(stored, generatorNames()), [], 'without map files only the project itself is checked');

  const renamed = { ...starterMap(), name: 'other' };
  assert.deepEqual(check({ ...HUT, meadow: renamed }).map(p => p.path), ['maps/meadow.json#name']);
  const wrongSet = { ...starterMap(), tileset: 'nope' };
  assert.deepEqual(check({ ...HUT, meadow: wrongSet }).map(p => p.path), ['maps/meadow.json#tileset']);

  const outside = { ...stored, world: { ...stored.world, start: { map: 'meadow', x: 200, y: 3 } } };
  assert.match(check({ ...HUT, meadow: starterMap() }, outside)[0]!.message, /outside the 60 by 36 map/);
  const onTree = { ...stored, world: { ...stored.world, start: { map: 'meadow', x: 0, y: 0 } } };
  assert.equal(check({ ...HUT, meadow: starterMap() }, onTree)[0]!.path, 'world.start');
  const elsewhere = { ...stored, world: { ...stored.world, start: { map: 'nowhere', x: 3, y: 3 } } };
  assert.deepEqual(check({ ...HUT, meadow: starterMap() }, elsewhere).map(p => p.path), ['world.start.map']);

  assert.throws(() => bootProject(stored, { maps: { meadow: null } }), ProjectError);
  assert.throws(() => bootProject(stored), (e: unknown) => e instanceof ProjectError && /maps\/meadow\.json was not supplied/.test(e.message));
});

test('a world is generated or authored, never both and never neither', () => {
  const { stored } = coreStarter();
  const both = { ...stored, world: { ...stored.world, generator: 'sample', seed: 1 } };
  assert.deepEqual(validateProject(both, generatorNames()).map(p => p.path), ['world.generator', 'world.seed']);
  const neither = { ...stored, world: {} };
  assert.deepEqual(validateProject(neither, generatorNames()).map(p => p.path), ['world.generator', 'world.seed', 'world.width', 'world.height', 'world.regions']);
  assert.deepEqual(validateProject(generatedStarter(), generatorNames()), []);
  assert.equal(validateProject({ ...stored, world: 5 }, generatorNames())[0]!.path, 'world');
  const dup = { ...stored, world: { ...stored.world, maps: ['meadow', 'meadow'] } };
  assert.deepEqual(validateProject(dup, generatorNames()).map(p => p.path), ['world.maps[1]']);
});

test('tilesets are validated, and need a solid wall for the edge of the world', () => {
  const { stored } = coreStarter();
  const kind = { key: 'moss', solid: false, wall: false, color: [0.1, 0.2, 0.3], accent: [0.4, 0.5, 0.6] };
  const bad = { ...stored, tilesets: [{ id: 'x', kinds: [{ ...kind, color: [2, 0, 0], solid: 'yes' }, { ...kind }] }] };
  assert.deepEqual(validateProject(bad, generatorNames()).map(p => p.path), ['tilesets[0].kinds[0].solid', 'tilesets[0].kinds[0].color[0]', 'tilesets[0].kinds[1].key', 'tilesets[0].kinds']);
  const dup = { ...stored, tilesets: [stored.tilesets[0], stored.tilesets[0]] };
  assert.deepEqual(validateProject(dup, generatorNames()).map(p => p.path), ['tilesets[1].id']);
});

test('the starter tileset lists the built-in tile kinds, then the building kinds', () => {
  const { atlas: _art, ...tileset } = coreStarter().stored.tilesets[0]; // the drawn art is tests/atlas.test.ts's concern
  // `tall` only matters to a view that draws figures (tests/figures.test.ts), not to the kinds themselves.
  const kinds = tileset.kinds.map(({ tall: _tall, ...kind }: Record<string, unknown>) => kind);
  const builtIn = defaultKindDefs();
  assert.deepEqual({ ...tileset, kinds: kinds.slice(0, builtIn.length) }, { id: 'frontier', kinds: builtIn });
  // The door and the floor of the hut (W-06) follow, so every built-in kind keeps its id.
  assert.deepEqual(kinds.slice(builtIn.length).map((k: Record<string, unknown>) => [k.key, k.solid, k.wall, k.roofed === true]), [['door', false, false, false], ['floor', false, false, true]]);
});

test('the baked starter map equals the generated world tile for tile', () => {
  const { maps } = coreStarter();
  const file = maps.meadow as Record<string, any>;
  assert.deepEqual(file.generated, { generator: 'sample', seed: STARTER_GENERATOR.seed });
  assert.deepEqual(file.regions, STARTER_GENERATOR.regions);
  const generated = generateSampleWorld(STARTER_GENERATOR);
  const { state, project } = bootFromFiles();
  const map = state.map;
  assert.equal(map.width, generated.width);
  assert.equal(map.height, generated.height);
  // The hut's door (W-06) and the stones either side of it are placed by hand on the meadow; everything else is the generated world.
  const hand: [number, number][] = [[20, 4], [21, 4], [22, 4], [20, 5], [21, 5], [22, 5]];
  const handCells = new Set(hand.map(([x, y]) => y * map.width + x));
  const differing = Array.from(map.tiles, (t, i) => (t === generated.tiles[i] ? -1 : i)).filter(i => i >= 0);
  assert.deepEqual(differing, [...handCells].sort((a, b) => a - b), 'only the hand-placed cells differ from the generated world');
  assert.equal(kindAt(map, 21, 5).key, 'door');
  assert.deepEqual(map.tiles.map((t, i) => (handCells.has(i) ? generated.tiles[i]! : t)), generated.tiles);
  assert.deepEqual(map.regions, generated.regions);
  assert.deepEqual(map.regionTable, generated.regionTable);
  assert.deepEqual(map.spawn, generated.spawn);
  assert.deepEqual(project.world, { maps: ['meadow', 'hut'], start: { map: 'meadow', x: 10, y: 18 } });
  for (let y = -2; y < map.height + 2; y++) {
    for (let x = -2; x < map.width + 2; x++) {
      if (handCells.has(y * map.width + x)) continue;
      assert.equal(kindAt(map, x, y).key, kindAt(generated, x, y).key);
      assert.equal(solidAt(map, x, y), kindAt(generated, x, y).solid);
    }
  }
  // Baking again reproduces the committed file, so the tool and the file cannot drift apart.
  const again = bake({ ...STARTER_GENERATOR, regions: [...STARTER_GENERATOR.regions], name: 'meadow' });
  const { entities: _authored, warps: _warps, ...generatedPart } = file;
  // The encounter layer is painted by hand (tools/paint-encounters.mjs), and the hut's door and its stones and warp are placed by hand; none is generated.
  const objects = Uint8Array.from(decodeMap(file, { kinds: 10 }).objects);
  for (const [x, y] of hand) objects[y * map.width + x] = NO_OBJECT; // back to what the generator put there, which is nothing
  assert.deepEqual(again.file, { ...generatedPart, layers: { ...generatedPart.layers, encounters: again.file.layers.encounters, objects: again.file.layers.objects } });
  assert.deepEqual(handPlaced(file), [{ x: 20, y: 4, kind: 5 }, { x: 21, y: 4, kind: 5 }, { x: 22, y: 4, kind: 5 }, { x: 20, y: 5, kind: 5 }, { x: 21, y: 5, kind: 8 }, { x: 22, y: 5, kind: 5 }], 'the tool finds the hand-placed objects');
  assert.deepEqual(bake({ ...STARTER_GENERATOR, regions: [...STARTER_GENERATOR.regions], name: 'meadow', entities: file.entities, warps: file.warps, stamps: handPlaced(file), encounters: decodeMap(file, { kinds: 10 }).encounters }).file, file, 'baking with what the author added gives the committed file');
  assert.deepEqual(objects.filter(v => v !== NO_OBJECT).length, decodeMap(again.file).objects.filter(v => v !== NO_OBJECT).length);
  assert.deepEqual(again.start, { x: 10, y: 18 });
});

function bootFromFiles() {
  const { stored, maps } = coreStarter();
  return bootProject(stored, { maps });
}

test('baking a generated world and loading it gives back the generated world', () => {
  const world = generateSampleWorld({ seed: 5, width: 40, height: 20, regions: [{ name: 'A', hue: 1 }, { name: 'B', hue: 2 }] });
  const source = mapFromWorld(world, { tree: 'grass', rock: 'grass', beacon: 'path' });
  assert.ok(source.objects.some(v => v !== NO_OBJECT), 'trees became objects');
  const file = encodeMap({ ...source, name: 'five', tileset: 'frontier' });
  const { stored } = coreStarter();
  // The starter's task is about the Fernreach region, which this map does not have.
  const project = { ...stored, tasks: undefined, events: undefined, world: { maps: ['five'], start: { map: 'five', x: Math.floor(world.spawn.x), y: Math.floor(world.spawn.y) } } };
  const booted = bootProject(project, { maps: { five: file } });
  assert.deepEqual(booted.state.map.tiles, world.tiles);
});

test('the collision layer overrides the tile kind, and objects stand above ground', () => {
  const { stored, maps } = coreStarter();
  const file = starterMap();
  const open = (x: number, y: number) => ({ x, y });
  const decoded = decodeMap(file, { kinds: 10 });
  // Block a path tile and open a water tile through the collision layer.
  const pathCell = decoded.ground.findIndex((g, i) => g === 1 && decoded.objects[i] === NO_OBJECT);
  const waterCell = decoded.ground.findIndex((g, i) => g === 3 && decoded.objects[i] === NO_OBJECT);
  assert.ok(pathCell >= 0 && waterCell >= 0);
  decoded.collision[pathCell] = COLLISION.blocked;
  decoded.collision[waterCell] = COLLISION.open;
  const { state } = bootProject(stored, { maps: { ...maps, meadow: encodeMap(decoded) } });
  const at = (i: number) => open(i % decoded.width, Math.floor(i / decoded.width));
  assert.equal(solidAt(state.map, at(pathCell).x, at(pathCell).y), true);
  assert.equal(solidAt(state.map, at(waterCell).x, at(waterCell).y), false);
  assert.equal(kindAt(state.map, at(waterCell).x, at(waterCell).y).solid, true, 'the kind itself is unchanged');
});

test('migration 1 to 2 keeps a generated world exactly and adds an empty tileset list', () => {
  const stored = v1();
  const before = structuredClone(stored);
  const out = migrate(stored) as Record<string, any>;
  assert.deepEqual(stored, before, 'the stored value is untouched');
  assert.equal(out.format, PROJECT_FORMAT);
  assert.equal(PROJECT_FORMAT, 2);
  assert.deepEqual(out.world, stored.world);
  assert.equal(out.world.generator, 'sample');
  assert.deepEqual(out.tilesets, []);
  const { format: _a, tilesets: _b, ...rest } = out;
  const { format: _c, ...original } = stored;
  assert.deepEqual(rest, original, 'nothing else is lost or added');
  assert.deepEqual(validateProject(out, generatorNames()), []);
  const migrated = bootProject(stored);
  assert.deepEqual(migrated.state.map.tiles, generateSampleWorld(STARTER_GENERATOR).tiles);
  assert.equal(migrated.project.format, 2);
});

// ---- tools/bake-map.mjs keeps the heights of a map that is baked again --------------------------------

/** The starter's meadow with heights painted on it the way the workshop writes them: only the parts that have something. */
function meadowWithHeights(): Record<string, any> {
  const file = starterMap();
  const row = (fill: (x: number) => number) => encodeRow(Array.from({ length: file.width }, (_, x) => fill(x)));
  file.heights = {
    walls: Array.from({ length: file.height }, (_, y) => row((x: number) => (y === 12 && x >= 12 && x <= 14 ? 8 : 0))),
    ground: Array.from({ length: file.height }, (_, y) => row((x: number) => (y >= 14 && y <= 15 && x < 4 ? 2 : 0))),
  };
  assert.deepEqual(validateMap(file as never, { kinds: 10 }), []);
  return file;
}
const PARAMS = () => ({ ...STARTER_GENERATOR, regions: [...STARTER_GENERATOR.regions], name: 'meadow' });

test('baking over a map that has heights keeps them, and says so', () => {
  const existing = meadowWithHeights();
  const { file, notes } = bakeOver(PARAMS(), existing);
  assert.deepEqual(file.heights, existing.heights, 'both parts, row for row');
  assert.ok(notes.includes('kept the wall heights and ground levels from the existing file'), notes.join(' | '));
  assert.deepEqual(validateMap(file, { kinds: 10 }), []);
  assert.deepEqual(file, existing, 'baking over the hand-made meadow gives the file it was');
  // One part alone is kept alone.
  const walls = meadowWithHeights();
  delete walls.heights.ground;
  const kept = bakeOver(PARAMS(), walls);
  assert.deepEqual(Object.keys(kept.file.heights), ['walls']);
  assert.ok(kept.notes.includes('kept the wall heights from the existing file'));
  // A map with none has none, and a fresh bake has none.
  assert.equal(bakeOver(PARAMS(), starterMap()).file.heights, undefined);
  assert.equal(bakeOver(PARAMS(), undefined).file.heights, undefined);
  assert.equal(bake(PARAMS()).file.heights, undefined);
});

test('baking at another size cannot keep heights, and says they were dropped', () => {
  const existing = meadowWithHeights();
  const { file, notes } = bakeOver({ ...PARAMS(), width: 70, height: 40 }, { ...existing, regions: existing.regions });
  assert.equal(file.heights, undefined);
  assert.ok(notes.some((n: string) => /^dropped the heights of the existing file: its size \(60 by 36\) is not the new 70 by 40$/.test(n)), notes.join(' | '));
  assert.deepEqual(validateMap(file, { kinds: 10 }), []);
});

test('the command line bakes over a file with heights and leaves them in it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bake-heights-'));
  try {
    const out = join(dir, 'meadow.json');
    const existing = meadowWithHeights();
    writeFileSync(out, formatMap(existing as never));
    const args = ['--name', 'meadow', '--generator', STARTER_GENERATOR.generator, '--seed', String(STARTER_GENERATOR.seed), '--width', String(STARTER_GENERATOR.width), '--height', String(STARTER_GENERATOR.height), ...STARTER_GENERATOR.regions.flatMap(r => ['--region', `${r.name}:${r.hue}`]), '--out', out];
    const run = spawnSync(process.execPath, [new URL('../tools/bake-map.mjs', import.meta.url).pathname, ...args], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /kept the wall heights and ground levels from the existing file/);
    assert.deepEqual(JSON.parse(readFileSync(out, 'utf8')).heights, existing.heights);
    assert.equal(readFileSync(out, 'utf8'), formatMap(existing as never));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
