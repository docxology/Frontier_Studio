// The bag: the items the player holds, with counts. Confirm opens an item's page with its
// description and, for an item that can be used on a creature outside battle, one row for each
// party member. The rules (src/rules/items.ts) are reached through `BagEnv`, because this layer
// may not import them.

import { LINE_HEIGHT } from '../../render/font.ts';
import type { GameState } from '../../sim/state.ts';
import { createScreen, POP, push, STAY, type MenuItem, type MenuScreen } from '../menu.ts';
import { drawRowGauge, type Creature, type CreatureCard } from './party.ts';

/** An item the player holds, as the screen shows it. */
export interface BagEntry {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly count: number;
  /** Whether it can be used on a party member outside battle. */
  readonly usable: boolean;
}

export interface BagEnv {
  /** The live state, read each time because a load replaces it. */
  readonly state: () => GameState;
  readonly card: (creature: Creature) => CreatureCard;
  /** What is held, in a steady order, each with a count of at least 1. */
  readonly entries: () => readonly BagEntry[];
  /** Uses one `id` on the party member at `at`. `ok` is false when refused, and `message` is a sentence either way. */
  readonly use: (id: string, at: number) => { readonly ok: boolean; readonly message: string };
}

const notice = (title: string, text: string): MenuScreen => createScreen({ title, body: text, items: [{ label: 'Back', onConfirm: () => POP }] });

export function createBagScreen(env: BagEnv): MenuScreen {
  const items: MenuItem[] = [];

  const page = (id: string): MenuScreen => {
    const entryOf = (): BagEntry | undefined => env.entries().find(e => e.id === id);
    const first = entryOf()!;
    const rows: MenuItem[] = [];
    const build = (): void => {
      rows.length = 0;
      const held = entryOf()?.count ?? 0;
      const party = env.state().party;
      if (first.usable && party.length > 0) {
        party.forEach((creature, at) => {
          const card = env.card(creature);
          rows.push({
            label: `Use on ${card.name} L${card.level}`,
            detail: `Vigor ${card.vigor}/${card.maxVigor}. ${held} held.`,
            enabled: held > 0,
            onConfirm: () => {
              const result = env.use(id, at);
              refresh(bag.cursor);
              build();
              return push(notice(result.ok ? 'Used' : 'Not possible', result.message));
            },
          });
        });
      } else rows.push({ label: first.usable ? '(no creatures)' : 'Cannot be used here', detail: first.usable ? 'Nobody to use it on.' : 'It is used elsewhere.', enabled: false, onConfirm: () => STAY });
      rows.push({ label: 'Back', onConfirm: () => POP });
    };
    build();
    return createScreen({
      title: first.name,
      body: first.description,
      items: rows,
      rows: 5,
      draw: (frame, panel, s) => {
        const party = env.state().party;
        if (!first.usable) return;
        for (let row = 0; row < s.rows; row++) {
          const creature = party[s.scroll + row];
          if (creature) drawRowGauge(frame, panel, panel.listTop + row * LINE_HEIGHT, env.card(creature));
        }
      },
    });
  };

  const refresh = (cursor = 0): void => {
    items.length = 0;
    for (const e of env.entries()) items.push({ label: `${e.name} x${e.count}`, detail: e.description, onConfirm: () => push(page(e.id)) });
    if (items.length === 0) items.push({ label: '(empty)', detail: 'Nothing is carried yet.', enabled: false, onConfirm: () => STAY });
    bag.cursor = Math.max(0, Math.min(cursor, items.length - 1));
  };

  const bag = createScreen({ title: 'Bag', items, rows: 6 });
  refresh();
  return bag;
}
