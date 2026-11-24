// The fixed scenes behind the golden frames, and how a frame becomes a digest and a PNG.
// Every scene is fully set by explicit inputs: the exploration field, the clock, the
// player and the view. Nothing here depends on how sight or the simulation behaves.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { type Frame, type View, createFrame } from '../../src/render/frame.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import type { GameState } from '../../src/sim/state.ts';
import { decodePng, encodePng } from '../../tools/png.mjs';
import { bootFromDisk } from '../support/project.ts';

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
  return bootFromDisk().state;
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

export { decodePng, encodePng } from '../support/png.ts';

export type Digests = Record<string, string>;

export const readDigests = (): Digests => JSON.parse(readFileSync(new URL('digests.json', GOLDEN_DIR), 'utf8'));
