// Warps: a tile that leads to another map. A warp stands on a tile of one map and names a
// tile of another (or of the same) map and a way to face on arrival. This module is the pure
// lookup; moving the player and switching the maps is src/sim/maps.ts.

                                            

/** Where a warp leads: a map by the name the project lists, a tile of it, and optionally a facing. */
                             
                       
                     
                     
                                                           
                           
 

/** A warp as the map file lists it: the tile it stands on and where it leads. */
                       
                     
                     
                          
 

/** The warp standing on a tile, or null. With several on one tile the first listed wins. */
export function warpAt(warps                             , x        , y        )              {
  return warps?.find(w => w.x === x && w.y === y) ?? null;
}

/**
 * True when a tile can have been entered by walking from another: the same tile or one of its
 * eight neighbours. A player carried farther (a script's `warp` step, a teleport) did not walk,
 * and so sets off no warp on the tile they land on.
 */
export const isWalkStep = (fromX        , fromY        , toX        , toY        )          => Math.abs(toX - fromX) <= 1 && Math.abs(toY - fromY) <= 1;
