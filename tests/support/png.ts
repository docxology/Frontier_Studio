// PNG reading and writing for tests and tools. Headless code in src/
// takes already-decoded pixels; whoever reads a file decodes it here (the page uses the browser).

import { crc32, inflateSync } from 'node:zlib';
import { deflate } from 'pako';

/** Decoded pixels: 8-bit red, green, blue, alpha bytes, row-major. */
export interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const chunk = (type: string, body: Uint8Array): Buffer => {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'latin1');
  out.set(body, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
};

/** An 8-bit RGBA PNG with a reproducible byte encoding for the checked-in art. */
export function encodePng(frame: Pixels): Buffer {
  const stride = frame.width * 4;
  const raw = Buffer.alloc((stride + 1) * frame.height);
  for (let y = 0; y < frame.height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(frame.data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(frame.width, 0);
  head.writeUInt32BE(frame.height, 4);
  head[8] = 8; // bit depth
  head[9] = 6; // RGBA
  // The locked encoder preserves the DEFLATE bytes across Node zlib builds.
  return Buffer.concat([SIGNATURE, chunk('IHDR', head), chunk('IDAT', deflate(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))]);
}

/** Reads an 8-bit RGB or RGBA PNG, any row filter, not interlaced. Throws on anything else. */
export function decodePng(png: Buffer): Pixels {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const len = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + len);
    if (png.readUInt32BE(at + 8 + len) !== crc32(png.subarray(at + 4, at + 8 + len))) throw new Error(`bad checksum in ${type}`);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      channels = body[9] === 6 ? 4 : body[9] === 2 ? 3 : 0;
      if (body[8] !== 8 || channels === 0 || body[12] !== 0) throw new Error('only 8-bit RGB or RGBA PNGs that are not interlaced are supported');
    } else if (type === 'IDAT') idat.push(body);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const line = Buffer.alloc(stride);
  const prior = Buffer.alloc(stride);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i]!;
      const a = i >= channels ? line[i - channels]! : 0;
      const b = prior[i]!;
      const c = i >= channels ? prior[i - channels]! : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      const add = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth : -1;
      if (add < 0) throw new Error(`unknown PNG row filter ${filter}`);
      line[i] = (x + add) & 255;
    }
    for (let px = 0; px < width; px++) {
      for (let k = 0; k < 3; k++) data[(y * width + px) * 4 + k] = line[px * channels + k]!;
      data[(y * width + px) * 4 + 3] = channels === 4 ? line[px * 4 + 3]! : 255;
    }
    line.copy(prior);
  }
  return { width, height, data };
}
