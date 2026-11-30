// Comfort for the views that stand on the ground, first person and chase: field of view, turn speed, head bob and a
// fixed horizon. Head bob is first person only (the chase camera does not bob). In the chase view a fixed horizon (or
// reduced motion) keeps the camera's height and tilt where they are instead of fading them as the boom shortens.
// These are presentation settings (src/settings/store.ts). They never enter the simulation state, the
// digest or a save; the view reads them through its options, and the defaults leave the picture as it was.

                                              
import { viewInfo } from '../sim/view.js';
                                              

/** Half the horizontal field of view as a camera plane length. Keep equal to PLANE in firstperson.ts (a test checks it). */
export const DEFAULT_PLANE = 0.66;
/** The field of view, in degrees, that DEFAULT_PLANE gives (about 66.8). Choosing exactly this keeps the original picture. */
export const DEFAULT_FOV = (2 * Math.atan(DEFAULT_PLANE) * 180) / Math.PI;
export const FOV_MIN = 50;
export const FOV_MAX = 100;
export const TURN_MIN = 0.25;
export const TURN_MAX = 2;
/** Head bob lifts and drops the horizon by this fraction of the frame height at most. */
export const BOB_HEIGHT = 0.012;
/** Radians of bob phase per tile walked. */
const BOB_RATE = 2.2;

/** The comfort settings. `fixedHorizon` wins over `headBob`. */
                          
                                             
                       
                                                                                                      
                             
                            
                                 
 

export const DEFAULT_COMFORT          = { fov: DEFAULT_FOV, turnSpeed: 1, headBob: false, fixedHorizon: false };

const clampTo = (n        , lo        , hi        , fallback        )         => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback);

export const clampFov = (n        )         => clampTo(n, FOV_MIN, FOV_MAX, DEFAULT_FOV);
export const clampTurnSpeed = (n        )         => clampTo(n, TURN_MIN, TURN_MAX, 1);

/** The camera plane length for a field of view in degrees. The default field of view gives exactly DEFAULT_PLANE. */
export function planeForFov(fov        )         {
  const f = clampFov(fov);
  return Math.abs(f - DEFAULT_FOV) < 1e-9 ? DEFAULT_PLANE : Math.tan((f * Math.PI) / 360);
}

/** Rows the horizon moves down (negative: up) after `walk` tiles of walking, in a frame `height` rows tall. */
export function headBobShift(walk        , height        )         {
  return Math.sin(walk * BOB_RATE) * BOB_HEIGHT * height;
}

/** Rows the horizon moves down when the player looks up by `pitch` radians (negative: up when looking down), in a frame `height` rows tall: the picture is `height` rows to a tile at a distance of one tile. */
export const pitchShift = (pitch                    , height        )         => (pitch === undefined || pitch === 0 ? 0 : Math.tan(pitch) * height);

/** What a first-person view must be told for these settings: nothing at the defaults. */
export function comfortPlane(c         )                     {
  const plane = planeForFov(c.fov);
  return plane === DEFAULT_PLANE ? undefined : plane;
}

export function comfortShift(c         , walk                    , height        )         {
  return c.headBob && !c.fixedHorizon ? headBobShift(walk ?? 0, height) : 0;
}

/**
 * The view options for one frame: the motion preference always, and the comfort values in the ground views, when they
 * differ from the defaults. First person gets the field of view and the head bob; chase gets the field of view and the
 * fixed horizon (as `fixedHorizon`, only when set), and never a bob.
 */
export function comfortViewOptions(given                                                        , state                                                                                                 , frame                             )              {
  const c          = { ...DEFAULT_COMFORT, ...given };
  const options                                                                                            = { reducedMotion: given.reducedMotion };
  const family = viewInfo(state.view).family;
  if (family !== 'eyes' && family !== 'behind') return options;
  const plane = comfortPlane(c);
  if (plane !== undefined) options.plane = plane;
  if (family === 'behind') {
    if (c.fixedHorizon) options.fixedHorizon = true;
    return options;
  }
  // Looking up or down moves the horizon too (P-03); the fixed-horizon setting holds it still.
  const shift = comfortShift(c, state.player.walk, frame.height) + (c.fixedHorizon ? 0 : pitchShift(state.player.pitch, frame.height));
  if (shift !== 0) options.horizonShift = shift;
  return options;
}

/** The player's intent with its turning (keys, pad and mouse look) scaled by the turn speed. The same object at speed 1. */
export function scaleTurn(intent        , c                                     )         {
  const k = clampTurnSpeed(c.turnSpeed ?? 1);
  if (k === 1) return intent;
  return { ...intent, turn: intent.turn * k, look: (intent.look ?? 0) * k, ...(intent.pitch === undefined ? {} : { pitch: intent.pitch * k }) };
}
