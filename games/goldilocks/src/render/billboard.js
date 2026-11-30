// Things in first person: each entity as a board that stands on the ground at its tile and
// faces the camera, one tile square, drawn far to near, clipped column by column against the
// walls' depth buffer, every colour through the reveal with the exploration of its own tile
// and the same distance haze and mist the walls use.
//
// The picture on a board comes from ONE function, `boardTexel`: the entity's atlas sprite, in
// the facing it shows the camera, when the map's art has one; otherwise a flat marker.

                                            
import { blendCoverage, detailAt } from '../reveal/detail.js';
import { mistExtra,                  } from '../reveal/mist.js';
import { withPalette } from '../reveal/order.js';
import { applyReveal, quantize, reveal } from '../reveal/reveal.js';
import { facedEntity } from '../sim/interact.js';
                                                 
                                                           
import { valueAt } from '../world/exploration.js';
import { spritesFor } from '../world/art.js';
import { regionAt } from '../world/map.js';
import { hueAt } from '../world/regions.js';
import { haze } from './atmosphere.js';
import { figureSprite } from './figures.js';
                                    
import {             put } from './frame.js';
import { HEIGHTS } from '../world/heights.js';

/** The camera plane length of the first-person view; keep equal to PLANE in firstperson.ts. */
const PLANE = 0.66;
/** A board is one tile wide and one tile tall, standing on the ground at the middle of its tile, so a sprite cell maps onto it one to one. */
export const BOARD_SIZE = 1;
/** Texels a sharp board is drawn at: a sprite cell is 16 pixels across. */
const SHARP_TEXELS = 16;
/** Texels across the flat marker, for its outline. */
const MARKER_TEXELS = 16;
/** Where the flat marker sits on its board, as fractions of the board: it is a smaller thing than the cell it stands in. */
const MARKER = { left: 0.2, right: 0.8, top: 0.3, bottom: 1 };

const INK      = [0.08, 0.08, 0.08];
const PAPER      = [1, 1, 1];
const FILLS                                = {
  sign: [0.72, 0.52, 0.28],
  person: [0.85, 0.55, 0.5],
  item: [0.95, 0.85, 0.3],
  creature: [0.45, 0.7, 0.45],
  door: [0.5, 0.35, 0.22],
};
/** How much of its width a door that opens loses when it is fully open: it is seen edge-on, a sliver by its hinge. */
const DOOR_TURN = 0.88;

/** The default picture of a door that opens, with no art: a framed wooden leaf with a latch, standing the whole height of its board. */
function doorPanel(state           , entity        , u        , v        )      {
  const edge = u < 0.06 || u > 0.94 || v < 0.03;
  if (edge) return entity === facedEntity(state) ? PAPER : INK;
  const plank = Math.floor(u * 4) % 2 === 0 ? 1 : 0.88;
  if (Math.abs(u - 0.8) < 0.04 && Math.abs(v - 0.55) < 0.04) return PAPER; // the latch
  const [r, g, b] = FILLS.door ;
  return [r * plank, g * plank, b * plank];
}

/** Boards at this depth or nearer are not drawn: the camera is inside them. */
const NEAREST = 0.1;
const OTHER      = [0.6, 0.6, 0.7];

/** The picture on a board: full colour at (u, v) in [0, 1), u from the board's left to its right as the camera sees it and v from its top down, or null where the board is see-through. */
                                                                                                                                                   

/**
 * THE HOOK FOR SPRITES. Today: a flat coloured marker with an outline (paper for the entity the
 * player faces, ink otherwise) on a see-through board. The coordinator replaces the body with a
 * lookup of the entity's sprite cell for the facing it shows the camera and its walk frame,
 * returning null for transparent pixels, once the atlas sprite definitions have merged.
 */
export const boardTexel             = (state, entity, u, v, from) => {
  const art = spritesFor(state.map)?.sprites.get(entity.sprite);
  if (entity.opens === true) {
    // A door that opens swings toward its hinge, on the board's left as the camera sees it: its picture narrows as it opens and leaves the doorway clear.
    const wide = 1 - DOOR_TURN * (entity.swing ?? 0);
    if (u >= wide) return null;
    u /= wide;
    if (!art) return doorPanel(state, entity, u, v);
  }
  if (art) {
    const sprite = figureSprite(art, shownFacing(state, entity, from), 0);
    const at = (Math.min(sprite.height - 1, Math.floor(v * sprite.height)) * sprite.width + Math.min(sprite.width - 1, Math.floor(u * sprite.width))) * 4;
    if (sprite.data[at + 3]  < 128) return null;
    return [sprite.data[at]  / 255, sprite.data[at + 1]  / 255, sprite.data[at + 2]  / 255];
  }
  if (u < MARKER.left || u >= MARKER.right || v < MARKER.top || v >= MARKER.bottom) return null;
  const iu = Math.floor(((u - MARKER.left) / (MARKER.right - MARKER.left)) * MARKER_TEXELS);
  const iv = Math.floor(((v - MARKER.top) / (MARKER.bottom - MARKER.top)) * MARKER_TEXELS);
  const edge = iu === 0 || iv === 0 || iu === MARKER_TEXELS - 1 || iv === MARKER_TEXELS - 1;
  if (edge) return entity === facedEntity(state) ? PAPER : INK;
  return FILLS[entity.kind] ?? OTHER;
};

/**
 * Which of an entity's four pictures the camera sees: its front when it faces the camera, its
 * back when it faces away, and otherwise the side it shows, as that side looks from here. `from` is where the camera
 * stands when that is not where the player does (the chase view); absent means the player.
 */
export function shownFacing(state           , entity        , from                                             = state.player)         {
  const toCamera = Math.atan2(from.y - entity.y, from.x - entity.x);
  const turn = Math.atan2(Math.sin(toCamera - entity.facing), Math.cos(toCamera - entity.facing));
  if (Math.abs(turn) <= Math.PI / 4) return 'south';
  if (Math.abs(turn) >= (3 * Math.PI) / 4) return 'north';
  // The camera is on the entity's right (a positive turn, since y grows downward): it is seen heading left.
  return turn > 0 ? 'west' : 'east';
}

/** A board that is not an entity of the game: the chase view's player. It is drawn with the entities, in order of depth, with its own picture. */
                              
                                                                            
                          
                             
                                                                                                              
                          
                                                                                      
                          
 

/** The ordered pattern that decides which pixels of a thinned board are drawn: a 4 by 4 Bayer matrix as thresholds in (0, 1). */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(n => (n + 0.5) / 16);

/** Whether pixel (x, y) of a board drawn at `share` is drawn: none at 0, all at 1, and in between a fixed pattern that fills in as the share grows. */
export const thinned = (share        , x        , y        )          => share > BAYER[(y & 3) * 4 + (x & 3)] ;

                                                   
                                                                            
                              
                                                                                             
                          
                                 
                                                                                           
                     
     
                                                                                                                          
                                                                                                                        
                                                                                                                       
                                                                                                                
     
                             
                                              
                                            
     
                                                                                                                           
                                                                                                                       
                                                                                                                      
     
                                   
 

/**
 * Draws every entity in front of the camera. `wallDepth` holds the perpendicular distance to the
 * wall in each screen column; a board column farther than the wall is hidden, so a board half
 * behind a wall stops exactly where the wall's column begins. `options.lowDepth` does the same for the low strips
 * of a heights map, pixel by pixel, since a fence hides a board only up to the fence's own top.
 *
 * A board is revealed as the ground it stands on is: the exploration, colour order and tinted mist of its tile, and, between two
 * levels of detail, the picture of both levels mixed by the weight the ground uses (`blendCoverage`), so a person does not
 * pop while the ground under them does not.
 */
export function drawBoards(state           , frame       , wallDepth              , options               = {})       {
  const figures = options.figures ?? [];
  if (state.entities.length === 0 && figures.length === 0) return;
  const texel = options.texel ?? boardTexel;
  const { map, field, tuning, time } = state;
  const player = options.eye ?? state.player; // the camera: the player's own position and facing unless an eye is given
  const eyeHeight = options.eye?.height ?? HEIGHTS.eye;
  const { width: w, height: h } = frame;
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const plane = options.plane ?? PLANE;
  const planeX = -dirY * plane;
  const planeY = dirX * plane;
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const horizon = h / 2 + (options.horizonShift ?? 0);
  const seen                                                                                                 = [];
  const fadeNear = options.fadeNear;
  const lowDepth = options.lowDepth;
  for (const e of state.entities) {
    const rx = e.x - player.x;
    const ry = e.y - player.y;
    const depth = invDet * (-planeY * rx + planeX * ry);
    if (depth > NEAREST) seen.push({ e, side: invDet * (dirY * rx - dirX * ry), depth, texel, sharp: false, share: fadeNear === undefined || depth >= fadeNear ? 1 : ((depth - NEAREST) / (fadeNear - NEAREST)) ** 2 });
  }
  for (const f of figures) {
    const rx = f.entity.x - player.x;
    const ry = f.entity.y - player.y;
    const depth = invDet * (-planeY * rx + planeX * ry);
    if (depth > NEAREST) seen.push({ e: f.entity, side: invDet * (dirY * rx - dirX * ry), depth, texel: f.texel, sharp: f.sharp, share: f.share ?? 1 });
  }
  // Far to near, so a nearer board covers a farther one; equal depths keep the order of the list.
  seen.sort((a, b) => b.depth - a.depth);
  const at = options.eye === undefined ? undefined : { x: player.x, y: player.y };
  for (const { e, side, depth, texel, sharp, share } of seen) {
    const centre = (w / 2) * (1 + side / depth);
    const halfWide = ((BOARD_SIZE / 2) * (w / 2)) / (plane * depth);
    const bottom = eyeHeight === HEIGHTS.eye ? horizon + h / (2 * depth) : horizon + (eyeHeight * h) / depth;
    const top = bottom - (BOARD_SIZE * h) / depth;
    const x0 = Math.max(0, Math.ceil(centre - halfWide));
    const x1 = Math.min(w - 1, Math.floor(centre + halfWide));
    const y0 = Math.max(0, Math.ceil(top));
    const y1 = Math.min(h - 1, Math.floor(bottom));
    if (x0 > x1 || y0 > y1) continue;
    const tx = Math.floor(e.x);
    const ty = Math.floor(e.y);
    const exploration = valueAt(field, tx, ty);
    const seenP = withPalette(reveal(exploration, tuning), regionAt(map, tx, ty));
    // A sharp board (the player) keeps full detail and no mist; its colour is still the reveal's.
    const p = sharp ? { ...seenP, texels: Math.max(seenP.texels, SHARP_TEXELS), mist: 0 } : seenP;
    const between = sharp ? null : detailAt(exploration, tuning);
    const blend = between !== null && between.w > 0 ? between : null;
    const hue = hueAt(map, e.x, e.y);
    const veil = sharp ? 0 : haze(depth, exploration) + mistExtra(p, e.x, e.y, time, options, depth, 1);
    const across = 2 * halfWide;
    const tall = bottom - top;
    // The picture at a quantized (u, v) as coverage and colour, for the two levels of a board between levels of detail.
    const cover = (out              , u        , v        )         => {
      const c = texel(state, e, u, v, at);
      if (c === null) return 0;
      out[0] = c[0];
      out[1] = c[1];
      out[2] = c[2];
      return 1;
    };
    for (let x = x0; x <= x1; x++) {
      if (depth >= wallDepth[x] ) continue;
      const ur = Math.min(0.999999, Math.max(0, (x + 0.5 - (centre - halfWide)) / across));
      const u = quantize(ur, p.texels);
      for (let y = y0; y <= y1; y++) {
        if (lowDepth !== undefined && depth >= lowDepth[y * w + x] ) continue;
        const vr = Math.min(0.999999, Math.max(0, (y + 0.5 - top) / tall));
        if (share < 1 && !thinned(share, x, y)) continue;
        if (blend === null) {
          const c = texel(state, e, u, quantize(vr, p.texels), at);
          if (c !== null) put(frame, x, y, applyReveal(c, p, hue, 0, veil));
          continue;
        }
        const alpha = blendCoverage(MIXED, blend, ur, vr, cover);
        if (alpha <= 0) continue;
        const c = applyReveal([MIXED[0] , MIXED[1] , MIXED[2] ], p, hue, 0, veil);
        if (alpha >= 1) put(frame, x, y, c);
        else {
          const o = (y * w + x) * 4;
          for (let k = 0; k < 3; k++) frame.data[o + k] = c[k]  * 255 * alpha + frame.data[o + k]  * (1 - alpha);
          frame.data[o + 3] = 255;
        }
      }
    }
  }
}

/** Scratch for the blended colour of one board pixel. */
const MIXED = new Float64Array(3);
