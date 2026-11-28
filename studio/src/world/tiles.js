                                            

                           
                      
                       
                        
                          
                                                              
                         
                                                                                
                      
                       
                                                                                                                   
                            
                                                                                                                                                  
                          
 

const kind = (id        , key        , solid         , wall         , color     , accent     )           => ({ id, key, solid, wall, color, accent });

export const TILES                      = [
  kind(0, 'grass', false, false, [0.36, 0.66, 0.3], [0.5, 0.78, 0.36]),
  kind(1, 'path', false, false, [0.78, 0.66, 0.44], [0.66, 0.54, 0.36]),
  kind(2, 'tallgrass', false, false, [0.2, 0.52, 0.24], [0.42, 0.74, 0.3]),
  kind(3, 'water', true, false, [0.2, 0.46, 0.82], [0.5, 0.74, 0.95]),
  kind(4, 'tree', true, true, [0.14, 0.4, 0.2], [0.42, 0.28, 0.16]),
  kind(5, 'rock', true, true, [0.5, 0.48, 0.5], [0.68, 0.62, 0.56]),
  kind(6, 'sand', false, false, [0.9, 0.82, 0.56], [0.82, 0.72, 0.46]),
  kind(7, 'beacon', false, false, [0.95, 0.8, 0.25], [0.95, 0.35, 0.6]),
];

export const TILE = Object.fromEntries(TILES.map(t => [t.key, t.id]))                          ;

/** The id the built-in kinds go by when a project's tileset lists them. */
export const DEFAULT_TILESET_ID = 'frontier';
