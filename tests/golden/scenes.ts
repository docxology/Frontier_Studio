// The fixed scenes behind the golden frames, and how a frame becomes a digest and a PNG.
// Every scene is fully set by explicit inputs: the exploration field, the clock, the
// player and the view. Nothing here depends on how sight or the simulation behaves.
// The three views (top-down, first person, chase) each draw the same exploration levels from the same
// three places; the chase view has a few more scenes of its own (EXTRA_CHASE), each with its own inputs.
// The order of VIEWS puts the chase view last, so the frames recorded before it was added keep their names.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { drawChase } from '../../src/render/chase.ts';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { type Frame, type View, type ViewOptions, createFrame } from '../../src/render/frame.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import type { GameState, ViewMode } from '../../src/sim/state.ts';
import { decodePng, encodePng } from '../../tools/png.mjs';
import { bootFromDisk } from '../support/project.ts';

export const GOLDEN_DIR = new URL('./', import.meta.url);

interface ViewSpec {
  readonly key: ViewMode;
  readonly draw: View;
  readonly width: number;
  readonly height: number;
}

export const VIEWS: readonly ViewSpec[] = [
  { key: 'topdown', draw: drawTopDown, width: 240, height: 160 },
  { key: 'firstperson', draw: drawFirstPerson, width: 160, height: 100 },
  { key: 'chase', draw: drawChase, width: 160, height: 100 },
];

/** Exploration levels, spread across every stage of the reveal ramp. */
export const LEVELS: readonly number[] = [0, 0.3, 0.5, 0.7, 1];

/** Three places on the starter map's road, one per region, each looking a different way. */
export const PLACES: readonly { readonly key: string; readonly x: number; readonly y: number; readonly angle: number }[] = [
  { key: 'west', x: 10.5, y: 18.5, angle: 0 },
  { key: 'middle', x: 30.5, y: 18.5, angle: Math.PI / 2 },
  { key: 'east', x: 49.5, y: 18.5, angle: Math.PI },
];

const CLOCK = 12.5;

/** A scene of the chase view that is not one of the grid: its own place, level and options. */
export interface ExtraScene {
  readonly name: string;
  readonly level: number;
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly options?: ViewOptions;
  /** Why this scene is here: what it would catch. */
  readonly why: string;
}

/**
 * Chase scenes beyond the grid. Three tiles from the map's west wall the boom is pulled in to 1.7 tiles of its 2.2; four
 * tiles south of the keeper (9.5, 8.5) the camera sees a person over the player's shoulder; two tiles from the west wall, with the boom in to 0.7 tile, a held horizon keeps the full tilt.
 */
export const EXTRA_CHASE: readonly ExtraScene[] = [
  { name: 'chase-pulled-e100', level: 1, x: 3, y: 18.5, angle: 0, why: 'a wall three tiles behind pulls the boom in, to 1.7 tiles' },
  { name: 'chase-keeper-e070', level: 0.7, x: 11.8, y: 12.5, angle: -Math.PI / 2, why: 'the keeper stands ahead and to the left, clear of the player\'s figure' },
  { name: 'chase-fixed-e100', level: 1, x: 2, y: 18.5, angle: 0, options: { fixedHorizon: true }, why: 'with the boom in to 0.7 tile the fixed horizon still holds the full height and tilt, which the plain view would have faded to first person\'s' },
];

/** How many scenes there are: the grid of views, levels and places, and the chase extras. */
export const sceneCount = (): number => VIEWS.length * LEVELS.length * PLACES.length + EXTRA_CHASE.length;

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
            state.view = v.key;
            const frame = createFrame(v.width, v.height);
            v.draw(state, frame);
            return frame;
          },
        });
      }
    }
  }
  const chase = VIEWS.find(v => v.key === 'chase')!;
  for (const e of EXTRA_CHASE) {
    out.push({
      name: e.name,
      width: chase.width,
      height: chase.height,
      render() {
        const state = freshState();
        state.field.values.fill(e.level);
        state.time = CLOCK;
        state.player.x = e.x;
        state.player.y = e.y;
        state.player.angle = e.angle;
        state.view = 'chase';
        const frame = createFrame(chase.width, chase.height);
        chase.draw(state, frame, e.options);
        return frame;
      },
    });
  }
  return out;
}

/** SHA-256 of the size and every byte of a frame. */
export const digest = (frame: Frame): string =>
  createHash('sha256').update(`${frame.width}x${frame.height}:`).update(frame.data).digest('hex');

export { decodePng, encodePng } from '../support/png.ts';

export type Digests = Record<string, string>;

export const readDigests = (): Digests => JSON.parse(readFileSync(new URL('digests.json', GOLDEN_DIR), 'utf8'));
