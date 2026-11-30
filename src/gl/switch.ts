// The run-time switch between the reference's top-down ground and the WebGL2 one (R-08).
//
// `createGroundSwitch(enabled, makeGpu)` returns a `View` for a host to draw the top-down view with. While `enabled()` is false it is
// `drawTopDown`, byte for byte, and no canvas is made and no context asked for. While it is true each frame goes to the GPU view
// (src/gl/topdown.ts), which hands the frame back to the reference with a reason when WebGL2 is missing, the context is lost or the
// frame needs what the shader refuses; `status()` says that reason, so a Settings row can show it. The GPU view (and with it the canvas) is made on the first
// frame that needs it, so a game nobody switched it on for never touches WebGL.
//
// Nothing here reaches a state, a save or a recording: it only chooses which drawing fills a frame.

import type { View } from '../render/frame.ts';
import { drawTopDown } from '../render/topdown.ts';
import type { GlFrameReport, GlTopDown } from './topdown.ts';

export interface GroundSwitch {
  /** The top-down drawing: the reference, or the GPU's when `enabled()` is true. */
  readonly view: View;
  /**
   * Why the frame last drawn is the reference's although the switch is on, as one sentence; null when the switch is off, before the
   * first frame since it was turned on, or when the GPU drew the frame.
   */
  readonly status: () => string | null;
  /** The GPU view's own report for the last frame it was asked about, or null before the first. */
  readonly report: () => GlFrameReport | null;
}

/**
 * `makeGpu` makes the GPU view the first time a frame needs it and is called at most once; a page passes
 * `() => createGlTopDownFor(document.createElement('canvas'))` (src/gl/webgl.ts), a canvas that is never shown.
 */
export function createGroundSwitch(enabled: () => boolean, makeGpu: () => GlTopDown): GroundSwitch {
  let gpu: GlTopDown | null = null;
  let current = false; // whether the last frame was asked of the GPU view
  const view: View = (state, frame, options) => {
    if (!enabled()) {
      current = false;
      drawTopDown(state, frame, options);
      return;
    }
    gpu ??= makeGpu();
    current = true;
    gpu.view(state, frame, options);
  };
  const report = (): GlFrameReport | null => gpu?.last() ?? null;
  const status = (): string | null => {
    if (!current || !enabled()) return null;
    const r = report();
    return r === null || r.renderer === 'gpu' ? null : r.reasons.join(' ');
  };
  return { view, status, report };
}
