// Heights: how tall a wall stands and how high the ground lies (backlog W-09).
//
// Two optional layers on a map (`WorldMap.heights`, `WorldMap.levels`). A map without them behaves
// exactly as before: every wall kind stands one tile tall, every other tile is flat, and every
// function here takes the old answer on its first line.
//
//  - Wall height, per cell, in quarter tiles. 0 follows the tile kind (a wall kind is one tile tall,
//    anything else has no wall); 1 and up is a wall of that many quarters. A low fence is a blocked
//    cell of height 2, a tall tree a wall cell of height 8.
//  - Ground level, per cell, in steps of half a tile. The base is 0.
//
// Sight: a tile stops the view when its top lies above the observer's eye, which is half a tile above
// the ground the observer stands on. A fence of half a tile is seen over; a wall one tile tall is not,
// unless the observer stands a step higher; a rise of two steps is a cliff and stops the view too.
//
// Walking: a step up by `maxRise` levels (one, half a tile) is allowed, so stairs and ledges need no
// warp; a rise of two or more is a cliff and is refused. A step down by up to `maxDrop` levels is
// allowed (a ledge can be jumped); a longer drop is a cliff and is refused.
// Whether a tile is blocked at all stays `solidAt`: height does not make a tile solid.

import { inBounds, kindAt,               } from './map.js';

export const HEIGHTS = {
  /** A wall height of 1 is this many tiles. */
  quarter: 0.25,
  /** One ground level, in tiles. */
  step: 0.5,
  /** The eye above the ground it stands on, in tiles; first person draws a one-tile wall as the eye sees it. */
  eye: 0.5,
  /** The most levels a walker can step down. */
  maxDrop: 2,
  /** The most levels a walker can step up: one level is a stair or a ledge, two is a cliff. */
  maxRise: 1,
  /** The highest wall height a map file may give, in quarters (ten tiles). */
  maxWall: 40,
  /** The highest ground level a map file may give. */
  maxLevel: 8,
}         ;

/** Whether the map carries either layer. */
export const hasHeights = (map          )          => map.heights !== undefined || map.levels !== undefined;

/** The ground level of a cell; outside the map is the base. */
export const levelAt = (map          , x        , y        )         => (map.levels !== undefined && inBounds(map, x, y) ? map.levels[y * map.width + x]  : 0);

/** The ground height of a cell, in tiles. */
export const groundZ = (map          , x        , y        )         => levelAt(map, x, y) * HEIGHTS.step;

/** How tall the wall on a cell stands above its ground, in tiles: 0 when there is none. */
export function wallHeightAt(map          , x        , y        )         {
  const v = map.heights !== undefined && inBounds(map, x, y) ? map.heights[y * map.width + x]  : 0;
  return v > 0 ? v * HEIGHTS.quarter : kindAt(map, x, y).wall ? 1 : 0;
}

/** The top of a cell, in tiles above the base: its ground plus its wall. */
export const topZ = (map          , x        , y        )         => groundZ(map, x, y) + wallHeightAt(map, x, y);

/** The height of the eye of someone standing on a tile, in tiles above the base. */
export const eyeZ = (map          , x        , y        )         => groundZ(map, x, y) + HEIGHTS.eye;

/** Whether a tile stops the view of an eye at height `eye`. Maps without heights: exactly the wall kinds. */
export function stopsSight(map          , x        , y        , eye        )          {
  if (!hasHeights(map)) return kindAt(map, x, y).wall;
  return !inBounds(map, x, y) || topZ(map, x, y) > eye;
}

/** Whether a walker on the tile containing (fx, fy) may step onto the tile containing (tx, ty). Solidity is not asked here. */
export function canStepTo(map          , fx        , fy        , tx        , ty        )          {
  if (map.levels === undefined) return true;
  const drop = levelAt(map, Math.floor(fx), Math.floor(fy)) - levelAt(map, Math.floor(tx), Math.floor(ty));
  return drop >= -HEIGHTS.maxRise && drop <= HEIGHTS.maxDrop;
}

/** What a ray of the first-person view meets, in tiles relative to the eye (up is positive). */
                       
                       
                          
 

/** The most low obstacles one ray remembers: a ray crosses at most this many tiles (`MAX_STEPS` in src/render/firstperson.ts). */
export const MAX_LOWS = 64;

/**
 * Per-column state for first person: feed it each tile a ray enters, nearest first. It says when the
 * ray stops, and remembers every low obstacle passed on the way (one the eye sees over), nearest first,
 * which the view draws as strips in front of what lies beyond, the farthest first so that a nearer one
 * covers what it hides and a taller one behind a lower one shows above it.
 */
                             
                                    
                
                                                                       
                                                                   
                                                                 
                   
                                                                                                                                              
                                  
                             
                             
                                
                                                                  
                  
               
               
                  
                                                                                                                                    
                                   
 

export function createRayHeights(map          , px        , py        , eyeHeight         )             {
  const tx = Math.floor(px);
  const ty = Math.floor(py);
  const eye = eyeHeight === undefined ? eyeZ(map, tx, ty) : groundZ(map, tx, ty) + eyeHeight;
  const base = groundZ(map, tx, ty);
  const r             = {
    lowCount: 0,
    lowDists: new Float64Array(MAX_LOWS),
    lowXs: new Int16Array(MAX_LOWS),
    lowYs: new Int16Array(MAX_LOWS),
    lowSides: new Uint8Array(MAX_LOWS),
    lowDist: Infinity,
    lowX: 0,
    lowY: 0,
    lowSide: 0,
    reset() {
      r.lowCount = 0;
      r.lowDist = Infinity;
    },
    enter(x, y, dist, side) {
      if (stopsSight(map, x, y, eye)) return true;
      if (r.lowCount < MAX_LOWS && wallHeightAt(map, x, y) > 0) {
        const i = r.lowCount++;
        r.lowDists[i] = dist;
        r.lowXs[i] = x;
        r.lowYs[i] = y;
        r.lowSides[i] = side;
        if (i === 0) {
          r.lowDist = dist;
          r.lowX = x;
          r.lowY = y;
          r.lowSide = side;
        }
      }
      return false;
    },
    span(x, y) {
      return { top: topZ(map, x, y) - eye, bottom: Math.min(groundZ(map, x, y), base) - eye };
    },
  };
  return r;
}
