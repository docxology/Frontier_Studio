// The handbook's chapter pictures: the drawing kit they share beyond draw.mjs. Small hand-lettered pixel grids
// (a letter stands for a colour), a stamp that pushes a grid through the game's own reveal, soft glows, banded
// skies, ordered dithering, a frame with a shadow, a ribbon and a callout with a leader line. Everything is
// deterministic: the same calls give the same pixels, and nothing here draws a random number.

import { hslToRgb } from '../../src/core/color.ts';
import { DEFAULT_TUNING, applyReveal, quantize, reveal } from '../../src/reveal/reveal.ts';
import { wrapText } from '../../src/render/text.ts';
import { blend, canvas, disc, line, rect, text, centered } from './draw.mjs';

// ---- Colour ---------------------------------------------------------------------------------------------------------

/** '#rrggbb' to [r, g, b] in 0..1. */
export const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const hsl = (h, s, l) => hslToRgb([((h % 360) + 360) % 360, s, l]);

/** The storybook palette: warm paper, ember ink, moss, lamp gold. */
export const C = {
  paper: hex('#fbf4e4'), paper2: hex('#f1e6cc'), cream: hex('#fff8e8'),
  ink: hex('#2f2018'), inkSoft: hex('#6b5543'), ember: hex('#8a3b12'), emberLight: hex('#c8672a'), moss: hex('#3f5e3a'), mossLight: hex('#7fa35a'),
  gold: hex('#ffc85a'), goldLight: hex('#fff0a8'), goldDeep: hex('#e0902a'),
  dusk: hex('#2a2850'), night: hex('#171a36'), sky: hex('#bcd2dc'), fog: hex('#c9c9cb'), fogDark: hex('#9c9ea4'), fogLight: hex('#e6e6e6'),
  white: [1, 1, 1], black: [0, 0, 0], brass: hex('#c9953c'), brassDark: hex('#7d5718'), wood: hex('#8a5a33'), woodDark: hex('#5a3720'), woodLight: hex('#b98450'),
  water: hex('#6fa3b8'), waterDeep: hex('#3f6f8c'), stone: hex('#8c8a86'), stoneDark: hex('#5f5d5a'), stoneLight: hex('#b9b6ae'),
};

// ---- Deterministic noise ---------------------------------------------------------------------------------------------

/** A hash of two integers and a seed, in 0..1. */
export function hash(x, y, seed = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 100000) / 100000;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER[((y & 3) << 2) | (x & 3)];

// ---- Pixel grids -----------------------------------------------------------------------------------------------------

/**
 * A picture from rows of letters. `legend` maps a letter to a colour ([r, g, b] or '#rrggbb'); '.' and ' ' are clear.
 * Rows may be of unequal length; the short ones are padded with clear cells.
 */
export function grid(rows, legend) {
  const w = Math.max(...rows.map(r => r.length));
  const cells = new Array(w * rows.length).fill(null);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const c = legend[ch];
      if (c === undefined) throw new Error(`grid: no colour for '${ch}'`);
      cells[y * w + x] = typeof c === 'string' ? hex(c) : c;
    }
  });
  return { w, h: rows.length, cells };
}

export const spriteOf = (w, h) => ({ w, h, cells: new Array(w * h).fill(null) });

/** Flip a sprite left to right. */
export function flipped(s) {
  const out = spriteOf(s.w, s.h);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) out.cells[y * s.w + x] = s.cells[y * s.w + (s.w - 1 - x)];
  return out;
}

/** Put one sprite onto another (cells at (x, y) of `into` are replaced where `part` has colour). */
export function overlay(into, part, x, y) {
  for (let sy = 0; sy < part.h; sy++) for (let sx = 0; sx < part.w; sx++) {
    const c = part.cells[sy * part.w + sx];
    const tx = x + sx;
    const ty = y + sy;
    if (c && tx >= 0 && ty >= 0 && tx < into.w && ty < into.h) into.cells[ty * into.w + tx] = c;
  }
}

/**
 * Draw a sprite with its top-left corner at (x, y), each cell `s` pixels square.
 * Options: `flip`; `level` (exploration 0..1 of the thing: it is quantized to the stage's blocks and tinted by the reveal,
 * as the game draws a creature); `hue` (the signature hue the reveal tints with; null keeps it gray); `spec` (a function
 * (sx, sy) -> 0..1 for the metallic highlight); `alpha`; `mistExtra`.
 */
export function stamp(frame, spr, x, y, s = 1, o = {}) {
  const level = o.level;
  const p = level === undefined ? null : reveal(level, DEFAULT_TUNING);
  for (let sy = 0; sy < spr.h; sy++) {
    for (let sx = 0; sx < spr.w; sx++) {
      const fx = o.flip ? spr.w - 1 - sx : sx;
      let c = spr.cells[sy * spr.w + fx];
      if (!c) continue;
      if (p) {
        const u = quantize((sx + 0.5) / spr.w, p.texels);
        const v = quantize((sy + 0.5) / spr.h, p.texels);
        const tx = Math.min(spr.w - 1, Math.floor(u * spr.w));
        const ty = Math.min(spr.h - 1, Math.floor(v * spr.h));
        const coarse = spr.cells[ty * spr.w + (o.flip ? spr.w - 1 - tx : tx)];
        c = applyReveal(coarse ?? c, p, o.hue ?? 0, o.spec ? o.spec(sx, sy) : 0, o.mistExtra ?? 0);
        if (o.hue === null || o.hue === undefined) {
          const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
          c = [l, l, l];
        }
      }
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) blend(frame, x + sx * s + dx, y + sy * s + dy, c, o.alpha ?? 1);
    }
  }
}

/** The sprite drawn in one flat colour (a shadow or a silhouette). */
export function silhouette(frame, spr, x, y, s, c, alpha = 1) {
  for (let sy = 0; sy < spr.h; sy++) for (let sx = 0; sx < spr.w; sx++) if (spr.cells[sy * spr.w + sx]) {
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) blend(frame, x + sx * s + dx, y + sy * s + dy, c, alpha);
  }
}

// ---- Light, sky, fog -------------------------------------------------------------------------------------------------

/** A soft round glow: the colour mixed in with strength `k` at the centre, falling to nothing at radius `r`. */
export function glow(frame, cx, cy, r, c, k = 1, power = 2) {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(frame.height - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(frame.width - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
      if (d < 1) blend(frame, x, y, c, k * Math.pow(1 - d, power));
    }
  }
}

/** A glow quantized to a few rings, the way pixel art draws light. */
export function glowRings(frame, cx, cy, r, c, k = 0.5, rings = 5) {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(frame.height - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(frame.width - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
      if (d < 1) blend(frame, x, y, c, k * (Math.ceil((1 - d) * rings) / rings));
    }
  }
}

/** A vertical gradient between two colours over a rectangle, in `bands` flat bands with a dithered seam. */
export function vgrad(frame, x, y, w, h, c0, c1, bands = 0) {
  for (let yy = 0; yy < h; yy++) {
    let t = h <= 1 ? 0 : yy / (h - 1);
    if (bands > 1) {
      const f = t * bands;
      const base = Math.floor(f);
      t = (base + (bayer(0, yy) < f - base ? 1 : 0)) / bands;
      t = Math.min(1, t);
    }
    const c = mixc(c0, c1, t);
    for (let xx = 0; xx < w; xx++) {
      if (bands > 1) {
        const f = (yy / Math.max(1, h - 1)) * bands;
        const base = Math.floor(f);
        const tt = Math.min(1, (base + (bayer(xx, yy) < f - base ? 1 : 0)) / bands);
        blend(frame, x + xx, y + yy, mixc(c0, c1, tt), 1);
      } else blend(frame, x + xx, y + yy, c, 1);
    }
  }
}

/** Fill a rectangle with a colour at a density 0..1 by ordered dithering (the density may be a function of (x, y)). */
export function dither(frame, x, y, w, h, c, density) {
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const d = typeof density === 'function' ? density(xx, yy) : density;
    if (bayer(x + xx, y + yy) < d) blend(frame, x + xx, y + yy, c, 1);
  }
}

/** A drifting band of mist: dithered gray-white, thickest at its middle row, with a slow wave. */
export function mistBand(frame, y, thickness, c = C.fogLight, density = 0.7, seed = 0) {
  for (let x = 0; x < frame.width; x++) {
    const wave = Math.sin(x * 0.045 + seed) * 2 + Math.sin(x * 0.13 + seed * 2) * 1;
    for (let yy = -thickness; yy <= thickness; yy++) {
      const d = density * (1 - Math.abs(yy) / (thickness + 1));
      const py = Math.round(y + yy + wave);
      if (bayer(x, py) < d) blend(frame, x, py, c, 0.9);
    }
  }
}

/** Little four-point stars scattered by hash. */
export function stars(frame, x0, y0, w, h, n, seed = 1, c = C.goldLight) {
  for (let i = 0; i < n; i++) {
    const x = x0 + Math.floor(hash(i, 1, seed) * w);
    const y = y0 + Math.floor(hash(i, 2, seed) * h);
    const big = hash(i, 3, seed) > 0.8;
    blend(frame, x, y, c, 1);
    if (big) {
      blend(frame, x - 1, y, c, 0.6);
      blend(frame, x + 1, y, c, 0.6);
      blend(frame, x, y - 1, c, 0.6);
      blend(frame, x, y + 1, c, 0.6);
    }
  }
}

// ---- Shapes with hard pixel edges --------------------------------------------------------------------------------------

/** A filled ellipse with no antialiasing. */
export function ellipse(frame, cx, cy, rx, ry, c) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const dx = (x + 0.5 - cx) / rx;
    const dy = (y + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1) blend(frame, x, y, c, 1);
  }
}

/** A hard-edged line of 1-pixel steps. */
export function pline(frame, x0, y0, x1, y1, c) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) blend(frame, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c, 1);
}

// ---- Frames, ribbons, labels, callouts -------------------------------------------------------------------------------------

/** A picture frame: a soft shadow below and right, a dark rim, a light rim, and a thin inner line. Returns the inner rectangle. */
export function frameBox(frame, x, y, w, h, o = {}) {
  const t = o.thick ?? 6;
  rect(frame, x + 8, y + 8, w, h, mixc(C.ink, C.paper, 0.78));
  rect(frame, x - t, y - t, w + 2 * t, h + 2 * t, o.rim ?? C.woodDark);
  rect(frame, x - t + 2, y - t + 2, w + 2 * t - 4, h + 2 * t - 4, o.face ?? C.woodLight);
  rect(frame, x - 2, y - 2, w + 4, h + 4, o.rim ?? C.woodDark);
  return { x, y, w, h };
}

/** A paper label: a pale rectangle with an ink rim and a faint shadow. */
export function tag(frame, str, x, y, scale = 2, o = {}) {
  const pad = o.pad ?? Math.max(5, scale * 3);
  const lines = o.maxWidth ? wrapText(str, o.maxWidth, scale) : [str];
  const widest = Math.max(...lines.map(l => l.length));
  const w = (widest * 6 - 1) * scale + pad * 2;
  const h = lines.length * 10 * scale - 2 * scale + pad * 2;
  const bx = o.center ? Math.round(x - w / 2) : x;
  rect(frame, bx + 3, y + 3, w, h, mixc(C.ink, C.paper, 0.8));
  rect(frame, bx, y, w, h, o.rim ?? C.ink);
  rect(frame, bx + 2, y + 2, w - 4, h - 4, o.fill ?? C.cream);
  lines.forEach((l, i) => text(frame, l, bx + pad, y + pad + i * 10 * scale, o.color ?? C.ink, scale));
  return { x: bx, y, w, h };
}

/** A ribbon banner with notched ends and a centred line of text; returns its rectangle. */
export function ribbon(frame, str, cx, y, scale = 3, c = C.ember, ink = C.cream) {
  const w = (str.length * 6 - 1) * scale + 40;
  const h = 10 * scale + 8;
  const x = Math.round(cx - w / 2);
  rect(frame, x + 3, y + 4, w, h, mixc(C.ink, C.paper, 0.8));
  rect(frame, x, y, w, h, c);
  rect(frame, x, y + h - 4, w, 4, mixc(c, C.black, 0.25));
  for (let i = 0; i < h; i += 2) {
    const cut = Math.abs(i - h / 2) < h / 2 ? Math.round((1 - Math.abs(i - h / 2) / (h / 2)) * 8) : 0;
    rect(frame, x - 14 + cut, y + i + 3, 14 - cut, 2, mixc(c, C.black, 0.2));
    rect(frame, x + w - cut, y + i + 3, 14 - cut, 2, mixc(c, C.black, 0.2));
  }
  centered(frame, str, cx, y + 5, ink, scale);
  return { x, y, w, h };
}

/** A callout: a label with a leader line ending in a dot at (tx, ty). */
export function callout(frame, str, bx, by, tx, ty, o = {}) {
  const box = tag(frame, str, bx, by, o.scale ?? 2, { ...o, center: o.center ?? false });
  const ax = Math.min(box.x + box.w, Math.max(box.x, tx));
  const ay = ty < box.y ? box.y : ty > box.y + box.h ? box.y + box.h : by + box.h / 2;
  const sx = tx < box.x ? box.x : tx > box.x + box.w ? box.x + box.w : ax;
  line(frame, sx, ay, tx, ty, o.line ?? C.ember, 3);
  disc(frame, tx, ty, 5, o.line ?? C.ember);
  disc(frame, tx, ty, 2.5, C.cream);
  return box;
}

/** A numbered dot, the kind a map uses. */
export function badge(frame, n, cx, cy, r = 13, c = C.ember) {
  disc(frame, cx, cy, r + 2, C.cream);
  disc(frame, cx, cy, r, c);
  centered(frame, String(n), cx, cy - 7, C.cream, 2);
}

/** Paper with a faint fibre texture and a deckled edge shadow: the page every plate sits on. */
export function paperCanvas(w, h, base = C.paper) {
  const f = canvas(w, h, base);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = hash(x >> 1, y >> 1, 7);
    if (n > 0.93) blend(f, x, y, C.paper2, 0.55);
    else if (n < 0.04) blend(f, x, y, C.white, 0.5);
  }
  return f;
}

/** A thin double rule around a picture's edge, in a warm ink. */
export function pageRule(frame, inset = 10, c = C.emberLight) {
  const w = frame.width;
  const h = frame.height;
  rect(frame, inset, inset, w - 2 * inset, 3, c);
  rect(frame, inset, h - inset - 3, w - 2 * inset, 3, c);
  rect(frame, inset, inset, 3, h - 2 * inset, c);
  rect(frame, w - inset - 3, inset, 3, h - 2 * inset, c);
  rect(frame, inset + 7, inset + 7, w - 2 * inset - 14, 1, c);
  rect(frame, inset + 7, h - inset - 8, w - 2 * inset - 14, 1, c);
  rect(frame, inset + 7, inset + 7, 1, h - 2 * inset - 14, c);
  rect(frame, w - inset - 8, inset + 7, 1, h - 2 * inset - 14, c);
  for (const [cx, cy] of [[inset, inset], [w - inset, inset], [inset, h - inset], [w - inset, h - inset]]) {
    disc(frame, cx, cy, 6, c);
    disc(frame, cx, cy, 3, C.cream);
  }
}

export { blend, canvas, disc, line, rect, text, centered };
