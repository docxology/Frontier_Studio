// Switching views, in one place: the step and the battle step both call it, so the switch means the
// same thing while a battle is on. `setView` (a direct choice, number keys 1 to 3) wins over
// `toggleView` (the cycle: top-down, chase, first person, top-down). Choosing the view already
// showing changes nothing and raises no event.

import type { GameState, Intent } from './state.ts';
import { nextView } from './state.ts';

/** The view an intent asks for given the view now showing, or null when it asks for no change. */
export function requestedView(intent: Intent, current: GameState['view']): GameState['view'] | null {
  const wanted = intent.setView ?? (intent.toggleView ? nextView(current) : null);
  return wanted === null || wanted === current ? null : wanted;
}

/** Apply the view switch an intent asks for, if any, and say so with a `view-changed` event. */
export function switchView(state: GameState, intent: Intent): void {
  const next = requestedView(intent, state.view);
  if (next === null) return;
  const from = state.view;
  state.view = next;
  state.events.push({ type: 'view-changed', view: next, from });
}
