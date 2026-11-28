// Sizes the playtest canvas to a whole number of screen pixels per game pixel (T-03).
// The scale itself is `fitFrame` in render/camera.ts, tested in Node; this only applies it.

import { fitFrame } from '../../render/camera.js';

/** Fit the canvas into its stage: the widest whole-number scale that leaves the page height usable. */
export function fitCanvas(canvas                   , stage             )       {
  const width = Math.min(stage.clientWidth - 34, 960);
  if (width < canvas.width) return; // not laid out yet (hidden stage), or narrower than one frame: leave the CSS size
  const fit = fitFrame(canvas.width, canvas.height, width, Math.max(canvas.height, Math.round(window.innerHeight * 0.75)));
  canvas.style.width = `${fit.width}px`;
  canvas.style.height = `${fit.height}px`;
}
