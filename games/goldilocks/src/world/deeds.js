// Deeds: the one way exploration rises past the sight cap. A deed is plain data; `applyDeed` is the only
// code that writes the field for it. Lighting a beacon, a first capture and a finished task are all deeds.

import { bloom,                       } from './exploration.js';
import { regionTiles } from './attunement.js';
                                         

/** The kinds of deed the simulation applies, as a runtime list: a tool or a check that needs them reads this and never a copy. */
export const DEED_KINDS = ['beacon', 'capture', 'task']         ;
                                                   

                       
                          
                                                                   
                     
                     
                                                               
                          
                          
                                                                                       
                          
                                                                                                          
                          
                                                  
                         
                                                                                                                                                           
                        
 

/** First capture of a species: a small circle opened by a quarter, once. */
export const CAPTURE_RADIUS = 3;
export const CAPTURE_AMOUNT = 0.25;

export const beaconDeed = (x        , y        , radius        , rate        )       => ({ kind: 'beacon', x, y, region: 0, radius, amount: rate, rises: true, fill: false });
export const captureDeed = (x        , y        )       => ({ kind: 'capture', x, y, region: 0, radius: CAPTURE_RADIUS, amount: CAPTURE_AMOUNT, rises: false, fill: false });
export const taskDeed = (region        )       => ({ kind: 'task', x: 0, y: 0, region, radius: 0, amount: 1, rises: false, fill: true });

/** Apply one deed to the field for a step of `dt` seconds. Never lowers a tile and never goes above 1. */
export function applyDeed(field                  , map          , deed      , dt        )       {
  if (deed.fill) {
    for (const i of regionTiles(map, deed.region)) field.values[i] = 1;
    return;
  }
  bloom(field, deed.x, deed.y, deed.radius, deed.rises ? deed.amount * dt : deed.amount);
}

const isNum = (v         )              => typeof v === 'number' && Number.isFinite(v);

/** Why a value read back from a save is not a deed; null when it is one. */
export function deedProblem(v         , regions        , regionsOfMap                                       )                {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'must be an object';
  const d = v                           ;
  if (!DEED_KINDS.some(k => k === d.kind)) return `kind '${String(d.kind)}' is not a known deed`;
  if (![d.x, d.y, d.radius, d.amount].every(isNum)) return 'x, y, radius and amount must be numbers';
  if ((d.radius          ) < 0 || (d.amount          ) < 0) return 'radius and amount must not be negative';
  if (typeof d.rises !== 'boolean' || typeof d.fill !== 'boolean') return 'rises and fill must be true or false';
  let count = regions;
  if (d.map !== undefined) {
    const known = typeof d.map === 'string' ? regionsOfMap?.(d.map) : undefined;
    if (known === undefined) return 'map must name a map of this game';
    count = known;
  }
  if (!Number.isInteger(d.region) || (d.region          ) < 0 || (d.region          ) >= count) return 'region must name a region of this world';
  return null;
}
