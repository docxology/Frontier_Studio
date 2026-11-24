// The switch between the two views, drawn as one move (P-05). Pure and headless.
//
// The simulation flips `state.view` in a single step and raises `view-changed`; nothing here touches it.
// The presentation notices the event, starts a Transition, advances it with presentation time (not
// simulation time, so a paused or stepped game still finishes it when driven with explicit dt) and,
// while it runs, draws `drawTransition` instead of the plain view.
//
// The look, going down (reversed coming up): the overhead picture first turns until the player's facing
// points up the screen, then tilts toward the horizon (far rows squeeze up into it, near rows stretch down
// and the picture zooms in about the player), and over the last part cross-fades into the first-person
// frame, so the facing on arrival is the facing from above. Every pixel is taken from a frame the two
// views drew (the sky above the horizon is the first-person frame's own), so the reveal's guarantees,
// unexplored ground gray among them, hold at every moment. Reduced motion is a plain cross-fade.

import { clamp } from '../core/math.ts';
import type { GameState, SimEvent, ViewMode } from '../sim/state.ts';
import { createFrame, type Frame, type ViewOptions } from './frame.ts';
import { drawFirstPerson } from './firstperson.ts';
import { drawTopDown } from './topdown.ts';

/** How long the move takes, in presentation seconds. */
export const TRANSITION_SECONDS = 0.6;
/** How long the reduced-motion cross-fade takes. */
export const REDUCED_SECONDS = 0.2;

/**
 * The size each view draws at. The transition renders each view into its own scratch frame of this size,
 * so these must stay equal to the frames the hosts give the views (240x160 and 320x200).
 */
export const VIEW_SIZE: Readonly<Record<ViewMode, { readonly width: number; readonly height: number }>> = {
  topdown: { width: 240, height: 160 },
  firstperson: { width: 320, height: 200 },
};

/** A move in progress: `t` runs from 0 (still the `from` view) to 1 (the `to` view). */
export interface Transition {
  readonly from: ViewMode;
  readonly to: ViewMode;
  readonly t: number;
  /** A cross-fade instead of the move. Fixed when the move starts. */
  readonly reduced: boolean;
}

const other = (mode: ViewMode): ViewMode => (mode === 'topdown' ? 'firstperson' : 'topdown');
const smooth = (x: number): number => {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
};
const EPSILON = 1e-9;

/**
 * Start or redirect a move toward `to`. A move already heading there is left alone. A move heading the other
 * way is reversed from where it stands, so the picture does not jump: the blend position is the same before
 * and after, and the move back takes the time it needs to cover what is left.
 */
export function retarget(current: Transition | null, to: ViewMode, reduced: boolean): Transition | null {
  if (!current) return { from: other(to), to, t: 0, reduced };
  if (current.to === to) return current;
  const t = 1 - current.t;
  return t >= 1 - EPSILON ? null : { from: current.to, to, t, reduced: current.reduced };
}

/** Move a transition forward by `dt` presentation seconds; null once it has finished. */
export function advanceTransition(tr: Transition, dt: number): Transition | null {
  const t = tr.t + Math.max(0, dt) / (tr.reduced ? REDUCED_SECONDS : TRANSITION_SECONDS);
  return t >= 1 - EPSILON ? null : { ...tr, t };
}

/** Where the presentation keeps its transition. Hosts make one and call `observe`, `advance` and `active`. */
export interface TransitionController {
  /** The move in progress, or null. */
  active(): Transition | null;
  /** Start (or reverse) the move for every `view-changed` among `events` not yet seen. Reads, never changes, the list. */
  observe(events: readonly SimEvent[], reducedMotion: boolean): void;
  /** Advance by presentation seconds. */
  advance(dt: number): void;
}

export function createTransitionController(): TransitionController {
  let current: Transition | null = null;
  const seen = new WeakSet<object>();
  return {
    active: () => current,
    observe(events, reducedMotion) {
      for (const event of events) {
        if (event.type !== 'view-changed' || seen.has(event)) continue;
        seen.add(event);
        current = retarget(current, event.view, reducedMotion);
      }
    },
    advance(dt) {
      if (current) current = advanceTransition(current, dt);
    },
  };
}

/** The blend position: 0 is the top-down picture, 1 is the first-person picture. Eased, and symmetric so a reversal is seamless. */
export function blendOf(tr: Transition): number {
  const p = tr.reduced ? clamp(tr.t, 0, 1) : smooth(tr.t);
  return tr.to === 'firstperson' ? p : 1 - p;
}

/** The three overlapping stages of the move at blend `s`: turn the picture, tilt it, fade into the other view. */
export function stages(s: number): { readonly turn: number; readonly tilt: number; readonly fade: number } {
  return { turn: smooth(s / 0.4), tilt: smooth((s - 0.15) / 0.6), fade: smooth((s - 0.6) / 0.4) };
}

/** The angle to turn the overhead picture through so the facing `angle` (world radians) points up the screen. */
export function facingRotation(angle: number): number {
  const turn = -Math.PI / 2 - angle;
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** Nearest-neighbour copy of `src` into `dst`, whatever their sizes. */
export function resample(src: Frame, dst: Frame): Frame {
  const cols = columnsFor(src.width, dst.width);
  for (let y = 0; y < dst.height; y++) {
    const row = Math.floor(((y + 0.5) * src.height) / dst.height) * src.width;
    for (let x = 0; x < dst.width; x++) {
      const i = (row + cols[x]!) * 4;
      const o = (y * dst.width + x) * 4;
      dst.data[o] = src.data[i]!;
      dst.data[o + 1] = src.data[i + 1]!;
      dst.data[o + 2] = src.data[i + 2]!;
      dst.data[o + 3] = 255;
    }
  }
  return dst;
}

const columnsFor = (from: number, to: number): Int32Array => {
  const cols = new Int32Array(to);
  for (let x = 0; x < to; x++) cols[x] = Math.floor(((x + 0.5) * from) / to);
  return cols;
};

// Scratch frames, one per view, made once.
const scratch: Partial<Record<ViewMode, Frame>> = {};
const scratchOf = (mode: ViewMode): Frame => (scratch[mode] ??= createFrame(VIEW_SIZE[mode].width, VIEW_SIZE[mode].height));
const wallDepth = new Float32Array(VIEW_SIZE.firstperson.width);

const drawScratch = (state: GameState, mode: ViewMode, options: ViewOptions): Frame => {
  const frame = scratchOf(mode);
  const own: ViewOptions = { reducedMotion: options.reducedMotion, wallDepth: mode === 'firstperson' ? wallDepth : undefined };
  if (mode === 'topdown') drawTopDown(state, frame, own);
  else drawFirstPerson(state, frame, own);
  return frame;
};

/** Draw the move at `tr` into `frame`, which is the size of the destination view's frame. */
export function drawTransition(state: GameState, frame: Frame, tr: Transition, options: ViewOptions = {}): void {
  const s = blendOf(tr);
  if (s <= 0 || s >= 1) {
    resample(drawScratch(state, s <= 0 ? 'topdown' : 'firstperson', options), frame);
    return;
  }
  const td = drawScratch(state, 'topdown', options);
  const fp = drawScratch(state, 'firstperson', options);
  if (tr.reduced) crossFade(frame, td, fp, s);
  else tilt(frame, td, fp, s, facingRotation(state.player.angle));
}

function crossFade(out: Frame, td: Frame, fp: Frame, s: number): void {
  const tc = columnsFor(td.width, out.width);
  const fc = columnsFor(fp.width, out.width);
  for (let y = 0; y < out.height; y++) {
    const trow = Math.floor(((y + 0.5) * td.height) / out.height) * td.width;
    const frow = Math.floor(((y + 0.5) * fp.height) / out.height) * fp.width;
    for (let x = 0; x < out.width; x++) {
      const i = (trow + tc[x]!) * 4;
      const j = (frow + fc[x]!) * 4;
      const o = (y * out.width + x) * 4;
      for (let c = 0; c < 3; c++) out.data[o + c] = Math.round(td.data[i + c]! + (fp.data[j + c]! - td.data[i + c]!) * s);
      out.data[o + 3] = 255;
    }
  }
}

/** The move itself: a per-row table (where each output row reads in the picture, how far it is zoomed) and a rotation, no trigonometry per pixel. */
function tilt(out: Frame, td: Frame, fp: Frame, s: number, facing: number): void {
  const { turn, tilt: k, fade } = stages(s);
  const { width: W, height: H } = out;
  const SW = td.width;
  const SH = td.height;
  const phi = facing * turn;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const zoom = 1 + 0.35 * turn;
  const horizon = 0.5 * k;
  const gamma = 1 + 1.5 * k;
  const fpCols = columnsFor(fp.width, W);
  const xs = new Float32Array(W);
  for (let x = 0; x < W; x++) xs[x] = ((x + 0.5) / W - 0.5) * SW;
  for (let y = 0; y < H; y++) {
    const yc = (y + 0.5) / H;
    const fpRow = Math.floor((yc * fp.height)) * fp.width;
    const sky = yc < horizon;
    // u runs from 0 at the horizon to 1 at the bottom; v is the same place in the picture, 0 far, 1 near.
    const u = sky ? 0 : (yc - horizon) / (1 - horizon);
    const v = 1 - Math.pow(1 - u, gamma);
    const yp = ((v - 0.5) * SH) / zoom;
    const inv = 1 / (zoom * (1 + k * (0.1 + 1.6 * u * Math.sqrt(u))));
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const j = (fpRow + fpCols[x]!) * 4;
      out.data[o + 3] = 255;
      if (sky) {
        out.data[o] = fp.data[j]!;
        out.data[o + 1] = fp.data[j + 1]!;
        out.data[o + 2] = fp.data[j + 2]!;
        continue;
      }
      const xp = xs[x]! * inv;
      const sx = cos * xp + sin * yp;
      const sy = -sin * xp + cos * yp;
      const ix = clamp(Math.floor(SW / 2 + sx), 0, SW - 1);
      const iy = clamp(Math.floor(SH / 2 + sy), 0, SH - 1);
      const i = (iy * SW + ix) * 4;
      for (let c = 0; c < 3; c++) out.data[o + c] = td.data[i + c]! + (fp.data[j + c]! - td.data[i + c]!) * fade;
    }
  }
}
