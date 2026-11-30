// Saved games in the exported player: what the start card offers when this browser holds a save of the game, the
// autosave while it is played, and the Save screen's two actions. Pure: the browser's storage and the game are passed
// in, so a Node test drives it. The format of a save is `SAVE_FORMAT` in src/sim/save.ts and its slots and storage are
// src/runtime/storage.ts, the same ones the studio's Playtest uses; the player keeps its own copy under its own prefix
// (`SAVE_PREFIX`), because the studio and a game can be served from one origin and must not overwrite each other.
//
// The player has one save, the `auto` slot. Nothing is written until the player has chosen on the start card, so
// a page that is opened and closed again never replaces a save with a fresh game.

import type { Project } from '../content/project.ts';
import { SaveStorageError, createAutosave, createSaveStore, type SaveStorage } from '../runtime/storage.ts';
import { SaveError, loadGame } from '../sim/save.ts';
import type { GameState } from '../sim/state.ts';
import type { SaveEnv } from '../ui/screens/save.ts';
import { t } from '../ui/strings.ts';

/** What the browser's storage keys of the player's saves start with, so the studio's saves of the same game (same origin) are not touched. */
export const SAVE_PREFIX = 'frontier-player.';

/** `storage` with every key put under `prefix`. */
export const prefixed = (storage: SaveStorage, prefix: string = SAVE_PREFIX): SaveStorage => ({
  getItem: key => storage.getItem(prefix + key),
  setItem: (key, value) => storage.setItem(prefix + key, value),
  removeItem: key => storage.removeItem(prefix + key),
});

/** What the start card offers. `saved`: a save that can be continued. `blocked`: a save is there but cannot be used (a newer format, damaged, another version of the game), with a sentence saying why. */
export type Offer =
  | { readonly kind: 'fresh' }
  | { readonly kind: 'saved'; readonly time: number; readonly savedAt: number }
  | { readonly kind: 'blocked'; readonly reason: string };

/** The game the saves are of. `state` is replaced when a save is continued. */
export interface PlayedGame {
  readonly project: Project;
  state: GameState;
}

export interface PlayerSaves extends SaveEnv {
  /** What the card offers; decided when this was made. */
  readonly offer: Offer;
  /** True once the player has chosen on the card: from then on the game is autosaved. */
  readonly active: boolean;
  /** True after New game was chosen once with a save there: choosing it again erases the save. */
  readonly confirming: boolean;
  /**
   * The player chose on the card. `continue` puts the saved game into `game.state` (and starts a new one when there is nothing to continue).
   * `new` starts afresh; with a save there it first returns `confirm` and erases the save only when it is chosen again. Returns `began` when the game has begun.
   */
  begin(choice: 'continue' | 'new'): 'began' | 'confirm';
  /** Count `dt` seconds of play toward the next autosave. */
  tick(dt: number): void;
  /** Autosave now (the page is being hidden), when something changed. */
  flush(): void;
}

/**
 * Open the saves of `game`. `open` may throw (storage blocked); `report` receives each distinct autosave problem once.
 */
export function createPlayerSaves(open: () => SaveStorage, game: PlayedGame, report: (message: string) => void): PlayerSaves {
  const store = createSaveStore(() => prefixed(open()));
  const autosave = createAutosave(store, report);
  const id = game.project.id;
  let resumed: GameState | null = null;
  const peek = (): Offer => {
    const blocked = store.unavailable();
    if (blocked !== null) return { kind: 'fresh' };
    try {
      const data = store.read(id, 'auto');
      if (data === null) return { kind: 'fresh' };
      resumed = loadGame(data, game.project, game.state.map, game.state.tuning);
      const slot = store.list(id).find(s => s.slot === 'auto');
      return slot?.state === 'saved' ? { kind: 'saved', time: slot.time, savedAt: slot.savedAt } : { kind: 'saved', time: data.time, savedAt: 0 };
    } catch (e) {
      if (e instanceof SaveStorageError || e instanceof SaveError) return { kind: 'blocked', reason: e.message };
      throw e;
    }
  };
  const offer = peek();
  let active = false;
  let on = true; // false after the save was cleared on purpose, until the player saves again
  let confirming = false;
  const writing = (): boolean => active && on && game.state.time > 0;
  const failed = (e: unknown): string => {
    if (e instanceof SaveStorageError || e instanceof SaveError) return t('save.failed', { reason: e.message });
    throw e;
  };
  return {
    offer,
    get active() { return active; },
    get confirming() { return confirming; },
    begin(choice) {
      if (choice === 'continue' && offer.kind === 'saved' && resumed !== null) {
        game.state = resumed;
        resumed = null;
        confirming = false;
        active = true;
        return 'began';
      }
      if (offer.kind !== 'fresh' && !confirming) {
        confirming = true;
        return 'confirm';
      }
      if (offer.kind !== 'fresh') store.remove(id, 'auto'); // the player asked twice to erase it
      confirming = false;
      active = true;
      return 'began';
    },
    tick(dt) {
      if (writing()) autosave.tick(game, dt);
    },
    flush() {
      if (writing()) autosave.flush(game);
    },
    save() {
      try {
        store.write('auto', game.state, game.project);
      } catch (e) {
        return failed(e);
      }
      on = true;
      return t('save.saved');
    },
    clear() {
      try {
        store.remove(id, 'auto');
      } catch (e) {
        return failed(e);
      }
      on = false;
      return t('save.cleared');
    },
    hasSave() {
      try {
        return store.list(id).some(s => s.slot === 'auto' && s.state !== 'empty');
      } catch (e) {
        if (e instanceof SaveStorageError) return false; // storage that cannot be read holds nothing to clear
        throw e;
      }
    },
  };
}
