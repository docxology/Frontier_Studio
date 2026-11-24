// Text drawn into a frame with the Frontier bitmap font, with word wrapping.
// Text is interface, not world: it is not passed through the reveal.

import type { Rgb } from '../core/color.ts';
import { ADVANCE, GLYPH_H, GLYPH_W, GLYPHS, LINE_HEIGHT } from './font.ts';
import { type Frame, put } from './frame.ts';

/** The pixels a piece of text occupies. */
export interface TextBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly lines: number;
}

export interface TextStyle {
  /** Whole-number pixel multiplier. Default 1. */
  readonly scale?: number;
  /** Wrap lines at this many pixels. Omit to wrap only at newlines. */
  readonly maxWidth?: number;
  /** Draw only the first this-many characters of the wrapped text (a typing reveal). */
  readonly limit?: number;
}

function scaleOf(style: TextStyle): number {
  const s = style.scale ?? 1;
  if (!Number.isInteger(s) || s < 1) throw new RangeError(`Text scale must be a whole number of at least 1, not ${s}.`);
  return s;
}

function check(text: string): void {
  for (const ch of text) {
    if (ch !== '\n' && !(ch in GLYPHS)) throw new RangeError(`The font has no glyph for ${JSON.stringify(ch)}; it covers printable ASCII.`);
  }
}

/** Width in pixels of one line of text (no wrapping), including no trailing gap. */
export function lineWidth(line: string, scale = 1): number {
  return line.length === 0 ? 0 : ((line.length - 1) * ADVANCE + GLYPH_W) * scale;
}

/** How many characters fit across `maxWidth` pixels. */
export function columnsFor(maxWidth: number, scale = 1): number {
  return Math.max(0, Math.floor((maxWidth / scale - GLYPH_W) / ADVANCE) + 1);
}

/** Break text into lines no wider than `maxWidth`. Breaks at spaces and newlines; a word longer than a line is split. */
export function wrapText(text: string, maxWidth: number, scale = 1): string[] {
  check(text);
  const cols = columnsFor(maxWidth, scale);
  if (cols < 1) throw new RangeError(`A width of ${maxWidth} pixels does not fit one character at scale ${scale}.`);
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      let rest = word;
      while (rest.length > cols) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(rest.slice(0, cols));
        rest = rest.slice(cols);
      }
      if (line === '') line = rest;
      else if (line.length + 1 + rest.length <= cols) line += ` ${rest}`;
      else {
        out.push(line);
        line = rest;
      }
    }
    out.push(line);
  }
  return out;
}

/** The pixel box that already-wrapped lines occupy when drawn at (x, y). */
export function measureLines(lines: readonly string[], x: number, y: number, scale = 1): TextBounds {
  const width = lines.reduce((w, l) => Math.max(w, lineWidth(l, scale)), 0);
  const height = lines.length === 0 ? 0 : ((lines.length - 1) * LINE_HEIGHT + GLYPH_H) * scale;
  return { x, y, width, height, lines: lines.length };
}

/** Fill a rectangle, clipped to the frame. */
export function fillRect(frame: Frame, x: number, y: number, w: number, h: number, c: Rgb): void {
  const x1 = Math.min(frame.width, x + w);
  const y1 = Math.min(frame.height, y + h);
  for (let py = Math.max(0, y); py < y1; py++) for (let px = Math.max(0, x); px < x1; px++) put(frame, px, py, c);
}

/** Draw already-wrapped lines. Pixels outside the frame are clipped. Returns the box the full text occupies. */
export function drawLines(frame: Frame, lines: readonly string[], x: number, y: number, color: Rgb, style: TextStyle = {}): TextBounds {
  const scale = scaleOf(style);
  let left = style.limit ?? Infinity;
  lines.forEach((line, row) => {
    check(line);
    for (let i = 0; i < line.length && left > 0; i++, left--) {
      const glyph = GLYPHS[line[i]!]!;
      for (let gy = 0; gy < GLYPH_H; gy++) {
        for (let gx = 0; gx < GLYPH_W; gx++) {
          if (glyph[gy]![gx] === '#') fillRect(frame, x + (i * ADVANCE + gx) * scale, y + (row * LINE_HEIGHT + gy) * scale, scale, scale, color);
        }
      }
    }
  });
  return measureLines(lines, x, y, scale);
}

/** Wrap (if `maxWidth` is set) and draw text. Returns the box it occupies. */
export function drawText(frame: Frame, text: string, x: number, y: number, color: Rgb, style: TextStyle = {}): TextBounds {
  const scale = scaleOf(style);
  const lines = style.maxWidth === undefined ? (check(text), text.split('\n')) : wrapText(text, style.maxWidth, scale);
  return drawLines(frame, lines, x, y, color, style);
}
