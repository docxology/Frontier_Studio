// Draws the starter project's tileset as data and writes it to projects/starter/art/frontier-tiles.png.
// The picture is made only from the rules below and the colours in project.json, so the PNG is
// reproducible: tests/atlas.test.ts redraws it and compares byte for byte.
//
//   node tools/draw-tiles.mjs            write the PNG (and print the atlas block project.json carries)
//   node tools/draw-tiles.mjs --check    compare the PNG on disk with a fresh drawing
//
// Each tile is sixteen pixels square and is meant to read in three ways: in gray (the tiles differ
// in lightness and in shape, not only in hue), in one hue (the same, because the reveal's middle
// stage keeps one hue), and in full colour (the base colours stay close to project.json's).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { isMain, requireNode, ROOT } from './lib.mjs';
import { encodePng } from '../tests/support/png.ts';

requireNode();

export const SIZE = 16;
const COLS = 16;
const ART_DIR = join(ROOT, 'projects', 'starter', 'art');
export const FILE = 'frontier-tiles.png';

/** The sides, as the bits src/render/atlas.ts uses, and the letters a variant's name carries. */
const SIDES = [[1, 'n'], [2, 'e'], [4, 's'], [8, 'w']];
/** Kinds drawn with all sixteen edge variants, one row each. */
const EDGED = ['path', 'sand', 'water', 'tallgrass'];

// ---- small colour helpers (arrays of three numbers in [0, 1]) ----------------
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const scale = (c, k) => c.map(v => Math.min(1, v * k));
const WHITE = [1, 1, 1];
const light = (c, t) => mix(c, WHITE, t);

/** Stateless hash of integers to [0, 1): the same drawing every time. */
function h(a, b = 0, c = 0) {
  let x = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  x ^= x >>> 15;
  x = Math.imul(x, 0x2c1b3c6d);
  x ^= x >>> 12;
  x = Math.imul(x, 0x297a2d39);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

// ---- the tiles: each returns sixteen rows of sixteen colours -----------------
const grid = fn => Array.from({ length: SIZE }, (_, y) => Array.from({ length: SIZE }, (_, x) => fn(x, y)));

function grass({ color: c, accent: a }) {
  const px = grid((x, y) => {
    const n = h(x, y, 1);
    return n < 0.14 ? scale(c, 0.84) : n > 0.93 ? light(a, 0.1) : c;
  });
  for (let i = 0; i < 6; i++) {
    const x = 2 + Math.floor(h(i, 2, 2) * 12);
    const y = 3 + Math.floor(h(i, 3, 2) * 10);
    for (const [dx, dy] of [[0, 0], [-1, -1], [1, -1]]) px[y + dy][x + dx] = light(a, 0.12);
    px[y + 1][x] = scale(c, 0.74);
  }
  return px;
}

function path({ color: c, accent: a }) {
  const px = grid((x, y) => (h(x, y, 3) < 0.2 ? a : h(x, y, 4) > 0.95 ? light(c, 0.2) : c));
  for (let i = 0; i < 5; i++) {
    const x = 1 + Math.floor(h(i, 5, 5) * 12);
    const y = 1 + Math.floor(h(i, 6, 5) * 12);
    px[y][x] = px[y][x + 1] = light(c, 0.32);
    px[y + 1][x] = px[y + 1][x + 1] = scale(a, 0.8);
  }
  return px;
}

function tallgrass({ color: c, accent: a }) {
  return grid((x, y) => {
    if (x % 3 === 1) {
      const top = 2 + Math.floor(h(x, 7, 7) * 7);
      if (y >= top) return y < top + 2 ? light(a, 0.18) : y > 12 ? scale(a, 0.8) : a;
    }
    return h(x, y, 8) < 0.3 ? scale(c, 0.7) : scale(c, 0.9);
  });
}

function water({ color: c, accent: a }) {
  const px = grid((x, y) => scale(c, 0.92 + h(x, y, 9) * 0.14));
  const phase = [0, 2.2, 4.1, 1.3];
  for (let r = 0; r < 4; r++) {
    for (let x = 0; x < SIZE; x++) {
      const y = 2 + r * 4 + Math.round(Math.sin((x / SIZE) * 6.2832 + phase[r]));
      if (Math.sin((x / SIZE) * 6.2832 * 2 + r) > -0.2) px[y][x] = a;
      if (y + 1 < SIZE) px[y + 1][x] = scale(c, 0.8);
    }
  }
  return px;
}

function sand({ color: c, accent: a }) {
  const px = grid((x, y) => (h(x, y, 10) < 0.16 ? a : h(x, y, 11) > 0.93 ? light(c, 0.25) : c));
  for (const [row, shift] of [[4, 0], [11, 3]]) {
    for (let x = 0; x < SIZE; x++) {
      const y = row + Math.round(1.5 * Math.sin(((x + shift) / SIZE) * 6.2832 * 2));
      px[y][x] = scale(a, 0.85);
      px[y + 1][x] = light(c, 0.18);
    }
  }
  return px;
}

function tree({ color: c, accent: a }) {
  const floor = scale(c, 0.58);
  return grid((x, y) => {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const r = Math.hypot(dx, dy);
    if (r > 7.2) return floor;
    if (r > 6.1) return scale(c, 0.46);
    if (Math.abs(dx) < 1.2 && Math.abs(dy) < 1.2) return h(x, y, 12) > 0.5 ? a : scale(a, 0.7);
    const lit = Math.hypot(x - 5, y - 5);
    const leaf = h(x, y, 13);
    const k = lit < 3.6 ? 1.5 : lit < 6.5 ? 1.18 : dx + dy > 3 ? 0.78 : 1;
    return scale(c, k * (leaf < 0.2 ? 0.8 : leaf > 0.86 ? 1.12 : 1));
  });
}

function treeFace({ color: c, accent: a }) {
  return grid((x, y) => {
    const edge = 7 + Math.floor(h(x, 14, 14) * 3);
    if (y < edge) return scale(c, h(x, y, 15) < 0.3 ? 0.72 : y < 3 ? 1.45 : 1.15);
    if (y >= 14) return scale(a, 0.55);
    return x % 4 === 0 ? scale(a, 0.62) : x % 4 === 2 ? light(a, 0.14) : a;
  });
}

function rock({ color: c, accent: a }) {
  const body = mix(c, a, 0.3);
  const facet = (x, y) => Math.floor((x * 0.7 + y * 0.9) / 5) * 31 + Math.floor((x * 0.8 - y * 0.5 + 16) / 6);
  return grid((x, y) => {
    const f = facet(x, y);
    if (f !== facet(x + 1, y) || f !== facet(x, y + 1)) return scale(c, 0.52);
    return scale(body, 0.8 + h(f, 16, 16) * 0.4 + (h(x, y, 17) < 0.1 ? -0.08 : 0));
  });
}

function rockFace({ color: c, accent: a }) {
  const body = mix(c, a, 0.25);
  return grid((x, y) => {
    const row = Math.floor(y / 4);
    const xx = (x + (row % 2) * 4) % 8;
    if (y % 4 === 3 || xx === 7) return scale(c, 0.5);
    const brick = row * 4 + Math.floor((x + (row % 2) * 4) / 8);
    return y % 4 === 0 ? light(scale(body, 0.9 + h(brick, 18, 18) * 0.3), 0.18) : scale(body, 0.82 + h(brick, 18, 18) * 0.3);
  });
}

function beacon({ color: c, accent: a }) {
  const ground = mix([0.78, 0.66, 0.44], c, 0.2);
  return grid((x, y) => {
    const r = Math.hypot(x - 7.5, y - 7.5);
    if (r >= 7) return scale(ground, 0.94 + h(x, y, 19) * 0.12);
    if (r >= 6) return scale(c, 0.55);
    if (r >= 3) return Math.hypot(x - 5.5, y - 5.5) < 2.4 ? light(c, 0.45) : c;
    return r < 1 ? light(a, 0.55) : a;
  });
}

/** Colours of every side of a drawn tile that touches a different kind, in the style of each kind. */
const EDGE_STYLE = {
  path: ({ color: c, accent: a }) => [scale(a, 0.62), scale(c, 0.82)],
  sand: ({ color: c }) => [scale(c, 0.7), scale(c, 0.86)],
  water: ({ color: c, accent: a }) => [light(a, 0.62), mix(c, a, 0.55)],
  tallgrass: ({ color: c }) => [scale(c, 0.62), scale(c, 0.8)],
};

/** A base tile with the sides in `mask` worn into a ragged one or two pixel border. */
function withEdges(base, mask, [outer, inner], seed) {
  const px = base.map(row => row.slice());
  for (const [bit, letter] of SIDES) {
    if (!(mask & bit)) continue;
    for (let along = 0; along < SIZE; along++) {
      const depth = 1 + (h(along, seed, bit) < 0.5 ? 1 : 0);
      for (let d = 0; d < depth + 1; d++) {
        const [x, y] = letter === 'n' ? [along, d] : letter === 's' ? [along, SIZE - 1 - d] : letter === 'w' ? [d, along] : [SIZE - 1 - d, along];
        if (d < depth) px[y][x] = d === 0 ? outer : inner;
        else if (h(x, y, seed + 40) < 0.4) px[y][x] = inner;
      }
    }
  }
  return px;
}

const variant = (base, mask) => (mask === 0 ? base : `${base}-${SIDES.filter(([bit]) => mask & bit).map(([, l]) => l).join('')}`);

/** The atlas: its pixels, and the `atlas` block a tileset in project.json carries. `kinds` is that tileset's kind list. */
export function drawAtlas(kinds) {
  const byKey = Object.fromEntries(kinds.map(k => [k.key, k]));
  const rows = EDGED.length + 1;
  const width = COLS * SIZE;
  const height = rows * SIZE;
  const data = new Uint8ClampedArray(width * height * 4);
  const cells = [];
  const place = (name, col, row, px) => {
    cells.push({ name, col, row });
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = ((row * SIZE + y) * width + col * SIZE + x) * 4;
        for (let k = 0; k < 3; k++) data[i + k] = Math.round(Math.min(1, Math.max(0, px[y][x][k])) * 255);
        data[i + 3] = 255;
      }
    }
  };
  const draw = { path, sand, water, tallgrass, grass, tree, rock, beacon };
  EDGED.forEach((key, row) => {
    const base = draw[key](byKey[key]);
    for (let mask = 0; mask < 16; mask++) place(variant(key, mask), mask, row, mask === 0 ? base : withEdges(base, mask, EDGE_STYLE[key](byKey[key]), row));
  });
  place('grass', 0, EDGED.length, grass(byKey.grass));
  place('tree', 1, EDGED.length, tree(byKey.tree));
  place('tree-face', 2, EDGED.length, treeFace(byKey.tree));
  place('rock', 3, EDGED.length, rock(byKey.rock));
  place('rock-face', 4, EDGED.length, rockFace(byKey.rock));
  place('beacon', 5, EDGED.length, beacon(byKey.beacon));
  const spec = {
    file: FILE,
    size: SIZE,
    cells,
    kinds: [
      ...kinds.map(k => k.key).filter(k => ['grass', 'path', 'tallgrass', 'water', 'tree', 'rock', 'sand', 'beacon'].includes(k)).map(key => ({
        key,
        cell: key,
        ...(key === 'tree' || key === 'rock' ? { face: `${key}-face` } : {}),
        ...(EDGED.includes(key) ? { edges: true } : {}),
      })),
    ],
  };
  return { image: { width, height, data }, spec };
}

/** The starter project's kind list, read from project.json. */
export function starterKinds() {
  return JSON.parse(readFileSync(join(ROOT, 'projects', 'starter', 'project.json'), 'utf8')).tilesets[0].kinds;
}

if (isMain(import.meta.url)) {
  const { image, spec } = drawAtlas(starterKinds());
  const png = encodePng(image);
  if (process.argv.includes('--check')) {
    if (!readFileSync(join(ART_DIR, FILE)).equals(png)) {
      console.log(`FAIL projects/starter/art/${FILE} differs from a fresh drawing; run node tools/draw-tiles.mjs`);
      process.exit(1);
    }
    console.log('ok the tileset matches its drawing');
  } else {
    mkdirSync(ART_DIR, { recursive: true });
    writeFileSync(join(ART_DIR, FILE), png);
    console.log(`wrote projects/starter/art/${FILE} (${image.width}x${image.height}); the atlas block for project.json is:`);
    console.log(JSON.stringify(spec));
  }
}
