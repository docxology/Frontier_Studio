// The fixed scenes behind the golden frames, and how a frame becomes a digest and a PNG.
// Every scene is fully set by explicit inputs: the exploration field, the clock, the
// player and the view. Nothing here depends on how sight or the simulation behaves.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { type Frame, type View, createFrame } from '../../src/render/frame.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import { bootProject } from '../../src/runtime/boot.ts';
import type { GameState } from '../../src/sim/state.ts';

export const GOLDEN_DIR = new URL('./', import.meta.url);

interface ViewSpec {
  readonly key: string;
  readonly draw: View;
  readonly width: number;
  readonly height: number;
}

const VIEWS: readonly ViewSpec[] = [
  { key: 'topdown', draw: drawTopDown, width: 240, height: 160 },
  { key: 'firstperson', draw: drawFirstPerson, width: 160, height: 100 },
];

/** Exploration levels, spread across every stage of the reveal ramp. */
const LEVELS: readonly number[] = [0, 0.3, 0.5, 0.7, 1];

/** Three places on the starter map's road, one per region, each looking a different way. */
const PLACES: readonly { readonly key: string; readonly x: number; readonly y: number; readonly angle: number }[] = [
  { key: 'west', x: 10.5, y: 18.5, angle: 0 },
  { key: 'middle', x: 30.5, y: 18.5, angle: Math.PI / 2 },
  { key: 'east', x: 49.5, y: 18.5, angle: Math.PI },
];

const CLOCK = 12.5;

export interface Scene {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  render(): Frame;
}

function freshState(): GameState {
  const project = JSON.parse(readFileSync(new URL('../../projects/starter/project.json', import.meta.url), 'utf8'));
  return bootProject(project).state;
}

export function scenes(): Scene[] {
  const out: Scene[] = [];
  for (const v of VIEWS) {
    for (const level of LEVELS) {
      for (const p of PLACES) {
        out.push({
          name: `${v.key}-e${String(Math.round(level * 100)).padStart(3, '0')}-${p.key}`,
          width: v.width,
          height: v.height,
          render() {
            const state = freshState();
            state.field.values.fill(level);
            state.time = CLOCK;
            state.player.x = p.x;
            state.player.y = p.y;
            state.player.angle = p.angle;
            state.view = v.key === 'topdown' ? 'topdown' : 'firstperson';
            const frame = createFrame(v.width, v.height);
            v.draw(state, frame);
            return frame;
          },
        });
      }
    }
  }
  return out;
}

/** SHA-256 of the size and every byte of a frame. */
export const digest = (frame: Frame): string =>
  createHash('sha256').update(`${frame.width}x${frame.height}:`).update(frame.data).digest('hex');

const chunk = (type: string, body: Uint8Array): Buffer => {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'latin1');
  out.set(body, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
};

/** An 8-bit RGBA PNG, written with node:zlib alone. */
export function encodePng(frame: Frame): Buffer {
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
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))]);
}

/** Reads back a PNG written by `encodePng`. Throws on anything else. */
export function decodePng(png: Buffer): Frame {
  if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('not a PNG');
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const len = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + len);
    if (png.readUInt32BE(at + 8 + len) !== crc32(png.subarray(at + 4, at + 8 + len))) throw new Error(`bad checksum in ${type}`);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6) throw new Error('only 8-bit RGBA is supported');
    } else if (type === 'IDAT') idat.push(body);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const frame = createFrame(width, height);
  for (let y = 0; y < height; y++) {
    if (raw[y * (stride + 1)] !== 0) throw new Error('only unfiltered rows are supported');
    frame.data.set(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), y * stride);
  }
  return frame;
}

export type Digests = Record<string, string>;

export const readDigests = (): Digests => JSON.parse(readFileSync(new URL('digests.json', GOLDEN_DIR), 'utf8'));
