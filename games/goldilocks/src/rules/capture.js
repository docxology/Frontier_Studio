// Capture: attuning the lantern-lens to a creature in a wild battle. Pure and seeded: the odds
// are a plain function of what is known, and the outcome is one draw from a generator the caller
// owns. The formulas and the reasons for them are in docs/RULES.md.

import * as trig from '../core/trig.js';

/** What the odds are made of. */
                               
                                                     
                         
                            
                                                                                      
                                      
                                                                                            
                                  
                                                                                                   
                               
                                                                                                                               
                          
 

                                 
                                                                                   
                        
                                                    
                        
                            
 

/** No attempt is hopeless and none is certain. */
export const CAPTURE_FLOOR = 0.05;
export const CAPTURE_CEILING = 0.95;
/** How much each ingredient adds to the pull; they sum to 1. */
export const WEAKNESS_WEIGHT = 0.5;
export const ACCORD_WEIGHT = 0.3;
export const FAMILIARITY_WEIGHT = 0.2;
/** What a game may tune about the odds (src/rules/ruleset.ts): the floor, the ceiling and the three weights, which sum to 1. */
                                
                         
                           
                                                                                                         
 

/** The tuning the constants above make. */
export const DEFAULT_CAPTURE_TUNING                = { floor: CAPTURE_FLOOR, ceiling: CAPTURE_CEILING, weights: { weakness: WEAKNESS_WEIGHT, accord: ACCORD_WEIGHT, familiarity: FAMILIARITY_WEIGHT } };

/** The accord when either hue is missing: halfway between opposite and equal. */
export const NEUTRAL_ACCORD = 0.5;

const RAD = Math.PI / 180;
const unit = (x        )         => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);

/** How near two hues are on the wheel: 1 when equal, 0 when opposite, 0.5 a quarter turn apart. */
export function hueAccord(a               , b               )         {
  if (a === null || b === null) return NEUTRAL_ACCORD;
  return (1 + trig.cos((a - b) * RAD)) / 2;
}

/** The share of vigor the target has lost: 0 at full, 1 at none. */
export const weakness = (vigor        , maxVigor        )         => (maxVigor > 0 ? unit(1 - vigor / maxVigor) : 1);

/** The chance, from the floor to the ceiling (CAPTURE_FLOOR and CAPTURE_CEILING unless the game tunes them) in hundredths, that one attempt attunes the creature. */
export function captureOdds(input              , tuning                = DEFAULT_CAPTURE_TUNING)         {
  const pull = tuning.weights.weakness * weakness(input.vigor, input.maxVigor)
    + tuning.weights.accord * hueAccord(input.lensHue, input.creatureHue)
    + tuning.weights.familiarity * unit(input.familiarity);
  const lifted = tuning.floor + (tuning.ceiling - tuning.floor) * unit(pull) + unit((input.shift ?? 0) / 100);
  return Math.round(Math.min(tuning.ceiling, lifted) * 100) / 100;
}

/** One attempt: draws once from `next` (a seeded generator, as `createRng` makes) and succeeds when the draw is below the odds. */
export function attemptCapture(input              , next              , tuning                = DEFAULT_CAPTURE_TUNING)                 {
  const odds = captureOdds(input, tuning);
  const roll = next();
  return { odds, roll, success: roll < odds };
}
