// Interaction: what happens when the player presses the interact key. The target is
// the entity `interactionTarget` names (nearest along the facing, within reach), the
// same in both views because it is decided here and nowhere else.

import { interactionTarget, type Entity } from '../world/entities.ts';
import type { GameState } from './state.ts';

/** The entity the player would interact with now, or null. Views use this to mark it. */
export const facedEntity = (state: GameState): Entity | null => interactionTarget(state.entities, state.player);

/** Interact with the faced entity: queue an `entity-interacted` event for it. Returns it, or null when there is none. */
export function interact(state: GameState): Entity | null {
  const target = facedEntity(state);
  if (!target?.interact) return null;
  state.events.push({ type: 'entity-interacted', id: target.id, kind: target.kind, x: Math.floor(target.x), y: Math.floor(target.y), text: target.interact.text });
  return target;
}
