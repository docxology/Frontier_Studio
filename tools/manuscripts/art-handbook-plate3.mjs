// Plate 3, "A Place Waking": the same road to the water at Oldcairn, seen five times by the real chase view
// (src/render/chase.ts), once at the middle of each reveal stage (Unseen, Sketch, Mono, Spectrum, Metallic), on a
// staircase of five framed cards that steps down the page from the top left to the bottom right. The page itself wakes
// along the same diagonal: its ground is coarse gray blocks at the top left and fine warm colour at the bottom right.
// In the empty corner above the stairs a disc shows the same place from above (the real top-down view) with all five
// stages at once, in rings that radiate from the middle. Down the left margin a bestiary of five little creatures goes
// from a coarse gray shape to a gold-sheened one, each pushed through the engine's own reveal ramp. Teasel stands
// by the stairs with her lantern raised, and the page says what she says: walk toward something.

import { PAGE } from './figure-files.mjs';
import { blend, canvas, text } from './draw.mjs';
import { DEFAULT_TUNING, REVEAL_STAGES, applyReveal, reveal } from '../../src/reveal/reveal.ts';
import { lineWidth } from '../../src/render/text.ts';
import { GOLD, GOLD_D, INKB, NAVY, border, inkedCentered, plaque } from './art-handbook-ornament.mjs';
import { cairn, conifer, creature, hut, teasel, tree } from './art-handbook-sprites.mjs';
import { diamond, glow, hash, hex, mix, noise, paste, pdisc, prect, ruledFrame, setPx, shoot, smooth, stage, stamp } from './art-handbook-kit.mjs';
import { hslToRgb } from '../../src/core/color.ts';

const [W, H] = PAGE;

/** The exploration at the middle of each stage, where a place sits while it is in that stage. */
const LEVELS = REVEAL_STAGES.map((s, i) => {
  const next = REVEAL_STAGES[i + 1];
  const from = i === 0 ? 0 : DEFAULT_TUNING.stages[s.name];
  return next === undefined ? 0.97 : (from + DEFAULT_TUNING.stages[next.name]) / 2;
});
const NAMES = ['UNSEEN', 'SKETCH', 'MONO', 'SPECTRUM', 'METALLIC'];
const NOTES = ['coarse, misted, and gray', 'edges return, no colour yet', 'sharp, clear, one colour', 'the whole wheel opens', 'a sheen that moves'];

const PLAYER = { x: 8.5, y: 18.5, angle: Math.PI };

const CARD = { w: 340, h: 208, x0: 62, y0: 214, dx: 192, dy: 276 };
const cardPos = i => [CARD.x0 + i * CARD.dx + 22, CARD.y0 + i * CARD.dy + 22];

// ---- The page wakes ----------------------------------------------------------------------------------------------------

function wakingGround(f) {
  const bands = [[0.0, 28], [0.2, 16], [0.4, 10], [0.6, 6], [0.8, 4]];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = Math.max(0, Math.min(1, (x / W) * 0.45 + (y / H) * 0.55 + (noise(x * 0.004, y * 0.004, 5) - 0.5) * 0.12));
      let bs = 28;
      for (const [from, size] of bands) if (t >= from) bs = size;
      const bx = Math.floor(x / bs);
      const by = Math.floor(y / bs);
      const n = hash(bx, by, 41);
      const gray = 0.8 + (n - 0.5) * 0.06;
      const hue = (t * 540 + hash(bx >> 2, by >> 2, 42) * 40) % 360;
      let c = [gray, gray, gray * 1.02];
      c = mix(c, hslToRgb([212, 0.4, 0.7]), smooth(0.2, 0.46, t) * 0.7);
      c = mix(c, hslToRgb([hue, 0.7, 0.74 + (n - 0.5) * 0.06]), smooth(0.46, 0.72, t) * 0.85);
      c = mix(c, [0.99, 0.84 + (n - 0.5) * 0.06, 0.48], smooth(0.74, 0.98, t) * 0.95);
      setPx(f, x, y, c);
    }
  }
  // Warm sparkle toward the end of the stairs.
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(hash(i, 1, 43) * W);
    const y = Math.floor(hash(i, 2, 43) * H);
    const t = (x / W) * 0.45 + (y / H) * 0.55;
    if (t < 0.72) continue;
    setPx(f, x, y, [1, 0.98, 0.8]);
    if (hash(i, 3, 43) > 0.6) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) setPx(f, x + dx, y + dy, [1, 0.92, 0.65]);
  }
}

// ---- Cards -------------------------------------------------------------------------------------------------------------

function cardFrame(f, x, y, w, h, hot) {
  ruledFrame(f, x - 22, y - 22, w + 44, h + 44, [[0, 3, INKB], [3, 4, GOLD], [7, 3, INKB], [10, 8, NAVY], [18, 3, INKB], [21, 1, GOLD]]);
  for (let i = 0; i < w + 12; i += 16) for (const yy of [y - 14, y + h + 10]) prect(f, x - 6 + i, yy, 3, 3, i % 48 === 0 ? hex('#fff0c0') : GOLD);
  for (let i = 0; i < h + 12; i += 16) for (const xx of [x - 14, x + w + 10]) prect(f, xx, y - 6 + i, 3, 3, i % 48 === 0 ? hex('#fff0c0') : GOLD);
  for (const [cx, cy] of [[x - 22, y - 22], [x + w + 21, y - 22], [x - 22, y + h + 21], [x + w + 21, y + h + 21]]) {
    prect(f, cx - 10, cy - 10, 21, 21, INKB);
    prect(f, cx - 8, cy - 8, 17, 17, GOLD);
    prect(f, cx - 5, cy - 5, 11, 11, NAVY);
    diamond(f, cx, cy, 4, hex('#fff0c0'));
    diamond(f, cx, cy, 2, hot ? hex('#fff0c0') : hex('#d9482e'));
  }
}

function sparkles(f, x, y, w, h, n, seed) {
  for (let i = 0; i < n; i++) {
    const sx = x + Math.floor(hash(i, 1, seed) * w);
    const sy = y + Math.floor(hash(i, 2, seed) * h);
    const c = hash(i, 3, seed) > 0.5 ? [1, 0.94, 0.65] : [1, 1, 1];
    for (let d = -3; d <= 3; d++) {
      setPx(f, sx + d, sy, mix(c, [0.8, 0.8, 0.5], Math.abs(d) / 4));
      setPx(f, sx, sy + d, mix(c, [0.8, 0.8, 0.5], Math.abs(d) / 4));
    }
    setPx(f, sx, sy, [1, 1, 1]);
  }
}

function card(f, i) {
  const [x, y] = cardPos(i);
  const state = stage('starter', 'meadow', { field: LEVELS[i], player: PLAYER });
  const frame = shoot(state, 'chase', CARD.w / 2, (CARD.h - 32) / 2);
  cardFrame(f, x, y, CARD.w, CARD.h, i === 4);
  paste(f, frame, x, y, 2);
  if (i === 0) {
    // The unseen look back: two small eyes in the mist.
    for (const dx of [-7, 7]) {
      glow(f, x + 252 + dx, y + 92, 9, hex('#ffe69a'), 0.35, 2);
      prect(f, x + 251 + dx, y + 91, 3, 3, hex('#fff6c8'));
    }
  }
  if (i === 4) sparkles(f, x + 8, y + 8, CARD.w - 16, CARD.h - 50, 14, 60);
  // The caption strip under the picture.
  prect(f, x, y + CARD.h - 32, CARD.w, 32, NAVY);
  prect(f, x, y + CARD.h - 32, CARD.w, 3, GOLD_D);
  text(f, NOTES[i], Math.round(x + CARD.w / 2 - lineWidth(NOTES[i], 2) / 2), y + CARD.h - 22, hex('#fff0c0'), 2);
  // The stage's own plaque on the top rail, and two lines of what it is on the rail below.
  const pw = lineWidth(NAMES[i], 3) + 22;
  plaque(f, x + CARD.w - Math.round(pw / 2), y - 22 - 23, NAMES[i], 3);
  // A numbered badge on the top left corner.
  pdisc(f, x - 22, y - 22, 17, INKB);
  pdisc(f, x - 22, y - 22, 15, GOLD);
  pdisc(f, x - 22, y - 22, 12, NAVY);
  inkedCentered(f, String(i + 1), x - 22, y - 30, 2, hex('#fff0c0'), NAVY);
}

// ---- The disc: all five stages in rings ---------------------------------------------------------------------------------

function wakeDisc(f, cx, cy, R) {
  const S = Math.round(R); // source frame is S by S, shown at 2x
  const frames = LEVELS.map(level => {
    const state = stage('starter', 'meadow', { field: level, player: PLAYER });
    return shoot(state, 'topdown', S, S);
  });
  const radii = [0.2, 0.42, 0.63, 0.82];
  const stageAt = (sx, sy) => {
    const r = Math.hypot(sx + 0.5 - S / 2, sy + 0.5 - S / 2) / (S / 2);
    const w = (noise(sx * 0.09, sy * 0.09, 17) - 0.5) * 0.1;
    let k = 0;
    if (r + w < radii[3]) k = 1;
    if (r + w < radii[2]) k = 2;
    if (r + w < radii[1]) k = 3;
    if (r + w < radii[0]) k = 4;
    return [k, r];
  };
  // A gold rim, then the picture, then fine ring lines where the stages meet.
  pdisc(f, cx, cy, R + 30, INKB);
  pdisc(f, cx, cy, R + 26, GOLD);
  pdisc(f, cx, cy, R + 20, INKB);
  pdisc(f, cx, cy, R + 17, NAVY);
  for (let a = 0; a < 360; a += 6) {
    const rad = (a * Math.PI) / 180;
    diamond(f, Math.round(cx + Math.cos(rad) * (R + 23)), Math.round(cy + Math.sin(rad) * (R + 23)), 2, a % 30 === 0 ? hex('#fff0c0') : GOLD_D);
  }
  const ox = cx - S;
  const oy = cy - S;
  const stages = new Uint8Array(S * S);
  for (let sy = 0; sy < S; sy++) {
    for (let sx = 0; sx < S; sx++) {
      const [k, r] = stageAt(sx, sy);
      if (r > 1) continue;
      stages[sy * S + sx] = k + 1;
      const fr = frames[k];
      const i = (sy * S + sx) * 4;
      const c = [fr.data[i] / 255, fr.data[i + 1] / 255, fr.data[i + 2] / 255];
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) setPx(f, ox + sx * 2 + dx, oy + sy * 2 + dy, c);
    }
  }
  for (let sy = 1; sy < S - 1; sy++) {
    for (let sx = 1; sx < S - 1; sx++) {
      const v = stages[sy * S + sx];
      if (!v) continue;
      if (stages[sy * S + sx + 1] !== v || stages[(sy + 1) * S + sx] !== v) {
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) setPx(f, ox + sx * 2 + dx, oy + sy * 2 + dy, hex('#fff6dc'));
      }
    }
  }
  // Stage numerals set on the rings along the upward radius.
  const mids = [0.91, 0.725, 0.525, 0.31, 0.15];
  mids.forEach((m, k) => {
    const y = Math.round(cy - R * m);
    inkedCentered(f, ['I', 'II', 'III', 'IV', 'V'][k], cx, y - 8, 2, INKB, hex('#fff6dc'));
  });
  sparkles(f, cx - R * 0.2, cy - R * 0.2, R * 0.4, R * 0.4, 6, 61);
}

// ---- The bestiary -----------------------------------------------------------------------------------------------------

/** Average a sprite in blocks of `b` by `b` cells: the coarse look of ground that is barely known. */
function mosaic(spr, b) {
  if (b === 1) return spr;
  const out = { width: spr.width, height: spr.height, cells: new Array(spr.width * spr.height).fill(null) };
  for (let by = 0; by < spr.height; by += b) {
    for (let bx = 0; bx < spr.width; bx += b) {
      const cs = [];
      for (let y = by; y < Math.min(spr.height, by + b); y++) for (let x = bx; x < Math.min(spr.width, bx + b); x++) if (spr.cells[y * spr.width + x]) cs.push(spr.cells[y * spr.width + x]);
      if (cs.length < (b * b) / 3) continue;
      const m = [0, 1, 2].map(j => cs.reduce((a, c) => a + c[j], 0) / cs.length);
      for (let y = by; y < Math.min(spr.height, by + b); y++) for (let x = bx; x < Math.min(spr.width, bx + b); x++) out.cells[y * spr.width + x] = m;
    }
  }
  return out;
}

function bestiary(f) {
  const species = [['mistling', 'MISTLING', hex('#b9b7c2'), hex('#e0e0e8'), 0, 3], ['thistlemaw', 'THISTLEMAW', hex('#8f6aa8'), hex('#f0c040'), 300, 2], ['brookit', 'BROOKIT', hex('#4aa0c8'), hex('#f0e070'), 208, 1], ['reedling', 'REEDLING', hex('#6bc4a0'), hex('#f0a040'), 170, 1], ['sunnet', 'SUNNET', hex('#f2c040'), hex('#e87020'), 56, 1]];
  const x0 = 70;
  const slot = 206;
  const y0 = 506;
  // The rail the margin hangs on.
  for (let y = y0 - 20; y < y0 + slot * 5 - 40; y += 10) prect(f, x0 + 75, y, 3, 6, GOLD_D);
  species.forEach(([id, label, body, accent, hue, block], k) => {
    const cy = y0 + k * slot;
    const e = LEVELS[k];
    const p = reveal(e);
    // A specimen plate.
    prect(f, x0 - 4, cy - 4, 160, 176, INKB);
    prect(f, x0 - 2, cy - 2, 156, 172, GOLD);
    prect(f, x0, cy, 152, 168, k === 0 ? hex('#cfd0d8') : k === 1 ? hex('#d8d6d0') : hex('#efe3c4'));
    const base = creature(id, body, accent, false);
    const spr = mosaic(base, block);
    const kk = 6;
    const w = spr.width * kk;
    const h = spr.height * kk;
    const sx = x0 + 76 - Math.round(w / 2);
    const sy = cy + 120 - h;
    // Ground shadow.
    for (let dx = -34; dx <= 34; dx++) for (let dy = -4; dy <= 4; dy++) if ((dx / 34) ** 2 + (dy / 4) ** 2 <= 1) setPx(f, x0 + 76 + dx, cy + 124 + dy, hex('#b4a784'));
    if (k === 4) glow(f, x0 + 76, cy + 60, 60, hex('#ffe9a8'), 0.5, 2);
    stamp(f, spr, sx, sy, kk, (c, ix, iy) => {
      if (c[0] > 0.97 && c[1] > 0.97) return k < 2 ? [0.85, 0.85, 0.88] : [1, 1, 1];
      const r = k < 2 ? mix(applyReveal(c, p, hue), [0.3, 0.3, 0.34], 0.4) : applyReveal(c, p, hue);
      if (k === 4) {
        const sheen = 0.5 + 0.5 * Math.sin((ix + iy) * 1.1);
        return mix(r, [1, 0.93, 0.7], 0.22 * sheen);
      }
      return r;
    });
    // The unseen keep their eyes: two lit blocks in the coarse gray shape.
    if (k < 2) for (const ex of [0.3, 0.68]) { prect(f, Math.round(sx + w * ex), Math.round(sy + h * 0.38), kk * 2, kk * 2, hex('#fff0a8')); glow(f, sx + w * ex + kk, sy + h * 0.38 + kk, 14, hex('#ffe69a'), 0.35, 2); }
    // Outline for readability of the coarse ones.
    if (k === 4) sparkles(f, sx, sy, w, h, 4, 70 + k);
    text(f, label, x0 + 76 - Math.round(lineWidth(label, 2) / 2), cy + 134, INKB, 2);
    text(f, NAMES[k].toLowerCase(), x0 + 76 - Math.round(lineWidth(NAMES[k].toLowerCase(), 2) / 2), cy + 150, hex('#7a5a30'), 2);
  });
}

// ---- The page ---------------------------------------------------------------------------------------------------------------

export function drawPlate3() {
  const f = canvas(W, H, [0.8, 0.8, 0.82]);
  wakingGround(f);
  for (let i = 0; i < 5; i++) card(f, i);
  // Chevrons in the gaps: down the stairs.
  for (let i = 0; i < 4; i++) {
    const [x, y] = cardPos(i);
    const cx = x + 90;
    const cy = y + CARD.h + 26;
    for (let k = 0; k < 5; k++) { prect(f, cx - 9 + k * 2, cy + k * 2, 4, 3, INKB); prect(f, cx + 9 - k * 2 - 3, cy + k * 2, 4, 3, INKB); }
  }
  wakeDisc(f, 905, 452, 200);
  plaque(f, 790, 694, 'ALL FIVE AT ONCE', 3);
  bestiary(f);
  // Teasel, with her lantern, beside the third step; the lamp-hut and two trees on the ground below the stairs.
  paste(f, teasel(), 960, 726, 3);
  glow(f, 960 + 59 * 3 + 12, 726 + 12 * 3 + 8, 60, hex('#ffc46a'), 0.45, 2);
  for (let dx = -150; dx <= 150; dx++) for (let dy = -9; dy <= 9; dy++) if ((dx / 150) ** 2 + (dy / 9) ** 2 <= 1) blend(f, 430 + dx, 1548 + dy, [0.2, 0.3, 0.2], 0.22);
  paste(f, conifer(40, 3), 236, 1428, 3);
  paste(f, tree(32, 4), 596, 1452, 3);
  paste(f, hut(), 310, 1304, 3);
  glow(f, 310 + 42 * 3, 1304 + 14 * 3, 90, hex('#ffd480'), 0.35, 2);
  // A signpost carries the words, and a cairn and a young tree stand right of the fourth step.
  prect(f, 432, 1090, 12, 170, hex('#6a4a2c'));
  prect(f, 432, 1090, 4, 170, hex('#8a6a40'));
  for (let dx = -26; dx <= 26; dx++) for (let dy = -6; dy <= 6; dy++) if ((dx / 26) ** 2 + (dy / 6) ** 2 <= 1) setPx(f, 438 + dx, 1262 + dy, hex('#7a8a52'));
  plaque(f, 438, 1118, 'WALK TOWARD', 3);
  plaque(f, 438, 1176, 'SOMETHING', 3);
  paste(f, cairn(34), 1088, 1180, 3);
  paste(f, conifer(34, 5), 1150, 1190, 3);
  // The title.
  inkedCentered(f, 'A PLACE WAKING', W / 2, 74, 7, INKB, hex('#fff6dc'));
  inkedCentered(f, 'the same road, five times', W / 2, 168, 3, hex('#5a3d28'), hex('#fff6dc'));
  for (let i = -3; i <= 3; i++) { diamond(f, W / 2 + i * 40, 146, i === 0 ? 8 : 5, INKB); diamond(f, W / 2 + i * 40, 146, i === 0 ? 6 : 3, i === 0 ? GOLD : GOLD_D); }
  border(f);
  return f;
}
