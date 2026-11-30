// The switch between views, drawn as one move (P-05). Pure and headless. Any pair of the three views
// (top-down, chase, first person) has a move, in either direction.
//
// The simulation changes `state.view` in a single step and raises `view-changed`; nothing here touches it.
// The presentation notices the event, starts a Transition, advances it with presentation time (not
// simulation time, so a paused or stepped game still finishes it when driven with explicit dt) and,
// while it runs, draws `drawTransition` instead of the plain view.
//
// The look, going down (reversed coming up). From the overhead picture to either ground view: the overhead picture
// first turns until the player's facing points up the screen, then tilts toward the horizon (far rows squeeze up
// into it, near rows stretch down and the picture zooms in about the player), and over the last part cross-fades into
// the ground view's frame, so the facing on arrival is the facing from above. From the chase picture to first person:
// the chase picture zooms in about its horizon, as a camera moving up to the player's shoulders would, while the
// first-person frame fades in over it. Every pixel is taken from a frame the views drew (the sky above the horizon is
// the ground view's own), so the reveal's guarantees, unexplored ground gray among them, hold at every moment.
// Reduced motion is a plain cross-fade for every pair.

import { clamp } from '../core/math.js';
                                                                     
import { createFrame,                              } from './frame.js';
import { chaseCamera } from './chase.js';
import { drawingOf } from './views.js';
import { legacyMate, viewInfo } from '../sim/view.js';

/** How long the move takes, in presentation seconds. */
export const TRANSITION_SECONDS = 0.6;
/** How long the reduced-motion cross-fade takes. */
export const REDUCED_SECONDS = 0.2;

/**
 * The size each view draws at is its registered size (`viewInfo(view).size`). The transition renders each view into its
 * own scratch frame of that size and resamples into the host's frame, so a game that sets its own frame sizes
 * (`presentation.frames`) is moved between views at the registered size and scaled to its own.
 */

/** How near each view is to the player: the blend runs from the farther picture (0) to the nearer (1). */
const nearness = (view          )         => viewInfo(view).nearness;

/** A move in progress: `t` runs from 0 (still the `from` view) to 1 (the `to` view). */
                             
                          
                        
                     
                                                                      
                            
 

/** The view a switch to `to` came from when the event does not say: the pair there were before there were three. */
const assumedFrom = (to          )           => legacyMate(to);
const smooth = (x        )         => {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
};
const EPSILON = 1e-9;

/**
 * Start or redirect a move toward `to`, from `from` when the event says where the view was. A move already heading
 * there is left alone. A move heading back to where it started is reversed from where it stands, so the picture does
 * not jump: the blend position is the same before and after, and the move back takes the time it needs to cover what
 * is left. A move toward a third view starts a new move from the view the old one was heading for: the old move is
 * finished at once, so the picture jumps to that view before the new move begins.
 */
export function retarget(current                   , to          , reduced         , from           )                    {
  if (!current) return { from: from ?? assumedFrom(to), to, t: 0, reduced };
  if (current.to === to) return current;
  if (current.from !== to) return { from: current.to, to, t: 0, reduced };
  const t = 1 - current.t;
  return t >= 1 - EPSILON ? null : { from: current.to, to, t, reduced: current.reduced };
}

/** Move a transition forward by `dt` presentation seconds; null once it has finished. */
export function advanceTransition(tr            , dt        )                    {
  const t = tr.t + Math.max(0, dt) / (tr.reduced ? REDUCED_SECONDS : TRANSITION_SECONDS);
  return t >= 1 - EPSILON ? null : { ...tr, t };
}

/** Where the presentation keeps its transition. Hosts make one and call `observe`, `advance` and `active`. */
                                       
                                       
                              
                                                                                                                          
                                                                     
                                         
                            
 

export function createTransitionController()                       {
  let current                    = null;
  const seen = new WeakSet        ();
  return {
    active: () => current,
    observe(events, reducedMotion) {
      for (const event of events) {
        if (event.type !== 'view-changed' || seen.has(event)) continue;
        seen.add(event);
        current = retarget(current, event.view, reducedMotion, event.from);
      }
    },
    advance(dt) {
      if (current) current = advanceTransition(current, dt);
    },
  };
}

/** The blend position: 0 is the farther view's picture, 1 the nearer's (top-down, chase, first person, far to near). Eased, and symmetric so a reversal is seamless. */
export function blendOf(tr            )         {
  const p = tr.reduced ? clamp(tr.t, 0, 1) : smooth(tr.t);
  return nearness(tr.to) > nearness(tr.from) ? p : 1 - p;
}

/** The three overlapping stages of the move at blend `s`: turn the picture, tilt it, fade into the other view. */
export function stages(s        )                                                                          {
  return { turn: smooth(s / 0.4), tilt: smooth((s - 0.15) / 0.6), fade: smooth((s - 0.6) / 0.4) };
}

/** The angle to turn the overhead picture through so the facing `angle` (world radians) points up the screen. */
export function facingRotation(angle        )         {
  const turn = -Math.PI / 2 - angle;
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** Nearest-neighbour copy of `src` into `dst`, whatever their sizes. */
export function resample(src       , dst       )        {
  const cols = columnsFor(src.width, dst.width);
  for (let y = 0; y < dst.height; y++) {
    const row = Math.floor(((y + 0.5) * src.height) / dst.height) * src.width;
    for (let x = 0; x < dst.width; x++) {
      const i = (row + cols[x] ) * 4;
      const o = (y * dst.width + x) * 4;
      dst.data[o] = src.data[i] ;
      dst.data[o + 1] = src.data[i + 1] ;
      dst.data[o + 2] = src.data[i + 2] ;
      dst.data[o + 3] = 255;
    }
  }
  return dst;
}

const columnsFor = (from        , to        )             => {
  const cols = new Int32Array(to);
  for (let x = 0; x < to; x++) cols[x] = Math.floor(((x + 0.5) * from) / to);
  return cols;
};

// Scratch frames, one per view, made once.
const scratch                                   = {};
const scratchOf = (mode          )        => (scratch[mode] ??= createFrame(viewInfo(mode).size.width, viewInfo(mode).size.height));
const depths                                          = {};

const drawScratch = (state           , mode          , options             )        => {
  const frame = scratchOf(mode);
  const drawing = drawingOf(mode);
  const wallDepth = drawing.standsUp === true ? (depths[mode] ??= new Float32Array(frame.width)) : undefined;
  drawing.draw(state, frame, { reducedMotion: options.reducedMotion, wallDepth, fixedHorizon: options.fixedHorizon });
  return frame;
};

/** The two views a move runs between, the farther first. */
const endsOf = (tr            )                                           => (nearness(tr.from) < nearness(tr.to) ? [tr.from, tr.to] : [tr.to, tr.from]);

/** Draw the move at `tr` into `frame`, which is the size of the destination view's frame. */
export function drawTransition(state           , frame       , tr            , options              = {})       {
  const s = blendOf(tr);
  const [far, near] = endsOf(tr);
  if (s <= 0 || s >= 1) {
    resample(drawScratch(state, s <= 0 ? far : near, options), frame);
    return;
  }
  const a = drawScratch(state, far, options);
  const b = drawScratch(state, near, options);
  const farFamily = viewInfo(far).family;
  const nearFamily = viewInfo(near).family;
  // A move has a geometry only between the families it knows (a map to a ground view, a chase to eyes); any other pair cross-fades.
  if (tr.reduced) crossFade(frame, a, b, s);
  else if (farFamily === 'map' && (nearFamily === 'behind' || nearFamily === 'eyes')) tilt(frame, a, b, s, facingRotation(state.player.angle), nearFamily === 'behind' ? chaseHorizon(state, options, b.height) : 0.5);
  else if (farFamily === 'behind' && nearFamily === 'eyes') dolly(frame, a, b, s, chaseHorizon(state, options, a.height));
  else crossFade(frame, a, b, s);
}

/** Where the chase picture's horizon lies, as a fraction of its height. */
const chaseHorizon = (state           , options             , height        )         => 0.5 + chaseCamera(state, { reducedMotion: options.reducedMotion, fixedHorizon: options.fixedHorizon }, height).shift / height;

function crossFade(out       , td       , fp       , s        )       {
  const tc = columnsFor(td.width, out.width);
  const fc = columnsFor(fp.width, out.width);
  for (let y = 0; y < out.height; y++) {
    const trow = Math.floor(((y + 0.5) * td.height) / out.height) * td.width;
    const frow = Math.floor(((y + 0.5) * fp.height) / out.height) * fp.width;
    for (let x = 0; x < out.width; x++) {
      const i = (trow + tc[x] ) * 4;
      const j = (frow + fc[x] ) * 4;
      const o = (y * out.width + x) * 4;
      for (let c = 0; c < 3; c++) out.data[o + c] = Math.round(td.data[i + c]  + (fp.data[j + c]  - td.data[i + c] ) * s);
      out.data[o + 3] = 255;
    }
  }
}

/** The move itself: a per-row table (where each output row reads in the picture, how far it is zoomed) and a rotation, no trigonometry per pixel. */
function tilt(out       , td       , fp       , s        , facing        , endHorizon        )       {
  const { turn, tilt: k, fade } = stages(s);
  const { width: W, height: H } = out;
  const SW = td.width;
  const SH = td.height;
  const phi = facing * turn;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const zoom = 1 + 0.35 * turn;
  const horizon = endHorizon * k;
  const gamma = 1 + 1.5 * k;
  const fpCols = columnsFor(fp.width, W);
  const xs = new Float32Array(W);
  for (let x = 0; x < W; x++) xs[x] = ((x + 0.5) / W - 0.5) * SW;
  for (let y = 0; y < H; y++) {
    const yc = (y + 0.5) / H;
    const fpRow = Math.floor((yc * fp.height)) * fp.width;
    const sky = yc < horizon;
    // u runs from 0 at the horizon to 1 at the bottom; v is the same place in the picture, 0 far, 1 near.
    const u = sky ? 0 : (yc - horizon) / (1 - horizon);
    const v = 1 - Math.pow(1 - u, gamma);
    const yp = ((v - 0.5) * SH) / zoom;
    const inv = 1 / (zoom * (1 + k * (0.1 + 1.6 * u * Math.sqrt(u))));
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const j = (fpRow + fpCols[x] ) * 4;
      out.data[o + 3] = 255;
      if (sky) {
        out.data[o] = fp.data[j] ;
        out.data[o + 1] = fp.data[j + 1] ;
        out.data[o + 2] = fp.data[j + 2] ;
        continue;
      }
      const xp = xs[x]  * inv;
      const sx = cos * xp + sin * yp;
      const sy = -sin * xp + cos * yp;
      const ix = clamp(Math.floor(SW / 2 + sx), 0, SW - 1);
      const iy = clamp(Math.floor(SH / 2 + sy), 0, SH - 1);
      const i = (iy * SW + ix) * 4;
      for (let c = 0; c < 3; c++) out.data[o + c] = td.data[i + c]  + (fp.data[j + c]  - td.data[i + c] ) * fade;
    }
  }
}

/**
 * Chase to first person (and back): the chase picture zooms in about its horizon, as a camera closing on the player's
 * shoulders would, and the first-person frame fades in over it. At the ends it is exactly one frame or the other.
 */
function dolly(out       , chase       , fp       , s        , horizon        )       {
  const { width: W, height: H } = out;
  const zoom = 1 + 0.6 * smooth(s);
  const fade = smooth((s - 0.35) / 0.65);
  const vx = W / 2;
  const vy = horizon * H;
  const cc = new Int32Array(W);
  const fc = columnsFor(fp.width, W);
  for (let x = 0; x < W; x++) cc[x] = clamp(Math.floor(((vx + (x + 0.5 - vx) / zoom) * chase.width) / W), 0, chase.width - 1);
  for (let y = 0; y < H; y++) {
    const crow = clamp(Math.floor(((vy + (y + 0.5 - vy) / zoom) * chase.height) / H), 0, chase.height - 1) * chase.width;
    const frow = Math.floor(((y + 0.5) * fp.height) / H) * fp.width;
    for (let x = 0; x < W; x++) {
      const i = (crow + cc[x] ) * 4;
      const j = (frow + fc[x] ) * 4;
      const o = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) out.data[o + c] = chase.data[i + c]  + (fp.data[j + c]  - chase.data[i + c] ) * fade;
      out.data[o + 3] = 255;
    }
  }
}
