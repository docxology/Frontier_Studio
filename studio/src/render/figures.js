// Figures: the things on the map and the player, drawn from the atlas's sprites with a facing
// and a walk frame. The top-down and chase views use them; the walk phase comes from the
// simulation state (`player.walk`), so every view draws the same step.
//
// A figure is a 16-pixel cell placed so its middle is its position: a thing standing in the
// middle of a tile fills that tile, and its feet are on the tile's lower edge. Figures are
// drawn in order of their feet, so lower on screen overlaps higher. Tile kinds marked `tall`
// (trees) then take back their upper half from figures whose feet are above the tile's middle:
// someone walking behind a tree is hidden by its top, and someone in front covers its trunk.
// With no art bound, entities are the old markers and the player the old dot.

import {             } from '../world/entities.js';
import {                 spritesFor } from '../world/art.js';
import { valueAt } from '../world/exploration.js';
import { kindAt, regionAt } from '../world/map.js';
import { hueAt } from '../world/regions.js';
import { TILES } from '../world/tiles.js';
                                                 
import { drawEntitiesTopDown } from './entities.js';
import { cameraOrigin } from './camera.js';
                                        
import {              createSprite, drawSprite } from './sprite.js';

/** Tiles walked for each step of the walk cycle: a stride of two frames is one tile. */
export const STRIDE = 0.5;

/** The nearest of the four facings to an angle in radians (0 is east, a quarter turn is south). A diagonal reads as east or west. */
export function facingOf(angle        )         {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // The small allowance makes an exact diagonal read the same way whatever the rounding of the angle.
  if (Math.abs(c) + 1e-9 >= Math.abs(s)) return c >= 0 ? 'east' : 'west';
  return s > 0 ? 'south' : 'north';
}

/** The walk frame for a distance walked, among `count` frames: it advances once per `STRIDE` tiles and wraps. */
export const walkFrame = (walk        , count        )         => (count <= 1 ? 0 : Math.floor(Math.max(0, walk) / STRIDE) % count);

const CACHE = new WeakMap                                ();

/** The picture of a figure for a facing and a walk frame (wrapped), cut from the atlas; a mirrored facing is flipped. */
export function figureSprite(art           , facing        , frame        )         {
  const list = art.frames[facing];
  const index = ((frame % list.length) + list.length) % list.length;
  const key = `${facing}:${index}`;
  let cache = CACHE.get(art);
  if (!cache) CACHE.set(art, (cache = new Map()));
  let sprite = cache.get(key);
  if (!sprite) {
    const { x, y } = list[index] ;
    const n = art.size;
    sprite = createSprite(n, n);
    for (let sy = 0; sy < n; sy++) {
      for (let sx = 0; sx < n; sx++) {
        const from = ((y + sy) * art.image.width + x + (art.mirrored[facing] ? n - 1 - sx : sx)) * 4;
        sprite.data.set(art.image.data.subarray(from, from + 4), (sy * n + sx) * 4);
      }
    }
    cache.set(key, sprite);
  }
  return sprite;
}

                
                          
                     
                     
                           
 

/**
 * Draws the entities and the player of a top-down frame whose tiles are already drawn.
 * Returns true when the player was drawn as a figure, so the caller leaves out the dot.
 */
export function drawFiguresTopDown(state           , frame       , tilePx = 16)          {
  const art = spritesFor(state.map);
  if (!art) {
    drawEntitiesTopDown(state, frame, tilePx);
    return false;
  }
  const { player, map } = state;
  const { left, top } = cameraOrigin(state, frame.width, frame.height, tilePx);

  // Entities with no figure keep their marker, drawn first.
  const figured = state.entities.filter(e => art.sprites.has(e.sprite) && e.open !== true); // a door standing open is its frame, drawn with the markers
  if (figured.length === 0) drawEntitiesTopDown(state, frame, tilePx);
  else if (figured.length < state.entities.length) drawEntitiesTopDown({ ...state, entities: state.entities.filter(e => !figured.includes(e)) }, frame, tilePx);

  const items         = figured.map(e => ({ sprite: figureSprite(art.sprites.get(e.sprite) , facingOf(e.facing), 0), x: e.x, y: e.y, player: false }));
  const hero = art.player === undefined ? undefined : art.sprites.get(art.player);
  if (hero) {
    const facing = facingOf(player.angle);
    items.push({ sprite: figureSprite(hero, facing, walkFrame(player.walk ?? 0, hero.frames[facing].length)), x: player.x, y: player.y, player: true });
  }
  if (items.length === 0) return false;
  // Lower on screen last, so it overlaps what is higher; the player after an entity at the same height.
  items.sort((a, b) => a.y - b.y || Number(a.player) - Number(b.player));

  const kinds = map.kinds ?? TILES;
  const anyTall = kinds.some(k => k.tall === true);
  const backdrop = anyTall ? frame.data.slice() : undefined;
  const feet = anyTall ? new Float32Array(frame.width * frame.height).fill(Infinity) : undefined;

  for (const item of items) {
    const { sprite } = item;
    const px = Math.round((item.x - left) * tilePx - sprite.width / 2);
    const py = Math.round((item.y - top) * tilePx - sprite.height / 2);
    if (px + sprite.width <= 0 || py + sprite.height <= 0 || px >= frame.width || py >= frame.height) continue;
    const tx = Math.floor(item.x);
    const ty = Math.floor(item.y);
    // Through the reveal with the exploration of the tile it stands on, in its region's colour order and mist; the player is seen sharp.
    drawSprite(frame, sprite, px, py, valueAt(state.field, tx, ty), hueAt(map, item.x, item.y), state.tuning, item.player, regionAt(map, tx, ty));
    if (!feet) continue;
    const footLine = item.y + sprite.height / (2 * tilePx);
    for (let sy = 0; sy < sprite.height; sy++) {
      const fy = py + sy;
      if (fy < 0 || fy >= frame.height) continue;
      for (let sx = 0; sx < sprite.width; sx++) {
        const fx = px + sx;
        if (fx >= 0 && fx < frame.width && sprite.data[(sy * sprite.width + sx) * 4 + 3] !== 0) feet[fy * frame.width + fx] = footLine;
      }
    }
  }

  if (backdrop && feet) {
    // The second pass: where a figure whose feet are above a tall tile's middle covers that tile's upper half, the tile takes it back.
    for (let i = 0; i < feet.length; i++) {
      const foot = feet[i] ;
      if (foot === Infinity) continue;
      const wy = top + (Math.floor(i / frame.width) + 0.5) / tilePx;
      const wx = left + ((i % frame.width) + 0.5) / tilePx;
      const cy = Math.floor(wy);
      const middle = cy + 0.5;
      if (wy >= middle || foot >= middle || kindAt(map, Math.floor(wx), cy).tall !== true) continue;
      frame.data.set(backdrop.subarray(i * 4, i * 4 + 4), i * 4);
    }
  }
  return hero !== undefined;
}
