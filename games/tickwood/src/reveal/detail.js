// Changes of detail without popping (R-03).
//
// `reveal(e).texels` is a power of two from 2 to 16 and steps when the continuous detail level
// 1 + 3 * smoothstep(texels ramp) crosses a half. Drawn straight, a tile snaps from a coarse
// picture to a finer one in a single frame. This module keeps the level continuous: a tile is
// drawn from the two neighbouring powers of two, mixed by the fractional part of the level
// ("blend"), or, for a hard-pixel look, by an ordered dither that picks one of the two per
// pixel with the same fraction ("dither"). Every view calls `blendDetail`, so they cannot differ.
// At a whole level the fraction is 0 and the result is the plain quantized sample, as before.
// Pure: no browser globals, no allocation per pixel.

import { smoothstep } from '../core/math.js';
import {                    quantize } from './reveal.js';

                                            
export const DETAIL_MODES                        = ['blend', 'dither'];

/** The two neighbouring levels of detail around a tile's exploration, and how far toward the finer one it sits. */
                         
                                                                                                    
            
                                                                            
            
                                                                                                       
            
                  
 

export const createDetail = ()         => ({ a: 16, b: 16, w: 0, dither: false });

/** The continuous detail level, 1 (2 texels) to 4 (16 texels); `reveal().texels` is 2 ** round of this. */
export const detailLevel = (e        , tuning              )         => 1 + 3 * smoothstep(tuning.texels.from, tuning.texels.to, e);

/** Fills `out` for exploration `e`. Writes no new object. */
export function detailInto(out        , e        , tuning              )         {
  const level = detailLevel(e, tuning);
  const lo = Math.min(4, Math.floor(level));
  const frac = level - lo;
  out.a = 2 ** lo;
  out.b = frac > 0 && lo < 4 ? 2 ** (lo + 1) : out.a;
  out.w = out.b === out.a ? 0 : frac;
  out.dither = tuning.detail === 'dither';
  return out;
}

export const detailAt = (e        , tuning              )         => detailInto(createDetail(), e, tuning);

/** Colour of a tile at a quantized (u, v), written into `out`. */
                                                                        

/** 4 by 4 ordered-dither thresholds, (k + 0.5) / 16, so a weight of 0 never picks the finer level and a weight near 1 nearly always does. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((k) => (k + 0.5) / 16);

const OTHER = new Float64Array(3);

/**
 * The colour of a tile at the continuous position (u, v) in [0, 1) under `d`. Only for a tile with
 * `d.w` above 0 (otherwise the caller's own quantized sample is already right). Blend mixes the
 * samples of both levels by `d.w`; dither takes one of them, the finer when `d.w` beats the
 * threshold at the pixel's place on a 16-by-16 lattice over the tile.
 */
export function blendDetail(out              , d        , u        , v        , sample         )       {
  if (d.dither) {
    const finer = d.w > BAYER[((Math.floor(v * 16) & 3) << 2) | (Math.floor(u * 16) & 3)] ;
    const t = finer ? d.b : d.a;
    sample(out, quantize(u, t), quantize(v, t));
    return;
  }
  sample(out, quantize(u, d.a), quantize(v, d.a));
  sample(OTHER, quantize(u, d.b), quantize(v, d.b));
  out[0] = out[0]  + (OTHER[0]  - out[0] ) * d.w;
  out[1] = out[1]  + (OTHER[1]  - out[1] ) * d.w;
  out[2] = out[2]  + (OTHER[2]  - out[2] ) * d.w;
}
