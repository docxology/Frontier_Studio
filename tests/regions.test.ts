import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeMap, encodeMap, validateMap } from '../src/content/map.ts';
import { validateProject } from '../src/content/project.ts';
import { BLEND_TILES, hueAt, hueDelta, mixHue } from '../src/world/regions.ts';
import type { WorldMap } from '../src/world/map.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { TILES } from '../src/world/tiles.ts';
import { worldFromMap } from '../src/world/authored.ts';
import { generatedStarter } from './support/project.ts';

/** A map of the given width and height whose region id at each cell comes from `of`. */
function mapOf(width: number, height: number, hues: readonly number[], of: (x: number, y: number) => number): WorldMap {
  const regions = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) regions[y * width + x] = of(x, y);
  return { width, height, tiles: new Uint8Array(width * height), regions, regionTable: hues.map((hue, id) => ({ id, name: `r${id}`, hue })), spawn: { x: 1, y: 1 } };
}

const wheel = (a: number, b: number): number => Math.abs(hueDelta(a, b));

/** Samples along a row through the middle of the map in steps of a twentieth of a tile. */
const along = (map: WorldMap, y: number): number[] => {
  const out: number[] = [];
  for (let wx = 0; wx < map.width; wx += 0.05) out.push(hueAt(map, wx, y));
  return out;
};

test('hueDelta and mixHue take the short way round the wheel', () => {
  assert.equal(hueDelta(350, 10), 20);
  assert.equal(hueDelta(10, 350), -20);
  assert.equal(mixHue(350, 10, 0.5), 0);
  assert.equal(mixHue(10, 350, 0.5), 0);
  assert.equal(mixHue(100, 200, 0.5), 150);
  assert.ok(mixHue(0, 359, 0.1) > 358);
});

test('along a line across a border the hue steps are small, and never go the long way round', () => {
  for (const [a, b] of [[128, 208], [350, 10], [10, 350], [20, 300], [0, 180 - 1e-9]] as const) {
    const map = mapOf(30, 8, [a, b], x => (x < 15 ? 0 : 1));
    const line = along(map, 4);
    const gap = wheel(a, b);
    for (let i = 1; i < line.length; i++) {
      assert.ok(wheel(line[i - 1]!, line[i]!) < gap / 8, `step ${i} between ${a} and ${b}`);
    }
    // Every sample lies on the short arc between the two hues.
    const sign = Math.sign(hueDelta(a, b));
    for (const h of line) {
      const from = hueDelta(a, h);
      assert.ok(Math.abs(from) <= gap + 1e-9 && (from === 0 || Math.sign(from) === sign), `${h} is off the short arc from ${a} to ${b}`);
    }
    assert.equal(line[0], a);
    assert.equal(line.at(-1), b);
  }
});

test('the hue is the plain region hue BLEND_TILES inside, and meets halfway on the border', () => {
  const map = mapOf(30, 8, [350, 10], x => (x < 15 ? 0 : 1));
  for (let wx = 0; wx <= 15 - BLEND_TILES; wx += 0.25) assert.equal(hueAt(map, wx, 4), 350);
  for (let wx = 15 + BLEND_TILES; wx < 30; wx += 0.25) assert.equal(hueAt(map, wx, 4), 10);
  assert.ok(wheel(hueAt(map, 15, 4), 0) < 1e-9, 'the border itself is halfway, across 0 and 360');
  assert.ok(hueAt(map, 14.5, 4) > 350 && hueAt(map, 14.5, 4) <= 360, 'just left of the border it has left 350 toward 0');
});

test('hueAt is deterministic, whatever was asked before', () => {
  const map = mapOf(30, 8, [128, 208], x => (x < 15 ? 0 : 1));
  const first = along(map, 3);
  hueAt(map, 29.9, 7.9);
  hueAt(map, -5, -5);
  assert.deepEqual(along(map, 3), first);
  const twin = mapOf(30, 8, [128, 208], x => (x < 15 ? 0 : 1));
  assert.deepEqual(along(twin, 3), first);
});

test('positions outside the map take the nearest edge hue, and rays that never hit give a number', () => {
  const map = mapOf(30, 8, [128, 208], x => (x < 15 ? 0 : 1));
  assert.equal(hueAt(map, -10, 4), 128);
  assert.equal(hueAt(map, 100, 4), 208);
  assert.ok(Number.isFinite(hueAt(map, NaN, Infinity)));
  assert.ok(Number.isFinite(hueAt(map, -Infinity, 4)));
});

test('a corner where three regions meet blends all three, stays continuous, and has no single hue win', () => {
  // Two regions side by side above, one across the whole bottom.
  const map = mapOf(30, 30, [20, 80, 140], (x, y) => (y >= 15 ? 2 : x < 15 ? 0 : 1));
  const at = (x: number, y: number): number => hueAt(map, x, y);
  // Far from the corner each region is itself.
  assert.equal(at(3, 3), 20);
  assert.equal(at(27, 3), 80);
  assert.equal(at(15, 28), 140);
  // On the corner all three show: neither of the top hues alone, nor the bottom one.
  const corner = at(15, 15);
  assert.ok(corner > 50 && corner < 110, `corner hue ${corner} lies between the three, short way`);
  // Walking in a ring around the corner never jumps.
  let prev = at(15 + 2, 15);
  for (let a = 0; a <= 360; a += 1) {
    const h = at(15 + 2 * Math.cos((a * Math.PI) / 180), 15 + 2 * Math.sin((a * Math.PI) / 180));
    assert.ok(wheel(prev, h) < 10, `jump at ${a} degrees: ${prev} to ${h}`);
    prev = h;
  }
});

test('a map with one region is its own hue everywhere', () => {
  const map = mapOf(20, 20, [77], () => 0);
  for (let x = 0; x < 20; x += 1.3) assert.equal(hueAt(map, x, 9.5), 77);
});

// ---- the optional palette fields ----

const TWO = [{ name: 'a', hue: 10 }, { name: 'b', hue: 200 }];
const mapFile = (regions: unknown) => ({ format: 1, name: 'tiny', width: 16, height: 16, tileset: 'frontier', regions, layers: {} });
const regionProblems = (regions: unknown) => validateMap(mapFile(regions)).filter(p => p.path.startsWith('regions'));

test('a map file accepts a palette and stays valid without one', () => {
  assert.deepEqual(regionProblems(TWO), []);
  assert.deepEqual(regionProblems([{ name: 'a', hue: 10, order: { mode: 'clockwise' }, mist: { hue: 30, strength: 0.1 } }]), []);
  assert.deepEqual(regionProblems([{ name: 'a', hue: 10, order: { mode: 'bands', bands: [{ from: 350, to: 20 }, { from: 100, to: 160 }] } }]), []);
});

test('map file palette problems come with paths', () => {
  const paths = (r: unknown) => regionProblems([{ name: 'a', hue: 10 }, r]).map(p => p.path);
  assert.deepEqual(paths({ name: 'b', hue: 20, order: 'both' }), ['regions[1].order']);
  assert.deepEqual(paths({ name: 'b', hue: 20, order: { mode: 'sideways' } }), ['regions[1].order.mode']);
  assert.deepEqual(paths({ name: 'b', hue: 20, order: { mode: 'bands' } }), ['regions[1].order.bands']);
  assert.deepEqual(paths({ name: 'b', hue: 20, order: { mode: 'bands', bands: [] } }), ['regions[1].order.bands']);
  assert.deepEqual(paths({ name: 'b', hue: 20, order: { mode: 'both', bands: [{ from: 1, to: 2 }] } }), ['regions[1].order.bands']);
  assert.deepEqual(paths({ name: 'b', hue: 20, order: { mode: 'bands', bands: [{ from: 10, to: 400 }, { from: 5, to: 5 }] } }), ['regions[1].order.bands[0].to', 'regions[1].order.bands[1]']);
  assert.deepEqual(paths({ name: 'b', hue: 20, mist: { hue: 400, strength: 0.9 } }), ['regions[1].mist.hue', 'regions[1].mist.strength']);
  assert.deepEqual(paths({ name: 'b', hue: 20, mist: 3 }), ['regions[1].mist']);
});

test('a generated world validates the palette with the same paths, once each', () => {
  // Without the starter's tasks and events, which name its own regions.
  const { tasks: _tasks, events: _events, ...base } = generatedStarter();
  const project = (regions: unknown) => ({ ...base, world: { generator: 'sample', seed: 1, width: 40, height: 20, regions } });
  const found = (regions: unknown) => validateProject(project(regions), generatorNames()).map(p => p.path);
  assert.deepEqual(found([{ name: 'a', hue: 10, order: { mode: 'counter' }, mist: { hue: 0, strength: 0.3 } }]), []);
  assert.deepEqual(found([{ name: 'a', hue: 10, order: { mode: 'bands' } }]), ['world.regions[0].order.bands']);
  assert.deepEqual(found([{ name: 'a', hue: 10, order: { mode: 'nope' } }]), ['world.regions[0].order.mode']);
  assert.deepEqual(found([{ name: 'a', hue: 10, mist: { hue: 10, strength: 0.5 } }]), ['world.regions[0].mist.strength']);
  assert.deepEqual(found([{ name: 'a', hue: 10, order: { mode: 'bands', bands: [{ from: 3, to: 3 }] } }]), ['world.regions[0].order.bands[0]']);
});

test('a palette survives encode and decode of a map file, and reaches the runnable world', () => {
  const region = { name: 'a', hue: 10, order: { mode: 'bands' as const, bands: [{ from: 350, to: 20 }] }, mist: { hue: 30, strength: 0.1 } };
  const cells = 16 * 16;
  const map = { name: 'tiny', width: 16, height: 16, tileset: 'frontier', regions: [region], ground: new Uint8Array(cells), objects: new Uint8Array(cells).fill(255), collision: new Uint8Array(cells), regionIds: new Uint8Array(cells), encounters: new Uint8Array(cells) };
  const back = decodeMap(JSON.parse(JSON.stringify(encodeMap(map))), { kinds: 8 });
  assert.deepEqual(back.regions, [region]);
  const world = worldFromMap(back, TILES, { x: 1, y: 1 });
  assert.deepEqual(world.regionTable[0], { id: 0, ...region });
});
