// Stub drawing for entities: a marker seen from above, a flat board stood on the
// ground in first person. Both go through the reveal with the exploration of the
// entity's own tile, so a thing in unexplored ground is as veiled as the ground.
// Real sprites replace these later; the layer boundaries and the reveal do not change.

                                            
import { withPalette } from '../reveal/order.js';
import { applyReveal, reveal } from '../reveal/reveal.js';
import { facedEntity } from '../sim/interact.js';
                                                 
                                                   
import { valueAt } from '../world/exploration.js';
import { regionAt } from '../world/map.js';
import { hueAt } from '../world/regions.js';
import { cameraOrigin } from './camera.js';
import {             put } from './frame.js';

const INK      = [0.08, 0.08, 0.08];
const PAPER      = [1, 1, 1];
const FILLS                                = {
  sign: [0.72, 0.52, 0.28],
  person: [0.85, 0.55, 0.5],
  item: [0.95, 0.85, 0.3],
  creature: [0.45, 0.7, 0.45],
  door: [0.5, 0.35, 0.22],
};
const OTHER      = [0.6, 0.6, 0.7];
const fillOf = (e        )      => FILLS[e.kind] ?? OTHER;

/** Colour a flat stub colour through the reveal for the tile the entity stands on. */
function revealed(state           , e        )                  {
  const tx = Math.floor(e.x);
  const ty = Math.floor(e.y);
  const p = withPalette(reveal(valueAt(state.field, tx, ty), state.tuning), regionAt(state.map, tx, ty));
  const hue = hueAt(state.map, e.x, e.y);
  return c => applyReveal(c, p, hue);
}

/** Top-down: a square marker in the entity's tile, outlined, with a tick toward where it faces. Faced entities get a paper outline. Pixels per tile come from the view. */
export function drawEntitiesTopDown(state           , frame       , tilePx = 16)       {
  const { player } = state;
  const { left, top } = cameraOrigin(state, frame.width, frame.height, tilePx);
  const faced = facedEntity(state);
  const half = Math.max(2, Math.floor(tilePx / 3));
  for (const e of state.entities) {
    const cx = Math.round((e.x - left) * tilePx);
    const cy = Math.round((e.y - top) * tilePx);
    if (cx + half < 0 || cy + half < 0 || cx - half >= frame.width || cy - half >= frame.height) continue;
    const through = revealed(state, e);
    const fill = through(fillOf(e));
    const edge = through(e === faced ? PAPER : INK);
    const tick = through(INK);
    for (let dy = -half; dy <= half; dy++) {
      for (let dx = -half; dx <= half; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) continue;
        const rim = Math.max(Math.abs(dx), Math.abs(dy)) === half;
        if (!rim && e.open === true) continue; // a door standing open is a frame with the doorway clear
        put(frame, x, y, rim ? edge : fill);
      }
    }
    const tx = Math.round(cx + Math.cos(e.facing) * (half - 1));
    const ty = Math.round(cy + Math.sin(e.facing) * (half - 1));
    if (tx >= 0 && ty >= 0 && tx < frame.width && ty < frame.height) put(frame, tx, ty, tick);
  }
}

/** The camera plane length of the first-person view; keep equal to PLANE in firstperson.ts. */
const PLANE = 0.66;
/** A board is this wide and this tall, in tiles, and stands on the ground at the middle of its tile. */
const BOARD_WIDTH = 0.6;
const BOARD_HEIGHT = 0.7;

/**
 * First person: each entity as a flat board stood on the ground, facing the camera. `wallDepth` holds
 * the perpendicular distance to the wall in every screen column (Infinity where none), which the view
 * fills as it draws, so a board is hidden behind walls exactly where the wall is nearer.
 */
export function drawEntitiesFirstPerson(state           , frame       , wallDepth              )       {
  const { player } = state;
  const { width: w, height: h } = frame;
  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const planeX = -dirY * PLANE;
  const planeY = dirX * PLANE;
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const faced = facedEntity(state);
  const horizon = h / 2;
  // Far to near, so a nearer board covers a farther one.
  const seen = state.entities
    .map(e => {
      const rx = e.x - player.x;
      const ry = e.y - player.y;
      return { e, side: invDet * (dirY * rx - dirX * ry), depth: invDet * (-planeY * rx + planeX * ry) };
    })
    .filter(s => s.depth > 0.1)
    .sort((a, b) => b.depth - a.depth);
  for (const { e, side, depth } of seen) {
    const centre = (w / 2) * (1 + side / depth);
    const halfWide = ((BOARD_WIDTH / 2) * (w / 2)) / (PLANE * depth);
    const bottom = horizon + h / (2 * depth);
    const top = bottom - (BOARD_HEIGHT * h) / depth;
    const through = revealed(state, e);
    const fill = through(fillOf(e));
    const edge = through(e === faced ? PAPER : INK);
    const x0 = Math.max(0, Math.ceil(centre - halfWide));
    const x1 = Math.min(w - 1, Math.floor(centre + halfWide));
    const y0 = Math.max(0, Math.ceil(top));
    const y1 = Math.min(h - 1, Math.floor(bottom));
    for (let x = x0; x <= x1; x++) {
      if (depth >= wallDepth[x] ) continue;
      for (let y = y0; y <= y1; y++) {
        const border = x === x0 || x === x1 || y === y0 || y === y1;
        put(frame, x, y, border ? edge : fill);
      }
    }
  }
}
