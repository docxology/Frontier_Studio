// The chase view: the world seen from a camera behind and above the player, looking the way
// they face, with the player in the lower middle of the frame. It is the third of the three
// views (Triple View, docs/TRIPLE_VIEW.md): top-down, chase, first person.
//
// It draws with the first-person column raycaster (`drawFromEye` in firstperson.ts), from an eye
// that is not the player's. So everything first person does, this does: walls, ground, sky and
// ceilings, heights, boards for entities with the same occlusion, and every colour through the
// reveal with the exploration of the tile it shows. Unexplored ground is coarse, misty and gray
// from here too, and the camera may look at ground the player has never seen.
//
// The camera is a pure function of the player's position and facing (`chaseCamera`). There is no
// camera state anywhere, so a live game and a replay draw the same picture for the same state.
// It sits `CHASE.back` tiles behind the player along their facing, `CHASE.height` tiles above the
// ground, with the horizon raised by `CHASE.pitch` of the frame height, which tips the view down so
// the player stands in the lower middle. A boom pulls it in toward the player when a wall, solid
// tile, step of ground or the map's edge lies behind them, and the eye height and pitch fade to
// first person's as it comes in, so a camera backed against a wall IS the first-person view.

import { smoothstep } from '../core/math.js';
                                            
import { eyeVisibleTiles } from '../world/sight.js';
                                                 
                                                   
import { spritesFor } from '../world/art.js';
import { HEIGHTS, levelAt, wallHeightAt } from '../world/heights.js';
import { inBounds, kindAt, solidAt,               } from '../world/map.js';
import {                   shownFacing } from './billboard.js';
                                    
import { figureSprite, walkFrame } from './figures.js';
import { drawFromEye } from './firstperson.js';
                                                    
import { lookedFrom } from './staging.js';
                                          

/** The constants of the chase camera. Every one is stated, with its reason, in docs/TRIPLE_VIEW.md. */
export const CHASE = {
  /** Tiles behind the player at full boom. The player's board is one tile tall, so at this distance it fills about half the frame's height. */
  back: 2.2,
  /** The eye's height above the ground at full boom, in tiles. Below the top of a one-tile wall (1), so a wall still hides what is behind it; above the player's own eye (HEIGHTS.eye, 0.5), so the camera looks over their shoulder. */
  height: 0.9,
  /** How far the horizon is raised, as a fraction of the frame's height, at full boom: the view tips down and the player stands in the lower middle. */
  pitch: 0.08,
  /** The gap the boom keeps from the first tile that stops it, in tiles. */
  margin: 0.3,
  /** Closer than this (tiles from the player) the player's figure is not drawn: the camera is in their shoulders. */
  hideFigure: 1,
  /**
   * From this distance out (tiles) the figure is drawn whole. Between `hideFigure` and here it is thinned, a share of its pixels
   * chosen by a fixed ordered pattern, so it grows into the picture instead of appearing in one step. Past it the figure's feet are
   * inside the frame at every height and tilt the camera takes, including the fixed ones (docs/TRIPLE_VIEW.md).
   */
  showFigure: 1.6,
  /** A board nearer the camera than this (tiles of depth) is thinned the same way (by the square of its depth over this, see `BoardOptions.fadeNear`), so one the camera is passing through fades out instead of filling the frame and vanishing. */
  fadeNear: 1.6,
  /** The sight set that decides which entities the view shows is the player's tile's, this many tiles out (beyond it the mist has long taken everything). */
  sightDepth: 24,
}         ;

/** What the camera reads of a state. A narrower type than GameState, so tests can give it just this. */
                             
                         
                                                                                      
                                                                                                                 
                                                                                                      
 

/** The presentation preferences the camera follows. Both keep the tilt and height fixed instead of fading them as the boom comes in. */
                               
                                   
                                  
 

/** Where the chase camera is for a state, and how the frame is set up from it. */
                              
                                                                                              
                    
                                                                             
                        
                                                                                                      
                         
                                                                                                         
                           
                                                                                                                                             
                               
 

/**
 * True when the camera may not be on this tile: outside the map, solid, a wall of any height, ground at another level than
 * `level`, or a tile an entity that blocks stands on (`blocked`, as cell indices). An entity that does not block is drawn
 * as a board the camera may pass, and fades out as it nears (`CHASE.fadeNear`).
 */
function stopsBoom(map          , x        , y        , level        , blocked                      )          {
  if (!inBounds(map, x, y)) return true;
  return solidAt(map, x, y) || kindAt(map, x, y).wall || wallHeightAt(map, x, y) > 0 || levelAt(map, x, y) !== level || blocked?.has(y * map.width + x) === true;
}

/**
 * The cells of the tiles that entities which block stand on, near enough to matter to a boom behind the player and in the
 * player's sight set: the camera answers only to what the view would show, so it never gives away an entity it does not draw.
 */
function blockedCells(state            )                                  {
  const { map, player, entities } = state;
  if (entities === undefined) return undefined;
  const near = CHASE.back + CHASE.margin + 1;
  let cells                         ;
  for (const e of entities) {
    if (!e.blocks || Math.abs(e.x - player.x) > near || Math.abs(e.y - player.y) > near) continue;
    const x = Math.floor(e.x);
    const y = Math.floor(e.y);
    if (!inBounds(map, x, y) || !chaseSight(state).has(y * map.width + x)) continue;
    (cells ??= new Set()).add(y * map.width + x);
  }
  return cells;
}

/**
 * How far behind (px, py) a boom along `angle + PI` runs before it enters a tile that stops it, in tiles, capped at
 * `limit`. An exact walk over the grid, so it is a continuous function of position and angle except where the line
 * crosses a tile corner.
 */
export function boomClearance(map          , px        , py        , angle        , limit        , blocked                      )         {
  const dx = -Math.cos(angle);
  const dy = -Math.sin(angle);
  const level = levelAt(map, Math.floor(px), Math.floor(py));
  let tx = Math.floor(px);
  let ty = Math.floor(py);
  const deltaX = Math.abs(1 / dx);
  const deltaY = Math.abs(1 / dy);
  const stepX = dx < 0 ? -1 : 1;
  const stepY = dy < 0 ? -1 : 1;
  let sideX = (dx < 0 ? px - tx : tx + 1 - px) * deltaX;
  let sideY = (dy < 0 ? py - ty : ty + 1 - py) * deltaY;
  for (;;) {
    const entering = Math.min(sideX, sideY);
    if (!(entering < limit)) return limit;
    if (sideX < sideY) {
      sideX += deltaX;
      tx += stepX;
    } else {
      sideY += deltaY;
      ty += stepY;
    }
    if (stopsBoom(map, tx, ty, level, blocked)) return entering;
  }
}

/** The lines the boom is measured along, as angles in radians either side of the facing: 33 lines, 0.05 apart, out to 0.8 (about 46 degrees). */
export const FAN                    = Array.from({ length: 33 }, (_, i) => (i - 16) * 0.05);

/** Tiles of allowance per radian away from the straight line behind the player: a stop on a line at angle `a` holds the camera to its distance plus `EASE_GAIN * |a|`. */
export const EASE_GAIN = 3;

/**
 * The clearance the camera is held to behind (px, py) when the player faces `angle`: the least, over the `FAN` of lines
 * around the straight one, of that line's clearance plus `EASE_GAIN` per radian it lies from the straight line. The
 * straight line itself is one of them with no allowance, so this never exceeds its clearance, and the camera still stops
 * short of the first tile on it. A wall beside the line holds the camera in only a little (the allowance grows with the
 * angle), and as the player turns a wall that swings across the boom is met gradually, over the width of the fan, instead
 * of all at once: the change of this value is at most about `EASE_GAIN` times the spacing of the fan whichever line meets
 * a tile corner. It is a function of the position and the facing alone, and it is the whole of the camera's easing.
 */
export function eased(map          , px        , py        , angle        , limit        , blocked                      )         {
  let least = limit;
  for (const offset of FAN) least = Math.min(least, boomClearance(map, px, py, angle + offset, limit, blocked) + EASE_GAIN * Math.abs(offset));
  return least;
}

/**
 * The chase camera for a state and a frame `frameHeight` rows tall. Pure: the same position and facing give the same camera.
 * The boom runs `CHASE.back` tiles behind the player, shortened to stop `CHASE.margin` short of the first tile that
 * stops it on the straight line behind them (a wall, a solid tile, a step of ground, the map's edge, or a tile an entity that blocks stands on), and short of the eased clearance of `eased` (never below 0, the player's own place). The height and the tilt are `CHASE.height` and `CHASE.pitch` at full
 * boom and fade smoothly to first person's (0.5 and none) as the boom shortens, unless `reducedMotion` or `fixedHorizon`
 * holds them fixed.
 */
export function chaseCamera(state            , options              , frameHeight        )              {
  const { map, player } = state;
  const back = Math.min(CHASE.back, Math.max(0, eased(map, player.x, player.y, player.angle, CHASE.back + CHASE.margin, blockedCells(state)) - CHASE.margin));
  const fixed = options.reducedMotion === true || options.fixedHorizon === true;
  const k = fixed ? 1 : smoothstep(0, 1, back / CHASE.back);
  const eye      = {
    x: player.x - Math.cos(player.angle) * back,
    y: player.y - Math.sin(player.angle) * back,
    angle: player.angle,
    height: HEIGHTS.eye + (CHASE.height - HEIGHTS.eye) * k,
  };
  const figureShare = Math.min(1, Math.max(0, (back - CHASE.hideFigure) / (CHASE.showFigure - CHASE.hideFigure)));
  return { eye, back, shift: -CHASE.pitch * frameHeight * k + 0, figure: figureShare > 0, figureShare };
}

// ---- Which entities the view shows ----

const SIGHT = new WeakMap                                                                               ();

/**
 * The tiles the player's own tile can see, as cell indices: what an eye anywhere in that tile could see. The chase view
 * shows an entity only when its tile is in this set, so it never shows something the player could not. Memoised per map
 * and tile on this side of the seam, so drawing never writes to the game state.
 */
export function chaseSight(state            )                      {
  const { map, player } = state;
  const x = Math.floor(player.x);
  const y = Math.floor(player.y);
  const hit = SIGHT.get(map);
  if (hit !== undefined && hit.x === x && hit.y === y && hit.depth === CHASE.sightDepth) return hit.cells;
  const cells = new Set(eyeVisibleTiles(map, x, y, CHASE.sightDepth));
  SIGHT.set(map, { x, y, depth: CHASE.sightDepth, cells });
  return cells;
}

/** The entities of a state the chase view shows: those on a tile in the player's sight set. */
export const chaseEntities = (state           )           => {
  // Only entities within the sight set's reach can be in it; with none near, the set is not computed at all.
  const { x, y } = state.player;
  const near = state.entities.filter(e => Math.abs(e.x - x) <= CHASE.sightDepth + 1 && Math.abs(e.y - y) <= CHASE.sightDepth + 1);
  if (near.length === 0) return [];
  const sight = chaseSight(state);
  return near.filter(e => sight.has(Math.floor(e.y) * state.map.width + Math.floor(e.x)));
};

// ---- The player's figure ----

const INK      = [0.08, 0.08, 0.08];
const CLOAK      = [0.2, 0.55, 0.62];
const SKIN      = [0.93, 0.82, 0.7];
const PAPER      = [1, 1, 1];
/** The marker's grid: it is drawn on 16 by 16 cells, a figure's own size. */
const CELLS = 16;

/**
 * The marker for the player when no art is bound: a hooded figure from behind, a head over a cloak that widens to the
 * hem, with a pale chevron on its back that points the way they face. Original shapes, drawn from distances to a circle
 * and a trapezoid, outlined in ink. `u` and `v` are the board's coordinates, v from the top.
 */
export function playerMarker(u        , v        )             {
  const cu = Math.floor(u * CELLS) + 0.5;
  const cv = Math.floor(v * CELLS) + 0.5;
  const head = Math.hypot(cu - 8, cv - 4.5) - 2.7;
  const half = 2.6 + (cv - 7) * 0.4;
  const body = Math.max(Math.abs(cu - 8) - half, cv - 15, 7 - cv);
  const d = Math.min(head, body);
  if (d > 1) return null;
  if (d > 0) return INK;
  if (head <= 0) return Math.hypot(cu - 8, cv - 4.5) > 1.9 ? CLOAK : SKIN;
  // The chevron: two strokes meeting at the top, on the back.
  const stroke = Math.abs(Math.abs(cu - 8) - (cv - 8.5) * 0.8);
  return cv >= 8.5 && cv <= 12.5 && stroke < 0.7 ? PAPER : CLOAK;
}

/** The entity the player's board stands as: at their place, facing the way they face. */
export const playerBoard = (state           , sprite        )         => ({ id: 'player', kind: 'player', x: state.player.x, y: state.player.y, facing: state.player.angle, blocks: false, sprite, interact: null });

/** The player as a board: the art's figure for the facing the camera sees, in its walk frame, or `playerMarker`. */
export function playerFigure(state           , share = 1)              {
  const art = spritesFor(state.map);
  const hero = art?.player === undefined ? undefined : art.sprites.get(art.player);
  const entity = playerBoard(state, art?.player ?? 'player');
  // The picture is chosen once per frame (the camera does not move while it is drawn), not once per texel.
  let shown                = null;
  return {
    entity,
    sharp: true,
    share,
    texel: (s, e, u, v, from) => {
      if (hero === undefined) return playerMarker(u, v);
      if (shown === null) {
        const facing = shownFacing(s, e, from);
        shown = figureSprite(hero, facing, walkFrame(s.player.walk ?? 0, hero.frames[facing].length));
      }
      const sprite = shown;
      const at = (Math.min(sprite.height - 1, Math.floor(v * sprite.height)) * sprite.width + Math.min(sprite.width - 1, Math.floor(u * sprite.width))) * 4;
      if (sprite.data[at + 3]  < 128) return null;
      return [sprite.data[at]  / 255, sprite.data[at + 1]  / 255, sprite.data[at + 2]  / 255];
    },
  };
}

// ---- The view ----

/** The options the chase view hands the raycaster: its own tilt replaces any horizon shift (there is no head bob in chase). */
export const chaseOptions = (options             , camera             )              => ({ ...options, horizonShift: camera.shift, fadeNear: CHASE.fadeNear });

/**
 * The chase view. A reference renderer like the other two: plain code, no state kept between frames. The world is the
 * first-person raycaster's, from the chase eye; entities are the ones in the player's sight set; the player is one more
 * board, in order of depth with them, drawn sharp.
 */
export const drawChase       = (state, frame, options = {}) => {
  const looked = lookedFrom(state); // a script may have turned the camera toward a place
  const camera = chaseCamera(looked, { reducedMotion: options.reducedMotion, fixedHorizon: options.fixedHorizon }, frame.height);
  const shown = { ...looked, entities: chaseEntities(state) };
  drawFromEye(shown, frame, chaseOptions(options, camera), camera.eye, camera.figure ? [playerFigure(state, camera.figureShare)] : undefined);
};
