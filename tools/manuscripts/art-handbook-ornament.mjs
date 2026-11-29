// Ornament shared by the handbook's plates: pixel-font lettering with a halo, letter-spaced titles, parchment plaques, and
// the border of beads that wakes from gray to gold along its length. All drawn with hard pixels, no randomness.

import { PAGE } from './figure-files.mjs';
import { rect, text } from './draw.mjs';
import { hslToRgb } from '../../src/core/color.ts';
import { lineWidth } from '../../src/render/text.ts';
import { diamond, hash, hex, mix, pdisc, prect, ruledFrame, setPx } from './art-handbook-kit.mjs';

const [W, H] = PAGE;
export const NAVY = hex('#1b1a3c');
export const NAVY_L = hex('#2c2a58');
export const GOLD = hex('#e0b050');
export const GOLD_D = hex('#a87a30');
export const CREAM = hex('#f3ead2');
export const INKB = hex('#2b1d24');

/** Pixel-font text with a one-block halo, left edge at x. */
export function inked(f, str, x, y, scale, fg, halo = CREAM) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) text(f, str, x + dx * Math.max(1, scale - 1), y + dy * Math.max(1, scale - 1), halo, scale);
  text(f, str, x, y, fg, scale);
  return lineWidth(str, scale);
}

export const inkedCentered = (f, str, cx, y, scale, fg, halo) => inked(f, str, Math.round(cx - lineWidth(str, scale) / 2), y, scale, fg, halo);

/** Letter-spaced text: each letter `gap` pixels further than the font's own advance. */
export function spaced(f, str, cx, y, scale, fg, halo, gap) {
  const adv = lineWidth('M', scale) + gap;
  const total = adv * str.length - gap;
  let x = Math.round(cx - total / 2);
  for (const ch of str) {
    inked(f, ch, x, y, scale, fg, halo);
    x += adv;
  }
}

/** A small plaque of cream parchment behind a line of text. */
export function plaque(f, cx, y, str, scale, fg = INKB) {
  const w = lineWidth(str, scale) + 22;
  const h = scale * 8 + 14;
  const x = Math.round(cx - w / 2);
  prect(f, x - 4, y - 4, w + 8, h + 8, INKB);
  prect(f, x - 2, y - 2, w + 4, h + 4, GOLD);
  prect(f, x, y, w, h, CREAM);
  for (const [px, py] of [[x, y], [x + w - 3, y], [x, y + h - 3], [x + w - 3, y + h - 3]]) prect(f, px, py, 3, 3, GOLD_D);
  text(f, str, x + 11, y + 7, fg, scale);
}

/** The border: a ribbon of beads that wakes along its length from gray coarse blocks, through one colour and the spectrum, to gold. */
export function border(f) {
  const T = 46;
  rect(f, 0, 0, W, T, NAVY);
  rect(f, 0, H - T, W, T, NAVY);
  rect(f, 0, 0, T, H, NAVY);
  rect(f, W - T, 0, T, H, NAVY);
  ruledFrame(f, 0, 0, W, H, [[0, 3, INKB], [3, 3, GOLD], [6, 2, INKB]]);
  ruledFrame(f, 0, 0, W, H, [[T - 10, 2, INKB], [T - 8, 3, GOLD], [T - 5, 5, INKB]]);
  const per = 2 * (W + H - 4 * T);
  const beads = [];
  for (let x = T + 6; x < W - T - 6; x += 14) beads.push([x, T / 2 - 1]);
  for (let y = T + 6; y < H - T - 6; y += 14) beads.push([W - T / 2 + 1, y]);
  for (let x = W - T - 6; x > T + 6; x -= 14) beads.push([x, H - T / 2]);
  for (let y = H - T - 6; y > T + 6; y -= 14) beads.push([T / 2 - 1, y]);
  beads.forEach(([x, y], i) => {
    const t = i / beads.length;
    const r = t < 0.2 ? 5 : 4;
    let c;
    if (t < 0.2) c = mix([0.55, 0.56, 0.6], [0.7, 0.71, 0.75], hash(i, 1, 31));
    else if (t < 0.42) c = mix(hex('#6c8f86'), hex('#8fb8a8'), hash(i, 2, 31));
    else if (t < 0.8) c = hslToRgb([((t - 0.42) / 0.38) * 340, 0.8, 0.6]);
    else c = mix(GOLD, hex('#fff0c0'), hash(i, 3, 31));
    if (t < 0.2) prect(f, x - 4, y - 4, 8, 8, c);
    else diamond(f, x, y, r, c);
    if (t >= 0.8 && hash(i, 4, 31) > 0.55) {
      setPx(f, x, y - 7, [1, 1, 0.9]);
      setPx(f, x, y + 7, [1, 1, 0.9]);
    }
  });
  // Corner keystones, and the lamps either side of the banner.
  for (const [cx, cy] of [[T / 2, T / 2], [W - T / 2, T / 2], [T / 2, H - T / 2], [W - T / 2, H - T / 2]]) {
    pdisc(f, cx, cy, 15, INKB);
    pdisc(f, cx, cy, 13, GOLD);
    pdisc(f, cx, cy, 10, NAVY_L);
    diamond(f, cx, cy, 7, hex('#fff0c0'));
    diamond(f, cx, cy, 3, hex('#d9482e'));
  }
}

