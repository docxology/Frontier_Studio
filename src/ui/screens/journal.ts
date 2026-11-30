// The journal: the tasks of the game. The ones still to do come first, each with its hint (one line, when the project gives
// one) under the list; the finished ones are below. A task is open from the start of the game until its condition holds, so a
// player who returns after a day finds every goal and what to do next. The words come from the project, translated, through
// `JournalEnv`, because this layer may not import the content.

import type { GameState } from '../../sim/state.ts';
import { createScreen, POP, push, STAY, type MenuItem, type MenuScreen } from '../menu.ts';
import { t } from '../strings.ts';

/** A task as the journal shows it, in the language in use. */
export interface JournalEntry {
  readonly id: string;
  readonly name: string;
  /** One line saying what to do next; null when the project gives none. */
  readonly hint: string | null;
  /** True once the task is done. */
  readonly done: boolean;
}

export interface JournalEnv {
  /** The live state, read each time because a load replaces it. */
  readonly state: () => GameState;
  /** Every task of the project, in its order, with its words in the language in use. */
  readonly entries: () => readonly JournalEntry[];
}

/** The open tasks, then the finished ones, each in the project's order. */
export const journalOrder = (entries: readonly JournalEntry[]): JournalEntry[] => [...entries.filter(e => !e.done), ...entries.filter(e => e.done)];

export function createJournalScreen(env: JournalEnv): MenuScreen {
  const entries = journalOrder(env.entries());
  const open = entries.filter(e => !e.done).length;
  const page = (entry: JournalEntry): MenuScreen =>
    createScreen({
      title: entry.name,
      body: entry.done ? t('journal.finishedDetail') : entry.hint ?? t('journal.noHint'),
      items: [{ label: t('common.back'), onConfirm: () => POP }],
    });
  const items: MenuItem[] = entries.map(entry => ({
    label: entry.done ? t('journal.finished', { name: entry.name }) : entry.name,
    detail: entry.done ? t('journal.finishedDetail') : entry.hint ?? t('journal.noHint'),
    onConfirm: () => push(page(entry)),
  }));
  if (items.length === 0) items.push({ label: t('journal.none'), enabled: false, onConfirm: () => STAY });
  return createScreen({ title: t('journal.title'), body: t('journal.summary', { open, done: entries.length - open }), items, rows: 6 });
}
