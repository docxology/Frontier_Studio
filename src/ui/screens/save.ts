// The Save screen of the pause menu: save now, and clear the saved game. It holds no storage: the page hands it a
// `SaveEnv` (the exported player's is built by `player/saves.ts`) and every row reads and writes through it. What a
// row did is said on its detail line, under the list, so the result is on the screen where the player pressed it.

import { createScreen, POP, STAY, type MenuItem, type MenuScreen } from '../menu.ts';
import { t } from '../strings.ts';

export interface SaveEnv {
  /** Write the game now. Returns what to tell the player (a sentence, whether it worked or not). */
  readonly save: () => string;
  /** Erase the saved game. Returns what to tell the player. */
  readonly clear: () => string;
  /** True when there is a saved game to clear. */
  readonly hasSave: () => boolean;
}

/** The Save screen for `env`. Clearing asks twice: the first press changes the row, the second erases. */
export function createSaveScreen(env: SaveEnv): MenuScreen {
  let said: string | null = null;
  let sure = false;
  const items: MenuItem[] = [
    {
      get label() { return t('save.now'); },
      get detail() { return said ?? t('save.nowDetail'); },
      onConfirm: () => {
        sure = false;
        said = env.save();
        return STAY;
      },
    },
    {
      get label() { return t(sure ? 'save.reallyClear' : 'save.clear'); },
      get detail() { return sure ? t('save.reallyClearDetail') : (said ?? t('save.clearDetail')); },
      get enabled() { return sure || env.hasSave(); },
      onConfirm: () => {
        if (!sure) {
          sure = true;
          return STAY;
        }
        sure = false;
        said = env.clear();
        return STAY;
      },
    },
    { label: t('common.back'), onConfirm: () => POP },
  ];
  return createScreen({ title: t('save.title'), items });
}
