// Encounter tables and the roll made when the player enters a tile of a zone.
// Pure: a table and the generator state go in, an outcome and the next state come
// out, so the same state and the same path always meet the same creatures. The
// tables are plain data (the project carries them); this layer never reads a project.

import { createRng } from '../core/rng.js';
                                         

/** One species a zone can produce. */
                                 
                           
                                                                                                
                          
                                                                    
                                                                 
 

/** What lives in one zone of the map's encounter layer. */
                                 
                                                                                      
                        
                                                                          
                          
                                              
 

                                  
                           
                         
 

/** How far the seeded generator's state moves with each number it draws. */
const RNG_STEP = 0x6d2b79f5;

/** The generator state after `draws` numbers have been drawn from `state`. */
export const advanceRng = (state        , draws        )         => ((state >>> 0) + Math.imul(draws, RNG_STEP)) >>> 0;

/**
 * Roll once for entering a tile of the table's zone. Always consumes the same
 * number of draws for the same outcome (one for the chance, and two more on a
 * meeting), and returns the generator state to carry on with.
 */
export function rollEncounter(table                , rngState        )                                                                         {
  const rng = createRng(rngState);
  let draws = 1;
  if (rng() >= table.chance || table.entries.length === 0) return { result: null, rngState: advanceRng(rngState, draws) };
  const total = table.entries.reduce((n, e) => n + e.weight, 0);
  let pick = rng() * total;
  draws++;
  let entry = table.entries[table.entries.length - 1] ;
  for (const e of table.entries) {
    if (pick < e.weight) {
      entry = e;
      break;
    }
    pick -= e.weight;
  }
  const level = entry.level.min + Math.floor(rng() * (entry.level.max - entry.level.min + 1));
  draws++;
  return { result: { species: entry.species, level }, rngState: advanceRng(rngState, draws) };
}

/** The zone id painted on a tile, 0 for none or outside the map. */
export function zoneAt(map          , x        , y        )         {
  if (!map.encounters || x < 0 || y < 0 || x >= map.width || y >= map.height) return 0;
  return map.encounters[y * map.width + x] ;
}

export const tableForZone = (tables                           , zone        )                             => tables.find(t => t.zone === zone);

/** The share of each species in a table, as fractions that add to 1 (a species listed twice is summed). */
export function oddsOf(table                )                      {
  const total = table.entries.reduce((n, e) => n + e.weight, 0);
  const odds = new Map                ();
  for (const e of table.entries) odds.set(e.species, (odds.get(e.species) ?? 0) + e.weight / total);
  return odds;
}
