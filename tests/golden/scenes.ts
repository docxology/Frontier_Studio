// The fixed scenes behind the golden frames, and how a frame becomes a digest and a PNG.
// Every scene is fully set by explicit inputs: the exploration field, the clock, the
// player and the view. Nothing here depends on how sight or the simulation behaves.
// The three views (top-down, first person, chase) each draw the same exploration levels from the same
// three places; the chase view has a few more scenes of its own (EXTRA_CHASE), each with its own inputs; and FIXTURE_SCENES
// draw small fixed worlds (tests/support/project.ts) in all three views for what a uniform field on the starter never shows.
// The order of VIEWS puts the chase view last, so the frames recorded before it was added keep their names.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { drawChase } from '../../src/render/chase.ts';
import { drawFirstPerson } from '../../src/render/firstperson.ts';
import { type Frame, type View, type ViewOptions, createFrame } from '../../src/render/frame.ts';
import { drawTopDown } from '../../src/render/topdown.ts';
import type { GameState, ViewMode } from '../../src/sim/state.ts';
import { decodePng, encodePng } from '../../tools/png.mjs';
import { type FixtureName, bootFromDisk, fixtureState } from '../support/project.ts';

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

/** A scene of one of the fixed worlds of `tests/support/project.ts`, in every view: its own field, place and options. */
export interface FixtureScene {
  readonly name: string;
  readonly fixture: FixtureName;
  /** Why this scene is here: what it would catch. */
  readonly why: string;
  readonly options?: ViewOptions;
  /** Where the player stands (the fixture's start by default) and the field: a function of the cell. */
  readonly player?: { readonly x: number; readonly y: number; readonly angle: number };
  readonly field: (x: number, y: number) => number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
/** Exploration rising along the map from 0 at the west edge to nearly 1 at the east, so every stage is on screen somewhere. */
const GRADIENT = (x: number): number => (x + 0.5) / 24;
const RAGGED = [0, 2, -1, 3, -2];

/**
 * Scenes of the small fixed worlds, each drawn in all three views, for what the starter's uniform fields never show: the smoothed edge between
 * known and unknown ground, a region's colour order and tinted mist, heights, and the stage marks.
 */
export const FIXTURE_SCENES: readonly FixtureScene[] = [
  {
    name: 'edge', fixture: 'plain', player: { x: 10.5, y: 8.5, angle: 0 },
    why: 'a ragged edge between known and unknown ground, with two partly known tiles on each side of it: the mist, saturation and hue must fade across the tile edge (sampleField), not step',
    field: (x, y) => clamp01((12 + RAGGED[y % RAGGED.length]! - x + 1) / 3),
  },
  {
    name: 'order', fixture: 'regions', player: { x: 15.5, y: 8.5, angle: Math.PI },
    why: 'two regions side by side on one rising field, the lower with a colour order (blues and violets first) and a tinted mist, with a person in each: the ground, the figures and the boards must open the same hues in the same order, and the tint must show on the veil',
    field: x => GRADIENT(x),
  },
  {
    name: 'relief', fixture: 'relief', player: { x: 16, y: 8.5, angle: Math.PI },
    why: 'wall heights and ground levels: a half-tile fence with a person behind it (the fence covers their feet and not their head), a two-tile wall behind the person, and ground a step and two steps higher',
    field: () => 1,
  },
  {
    name: 'marks', fixture: 'plain', player: { x: 16.5, y: 8.5, angle: Math.PI }, options: { access: { cues: true, thinMist: false } },
    why: 'the stage marks switched on over a field that rises across every stage: dots, bars, diagonals and crosshatch must each sit on their own stage, on tiles, walls and ground',
    field: x => GRADIENT(x),
  },
];

/** How many scenes there are: the grid of views, levels and places, the chase extras, and each fixed-world scene in every view. */
export const sceneCount = (): number => VIEWS.length * LEVELS.length * PLACES.length + EXTRA_CHASE.length + FIXTURE_SCENES.length * VIEWS.length;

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
  for (const f of FIXTURE_SCENES) {
    for (const v of VIEWS) {
      out.push({
        name: `fixture-${f.name}-${v.key}`,
        width: v.width,
        height: v.height,
        render() {
          const state = fixtureState(f.fixture);
          const { width } = state.field;
          for (let i = 0; i < state.field.values.length; i++) state.field.values[i] = f.field(i % width, Math.floor(i / width));
          state.time = CLOCK;
          if (f.player) Object.assign(state.player, f.player);
          state.view = v.key;
          const frame = createFrame(v.width, v.height);
          v.draw(state, frame, f.options);
          return frame;
        },
      });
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
