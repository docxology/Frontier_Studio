// Plate 2, "Three Ways of Seeing": one place at one moment, drawn three times by the three real views of the engine
// (src/render/topdown.ts, chase.ts, firstperson.ts) from the same game state, stacked as three framed windows on a
// parchment page. The place is the starter meadow's road toward its signpost; the exploration around the signpost
// is a lantern-lit clearing, so the reveal shows in all three. The signpost is bracketed in every window (found by
// drawing each view with and without it and keeping the pixels that differ). Beside each window a small side-view
// medallion shows where the camera sits: high above the traveller, behind and above, and in her eyes. Key caps
// between the windows say which keys step through them. A frieze of the three emblems closes the page.

import { PAGE } from './figure-files.mjs';
import { canvas, text } from './draw.mjs';
import { lineWidth } from '../../src/render/text.ts';
import { TILE_PX } from '../../src/render/topdown.ts';
import { GOLD, GOLD_D, INKB, NAVY, border, inked, inkedCentered, plaque } from './art-handbook-ornament.mjs';
import { diamond, fbm, glow, hash, hex, layer, mix, noise, paste, pdisc, pline, prect, ruledFrame, setPx, shoot, sprite, stage, stamp, vignette } from './art-handbook-kit.mjs';

const [W, H] = PAGE;
const PARCH = hex('#ecdfc0');
const PARCH_D = hex('#d8c698');
const K = 3;
const VIEW_W = 320;
const VIEW_H = 96;

const SIGN = [11.5, 17.5];
const PLAYER = { x: 5.5, y: 18.75, angle: 0 };

/** Exploration: a lantern-lit clearing around the signpost, fading to fog, with the road walked up to it. */
const lit = (x, y) => 1.32 - Math.hypot((x + 0.5 - SIGN[0]) * 0.85, (y + 0.5 - SIGN[1]) * 1.1) / 9 + (fbm(x * 0.4, y * 0.4, 3) - 0.5) * 0.3;

/** The three frames of one state, and where the signpost is in each (the box of the pixels that change when it is taken away). */
function threeViews() {
  const state = stage('starter', 'meadow', { field: lit, player: PLAYER, time: 12.5 });
  // Dusk: the sky the views read from the map's regions is turned from day to the hour of the lamps.
  state.map.regionTable.forEach((r, i) => { state.map.regionTable[i] = { ...r, sky: { top: hex('#2b3170'), horizon: hex('#f4b896') } }; });
  const out = [];
  for (const view of ['topdown', 'chase', 'firstperson']) {
    const withSign = shoot(state, view, VIEW_W, VIEW_H);
    const saved = state.entities.slice();
    state.entities.length = 0;
    const without = shoot(state, view, VIEW_W, VIEW_H);
    state.entities.push(...saved);
    let x0 = VIEW_W;
    let y0 = VIEW_H;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < VIEW_H; y++) {
      for (let x = 0; x < VIEW_W; x++) {
        const i = (y * VIEW_W + x) * 4;
        if (Math.abs(withSign.data[i] - without.data[i]) + Math.abs(withSign.data[i + 1] - without.data[i + 1]) + Math.abs(withSign.data[i + 2] - without.data[i + 2]) > 24) {
          x0 = Math.min(x0, x);
          y0 = Math.min(y0, y);
          x1 = Math.max(x1, x);
          y1 = Math.max(y1, y);
        }
      }
    }
    if (x1 >= 0) glow(withSign, (x0 + x1) / 2, (y0 + y1) / 2, 40, hex('#ffc46a'), 0.4, 2);
    vignette(withSign, [0.05, 0.05, 0.16], 0.32, 0.72);
    out.push({ view, frame: withSign, box: x1 < 0 ? null : [x0, y0, x1, y1] });
  }
  return out;
}

// ---- Small art ------------------------------------------------------------------------------------------------------

const FIGURE = sprite([
  '...kkkk...',
  '..kkkkkk..',
  '..kkkkkkk.',
  '..kkkkffk.',
  '..kkkkfffk',
  '...kkkkkk.',
  '..kkkkkkk.',
  '.kkkkkkkkk',
  '.kkkkkkkkk',
  '.kkkkkkkkk',
  'kkkkkkkkkk',
  'kkkkkkkkkk',
  'kkkkkkkkkk',
  'kkkkkkkkkk',
  '.dd....dd.',
], { k: hex('#5a6cc0'), f: hex('#f0c8a0'), d: hex('#2c2f58') });

function camera(f, x, y, c = hex('#ffe08a')) {
  prect(f, x - 7, y - 5, 14, 10, INKB);
  prect(f, x - 6, y - 4, 12, 8, hex('#3a3f78'));
  prect(f, x + 4, y - 3, 6, 6, INKB);
  pdisc(f, x + 7, y, 2, c);
  prect(f, x - 5, y - 8, 6, 3, INKB);
}

function beam(f, x, y, dx, dy, spread, len, col, a) {
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  for (let t = 0; t < len; t++) {
    const w = (t / len) * spread;
    for (let s = -w; s <= w; s++) {
      const px = Math.round(x + ux * t - uy * s);
      const py = Math.round(y + uy * t + ux * s);
      const i = (py * f.width + px) * 4;
      if (px < 0 || py < 0 || px >= f.width || py >= f.height || i < 0) continue;
      for (let j = 0; j < 3; j++) f.data[i + j] = f.data[i + j] * (1 - a * (1 - t / len)) + col[j] * 255 * a * (1 - t / len);
    }
  }
}

/** A round side-view medallion of the traveller and the camera: `mode` is 'above', 'behind' or 'eyes'. */
function medallion(out, cx, cy, R, mode) {
  const f = layer(2 * R, 2 * R);
  // Sky and ground.
  for (let y = 0; y < 2 * R; y++) for (let x = 0; x < 2 * R; x++) setPx(f, x, y, y < R * 1.5 ? mix(hex('#bcd2ee'), hex('#f3ead2'), y / (R * 1.5)) : mix(hex('#6aa860'), hex('#4a8a4a'), (y - R * 1.5) / (R * 0.5)));
  for (let x = 0; x < 2 * R; x += 4) prect(f, x, Math.round(R * 1.5), 2, 3, hex('#3a7a3a'));
  const fx = Math.round(R * 1.15);
  const fy = Math.round(R * 1.56);
  const k = 3;
  const w = FIGURE.width * k;
  const h = FIGURE.height * k;
  const hx = fx;
  const hy = fy - h + 12;
  if (mode === 'above') {
    camera(f, Math.round(R * 1.15), 22, hex('#ffe08a'));
    beam(f, Math.round(R * 1.15) + 7, 28, 0, 1, 34, Math.round(R * 1.2), hex('#fff0b0'), 0.55);
  } else if (mode === 'behind') {
    camera(f, Math.round(R * 0.3), Math.round(R * 0.7), hex('#ffe08a'));
    beam(f, Math.round(R * 0.3) + 7, Math.round(R * 0.7) + 2, 1, 0.3, 28, Math.round(R * 1.5), hex('#fff0b0'), 0.55);
  }
  stamp(f, FIGURE, fx - Math.round(w / 2), fy - h, k, c => c);
  if (mode === 'eyes') {
    camera(f, fx + 14, hy + 14, hex('#ffe08a'));
    beam(f, fx + 21, hy + 14, 1, 0, 28, Math.round(R * 1.1), hex('#fff0b0'), 0.55);
  }
  // Clip to the disc.
  for (let y = 0; y < 2 * R; y++) for (let x = 0; x < 2 * R; x++) if ((x + 0.5 - R) ** 2 + (y + 0.5 - R) ** 2 > R * R) f.data[(y * 2 * R + x) * 4 + 3] = 0;
  pdisc(out, cx, cy, R + 9, INKB);
  pdisc(out, cx, cy, R + 7, GOLD);
  pdisc(out, cx, cy, R + 4, INKB);
  paste(out, f, cx - R, cy - R, 1);
}

function keycap(f, cx, cy, label) {
  prect(f, cx - 22, cy - 22, 44, 46, INKB);
  prect(f, cx - 20, cy - 20, 40, 40, hex('#8a7a58'));
  prect(f, cx - 20, cy - 20, 40, 36, hex('#f6efdc'));
  prect(f, cx - 18, cy - 18, 36, 6, hex('#ffffff'));
  inkedCentered(f, label, cx, cy - 13, 4, INKB, hex('#f6efdc'));
}

function chevron(f, cx, cy, c) {
  for (let i = 0; i < 6; i++) prect(f, cx - 10 + i * 2, cy + i * 2, 4, 3, c);
  for (let i = 0; i < 6; i++) prect(f, cx + 10 - i * 2 - 3, cy + i * 2, 4, 3, c);
}

/** A gold bracket around a box, with four ticks and a small tag. */
function mark(f, box, k, ox, oy, tag, tagSide = 1) {
  if (!box) return;
  const [x0, y0, x1, y1] = box;
  const X0 = ox + (x0 - 2) * k;
  const Y0 = oy + (y0 - 2) * k;
  const X1 = ox + (x1 + 3) * k;
  const Y1 = oy + (y1 + 3) * k;
  const g = hex('#ffe08a');
  for (const [x, y, sx, sy] of [[X0, Y0, 1, 1], [X1, Y0, -1, 1], [X0, Y1, 1, -1], [X1, Y1, -1, -1]]) {
    prect(f, Math.min(x, x + sx * 18), y - (sy < 0 ? 3 : 0), 18, 3, INKB);
    prect(f, x - (sx < 0 ? 3 : 0), Math.min(y, y + sy * 18), 3, 18, INKB);
    prect(f, Math.min(x, x + sx * 16) + (sx < 0 ? 1 : 0), y - (sy < 0 ? 2 : -1), 16, 1, g);
    prect(f, x - (sx < 0 ? 2 : -1), Math.min(y, y + sy * 16) + (sy < 0 ? 1 : 0), 1, 16, g);
  }
  const lw = lineWidth(tag, 2) + 18;
  if (tagSide === 0) {
    const tx = Math.round((X0 + X1) / 2 - lw / 2);
    const ty = Y0 - 58;
    pline(f, Math.round((X0 + X1) / 2), ty + 32, Math.round((X0 + X1) / 2), Y0, g);
    prect(f, tx - 3, ty - 3, lw + 6, 38, INKB);
    prect(f, tx, ty, lw, 32, NAVY);
    text(f, tag, tx + 9, ty + 8, hex('#fff0c0'), 2);
    return;
  }
  const tx = tagSide > 0 ? X1 + 14 : X0 - 14 - lw;
  const ty = Math.round((Y0 + Y1) / 2) - 16;
  pline(f, tagSide > 0 ? X1 + 2 : X0 - 2, Math.round((Y0 + Y1) / 2), tagSide > 0 ? tx : tx + lw, ty + 16, g);
  prect(f, tx - 3, ty - 3, lw + 6, 38, INKB);
  prect(f, tx, ty, lw, 32, NAVY);
  text(f, tag, tx + 9, ty + 8, hex('#fff0c0'), 2);
}

// ---- The page ---------------------------------------------------------------------------------------------------------

function parchment(f) {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = noise(x * 0.01, y * 0.01, 7) * 0.5 + hash(x >> 1, y >> 1, 8) * 0.12;
      setPx(f, x, y, mix(PARCH, hex('#e3d3aa'), n));
    }
  }
  // A lattice of small diamonds with a dot at each crossing, in a slightly darker parchment.
  for (let y = 18; y < H; y += 36) {
    for (let x = 18; x < W; x += 36) {
      diamond(f, x, y, 5, PARCH_D);
      diamond(f, x, y, 2, mix(PARCH_D, PARCH, 0.4));
      prect(f, x + 17, y + 17, 2, 2, PARCH_D);
    }
  }
}

function frameWindow(f, x, y, w, h) {
  ruledFrame(f, x - 22, y - 22, w + 44, h + 44, [[0, 3, INKB], [3, 4, GOLD], [7, 3, INKB], [10, 8, NAVY], [18, 3, INKB], [21, 1, GOLD]]);
  for (let i = 0; i < w + 12; i += 16) {
    for (const yy of [y - 14, y + h + 10]) prect(f, x - 6 + i, yy, 3, 3, i % 48 === 0 ? hex('#fff0c0') : GOLD);
  }
  for (let i = 0; i < h + 12; i += 16) {
    for (const xx of [x - 14, x + w + 10]) prect(f, xx, y - 6 + i, 3, 3, i % 48 === 0 ? hex('#fff0c0') : GOLD);
  }
  for (const [cx, cy] of [[x - 22, y - 22], [x + w + 21, y - 22], [x - 22, y + h + 21], [x + w + 21, y + h + 21]]) {
    prect(f, cx - 11, cy - 11, 23, 23, INKB);
    prect(f, cx - 9, cy - 9, 19, 19, GOLD);
    prect(f, cx - 6, cy - 6, 13, 13, NAVY);
    diamond(f, cx, cy, 5, hex('#fff0c0'));
    diamond(f, cx, cy, 2, hex('#d9482e'));
  }
}

export function drawPlate2() {
  const f = canvas(W, H, PARCH);
  parchment(f);
  const views = threeViews();
  const px = 226;
  const pw = VIEW_W * K;
  const ph = VIEW_H * K;
  const tops = [288, 684, 1080];
  const titles = [['I.  FROM ABOVE', 'plan: read the shape of the ground'], ['II.  FROM BEHIND', 'travel: see yourself in the picture'], ['III.  THROUGH YOUR OWN EYES', 'feel: the fog closing in']];
  views.forEach(({ frame, box }, i) => {
    const y = tops[i];
    frameWindow(f, px, y, pw, ph);
    paste(f, frame, px, y, K);
    mark(f, box, K, px, y, 'the signpost', i === 0 ? 1 : 0);
    // The plaque for the window sits on its top rail.
    plaque(f, px + 250, y - 22 - 23, titles[i][0], 3);
    text(f, titles[i][1], px + 6, y + ph + 22 + 12, INKB, 2);
  });
  // Side-view medallions: where the camera is, each with a plaque that says so.
  ['above', 'behind', 'eyes'].forEach((mode, i) => medallion(f, 128, tops[i] + ph / 2, 62, mode));
  // The scale of the plan: the width of one tile, in the top-down window's own pixels.
  {
    const bx = px + 18;
    const by = tops[0] + ph - 52;
    const bw = TILE_PX * K;
    prect(f, bx - 8, by - 10, bw + 8 + lineWidth('one tile', 2) + 24, 40, INKB);
    prect(f, bx - 5, by - 7, bw + 8 + lineWidth('one tile', 2) + 18, 34, hex('#f6efdc'));
    prect(f, bx, by + 6, bw, 4, INKB);
    prect(f, bx, by, 3, 16, INKB);
    prect(f, bx + bw - 3, by, 3, 16, INKB);
    text(f, 'one tile', bx + bw + 10, by + 3, INKB, 2);
  }
  // The dotted line of the camera coming down to the eyes, behind the medallions.
  for (let y = tops[0] + ph / 2 + 80; y < tops[2] + ph / 2 - 80; y += 12) if (y < tops[1] + ph / 2 - 80 || y > tops[1] + ph / 2 + 80) prect(f, 127, y, 3, 6, GOLD_D);
  [['from high', 'above her'], ['from behind', 'and above'], ['from inside', 'her eyes']].forEach(([a, b], i) => {
    const cy = tops[i] + ph / 2 + 84;
    prect(f, 128 - 76, cy - 6, 152, 52, INKB);
    prect(f, 128 - 73, cy - 3, 146, 46, hex('#f6efdc'));
    inkedCentered(f, a, 128, cy + 2, 2, INKB, hex('#f6efdc'));
    inkedCentered(f, b, 128, cy + 22, 2, hex('#5a3d28'), hex('#f6efdc'));
  });
  // Key caps between the windows: V steps through them.
  for (const i of [0, 1]) {
    const cy = Math.round(tops[i] + ph + 22 + 32);
    keycap(f, 1150, cy, 'V');
    inked(f, 'press V to step on', 880, cy - 8, 2, INKB, PARCH);
  }
  // Title.
  medallion(f, 150, 118, 40, 'above');
  medallion(f, W - 150, 118, 40, 'eyes');
  inkedCentered(f, 'THREE WAYS OF SEEING', W / 2, 78, 6, INKB, hex('#fff6dc'));
  for (let i = -3; i <= 3; i++) { diamond(f, W / 2 + i * 40, 152, i === 0 ? 8 : 5, INKB); diamond(f, W / 2 + i * 40, 152, i === 0 ? 6 : 3, i === 0 ? GOLD : GOLD_D); }
  inkedCentered(f, 'one place, one moment, three questions', W / 2, 176, 3, hex('#5a3d28'), hex('#fff6dc'));
  // The closing frieze: the three emblems on a chain, labelled with the keys that choose them.
  const fy = 1482;
  for (let x = 350; x < 930; x += 14) prect(f, x, fy - 1, 7, 3, GOLD_D);
  [['1', 'above', 300], ['2', 'behind', 637], ['3', 'eyes', 975]].forEach(([k, mode, cx]) => {
    medallion(f, cx, fy, 40, mode);
    keycap(f, cx - 44, fy + 76, k);
    inked(f, mode, cx - 8, fy + 66, 3, INKB, PARCH);
  });
  border(f);
  return f;
}
