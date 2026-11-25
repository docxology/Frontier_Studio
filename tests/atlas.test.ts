// Drawn tile art: the atlas binding, the sampler, auto-tiling, and the starter tileset.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { OPEN_E, OPEN_N, OPEN_S, OPEN_W, edgeMask, variantName } from '../src/render/atlas.ts';
import { tileColor } from '../src/render/textures.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { ProjectError, atlasNames, bootProject } from '../src/runtime/boot.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { type AtlasImage, type AtlasSpec, bindArt } from '../src/world/art.ts';
import { kindAt, type WorldMap } from '../src/world/map.ts';
import { TILES } from '../src/world/tiles.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { FILE, drawAtlas, starterKinds } from '../games/starter/build/draw-tiles.mjs';
import { bootFromDisk, gameFile, projectDir, readProject } from './support/project.ts';
import { decodePng, encodePng } from './support/png.ts';

const kindsOf = (state: { map: WorldMap }) => state.map.kinds!;
const key = (state: { map: WorldMap }, k: string) => kindsOf(state).find(t => t.key === k)!;

test('png: what is written is read back, and every row filter is understood', () => {
  const image = { width: 3, height: 2, data: Uint8ClampedArray.from([...Array(24).keys()].map(i => (i * 11) % 256)) };
  assert.deepEqual(decodePng(encodePng(image)).data, image.data);
  // The same pixels written with the Sub filter on every row, as an encoder other than ours might.
  const stride = 12;
  const raw = Buffer.alloc((stride + 1) * 2);
  for (let y = 0; y < 2; y++) {
    raw[y * (stride + 1)] = 1;
    for (let i = 0; i < stride; i++) raw[y * (stride + 1) + 1 + i] = (image.data[y * stride + i]! - (i >= 4 ? image.data[y * stride + i - 4]! : 0)) & 255;
  }
  const chunk = (type: string, body: Buffer) => {
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length, 0);
    out.write(type, 4, 'latin1');
    body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(3, 0);
  head.writeUInt32BE(2, 4);
  head[8] = 8;
  head[9] = 6;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  assert.deepEqual(decodePng(png).data, image.data);
});

test('auto-tiling: the mask lists the sides that touch another kind, and names pick the cell', () => {
  assert.equal(edgeMask(() => true), 0);
  assert.equal(edgeMask(() => false), OPEN_N | OPEN_E | OPEN_S | OPEN_W);
  assert.equal(edgeMask((dx, dy) => !(dx === 1 && dy === 0)), OPEN_E);
  assert.equal(edgeMask((dx, dy) => dy !== -1), OPEN_N);
  assert.equal(variantName('path', 0), 'path');
  assert.equal(variantName('path', OPEN_N), 'path-n');
  assert.equal(variantName('path', OPEN_W | OPEN_E | OPEN_N), 'path-new');
  const names = new Set<string>();
  for (let m = 0; m < 16; m++) names.add(variantName('x', m));
  assert.equal(names.size, 16);
});

/** A 2x1-cell atlas image: cell `a` red, cell `b` green, cell `c` blue (4 pixels per side). */
function tinyAtlas(): { image: AtlasImage; spec: AtlasSpec } {
  const width = 12;
  const data = new Uint8ClampedArray(width * 4 * 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 12; x++) {
    const i = (y * width + x) * 4;
    data[i + Math.floor(x / 4)] = 255;
    data[i + 3] = 255;
  }
  return {
    image: { width, height: 4, data },
    spec: { file: 'tiny.png', size: 4, cells: [{ name: 'grass', col: 0, row: 0 }, { name: 'grass-n', col: 1, row: 0 }, { name: 'tree', col: 2, row: 0 }], kinds: [{ key: 'grass', cell: 'grass', edges: true }, { key: 'tree', cell: 'tree' }] },
  };
}

test('sampler: a bound kind draws its cell, an edge variant when a side is open, and the base when the variant is undrawn', () => {
  const { state } = bootFromDisk();
  const map = state.map;
  const { image, spec } = tinyAtlas();
  bindArt(map, spec, image);
  const grass = key(state, 'grass');
  // Find a grass cell with grass all round and one with a different kind to its north only.
  let inner: [number, number] | undefined;
  let north: [number, number] | undefined;
  for (let y = 1; y < map.height - 1 && !(inner && north); y++) for (let x = 1; x < map.width - 1; x++) {
    if (kindAt(map, x, y) !== grass) continue;
    const same = (dx: number, dy: number) => kindAt(map, x + dx, y + dy) === grass;
    const mask = edgeMask(same);
    if (mask === 0) inner ??= [x, y];
    if (mask === OPEN_N) north ??= [x, y];
  }
  assert.ok(inner && north, 'the starter map has both kinds of grass cell');
  assert.deepEqual(tileColor(grass, 0.5, 0.5, inner![0], inner![1]), [1, 0, 0]);
  assert.deepEqual(tileColor(grass, 0.5, 0.5, north![0], north![1]), [0, 1, 0]);
  // Any other mask has no drawn variant in the tiny set, so the base cell stands in.
  let other: [number, number] | undefined;
  for (let y = 1; y < map.height - 1 && !other; y++) for (let x = 1; x < map.width - 1; x++) {
    if (kindAt(map, x, y) === grass && ![0, OPEN_N].includes(edgeMask((dx, dy) => kindAt(map, x + dx, y + dy) === grass))) { other = [x, y]; break; }
  }
  assert.ok(other);
  assert.deepEqual(tileColor(grass, 0.5, 0.5, other![0], other![1]), [1, 0, 0]);
  // u and v index texels, and the last texel is reached.
  assert.deepEqual(tileColor(key(state, 'tree'), 0.999, 0.999, 0, 0), [0, 0, 1]);
});

test('sampler: a see-through texel shows the kind colour behind it', () => {
  const { state } = bootFromDisk();
  const data = new Uint8ClampedArray(4 * 4 * 4); // all transparent black
  bindArt(state.map, { file: 't.png', size: 4, cells: [{ name: 'g', col: 0, row: 0 }], kinds: [{ key: 'grass', cell: 'g' }] }, { width: 4, height: 4, data });
  const grass = key(state, 'grass');
  assert.deepEqual(tileColor(grass, 0.3, 0.3, 0, 0), [...grass.color]);
});

test('binding: a cell outside the image, an unknown kind and an undescribed cell are refused with a sentence', () => {
  const { state } = bootFromDisk();
  const { image, spec } = tinyAtlas();
  assert.throws(() => bindArt(state.map, { ...spec, cells: [{ name: 'grass', col: 5, row: 0 }] }, image), /outside the 12x4 image/);
  assert.throws(() => bindArt(state.map, { ...spec, kinds: [{ key: 'lava', cell: 'grass' }] }, image), /no tile kind 'lava'/);
  assert.throws(() => bindArt(state.map, { ...spec, kinds: [{ key: 'grass', cell: 'nope' }] }, image), /names the cell 'nope'/);
  assert.throws(() => bindArt(state.map, spec, { width: 12, height: 4, data: new Uint8ClampedArray(3) }), /expected 192/);
});

test('boot: an atlas the project names but the caller did not supply leaves the procedural textures', () => {
  const { stored, maps, atlases } = readProject();
  const drawn = bootProject(stored, { maps, atlases }).state;
  const plain = bootProject(stored, { maps, atlases: {} }).state;
  const grass = (s: typeof drawn) => key(s, 'tree');
  assert.notDeepEqual(tileColor(grass(drawn), 0.2, 0.7, 3, 3), tileColor(grass(plain), 0.2, 0.7, 3, 3));
  assert.deepEqual(tileColor(grass(plain), 0.2, 0.7, 3, 3), tileColor(TILES[4]!, 0.2, 0.7, 3, 3));
});

test('boot: a bad atlas is a ProjectError that names the tileset', () => {
  const { stored, maps, atlases } = readProject();
  const broken = structuredClone(stored);
  broken.tilesets[0].atlas.kinds[0].cell = 'nope';
  assert.throws(() => bootProject(broken, { maps, atlases }), (e: unknown) => e instanceof ProjectError && e.problems[0]?.path === 'tilesets[0].atlas' && /'nope'/.test(e.message));
});

test('both views draw the starter world from the atlas, and without it from the procedural textures', () => {
  const { stored, maps, atlases } = readProject();
  for (const [draw, w, h] of [[drawTopDown, 240, 160], [drawFirstPerson, 160, 100]] as const) {
    const frames = [atlases, {}].map(a => {
      const { state } = bootProject(stored, { maps, atlases: a });
      state.field.values.fill(1);
      const frame = createFrame(w, h);
      draw(state, frame);
      return frame.data;
    });
    assert.notDeepEqual(frames[0], frames[1]);
  }
  // The same stored project draws the same frame twice: the atlas adds no state.
  const once = bootProject(stored, { maps, atlases }).state;
  const twice = bootProject(stored, { maps, atlases }).state;
  for (const s of [once, twice]) s.field.values.fill(1);
  const [a, b] = [createFrame(240, 160), createFrame(240, 160)];
  drawTopDown(once, a);
  drawTopDown(twice, b);
  assert.deepEqual(a.data, b.data);
});

test('the standing face of a wall comes from its own cell, the top from the other', () => {
  const { state } = bootFromDisk();
  const tree = key(state, 'tree');
  assert.notDeepEqual(tileColor(tree, 0.5, 0.85, 4, 4, true), tileColor(tree, 0.5, 0.85, 4, 4, false));
  const sheet = decodePng(readFileSync(gameFile(`art/${FILE}`)));
  const at = (col: number, row: number, u: number, v: number) => {
    const i = ((row * 16 + Math.floor(v * 16)) * sheet.width + col * 16 + Math.floor(u * 16)) * 4;
    return [sheet.data[i]! / 255, sheet.data[i + 1]! / 255, sheet.data[i + 2]! / 255];
  };
  assert.deepEqual(tileColor(tree, 0.5, 0.85, 4, 4, true), at(2, 4, 0.5, 0.85));
  assert.deepEqual(tileColor(tree, 0.5, 0.85, 4, 4, false), at(1, 4, 0.5, 0.85));
});

test('the starter tileset: every starter kind is drawn, edged ground has all sixteen variants, and the PNG is the tool\'s drawing', () => {
  const { stored } = readProject();
  const atlas = stored.tilesets[0].atlas;
  assert.deepEqual(atlasNames(stored), [FILE]);
  const names = new Set(atlas.cells.map((c: { name: string }) => c.name));
  for (const kind of stored.tilesets[0].kinds) assert.ok(atlas.kinds.some((k: { key: string }) => k.key === kind.key), `${kind.key} has art`);
  for (const k of atlas.kinds.filter((k: { edges?: boolean }) => k.edges)) for (let m = 0; m < 16; m++) assert.ok(names.has(variantName(k.cell, m)), variantName(k.cell, m));
  // project.json carries exactly the block the tool describes, and the PNG is byte for byte its drawing.
  const { image, spec } = drawAtlas(starterKinds());
  assert.deepEqual(atlas, spec);
  assert.ok(readFileSync(new URL(`${projectDir()}/art/${FILE}`, 'file:///')).equals(encodePng(image)), 'run node games/starter/build/draw-tiles.mjs');
});

test('the starter tiles keep the character of their project colours', () => {
  const { stored, atlases } = readProject();
  const sheet = atlases[FILE]!;
  const cells = new Map<string, { col: number; row: number }>(stored.tilesets[0].atlas.cells.map((c: { name: string; col: number; row: number }) => [c.name, c]));
  for (const kind of stored.tilesets[0].kinds as { key: string; color: number[] }[]) {
    const cell = cells.get(kind.key)!;
    const mean = [0, 0, 0];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) for (let k = 0; k < 3; k++) mean[k]! += sheet.data[((cell.row * 16 + y) * sheet.width + cell.col * 16 + x) * 4 + k]! / 255 / 256;
    const distance = Math.hypot(mean[0]! - kind.color[0]!, mean[1]! - kind.color[1]!, mean[2]! - kind.color[2]!);
    assert.ok(distance < 0.3, `${kind.key} strays ${distance.toFixed(2)} from its colour`);
  }
});

test('the project format: an atlas is optional, and a malformed one is reported with a path', () => {
  const { stored, maps } = readProject();
  assert.deepEqual(validateProject(stored, generatorNames(), maps), []);
  const plain = structuredClone(stored);
  delete plain.tilesets[0].atlas;
  assert.deepEqual(validateProject(plain, generatorNames(), maps), []);
  const bad = structuredClone(stored);
  bad.tilesets[0].atlas.file = '../x.png';
  bad.tilesets[0].atlas.size = 0;
  bad.tilesets[0].atlas.kinds[1].cell = 7;
  const paths = validateProject(bad, generatorNames(), maps).map(p => p.path);
  assert.ok(paths.includes('tilesets[0].atlas.file') && paths.includes('tilesets[0].atlas.size') && paths.includes('tilesets[0].atlas.kinds[1].cell'), paths.join(', '));
});
