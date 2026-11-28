// Capture: attuning the lantern-lens to a creature in a wild battle. Pure and seeded: the odds
// are a plain function of what is known, and the outcome is one draw from a generator the caller
// owns. The formulas and the reasons for them are in docs/RULES.md.

/** What the odds are made of. */
                               
                                                     
                         
                            
                                                                                      
                                      
                                                                                            
                                  
                                                                                                   
                               
                                                                                                                               
                          
 

                                 
                                                                                   
                        
                                                    
                        
                            
 

/** No attempt is hopeless and none is certain. */
export const CAPTURE_FLOOR = 0.05;
export const CAPTURE_CEILING = 0.95;
/** How much each ingredient adds to the pull; they sum to 1. */
export const WEAKNESS_WEIGHT = 0.5;
export const ACCORD_WEIGHT = 0.3;
export const FAMILIARITY_WEIGHT = 0.2;
/** The accord when either hue is missing: halfway between opposite and equal. */
export const NEUTRAL_ACCORD = 0.5;

const RAD = Math.PI / 180;
const unit = (x        )         => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);

/** How near two hues are on the wheel: 1 when equal, 0 when opposite, 0.5 a quarter turn apart. */
export function hueAccord(a               , b               )         {
  if (a === null || b === null) return NEUTRAL_ACCORD;
  return (1 + Math.cos((a - b) * RAD)) / 2;
}

/** The share of vigor the target has lost: 0 at full, 1 at none. */
export const weakness = (vigor        , maxVigor        )         => (maxVigor > 0 ? unit(1 - vigor / maxVigor) : 1);

/** The chance, from CAPTURE_FLOOR to CAPTURE_CEILING in hundredths, that one attempt attunes the creature. */
export function captureOdds(input              )         {
  const pull = WEAKNESS_WEIGHT * weakness(input.vigor, input.maxVigor)
    + ACCORD_WEIGHT * hueAccord(input.lensHue, input.creatureHue)
    + FAMILIARITY_WEIGHT * unit(input.familiarity);
  const lifted = CAPTURE_FLOOR + (CAPTURE_CEILING - CAPTURE_FLOOR) * unit(pull) + unit((input.shift ?? 0) / 100);
  return Math.round(Math.min(CAPTURE_CEILING, lifted) * 100) / 100;
}

/** One attempt: draws once from `next` (a seeded generator, as `createRng` makes) and succeeds when the draw is below the odds. */
export function attemptCapture(input              , next              )                 {
  const odds = captureOdds(input);
  const roll = next();
  return { odds, roll, success: roll < odds };
}
