// Tile steps from above (D-03). Positions stay continuous; in the top-down view the raw axes of an
// intent become a walk to the next tile centre. The rule lives here, in the simulation, so a
// recording of intents replays the same walk. First person never calls `walkTopdown`.
//
//  - A press toward a direction the player is not facing turns to face it and does not move.
//    Holding it for `turnDelay` seconds then starts walking; a shorter tap only turns.
//  - A press toward the direction already faced steps at once.
//  - A held key walks tile to tile without stopping between tiles; the leftover time of one tile
//    carries into the next. Releasing finishes the current tile and stops on its centre.
//  - A blocked target tile (wall, or an entity that blocks) is faced and not entered.
//  - Diagonal input picks one axis: the axis whose key was pressed more recently (the one that was
//    not held on the previous step), and it keeps that choice while both stay down; when both go down
//    on the same step, the axis already faced is kept, and otherwise horizontal goes first.
//  - A player who is off a tile centre (after first person, a load or a teleport) first walks to the
//    nearest open tile centre and ignores input until there.

import { entityBlocks } from '../world/entities.js';
import { canStepTo } from '../world/heights.js';
import { solidAt } from '../world/map.js';
                                                                     
import * as trig from '../core/trig.js';

export const WALK = {
  /** Seconds a direction must be held, after turning to face it, before the player steps. */
  turnDelay: 0.12,
  /** An axis counts as pressed at this size or more (so a stick at rest or drifting does not walk). */
  deadZone: 0.3,
}         ;

               
                     
                     
 

const EPS = 1e-9;

/** Whether the player stands on a tile centre. */
export const onCentre = (p                                            )          =>
  Math.abs(p.x - Math.floor(p.x) - 0.5) < EPS && Math.abs(p.y - Math.floor(p.y) - 0.5) < EPS;

const faces = (angle        , d     )          => trig.cos(angle) * d.x + trig.sin(angle) * d.y > 1 - 1e-6;

const tileOpen = (state           , tx        , ty        , radius        )          =>
  tx >= 0 && ty >= 0 && tx < state.map.width && ty < state.map.height && !solidAt(state.map, tx, ty) && !entityBlocks(state.entities, tx + 0.5, ty + 0.5, radius);

/** The tile centre nearest to a point, among open tiles; ties go to the earlier row, then column. Null if none is open. */
export function nearestOpenCentre(state           , x        , y        , radius        )                                  {
  const bx = Math.floor(x);
  const by = Math.floor(y);
  const reach = Math.max(state.map.width, state.map.height);
  let best                                  = null;
  let bestD2 = Infinity;
  for (let r = 0; r <= reach; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = bx + dx;
        const ty = by + dy;
        if (!tileOpen(state, tx, ty, radius)) continue;
        const d2 = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = { x: tx + 0.5, y: ty + 0.5 };
        }
      }
    }
    // Any tile on a later ring is at least r + 0.5 away.
    if (best && bestD2 <= (r + 0.5) ** 2) break;
  }
  return best;
}

/** The one cardinal direction the intent asks for this step, or null. Updates which keys were held. */
function pickDirection(p        , ctl         , intent        )             {
  const sx = Math.abs(intent.axisX) >= WALK.deadZone ? Math.sign(intent.axisX) : 0;
  const sy = Math.abs(intent.axisY) >= WALK.deadZone ? Math.sign(intent.axisY) : 0;
  const heldX = ctl.x !== 0;
  const heldY = ctl.y !== 0;
  ctl.x = sx;
  ctl.y = sy;
  if (sx === 0 && sy === 0) return null;
  if (sy === 0) return { x: sx, y: 0 };
  if (sx === 0) return { x: 0, y: sy };
  // Both axes are down. The choice is made when the second key goes down and kept while both stay down.
  if (!heldX && heldY) ctl.pick = 0;
  else if (heldX && !heldY) ctl.pick = 1;
  else if (!heldX && !heldY) ctl.pick = faces(p.angle, { x: 0, y: sy }) ? 1 : 0;
  return ctl.pick === 1 ? { x: 0, y: sy } : { x: sx, y: 0 };
}

/** Leave the walk, as first person does: no target, no pending turn. The player stays where they are. */
export function endWalk(p        )       {
  delete p.stepTo;
  if (p.walkCtl) delete p.walkCtl;
}

/**
 * Advance the top-down walk by `dt` seconds at `speed` tiles per second. Moves the player, sets the
 * facing and adds to `player.walk`; the caller's free movement then has nothing left to do.
 */
export function walkTopdown(state           , intent        , dt        , speed        , radius        )       {
  const p = state.player;
  const ctl          = p.walkCtl ?? { x: 0, y: 0, wait: 0, pick: 0 };
  const dir = pickDirection(p, ctl, intent);
  let left = dt;
  for (let guard = 0; left > 0 && guard < 8; guard++) {
    // A target left over from before a teleport, load or restart is not one tile away: drop it.
    if (p.stepTo && (trig.length(p.stepTo.x - p.x, p.stepTo.y - p.y) > 2.5 || !onCentre(p.stepTo))) delete p.stepTo;
    if (!p.stepTo) {
      if (!onCentre(p)) {
        const near = nearestOpenCentre(state, p.x, p.y, radius);
        if (!near) break;
        p.stepTo = near;
      } else if (dir) {
        if (!faces(p.angle, dir)) {
          p.angle = trig.atan2(dir.y, dir.x);
          ctl.wait = WALK.turnDelay;
        }
        if (ctl.wait > 0) {
          const waited = Math.min(ctl.wait, left);
          ctl.wait -= waited;
          left -= waited;
          if (ctl.wait > 0) break;
          continue;
        }
        const tx = Math.floor(p.x) + dir.x;
        const ty = Math.floor(p.y) + dir.y;
        if (!tileOpen(state, tx, ty, radius) || !canStepTo(state.map, p.x, p.y, tx, ty)) break;
        p.stepTo = { x: tx + 0.5, y: ty + 0.5 };
      } else {
        ctl.wait = 0;
        break;
      }
    }
    const to = p.stepTo;
    const dist = trig.length(to.x - p.x, to.y - p.y);
    const need = dist / speed;
    let moved = dist;
    if (need <= left) {
      p.x = to.x;
      p.y = to.y;
      left -= need;
      delete p.stepTo;
    } else {
      moved = speed * left;
      const k = moved / dist;
      p.x += (to.x - p.x) * k;
      p.y += (to.y - p.y) * k;
      left = 0;
    }
    if (moved > 0) p.walk = (p.walk ?? 0) + moved;
  }
  if (ctl.x !== 0 || ctl.y !== 0 || ctl.wait > 0) p.walkCtl = ctl;
  else delete p.walkCtl;
}
