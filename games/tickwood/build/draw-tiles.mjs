// Draws Tickwood's tile atlas as data and writes it to games/tickwood/art/tickwood-tiles.png. The picture is made only
// from the rules below and the colours of tileset.mjs, so it is reproducible: `checks.mjs` redraws it and compares byte
// for byte.
//
//   node games/tickwood/build/draw-tiles.mjs            write the PNG (and print the atlas block project.json carries)
//   node games/tickwood/build/draw-tiles.mjs --check    compare the PNG on disk with a fresh drawing
//
// Every tile is sixteen pixels square and is made to read three ways, because that is how the reveal shows it
// (docs/handbook/designing-for-the-reveal.md): in gray (a kind differs from its neighbours in lightness and shape, not
// only in hue), in one hue (the same: the drawn lightness is chosen for what it becomes once every colour is pulled
// onto the region's hue), and in full colour (the colours stay near those of the tileset). The coarse stages sample a
// tile at a few pixels, so the masses of light and dark sit where the samples fall (columns and rows 1, 3, 5 ... 15 at
// eight blocks, 2, 6, 10, 14 at four) and the fine detail is kept for the stages that can show it.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, requireNode } from '../../../tools/lib.mjs';
import { encodePng } from '../../../tools/png.mjs';
import { EDGED, KINDS } from './tileset.mjs';

export const SIZE = 16;
const COLS = 16;
const GAME = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FILE = 'tickwood-tiles.png';

// ---- colour helpers (arrays of three numbers from 0 to 1) -----------------------------------------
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

// ---- the tiles: each takes its kind and returns sixteen rows of sixteen colours --------------------

/** Moss: soft cushions, darker where they meet, and a few pale lichen specks. */
function moss({ color: c, accent: a }) {
  return grid((x, y) => {
    const cushion = h(Math.floor(x / 3), Math.floor(y / 3), 1);
    const speck = h(x, y, 2);
    if (speck > 0.94) return light(a, 0.3);
    if ((x % 3 === 2 || y % 3 === 2) && cushion < 0.5) return scale(c, 0.78);
    return scale(c, cushion < 0.25 ? 0.92 : cushion > 0.8 ? 1.12 : 1);
  });
}

/** Plate: four riveted brass plates with dark seams, one of them a little different from the rest. */
function plate({ color: c, accent: a }) {
  return grid((x, y) => {
    const px = Math.floor(x / 8);
    const py = Math.floor(y / 8);
    const tone = 0.9 + h(px, py, 3) * 0.2;
    if (x % 8 === 0 || y % 8 === 0) return scale(a, 0.62);
    if ((x % 8 === 1 || x % 8 === 6) && (y % 8 === 1 || y % 8 === 6)) return light(c, 0.35);
    if ((x % 8 === 2 || x % 8 === 7) && (y % 8 === 2 || y % 8 === 7)) return scale(a, 0.8);
    return h(x, y, 4) < 0.07 ? scale(a, 0.92) : scale(c, tone);
  });
}

/** Fern: dark ground with curled fronds fanning up from the foot and bright spores. */
function fern({ color: c, accent: a }) {
  const px = grid((x, y) => (h(x, y, 5) < 0.3 ? scale(c, 0.7) : scale(c, 0.9)));
  const frond = (x0, lean) => {
    for (let t = 0; t < 12; t++) {
      const x = Math.round(x0 + lean * t * 0.45 + (t > 8 ? lean * (t - 8) * 0.5 : 0));
      const y = 14 - t;
      if (x < 0 || x >= SIZE || y < 0) continue;
      px[y][x] = t > 9 ? light(a, 0.35) : a;
      if (t % 3 === 1 && x + 1 < SIZE) px[y][x + 1] = scale(a, 0.8);
      if (t % 3 === 1 && x - 1 >= 0) px[y][x - 1] = scale(a, 0.8);
    }
  };
  frond(3, -1);
  frond(8, 0);
  frond(12, 1);
  for (let i = 0; i < 4; i++) px[1 + Math.floor(h(i, 6, 6) * 4)][1 + Math.floor(h(i, 7, 6) * 13)] = light(a, 0.6);
  return px;
}

/** Oil: near black, a glossy bright arc, and bands of colour that slide across it. */
function oil({ color: c, accent: a }) {
  return grid((x, y) => {
    const band = Math.sin((x + y * 1.5) * 0.7 + h(Math.floor(y / 4), 8, 8) * 6);
    if ((y === 4 || y === 5) && x > 3 && x < 12) return light(c, 0.7);
    if (y === 11 && x > 6 && x < 14) return light(c, 0.45);
    if (band > 0.82) return mix(c, a, 0.7);
    return scale(c, 0.85 + h(x, y, 9) * 0.3);
  });
}

/** Geartree seen from above: a toothed wheel of brass, a hub, and the ground dark round it. */
function geartree({ color: c, accent: a }) {
  const floor = scale(c, 0.5);
  return grid((x, y) => {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const tooth = Math.cos(angle * 8) > 0.15 ? 7.4 : 6.2;
    if (r > tooth) return floor;
    if (r < 1.6) return light(a, 0.5);
    if (r < 3) return scale(c, 0.55);
    if (r > tooth - 1) return scale(a, 0.78);
    const spoke = Math.abs(Math.sin(angle * 3)) < 0.25;
    if (spoke) return scale(a, 0.95);
    return scale(c, 1.1 + h(x, y, 10) * 0.2);
  });
}

/** The face of a geartree: stacked brass rings with rivets, green where the damp has got in at the foot. */
function geartreeFace({ color: c, accent: a }) {
  return grid((x, y) => {
    if (y % 4 === 3) return scale(c, 0.45);
    if (y % 4 === 0) return light(a, 0.25);
    if (x % 5 === 2 && y % 4 === 1) return light(a, 0.55);
    const patina = y > 11 && h(x, y, 11) < 0.55;
    if (patina) return [0.28, 0.5, 0.36];
    return scale(a, 0.8 + h(Math.floor(x / 2), y, 12) * 0.18);
  });
}

/** Girder from above: the flanges of an I-beam with a rivet at each end of the web. */
function girder({ color: c, accent: a }) {
  return grid((x, y) => {
    if (y < 3 || y > 12) return x % 4 === 1 ? light(a, 0.2) : scale(a, 0.9);
    if (x >= 6 && x <= 9) return h(x, y, 13) < 0.1 ? light(c, 0.3) : scale(c, 1.12);
    if (y === 3 || y === 12) return scale(c, 0.5);
    return scale(c, 0.72);
  });
}

/** The face of a girder: a lattice of crossing braces between two flanges. */
function girderFace({ color: c, accent: a }) {
  return grid((x, y) => {
    if (y < 2 || y > 13) return scale(a, 0.95);
    const brace = Math.abs(((x + y * 1.0) % 8) - 4) < 1 || Math.abs((((15 - x) + y) % 8) - 4) < 1;
    if (brace) return light(c, 0.2);
    if (x === 0 || x === 15) return scale(c, 0.5);
    return scale(c, 0.6 + h(x, y, 14) * 0.1);
  });
}

/** Grit: pale gravel with the odd small ring of a lost cog pressed into it. */
function grit({ color: c, accent: a }) {
  const px = grid((x, y) => (h(x, y, 15) < 0.2 ? a : h(x, y, 16) > 0.93 ? light(c, 0.3) : c));
  for (const [cx, cy] of [[4, 5], [11, 10]]) {
    for (let t = 0; t < 8; t++) {
      const x = Math.round(cx + 2.2 * Math.cos((t * Math.PI) / 4));
      const y = Math.round(cy + 2.2 * Math.sin((t * Math.PI) / 4));
      px[y][x] = scale(a, 0.7);
    }
    px[cy][cx] = light(c, 0.35);
  }
  return px;
}

/** Beacon: a brass lantern seen from above, a ring of light and a flame that points four ways. */
function beacon({ color: c, accent: a }) {
  const ground = [0.5, 0.44, 0.34];
  return grid((x, y) => {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const r = Math.hypot(dx, dy);
    if (r >= 7.2) return scale(ground, 0.9 + h(x, y, 17) * 0.15);
    if (r >= 6) return scale(c, 0.5);
    if (r >= 4) return Math.hypot(x - 5.5, y - 5.5) < 2.2 ? light(c, 0.5) : c;
    const spike = Math.abs(dx) < 0.9 || Math.abs(dy) < 0.9;
    if (r < 3.4 && spike) return light(a, 0.6);
    return r < 2 ? a : scale(c, 0.9);
  });
}

/** Hatch: a round iron cover with a hand wheel, set in the plates. */
function hatch({ color: c, accent: a }) {
  return grid((x, y) => {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const r = Math.hypot(dx, dy);
    if (r > 7.2) return scale(c, 0.78 + h(x, y, 18) * 0.1);
    if (r > 6.2) return scale(a, 0.7);
    if (r > 5.3) return light(c, 0.3);
    const spoke = Math.abs(dx) < 0.8 || Math.abs(dy) < 0.8 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.8;
    if (r < 1.8) return light(a, 0.7);
    return spoke && r < 5 ? light(c, 0.5) : scale(a, 0.45 + h(x, y, 19) * 0.1);
  });
}

/** Deck: long planks with a thin brass strip let in along the middle. */
function deck({ color: c, accent: a }) {
  return grid((x, y) => {
    if (x === 0 || x === 8) return scale(a, 0.6);
    if (y === 7 || y === 8) return light(a, 0.45);
    const plank = Math.floor(x / 8);
    if (h(plank, Math.floor(y / 5), 20) < 0.2 && y % 5 === 0) return scale(a, 0.7);
    return scale(c, 0.9 + h(plank, 21, 21) * 0.2 + (h(x, y, 22) < 0.06 ? -0.06 : 0));
  });
}

/** Bramble from above: a dense tangle of dark stems with red thorns showing through. */
function bramble({ color: c, accent: a }) {
  return grid((x, y) => {
    const stem = Math.abs(Math.sin(x * 0.9 + y * 0.5)) < 0.3 || Math.abs(Math.sin(x * 0.5 - y * 0.9)) < 0.28;
    if (h(x, y, 23) > 0.93) return light(a, 0.2);
    if (stem) return scale(c, 0.55);
    return scale(c, 1.05 + h(x, y, 24) * 0.45);
  });
}

/** The face of a bramble: upright stems with a thorn in every few rows. */
function brambleFace({ color: c, accent: a }) {
  return grid((x, y) => {
    if (x % 4 === 1) return y % 5 === 2 ? light(a, 0.2) : scale(c, 0.5);
    if (x % 4 === 3 && y % 6 === 4) return a;
    return scale(c, 0.95 + h(x, y, 25) * 0.4);
  });
}

/** Rail from above: a brass bar on its posts. */
function rail({ color: c, accent: a }) {
  return grid((x, y) => {
    if (y >= 6 && y <= 9) return y === 6 ? light(c, 0.4) : y === 9 ? scale(a, 0.7) : c;
    if ((x === 1 || x === 7 || x === 14) && y >= 3 && y <= 12) return scale(a, 0.9);
    return scale(c, 0.55);
  });
}

/** The face of a rail: slats between two bars. */
function railFace({ color: c, accent: a }) {
  return grid((x, y) => {
    if (y < 2 || (y > 6 && y < 9) || y > 13) return light(c, 0.2);
    if (x % 4 === 0) return scale(a, 0.8);
    return scale(c, 0.78 + h(x, y, 26) * 0.12);
  });
}

/** The top of every tablet: a slate slab with its corners chipped. Three kinds share it, so from above they are one. */
function tablet({ color: c, accent: a }) {
  return grid((x, y) => {
    const edge = x === 0 || y === 0 || x === 15 || y === 15;
    const corner = (x < 2 || x > 13) && (y < 2 || y > 13);
    if (corner) return scale(c, 0.5);
    if (edge) return scale(a, 0.7);
    return scale(c, 0.92 + h(Math.floor(x / 4), Math.floor(y / 4), 27) * 0.14);
  });
}

/** The face of a tablet with `n` tally bars cut into it, upright, in the middle of the slate. */
function tabletFace(n) {
  return ({ color: c, accent: a }) => grid((x, y) => {
    if (x === 0 || x === 15 || y === 0 || y === 15) return scale(a, 0.7);
    const spacing = 4;
    const first = 8 - (spacing * (n - 1)) / 2;
    for (let i = 0; i < n; i++) {
      const bx = first + spacing * i;
      if (x >= bx - 0.5 && x <= bx + 0.5 && y >= 2 && y <= 9) return x < bx ? dark(a, 0.1) : light(a, 0.1);
    }
    return scale(c, 0.9 + h(Math.floor(x / 3), y, 28) * 0.1);
  });
}

/** The top of every sigil stone: a ring cut in dark stone. */
function sigil({ color: c, accent: a }) {
  return grid((x, y) => {
    const r = Math.hypot(x - 7.5, y - 7.5);
    if (x === 0 || y === 0 || x === 15 || y === 15) return scale(c, 0.55);
    if (r > 4.5 && r < 6) return scale(a, 0.8);
    return scale(c, 0.85 + h(x, y, 29) * 0.15);
  });
}

/**
 * The face of a sigil stone: plain slate above, and low on it, in the lower half only, a ring with `n` dots inside. The
 * picture is the lower half on purpose: from the chase camera the player's own figure stands in front of it.
 */
function sigilFace(n) {
  return ({ color: c, accent: a }) => grid((x, y) => {
    if (x === 0 || x === 15) return scale(c, 0.5);
    if (y === 0 || y === 15) return scale(c, 0.55);
    const r = Math.hypot(x - 7.5, y - 11);
    if (r < 4.5 && r > 3.3) return a;
    for (let i = 0; i < n; i++) if (Math.hypot(x - (7.5 + (i - (n - 1) / 2) * 2.4), y - 11) < 0.85) return light(a, 0.35);
    return scale(c, 0.86 + h(x, y, 30) * 0.1);
  });
}

/** A cairn from above: three stacked stones, the biggest underneath. */
function cairn({ color: c, accent: a }) {
  const floor = scale(c, 0.45);
  return grid((x, y) => {
    const stones = [[7.5, 9, 6], [7.5, 5.5, 4], [7.5, 3, 2.2]];
    for (const [cx, cy, rad] of stones.reverse()) {
      const r = Math.hypot((x - cx) / 1.15, y - cy);
      if (r < rad) return r > rad - 1 ? scale(c, 0.6) : Math.hypot(x - cx + 1.5, y - cy + 1.5) < rad / 2.2 ? light(a, 0.3) : scale(c, 1 + h(x, y, 31) * 0.15);
    }
    return floor;
  });
}

/** The face of a cairn: courses of rough stones. */
function cairnFace({ color: c, accent: a }) {
  return grid((x, y) => {
    const row = Math.floor(y / 5);
    const xx = (x + (row % 2) * 3) % 7;
    if (y % 5 === 4 || xx === 6) return scale(c, 0.5);
    return y % 5 === 0 ? light(a, 0.2 + h(row, xx, 32) * 0.2) : scale(c, 0.85 + h(row * 7 + Math.floor((x + (row % 2) * 3) / 7), 33, 33) * 0.3);
  });
}

// ---- edges: the sides of a tile that touches a different kind are worn into a ragged border -------

const SIDES = [[1, 'n'], [2, 'e'], [4, 's'], [8, 'w']];
const EDGE_STYLE = {
  plate: ({ color: c, accent: a }) => [scale(a, 0.62), scale(c, 0.8)],
  grit: ({ color: c }) => [scale(c, 0.7), scale(c, 0.86)],
  oil: ({ color: c, accent: a }) => [light(a, 0.5), mix(c, a, 0.5)],
  fern: ({ color: c }) => [scale(c, 0.6), scale(c, 0.8)],
};

function withEdges(base, mask, [outer, inner], seed) {
  const px = base.map(row => row.slice());
  for (const [bit, letter] of SIDES) {
    if (!(mask & bit)) continue;
    for (let along = 0; along < SIZE; along++) {
      const depth = 1 + (h(along, seed, bit) < 0.5 ? 1 : 0);
      for (let d = 0; d <= depth; d++) {
        const [x, y] = letter === 'n' ? [along, d] : letter === 's' ? [along, SIZE - 1 - d] : letter === 'w' ? [d, along] : [SIZE - 1 - d, along];
        if (d < depth) px[y][x] = d === 0 ? outer : inner;
        else if (h(x, y, seed + 40) < 0.4) px[y][x] = inner;
      }
    }
  }
  return px;
}

const variant = (base, mask) => (mask === 0 ? base : `${base}-${SIDES.filter(([bit]) => mask & bit).map(([, l]) => l).join('')}`);

// ---- figures: pixel rows with a letter for each colour --------------------------------------------

const PALETTE = {
  o: [0.12, 0.1, 0.14], // outline
  c: [0.2, 0.46, 0.5], // cloak
  C: [0.4, 0.7, 0.7], // cloak, lit
  u: [0.1, 0.28, 0.33], // cloak, shaded
  s: [0.94, 0.75, 0.6], // skin
  S: [0.76, 0.55, 0.42], // skin, shaded
  h: [0.1, 0.14, 0.18], // inside the hood
  e: [0.1, 0.08, 0.12], // eye
  b: [0.28, 0.18, 0.12], // boots and belt
  g: [0.88, 0.7, 0.26], // brass
  G: [1, 0.9, 0.55], // brass, lit
  l: [0.74, 0.92, 1], // lens glass
  k: [0.62, 0.42, 0.22], // satchel
  n: [0.5, 0.32, 0.2], // coat
  N: [0.7, 0.5, 0.32], // coat, lit
  v: [0.32, 0.2, 0.14], // cap and trousers
  y: [0.48, 0.5, 0.6], // robe
  Y: [0.74, 0.76, 0.86], // robe, lit
  z: [0.3, 0.32, 0.4], // robe, shaded
  p: [0.93, 0.88, 0.72], // paper
  d: [0.38, 0.26, 0.15], // wood
  D: [0.22, 0.14, 0.08], // wood, shaded
  m: [0.5, 0.42, 0.28], // earth
  r: [0.8, 0.32, 0.26], // red
  w: [0.74, 0.76, 0.8], // stone
  W: [0.9, 0.92, 0.95], // stone, lit
};

/** A row from its middle: the string padded with see-through cells on both sides (one more on the right when its length is odd). */
const R = inner => {
  if (inner.length > SIZE) throw new Error(`a figure row is at most ${SIZE} cells: '${inner}'`);
  const left = Math.floor((SIZE - inner.length) / 2);
  return '.'.repeat(left) + inner + '.'.repeat(SIZE - inner.length - left);
};

const WANDERER = {
  south: ['', 'oooooo', 'occCCcco', 'occcccccco', 'occhhhhhhcco', 'ochsssssshco', 'ochsesseshco', 'ocsSSSSsco', 'occCcccccCcco', 'occcccGlccccco', 'ouccccccccccuo', 'obbbbbggbbbbbo', 'occuccccccucco', 'ouccccccccuo'],
  north: ['', 'oooooo', 'occCCcco', 'occcccccco', 'occcccccccco', 'occcccccccco', 'occcccccccco', 'occcccccco', 'occCcccccCcco', 'occkkkkkkkkcco', 'occkgGkkkkkcco', 'obbbbbbbbbbbbo', 'occuccccccucco', 'ouccccccccuo'],
  east: ['', 'oooooo', 'occCCcco', 'occcccchso', 'occccchsssso', 'occccchsseso', 'occccchsssso', 'occccccsso', 'occCcccccco', 'occcccGlccco', 'ouccccckccuo', 'obbbbbggbbbo', 'occuccccucco', 'ouccccccuo'],
};
const LEGS = [['obbo....obbo', 'oooo....oooo'], ['.obbo..obbo.', '.oooo..oooo.']];
const EAST_LEGS = [['.obbo..obbo.', '.oooo..oooo.'], ['..obbbbbbo..', '..oooooooo..']];

const WINDER = {
  south: ['', 'oooooo', 'ovvvvvvo', 'ovvvvvvvvo', 'oossssssoo', 'ossesseSso', 'ossssssSso', 'oonnnnnnoo', 'onNnnnnnNnno', 'onnnggnnnnno', 'onnngGnnnnno', 'onnnnnnnnnno', 'onnnooonnnno', 'ovvvooovvvo'],
  north: ['', 'oooooo', 'ovvvvvvo', 'ovvvvvvvvo', 'ovvvvvvvvo', 'ovvvvvvvvo', 'oSSSSSSSSo', 'oonnnnnnoo', 'onNnnnnnNnno', 'onnnnGGnnnno', 'onnnnggnnnno', 'onnnnggnnnno', 'onnnnooonnno', 'ovvvooovvvo'],
  east: ['', 'oooooo', 'ovvvvvvo', 'ovvvvvvvvo', 'ovvvvsssso', 'ovvvvsesso', 'ovvvvssSso', 'oonnnnsSo', 'onNnnnnnno', 'onnnnggnno', 'onnnnGgnno', 'onnnnnnnno', 'onnnnnnnno', 'ovvvvvvvvo'],
};
const WINDER_LEGS = ['ovvo..ovvo', 'oooo..oooo'];

const READER = {
  south: ['', 'oo', 'oYYo', 'oYYYYo', 'oyyyyyyo', 'oyhhhhhhyo', 'oyhsesshyo', 'oyhsssshyo', 'oyyyyyyyyo', 'oyYyyyyyYyo', 'oyyppppppyyo', 'oyypllppyyyo', 'oyyppppppyyo', 'ozyyyyyyyzo'],
  north: ['', 'oo', 'oYYo', 'oYYYYo', 'oyyyyyyo', 'oyyyyyyyyo', 'oyyyyyyyyo', 'oyyyyyyyyo', 'oyyyyyyyyo', 'oyYyyyyyYyo', 'oyyyyyyyyyyo', 'oyyyyyyyyyyo', 'oyyyyyyyyyyo', 'ozyyyyyyyzo'],
  east: ['', 'oo', 'oYYo', 'oYYYYo', 'oyyyyyyo', 'oyyyysso', 'oyyyyseso', 'oyyyysssso', 'oyyyyyyyyo', 'oyYyyyyyYo', 'oyyyyppppo', 'oyyyyplpyo', 'oyyyyppppo', 'ozyyyyyyyzo'],
};

const PLAQUE = [
  '................', '................', '..oooooooooooo..', '..oGGGGGGGGGgo..', '..ogggggggggggo.'.slice(0, 16), '..ogDDDggDDggo..', '..ogggggggggggo.'.slice(0, 16), '..ogDDDDDDgggo..', '..oggggggggggo..', '..oooooooooooo..', '......odDo......', '......odDo......', '......odDo......', '....ommmmmmo....', '...ommmmmmmmo...', '....oooooooo....',
];
const BELL = [
  '................', '......oooo......', '.....oggggo.....', '..oooooooooooo..', '..odD......Ddo..', '..od...oo...do..', '.....oGggGo.....', '....oGgggggo....', '....ogggggggo...'.slice(0, 16), '...oggGggggggo..'.slice(0, 16), '...ogggggggggo..'.slice(0, 16), '..oggggggggggggo'.slice(0, 16), '..oDDDDDDDDDDDo.'.slice(0, 16), '..odd........ddo.'.slice(0, 16), '..oDD........DDo.'.slice(0, 16), '.oooo........oooo'.slice(0, 16),
];
const DIAL = [
  '................', '................', '.....oooooo.....', '...ooWWWWWWoo...', '..oWwwwwwwwwWo..', '..oWwoowwoowWo..'.slice(0, 16), '.oWwwwwrwwwwwWo.', '.oWwwwwwrwwwwWo.', '.oWwwwwwwrwwwWo.'.slice(0, 16), '..oWwoowwoowWo..', '..oWwwwwwwwwWo..', '...ooWWWWWWoo...', '.....odDDDo.....', '.....odDDDo.....', '....ommmmmmo....', '....oooooooo....',
];
const TICK = [
  '................', '................', '................', '................', '................', '.....oooooo.....', '....owwwwwwo....', '...owWWwwwwwo...', '..owWwwwwwwwwo..', '..owwwewwewwwo..', '..owwwwwwwwwwo..', '...ozwwwwwwzo...', '..o.oo.oo.oo.o..', '..o..o..o..o.o..', '................', '................',
];
const CAN = [
  '................', '................', '................', '......oooo......', '.....oGggo......', '....oooooooo....', '...oGggggggo....', '..ooggkkkggo....', '..oogggkgggoo...', '..oggggkgggggo..', '..ooggggggggoo..', '...oDDDDDDDDo...', '....oooooooo....', '................', '................', '................',
];

/** Rows of letters as the colours a cell is made of; `.` is see-through (null). */
const letters = rows => {
  if (rows.length !== SIZE || rows.some(r => r.length !== SIZE)) throw new Error(`a figure must be ${SIZE} rows of ${SIZE} letters: ${rows.map(r => r.length).join(',')}`);
  return rows.map(r => [...r].map(ch => {
    if (ch === '.') return null;
    if (!(ch in PALETTE)) throw new Error(`no colour for the letter '${ch}'`);
    return PALETTE[ch];
  }));
};

/** A person from its body rows and the last two rows of its legs. */
const person = (body, legs) => letters([...body.map(R), ...legs.map(R)]);
const tidy = rows => rows.map(r => (r.length < SIZE ? r.padEnd(SIZE, '.') : r));

const FIGURE_CELLS = [
  ['wanderer-south-0', () => person(WANDERER.south, LEGS[0])],
  ['wanderer-south-1', () => person(WANDERER.south, LEGS[1])],
  ['wanderer-north-0', () => person(WANDERER.north, LEGS[0])],
  ['wanderer-north-1', () => person(WANDERER.north, LEGS[1])],
  ['wanderer-east-0', () => person(WANDERER.east, EAST_LEGS[0])],
  ['wanderer-east-1', () => person(WANDERER.east, EAST_LEGS[1])],
  ['winder-south', () => person(WINDER.south, WINDER_LEGS)],
  ['winder-north', () => person(WINDER.north, WINDER_LEGS)],
  ['winder-east', () => person(WINDER.east, WINDER_LEGS)],
  ['reader-south', () => person(READER.south, ['ozyyyyyyyzo', 'oooooooooo'])],
  ['reader-north', () => person(READER.north, ['ozyyyyyyyzo', 'oooooooooo'])],
  ['reader-east', () => person(READER.east, ['ozyyyyyyyzo', 'oooooooooo'])],
  ['plaque', () => letters(tidy(PLAQUE))],
  ['bell', () => letters(tidy(BELL))],
  ['dial', () => letters(tidy(DIAL))],
  ['can', () => letters(tidy(CAN))],
  ['tick', () => letters(tidy(TICK))],
];

// ---- the atlas ---------------------------------------------------------------------------------------

const DRAW = { moss, plate, fern, oil, grit, beacon, hatch, deck };
/** The base cells of row 4 and 5: [cell name, drawing, kind it takes its colours from]. */
const BASE_CELLS = [
  ['moss', 'moss'], ['geartree', 'geartree'], ['geartree-face', 'geartree'], ['girder', 'girder'], ['girder-face', 'girder'], ['beacon', 'beacon'], ['hatch', 'hatch'], ['deck', 'deck'],
  ['bramble', 'bramble'], ['bramble-face', 'bramble'], ['rail', 'rail'], ['rail-face', 'rail'], ['tablet', 'tablet-i'], ['tablet-i-face', 'tablet-i'], ['tablet-ii-face', 'tablet-ii'], ['tablet-iii-face', 'tablet-iii'],
  ['sigil', 'sigil-i'], ['sigil-i-face', 'sigil-i'], ['sigil-ii-face', 'sigil-ii'], ['sigil-iii-face', 'sigil-iii'], ['cairn', 'cairn'], ['cairn-face', 'cairn'],
];
const BASE_DRAW = {
  moss, geartree, 'geartree-face': geartreeFace, girder, 'girder-face': girderFace, beacon, hatch, deck, bramble, 'bramble-face': brambleFace, rail, 'rail-face': railFace,
  tablet, 'tablet-i-face': tabletFace(1), 'tablet-ii-face': tabletFace(2), 'tablet-iii-face': tabletFace(3),
  sigil, 'sigil-i-face': sigilFace(1), 'sigil-ii-face': sigilFace(2), 'sigil-iii-face': sigilFace(3), cairn, 'cairn-face': cairnFace,
};

/** Which cell draws each kind, and which its face. */
const KIND_CELLS = {
  moss: ['moss'], plate: ['plate'], fern: ['fern'], oil: ['oil'], geartree: ['geartree', 'geartree-face'], girder: ['girder', 'girder-face'], grit: ['grit'], beacon: ['beacon'], hatch: ['hatch'], deck: ['deck'],
  bramble: ['bramble', 'bramble-face'], rail: ['rail', 'rail-face'],
  'tablet-i': ['tablet', 'tablet-i-face'], 'tablet-ii': ['tablet', 'tablet-ii-face'], 'tablet-iii': ['tablet', 'tablet-iii-face'],
  'sigil-i': ['sigil', 'sigil-i-face'], 'sigil-ii': ['sigil', 'sigil-ii-face'], 'sigil-iii': ['sigil', 'sigil-iii-face'], cairn: ['cairn', 'cairn-face'],
};

/** The atlas: its pixels, and the `atlas` block a tileset in project.json carries. */
export function drawAtlas(kinds = KINDS) {
  const byKey = Object.fromEntries(kinds.map(k => [k.key, k]));
  const rows = EDGED.length + 4;
  const width = COLS * SIZE;
  const height = rows * SIZE;
  const data = new Uint8ClampedArray(width * height * 4);
  const cells = [];
  const place = (name, col, row, px) => {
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
  EDGED.forEach((key, row) => {
    const base = DRAW[key](byKey[key]);
    for (let mask = 0; mask < 16; mask++) place(variant(key, mask), mask, row, mask === 0 ? base : withEdges(base, mask, EDGE_STYLE[key](byKey[key]), row + 1));
  });
  BASE_CELLS.forEach(([name, kind], i) => place(name, i % COLS, EDGED.length + Math.floor(i / COLS), BASE_DRAW[name](byKey[kind])));
  const figureRow = EDGED.length + Math.ceil(BASE_CELLS.length / COLS);
  FIGURE_CELLS.forEach(([name, make], i) => place(name, i % COLS, figureRow + Math.floor(i / COLS), make()));
  const spec = {
    file: FILE,
    size: SIZE,
    cells,
    kinds: kinds.map(k => {
      const [cell, face] = KIND_CELLS[k.key];
      return { key: k.key, cell, ...(face ? { face } : {}), ...(EDGED.includes(k.key) ? { edges: true } : {}) };
    }),
    sprites: [
      { id: 'wanderer', south: ['wanderer-south-0', 'wanderer-south-1'], north: ['wanderer-north-0', 'wanderer-north-1'], east: ['wanderer-east-0', 'wanderer-east-1'], mirrorWest: true },
      { id: 'winder', south: ['winder-south'], north: ['winder-north'], east: ['winder-east'], mirrorWest: true },
      { id: 'reader', south: ['reader-south'], north: ['reader-north'], east: ['reader-east'], west: ['reader-east'] },
      { id: 'plaque', south: ['plaque'], north: ['plaque'], east: ['plaque'], mirrorWest: true },
      { id: 'bell', south: ['bell'], north: ['bell'], east: ['bell'], mirrorWest: true },
      { id: 'dial', south: ['dial'], north: ['dial'], east: ['dial'], mirrorWest: true },
      { id: 'can', south: ['can'], north: ['can'], east: ['can'], mirrorWest: true },
      { id: 'tick', south: ['tick'], north: ['tick'], east: ['tick'], mirrorWest: true },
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
      console.log(`FAIL games/tickwood/art/${FILE} differs from a fresh drawing; run node games/tickwood/build/draw-tiles.mjs`);
      process.exit(1);
    }
    console.log('ok the tileset matches its drawing');
  } else {
    mkdirSync(join(GAME, 'art'), { recursive: true });
    writeFileSync(file, png);
    const { image } = drawAtlas();
    console.log(`wrote games/tickwood/art/${FILE} (${image.width}x${image.height})`);
  }
}
