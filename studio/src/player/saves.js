// Saved games in the exported player: what the start card offers when this browser holds a save of the game, the
// autosave while it is played, and the Save screen's two actions. Pure: the browser's storage and the game are passed
// in, so a Node test drives it. The format of a save is `SAVE_FORMAT` in src/sim/save.ts and its slots and storage are
// src/runtime/storage.ts, the same ones the studio's Playtest uses; the player keeps its own copy under its own prefix
// (`SAVE_PREFIX`), because the studio and a game can be served from one origin and must not overwrite each other.
//
// The player has one save, the `auto` slot. Nothing is written until the player has chosen on the start card, so
// a page that is opened and closed again never replaces a save with a fresh game.

                                                     
import { SaveStorageError, createAutosave, createSaveStore,                  } from '../runtime/storage.js';
import { SaveError, loadGame } from '../sim/save.js';
                                                 
                                                     
import { t } from '../ui/strings.js';

/** What the browser's storage keys of the player's saves start with, so the studio's saves of the same game (same origin) are not touched. */
export const SAVE_PREFIX = 'frontier-player.';

/** `storage` with every key put under `prefix`. */
export const prefixed = (storage             , prefix         = SAVE_PREFIX)              => ({
  getItem: key => storage.getItem(prefix + key),
  setItem: (key, value) => storage.setItem(prefix + key, value),
  removeItem: key => storage.removeItem(prefix + key),
});

/** What the start card offers. `saved`: a save that can be continued. `blocked`: a save is there but cannot be used (a newer format, damaged, another version of the game), with a sentence saying why. */
                   
                              
                                                                               
                                                          

/** The game the saves are of. `state` is replaced when a save is continued. */
                             
                            
                   
 

                                              
                                                          
                        
                                                                                         
                           
                                                                                                  
                               
     
                                                                                                                                             
                                                                                                                                                                 
     
                                                         
                                                             
                         
                                                                         
                
 

/**
 * Open the saves of `game`. `open` may throw (storage blocked); `report` receives each distinct autosave problem once.
 */
export function createPlayerSaves(open                   , game            , report                           )              {
  const store = createSaveStore(() => prefixed(open()));
  const autosave = createAutosave(store, report);
  const id = game.project.id;
  let resumed                   = null;
  const peek = ()        => {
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
  const writing = ()          => active && on && game.state.time > 0;
  const failed = (e         )         => {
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
