// What the battle's Bag shows: the items the player holds that a battle could use, each with whether it
// can be used now and, when it cannot, why. Pure; reads the state and changes nothing. The rule is in
// src/rules/battle-items.ts and the action it makes is `{ kind: 'item', index }` (src/sim/battles.ts).

import { itemProblem,             } from '../rules/battle.js';
import { MAX_BATTLE_ITEMS } from '../rules/battle-items.js';
                                            

                            
                      
                        
                               
                         
                                 
                          
                                                                  
                           
                                 
 

/** The held items a battle can use (a key has no use of its own and is left out), in the project's order. Empty when no battle is on or the project declares no items. */
export function battleBag(state           )                       {
  const battle = state.battle;
  const kit = state.battleData;
  if (!battle || !kit?.items) return [];
  const out              = [];
  kit.items.slice(0, MAX_BATTLE_ITEMS).forEach((item, index) => {
    const count = state.progress.inventory[item.id] ?? 0;
    if (count < 1 || item.kind === 'key') return;
    const reason = itemProblem(battle, 0, index, kit);
    out.push({ id: item.id, name: item.name, description: item.description ?? '', count, action: { kind: 'item', index }, usable: reason === null, reason });
  });
  return out;
}
