// Draws Cairnpost's tile atlas as data and writes it to games/cairnpost/art/cairnpost-tiles.png. The picture is made
// only from the rules below and the colours of tileset.mjs, so it is reproducible: `checks.mjs` redraws it and
// compares byte for byte.
//
//   node games/cairnpost/build/draw-tiles.mjs            write the PNG
//   node games/cairnpost/build/draw-tiles.mjs --check    compare the PNG on disk with a fresh drawing
//
// Every tile is sixteen pixels square. A wall kind has a top (the cell the plan view draws) and a face (the cell the
// two ground views draw on its standing side). The three murals share one top and the three posts share another, so
// from above they cannot be told apart; their faces differ (a bell, a star and a leaf; one, two and three brass
// bars). Figures are letter-coded pixel rows with a see-through background and their feet on the bottom row.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, requireNode } from '../../../tools/lib.mjs';
import { encodePng } from '../../../tools/png.mjs';
import { KINDS } from './tileset.mjs';

export const SIZE = 16;
const COLS = 16;
const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FILE = 'cairnpost-tiles.png';

// ---- colour helpers (arrays of three numbers from 0 to 1) --------------------------------------------------
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const scale = (c, k) => c.map(v => Math.min(1, v * k));
const light = (c, t) => mix(c, [1, 1, 1], t);
const dark = (c, t) => mix(c, [0, 0, 0], t);

/** A stateless hash of integers to [0, 1): the same drawing every time. */
function h(a, b = 0, c = 0) {
  let x = Math.imul(a + 0x3c6ef372, 0x9e3779b1) ^ Math.imul(b + 0x1b873593, 0x85ebca77) ^ Math.imul(c + 0x2545f491, 0xc2b2ae3d);
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const grid = fn => Array.from({ length: SIZE }, (_, y) => Array.from({ length: SIZE }, (_, x) => fn(x, y)));
const kindOf = key => KINDS.find(k => k.key === key);

// ---- the ground -----------------------------------------------------------------------------------------

/** Heath: short turf, darker in tufts, with a few pale seed-heads. */
function heath({ color: c, accent: a }) {
  return grid((x, y) => {
    const tuft = h(Math.floor(x / 2), Math.floor(y / 3), 1);
    if (h(x, y, 2) > 0.93) return light(a, 0.35);
    if ((y + Math.floor(x / 4)) % 4 === 3 && tuft > 0.4) return scale(c, 0.8);
    return scale(c, tuft < 0.3 ? 0.92 : tuft > 0.75 ? 1.1 : 1);
  });
}

/** Track: packed earth with two faint wheel-ruts and scattered pebbles. */
function track({ color: c, accent: a }) {
  return grid((x, y) => {
    if (h(x, y, 3) > 0.95) return a;
    if (y === 4 || y === 11) return scale(c, 0.86);
    return scale(c, 0.96 + h(x, y, 4) * 0.1);
  });
}

/** Scree: grey chips, each a pair of pixels, some light on top and dark beneath. */
function scree({ color: c, accent: a }) {
  return grid((x, y) => {
    const chip = h(Math.floor(x / 2), Math.floor(y / 2), 5);
    if (chip > 0.7) return (x + y) % 2 === 0 ? light(c, 0.3) : a;
    if (chip < 0.15) return scale(a, 0.8);
    return scale(c, 0.92 + h(x, y, 6) * 0.1);
  });
}

/** Slate: flags eight pixels across with dark seams. */
function slate({ color: c, accent: a }) {
  return grid((x, y) => {
    if (y % 8 === 0 || (x + (Math.floor(y / 8) % 2) * 4) % 8 === 0) return a;
    return scale(c, 0.94 + h(Math.floor(x / 8), Math.floor(y / 8), 7) * 0.14);
  });
}

/** Tarn: still water with short pale ripples. */
function tarn({ color: c, accent: a }) {
  return grid((x, y) => {
    const ripple = (y * 3 + Math.floor(h(Math.floor(y / 3), 0, 8) * 16)) % 16;
    if (ripple < 4 && x >= ripple && x < ripple + 5 && y % 3 === 1) return mix(c, a, 0.7);
    return scale(c, 0.94 + h(x, y, 9) * 0.1);
  });
}

// ---- walls: a top, and a face ------------------------------------------------------------------------------

/** The top of a rough stone: lumps of light and shade. */
function crag({ color: c, accent: a }) {
  return grid((x, y) => {
    const lump = h(Math.floor(x / 4), Math.floor(y / 4), 10);
    if (h(x, y, 11) > 0.92) return a;
    return scale(c, lump < 0.3 ? 0.78 : lump > 0.7 ? 1.14 : 1);
  });
}

/** The face of a rough stone: courses of uneven blocks with a pale lichen edge. */
function cragFace({ color: c, accent: a }) {
  return grid((x, y) => {
    const course = Math.floor(y / 5);
    if (y % 5 === 4) return scale(c, 0.6);
    if ((x + course * 5) % 9 === 0) return scale(c, 0.68);
    if (y === 0 && h(x, 0, 12) > 0.5) return a;
    return scale(c, 0.9 + h(Math.floor((x + course * 5) / 9), course, 13) * 0.2);
  });
}

/** A low wall: top of dressed blocks. */
function parapet({ color: c, accent: a }) {
  return grid((x, y) => {
    if (y === 0 || y === SIZE - 1 || x === 0 || x === SIZE - 1) return a;
    if (x === 8) return scale(c, 0.8);
    return scale(c, 1 + h(Math.floor(x / 8), Math.floor(y / 8), 14) * 0.08);
  });
}

function parapetFace({ color: c, accent: a }) {
  return grid((x, y) => {
    if (y % 8 === 7) return a;
    if ((x + (y >= 8 ? 4 : 0)) % 8 === 7) return a;
    return scale(c, 0.92 + h(Math.floor(x / 8), Math.floor(y / 8), 15) * 0.12);
  });
}

/** The top of a lamp-post: dark slate with a brass cap in the middle. */
function post({ color: c, accent: a }) {
  return grid((x, y) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (d < 2.5) return a;
    if (d < 3.5) return dark(a, 0.5);
    return scale(c, 0.95 + h(x, y, 16) * 0.1);
  });
}

/**
 * The face of a lamp-post: slate with brass bars cut across its upper part, one to three. The posts stand two tiles
 * tall and the chase camera sees their faces over a low parapet and above the figure it draws on the player, so the
 * bars sit in the top third, one pixel thick with a gap of one.
 */
const postFace = bars => ({ color: c, accent: a }) => {
  const rows = bars === 1 ? [3] : bars === 2 ? [2, 4] : [1, 3, 5];
  return grid((x, y) => {
    if (x === 0 || x === SIZE - 1) return dark(c, 0.3);
    if (rows.includes(y) && x >= 2 && x <= 13) return a;
    return scale(c, 0.9 + h(x, Math.floor(y / 2), 17) * 0.16);
  });
};

/** The top of a mural wall: plain plaster with a darker edge. */
function mural({ color: c }) {
  return grid((x, y) => {
    if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) return scale(c, 0.8);
    return scale(c, 0.97 + h(x, y, 18) * 0.06);
  });
}

// Small pictures for the mural faces: 'x' is the picture's colour, 'o' its dark outline, '.' the plaster.
const BELL = [
  '.....oooo.....', '....oxxxxo....', '...oxxxxxxo...', '...oxxxxxxo...', '...oxxxxxxo...', '..oxxxxxxxxo..', '..oxxxxxxxxo..',
  '.oxxxxxxxxxxo.', '.oooooooooooo.', '......oo......', '.....oxxo.....', '......oo......',
];
const STAR = [
  '......oo......', '.....oxxo.....', '.....oxxo.....', 'oooooxxxxooooo', 'oxxxxxxxxxxxxo', '.oxxxxxxxxxxo.', '..oxxxxxxxxo..',
  '..oxxxxxxxxo..', '.oxxxooooxxxo.', '.oxxo....oxxo.', 'oxo........ox0', 'oo..........oo',
].map(r => r.replace('0', 'o'));
const LEAF = [
  '..........oooo', '........oxxxxo', '......oxxxxxxo', '....oxxxxoxxxo', '...oxxxoxxxxo.', '..oxxxoxxxxo..', '..oxxoxxxxo...',
  '.oxxoxxxxo....', '.oxoxxxoo.....', 'oxoxxo........', 'ooo...........', 'o.............',
];

/** The face of a mural wall: plaster with a picture painted on it. */
const muralFace = (picture, tint) => ({ color: c }) => grid((x, y) => {
  const px = x - 1;
  const py = y - 2;
  const ch = px >= 0 && px < 14 && py >= 0 && py < 12 ? picture[py][px] : '.';
  if (ch === 'x') return tint;
  if (ch === 'o') return dark(tint, 0.55);
  if (y === 0 || x === 0 || x === SIZE - 1) return scale(c, 0.8);
  return scale(c, 0.93 + h(x, y, 19) * 0.1);
});

/** The beacon: a brass lamp on a stone footing, a flame in it, on trodden ground. */
function beacon({ color: c, accent: a }) {
  const ground = track(kindOf('track'));
  return grid((x, y) => {
    const dx = x - 7.5;
    if (y >= 12 && y <= 14 && Math.abs(dx) < 5) return y === 12 ? light(kindOf('crag').color, 0.2) : scale(kindOf('crag').color, 0.8);
    if (y >= 8 && y <= 11 && Math.abs(dx) < 3.5) return Math.abs(dx) > 2.5 ? dark(c, 0.5) : mix(c, [0.6, 0.45, 0.2], 0.4);
    if (y >= 3 && y <= 7 && Math.abs(dx) < 1 + (y - 3) * 0.55 && Math.abs(dx) < 3) return y < 5 ? light(c, 0.5) : y < 7 ? c : a;
    if (y === 2 && Math.abs(dx) < 1) return light(c, 0.7);
    return ground[y][x];
  });
}

// ---- figures ----------------------------------------------------------------------------------------------------

/** Turn rows of letters into pixels: a palette maps a letter to a colour, anything else is see-through. */
const letters = (rows, palette) => grid((x, y) => {
  const row = rows[y] ?? '';
  const ch = row[x];
  return ch !== undefined && ch in palette ? palette[ch] : null;
});

const pad = (rows, left = 2, top = 16 - rows.length) => [
  ...Array.from({ length: top }, () => ''),
  ...rows.map(r => ' '.repeat(left) + r),
];

const OUT = [0.12, 0.1, 0.14];
const SKIN = [0.88, 0.7, 0.54];
const BOOT = [0.22, 0.16, 0.12];

/** A person from the front, behind and the side. `legs` is two rows, so a walk can alternate them. */
function person(side, { coat, hat, trim }, legs) {
  const palette = { o: OUT, s: SKIN, c: coat, h: hat, t: trim, b: BOOT };
  const south = ['..hhhhhhhh..', '.hhhhhhhhhh.', '.hssssssssh.', '..ssossoss..', '..ssssssss..', '.cccttttccc.', 'cccccttccccc', 'sccccttccccs', 'sccccccccccs', '.cccccccccc.'];
  const north = ['..hhhhhhhh..', '.hhhhhhhhhh.', '.hhhhhhhhhh.', '..hhhhhhhh..', '..hhhhhhhh..', '.cccccccccc.', 'cccccccccccc', 'sccccccccccs', 'sccccccccccs', '.cccccccccc.'];
  const east = ['...hhhhhh...', '..hhhhhhhh..', '..hhhhssss..', '...hhssosss.', '....ssssss..', '...cccttcc..', '..ccccttccc.', '..ccccttccs.', '..cccccccc..', '...cccccc...'];
  const body = { south, north, east }[side];
  return letters(pad([...body, ...legs], 2), palette);
}

const LEGS = [['..cc....cc..', '..cc....cc..', '.bbb....bbb.'], ['..cc....cc..', '...cc..cc...', '..bbb..bbb..']];
const EAST_LEGS = [['....cccc....', '....cccc....', '...bbbbb....'], ['....cc.cc...', '...cc...cc..', '..bbb...bbb.']];

const RUNNER = { coat: [0.2, 0.46, 0.5], hat: [0.74, 0.28, 0.2], trim: [0.88, 0.78, 0.5] };
const KEEPER = { coat: [0.52, 0.34, 0.3], hat: [0.78, 0.76, 0.72], trim: [0.92, 0.9, 0.7] };

const BOARD = [
  '..oooooooooooo..', '..obbbbbbbbbbo..', '..obttttttttbo..', '..obbbbbbbbbbo..', '..obttttttbbbo..', '..obbbbbbbbbbo..', '..oooooooooooo..',
  '......obbo......', '......obbo......', '......obbo......', '......obbo......', '.....oooooo.....',
];
const LANTERN = [
  '......oooo......', '.....oyyyyo.....', '....oyyyyyyo....', '....oyyffyyo....', '....oyfffyyo....', '....oyyffyyo....', '....oyyyyyyo....',
  '.....oooooo.....', '......oggo......', '......oggo......', '......oggo......', '.....oooooo.....',
];
const GATE = [
  'oo............oo', 'obo..........obo', ...[0, 1, 2, 3].flatMap(i => (i % 2 === 0 ? ['o' + 'b' + 'o'.repeat(12) + 'b' + 'o'] : ['obo' + 'B'.repeat(10) + 'obo'])).slice(0, 4),
  'obo..........obo', 'obo..........obo', 'obo..........obo', 'oooo........oooo',
];
const PLATE = [
  '................', '................', '................', '....oooooooo....', '...oxxxxxxxxo...', '..oxxddddddxxo..', '..oxxdxxxxdxxo..',
  '..oxxddddddxxo..', '...oxxxxxxxxo...', '....oooooooo....',
];

const BOARD_PAL = { o: OUT, b: [0.5, 0.36, 0.22], t: [0.9, 0.86, 0.72] };
const LANTERN_PAL = { o: OUT, y: [0.96, 0.84, 0.4], f: [1, 0.96, 0.7], g: [0.4, 0.36, 0.32] };
const GATE_PAL = { o: OUT, b: [0.52, 0.38, 0.24], B: [0.66, 0.5, 0.3] };
const PLATE_PAL = { o: OUT, x: [0.64, 0.64, 0.62], d: [0.46, 0.46, 0.48] };

const FIGURE_CELLS = [
  ['runner-south-0', () => person('south', RUNNER, LEGS[0])],
  ['runner-south-1', () => person('south', RUNNER, LEGS[1])],
  ['runner-north-0', () => person('north', RUNNER, LEGS[0])],
  ['runner-north-1', () => person('north', RUNNER, LEGS[1])],
  ['runner-east-0', () => person('east', RUNNER, EAST_LEGS[0])],
  ['runner-east-1', () => person('east', RUNNER, EAST_LEGS[1])],
  ['keeper-south', () => person('south', KEEPER, LEGS[0])],
  ['keeper-north', () => person('north', KEEPER, LEGS[0])],
  ['keeper-east', () => person('east', KEEPER, EAST_LEGS[0])],
  ['board', () => letters(pad(BOARD, 0), BOARD_PAL)],
  ['lantern', () => letters(pad(LANTERN, 0), LANTERN_PAL)],
  ['gate', () => letters(pad(GATE, 0), GATE_PAL)],
  ['plate', () => letters(pad(PLATE, 0), PLATE_PAL)],
];

// ---- the atlas ---------------------------------------------------------------------------------------------

/** The cells, in atlas order: [name, drawing function, the kind it takes its colours from]. */
const CELLS = [
  ['heath', heath, 'heath'], ['track', track, 'track'], ['scree', scree, 'scree'], ['slate', slate, 'slate'], ['tarn', tarn, 'tarn'],
  ['crag', crag, 'crag'], ['crag-face', cragFace, 'crag'], ['beacon', beacon, 'beacon'], ['parapet', parapet, 'parapet'], ['parapet-face', parapetFace, 'parapet'],
  ['post', post, 'post-i'], ['post-i-face', postFace(1), 'post-i'], ['post-ii-face', postFace(2), 'post-ii'], ['post-iii-face', postFace(3), 'post-iii'],
  ['mural', mural, 'mural-bell'], ['mural-bell-face', muralFace(BELL, [0.8, 0.58, 0.2]), 'mural-bell'],
  ['mural-star-face', muralFace(STAR, [0.3, 0.4, 0.74]), 'mural-star'], ['mural-leaf-face', muralFace(LEAF, [0.28, 0.58, 0.32]), 'mural-leaf'],
];

/** Which cells draw each kind: its top, and its face when it stands up. */
const KIND_CELLS = {
  heath: ['heath'], track: ['track'], scree: ['scree'], slate: ['slate'], tarn: ['tarn'], crag: ['crag', 'crag-face'], beacon: ['beacon'],
  parapet: ['parapet', 'parapet-face'], 'post-i': ['post', 'post-i-face'], 'post-ii': ['post', 'post-ii-face'], 'post-iii': ['post', 'post-iii-face'],
  'mural-bell': ['mural', 'mural-bell-face'], 'mural-star': ['mural', 'mural-star-face'], 'mural-leaf': ['mural', 'mural-leaf-face'],
};

/** The atlas: its pixels, and the `atlas` block the tileset in project.json carries. */
export function drawAtlas(kinds = KINDS) {
  const byKey = Object.fromEntries(kinds.map(k => [k.key, k]));
  const rows = Math.ceil((CELLS.length + FIGURE_CELLS.length) / COLS);
  const width = COLS * SIZE;
  const height = rows * SIZE;
  const data = new Uint8ClampedArray(width * height * 4);
  const cells = [];
  const place = (name, index, px) => {
    const col = index % COLS;
    const row = Math.floor(index / COLS);
    cells.push({ name, col, row });
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (px[y][x] === null) continue;
        const i = ((row * SIZE + y) * width + col * SIZE + x) * 4;
        for (let k = 0; k < 3; k++) data[i + k] = Math.round(Math.min(1, Math.max(0, px[y][x][k])) * 255);
        data[i + 3] = 255;
      }
    }
  };
  CELLS.forEach(([name, draw, kind], i) => place(name, i, draw(byKey[kind])));
  FIGURE_CELLS.forEach(([name, make], i) => place(name, CELLS.length + i, make()));
  const spec = {
    file: FILE,
    size: SIZE,
    cells,
    kinds: kinds.map(k => {
      const [cell, face] = KIND_CELLS[k.key];
      return { key: k.key, cell, ...(face ? { face } : {}) };
    }),
    sprites: [
      { id: 'runner', south: ['runner-south-0', 'runner-south-1'], north: ['runner-north-0', 'runner-north-1'], east: ['runner-east-0', 'runner-east-1'], mirrorWest: true },
      { id: 'keeper', south: ['keeper-south'], north: ['keeper-north'], east: ['keeper-east'], mirrorWest: true },
      { id: 'board', south: ['board'], north: ['board'], east: ['board'], mirrorWest: true },
      { id: 'lantern', south: ['lantern'], north: ['lantern'], east: ['lantern'], mirrorWest: true },
      { id: 'gate', south: ['gate'], north: ['gate'], east: ['gate'], mirrorWest: true },
      { id: 'plate', south: ['plate'], north: ['plate'], east: ['plate'], mirrorWest: true },
    ],
  };
  return { image: { width, height, data }, spec };
}

/** The PNG bytes of the drawing. */
export const drawnPng = () => encodePng(drawAtlas().image);

if (isMain(import.meta.url)) {
  requireNode();
  const png = drawnPng();
  const file = join(GAME, 'art', FILE);
  if (process.argv.includes('--check')) {
    if (!existsSync(file) || !readFileSync(file).equals(png)) {
      console.log(`FAIL games/cairnpost/art/${FILE} differs from a fresh drawing; run node games/cairnpost/build/draw-tiles.mjs`);
      process.exit(1);
    }
    console.log('ok the tileset matches its drawing');
  } else {
    mkdirSync(join(GAME, 'art'), { recursive: true });
    writeFileSync(file, png);
    const { image } = drawAtlas();
    console.log(`wrote games/cairnpost/art/${FILE} (${image.width}x${image.height})`);
  }
}
