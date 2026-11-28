// Resting and recovering. The game remembers one rest point: the map and tile where the player
// last rested, at first the project's start. A `rest` step (a script step, src/content/script.ts)
// heals the whole party and sets the rest point to where the player stands. When a battle is lost
// the player is taken back to the rest point, the party is healed and a `party-recovered` event
// says so; nothing else is taken away. The rest point is plain data, saved with the game when it
// has been set (src/sim/save.ts) and not part of the replay digest (what moves the player is).

import { moveDetails, statsOf,               } from '../rules/creature.js';
import { switchMap } from './maps.js';
                                            

/** A place to come back to: a map by name and a tile of it. */
                            
                       
                     
                     
 

/** The rest point of a game that has not rested: the tile the start map begins the player on. */
export function startRestPoint(state           )            {
  const { spawn } = state.world.maps[state.world.start] .map;
  return { map: state.world.start, x: Math.floor(spawn.x), y: Math.floor(spawn.y) };
}

/** Where the player comes back to now: the last rest, else the start. */
export const restPointOf = (state           )            => state.rest ?? startRestPoint(state);

/** A copy of a rest point holding only its three fields. */
export const restOf = (r           )            => ({ map: r.map, x: r.x, y: r.y });

/** Forget every rest, so the start is the rest point again (a restart does this). */
export function resetRest(state           )       {
  delete state.rest;
}

/** Every reason a saved rest point does not fit the maps of the game; empty when it does. `maps` gives each map's size by name. */
export function restProblems(value         , maps                                                                               )           {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ['rest must be an object with a map, x and y'];
  const r = value                           ;
  if (typeof r.map !== 'string' || !Object.hasOwn(maps, r.map)) return [`rest.map '${String(r.map)}' is not a map of this game`];
  const size = maps[r.map] ;
  const inside = (v         , limit        )          => Number.isInteger(v) && (v          ) >= 0 && (v          ) < limit;
  return inside(r.x, size.width) && inside(r.y, size.height) ? [] : [`rest (${String(r.x)}, ${String(r.y)}) is not a tile of map '${r.map}', which is ${size.width} by ${size.height}`];
}

/** The creature at full vigor with every move at full uses. A species or move the project lacks leaves its part as it was. */
function mended(c          , state           )           {
  const kit = state.battleData;
  const species = kit?.species[c.species];
  if (!kit || !species) return c;
  return {
    ...c,
    vigor: statsOf(c, species).vigor,
    moves: c.moves.map(m => {
      const def = kit.moves[m.id];
      return def ? { id: m.id, uses: moveDetails(def).uses } : m;
    }),
  };
}

/** Heal the whole party: vigor and move uses back to full. Creatures in storage are not carried, so they are not healed. */
export function healParty(state           )       {
  state.party = state.party.map(c => mended(c, state));
}

/** Rest where the player stands: the party is healed and this tile of this map becomes the rest point. */
export function rest(state           )       {
  healParty(state);
  state.rest = { map: state.world.current, x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
}

/**
 * After a lost battle: heal the party, take the player to the rest point (on another map if need be),
 * and raise `party-recovered` with where they now stand. The walk in progress is dropped; flags,
 * items, exploration, captures and the rest point itself stay as they were.
 */
export function recoverFromDefeat(state           )       {
  healParty(state);
  const at = restPointOf(state);
  delete state.player.stepTo;
  delete state.player.walkCtl;
  switchMap(state, at.map, at.x, at.y);
  state.events.push({ type: 'party-recovered', map: at.map, x: at.x, y: at.y });
}
