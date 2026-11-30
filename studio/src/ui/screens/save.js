// The Save screen of the pause menu: save now, and clear the saved game. It holds no storage: the page hands it a
// `SaveEnv` (the exported player's is built by `player/saves.ts`) and every row reads and writes through it. What a
// row did is said on its detail line, under the list, so the result is on the screen where the player pressed it.

import { createScreen, POP, STAY,                                } from '../menu.js';
import { t } from '../strings.js';

                          
                                                                                                    
                              
                                                               
                               
                                                  
                                  
 

/** The Save screen for `env`. Clearing asks twice: the first press changes the row, the second erases. */
export function createSaveScreen(env         )             {
  let said                = null;
  let sure = false;
  const items             = [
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
