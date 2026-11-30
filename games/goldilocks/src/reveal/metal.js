// The metallic stage: how polished ground catches light.
//
// `reveal()` says how much sheen a tile has (`metallic`, 0 below the Metallic stage); this
// module says where the highlight falls. Every view hands its result to `applyReveal` as `spec`.
// A highlight only ever adds light (`spec` is in [0, 1] and the blend adds `spec` squared), so
// metal never darkens one. The views call these functions only when `p.metallic > 0`, so
// nothing below the Metallic stage can be touched by them.
//
// Pure and deterministic: the result depends on the tile kind, the position, the state clock
// and (on the ground) the view direction. No randomness.

import { smoothstep } from '../core/math.js';

/** What this module needs to know of a tile kind (a `TileKind` fits): the reveal layer may not import the world. */
                            
                       
 

                               
                                                            
                                   
 

/** How much of the light each kind of ground takes: water and stone most, grass least. */
const MATERIAL_GAIN                                   = {
  water: 1,
  beacon: 0.9,
  rock: 0.85,
  path: 0.4,
  sand: 0.3,
  tree: 0.2,
  grass: 0.12,
  tallgrass: 0.1,
};
/** A kind this table does not know (a project's own tile) takes a middling sheen. */
export const DEFAULT_GAIN = 0.3;

/** How much sheen a tile kind takes, in [0, 1]. */
export const materialGain = (kind           )         => MATERIAL_GAIN[kind.key] ?? DEFAULT_GAIN;

/** Polished ground always holds a little light; the glint adds the rest. */
export const BASE = 0.15;

// A one-entry memo of the kind's gain: a view asks for the same kind thousands of times in a row.
let lastKind                       ;
let lastGain = 0;
function gainOf(kind           )         {
  if (kind !== lastKind) {
    lastKind = kind;
    lastGain = materialGain(kind);
  }
  return lastGain;
}

/** Seconds a glint takes to sweep once across the ground from above. */
export const SWEEP_SECONDS = 8;
/** Tiles per sweep wavelength is 1 / SWEEP_TILE_FREQ along the diagonal. */
export const SWEEP_TILE_FREQ = 0.12;
/** Half the band's width, as a fraction of the wavelength. */
export const SWEEP_HALF_WIDTH = 0.14;

// A one-entry memo of the sweep band for the last tile: the whole tile glints together.
let topKey = Number.NaN;
let topTime = Number.NaN;
let topBand = 0;
function sweepBand(tx        , ty        , time        )         {
  const key = tx * 65537 + ty;
  if (key === topKey && time === topTime) return topBand;
  const f = (tx + ty) * SWEEP_TILE_FREQ - time / SWEEP_SECONDS;
  const wrapped = f - Math.floor(f);
  topBand = 1 - smoothstep(0, SWEEP_HALF_WIDTH, Math.abs(wrapped - 0.5));
  topKey = key;
  topTime = time;
  return topBand;
}

/**
 * From above: the highlight for tile (tx, ty) of `kind`, in [0, 1].
 * A glint sweeps across the ground on a slow period (`SWEEP_SECONDS`), the same moment for every
 * pixel of a tile so tiles light in step, and the more a kind takes a sheen the brighter it is.
 * Reduced motion holds the clock at 0: the band stays where it was at the start.
 */
export function metalTop(kind           , tx        , ty        , time        , options               = {})         {
  const t = options.reducedMotion ? 0 : time;
  return gainOf(kind) * (BASE + (1 - BASE) * sweepBand(tx, ty, t));
}

/** The light: a low sun, `LIGHT_ELEVATION` radians above the horizon, towards `LIGHT_AZIMUTH`. */
const LIGHT_AZIMUTH = -0.9;
const LIGHT_ELEVATION = 0.25;
const LIGHT_X = Math.cos(LIGHT_AZIMUTH) * Math.cos(LIGHT_ELEVATION);
const LIGHT_Y = Math.sin(LIGHT_AZIMUTH) * Math.cos(LIGHT_ELEVATION);
const LIGHT_Z = Math.sin(LIGHT_ELEVATION);
/** Eye height above the ground, in tiles (half a wall: the horizon sits at mid-screen). */
const EYE = 0.5;

/**
 * On the ground: the highlight for ground of `kind` seen from the player, in [0, 1].
 * `dx`, `dy` are the vector from the player to the ground point, in tiles. The highlight is a
 * Blinn-style term: how closely the half-way direction between the light and the way back to the
 * eye lines up with straight up. It depends on the direction the ground is seen from, so turning
 * the camera moves it across the floor; it peaks where the sun is mirrored towards the eye.
 */
export function metalGround(kind           , dx        , dy        )         {
  const vLen = Math.sqrt(dx * dx + dy * dy + EYE * EYE);
  const hx = LIGHT_X - dx / vLen;
  const hy = LIGHT_Y - dy / vLen;
  const hz = LIGHT_Z + EYE / vLen;
  const cosNH = hz / Math.sqrt(hx * hx + hy * hy + hz * hz);
  const band = smoothstep(0.96, 0.998, cosNH);
  return gainOf(kind) * (BASE + (1 - BASE) * band);
}
