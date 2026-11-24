// Deeds in the game: requested by the step (a beacon held) or by event handlers (a capture, a finished task),
// applied at one place in the step. Rules code never touches the field; it asks here.

import { applyDeed, type Deed } from '../world/deeds.ts';
import type { GameState } from './state.ts';

/** Ask for a deed. It takes effect at the next step, once; a held deed (a beacon) is asked for again each step. */
export function requestDeed(state: GameState, deed: Deed): void {
  state.deeds.push(deed);
}

/** Apply every requested deed for a step of `dt` seconds, then clear the list. Called by the step. */
export function applyDeeds(state: GameState, dt: number): void {
  for (const deed of state.deeds) applyDeed(state.field, state.map, deed, dt);
  state.deeds.length = 0;
}
