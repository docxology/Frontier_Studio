// What the game shows as pixels, said again as text, so a screen reader can follow it: a script's page, the row a
// menu's cursor is on, the line a battle tells and the choice it waits on, a notice, a hint, the prompt at something
// that can be used. Pure and headless: this module only decides the words and when a change is worth saying. The page
// writes what `take()` returns into a live region of its own (player.html's `live`), so nothing here names the page.
//
// A source is watched under a key, once a frame: its text is said when it changes, and said again if it goes away and
// comes back. A message that has no key (a save's result) is just said.

                                                
import { topScreen,                 } from './menu.js';
import { t } from './strings.js';

                            
                                                     
                          
                                                                                                                                                                                                                                      
                                                                 
                                                              
                   
 

export function createAnnouncer()            {
  const said = new Map                ();
  let queue           = [];
  return {
    say(text) {
      if (text.trim() !== '') queue.push(text);
    },
    watch(key, text, spoken = text ?? '') {
      if (text === null || text.trim() === '') {
        said.delete(key);
        return;
      }
      if (said.get(key) === text) return;
      said.set(key, text);
      queue.push(spoken);
    },
    take() {
      const out = queue;
      queue = [];
      return out;
    },
  };
}

/** A screen as text: its title, any body (only when `withBody`: it is read when the screen opens, not again at every row), the row the cursor is on with its place in the list, and that row's detail. */
export function describeScreen(screen            , withBody = true)         {
  const parts = [screen.title];
  if (withBody && screen.body !== undefined && screen.body.trim() !== '') parts.push(screen.body);
  const item = screen.items[screen.cursor];
  if (item !== undefined) {
    parts.push(t('live.row', { label: item.label, n: screen.cursor + 1, total: screen.items.length }));
    if (item.detail !== undefined) parts.push(item.detail);
  }
  return parts.map(p => (/[.!?]$/.test(p) ? p : `${p}.`)).join(' ');
}

/** What a battle shows now as text: the line being told, else the menu it waits on. Null when it shows neither. */
export function describeBattle(screen                     )                {
  if (screen === null) return null;
  if (screen.line !== null) return screen.line.text;
  const top = screen.menu === null ? null : topScreen(screen.menu);
  return top === null ? null : `${t('live.battleChoice')}. ${describeScreen(top)}`;
}
