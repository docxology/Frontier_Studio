                                            
                                                    
                                                                  
                                               
                                       
import { TILES,               } from './tiles.js';

/** Two colours of a sky, at the top of the view and at the horizon, full colour before the reveal. */
                      
                    
                        
 

                         
                      
                        
                                                                      
                       
                                                                                                              
                     
                                                                        
                               
                                                         
                             
                                                                                                                                                                         
                               
 

                           
                         
                          
                                          
                             
                                       
                               
                                          
                                                             
                                                                                              
                                       
                                                                                                   
                                  
                                                                       
                                   
                                                                                
                                           
                                                                                   
                                   
                                                                                                              
                                
                                                                                                  
                               
 

export const inBounds = (map          , x        , y        )          => x >= 0 && y >= 0 && x < map.width && y < map.height;

const OUTSIDE = new WeakMap                               ();

/** What lies beyond the edge: the first kind that is both solid and a wall (forest, in the built-in kinds). */
function outsideKind(kinds                     )           {
  let kind = OUTSIDE.get(kinds);
  if (!kind) {
    kind = kinds.find(k => k.solid && k.wall);
    if (!kind) throw new Error('a tileset needs a kind that is both solid and a wall, for the edge of the world');
    OUTSIDE.set(kinds, kind);
  }
  return kind;
}

/** The kind at a cell, from the map's own kinds. Everything outside the map is the tileset's edge kind. */
export function kindAt(map          , x        , y        )           {
  const kinds = map.kinds ?? TILES;
  return inBounds(map, x, y) ? kinds[map.tiles[y * map.width + x] ]  : outsideKind(kinds);
}

/** True when walking is blocked at a cell: the collision layer first, then the tile kind. */
export function solidAt(map          , x        , y        )          {
  const c = map.collision && inBounds(map, x, y) ? map.collision[y * map.width + x]  : 0;
  return c === 1 ? true : c === 2 ? false : kindAt(map, x, y).solid;
}

export function regionAt(map          , x        , y        )         {
  const cx = Math.min(map.width - 1, Math.max(0, x));
  const cy = Math.min(map.height - 1, Math.max(0, y));
  return map.regionTable[map.regions[cy * map.width + cx] ] ;
}
