// Procedural stand-ins for tile art, shared by all three views so they can never
// disagree about what a tile looks like. Authored tilesets replace this.

                                            
import { hash } from '../core/rng.js';
import { artFor } from '../world/art.js';
                                                  
import { sampleArtInto } from './atlas.js';

/**
 * Full colour of a tile at (u, v) in [0, 1) across its face. Callers quantize
 * u and v first, so a coarse reveal stage samples a coarse picture.
 * (tx, ty) is the cell, so neighbouring tiles differ. `face` is true for the standing face of a
 * wall in first person. A kind with drawn art (src/world/art.ts) is sampled from its atlas;
 * every other kind gets the procedural texture below.
 */
export function tileColor(kind          , u        , v        , tx        , ty        , face = false)      {
  const out                           = [0, 0, 0];
  tileColorInto(out, kind, u, v, tx, ty, face);
  return out;
}

const mixInto = (out                         , a     , b     , t        )       => {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
};
const copyInto = (out                         , a     )       => {
  out[0] = a[0];
  out[1] = a[1];
  out[2] = a[2];
};
const TREE_DARK      = [0.06, 0.2, 0.1];
const BEACON_PATH      = [0.78, 0.66, 0.44];

/**
 * `tileColor` without allocation: the colour goes into `out`. `tileColor` is a wrapper around
 * this function, so there is one picture of every tile; the per-kind arithmetic is the reference
 * for what the views draw and must not be reordered (golden frames compare bytes).
 */
export function tileColorInto(out                         , kind          , u        , v        , tx        , ty        , face = false)       {
  const art = artFor(kind);
  if (art) {
    sampleArtInto(out, art, kind, u, v, tx, ty, face);
    return;
  }
  const n = hash(Math.floor(u * 16), Math.floor(v * 16), tx, ty);
  switch (kind.key) {
    case 'tree': {
      const r = Math.hypot(u - 0.5, v - 0.5);
      if (r < 0.18) copyInto(out, kind.accent);
      else mixInto(out, kind.color, TREE_DARK, r < 0.46 ? n * 0.5 : 0.85);
      return;
    }
    case 'water':
      mixInto(out, kind.color, kind.accent, 0.5 + 0.5 * Math.sin((v * 3 + u + tx * 0.7) * 6.283) > 0.82 ? 0.8 : n * 0.15);
      return;
    case 'beacon': {
      const r = Math.hypot(u - 0.5, v - 0.5);
      if (r < 0.2) copyInto(out, kind.accent);
      else if (r < 0.4) copyInto(out, kind.color);
      else mixInto(out, BEACON_PATH, kind.color, n * 0.2);
      return;
    }
    case 'tallgrass':
      mixInto(out, kind.color, kind.accent, Math.floor(u * 8) % 2 === 0 ? n : n * 0.3);
      return;
    default:
      mixInto(out, kind.color, kind.accent, n * n);
  }
}
