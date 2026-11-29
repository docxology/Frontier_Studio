// The drawing kit the manuscripts' figures share: a paper canvas, soft-edged lines, discs, rings, arrows,
// text in the engine's own pixel font, and a nearest-neighbour blit. Pure functions over a frame
// (src/render/frame.ts); no dependencies and no randomness, so the same calls give the same pixels.

import { createFrame } from '../../src/render/frame.ts';
import { drawText, lineWidth } from '../../src/render/text.ts';

// ---- A small drawing kit ---------------------------------------------------------------------------------------

export const PAPER = [0.985, 0.978, 0.96];
export const INK = [0.13, 0.14, 0.17];
export const SOFT = [0.62, 0.63, 0.66];
export const GRID = [0.88, 0.88, 0.87];
export const BLUE = [0.0, 0.45, 0.7];
export const VERMILION = [0.84, 0.37, 0.0];
export const GREEN = [0.0, 0.55, 0.4];
export const PURPLE = [0.62, 0.3, 0.55];
export const GRAY = [0.45, 0.45, 0.47];

export const clamp01 = v => Math.max(0, Math.min(1, v));

export function canvas(width, height, color = PAPER) {
  const frame = createFrame(width, height);
  for (let i = 0; i < width * height; i++) {
    frame.data[i * 4] = color[0] * 255;
    frame.data[i * 4 + 1] = color[1] * 255;
    frame.data[i * 4 + 2] = color[2] * 255;
    frame.data[i * 4 + 3] = 255;
  }
  return frame;
}

/** Mix `c` into a pixel with coverage `a` (0 to 1). */
export function blend(frame, x, y, c, a) {
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height || a <= 0) return;
  const i = (y * frame.width + x) * 4;
  const k = clamp01(a);
  for (let j = 0; j < 3; j++) frame.data[i + j] = frame.data[i + j] * (1 - k) + c[j] * 255 * k;
}

export function rect(frame, x, y, w, h, c) {
  for (let yy = Math.max(0, y); yy < Math.min(frame.height, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(frame.width, x + w); xx++) blend(frame, xx, yy, c, 1);
}

export function frameRect(frame, x, y, w, h, c, t = 1) {
  rect(frame, x, y, w, t, c);
  rect(frame, x, y + h - t, w, t, c);
  rect(frame, x, y, t, h, c);
  rect(frame, x + w - t, y, t, h, c);
}

/** A soft-edged line segment of the given width, by distance to the segment. */
export function line(frame, x0, y0, x1, y1, c, width = 2, dash = 0) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  const pad = width / 2 + 1;
  const total = Math.sqrt(len2);
  for (let y = Math.floor(Math.min(y0, y1) - pad); y <= Math.ceil(Math.max(y0, y1) + pad); y++) {
    for (let x = Math.floor(Math.min(x0, x1) - pad); x <= Math.ceil(Math.max(x0, x1) + pad); x++) {
      const t = len2 === 0 ? 0 : clamp01(((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / len2);
      const d = Math.hypot(x + 0.5 - (x0 + t * dx), y + 0.5 - (y0 + t * dy));
      if (dash > 0 && Math.floor((t * total) / dash) % 2 === 1) continue;
      blend(frame, x, y, c, width / 2 + 0.5 - d);
    }
  }
}

export function disc(frame, cx, cy, r, c) {
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) blend(frame, x, y, c, r + 0.5 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
}

export function ring(frame, cx, cy, r, w, c) {
  for (let y = Math.floor(cy - r - w); y <= Math.ceil(cy + r + w); y++) for (let x = Math.floor(cx - r - w); x <= Math.ceil(cx + r + w); x++) blend(frame, x, y, c, w / 2 + 0.5 - Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r));
}

export function arrowHead(frame, x, y, fromX, fromY, c, size = 9) {
  const a = Math.atan2(y - fromY, x - fromX);
  const p = (da, k) => [x - Math.cos(a + da) * size * k, y - Math.sin(a + da) * size * k];
  const [x1, y1] = p(0.42, 1);
  const [x2, y2] = p(-0.42, 1);
  line(frame, x, y, x1, y1, c, 2);
  line(frame, x, y, x2, y2, c, 2);
}

/** Text with its top-left corner at (x, y). Returns the width. */
export function text(frame, str, x, y, c = INK, scale = 2) {
  drawText(frame, str, Math.round(x), Math.round(y), c, { scale });
  return lineWidth(str, scale);
}

export const centered = (frame, str, cx, y, c = INK, scale = 2) => text(frame, str, Math.round(cx - lineWidth(str, scale) / 2), y, c, scale);

/** Copy `src` into `dst` at (x, y), each pixel `scale` times wide and tall. */
export function blit(dst, src, x, y, scale = 1) {
  for (let sy = 0; sy < src.height; sy++) {
    for (let sx = 0; sx < src.width; sx++) {
      const i = (sy * src.width + sx) * 4;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const tx = x + sx * scale + dx;
          const ty = y + sy * scale + dy;
          if (tx < 0 || ty < 0 || tx >= dst.width || ty >= dst.height) continue;
          const o = (ty * dst.width + tx) * 4;
          dst.data[o] = src.data[i];
          dst.data[o + 1] = src.data[i + 1];
          dst.data[o + 2] = src.data[i + 2];
          dst.data[o + 3] = 255;
        }
      }
    }
  }
}
