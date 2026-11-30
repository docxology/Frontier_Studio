// First person, heights maps only: a wall the eye sees over (a low fence) is drawn as a strip in
// front of whatever the ray meets beyond it. drawFirstPerson calls this after the column is done,
// so the column's own pixels (far wall, ground, sky) stay as they were and the strip covers part of them.
// A ray may pass several low walls: they are drawn from the farthest to the nearest, so each covers
// what is behind it and a taller one behind a lower one shows above it.

import { mistExtra } from '../reveal/mist.js';
import { applyRevealInto, quantize,                   } from '../reveal/reveal.js';
                                                 
import { valueAt } from '../world/exploration.js';
                                                      
import { kindAt } from '../world/map.js';
import { hueAt } from '../world/regions.js';
import { haze } from './atmosphere.js';
                                                     
import { tileColorInto } from './textures.js';

const PIXEL = new Float64Array(3);
const SRC = new Float64Array(3);

/** The screen rows a face covers: from its top to its foot, given its span relative to the eye and its distance. */
export function stripRows(top        , bottom        , dist        , frameHeight        , horizon = frameHeight / 2)                                                 {
  return { from: horizon - (top * frameHeight) / dist, to: horizon - (bottom * frameHeight) / dist };
}

/** Draw column `x`'s low obstacles, the farthest first: every tile its ray passed that is walled but lower than the eye. */
export function drawLowStrips(state           , frame       , x        , rayX        , rayY        , ray            , revealAt                             , options             , from                                             = state.player, horizon         , lowDepth               )       {
  for (let i = ray.lowCount - 1; i >= 0; i--) drawLowStrip(state, frame, x, rayX, rayY, ray, i, revealAt, options, from, horizon, lowDepth);
}

/**
 * Draw the `index`th low obstacle of column `x` (0 is the nearest). With `lowDepth` (one float per frame pixel, Infinity where
 * nothing low is drawn) it records, for each pixel it covers, the strip's distance if that is nearer than what is there, so the boards
 * drawn afterwards can be hidden by a fence where it covers them (`BoardOptions.lowDepth`).
 */
export function drawLowStrip(state           , frame       , x        , rayX        , rayY        , ray            , index        , revealAt                             , options             , from                                             = state.player, horizon         , lowDepth               )       {
  const { map, field, time } = state;
  const player = from;
  const { width: w, height: h } = frame;
  const lowX = ray.lowXs[index] ;
  const lowY = ray.lowYs[index] ;
  const lowSide = ray.lowSides[index] ;
  const dist = Math.max(0.05, ray.lowDists[index] );
  const { top, bottom } = ray.span(lowX, lowY);
  const rows = stripRows(top, bottom, dist, h, horizon);
  const y0 = Math.max(0, Math.ceil(rows.from));
  const y1 = Math.min(h, Math.ceil(rows.to));
  if (y1 <= y0) return;
  const kind = kindAt(map, lowX, lowY);
  const e = valueAt(field, lowX, lowY);
  const p = revealAt(e);
  const hx = player.x + dist * rayX;
  const hy = player.y + dist * rayY;
  const hue = hueAt(map, hx, hy);
  const along = lowSide === 0 ? hy : hx;
  const u = quantize(along - Math.floor(along), p.texels);
  const shade = lowSide === 0 ? 1 : 0.8;
  const fog = haze(dist, e);
  for (let y = y0; y < y1; y++) {
    const v = quantize((y - rows.from) / (rows.to - rows.from), p.texels);
    tileColorInto(SRC, kind, u, v, lowX, lowY, true);
    const spec = p.metallic > 0 ? 0.5 + 0.5 * Math.sin((along + v) * 5 - time * 2.2) : 0;
    applyRevealInto(PIXEL, SRC[0]  * shade, SRC[1]  * shade, SRC[2]  * shade, p, hue, spec, fog + mistExtra(p, hx, hy, time, options, dist, 0));
    if (lowDepth !== undefined && dist < lowDepth[y * w + x] ) lowDepth[y * w + x] = dist;
    const o = (y * w + x) * 4;
    frame.data[o] = PIXEL[0]  * 255;
    frame.data[o + 1] = PIXEL[1]  * 255;
    frame.data[o + 2] = PIXEL[2]  * 255;
    frame.data[o + 3] = 255;
  }
}
