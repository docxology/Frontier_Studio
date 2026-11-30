// The pause menu. Destinations that do not exist yet open a placeholder that
// names the backlog issue which builds them; each is replaced by its owner. A page with only some
// of them (`PauseEnv.onlyReal`) shows just those.

import { CLOSE, createScreen, POP, push, type MenuItem, type MenuScreen } from '../menu.ts';
import { createBagScreen, type BagEnv } from './bag.ts';
import { createIndexScreen, type IndexEnv } from './index.ts';
import { createJournalScreen, type JournalEnv } from './journal.ts';
import { createPartyScreen, type PartyEnv } from './party.ts';
import { createSaveScreen, type SaveEnv } from './save.ts';
import { createSettingsScreen, type SettingsEnv } from './settings.ts';
import { createStorageScreen, type StorageEnv } from './storage.ts';
import { hasInterfaceString, t } from '../strings.ts';

/** A screen that says what is missing and which backlog key builds it. */
export function placeholder(title: string, key: string, what: string): MenuScreen {
  return createScreen({
    title,
    body: `${what} is not built yet. Backlog issue ${key} builds it.`,
    items: [{ label: t('common.back'), onConfirm: () => POP }],
  });
}

/** Pause-menu entries and the backlog issue behind each destination. */
export const PAUSE_DESTINATIONS: ReadonlyArray<readonly [label: string, key: string, what: string]> = [
  ['Party', 'C-06', 'The party screen'],
  ['Bag', 'C-08', 'The bag'],
  ['Index', 'C-06', 'The creature index'],
  ['Journal', 'C-13', 'The journal'],
  ['Storage', 'C-12', 'The storage screen'],
  ['World map', 'T-07', 'The world map'],
  ['Save', 'X-03', 'Saving'],
  ['Settings', 'Q-03', 'The settings screen'],
];

/** What the pause menu's real screens need. A destination whose part is absent opens its placeholder. */
export interface PauseEnv {
  readonly party?: PartyEnv;
  readonly index?: IndexEnv;
  readonly bag?: BagEnv;
  /** The journal (src/ui/screens/journal.ts). Without it Journal opens its placeholder. */
  readonly journal?: JournalEnv;
  /** The storage screen (src/ui/screens/storage.ts). Without it Storage opens its placeholder. */
  readonly storage?: StorageEnv;
  /** The settings screen (src/ui/screens/settings.ts). Without it Settings opens its placeholder. */
  readonly settings?: SettingsEnv;
  /** The save screen (src/ui/screens/save.ts). Without it Save opens its placeholder. */
  readonly save?: SaveEnv;
  /** True for a page that has only some destinations (the exported player): those with no real screen are left out of the menu instead of opening a placeholder. */
  readonly onlyReal?: boolean;
}

export function createPauseMenu(env: PauseEnv = {}): MenuScreen {
  const real = (label: string): (() => MenuScreen) | null =>
    label === 'Party' && env.party ? () => createPartyScreen(env.party!) : label === 'Index' && env.index ? () => createIndexScreen(env.index!) : label === 'Bag' && env.bag ? () => createBagScreen(env.bag!) : label === 'Journal' && env.journal ? () => createJournalScreen(env.journal!) : label === 'Storage' && env.storage ? () => createStorageScreen(env.storage!) : label === 'Settings' && env.settings ? () => createSettingsScreen(env.settings!) : label === 'Save' && env.save ? () => createSaveScreen(env.save!) : null;
  const items: MenuItem[] = PAUSE_DESTINATIONS.filter(([label]) => !env.onlyReal || real(label) !== null).map(([label, key, what]) => {
    const open = real(label);
    const shown = hasInterfaceString(`pause.${label}`) ? t(`pause.${label}`) : label; // a destination added without words shows its own label
    return {
      label: shown,
      detail: open ? t('pause.opens', { name: shown.toLowerCase() }) : t('pause.placeholder', { key }),
      onConfirm: () => push(open ? open() : placeholder(shown, key, what)),
    };
  });
  items.push({ label: t('pause.resume'), detail: t('pause.resumeDetail'), onConfirm: () => CLOSE });
  return createScreen({ title: t('pause.title'), items });
}
