// Plate 1, "The Lowlight": a storybook endpaper map of the country. Three lands (the Saltwrack coast, the meadow
// country, and Tickwood) lie as islands in a sea of mist. Every land is the real top-down renderer's picture of the
// real map from games/, sixteen pixels to a tile, with the exploration of each tile set along a traveller's path:
// spectrum and gold on the road itself, one colour either side of it, a coarse sketch at the margin, and the
// coarse gray blocks of the unseen beyond. A dotted trail follows the road; a ferry route crosses the mist between
// lands; place names are lettered in the engine's pixel font; a compass rose and a legend of the five stages
// (Unseen, Sketch, Mono, Spectrum, Metallic, each a real patch of ground through the real renderer) sit at the foot;
// a border of beads wakes from gray to gold along its length.

import { PAGE } from './figure-files.mjs';
import { blend, canvas, text } from './draw.mjs';
import { hslToRgb } from '../../src/core/color.ts';
import { DEFAULT_TUNING, REVEAL_STAGES } from '../../src/reveal/reveal.ts';
import { lineWidth } from '../../src/render/text.ts';
import { crop, fbm, glow, hash, hex, mix, noise, paste, pdisc, pline, poly, prect, ruledFrame, setPx, shoot, stage, stamp, wholeMap } from './art-handbook-kit.mjs';
import { creature, ferry } from './art-handbook-sprites.mjs';
import { CREAM, GOLD, GOLD_D, INKB, NAVY, border, inked, inkedCentered, plaque, spaced } from './art-handbook-ornament.mjs';

const [W, H] = PAGE;

const SEA_A = hex('#566f93');
const SEA_B = hex('#8aa2c2');

// ---- Fields: where the traveller has been ------------------------------------------------------------------------

/** The distance from a point to a polyline of tile coordinates. */
function pathDistance(px, py, pts) {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy)));
  }
  return best;
}

/** An exploration field: colour along a trail (spectrum on it, one colour near it, a sketch at its margin) and round lit patches around `lamps`. */
function trailField(pts, { reach = 3.4, lamps = [], seed = 1 } = {}) {
  return (x, y) => {
    const wob = (fbm(x * 0.4, y * 0.4, seed) - 0.5) * 0.3;
    let e = 1.1 - pathDistance(x + 0.5, y + 0.5, pts) / reach + wob;
    for (const [lx, ly, r] of lamps) e = Math.max(e, 1.12 - Math.hypot(x + 0.5 - lx, y + 0.5 - ly) / r + wob);
    return e;
  };
}

// ---- The lands ----------------------------------------------------------------------------------------------------

const LANDS = [
  {
    key: 'strand', game: 'saltwrack', map: 'strand', x: 74, y: 226, seed: 3, reach: 6.5,
    trail: [[3.5, 16.5], [3.5, 9.5], [22.5, 9.5]], lamps: [[3.5, 15, 6], [20, 9.5, 8], [12, 4.5, 5]], hero: [20.5, 9.5, 0],
  },
  {
    key: 'saltpans', game: 'saltwrack', map: 'saltpans', x: 478, y: 252, seed: 5, reach: 6,
    trail: [[0.5, 7.5], [8, 7.5], [13, 9], [19.5, 7.5]], lamps: [[1, 7.5, 6], [17, 8, 6]], hero: [18.5, 7.5, 0],
  },
  {
    key: 'headland', game: 'saltwrack', map: 'headland', x: 812, y: 232, seed: 8, reach: 5.5,
    trail: [[0.5, 11.5], [6, 11.5], [10, 6], [13, 4]], lamps: [[1, 11.5, 6], [13, 4, 5.5]], hero: [13.5, 4.5, -Math.PI / 2],
  },
  {
    key: 'meadow', game: 'starter', map: 'meadow', x: 157, y: 588, seed: 11, reach: 7,
    trail: [[2.5, 28.5], [10.5, 28.5], [10.5, 18.5], [30.5, 18.5], [30.5, 9.5], [21.5, 7.5]], lamps: [[21.5, 6.5, 11], [3, 28, 8], [10.5, 18.5, 8], [30.5, 18.5, 8], [30.5, 9.5, 6], [43, 19, 6.5], [50.5, 18.5, 5], [14, 30, 6]], hero: [21.5, 7.5, -Math.PI / 2],
  },
  {
    key: 'hollow', game: 'tickwood', map: 'hollow', x: 74, y: 1226, seed: 13, cropRows: [9, 25], cropCols: [0, 38], reach: 6.5,
    trail: [[5.5, 24.5], [6.5, 22.5], [28, 22.5], [28, 15], [27.5, 11.5]], lamps: [[6, 23.5, 7], [27.5, 11.5, 8], [28, 20, 6], [14, 22.5, 5]], hero: [27.5, 12.5, -Math.PI / 2],
  },
];

/** A land's rectangle on the page and the crop of its render that is shown. */
function landRect(land, state) {
  const rows = land.cropRows ?? [0, state.map.height];
  const cols = land.cropCols ?? [0, state.map.width];
  return { sx: cols[0] * 16, sy: rows[0] * 16, w: (cols[1] - cols[0]) * 16, h: (rows[1] - rows[0]) * 16, x: land.x, y: land.y, tileY0: rows[0], tileX0: cols[0] };
}

// ---- The sea of mist -----------------------------------------------------------------------------------------------

function sea(f) {
  for (let by = 0; by < H; by += 6) {
    for (let bx = 0; bx < W; bx += 6) {
      const n = noise(bx * 0.012, by * 0.012, 21) * 0.7 + (hash(bx, by, 22) - 0.5) * 0.18;
      const c = mix(SEA_A, SEA_B, Math.max(0, Math.min(1, n + 0.12)));
      prect(f, bx, by, 6, 6, c);
    }
  }
  // Wave marks: short pale dashes with a darker line under them.
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(hash(i, 1, 23) * W);
    const y = Math.floor(hash(i, 2, 23) * H);
    const l = 8 + Math.floor(hash(i, 3, 23) * 14);
    prect(f, x, y, l, 2, hex('#e6eaf3'));
    prect(f, x + 2, y + 2, l - 2, 2, hex('#9fabbf'));
  }
}

/** Is the pixel on a land, once its coast is worn irregular? */
function onLand(x, y, r, seed) {
  const d = Math.min(x - r.x, r.x + r.w - 1 - x, y - r.y, r.y + r.h - 1 - y);
  return d + 60 * (fbm(x * 0.012 + seed * 7, y * 0.012 + seed * 3, seed, 4) - 0.5) > 20;
}

function island(f, land, state, shot, r) {
  const set = [];
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) {
      if (!onLand(x, y, r, land.seed)) continue;
      set.push([x, y]);
    }
  }
  const has = new Set(set.map(([x, y]) => y * W + x));
  // A drop shadow to the lower right, then the surf, then the land itself.
  for (const [x, y] of set) {
    for (const [dx, dy] of [[5, 6], [4, 5]]) if (!has.has((y + dy) * W + x + dx)) blend(f, x + dx, y + dy, [0.1, 0.12, 0.25], 0.22);
  }
  for (const [x, y] of set) {
    for (let k = 1; k <= 5; k++) {
      for (const [dx, dy] of [[-k, 0], [k, 0], [0, -k], [0, k]]) {
        if (has.has((y + dy) * W + x + dx)) continue;
        const h = hash(x + dx, y + dy, 24);
        if (k <= 2 || h > 0.35 + k * 0.1) setPx(f, x + dx, y + dy, k <= 2 ? hex('#f6f2ea') : mix(hex('#eef0f6'), SEA_B, k / 6));
      }
    }
  }
  for (const [x, y] of set) {
    const i = ((y - r.y + r.sy) * shot.width + (x - r.x + r.sx)) * 4;
    setPx(f, x, y, [shot.data[i] / 255, shot.data[i + 1] / 255, shot.data[i + 2] / 255]);
  }
}

// ---- Ink: lettering, the trail, the route ------------------------------------------------------------------------------

/** A dotted trail along tile points mapped onto the page: dark dot, cream dot, evenly spaced. */
function trail(f, pts, toPage) {
  const P = pts.map(([x, y]) => toPage(x, y));
  let carry = 0;
  let n = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const [x0, y0] = P[i];
    const [x1, y1] = P[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    for (let s = carry; s < len; s += 11) {
      const x = Math.round(x0 + ((x1 - x0) * s) / len);
      const y = Math.round(y0 + ((y1 - y0) * s) / len);
      pdisc(f, x, y, 3.4, INKB);
      pdisc(f, x, y, 2.2, n % 2 === 0 ? hex('#ffe9a8') : hex('#fff8e0'));
      n++;
    }
    carry = ((carry + Math.ceil((len - carry) / 11) * 11) - len);
  }
}

/** A dashed route as a quadratic curve from a to b through c. */
function route(f, a, b, c, col) {
  let n = 0;
  let px = a[0];
  let py = a[1];
  for (let i = 1; i <= 160; i++) {
    const t = i / 160;
    const x = (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0];
    const y = (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1];
    if (Math.floor(n / 2) % 2 === 0) {
      prect(f, Math.round(x) - 1, Math.round(y) - 1, 3, 3, col);
    }
    n += Math.hypot(x - px, y - py) / 3;
    px = x;
    py = y;
  }
}

// ---- Compass, legend, banner, border ---------------------------------------------------------------------------------

function compass(f, cx, cy, R) {
  glow(f, cx, cy, R * 1.5, hex('#ffe9a8'), 0.18, 2);
  pdisc(f, cx, cy, R + 6, INKB);
  pdisc(f, cx, cy, R + 3, GOLD);
  pdisc(f, cx, cy, R, CREAM);
  for (let a = 0; a < 360; a += 15) {
    const r0 = a % 90 === 0 ? R - 12 : R - 7;
    const rad = (a * Math.PI) / 180;
    pline(f, Math.round(cx + Math.cos(rad) * r0), Math.round(cy + Math.sin(rad) * r0), Math.round(cx + Math.cos(rad) * (R - 2)), Math.round(cy + Math.sin(rad) * (R - 2)), INKB);
  }
  const star = (len, wid, col, shade, rot) => {
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2;
      const tip = [cx + Math.cos(a) * len, cy + Math.sin(a) * len];
      const l = [cx + Math.cos(a - Math.PI / 2) * wid, cy + Math.sin(a - Math.PI / 2) * wid];
      const r = [cx + Math.cos(a + Math.PI / 2) * wid, cy + Math.sin(a + Math.PI / 2) * wid];
      poly(f, [[cx, cy], l, tip], col);
      poly(f, [[cx, cy], tip, r], shade);
    }
  };
  star(R * 0.62, R * 0.12, hex('#7d8fd8'), hex('#3d4a96'), Math.PI / 4);
  star(R * 0.9, R * 0.17, hex('#f0c060'), hex('#a8702a'), 0);
  pdisc(f, cx, cy, R * 0.12, CREAM);
  pdisc(f, cx, cy, R * 0.06, hex('#d9482e'));
  inkedCentered(f, 'N', cx, cy - R - 30, 4, INKB, CREAM);
  inkedCentered(f, 'S', cx, cy + R + 8, 3, INKB, CREAM);
  inked(f, 'E', cx + R + 10, cy - 10, 3, INKB, CREAM);
  inked(f, 'W', cx - R - 28, cy - 10, 3, INKB, CREAM);
}

/** The five stages as five real patches of the starter meadow, one under another, each drawn by the real renderer at that stage's own exploration. */
function legend(f, x0, y0, cw, ch) {
  const levels = REVEAL_STAGES.map((s, i) => {
    const next = REVEAL_STAGES[i + 1];
    const from = i === 0 ? 0 : DEFAULT_TUNING.stages[s.name];
    return next === undefined ? 1 : (from + DEFAULT_TUNING.stages[next.name]) / 2;
  });
  const names = ['UNSEEN', 'SKETCH', 'MONO', 'SPECTRUM', 'METALLIC'];
  const notes = ['coarse, gray', 'a first guess', 'one colour', 'all colours', 'a living sheen'];
  const panelW = 292;
  const panelH = 5 * (ch + 20) + 52;
  prect(f, x0 - 14, y0 - 14, panelW, panelH, INKB);
  prect(f, x0 - 12, y0 - 12, panelW - 4, panelH - 4, GOLD);
  prect(f, x0 - 9, y0 - 9, panelW - 10, panelH - 10, NAVY);
  text(f, 'THE FIVE STAGES', x0 + 4, y0 - 1, hex('#fff0c0'), 2);
  // One game, one map, five small shots: the camera is put so the crop (the lake shore and the sand by it) is at the frame's left edge and the traveller is out of it.
  const FW = 300;
  const FH = 110;
  const left = 33 * 16 + 20;
  const top = 14 * 16 + 4;
  const state = stage('starter', 'meadow', { field: 0, entities: false, player: { x: (left + FW / 2) / 16, y: (top + FH / 2) / 16 } });
  levels.forEach((level, i) => {
    state.field.values.fill(level);
    const patch = crop(shoot(state, 'topdown', FW, FH), 0, 0, cw, ch);
    const y = y0 + 28 + i * (ch + 20);
    paste(f, patch, x0, y, 1);
    ruledFrame(f, x0 - 3, y - 3, cw + 6, ch + 6, [[0, 1, INKB], [1, 2, GOLD], [3, 1, INKB]]);
    text(f, names[i], x0 + cw + 14, y + 4, hex('#fff0c0'), 2);
    text(f, notes[i], x0 + cw + 14, y + 24, hex('#c3c8ea'), 2);
    if (i < levels.length - 1) {
      const ax = x0 + cw / 2;
      const ay = y + ch + 4;
      pline(f, ax, ay, ax, ay + 10, GOLD);
      pline(f, ax, ay + 11, ax - 4, ay + 6, GOLD);
      pline(f, ax, ay + 11, ax + 4, ay + 6, GOLD);
    }
  });
}

function banner(f, x, y, w, h) {
  prect(f, x - 8, y - 8, w + 16, h + 16, INKB);
  prect(f, x - 6, y - 6, w + 12, h + 12, GOLD);
  prect(f, x - 3, y - 3, w + 6, h + 6, INKB);
  prect(f, x, y, w, h, NAVY);
  for (let i = 8; i < w - 8; i += 12) {
    prect(f, x + i, y + 6, 3, 3, i % 36 === 8 ? hex('#fff0c0') : GOLD_D);
    prect(f, x + i, y + h - 9, 3, 3, i % 36 === 8 ? hex('#fff0c0') : GOLD_D);
  }
  inkedCentered(f, 'THE LOWLIGHT', x + w / 2, y + 22, 9, hex('#fff0c0'), hex('#101030'));
  const sub = 'a map of the country, as far as it is known';
  text(f, sub, Math.round(x + w / 2 - lineWidth(sub, 3) / 2), y + h - 34, hex('#c9cdf0'), 3);
}

// ---- The page ---------------------------------------------------------------------------------------------------------

/** Region names lettered across a land, each in its region's colour, with the name of the land on a plaque. */
function lettering(f, placed) {
  const P = (key, tx, ty) => [placed[key].x + (tx - placed[key].tileX0) * 16, placed[key].y + (ty - placed[key].tileY0) * 16];
  const dk = hue => hslToRgb([hue, 0.7, 0.2]);
  let [x, y] = P('meadow', 10, 13.2);
  spaced(f, 'FERNREACH', x, y, 3, dk(128), CREAM, 4);
  [x, y] = P('meadow', 30, 13.2);
  spaced(f, 'TARNWATER', x, y, 3, dk(208), CREAM, 4);
  [x, y] = P('meadow', 50, 13.2);
  spaced(f, 'EMBERLOW', x, y, 3, dk(24), CREAM, 4);
  [x, y] = P('hollow', 9, 12);
  spaced(f, 'MOSSGEAR', x, y, 3, dk(175), CREAM, 3);
  [x, y] = P('hollow', 28, 17.2);
  spaced(f, 'BRASSFALL', x, y, 3, dk(35), CREAM, 3);
  [x, y] = P('strand', 13, 2.5);
  spaced(f, 'WRACKLINE', x, y, 3, hex('#173a4a'), CREAM, 3);
  [x, y] = P('saltpans', 10, 3.2);
  spaced(f, 'SALTPANS', x, y, 3, hex('#5a3d12'), CREAM, 3);
  [x, y] = P('headland', 10, 13.6);
  spaced(f, "HERON'S REACH", x, y, 3, hex('#173a4a'), CREAM, 2);
  // Named places, set small beside their marks.
  [x, y] = P('meadow', 3.4, 28);
  inked(f, 'OLDCAIRN', x + 22, y - 26, 3, INKB, CREAM);
  inked(f, 'where the ferry lands', x + 22, y - 2, 2, INKB, CREAM);
  [x, y] = P('meadow', 21.5, 5.2);
  inked(f, "TEASEL'S LAMP-HUT", x + 40, y - 12, 2, INKB, CREAM);
  [x, y] = P('meadow', 11, 17);
  inked(f, 'the signpost', x + 10, y - 26, 2, INKB, CREAM);
  // The lands themselves, on plaques set in the sea between and beside them.
  plaque(f, placed.strand.x + 130, placed.strand.y - 10, 'SALTWRACK', 3);
  plaque(f, placed.meadow.x + 560, placed.meadow.y - 30, 'THE MEADOW COUNTRY', 3);
  plaque(f, placed.hollow.x + 290, placed.hollow.y - 24, 'TICKWOOD', 3);
}

/** A small hand-set lamp mark: a flame in a cage on a post, for the keeper's hut and the landings. */
function lampMark(f, x, y) {
  glow(f, x, y - 6, 26, hex('#ffd480'), 0.45, 2);
  prect(f, x - 1, y - 2, 3, 12, INKB);
  prect(f, x - 5, y - 14, 11, 13, INKB);
  prect(f, x - 4, y - 13, 9, 11, hex('#ffe08a'));
  prect(f, x - 2, y - 11, 5, 7, hex('#ffffff'));
  prect(f, x - 6, y - 16, 13, 3, INKB);
}

function creaturesOnMap(f, placed) {
  const P = (key, tx, ty) => [placed[key].x + (tx - placed[key].tileX0) * 16, placed[key].y + (ty - placed[key].tileY0) * 16];
  const put = (name, key, tx, ty, body, accent, k = 3) => {
    const [x, y] = P(key, tx, ty);
    const spr = creature(name, body, accent);
    stamp(f, spr, Math.round(x - (spr.width * k) / 2), Math.round(y - spr.height * k), k);
  };
  put('sunnet', 'meadow', 14, 24.3, hex('#f2c040'), hex('#e87020'));
  put('reedling', 'meadow', 25.5, 13.6, hex('#6bc4a0'), hex('#f0a040'));
  put('brookit', 'strand', 9, 12.6, hex('#4aa0c8'), hex('#f0e070'));
  put('cindrel', 'hollow', 21, 22.9, hex('#e0703a'), hex('#ffd060'));
  put('duskmoth', 'saltpans', 3, 13.4, hex('#7a6ad0'), hex('#f0c040'));
  // Gray ones in the fog, eyes alight: the unseen watching back.
  for (const [name, key, tx, ty] of [['mistling', 'meadow', 45, 24], ['thistlemaw', 'meadow', 52, 9], ['kilnback', 'meadow', 40, 31], ['mistling', 'hollow', 33, 20], ['mistling', 'headland', 15, 10]]) {
    const [x, y] = P(key, tx, ty);
    const spr = creature(name, hex('#a9a9b3'), hex('#c4c4cc'));
    stamp(f, spr, Math.round(x - (spr.width * 3) / 2), Math.round(y - spr.height * 3), 3, c => (c[0] > 0.97 && c[1] > 0.97 ? [1, 0.92, 0.55] : mix(c, [0.78, 0.78, 0.8], 0.5)));
  }
}

export function drawPlate1() {
  const f = canvas(W, H, SEA_A);
  sea(f);
  const placed = {};
  for (const land of LANDS) {
    const state = stage(land.game, land.map, { field: trailField(land.trail, { reach: land.reach, lamps: land.lamps, seed: land.seed }), player: { x: land.hero[0], y: land.hero[1], angle: land.hero[2] } });
    const shot = wholeMap(state);
    const r = landRect(land, state);
    placed[land.key] = r;
    island(f, land, state, shot, r);
  }
  const tp = land => (tx, ty) => [placed[land.key].x + (tx - placed[land.key].tileX0) * 16, placed[land.key].y + (ty - placed[land.key].tileY0) * 16];
  for (const land of LANDS) trail(f, land.trail, tp(land));
  creaturesOnMap(f, placed);
  // The ferry crosses the mist between the lands, on a dashed route, with its lantern lit.
  route(f, [420, 512], [560, 640], [470, 600], hex('#f3ead2'));
  route(f, [540, 1170], [380, 1248], [470, 1230], hex('#f3ead2'));
  paste(f, ferry(), 330, 520, 2);
  paste(f, ferry(), 700, 1130, 2);
  lampMark(f, ...tp(LANDS[3])(21.5, 5.4).map(Math.round));
  lampMark(f, ...tp(LANDS[3])(3, 27.6).map(Math.round));
  // Small boats and a few gray heads in the mist of the open sea.
  paste(f, ferry(), 80, 522, 2);
  paste(f, ferry(), 1080, 1096, 2);
  for (const [x, y] of [[1040, 560], [96, 1160], [860, 1204], [1090, 1180]]) {
    const spr = creature('mistling', hex('#b9bccb'), hex('#d8d8e4'));
    stamp(f, spr, x, y, 3, c => (c[0] > 0.97 && c[1] > 0.97 ? [1, 0.92, 0.55] : c));
  }
  lettering(f, placed);
  banner(f, 152, 66, 972, 120);
  compass(f, 770, 1372, 80);
  legend(f, 922, 1246, 84, 38);
  plaque(f, 637, 1528, 'WALK TOWARD SOMETHING', 4);
  border(f);
  return f;
}
