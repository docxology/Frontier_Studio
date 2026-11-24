// The pause menu. Destinations that do not exist yet open a placeholder that
// names the backlog issue which builds them; each is replaced by its owner.

import { CLOSE, createScreen, POP, push, type MenuItem, type MenuScreen } from '../menu.ts';

/** A screen that says what is missing and which backlog key builds it. */
export function placeholder(title: string, key: string, what: string): MenuScreen {
  return createScreen({
    title,
    body: `${what} is not built yet. Backlog issue ${key} builds it.`,
    items: [{ label: 'Back', onConfirm: () => POP }],
  });
}

/** Pause-menu entries and the backlog issue behind each destination. */
export const PAUSE_DESTINATIONS: ReadonlyArray<readonly [label: string, key: string, what: string]> = [
  ['Party', 'C-06', 'The party screen'],
  ['Bag', 'C-08', 'The bag'],
  ['Index', 'C-06', 'The creature index'],
  ['World map', 'T-07', 'The world map'],
  ['Save', 'X-03', 'Saving'],
  ['Settings', 'Q-03', 'The settings screen'],
];

export function createPauseMenu(): MenuScreen {
  const items: MenuItem[] = PAUSE_DESTINATIONS.map(([label, key, what]) => ({
    label,
    detail: `Opens a placeholder until ${key} is done.`,
    onConfirm: () => push(placeholder(label, key, what)),
  }));
  items.push({ label: 'Resume', detail: 'Back to the game.', onConfirm: () => CLOSE });
  return createScreen({ title: 'Paused', items });
}
