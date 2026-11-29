// The kit of the architecture paper's structural diagrams: boxes with wrapped text, arrows that bend, tags that sit on a line,
// numbered discs, and readers that take what a diagram says from the source tree. Pure functions over a frame; no randomness.
//
// Every diagram is drawn at one size class. A figure is placed at the full text width, and the renderer shrinks any figure taller
// than about six tenths of its width, so a diagram is drawn about fifteen hundred pixels wide and no taller than nine hundred.
// Text is drawn at scale three (about nine points once placed) for labels and scale two (about six) for notes, never smaller.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';
import { lineWidth, missingGlyphs, resetMissingGlyphs, wrapText } from '../../src/render/text.ts';
import { PAPER, INK, SOFT, GRID, BLUE, VERMILION, GREEN, PURPLE, GRAY, canvas, rect, frameRect, line, disc, ring, arrowHead, text } from './draw.mjs';

export { PAPER, INK, SOFT, GRID, BLUE, VERMILION, GREEN, PURPLE, GRAY, canvas, rect, frameRect, line, disc, ring, text };

/** Light fills and the edge colour that goes with each, by the role a box plays. */
export const TONE = {
  blue: { fill: [0.86, 0.92, 0.97], edge: BLUE },
  orange: { fill: [0.99, 0.9, 0.8], edge: VERMILION },
  green: { fill: [0.86, 0.95, 0.91], edge: GREEN },
  purple: { fill: [0.94, 0.88, 0.93], edge: PURPLE },
  gray: { fill: [0.94, 0.94, 0.92], edge: SOFT },
  white: { fill: [1, 1, 1], edge: SOFT },
};

export const ARROW = [0.35, 0.37, 0.43];

/** Glyph metrics of the engine's pixel font: capitals fill six rows of eight, and a line is ten rows tall. */
export const CAP = 6;
export const LINE = 10;

/** Start a diagram: forget which characters were missing, so `finish` can say whether this one used any. */
export function sheet(width, height) {
  resetMissingGlyphs();
  return canvas(width, height);
}

/** End a diagram: the font has no glyph for a character it was asked to draw. That is a defect, never a hollow box in a figure. */
export function finish(frame, name) {
  const gone = missingGlyphs();
  if (gone.length > 0) throw new Error(`${name}: the pixel font has no glyph for ${JSON.stringify(gone)}`);
  return frame;
}

/** The wrapped lines of `str` in a column `width` pixels wide at `scale`. */
export const wrap = (str, width, scale) => wrapText(str, width, scale);

/** Draw lines of text from the top-left corner (x, y), `scale` times the font. Returns the height used. */
export function lines(f, rows, x, y, color = INK, scale = 3, align = 'left', width = 0) {
  rows.forEach((row, i) => {
    const at = align === 'center' ? x + (width - lineWidth(row, scale)) / 2 : align === 'right' ? x + width - lineWidth(row, scale) : x;
    text(f, row, Math.round(at), Math.round(y + i * LINE * scale), color, scale);
  });
  return rows.length === 0 ? 0 : ((rows.length - 1) * LINE + 8) * scale;
}

/** Wrapped text in a column; returns the height used. */
export function para(f, str, x, y, width, color = INK, scale = 3, align = 'left') {
  return lines(f, wrap(str, width, scale), x, y, color, scale, align, width);
}

/** The height wrapped text will take. */
export const paraHeight = (str, width, scale) => {
  const n = wrap(str, width, scale).length;
  return n === 0 ? 0 : ((n - 1) * LINE + 8) * scale;
};

/**
 * A box: a tinted rectangle with an edge, a title and optional body lines. The text is centred, or left-aligned with `align: 'left'`.
 * Returns the box's edges so an arrow can attach to it.
 */
export function box(f, x, y, w, h, { tone = 'gray', title = '', body = [], ts = 3, bs = 2, align = 'center', thick = 2, titleColor = INK, bodyColor = GRAY, pad = 10, dash = 0, shade = false } = {}) {
  const t = TONE[tone];
  if (shade) {
    // A quiet vertical fade from the tint to a little deeper, so a field of boxes does not read as one flat block.
    for (let r = 0; r < h; r++) rect(f, x, y + r, w, 1, t.fill.map(c => c * (1 - 0.07 * (r / h))));
  } else rect(f, x, y, w, h, t.fill);
  if (dash > 0) {
    line(f, x, y, x + w, y, t.edge, thick, dash);
    line(f, x, y + h, x + w, y + h, t.edge, thick, dash);
    line(f, x, y, x, y + h, t.edge, thick, dash);
    line(f, x + w, y, x + w, y + h, t.edge, thick, dash);
  } else frameRect(f, x, y, w, h, t.edge, thick);
  const inner = w - 2 * pad;
  const head = title === '' ? [] : wrap(title, inner, ts);
  const rows = body.flatMap(b => wrap(b, inner, bs));
  const headH = head.length === 0 ? 0 : ((head.length - 1) * LINE + 8) * ts;
  const bodyH = rows.length === 0 ? 0 : ((rows.length - 1) * LINE + 8) * bs;
  const gap = head.length > 0 && rows.length > 0 ? 6 : 0;
  let cy = y + Math.max(pad - 2, Math.round((h - headH - gap - bodyH) / 2));
  if (head.length > 0) {
    lines(f, head, x + pad, cy, titleColor, ts, align, inner);
    cy += headH + gap;
  }
  if (rows.length > 0) lines(f, rows, x + pad, cy, bodyColor, bs, align, inner);
  return { x, y, w, h, cx: x + w / 2, cy: y + h / 2, left: x, right: x + w, top: y, bottom: y + h };
}

/** A tinted rectangle with a quiet vertical fade to a little deeper, so a block of one tone does not read as flat. */
export function fade(f, x, y, w, h, tone) {
  for (let r = 0; r < h; r++) rect(f, x, y + r, w, 1, TONE[tone].fill.map(c => c * (1 - 0.07 * (r / h))));
}

/** The height a box needs for its text, so a column of boxes can be sized from what they say. */
export function boxHeight(w, { title = '', body = [], ts = 3, bs = 2, pad = 10 } = {}) {
  const inner = w - 2 * pad;
  const head = title === '' ? 0 : wrap(title, inner, ts).length;
  const rows = body.reduce((n, b) => n + wrap(b, inner, bs).length, 0);
  const headH = head === 0 ? 0 : ((head - 1) * LINE + 8) * ts;
  const bodyH = rows === 0 ? 0 : ((rows - 1) * LINE + 8) * bs;
  return headH + bodyH + (head > 0 && rows > 0 ? 6 : 0) + 2 * pad;
}

/** A polyline with an arrow head on its last segment. `pts` is a list of [x, y]. */
export function arrow(f, pts, { color = ARROW, width = 2, head = 11, dash = 0, back = false } = {}) {
  for (let i = 0; i + 1 < pts.length; i++) line(f, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], color, width, dash);
  const n = pts.length;
  arrowHead(f, pts[n - 1][0], pts[n - 1][1], pts[n - 2][0], pts[n - 2][1], color, head);
  if (back) arrowHead(f, pts[0][0], pts[0][1], pts[1][0], pts[1][1], color, head);
}

/** A plain line segment through points, no head. */
export function path(f, pts, { color = ARROW, width = 2, dash = 0 } = {}) {
  for (let i = 0; i + 1 < pts.length; i++) line(f, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], color, width, dash);
}

/** A label centred on (cx, cy) over a plate of paper, so it can sit on a line without the line running through it. */
export function tag(f, str, cx, cy, { scale = 2, color = GRAY, plate = PAPER, pad = 5 } = {}) {
  const w = lineWidth(str, scale);
  const h = 8 * scale;
  rect(f, Math.round(cx - w / 2 - pad), Math.round(cy - h / 2 - 3), w + 2 * pad, h + 6, plate);
  text(f, str, Math.round(cx - w / 2), Math.round(cy - h / 2), color, scale);
}

/** A disc with a number or a letter in it, for the order of a flow. */
export function badge(f, str, cx, cy, { r = 17, tone = 'orange', scale = 3 } = {}) {
  disc(f, cx, cy, r, TONE[tone].edge);
  const w = lineWidth(str, scale);
  text(f, str, Math.round(cx - w / 2), Math.round(cy - (CAP * scale) / 2), [1, 1, 1], scale);
}

/** A title line at the top-left of a diagram. */
export function caption(f, str, x = 24, y = 18, scale = 3) {
  text(f, str, x, y, INK, scale);
}

/** A small swatch and a label, for a key. Returns the width used. */
export function key(f, x, y, tone, label, scale = 2) {
  const t = TONE[tone];
  rect(f, x, y, 26, 20, t.fill);
  frameRect(f, x, y, 26, 20, t.edge, 2);
  text(f, label, x + 36, y + 2, INK, scale);
  return 36 + lineWidth(label, scale);
}

/** A rotation-free arrow of an exact length, from (x, y) pointing right, with a label above: for ranges on an axis. */
export function span(f, x0, x1, y, color, label, { scale = 2, width = 3 } = {}) {
  line(f, x0, y, x1, y, color, width);
  line(f, x0, y - 7, x0, y + 7, color, width);
  line(f, x1, y - 7, x1, y + 7, color, width);
  if (label) text(f, label, Math.round(x0 + 6), y - 8 * scale - 8, color, scale);
}

// ---- Reading the source ------------------------------------------------------------------------------------------

/** A source file of the repository, as text. */
export const source = path => readFileSync(join(ROOT, path), 'utf8');

/** The first capture group of a pattern in a file; throws, naming both, when the code no longer matches. */
export function grab(path, pattern) {
  const m = source(path).match(pattern);
  if (!m) throw new Error(`${path}: could not find ${pattern}`);
  return m[1];
}

/** The names of a file in an order: each marker must occur in the text after the one before it, or the diagram says what the code no longer does. */
export function inOrder(path, markers) {
  const text = source(path);
  let at = -1;
  for (const m of markers) {
    const i = text.indexOf(m, at + 1);
    if (i < 0) throw new Error(`${path}: ${JSON.stringify(m)} no longer follows the one before it; the diagram that reads this file has to change`);
    at = i;
  }
}

/** The members of a TypeScript string-literal union in a file, in order: `type X = 'a' | 'b'` gives ['a', 'b']. */
export function union(path, name) {
  const m = source(path).match(new RegExp(`type ${name} =([^;]+);`));
  if (!m) throw new Error(`${path}: could not find the union ${name}`);
  return [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
}

/** The field names of an exported interface, in order. */
export function fields(path, name) {
  const text = source(path);
  const start = text.indexOf(`export interface ${name}`);
  if (start < 0) throw new Error(`${path}: could not find the interface ${name}`);
  const open = text.indexOf('{', start);
  let depth = 0;
  let end = open;
  for (; end < text.length; end++) {
    if (text[end] === '{') depth++;
    else if (text[end] === '}' && --depth === 0) break;
  }
  const body = text.slice(open + 1, end);
  const names = [];
  let level = 0;
  for (const row of body.split('\n')) {
    if (level === 0) {
      const m = row.match(/^ {2}(?:readonly )?([A-Za-z_]\w*)\??:/);
      if (m) names.push(m[1]);
    }
    for (const ch of row) level += ch === '{' || ch === '(' || ch === '[' ? 1 : ch === '}' || ch === ')' || ch === ']' ? -1 : 0;
  }
  return names;
}

/** Entries of a folder, sorted, as plain names; an absent folder is empty. */
export const list = dir => (existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)).sort() : []);
