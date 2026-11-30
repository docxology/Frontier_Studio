// Smooth exploration for the views. The field stores one value per tile and the simulation never
// sees anything else; this module only changes how a view READS it. Between tile centres the value
// is interpolated, so mist, saturation and hue fade across a tile edge instead of stepping. Texels
// are not smoothed: they stay per tile, so blocks stay aligned to the grid.

import {                                       DEFAULT_TUNING, reveal } from '../reveal/reveal.js';
import {                        valueAt } from '../world/exploration.js';

/** The stored value at a cell, with cells off the map edge standing in for their nearest cell on the map. */
const edgeValue = (field                  , x        , y        )         => valueAt(field, Math.min(field.width - 1, Math.max(0, x)), Math.min(field.height - 1, Math.max(0, y)));

/**
 * Exploration at a world position, interpolated bilinearly between the centres of the four
 * nearest tiles. At a tile centre it is exactly the stored value, and it is continuous everywhere
 * inside the map; at the map's edge the nearest tile continues outward, so the border does not
 * fade. Positions off the map read as unknown, as `valueAt` says.
 */
export function sampleField(field                  , x        , y        )         {
  if (x < 0 || y < 0 || x >= field.width || y >= field.height) return valueAt(field, Math.floor(x), Math.floor(y));
  const gx = x - 0.5;
  const gy = y - 0.5;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const v = field.values;
  const w = field.width;
  const xa = x0 < 0 ? 0 : x0;
  const xb = x0 + 1 >= w ? w - 1 : x0 + 1;
  const ya = (y0 < 0 ? 0 : y0) * w;
  const yb = (y0 + 1 >= field.height ? field.height - 1 : y0 + 1) * w;
  const a = v[ya + xa] ;
  const b = v[ya + xb] ;
  const c = v[yb + xa] ;
  const d = v[yb + xb] ;
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy;
}

/** True when sampling anywhere in the tile gives the tile's own value: its eight neighbours (edge-extended) hold the same value, or the tile is off the map. */
export function flatAround(field                  , tx        , ty        )          {
  if (tx < 0 || ty < 0 || tx >= field.width || ty >= field.height) return true;
  const v = valueAt(field, tx, ty);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (edgeValue(field, tx + dx, ty + dy) !== v) return false;
  return true;
}

const LEVELS = 1024;
/** Texel counts a reveal gives (2, 4, 8, 16) take a slot each in the per-level table; any other count falls back to a map. */
const SLOTS = 4;

/**
 * Reveal parameters for a sampled exploration value, with the texel count of the tile the pixel is in.
 * The value is rounded to 1/1024 so a frame reuses a few thousand parameter objects instead of
 * making one per pixel; callers must not change what it returns. `lookup` is the view's own reveal
 * lookup (thinned mist and all), so a smoothed pixel is revealed exactly as a tile of that value would be.
 *
 * The parameters of one (level, texel count) pair are built once and found again by index, not by
 * hashing: a ragged edge asks for a new level at nearly every pixel, so the lookup is on the hot path.
 */
export function smoothReveal(tuning               = DEFAULT_TUNING, lookup                              = e => reveal(e, tuning))                                                  {
  const table                               = new Array((LEVELS + 1) * SLOTS);
  const other = new Map                      ();
  return (e, tile) => {
    const level = Math.round(Math.min(1, Math.max(0, e)) * LEVELS);
    const texels = tile.texels;
    const slot = texels === 2 ? 0 : texels === 4 ? 1 : texels === 8 ? 2 : texels === 16 ? 3 : -1;
    if (slot >= 0) {
      const at = level * SLOTS + slot;
      let p = table[at];
      if (p === undefined) table[at] = p = { ...lookup(level / LEVELS), texels };
      return p;
    }
    const key = level * 1024 + texels;
    let p = other.get(key);
    if (p === undefined) other.set(key, (p = { ...lookup(level / LEVELS), texels }));
    return p;
  };
}
