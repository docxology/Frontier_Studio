// What each view SHOULD show for a state: an independent, pure description, computed from the same
// inputs the views use (the map, the exploration field, the player, the entities, the tuning) and
// from the same geometry, but sharing no drawing code with them. tests/parity.test.ts checks the
// real frames against it, and checks the two descriptions against each other.
//
// Nothing here draws, and nothing here reads `state.view`: the world is one, and each function says
// what one way of looking at it contains.

import {                   stageOf } from '../reveal/reveal.js';
                                                 
import { valueAt } from '../world/exploration.js';
import { HEIGHTS, eyeZ, groundZ, stopsSight } from '../world/heights.js';
import { inBounds } from '../world/map.js';
import { eyeVisibleTiles } from '../world/sight.js';
import { PLANE } from './firstperson.js';
import { BOARD_SIZE } from './billboard.js';
import { cameraOrigin } from './camera.js';
import { CHASE,                                      chaseCamera } from './chase.js';
                                    
import { TILE_PX } from './topdown.js';

/** The most grid cells a first-person ray crosses before it gives up; keep equal to MAX_STEPS in firstperson.ts. */
export const RAY_STEPS = 64;
/** Boards nearer than this (perpendicular distance, in tiles) are not drawn; keep equal to the cut in billboard.ts. */
export const NEAR_BOARD = 0.1;

/** A tile on the map, with how well it is known. Tiles outside the map are never listed. */
                           
                     
                     
                                                      
                               
                                        
                              
 

/** An entity, on the tile it stands on, with the reveal stage of that tile. */
                                              
                      
 

/** A screen pixel, for tests that look at what was really drawn. */
                        
                      
                      
 

                              
                                      
                                           
                                                                                                       
                                                         
 

                                  
                                                                                                                 
                                                 
                                                                                                                                                 
                                   
                                                  
                                      
                                                                             
                                       
                                                                                           
                                           
                                                                                                 
                                                         
                                                                                                                       
                                                                
                                                                                                    
                                                                                                                                   
 

const seenTile = (state           , x        , y        )           => {
  const exploration = valueAt(state.field, x, y);
  return { x, y, exploration, stage: stageOf(exploration, state.tuning) };
};

const seenEntity = (state           , id        , x        , y        )             => ({ id, ...seenTile(state, x, y) });

const push = (into                      , key        , p       , perTile        )       => {
  const list = into.get(key);
  if (list === undefined) into.set(key, [p]);
  else if (list.length < perTile) list.push(p);
};

/**
 * The top-down frame of `frameWidth` x `frameHeight` pixels at `tilePx` pixels to a tile, centred on
 * the player: every tile whose area meets the frame, and the entities standing on those tiles.
 */
export function visibleTopDown(state           , frameWidth        , frameHeight        , tilePx = TILE_PX, perTile = 4)              {
  const { map, player } = state;
  const { left, top } = cameraOrigin(state, frameWidth, frameHeight, tilePx);
  const x0 = Math.max(0, Math.floor(left));
  const y0 = Math.max(0, Math.floor(top));
  const x1 = Math.min(map.width - 1, Math.ceil(left + frameWidth / tilePx) - 1);
  const y1 = Math.min(map.height - 1, Math.ceil(top + frameHeight / tilePx) - 1);
  const tiles             = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push(seenTile(state, x, y));
  const entities               = [];
  for (const e of state.entities) {
    const x = Math.floor(e.x);
    const y = Math.floor(e.y);
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) entities.push(seenEntity(state, e.id, x, y));
  }
  // Which tile each pixel's centre falls in, found one row and column at a time.
  const pixels = new Map                 ();
  for (let py = 0; py < frameHeight; py++) {
    const ty = Math.floor(top + (py + 0.5) / tilePx);
    for (let px = 0; px < frameWidth; px++) {
      const tx = Math.floor(left + (px + 0.5) / tilePx);
      if (inBounds(map, tx, ty)) push(pixels, ty * map.width + tx, { px, py }, perTile);
    }
  }
  return { tiles, entities, pixels };
}

/**
 * The first-person frame `frameWidth` pixels wide (and `frameHeight` tall, which only places the
 * horizon and the ground rows): one ray per column with the camera plane `PLANE`, the wall each
 * ends on, the floor its ground pixels land on, and the entities whose boards show.
 */
export function visibleFirstPerson(state           , frameWidth        , frameHeight = frameWidth, perTile = 4, camera                                                )                  {
  const { map } = state;
  // The point of view: the player's own eyes, or the chase camera's eye with its tilt. Everything below is relative to it.
  const player = camera?.eye ?? state.player;
  const own = camera === undefined || camera.eye.height === HEIGHTS.eye;
  const eyeHeight = camera?.eye.height ?? HEIGHTS.eye;
  const w = frameWidth;
  const h = frameHeight;
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const planeX = -dirY * PLANE;
  const planeY = dirX * PLANE;
  const horizon = h / 2 + (camera?.shift ?? 0);
  const eye = camera === undefined ? eyeZ(map, Math.floor(player.x), Math.floor(player.y)) : groundZ(map, Math.floor(player.x), Math.floor(player.y)) + eyeHeight;
  const columns                      = [];
  const wallDepth = new Float32Array(w);
  const wallBottom = new Float64Array(w);
  const wallTop = new Float64Array(w);
  const walls = new Map                  ();
  const floors = new Map                  ();
  const pixels = new Map                 ();

  for (let x = 0; x < w; x++) {
    const cam = (2 * (x + 0.5)) / w - 1;
    const rayX = dirX + planeX * cam;
    const rayY = dirY + planeY * cam;
    let mapX = Math.floor(player.x);
    let mapY = Math.floor(player.y);
    const deltaX = Math.abs(1 / rayX);
    const deltaY = Math.abs(1 / rayY);
    const stepX = rayX < 0 ? -1 : 1;
    const stepY = rayY < 0 ? -1 : 1;
    let sideX = (rayX < 0 ? player.x - mapX : mapX + 1 - player.x) * deltaX;
    let sideY = (rayY < 0 ? player.y - mapY : mapY + 1 - player.y) * deltaY;
    let side = 0;
    let hit = false;
    for (let i = 0; i < RAY_STEPS && !hit; i++) {
      if (sideX < sideY) {
        sideX += deltaX;
        mapX += stepX;
        side = 0;
      } else {
        sideY += deltaY;
        mapY += stepY;
        side = 1;
      }
      hit = stopsSight(map, mapX, mapY, eye);
    }
    const dist = hit ? Math.max(0.05, side === 0 ? sideX - deltaX : sideY - deltaY) : Infinity;
    wallDepth[x] = dist;
    const half = hit ? h / (2 * dist) : 0;
    wallTop[x] = own || !hit ? horizon - half : horizon - ((1 - eyeHeight) * h) / dist;
    wallBottom[x] = own || !hit ? horizon + half : horizon + (eyeHeight * h) / dist;
    if (hit && inBounds(map, mapX, mapY)) {
      const tile = seenTile(state, mapX, mapY);
      columns.push(tile);
      walls.set(mapY * map.width + mapX, tile);
      // The wall's pixels: its rows, checked at the middle of the screen where it always is.
      const row = Math.min(h - 1, Math.max(0, Math.floor(horizon)));
      if (row >= wallTop[x]  && row < wallBottom[x] ) push(pixels, mapY * map.width + mapX, { px: x, py: row }, perTile);
    } else columns.push(null);

    // Ground: every row from the horizon down that lies below the wall's foot.
    for (let y = Math.floor(horizon); y < h; y++) {
      if (y < horizon || y < wallBottom[x] ) continue;
      const rowDist = (eyeHeight * h) / (y + 0.5 - horizon);
      const tx = Math.floor(player.x + rowDist * rayX);
      const ty = Math.floor(player.y + rowDist * rayY);
      if (!inBounds(map, tx, ty)) continue;
      const key = ty * map.width + tx;
      if (!floors.has(key)) floors.set(key, seenTile(state, tx, ty));
      push(pixels, key, { px: x, py: y }, perTile);
    }
  }

  // Entities: the same projection the boards use; a board shows where some column of it is nearer than the wall.
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const entities               = [];
  const boardColumns = new Map                  ();
  const boardBoxes = new Map                                                            ();
  for (const e of state.entities) {
    const rx = e.x - player.x;
    const ry = e.y - player.y;
    const depth = invDet * (-planeY * rx + planeX * ry);
    if (depth <= NEAR_BOARD) continue;
    const side = invDet * (dirY * rx - dirX * ry);
    const centre = (w / 2) * (1 + side / depth);
    const halfWide = ((BOARD_SIZE / 2) * (w / 2)) / (PLANE * depth);
    const bottom = horizon + (eyeHeight * h) / depth;
    const top = bottom - (BOARD_SIZE * h) / depth;
    const box = { x0: Math.max(0, Math.ceil(centre - halfWide)), x1: Math.min(w - 1, Math.floor(centre + halfWide)), y0: Math.max(0, Math.ceil(top)), y1: Math.min(h - 1, Math.floor(bottom)) };
    if (box.x0 > box.x1 || box.y0 > box.y1) continue;
    boardBoxes.set(e.id, box);
    const shown           = [];
    for (let x = box.x0; x <= box.x1; x++) if (depth < wallDepth[x] ) shown.push(x);
    if (shown.length === 0) continue;
    boardColumns.set(e.id, shown);
    const tx = Math.floor(e.x);
    const ty = Math.floor(e.y);
    entities.push(seenEntity(state, e.id, tx, ty));
  }
  return { columns, wallDepth, walls: [...walls.values()], floors: [...floors.values()], entities, pixels, boardColumns, boardBoxes };
}

/** What the chase view shows: the first-person description from the chase eye, with the entities cut to the player's sight set, and the player's own board. */
                                                    
                               
                                                                                                    
                                                                                                                 
 

/**
 * The chase frame `frameWidth` x `frameHeight`: the camera, the wall each ray from it ends on, the floor its ground
 * pixels land on, and the entities whose board shows AND whose tile the player's tile can see. Sight is taken from the
 * player's tile, never from the camera, so the walls and floors listed here may be ones the player cannot see (they draw
 * as their exploration says), but an entity is listed only inside the player's sight set.
 */
export function visibleChase(state           , frameWidth        , frameHeight = frameWidth, options               = {}, perTile = 4)            {
  const camera = chaseCamera(state, options, frameHeight);
  const seen = visibleFirstPerson(state, frameWidth, frameHeight, perTile, camera);
  const { map, player } = state;
  const sight = new Set(eyeVisibleTiles(map, Math.floor(player.x), Math.floor(player.y), CHASE.sightDepth));
  const entities = seen.entities.filter(e => sight.has(e.y * map.width + e.x));
  const boardColumns = new Map([...seen.boardColumns].filter(([id]) => entities.some(e => e.id === id)));
  // The player's board: one tile wide and tall at the camera's distance from them, centred on the middle column.
  const depth = camera.back;
  let figure                      = null;
  if (camera.figure && depth > NEAR_BOARD) {
    const h = frameHeight;
    const w = frameWidth;
    const horizon = h / 2 + camera.shift;
    const bottom = horizon + (camera.eye.height * h) / depth;
    const top = bottom - (BOARD_SIZE * h) / depth;
    const halfWide = ((BOARD_SIZE / 2) * (w / 2)) / (PLANE * depth);
    const box = { x0: Math.max(0, Math.ceil(w / 2 - halfWide)), x1: Math.min(w - 1, Math.floor(w / 2 + halfWide)), y0: Math.max(0, Math.ceil(top)), y1: Math.min(h - 1, Math.floor(bottom)) };
    if (box.x0 <= box.x1 && box.y0 <= box.y1) figure = box;
  }
  return { ...seen, entities, boardColumns, camera, figure };
}
