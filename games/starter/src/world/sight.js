// Which tiles can be seen from a tile, with walls blocking the view.
// Symmetric shadow casting (after Albert Ford): for floor tiles, A sees B
// exactly when B sees A. Walls are seen but stop the view behind them. Slopes
// are exact rationals, so there is no floating-point drift in the edges.

import { eyeZ, stopsSight } from './heights.js';
import { inBounds,               } from './map.js';
import * as trig from '../core/trig.js';

/** The last visible set computed for one observer tile; it lives on the exploration field. */
                             
                         
                     
                     
                         
                                                                       
                             
 

// A slope n/d with d > 0.
                 
                     
                     
 

const slopeOf = (depth        , col        )        => ({ n: 2 * col - 1, d: 2 * depth });
/** floor(depth * s + 0.5) */
const roundTiesUp = (depth        , s       )         => Math.floor((2 * depth * s.n + s.d) / (2 * s.d));
/** ceil(depth * s - 0.5) */
const roundTiesDown = (depth        , s       )         => Math.ceil((2 * depth * s.n - s.d) / (2 * s.d));

/**
 * Cell indices of every tile within `depth` tiles (square range) that is seen from the tile at (ox, oy).
 * Includes the origin tile. Tiles outside the map are walls and never listed.
 */
export function visibleTiles(map          , ox        , oy        , depth        )             {
  const seen = new Set        ();
  const eye = eyeZ(map, ox, oy);
  const isWall = (x        , y        )          => stopsSight(map, x, y, eye);
  if (inBounds(map, ox, oy)) seen.add(oy * map.width + ox);

  for (let q = 0; q < 4; q++) {
    // Maps a (row, col) of this quadrant to a map cell.
    const at = (row        , col        )                   =>
      q === 0 ? [ox + col, oy - row] : q === 1 ? [ox + col, oy + row] : q === 2 ? [ox + row, oy + col] : [ox - row, oy + col];

    const scan = (row        , start       , end       )       => {
      if (row > depth) return;
      let from = start;
      let prevWall                 = null;
      for (let col = roundTiesUp(row, from); col <= roundTiesDown(row, end); col++) {
        const [x, y] = at(row, col);
        const wall = isWall(x, y);
        // Floor tiles are seen only when their centre lies inside the cone (the symmetric rule).
        const symmetric = col * from.d >= row * from.n && col * end.d <= row * end.n;
        if ((wall || symmetric) && inBounds(map, x, y)) seen.add(y * map.width + x);
        if (prevWall === true && !wall) from = slopeOf(row, col);
        if (prevWall === false && wall) scan(row + 1, from, slopeOf(row, col));
        prevWall = wall;
      }
      if (prevWall === false) scan(row + 1, from, end);
    };
    scan(1, { n: -1, d: 1 }, { n: 1, d: 1 });
  }
  return Int32Array.from(seen).sort();
}

// Where inside the observer's tile the eye is tried (fractions of a tile), and how finely rays are fanned.
const EYE_OFFSETS = [0.04, 0.5, 0.96]         ;
const RAYS_PER_TILE = 4;

/**
 * Cell indices of every tile an eye standing ANYWHERE in the tile (ox, oy) could see, within `depth` tiles
 * (square range): a superset of `visibleTiles`, and what first person can draw from that tile. Rays fan out
 * from a grid of eye positions across the tile (corners, edges and middle); a tile is seen when a ray reaches
 * any part of it, and walls are seen but stop the ray. It is a sampled bound, with rays fine enough to find
 * a tile a few tiles wide at the edge of the range, not an exact permissive field of view.
 */
export function eyeVisibleTiles(map          , ox        , oy        , depth        )             {
  const seen = new Set        (visibleTiles(map, ox, oy, depth));
  const eye = eyeZ(map, ox, oy);
  const isWall = (x        , y        )          => stopsSight(map, x, y, eye);
  if (!inBounds(map, ox, oy) || isWall(ox, oy)) return Int32Array.from(seen).sort();
  const rays = Math.ceil(2 * Math.PI * RAYS_PER_TILE * (depth + 1) * 1.5);
  for (const fy of EYE_OFFSETS) {
    for (const fx of EYE_OFFSETS) {
      const ex = ox + fx;
      const ey = oy + fy;
      for (let r = 0; r < rays; r++) {
        const a = (2 * Math.PI * r) / rays;
        const dx = trig.cos(a);
        const dy = trig.sin(a);
        const deltaX = Math.abs(1 / dx);
        const deltaY = Math.abs(1 / dy);
        let x = ox;
        let y = oy;
        const stepX = dx < 0 ? -1 : 1;
        const stepY = dy < 0 ? -1 : 1;
        let sideX = (dx < 0 ? ex - x : x + 1 - ex) * deltaX;
        let sideY = (dy < 0 ? ey - y : y + 1 - ey) * deltaY;
        for (;;) {
          if (sideX < sideY) {
            sideX += deltaX;
            x += stepX;
          } else {
            sideY += deltaY;
            y += stepY;
          }
          if (Math.abs(x - ox) > depth || Math.abs(y - oy) > depth || !inBounds(map, x, y)) break;
          seen.add(y * map.width + x);
          if (isWall(x, y)) break;
        }
      }
    }
  }
  return Int32Array.from(seen).sort();
}

/** The visible set for the observer's tile (what an eye anywhere in it could see), reused while the observer stays in it. */
export function cachedVisible(
  slot                                   ,
  map          ,
  ox        ,
  oy        ,
  depth        ,
)             {
  const c = slot.sightCache;
  if (c !== null && c.map === map && c.x === ox && c.y === oy && c.depth === depth) return c.cells;
  const cells = eyeVisibleTiles(map, ox, oy, depth);
  slot.sightCache = { map, x: ox, y: oy, depth, cells };
  return cells;
}
