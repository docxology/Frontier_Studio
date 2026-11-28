// Lines the game says on its own account, not a script's: a creature has changed form (`creature-changed`) and, for a
// page that wants it, that a lost battle brought the player back to the last place rested (`party-recovered`). A
// script's `say` and these use the one box a page has, and a box replaces the one open, so a notice shown at the
// moment it happens could cover a script's page the player had not read (and closing it would confirm that page
// unseen). So notices wait in a queue and are shown one at a time, each only when nothing else is being said: no
// box open, no script running or waiting to run, no battle on. Their words are made when they are shown, in the
// language of that moment. Pure: the page says when it is ready and what showing means.

                                                 
                                                 
import { growthLines } from './growth.js';
import { t } from './strings.js';

                          
                               
                           
                                                                                                                 
                                                                          
 

/** Collect the notices from `bus`. `state` is read when a notice is made (a load replaces it). `recovery` also collects `party-recovered`. */
export function createNotices(bus          , state                 , { recovery = false }                                  = {})          {
  const queue                                 = [];
  bus.on('creature-changed', e => void queue.push(() => growthLines(e, state())));
  if (recovery) bus.on('party-recovered', () => void queue.push(() => [t('rest.recovered')]));
  return {
    get pending() {
      return queue.length;
    },
    release(ready, show) {
      if (!ready) return;
      // A notice with nothing to say (a game with no battle data to name species by) is dropped, and the next is shown.
      for (let made = queue.shift(); made !== undefined; made = queue.shift()) {
        const lines = made();
        if (lines.length > 0) return show(lines);
      }
    },
  };
}
