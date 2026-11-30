// A game state made in Node and written, through the real save store, into the storage a stand-in page will open:
// the way a test gives the player "a page closed and opened again" without playing for it.

import { prefixed, SAVE_PREFIX } from '../../src/player/saves.ts';
import { createSaveStore, type SaveStorage } from '../../src/runtime/storage.ts';
import type { GameState } from '../../src/sim/state.ts';
import { bootFromDisk } from './project.ts';

/** The storage object a page sees, over the Map a stand-in page was given. */
export const mapStorage = (map: Map<string, string>): SaveStorage => ({
  getItem: k => map.get(k) ?? null,
  setItem: (k, v) => void map.set(k, v),
  removeItem: k => void map.delete(k),
});

/** Boot the fixture game, let `change` alter its state, and write that state as the player's autosave into `map`. Returns the state written. */
export function seedSave(map: Map<string, string>, change: (state: GameState) => void = () => {}, options: { readonly now?: number; readonly format?: number } = {}): GameState {
  const { project, state } = bootFromDisk();
  change(state);
  const store = createSaveStore(() => prefixed(mapStorage(map)), { now: () => options.now ?? 1_700_000_000_000 });
  store.write('auto', state, project);
  if (options.format !== undefined) {
    const key = [...map.keys()].find(k => k.startsWith(SAVE_PREFIX) && k.endsWith('.auto'))!;
    const envelope = JSON.parse(map.get(key)!);
    envelope.save.format = options.format;
    map.set(key, JSON.stringify(envelope));
  }
  return state;
}
