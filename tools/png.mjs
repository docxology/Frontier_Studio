// PNG reading and writing for the tools. One implementation, shared with the tests.
//
// `encodePng` and `decodePng` are the still image (tests/support/png.ts). `encodeApng` and `decodeApng` are the animated
// PNG a film is written as (P-11, tools/film.mjs): the first frame is the picture a viewer that cannot animate shows, and each
// later frame is the box of pixels that changed since the one before, so a still scene costs almost nothing. The bytes
// depend only on the frames and the delay: the same frames give the same file, on any machine.

import { crc32, inflateSync } from 'node:zlib';
import { deflate } from 'pako';
import { decodePng, encodePng } from '../tests/support/png.ts';

export { decodePng, encodePng };

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const chunk = (type, body) => {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'latin1');
  out.set(body, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
};

const u32 = (...values) => {
  const out = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => out.writeUInt32BE(v, i * 4));
  return out;
};

/** The paeth predictor of the PNG specification. */
const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/**
 * The zlib stream of a box of RGBA pixels cut out of a frame. Each row is written with whichever of the five PNG filters
 * leaves the smallest sum of absolute values (the first of equals), the usual way to make flat colour compress; the choice
 * depends on the pixels alone, so the bytes do too.
 */
function boxData(frame, x, y, w, h) {
  const stride = w * 4;
  const out = Buffer.alloc((stride + 1) * h);
  const row = Buffer.alloc(stride);
  const prior = Buffer.alloc(stride);
  const tries = Array.from({ length: 5 }, () => Buffer.alloc(stride));
  for (let r = 0; r < h; r++) {
    const from = ((y + r) * frame.width + x) * 4;
    for (let i = 0; i < stride; i++) row[i] = frame.data[from + i];
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? row[i - 4] : 0;
      const b = prior[i];
      const c = i >= 4 ? prior[i - 4] : 0;
      tries[0][i] = row[i];
      tries[1][i] = (row[i] - a) & 255;
      tries[2][i] = (row[i] - b) & 255;
      tries[3][i] = (row[i] - ((a + b) >> 1)) & 255;
      tries[4][i] = (row[i] - paeth(a, b, c)) & 255;
    }
    let best = 0;
    let bestCost = Infinity;
    tries.forEach((t, k) => {
      let cost = 0;
      for (let i = 0; i < stride; i++) cost += t[i] < 128 ? t[i] : 256 - t[i];
      if (cost < bestCost) {
        bestCost = cost;
        best = k;
      }
    });
    out[r * (stride + 1)] = best;
    out.set(tries[best], r * (stride + 1) + 1);
    row.copy(prior);
  }
  return Buffer.from(deflate(out, { level: 9 }));
}

/** The smallest box holding every pixel that differs between two frames of one size, or null when they are the same. */
function changedBox(a, b) {
  let x0 = a.width;
  let y0 = a.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4;
      if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2] || a.data[i + 3] !== b.data[i + 3]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * An animated PNG of `frames` (decoded pixels, all of one size, at least one). Every frame is shown for `delayMs`
 * milliseconds (a whole number from 1 to 65535); the animation loops `plays` times, 0 for ever.
 */
export function encodeApng(frames, { delayMs = 100, plays = 0 } = {}) {
  if (frames.length === 0) throw new Error('an animated PNG needs at least one frame');
  if (!Number.isInteger(delayMs) || delayMs < 1 || delayMs > 65535) throw new Error('the delay of a frame is a whole number of milliseconds from 1 to 65535');
  const { width, height } = frames[0];
  for (const f of frames) if (f.width !== width || f.height !== height) throw new Error('every frame of an animated PNG has the same size');
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8; // bit depth
  head[9] = 6; // RGBA
  const control = (seq, w, h, x, y) => {
    const body = Buffer.alloc(26);
    body.writeUInt32BE(seq, 0);
    body.writeUInt32BE(w, 4);
    body.writeUInt32BE(h, 8);
    body.writeUInt32BE(x, 12);
    body.writeUInt32BE(y, 16);
    body.writeUInt16BE(delayMs, 20); // delay_num; the denominator is a thousand: milliseconds
    body.writeUInt16BE(1000, 22);
    body[24] = 0; // dispose: leave the canvas as it is
    body[25] = 0; // blend: the box replaces what is under it
    return chunk('fcTL', body);
  };
  const parts = [SIGNATURE, chunk('IHDR', head), chunk('acTL', u32(frames.length, plays)), control(0, width, height, 0, 0), chunk('IDAT', boxData(frames[0], 0, 0, width, height))];
  let seq = 1;
  for (let i = 1; i < frames.length; i++) {
    // A frame with nothing new is one pixel put back where it already is: a frame cannot be empty.
    const box = changedBox(frames[i - 1], frames[i]) ?? { x: 0, y: 0, w: 1, h: 1 };
    parts.push(control(seq++, box.w, box.h, box.x, box.y));
    parts.push(chunk('fdAT', Buffer.concat([u32(seq++), boxData(frames[i], box.x, box.y, box.w, box.h)])));
  }
  parts.push(chunk('IEND', new Uint8Array(0)));
  return Buffer.concat(parts);
}

/**
 * Reads an animated PNG made by `encodeApng`: 8-bit RGBA, any row filter, frames that replace a box and leave the canvas as it is. Returns
 * the size, how many times it plays and every frame as the whole picture then (so a test can compare it with what was
 * drawn). Anything else is refused with a sentence.
 */
export function decodeApng(png) {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let width = 0;
  let height = 0;
  let plays = null;
  let count = 0;
  const frames = [];
  let current = null;
  const finish = () => {
    if (!current) return;
    const raw = inflateSync(Buffer.concat(current.data));
    const stride = current.w * 4;
    if (raw.length !== (stride + 1) * current.h) throw new Error('a frame holds the wrong amount of data');
    const line = Buffer.alloc(stride);
    const prior = Buffer.alloc(stride);
    for (let row = 0; row < current.h; row++) {
      const filter = raw[row * (stride + 1)];
      for (let i = 0; i < stride; i++) {
        const x = raw[row * (stride + 1) + 1 + i];
        const a = i >= 4 ? line[i - 4] : 0;
        const b = prior[i];
        const c = i >= 4 ? prior[i - 4] : 0;
        const add = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth(a, b, c) : -1;
        if (add < 0) throw new Error(`unknown PNG row filter ${filter}`);
        line[i] = (x + add) & 255;
      }
      canvas.set(line, ((current.y + row) * width + current.x) * 4);
      line.copy(prior);
    }
    frames.push({ data: Uint8ClampedArray.from(canvas), delayMs: Math.round((current.delayNum * 1000) / current.delayDen) });
    current = null;
  };
  let canvas = new Uint8Array(0);
  for (let at = 8; at < png.length; ) {
    const len = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + len);
    if (png.readUInt32BE(at + 8 + len) !== crc32(png.subarray(at + 4, at + 8 + len))) throw new Error(`bad checksum in ${type}`);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0) throw new Error('only 8-bit RGBA PNGs that are not interlaced are read');
      canvas = new Uint8Array(width * height * 4);
    } else if (type === 'acTL') {
      count = body.readUInt32BE(0);
      plays = body.readUInt32BE(4);
    } else if (type === 'fcTL') {
      finish();
      if (body[24] !== 0 || body[25] !== 0) throw new Error('only frames that leave the canvas as it is and replace their box are read');
      current = { w: body.readUInt32BE(4), h: body.readUInt32BE(8), x: body.readUInt32BE(12), y: body.readUInt32BE(16), delayNum: body.readUInt16BE(20), delayDen: body.readUInt16BE(22) || 100, data: [] };
    } else if (type === 'IDAT' && current) current.data.push(body);
    else if (type === 'fdAT' && current) current.data.push(body.subarray(4));
    at += 12 + len;
  }
  finish();
  if (plays === null) throw new Error('not an animated PNG: it has no acTL chunk');
  if (frames.length !== count) throw new Error(`the file says it has ${count} frames and holds ${frames.length}`);
  return { width, height, plays, frames };
}
