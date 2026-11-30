// The top-down view drawn with a GPU painter, or by the reference when it cannot (R-08).
//
// `createGlTopDown(painter)` returns a `View` like `drawTopDown`. For each frame it asks `topDownSupport` whether the shader draws
// this frame. If so, the painter draws the ground from `prepareTopDown`'s data, and the reference's own overlay (heights, figures,
// the player) and fade are drawn over it, so a frame differs from the reference's only in the ground. If not, the reference draws
// the whole frame and `last` says why. A painter that cannot draw (the context was lost) throws `GlUnavailable`; that too is
// said in `last`, and the frame is the reference's. Any other error is a bug and propagates.
//
// Nothing here changes a state, a save or a recording, and the software view is the default: this view is only ever used when a
// host asks for it.

import type { Frame, View, ViewOptions } from '../render/frame.ts';
import { fadeFrame } from '../render/staging.ts';
import { drawTopDown, drawTopDownOverlay } from '../render/topdown.ts';
import type { GameState } from '../sim/state.ts';
import { type TopDownInput, prepareTopDown, topDownSupport } from './data.ts';

/** Draws the ground of one frame into `frame` from the shader's data. */
export type GroundPainter = (input: TopDownInput, state: GameState, frame: Frame, options: ViewOptions) => void;

/** A painter says it cannot draw right now (a lost context, no WebGL2): the reference draws the frame and the host is told why. */
export class GlUnavailable extends Error {}

/** Which renderer drew the last frame, and why not the GPU when it was not. */
export interface GlFrameReport {
  readonly renderer: 'gpu' | 'software';
  /** One sentence each; empty when the GPU drew the frame. */
  readonly reasons: readonly string[];
}

export interface GlTopDown {
  readonly view: View;
  /** What happened to the last frame; `null` before the first. */
  readonly last: () => GlFrameReport | null;
}

/**
 * The GPU top-down view. `painter` is null when there is no WebGL2 (`why` says so); every frame is then the reference's.
 * `onChange` is called when the report differs from the one before, so a page can show a reason once, not per frame.
 */
export function createGlTopDown(painter: GroundPainter | null, why = 'There is no GPU painter.', onChange?: (report: GlFrameReport) => void): GlTopDown {
  let last: GlFrameReport | null = null;
  const report = (r: GlFrameReport): void => {
    const changed = last === null || last.renderer !== r.renderer || last.reasons.join('\n') !== r.reasons.join('\n');
    last = r;
    if (changed) onChange?.(r);
  };
  const view: View = (state, frame, options = {}) => {
    const reasons = topDownSupport(state, frame.width, frame.height, options);
    if (painter === null) reasons.push(why);
    if (reasons.length === 0) {
      try {
        painter!(prepareTopDown(state, frame.width, frame.height, options), state, frame, options);
      } catch (error) {
        if (!(error instanceof GlUnavailable)) throw error;
        reasons.push(error.message);
      }
    }
    if (reasons.length > 0) {
      report({ renderer: 'software', reasons });
      drawTopDown(state, frame, options);
      return;
    }
    drawTopDownOverlay(state, frame);
    fadeFrame(frame, state);
    report({ renderer: 'gpu', reasons: [] });
  };
  return { view, last: () => last };
}
