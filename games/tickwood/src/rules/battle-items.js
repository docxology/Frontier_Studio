// Using a bag item in battle: the player's turn action `item`. Pure and original; the rule and the
// reasons for it are in docs/RULES.md ("Items in battle"). The resolver (src/rules/battle.ts) reads
// this file for what an item does to the creature in play and to the odds of the next capture
// attempt; the simulation (src/sim/battles.ts) spends the item from the inventory.

import { captureShift, useItem,                              } from './items.js';
                                                           

/** An item is named in a battle by its position in the project's `items` list; only the first this many can be used, so the position fits a recorded action code. */
export const MAX_BATTLE_ITEMS = 40;
/** The most percentage points the lens can have been steadied by when an attempt is made. */
export const MAX_LENS_SHIFT = 50;

/** What a battle item needs to know of the battle now. */
                                
                                                                 
                       
                                                 
                                    
                                                            
                              
                                
                                                                                 
                             
 

                                                             

                           
     
                        
                                        
                                                                          
                                  
                                                     
                              
                                                                         
                                 
                                                             
                                                                           
     
                                                    

/** Use `item` for the player in the battle described by `situation`: what changes, or a refusal that is a sentence. Never changes its input. */
export function useBattleItem(item          , situation               )                {
  if (situation.side !== 0) return { ok: false, reason: 'only the player has a bag' };
  if (situation.phase !== 'choose') return { ok: false, reason: 'an item is used when a turn is being chosen' };
  const { creature, species } = situation;
  if (item.kind === 'lens-filter') {
    if (situation.kind !== 'wild') return { ok: false, reason: `${item.name} only helps with a wild creature` };
    const shift = Math.min(MAX_LENS_SHIFT, situation.lensShift + captureShift(item));
    if (shift <= situation.lensShift) return { ok: false, reason: 'the lens is already as steady as it will get' };
    return { ok: true, effect: 'lens', creature, healed: 0, lensShift: shift };
  }
  const used = useItem(item, creature, { where: 'battle', species });
  if (!used.ok) return used;
  if (item.kind === 'tonic') return { ok: true, effect: 'heal', creature: used.creature, healed: used.creature.vigor - creature.vigor, lensShift: situation.lensShift };
  return { ok: true, effect: 'whetstone', creature, healed: 0, lensShift: situation.lensShift, ...(used.boost ? { boost: used.boost } : {}) };
}

/** Why `item` cannot be used now, as a sentence, or null when it can. */
export function itemRefusal(item                      , situation               )                {
  if (!item) return 'there is no such item to use';
  const result = useBattleItem(item, situation);
  return result.ok ? null : result.reason;
}
