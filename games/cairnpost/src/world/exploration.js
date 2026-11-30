// How well each tile is known, as one number in [0, 1] per cell.
// This field is the only input the reveal reads.

import { SIGHT_CAP } from '../reveal/reveal.js';
                                         
import { cachedVisible,                 } from './sight.js';
import * as trig from '../core/trig.js';

                                   
                         
                          
                                
                                                                                                                                     
                                
 

export const createField = (width        , height        )                   => ({ width, height, values: new Float32Array(width * height), sightCache: null });

/** Exploration at a cell; anything outside the map is unknown. */
export function valueAt(field                  , x        , y        )         {
  if (x < 0 || y < 0 || x >= field.width || y >= field.height) return 0;
  return field.values[y * field.width + x] ;
}

function raiseTile(field                  , x        , y        , cx        , cy        , radius        , amount        , cap        )       {
  const d = trig.length(x + 0.5 - cx, y + 0.5 - cy);
  if (d >= radius) return;
  const i = y * field.width + x;
  const v = field.values[i] ;
  if (v >= cap) return;
  field.values[i] = Math.min(cap, v + amount * (1 - d / radius));
}

function raise(field                  , cx        , cy        , radius        , amount        , cap        )       {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(field.width - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(field.height - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) raiseTile(field, x, y, cx, cy, radius, amount, cap);
}

/** Seeing: raises tiles near the observer, strongest at the centre, never above the sight cap. */
export function observe(field                  , cx        , cy        , radius        , amount        , cap = SIGHT_CAP)       {
  raise(field, cx, cy, radius, amount, cap);
}

/**
 * Seeing with walls: like `observe`, with the same falloff and cap, but only tiles the observer's tile can see
 * (see `visibleTiles`) are raised. Walls that stop the view are raised too.
 */
export function observeSight(field                  , map          , cx        , cy        , radius        , amount        , cap = SIGHT_CAP)       {
  // Range is one tile past the radius because the observer stands somewhere inside its own tile.
  const cells = cachedVisible(field, map, Math.floor(cx), Math.floor(cy), Math.ceil(radius) + 1);
  for (const i of cells) raiseTile(field, i % field.width, Math.floor(i / field.width), cx, cy, radius, amount, cap);
}

/** Forget the cached visible set, for when tiles of the map change in place. */
export function invalidateSight(field                  )       {
  field.sightCache = null;
}

/** A deed (a lit beacon, later a capture or a finished task): raises tiles past the sight cap, up to 1. */
export function bloom(field                  , cx        , cy        , radius        , amount        )       {
  raise(field, cx, cy, radius, amount, 1);
}

/** Share of tiles at or above `threshold`. */
export function coverage(field                  , threshold        )         {
  let n = 0;
  for (const v of field.values) if (v >= threshold) n++;
  return n / field.values.length;
}
