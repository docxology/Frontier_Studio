// Mist that moves: drifting layered noise that modulates how much of the existing
// mist is applied. It never adds mist where the reveal says the air is clear, and it
// never changes colour, only how far the colour is mixed toward the (gray) mist colour,
// so every invariant in docs/REVEAL.md holds. Every view calls the same function.

import { clamp, lerp, smoothstep } from '../core/math.js';
import { hash } from '../core/rng.js';
                                                

                              
                                                                         
                                   
 

/** Noise layers: scale in tiles, drift velocity in tiles per second, weight. */
export const MIST_LAYERS = [
  { scale: 0.35, vx: 0.18, vy: 0.07, weight: 0.55, seed: 11 },
  { scale: 0.9, vx: -0.12, vy: 0.2, weight: 0.3, seed: 29 },
  { scale: 2.3, vx: 0.3, vy: -0.16, weight: 0.15, seed: 47 },
]         ;

/** The four corner values of the lattice cell a layer last read, so the many pixels of one cell hash its corners once. */
                
             
             
              
              
              
              
 
const CELLS         = MIST_LAYERS.map(() => ({ ix: Number.NaN, iy: Number.NaN, h00: 0, h10: 0, h01: 0, h11: 0 }));

function valueNoise(x        , y        , seed        , cell      )         {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  if (cell.ix !== ix || cell.iy !== iy) {
    cell.ix = ix;
    cell.iy = iy;
    cell.h00 = hash(ix, iy, seed);
    cell.h10 = hash(ix + 1, iy, seed);
    cell.h01 = hash(ix, iy + 1, seed);
    cell.h11 = hash(ix + 1, iy + 1, seed);
  }
  const top = lerp(cell.h00, cell.h10, sx);
  const bottom = lerp(cell.h01, cell.h11, sx);
  return lerp(top, bottom, sy);
}

/** Layered drifting noise in [0, 1] at a world position and time. */
export function mistNoise(wx        , wy        , time        , options              = {})         {
  const t = options.reducedMotion ? 0 : time;
  let n = 0;
  for (let i = 0; i < MIST_LAYERS.length; i++) {
    const l = MIST_LAYERS[i] ;
    n += l.weight * valueNoise((wx + l.vx * t) * l.scale, (wy + l.vy * t) * l.scale, l.seed, CELLS[i] );
  }
  return clamp(n, 0, 1);
}

/**
 * The extra mist to hand to `applyReveal`, from the tile's reveal and a world position.
 * It is proportional to `p.mist`, so a clear tile gets exactly 0.
 * `distance` and `floor` are for ground seen in perspective: `distance` is how far away the
 * point is in tiles, `floor` is 1 at floor level and 0 up in the air (default 0 for flat views).
 * The noise swings the veil around its mean (zero on average), thicker with distance and near the floor.
 */
export function mistExtra(p              , wx        , wy        , time        , options              = {}, distance = 0, floor = 0)         {
  if (p.mist <= 0) return 0;
  return mistExtraWith(p, wx, wy, time, options, mistBody(distance, floor));
}

/** The part of `mistExtra` that depends only on distance and floor, so a view can compute it once per row. */
export const mistBody = (distance        , floor        )         => 1 + 0.6 * smoothstep(2, 14, distance) + 0.4 * floor;

/** `mistExtra` with `body = mistBody(distance, floor)` already in hand; `mistExtra` calls this, so they cannot differ. */
export function mistExtraWith(p              , wx        , wy        , time        , options             , body        )         {
  if (p.mist <= 0) return 0;
  const swing = (mistNoise(wx, wy, time, options) - 0.5) * 0.7 * body;
  return p.mist * swing;
}
