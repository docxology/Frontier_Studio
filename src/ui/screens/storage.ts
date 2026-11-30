// The storage screen: the creatures kept beyond the party. The top row deposits a party member, and each stored creature
// opens a page that brings it back. The rules (src/rules/party.ts: the party never becomes unable to act, and holds only
// as many as the game's rules allow) are reached through `StorageEnv`, because this layer may not import them.

import { LINE_HEIGHT } from '../../render/font.ts';
import type { GameState } from '../../sim/state.ts';
import { createScreen, POP, push, STAY, type MenuAction, type MenuItem, type MenuScreen } from '../menu.ts';
import { t } from '../strings.ts';
import { cardText, drawRowGauge, type Creature, type CreatureCard } from './party.ts';

/** Each returns null when done, or the reason it was refused. `at` is a position in the party (`deposit`) or in storage (`withdraw`). */
export interface StorageOps {
  withdraw(at: number): string | null;
  deposit(at: number): string | null;
}

export interface StorageEnv {
  /** The live state, read each time because a load replaces it. */
  readonly state: () => GameState;
  readonly card: (creature: Creature) => CreatureCard;
  /** How many creatures storage holds at most. */
  readonly capacity: number;
  readonly ops: StorageOps;
}

const short = (name: string): string => (name.length > 9 ? name.slice(0, 8) + '.' : name);
const notice = (title: string, text: string): MenuScreen => createScreen({ title, body: text, items: [{ label: t('common.back'), onConfirm: () => POP }] });

export function createStorageScreen(env: StorageEnv): MenuScreen {
  const items: MenuItem[] = [];
  const summary = (): string => {
    const state = env.state();
    return t('storage.summary', { party: state.party.length, size: state.rules.partySize, stored: state.storage.length, capacity: env.capacity });
  };

  /** One result of an operation: the reason on a page of its own, or the list rebuilt and this page left. */
  const settle = (reason: string | null, name: string, pages: number): MenuAction => {
    if (reason !== null) return push(notice(t('storage.notPossible'), t('storage.stays', { name, reason })));
    refresh();
    return { kind: 'pop', count: pages };
  };

  const withdrawPage = (at: number): MenuScreen => {
    const card = env.card(env.state().storage[at]!);
    return createScreen({
      title: card.name,
      body: cardText(card),
      items: [
        { label: t('storage.withdraw'), detail: t('storage.withdrawDetail'), onConfirm: () => settle(env.ops.withdraw(at), card.name, 1) },
        { label: t('common.back'), onConfirm: () => POP },
      ],
      rows: 2,
    });
  };

  const depositPage = (): MenuScreen => {
    const rows = env.state().party.map((creature, at) => {
      const card = env.card(creature);
      return { label: `${short(card.name)} ${t('party.levelShort')}${card.level}`, detail: t('storage.depositDetail'), onConfirm: () => settle(env.ops.deposit(at), card.name, 1) };
    });
    return createScreen({ title: t('storage.depositTitle'), items: [...rows, { label: t('common.back'), onConfirm: () => POP }], rows: 6 });
  };

  const refresh = (): void => {
    const state = env.state();
    items.length = 0;
    items.push({ label: t('storage.deposit'), detail: t('storage.depositDetail'), onConfirm: () => push(depositPage()) });
    state.storage.forEach((creature, at) => {
      const card = env.card(creature);
      items.push({
        label: `${short(card.name)} ${t('party.levelShort')}${card.level}`,
        detail: t('party.rowDetail', { vigor: card.vigor, max: card.maxVigor, stored: state.storage.length }),
        onConfirm: () => push(withdrawPage(at)),
      });
    });
    if (state.storage.length === 0) items.push({ label: t('storage.none'), enabled: false, onConfirm: () => STAY });
    screen.body = summary();
    screen.cursor = Math.max(0, Math.min(screen.cursor, items.length - 1));
  };

  const screen = createScreen({
    title: t('storage.title'),
    body: summary(),
    items,
    rows: 6,
    draw: (frame, panel, s) => {
      const state = env.state();
      for (let row = 0; row < s.rows; row++) {
        const creature = state.storage[s.scroll + row - 1];
        if (creature && s.scroll + row >= 1) drawRowGauge(frame, panel, panel.listTop + row * LINE_HEIGHT, env.card(creature));
      }
    },
  });
  refresh();
  return screen;
}
