// Authored maps: the plain arrays a map file decodes to, turned into a `WorldMap`
// and back. The map file itself (JSON, run-length rows, validation) is src/content/map.ts;
// this layer knows nothing of files, so it takes and gives plain structures.

                                            
                                                    
                                                                  
                                               
                                                 
                                       
import { TILES,               } from './tiles.js';

/** The value in an objects layer for a cell with no object on it. */
export const NO_OBJECT = 255;

/** A tile kind as a tileset lists it; its id is its position in the list. */
                          
                       
                          
                         
                                    
                                     
                            
                             
                          
 

/** A map as plain layers, one value per cell, row-major. */
                            
                         
                          
                              
                               
                                 
                                 
                                  
                                                                                                                                                                                                                                                                
                                  
                                           
                               
                                   
                                                                                         
                                    
                                                  
                                     
 

const rgb = (v                   )      => [v[0] , v[1] , v[2] ];

/** Tile kinds from a tileset's list. */
export const tileKinds = (defs                    )             =>
  defs.map((d, id) => ({ id, key: d.key, solid: d.solid, wall: d.wall, color: rgb(d.color), accent: rgb(d.accent), ...(d.roofed === true ? { roofed: true } : {}), ...(d.tall ? { tall: true } : {}) }));

/** The built-in kinds in the form a tileset lists them. */
export const defaultKindDefs = ()            => TILES.map(t => ({ key: t.key, solid: t.solid, wall: t.wall, color: [...t.color], accent: [...t.accent], ...(t.roofed ? { roofed: true } : {}) }));

/** A runnable world: an object hides the ground under it, and the start is a tile the player stands in the middle of. */
export function worldFromMap(src           , kinds                     , start                                            )           {
  const cells = src.width * src.height;
  const tiles = new Uint8Array(cells);
  for (let i = 0; i < cells; i++) tiles[i] = src.objects[i] !== NO_OBJECT ? src.objects[i]  : src.ground[i] ;
  const regionTable           = src.regions.map(({ sky, ...r }, id) => ({ id, ...r, ...(sky ? { sky: { top: rgb(sky.top), horizon: rgb(sky.horizon) } } : {}) }));
  return {
    width: src.width,
    height: src.height,
    tiles,
    regions: Uint8Array.from(src.regionIds),
    regionTable,
    spawn: { x: start.x + 0.5, y: start.y + 0.5 },
    kinds,
    collision: Uint8Array.from(src.collision),
    encounters: Uint8Array.from(src.encounters),
    ...(src.entities && src.entities.length > 0 ? { entities: src.entities } : {}),
    ...(src.warps && src.warps.length > 0 ? { warps: src.warps } : {}),
    ...(src.wallHeights ? { heights: Uint8Array.from(src.wallHeights) } : {}),
    ...(src.groundLevels ? { levels: Uint8Array.from(src.groundLevels) } : {}),
  };
}

/**
 * Splits a generated world into layers, so a generator can write a map file. Cells whose kind
 * is a key of `under` become objects, standing on the ground kind that key maps to;
 * every other cell is plain ground.
 */
export function mapFromWorld(map          , under                                  )            {
  const kinds = map.kinds ?? TILES;
  const idOf = (key        )         => {
    const kind = kinds.find(k => k.key === key);
    if (!kind) throw new Error(`no tile kind '${key}' to stand an object on`);
    return kind.id;
  };
  const cells = map.width * map.height;
  const ground = new Uint8Array(cells);
  const objects = new Uint8Array(cells).fill(NO_OBJECT);
  for (let i = 0; i < cells; i++) {
    const kind = kinds[map.tiles[i] ] ;
    if (Object.hasOwn(under, kind.key)) {
      objects[i] = kind.id;
      ground[i] = idOf(under[kind.key] );
    } else ground[i] = kind.id;
  }
  return {
    width: map.width,
    height: map.height,
    ground,
    objects,
    collision: map.collision ? Uint8Array.from(map.collision) : new Uint8Array(cells),
    regionIds: Uint8Array.from(map.regions),
    encounters: map.encounters ? Uint8Array.from(map.encounters) : new Uint8Array(cells),
    regions: map.regionTable.map(({ id: _id, sky, ...r }) => ({ ...r, ...(sky ? { sky: { top: [...sky.top], horizon: [...sky.horizon] } } : {}) })),
  };
}
