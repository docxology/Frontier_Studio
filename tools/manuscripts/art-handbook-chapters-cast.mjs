// The handbook's cast: Teasel the lamp-keeper, her lantern, and nine little invented creatures, each a hue of the wheel.
// People and objects are hand-lettered grids; the creatures are built from ellipses and a few lettered parts, so that they
// share one style (a dark rim, a lit side, big shy eyes). All of it is original to this book.

import { C, grid, hex, hsl, mixc, overlay, spriteOf } from './art-handbook-chapters-kit.mjs';

// ---- Teasel and her lantern ---------------------------------------------------------------------------------------

const TEASEL_COLOURS = {
  k: '#2b1a14', c: '#a4502a', C: '#763820', h: '#cf7a40', H: '#e89a5a', f: '#f3d2a6', F: '#d9a878', e: '#2b1a14', m: '#b5654a',
  s: '#6fa055', S: '#46742f', x: '#ee9a90', q: '#5a3320', b: '#4a2f1e', B: '#6e4a30', p: '#e0b050', w: '#ffffff', y: '#ffe9a0',
};

/** One row of the cloak, `w` cells wide, centred in 16: a rim, the cloth, a shaded right edge, and an optional mark at a column. */
function cloak(w, marks = {}, shade = 'c') {
  const left = Math.floor((16 - w) / 2);
  let body = `k${'c'.repeat(w - 2)}k`.split('');
  body[w - 2] = body[w - 2] === 'c' ? 'C' : body[w - 2];
  if (shade === 'C') for (let i = 1; i < w - 1; i++) body[i] = 'C';
  for (const [col, ch] of Object.entries(marks)) body[Number(col)] = ch;
  return '.'.repeat(left) + body.join('') + '.'.repeat(16 - left - w);
}

const HOOD_TOP = [
  '.......kk.......',
  '......khhk......',
  '.....khHhhk.....',
  '....khHhhhhk....',
  '...khhhhhhhhk...',
];

/** Teasel, in her hooded cloak and moss-green scarf, seen from the front. 16 by 26 cells. */
export const TEASEL = grid([
  ...HOOD_TOP,
  '...khhDDDDhhk...',
  '..khhDqffqDhhk..',
  '..khDfeffefDhk..',
  '..khDxeffexDhk..',
  '..khDffFFffDhk..',
  '...khDfmmfDhk...',
  '...kssssssssk...',
  '..kcssSssSssck..',
  cloak(12),
  cloak(14),
  cloak(14, { 4: 'p' }),
  cloak(14),
  cloak(15),
  cloak(15, { 1: 'C', 2: 'C' }),
  cloak(16),
  cloak(16, { 9: 'p' }),
  cloak(16),
  cloak(16, {}, 'C'),
  '...kbbk..kbbk...',
  '..kBBbk..kbBBk..',
], { ...TEASEL_COLOURS, D: '#6a3018' });

/** Teasel from behind: the hood closed, the scarf a green band, the cloak long. */
export const TEASEL_BACK = grid([
  ...HOOD_TOP,
  '...khhhhhhhhk...',
  '..khhhhhhhhhhk..',
  '..khhhhHhhhhhk..',
  '..khhhhhhhhhhk..',
  '..kchhhhhhhhck..',
  '...kccccccck....'.slice(0, 16),
  '...kssssssssk...',
  '..kcssSssSssck..',
  cloak(12),
  cloak(14),
  cloak(14, { 7: 'p' }),
  cloak(14),
  cloak(15),
  cloak(15),
  cloak(16),
  cloak(16, { 5: 'p' }),
  cloak(16),
  cloak(16, {}, 'C'),
  '...kbbk..kbbk...',
  '..kBBbk..kbBBk..',
], { ...TEASEL_COLOURS, D: '#6a3018' });

/** The lantern: a brass ring, a lit glass, a brass foot. 7 by 11 cells. */
export const LANTERN = grid([
  '..kkk..',
  '.k...k.',
  '.k...k.',
  '.kkkkk.',
  'kbbbbbk',
  'kyyyyyk',
  'kywwwyk',
  'kywwwyk',
  'kyyyyyk',
  'kbbbbbk',
  '.kkkkk.',
], { k: '#3a2a14', b: '#d4a24a', y: '#ffd870', w: '#fffbe0' });

/** The same lantern unlit: dull brass and gray glass. */
export const LANTERN_DULL = grid([
  '..kkk..',
  '.k...k.',
  '.k...k.',
  '.kkkkk.',
  'kbbbbbk',
  'kgggggk',
  'kgGGGgk',
  'kgGGGgk',
  'kgggggk',
  'kbbbbbk',
  '.kkkkk.',
], { k: '#3a3a3a', b: '#8a8470', g: '#9a9ea4', G: '#848890' });

// ---- Small objects -------------------------------------------------------------------------------------------------

export const KEY = grid([
  '.kkkk.......',
  'kyyyyk......',
  'ky..yk......',
  'ky..yk......',
  'kyyyyk......',
  '.kkykkkkkkkk',
  '...kyyyyyyyyk'.slice(0, 12),
  '...kkkkkykyk',
  '......kkkkkk'.slice(0, 12),
], { k: '#4a3410', y: '#e8b84a' });

export const BELL = grid([
  '.....kk.....',
  '....kyyk....',
  '...kkkkkk...',
  '..kyyyyyyk..',
  '.kyYyyyyyyk.',
  '.kyYyyyyyyk.',
  '.kyYyyyyyyk.',
  'kyyYyyyyyyyk',
  'kyyyyyyyyyyk',
  'kkkkkkkkkkkk',
  '...kkddkk...',
  '....kddk....',
  '.....kk.....',
], { k: '#4a3410', y: '#e8b84a', Y: '#fff0a0', d: '#7a5a20' });

export const KETTLE = grid([
  '......kk........',
  '.....kyyk.......',
  '...kkkkkkkk.....',
  '..kkbbbbbbkk..k.',
  '.kbbbbbbbbbbkkkk',
  'kbBbbbbbbbbbbk.k',
  'kbBbbbbbbbbbbk.k',
  'kbbbbbbbbbbbbk.k',
  '.kbbbbbbbbbbkkk.',
  '..kkkkkkkkkk....',
], { k: '#2b2b33', b: '#5a6670', B: '#a8b4be', y: '#9aa6b0' });

export const SIGNPOST = grid([
  '...kkkkkkkkkkkk.',
  '..kwwwwwwwwwwwwk',
  '.kwwWwwwwwwwwwwk',
  '..kwwwwwwwwwwwwk',
  '...kkkkkWkkkkkk.',
  '.......kWk......',
  '....kkkkWkkkk...',
  '...kwwwwWwwwwk..',
  '...kwwwwWwwwwwk.',
  '....kkkkWkkkkk..',
  '.......kWk......',
  '.......kWk......',
  '.......kWk......',
  '.......kWk......',
], { k: '#3a2410', w: '#d9b07a', W: '#9a6a3a' });

export const FLASK = grid([
  '..kkkk..',
  '..kwwk..',
  '..kwwk..',
  '.kwwwwk.',
  'kwbbbbwk',
  'kwbBbbwk',
  'kwbbbbwk',
  'kwbbbbwk',
  '.kkkkkk.',
], { k: '#3a3020', w: '#e2c58a', b: '#8ec8e0', B: '#c8ecf6' });

export const GLASS = grid([
  '..kkkkkk..',
  '.kwwwwwwk.',
  'kwWwwwwwwk',
  'kwwWwwwwwk',
  '.kwwwwwwk.',
  '..kkkkkk..',
], { k: '#4a7080', w: '#cfeaf4', W: '#ffffff' });

export const TONIC = grid([
  '..kk..',
  '.kwwk.',
  '.kwwk.',
  'kwggwk',
  'kgGgGk',
  'kgggGk',
  'kgggGk',
  '.kkkk.',
], { k: '#2a4a30', w: '#e8e8e0', g: '#6cc47a', G: '#4aa060' });

export const BAG = grid([
  '..kkkkkk..',
  '.kbbbbbbk.',
  '..kBBBBk..',
  '.kbbbbbbk.',
  'kbbbpbbbbk',
  'kbbpppbbbk',
  'kbbbpbbbbk',
  'kbbbbbbbdk',
  '.kkkkkkkk.',
], { k: '#3a2410', b: '#b9814a', B: '#8a5a33', p: '#e0b050', d: '#8a5a33' });

export const STONE = grid([
  '..kkkkk..',
  '.kssSssk.',
  'kssSsssSk',
  'ksssssSsk',
  'kSsssssSk',
  '.kkkkkkk.',
], { k: '#3a3a3a', s: '#a0a0a0', S: '#707070' });

export const CRATE = grid([
  'kkkkkkkkkkkk',
  'kwWwwwwwwWwk',
  'kWkwwwwwwkWk',
  'kwwkwwwwkwwk',
  'kwwwkwwkwwwk',
  'kwwwwkkwwwwk',
  'kwwwwkkwwwwk',
  'kwwwkwwkwwwk',
  'kwwkwwwwkwwk',
  'kWkwwwwwwkWk',
  'kwWwwwwwwWwk',
  'kkkkkkkkkkkk',
], { k: '#4a2f1e', w: '#c9955a', W: '#a06c38' });

// ---- The creatures --------------------------------------------------------------------------------------------------

const ACCENT = { y: '#ffe066', o: '#ff9a3c', g: '#62c46a', G: '#3f9a4c', r: '#e0504c', w: '#ffffff', x: '#ff9aa8', t: '#c9953c', T: '#7d5718', n: '#fff6c8', s: '#cfd6dc', S: '#9aa4ae' };

/** The colours of a creature of this hue: base, light side, shade, rim. A null hue is wet slate. */
export function palette(hue) {
  if (hue === null) return { b: hex('#8b929c'), B: hex('#aab1ba'), d: hex('#6b727c'), k: hex('#2c3038') };
  return { b: hsl(hue, 0.62, 0.55), B: hsl(hue, 0.7, 0.72), d: hsl(hue, 0.6, 0.38), k: hsl(hue, 0.5, 0.15) };
}

/** Build one creature in a `size` by `size` cell. `blobs` are ellipses [cx, cy, rx, ry, key]; `parts` are lettered grids placed at (x, y), drawn behind the body when `back`. */
function build({ hue, size = 24, blobs, parts = [], eyes, cheeks = true, extra, pose = 'calm' }) {
  const pal = palette(hue);
  const colour = { ...Object.fromEntries(Object.entries(ACCENT).map(([k, v]) => [k, hex(v)])), ...pal };
  const spr = spriteOf(size, size);
  const put = (x, y, c) => {
    if (x >= 0 && y >= 0 && x < size && y < size) spr.cells[y * size + x] = c;
  };
  const placePart = p => {
    const g = grid(p.rows, { ...colour, ...(p.colours ?? {}) });
    overlay(spr, g, p.x, p.y);
  };
  for (const p of parts.filter(p => p.back)) placePart(p);
  const lead = blobs[0];
  for (const [cx, cy, rx, ry, key = 'b'] of blobs) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      let k = key;
      if (key === 'b') {
        const l = -(x + 0.5 - lead[0]) / lead[2] * 0.5 - (y + 0.5 - lead[1]) / lead[3] * 0.7;
        k = l > 0.52 ? 'B' : l < -0.5 ? 'd' : 'b';
      }
      put(x, y, colour[k]);
    }
  }
  for (const p of parts.filter(p => !p.back)) placePart(p);
  if (extra) extra(spr, put, colour);
  // The rim: a dark cell wherever a clear cell touches the body above, below or beside it.
  const rim = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (spr.cells[y * size + x]) continue;
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < size && y + dy < size && spr.cells[(y + dy) * size + x + dx]);
    if (near) rim.push([x, y]);
  }
  for (const [x, y] of rim) put(x, y, colour.k);
  if (eyes && pose === 'glad') {
    // The second pose: each eye a closed arch, a small open smile between them, and a spark of joy in the clear corners.
    for (const ex of [eyes.x, eyes.x + eyes.gap]) {
      put(ex - 1, eyes.y + 1, colour.k);
      put(ex, eyes.y, colour.k);
      put(ex + 1, eyes.y, colour.k);
      put(ex + 2, eyes.y + 1, colour.k);
    }
    const mx = Math.round(eyes.x + eyes.gap / 2 + 0.5);
    put(mx - 1, eyes.y + 3, colour.k);
    put(mx, eyes.y + 4, colour.k);
    put(mx + 1, eyes.y + 4, colour.k);
    put(mx + 2, eyes.y + 3, colour.k);
    put(mx, eyes.y + 3, hex('#e0504c'));
    put(mx + 1, eyes.y + 3, hex('#e0504c'));
    if (cheeks) {
      put(eyes.x - 2, eyes.y + 3, hex('#ff9aa8'));
      put(eyes.x + eyes.gap + 3, eyes.y + 3, hex('#ff9aa8'));
    }
    const spark = (cx, cy) => {
      for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) if (!spr.cells[(cy + dy) * size + cx + dx]) put(cx + dx, cy + dy, hex('#ffe066'));
    };
    spark(2, 2);
    spark(size - 3, 3);
  } else if (eyes) {
    for (const ex of [eyes.x, eyes.x + eyes.gap]) {
      put(ex, eyes.y, colour.k);
      put(ex + 1, eyes.y, colour.k);
      put(ex, eyes.y + 1, colour.k);
      put(ex + 1, eyes.y + 1, colour.k);
      put(ex, eyes.y, hex('#ffffff'));
      if (eyes.tall) {
        put(ex, eyes.y + 2, colour.k);
        put(ex + 1, eyes.y + 2, colour.k);
      }
    }
    if (cheeks) {
      put(eyes.x - 1, eyes.y + 3, hex('#ff9aa8'));
      put(eyes.x + eyes.gap + 2, eyes.y + 3, hex('#ff9aa8'));
    }
  }
  return spr;
}

const rows = (...r) => r;

/** The species, in the order of the wheel. Each has a hue (degrees) or none. */
export const SPECIES = {
  emberpup: { name: 'Emberpup', hue: 15, sprite: (pose = 'calm') => build({ pose,
    hue: 15, blobs: [[11.5, 16, 8, 5.5], [11.5, 10, 6.6, 5.6], [8, 21.2, 2.6, 1.6], [15, 21.2, 2.6, 1.6]],
    parts: [
      { back: true, x: 4, y: 3, rows: rows('.bb.', 'bbbb', 'bbbb') },
      { back: true, x: 16, y: 3, rows: rows('.bb.', 'bbbb', 'bbbb') },
      { back: true, x: 19, y: 7, rows: rows('..y.', '.yyy', 'yoyy', 'yooy', '.oy.', '..b.') },
      { x: 7, y: 5, rows: rows('.BB.') },
    ],
    eyes: { x: 8, y: 9, gap: 5 },
    extra: (s, put, c) => { put(11, 12, c.k); put(12, 12, c.k); put(11, 13, c.r); put(12, 13, c.r); },
  }) },
  wickmoth: { name: 'Wickmoth', hue: 60, sprite: (pose = 'calm') => build({ pose,
    hue: 60, blobs: [[5.5, 10, 5.5, 6.5, 'B'], [18.5, 10, 5.5, 6.5, 'B'], [7, 16.5, 3.8, 3.5, 'b'], [17, 16.5, 3.8, 3.5, 'b'], [12, 13.5, 2.8, 5.5], [12, 8.2, 3.6, 3.2]],
    parts: [
      { back: true, x: 7, y: 1, rows: rows('k.....k', '.k...k.', '..k.k..') },
      { x: 3, y: 8, rows: rows('ww', 'ww') }, { x: 19, y: 8, rows: rows('ww', 'ww') },
      { x: 11, y: 18, rows: rows('yy', 'nn') },
    ],
    eyes: { x: 10, y: 7, gap: 3, tall: false }, cheeks: false,
  }) },
  rushhare: { name: 'Rushhare', hue: 105, sprite: (pose = 'calm') => build({ pose,
    hue: 105, blobs: [[10.5, 17, 7.5, 5.5], [11.5, 11.5, 5.6, 4.8], [8.5, 4.5, 1.8, 5.2], [15, 4, 1.8, 5.2], [18.5, 18, 2.2, 2.2, 'B'], [7.5, 21.5, 2.8, 1.5], [13.5, 21.5, 2.8, 1.5]],
    parts: [{ x: 8, y: 3, rows: rows('B', 'B', 'B') }, { x: 14, y: 2, rows: rows('B', 'B', 'B') }],
    eyes: { x: 8, y: 10, gap: 4 },
    extra: (s, put, c) => { put(11, 13, c.k); put(12, 13, c.k); },
  }) },
  mintwhorl: { name: 'Mintwhorl', hue: 150, sprite: (pose = 'calm') => build({ pose,
    hue: 150, blobs: [[10, 19, 9.5, 3.4], [4.5, 15.5, 3, 3.6], [14, 11.5, 6.8, 6.8, 'B']],
    parts: [{ back: true, x: 2, y: 8, rows: rows('k..k', 'k..k', '.kk.') }, { back: true, x: 5, y: 9, rows: rows('k..k', 'k..k') }],
    eyes: { x: 3, y: 14, gap: 3 },
    extra: (s, put, c) => {
      for (let y = 4; y < 20; y++) for (let x = 7; x < 22; x++) {
        const d = Math.hypot(x + 0.5 - 14, y + 0.5 - 11.5);
        if (d > 6.8 || y > 17.5) continue;
        if (Math.abs(d - 4.6) < 0.55 || Math.abs(d - 2.2) < 0.55 || (d < 1)) put(x, y, c.d);
      }
    },
  }) },
  kettleback: { name: 'Kettleback', hue: 195, sprite: (pose = 'calm') => build({ pose,
    hue: 195, blobs: [[14, 13, 8.8, 7.2], [4.5, 16.5, 3.2, 3], [8, 21.5, 2.6, 1.7], [18, 21.5, 2.6, 1.7]],
    parts: [
      { x: 1, y: 7, rows: rows('.kk', 'kbk', 'kbk') },
      { x: 12, y: 3, rows: rows('.kk.', 'kBBk', '.kk.') },
      { back: true, x: 21, y: 6, rows: rows('.kk', 'kk.', 'k..') },
      { x: 3, y: 1, rows: rows('.w.', 'w.w', '.w.'), colours: {} },
    ],
    eyes: { x: 3, y: 15, gap: 3, tall: false },
    extra: (s, put, c) => { for (let x = 9; x < 20; x++) put(x, 9, c.d); for (let y = 9; y < 20; y++) put(14, y, c.d); },
  }) },
  puddlekin: { name: 'Puddlekin', hue: 240, sprite: (pose = 'calm') => build({ pose,
    hue: 240, blobs: [[12, 16, 8.5, 6.2], [12, 10.5, 5, 6.2]],
    parts: [{ x: 11, y: 1, rows: rows('.gG', 'gGg', 'gg.', '.g.') }],
    eyes: { x: 8, y: 13, gap: 5 },
    extra: (s, put, c) => { put(11, 17, c.k); put(12, 17, c.k); put(10, 16, c.k); put(13, 16, c.k); put(12, 6, c.w); put(12, 7, c.w); },
  }) },
  bellwren: { name: 'Bellwren', hue: 285, sprite: (pose = 'calm') => build({ pose,
    hue: 285, blobs: [[12, 14.5, 8, 7], [6, 15, 3.2, 4, 'd'], [18, 15, 3.2, 4, 'd'], [9, 22, 1.5, 1.2, 'd'], [15, 22, 1.5, 1.2, 'd']],
    parts: [
      { back: true, x: 9, y: 20, rows: rows('.b..b.', 'bb..bb') },
      { x: 9, y: 2, rows: rows('..tt..', '.tttt.', 'ttTttt', 'tTTTTt', 'kkkkkk', '..tt..') },
      { x: 11, y: 12, rows: rows('oo', '.o') },
    ],
    eyes: { x: 7, y: 10, gap: 6, tall: true },
  }) },
  pinfox: { name: 'Pinfox', hue: 330, sprite: (pose = 'calm') => build({ pose,
    hue: 330, blobs: [[11, 16.5, 7.5, 5], [14.5, 10.5, 5.5, 4.6], [5, 15, 3.8, 5.6], [3.8, 11, 1.9, 2, 'B'], [8.5, 21.8, 2.4, 1.4], [15, 21.8, 2.4, 1.4], [19, 12.5, 3, 2, 'B']],
    parts: [
      { back: true, x: 11, y: 3, rows: rows('.bb.', 'bbbb', 'bbbb') },
      { back: true, x: 17, y: 4, rows: rows('.bb.', 'bbbb', 'bbbb') },
      { x: 18, y: 1, rows: rows('.s', 's.', 'r.') },
    ],
    eyes: { x: 13, y: 9, gap: 4 },
    extra: (s, put, c) => { put(20, 13, c.k); put(21, 13, c.k); },
  }) },
  slatewick: { name: 'Slatewick', hue: null, sprite: (pose = 'calm') => build({ pose,
    hue: null, blobs: [[12, 16, 10, 6.5], [12, 17, 7, 4.2, 'B']],
    parts: [{ x: 11, y: 5, rows: rows('.n.', 'nnn', '.n.', '.k.', '.k.') }],
    eyes: { x: 8, y: 14, gap: 5 }, cheeks: false,
    extra: (s, put, c) => { put(11, 18, c.k); put(12, 18, c.k); },
  }) },
};

/** All of them in the order of the wheel (hue ascending), with the gray one last. */
export const WHEEL_ORDER = ['emberpup', 'wickmoth', 'rushhare', 'mintwhorl', 'kettleback', 'puddlekin', 'bellwren', 'pinfox'];

/** Each species' sprite is built once per call site; `creature('pinfox')` returns a fresh, equal sprite. `pose` is 'calm' (wide eyes) or 'glad' (eyes closed in arches, an open smile, sparks of joy). */
export const creature = (id, pose = 'calm') => SPECIES[id].sprite(pose);

/** A copy of a sprite with some colours swapped: `pairs` is a list of ['#from', '#to'], matched by exact colour. */
export function recolored(spr, pairs) {
  const key = c => c.map(v => Math.round(v * 255)).join(',');
  const table = new Map(pairs.map(([a, b]) => [key(hex(a)), hex(b)]));
  const out = spriteOf(spr.w, spr.h);
  spr.cells.forEach((c, i) => { out.cells[i] = c ? table.get(key(c)) ?? c : null; });
  return out;
}

/** The traveller (the reader): Teasel's figure in a blue cloak and a red scarf, seen from the front and from behind. */
const TRAVELLER_SWAPS = [['#a4502a', '#3f62a0'], ['#763820', '#2b4678'], ['#cf7a40', '#5a82c4'], ['#e89a5a', '#86a6dc'], ['#6fa055', '#d9503c'], ['#46742f', '#a83024'], ['#6a3018', '#1c2850']];
export const TRAVELLER = recolored(TEASEL, TRAVELLER_SWAPS);
export const TRAVELLER_BACK = recolored(TEASEL_BACK, TRAVELLER_SWAPS);
