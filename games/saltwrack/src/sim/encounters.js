// Meeting creatures while walking: on each tile entered that lies in an encounter
// zone, roll the zone's table with the game's own generator and queue an
// `encounter` event. The generator state is plain data in the game state, so a
// save and a replay carry it. Nothing here stops the player or starts a battle.

import { rollEncounter, tableForZone, zoneAt,                     } from '../world/encounters.js';
                                            

/** The tables a game plays with and the seed its generator starts from. */
                                 
                                             
                        
 

/** The generator state of a fresh game, taken from the project id so each project has its own luck. */
export function encounterSeedOf(projectId        )         {
  let h = 0x811c9dc5;
  for (let i = 0; i < projectId.length; i++) h = Math.imul(h ^ projectId.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** What a project contributes: its tables (none when it lists none) and its seed. */
export const encounterSetup = (project                                                                          )                 => ({
  tables: project.encounters ?? [],
  seed: encounterSeedOf(project.id),
});

/**
 * Roll for every `tile-entered` event queued at or after index `from` of the
 * state's event list (the step notes the length before tracking crossings).
 * `known` is whether the tile has been explored to the Mono stage or beyond.
 */
export function rollEncounters(state           , from        )       {
  const { map, events, encounters } = state;
  if (encounters.tables.length === 0) return;
  const crossed = events.slice(from);
  for (const event of crossed) {
    if (event.type !== 'tile-entered') continue;
    const zone = zoneAt(map, event.x, event.y);
    const table = zone === 0 ? undefined : tableForZone(encounters.tables, zone);
    if (!table) continue;
    const rolled = rollEncounter(table, encounters.rng);
    encounters.rng = rolled.rngState;
    if (!rolled.result) continue;
    const known = state.field.values[event.y * map.width + event.x]  >= state.tuning.stages.mono;
    events.push({ type: 'encounter', species: rolled.result.species, level: rolled.result.level, x: event.x, y: event.y, zone, known });
  }
}
