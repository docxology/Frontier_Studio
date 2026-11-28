// Deeds in the game: requested by the step (a beacon held) or by event handlers (a capture, a finished task),
// applied at one place in the step. Rules code never touches the field; it asks here.

import { applyDeed,           } from '../world/deeds.js';
import { applyGrowth } from './growth.js';
                                            

/** Ask for a deed. It takes effect at the next step, once; a held deed (a beacon) is asked for again each step. */
export function requestDeed(state           , deed      )       {
  state.deeds.push(deed);
}

/** Apply every requested deed for a step of `dt` seconds, then clear the list. Called by the step. */
export function applyDeeds(state           , dt        )       {
  for (const deed of state.deeds) {
    // A deed that names another map opens that map's exploration, though the player is elsewhere.
    const slot = deed.map !== undefined && deed.map !== state.world.current ? state.world.maps[deed.map] : undefined;
    applyDeed(slot?.field ?? state.field, slot?.map ?? state.map, deed, dt);
  }
  // A one-shot deed (a finished task, a capture, a script's deed, possibly on another map) can raise a region's attunement
  // with no tile near the player reaching a stage, so the step's own check would not see it (src/sim/growth.ts).
  if (state.deeds.some(deed => !deed.rises)) applyGrowth(state);
  state.deeds.length = 0;
}
