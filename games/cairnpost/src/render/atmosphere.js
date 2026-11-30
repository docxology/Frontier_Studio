// What fills first person where there is no wall: the distance veil, the sky of the
// region the player stands in, and the ceiling over a roofed tile. All colours here are
// full colour; the caller sends them through the reveal.

                                            
import { lerp, smoothstep } from '../core/math.js';
import { mistExtra,                  } from '../reveal/mist.js';
import { withPalette } from '../reveal/order.js';
import { applyRevealInto, quantize, reveal } from '../reveal/reveal.js';
                                                 
import { valueAt } from '../world/exploration.js';
import { kindAt, regionAt,                         } from '../world/map.js';
import { tileColorInto } from './textures.js';

/** Distance veil. Known ground stays clearer at range than unknown ground. */
export const haze = (distance        , e        )         => hazeRampAt(distance) * lerp(0.9, 0.3, e);

/** The distance half of `haze`, which a view can compute once per row of ground. */
export const hazeRampAt = (distance        )         => smoothstep(3, 16, distance);

/** The sky of a region that names none. */
export const DEFAULT_SKY      = { top: [0.3, 0.55, 0.92], horizon: [0.72, 0.86, 0.98] };

/** The sky over the tile at (x, y): its region's own, else the default gradient. */
export const skyAt = (map          , x        , y        )      => regionAt(map, x, y).sky ?? DEFAULT_SKY;

/** Sky colour at `t`, 0 at the top of the view and 1 at the horizon. */
export const skyColor = (sky     , t        )      => [lerp(sky.top[0], sky.horizon[0], t), lerp(sky.top[1], sky.horizon[1], t), lerp(sky.top[2], sky.horizon[2], t)];

/** True when any tile kind of the map has a roof, so the view looks for ceilings at all. */
export const hasRoofs = (map          )          => map.kinds !== undefined && map.kinds.some(k => k.roofed === true);

/** The ceiling is a darker copy of the roofed kind's own picture (its atlas cell when it has one). */
const CEILING_SHADE = 0.62;

/**
 * The ceiling pixel on the ray (rayX, rayY) that meets the ceiling plane at `rowDist` tiles
 * (the ceiling is as high as the walls) from `from`, which is the player unless a camera elsewhere is drawing, or null when the tile there has no roof and the sky
 * shows. Goes through the reveal with the exploration of the tile above.
 */
export function ceilingPixel(state           , rayX        , rayY        , rowDist        , options             , from                                             = state.player)             {
  const { map, field, time, tuning } = state;
  const player = from;
  const fx = player.x + rowDist * rayX;
  const fy = player.y + rowDist * rayY;
  const tx = Math.floor(fx);
  const ty = Math.floor(fy);
  const kind = kindAt(map, tx, ty);
  if (kind.roofed !== true) return null;
  const e = valueAt(field, tx, ty);
  const p = withPalette(reveal(e, tuning), regionAt(map, tx, ty));
  tileColorInto(SRC, kind, quantize(fx - tx, p.texels), quantize(fy - ty, p.texels), tx, ty);
  const out                           = [0, 0, 0];
  applyRevealInto(out, SRC[0]  * CEILING_SHADE, SRC[1]  * CEILING_SHADE, SRC[2]  * CEILING_SHADE, p, regionAt(map, tx, ty).hue, 0, haze(rowDist, e) + mistExtra(p, fx, fy, time, options, rowDist, 0));
  return out;
}

const SRC = new Float64Array(3);
