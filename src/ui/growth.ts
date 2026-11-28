// What the player is told when a creature changes form (`creature-changed`, src/sim/growth.ts):
// one line for the change and one for the moves the new form knew at once. The words are the
// interface strings `growth.changed` and `growth.learned`; species and move names are shown in
// the active language (`tr`), so the text is translated as it is shown and never in the simulation.

import { moveNameKey, speciesNameKey } from '../core/textkeys.ts';
import type { GameState, SimEvent } from '../sim/state.ts';
import { t, tr } from './strings.ts';

/** The lines of a `creature-changed` event, in the active language. Empty when the game has no battle data to name species by. */
export function growthLines(event: Extract<SimEvent, { type: 'creature-changed' }>, state: Pick<GameState, 'battleData'>): string[] {
  const kit = state.battleData;
  if (!kit) return [];
  const species = (id: string): string => tr(speciesNameKey(id), kit.speciesNames[id] ?? id);
  const lines = [t('growth.changed', { from: species(event.from), into: species(event.into), level: event.level })];
  if (event.learned.length > 0) lines.push(t('growth.learned', { name: species(event.into), moves: event.learned.map(id => tr(moveNameKey(id), kit.moveNames[id] ?? id)).join(', ') }));
  return lines;
}
