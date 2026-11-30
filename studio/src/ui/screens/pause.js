// The pause menu. Destinations that do not exist yet open a placeholder that
// names the backlog issue which builds them; each is replaced by its owner. A page with only some
// of them (`PauseEnv.onlyReal`) shows just those.

import { CLOSE, createScreen, POP, push,                                } from '../menu.js';
import { createBagScreen,             } from './bag.js';
import { createIndexScreen,               } from './index.js';
import { createJournalScreen,                 } from './journal.js';
import { createPartyScreen,               } from './party.js';
import { createSaveScreen,              } from './save.js';
import { createSettingsScreen,                  } from './settings.js';
import { createStorageScreen,                 } from './storage.js';
import { hasInterfaceString, t } from '../strings.js';

/** A screen that says what is missing and which backlog key builds it. */
export function placeholder(title        , key        , what        )             {
  return createScreen({
    title,
    body: `${what} is not built yet. Backlog issue ${key} builds it.`,
    items: [{ label: t('common.back'), onConfirm: () => POP }],
  });
}

/** Pause-menu entries and the backlog issue behind each destination. */
export const PAUSE_DESTINATIONS                                                                     = [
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
                           
                            
                            
                        
                                                                                           
                                
                                                                                                  
                                
                                                                                                     
                                  
                                                                                         
                          
                                                                                                                                                                    
                              
 

export function createPauseMenu(env           = {})             {
  const real = (label        )                            =>
    label === 'Party' && env.party ? () => createPartyScreen(env.party ) : label === 'Index' && env.index ? () => createIndexScreen(env.index ) : label === 'Bag' && env.bag ? () => createBagScreen(env.bag ) : label === 'Journal' && env.journal ? () => createJournalScreen(env.journal ) : label === 'Storage' && env.storage ? () => createStorageScreen(env.storage ) : label === 'Settings' && env.settings ? () => createSettingsScreen(env.settings ) : label === 'Save' && env.save ? () => createSaveScreen(env.save ) : null;
  const items             = PAUSE_DESTINATIONS.filter(([label]) => !env.onlyReal || real(label) !== null).map(([label, key, what]) => {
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
