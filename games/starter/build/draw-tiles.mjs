// Draws the starter project's tileset as data and writes it to games/starter/art/frontier-tiles.png.
// The picture is made only from the rules below and the colours in project.json, so the PNG is
// reproducible: tests/atlas.test.ts redraws it and compares byte for byte.
//
//   node games/starter/build/draw-tiles.mjs            write the PNG (and print the atlas block project.json carries)
//   node games/starter/build/draw-tiles.mjs --check    compare the PNG on disk with a fresh drawing
//
// Each tile is sixteen pixels square and is meant to read in three ways: in gray (the tiles differ
// in lightness and in shape, not only in hue), in one hue (the same, because the reveal's middle
// stage keeps one hue), and in full colour (the base colours stay close to project.json's).

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, requireNode } from '../../../tools/lib.mjs';
import { encodePng } from '../../../tools/png.mjs';

requireNode();

export const SIZE = 16;
const COLS = 16;
/** The game folder this drawing belongs to: the one above build/. */
const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART_DIR = join(GAME, 'art');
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

/** A doorway: planks hung in a dark frame, a latch on the right, and the doorstep worn pale along the bottom. */
function door({ color: c, accent: a }) {
  return grid((x, y) => {
    if (x < 2 || x > 13 || y < 1) return scale(a, 0.42);
    if (y > 13) return light(a, 0.34 + h(x, y, 22) * 0.1);
    if (x === 10 && y >= 7 && y <= 8) return light(a, 0.62);
    const plank = Math.floor((x - 2) / 3);
    if ((x - 2) % 3 === 2) return scale(c, 0.6);
    return scale(c, (0.86 + h(plank, 20, 20) * 0.28) * (h(x, y, 21) < 0.08 ? 0.84 : 1));
  });
}

/** An interior floor: boards laid in rows, each row's joints in different places. */
function floor({ color: c, accent: a }) {
  return grid((x, y) => {
    const row = Math.floor(y / 4);
    const edge = y % 4 === 3;
    const joint = (x + row * 5) % 11 === 0;
    if (edge || joint) return scale(a, 0.62);
    return scale(c, 0.88 + h(row, Math.floor((x + row * 5) / 11), 23) * 0.2 + (h(x, y, 24) < 0.06 ? -0.06 : 0));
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

// ---- the figures: pixel rows with a letter per colour ------------------------
// A figure is a sixteen by sixteen cell with see-through background and its feet on the bottom
// row. Like the tiles it is meant to read in gray (outline dark, hair and trousers darker,
// tunic middle, skin light), in one hue (the same differences) and in full colour (PALETTE).

const PALETTE = {
  o: [0.13, 0.1, 0.14], // outline
  h: [0.64, 0.38, 0.14], // hair
  H: [0.8, 0.55, 0.25], // hair, lit
  s: [0.96, 0.78, 0.62], // skin
  S: [0.8, 0.58, 0.44], // skin, shaded
  e: [0.1, 0.08, 0.12], // eye
  t: [0.2, 0.4, 0.8], // tunic
  T: [0.45, 0.65, 0.98], // tunic, lit
  u: [0.13, 0.26, 0.58], // tunic, shaded
  r: [1, 0.55, 0.3], // scarf
  p: [0.2, 0.18, 0.32], // trousers
  b: [0.24, 0.15, 0.1], // boots and belt
  g: [0.95, 0.78, 0.3], // buckle
  k: [0.7, 0.5, 0.25], // pack
  w: [0.82, 0.62, 0.36], // board
  W: [0.93, 0.78, 0.52], // board, lit
  d: [0.42, 0.28, 0.16], // post
  D: [0.28, 0.18, 0.1], // post, shaded
  m: [0.5, 0.4, 0.26], // earth
};

/** Head, body and the top of the legs for each facing; the last two rows of legs come from the walk frame. */
const SOUTH_TOP = [
  '................',
  '.....oooooo.....',
  '....ohhhhhho....',
  '...ohhHHhhhho...',
  '...ohhhhhhhho...',
  '...ohssssssho...',
  '...ohsessesho...',
  '....ossssSso....',
  '.....orrrro.....',
  '..outtTtttttuo..',
  '..outtttttttuo..',
  '..osbbbggbbbso..',
  '...opppppppppo..',
  '...opppooopppo..',
];
const NORTH_TOP = [
  '................',
  '.....oooooo.....',
  '....ohhhhhho....',
  '...ohhhhhhhho...',
  '...ohhhHhhhho...',
  '...ohhhhhhhho...',
  '...ohhhhhhhho...',
  '....ohhhhhho....',
  '.....oSSSSo.....',
  '..outkkkkkktuo..',
  '..outkkkkkktuo..',
  '..osbbbbbbbbso..',
  '...opppppppppo..',
  '...opppooopppo..',
];
const EAST_TOP = [
  '................',
  '....oooooo......',
  '...ohhhhhho.....',
  '..ohhhhhhhho....',
  '..ohhhhhhhsso...',
  '..ohhhhhhssso...',
  '..ohhhhhhssseo..',
  '...ohhhhhssso...',
  '....ohhsssso....',
  '.....orrrrro....',
  '....ottTtttuo...',
  '....otttttsuo...',
  '....obbgbbbso...',
  '....oppppppo....',
];
/** The two bottom rows of the legs, one pair for each of the two walk frames. */
const SOUTH_LEGS = [['...obbboopppo...', '...obbbo.ooo....'], ['...opppoobbbo...', '....ooo.obbbo...']];
const EAST_LEGS = [['....oppo.oppo...', '...obbo..obbbo..'], ['....oppo.oppo...', '..obbbo..obbo...']];

const SIGNPOST = [
  '................',
  '................',
  '..oooooooooooo..',
  '..owWWWWWWWWwo..',
  '..owwDDwDDDwwo..',
  '..owwwwwwwwwwo..',
  '..owwDDDDDDwwo..',
  '..owwwwwwwwwwo..',
  '..oDDDDDDDDDDo..',
  '..oooooooooooo..',
  '......odDo......',
  '......odDo......',
  '......odDo......',
  '....ommmmmmo....',
  '...ommmmmmmmo...',
  '....oooooooo....',
];

/** Rows of letters as the colours a cell is made of; `.` is see-through (null). */
const letters = rows => {
  if (rows.length !== SIZE || rows.some(r => r.length !== SIZE)) throw new Error(`a figure must be ${SIZE} rows of ${SIZE} letters`);
  return rows.map(r => [...r].map(c => {
    if (c === '.') return null;
    if (!(c in PALETTE)) throw new Error(`no colour for the letter '${c}'`);
    return PALETTE[c];
  }));
};

/** The ids of the starter's figures and the cells they use: the player's walk frames for each facing, and the signpost. */
const FIGURE_COLS = ['traveler-south-0', 'traveler-south-1', 'traveler-north-0', 'traveler-north-1', 'traveler-east-0', 'traveler-east-1', 'signpost'];
const figureCells = () => [
  ...[0, 1].map(f => letters([...SOUTH_TOP, ...SOUTH_LEGS[f]])),
  ...[0, 1].map(f => letters([...NORTH_TOP, ...SOUTH_LEGS[f]])),
  ...[0, 1].map(f => letters([...EAST_TOP, ...EAST_LEGS[f]])),
  letters(SIGNPOST),
];

/** The atlas: its pixels, and the `atlas` block a tileset in project.json carries. `kinds` is that tileset's kind list. */
export function drawAtlas(kinds) {
  const byKey = Object.fromEntries(kinds.map(k => [k.key, k]));
  const rows = EDGED.length + 2;
  const width = COLS * SIZE;
  const height = rows * SIZE;
  const data = new Uint8ClampedArray(width * height * 4);
  const cells = [];
  const place = (name, col, row, px) => {
    cells.push({ name, col, row });
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = ((row * SIZE + y) * width + col * SIZE + x) * 4;
        // A null pixel stays see-through (all four bytes zero).
        if (px[y][x] === null) continue;
        for (let k = 0; k < 3; k++) data[i + k] = Math.round(Math.min(1, Math.max(0, px[y][x][k])) * 255);
        data[i + 3] = 255;
      }
    }
  };
  const draw = { path, sand, water, tallgrass, grass, tree, rock, beacon, door, floor };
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
  // The building kinds sit two cells after the beacon, so every older cell and the free cell before them stay where they were.
  if (byKey.door) place('door', 8, EDGED.length, door(byKey.door));
  if (byKey.floor) place('floor', 9, EDGED.length, floor(byKey.floor));
  figureCells().forEach((px, col) => place(FIGURE_COLS[col], col, EDGED.length + 1, px));
  const spec = {
    file: FILE,
    size: SIZE,
    cells,
    kinds: [
      ...kinds.map(k => k.key).filter(k => ['grass', 'path', 'tallgrass', 'water', 'tree', 'rock', 'sand', 'beacon', 'door', 'floor'].includes(k)).map(key => ({
        key,
        cell: key,
        ...(key === 'tree' || key === 'rock' ? { face: `${key}-face` } : {}),
        ...(EDGED.includes(key) ? { edges: true } : {}),
      })),
    ],
    sprites: [
      { id: 'traveler', south: ['traveler-south-0', 'traveler-south-1'], north: ['traveler-north-0', 'traveler-north-1'], east: ['traveler-east-0', 'traveler-east-1'], mirrorWest: true },
      { id: 'signpost', south: ['signpost'], north: ['signpost'], east: ['signpost'], mirrorWest: true },
    ],
  };
  return { image: { width, height, data }, spec };
}

/** The starter project's kind list, read from project.json. */
export function starterKinds() {
  return JSON.parse(readFileSync(join(GAME, 'project.json'), 'utf8')).tilesets[0].kinds;
}

if (isMain(import.meta.url)) {
  const { image, spec } = drawAtlas(starterKinds());
  const png = encodePng(image);
  if (process.argv.includes('--check')) {
    if (!readFileSync(join(ART_DIR, FILE)).equals(png)) {
      console.log(`FAIL games/starter/art/${FILE} differs from a fresh drawing; run node games/starter/build/draw-tiles.mjs`);
      process.exit(1);
    }
    console.log('ok the tileset matches its drawing');
  } else {
    mkdirSync(ART_DIR, { recursive: true });
    writeFileSync(join(ART_DIR, FILE), png);
    console.log(`wrote games/starter/art/${FILE} (${image.width}x${image.height}); the atlas block for project.json is:`);
    console.log(JSON.stringify(spec));
  }
}
