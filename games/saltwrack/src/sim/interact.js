// Interaction: what the player is pointing at, and what happens when they press the interact key.
//
// `target(state)` is the one definition of "what the player is pointing at". The step, the
// heads-up display's reticle and prompt, and the entity markers all call it; nothing else
// decides. The rule is the same in all three views: from above the player faces a tile, on the
// ground the reticle points along the facing, and both are "along the facing direction".
//
// The rule. A candidate is an interactable entity (`isInteractable`) or an interactable tile
// (a beacon, lit or not). It must lie ahead of the player, no more than `INTERACT_WIDTH`
// (half a tile) off the facing line, and its middle must be within `INTERACT_REACH` (1.5
// tiles) of the player. Of those, the nearest wins, unless a wall or a blocking entity stands
// between: the straight line from the player to its middle may cross no solid tile and no
// blocking entity other than the candidate itself. A blocking entity that is interactable
// is a candidate and, being nearer, is the target; one that is not simply hides what is behind it.
//
// An entity that does not block can be stood on (an item lying in the path), and the player's own tile is then
// where it is, which no facing points at. When nothing is pointed at, the interactable entity that does not block
// on the player's own tile is the target (the nearest, if several): the thing faced comes first, so standing on an item never
// takes the press away from a sign the player has turned to.
//
// The facing is the player's angle in any view and is not snapped: from above a diagonal
// facing is allowed, and the half-tile width absorbs the difference to the tile it nearly faces.
//
// A tile target raises no event yet (there is no event for looking at a beacon); a lit
// beacon is lit by standing on it, in the step.

import { INTERACT_REACH, INTERACT_WIDTH, blockedByEntity, isInteractable,             } from '../world/entities.js';
import { inBounds, kindAt, solidAt } from '../world/map.js';
import { interactWith } from './script.js';
                                            
import * as trig from '../core/trig.js';

/** How far ahead a target can be, in tiles from the player to the target's middle. */
export const TARGET_REACH = INTERACT_REACH;

                         
                                                                        
                                     
                           
                     
                     
                                                 
                            
                                                         
                        
                                                           
                                 
                                                                      
                        
 

const STEP = 0.05;

/** True when no solid tile and no blocking entity lies on the line from the player to the middle of tile (tx, ty), excluding the player's own tile and the target tile. */
function clearTo(state           , px        , py        , tx        , ty        )          {
  const mx = tx + 0.5;
  const my = ty + 0.5;
  const length = trig.length(mx - px, my - py);
  const fromX = Math.floor(px);
  const fromY = Math.floor(py);
  for (let d = 0; d < length; d += STEP) {
    const x = Math.floor(px + ((mx - px) * d) / length);
    const y = Math.floor(py + ((my - py) * d) / length);
    if ((x === tx && y === ty) || (x === fromX && y === fromY)) continue;
    if (solidAt(state.map, x, y) || blockedByEntity(state.entities, x, y)) return false;
  }
  return true;
}

/** The thing the player is pointing at, or null. See the header for the rule. */
export function target(state           , reach = TARGET_REACH)                {
  const { player, map, entities, litBeacons } = state;
  const fx = trig.cos(player.angle);
  const fy = trig.sin(player.angle);
  const found           = [];
  const consider = (mx        , my        )                => {
    const dx = mx - player.x;
    const dy = my - player.y;
    const ahead = dx * fx + dy * fy;
    const aside = Math.abs(dx * fy - dy * fx);
    const distance = trig.length(dx, dy);
    return ahead > 0 && aside <= INTERACT_WIDTH && distance <= reach ? distance : null;
  };
  for (const e of entities) {
    if (!isInteractable(e)) continue;
    const distance = consider(e.x, e.y);
    if (distance !== null) found.push({ type: 'entity', x: Math.floor(e.x), y: Math.floor(e.y), distance, lit: false, entity: e, kind: e.kind });
  }
  const r = Math.ceil(reach) + 1;
  for (let y = Math.floor(player.y) - r; y <= Math.floor(player.y) + r; y++) {
    for (let x = Math.floor(player.x) - r; x <= Math.floor(player.x) + r; x++) {
      if (!inBounds(map, x, y) || kindAt(map, x, y).key !== 'beacon') continue;
      const distance = consider(x + 0.5, y + 0.5);
      if (distance !== null) found.push({ type: 'beacon', x, y, distance, lit: litBeacons.has(y * map.width + x), entity: null, kind: 'beacon' });
    }
  }
  found.sort((a, b) => a.distance - b.distance);
  const faced = found.find(t => clearTo(state, player.x, player.y, t.x, t.y));
  return faced ?? underfoot(state);
}

/** The nearest interactable entity that does not block, on the player's own tile (the only kind that can be stood on), as a target, or null. */
function underfoot(state           )                {
  const { player, entities } = state;
  const tx = Math.floor(player.x);
  const ty = Math.floor(player.y);
  let best                = null;
  for (const e of entities) {
    if (e.blocks || !isInteractable(e) || Math.floor(e.x) !== tx || Math.floor(e.y) !== ty) continue;
    const distance = trig.length(e.x - player.x, e.y - player.y);
    if (best === null || distance < best.distance) best = { type: 'entity', x: tx, y: ty, distance, lit: false, entity: e, kind: e.kind };
  }
  return best;
}

/** The entity the player would interact with now, or null. Views use this to mark it. */
export const facedEntity = (state           )                => target(state)?.entity ?? null;

/**
 * Open a door that opens, or close it. A door is never shut on someone standing in its doorway: the press that would
 * has no effect. True when the door is open afterwards.
 */
export function toggleDoor(state           , door        )          {
  if (door.opens !== true) throw new Error(`The entity '${door.id}' is not a door that opens.`);
  const inDoorway = Math.floor(state.player.x) === Math.floor(door.x) && Math.floor(state.player.y) === Math.floor(door.y);
  if (door.open === true && !inDoorway) door.open = false;
  else if (door.open !== true) door.open = true;
  return door.open === true;
}

/** Interact with the target: for an entity, queue an `entity-interacted` event and return it; null when the target is not an entity with something to say. A door that opens is opened (or closed) first. */
export function interact(state           )                {
  const entity = target(state)?.entity;
  if (!entity) return null;
  if (entity.opens === true) toggleDoor(state, entity);
  state.events.push({ type: 'entity-interacted', id: entity.id, kind: entity.kind, x: Math.floor(entity.x), y: Math.floor(entity.y), text: entity.interact?.text ?? '' });
  interactWith(state, entity);
  return entity;
}
