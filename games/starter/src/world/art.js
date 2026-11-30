// Drawn art for tile kinds: an atlas image bound to the kinds of one map. This layer only
// binds and validates; src/render/atlas.ts samples. Headless code cannot read files, so the
// image arrives already decoded (Node tests and tools decode PNG; the page uses the browser).

                                            
import {                kindAt } from './map.js';
import { TILES,               } from './tiles.js';

/** Decoded pixels: red, green, blue, alpha bytes, row-major. */
                             
                         
                          
                                                
 

/** A tileset's atlas as the project states it (the same shape as `AtlasDef` in src/content/project.ts). */
                            
                                                                 
                        
                                            
                        
                                                                                          
                                                                                                   
                                          
                                                                                                                               
                                                                       
                                           
 

/** A figure as the project states it: the named cells of each facing, one per walk frame. `west` left out with `mirrorWest` flips the east cells. */
                             
                      
                                    
                                    
                                   
                                    
                                
 

/** A bound figure: the top-left pixel of each walk frame of each facing. */
                            
                             
                        
                                                                                                   
                                                                        
                                                       
 

/** The figures bound to one map, and which one draws the player. */
                             
                                                   
                                                                                
                                      
 

/** What a bound tile kind draws from. */
                          
                             
                        
                                           
                                                                                  
                        
                                                                                  
                                    
                                                                                         
                          
                         
                                                                                                                
                                                                                 
 

const ART = new WeakMap                   ();
const SPRITES = new WeakMap                      ();

/** The art bound to a kind, or undefined: then the procedural texture is used. */
export const artFor = (kind          )                      => ART.get(kind);

/** The figures bound to a map, or undefined: then entities are drawn as markers and the player as a dot. */
export const spritesFor = (map          )                         => SPRITES.get(map);

/** The top-left pixel of each named cell of an atlas. Throws a sentence for an image of the wrong length or a cell outside it. */
function cellsOf(spec           , image            )                                        {
  const { size } = spec;
  if (image.data.length !== image.width * image.height * 4) throw new Error(`${spec.file}: the image has ${image.data.length} bytes, expected ${image.width * image.height * 4}`);
  const cells = new Map                                  ();
  for (const c of spec.cells) {
    if ((c.col + 1) * size > image.width || (c.row + 1) * size > image.height) throw new Error(`${spec.file}: cell '${c.name}' lies outside the ${image.width}x${image.height} image`);
    cells.set(c.name, { x: c.col * size, y: c.row * size });
  }
  return cells;
}

/** The figures of an atlas spec, bound to its image: every sprite names cells the atlas describes, and has west cells or mirrors east. Throws a sentence otherwise. */
function figuresOf(spec           , cells                                               , image            )                         {
  const { size } = spec;
  const figures = new Map                   ();
  const frames = (id        , facing        , names                   )                             => names.map(n => {
    const at = cells.get(n);
    if (!at) throw new Error(`${spec.file}: sprite '${id}' names the cell '${n}' for ${facing}, which the atlas does not describe`);
    return at;
  });
  for (const s of spec.sprites ?? []) {
    if (s.west !== undefined && s.mirrorWest === true) throw new Error(`${spec.file}: sprite '${s.id}' gives west cells and also asks to mirror east`);
    if (s.west === undefined && s.mirrorWest !== true) throw new Error(`${spec.file}: sprite '${s.id}' has no west cells; give them or set mirrorWest`);
    const east = frames(s.id, 'east', s.east);
    figures.set(s.id, {
      image,
      size,
      frames: { south: frames(s.id, 'south', s.south), north: frames(s.id, 'north', s.north), east, west: s.west === undefined ? east : frames(s.id, 'west', s.west) },
      mirrored: { south: false, north: false, east: false, west: s.west === undefined },
    });
  }
  return figures;
}

/** Binds an atlas to the kinds of a map. Throws a sentence for a cell outside the image or a name that is not there. `playerSprite` names the figure that draws the player. */
export function bindArt(map          , spec           , image            , playerSprite         )       {
  const { size } = spec;
  const cells = cellsOf(spec, image);
  const kinds = map.kinds ?? TILES;
  const bound                        = [];
  for (const k of spec.kinds) {
    const kind = kinds.find(t => t.key === k.key);
    if (!kind) throw new Error(`${spec.file}: no tile kind '${k.key}' in the tileset`);
    for (const name of [k.cell, ...(k.face === undefined ? [] : [k.face])]) if (!cells.has(name)) throw new Error(`${spec.file}: kind '${k.key}' names the cell '${name}', which the atlas does not describe`);
    bound.push([kind, { image, size, cells, cell: k.cell, face: k.face, edges: k.edges === true, map, memo: { tx: NaN, ty: NaN, face: false, x: 0, y: 0 } }]);
  }
  const figures = figuresOf(spec, cells, image);
  if (playerSprite !== undefined && !figures.has(playerSprite)) throw new Error(`${spec.file}: player.sprite names '${playerSprite}', which the atlas does not describe as a sprite`);
  for (const [kind, art] of bound) ART.set(kind, art);
  if (figures.size > 0) SPRITES.set(map, { sprites: figures, player: playerSprite });
}

const CREATURES = new WeakMap                                          ();

/**
 * The art of a species on a map, or undefined: then the species is drawn as the generated placeholder. Its front is the figure's
 * south cells and its back the north cells, one picture for each frame (docs/DECISIONS.md, "A species' sprite is an atlas sprite").
 */
export const creatureArt = (map          , species        )                        => CREATURES.get(map)?.get(species);

/**
 * Binds the sprites species name to a map. `species` maps a species id to the id of an atlas sprite; each is found in the first of
 * `atlases` that describes a sprite of that id. A species whose sprite no given atlas describes keeps its placeholder (the image of that
 * atlas was not supplied, as with tile art). Throws a sentence for an atlas that does not fit its image. The project binds every map
 * of the game, so a creature looks the same wherever the player stands.
 */
export function bindCreatureArt(map          , species                                  , atlases                                                                     )       {
  const figures = new Map                                        ();
  const bound = new Map                   ();
  for (const [id, sprite] of Object.entries(species)) {
    const at = atlases.find(a => a.spec.sprites?.some(s => s.id === sprite) === true);
    if (!at) continue;
    let all = figures.get(at.spec.file);
    if (!all) figures.set(at.spec.file, (all = figuresOf(at.spec, cellsOf(at.spec, at.image), at.image)));
    bound.set(id, all.get(sprite) );
  }
  if (bound.size > 0) CREATURES.set(map, bound);
}

/** True when the cell next to (x, y) holds the same kind, which is all auto-tiling asks. */
export const sameKindAt = (map          , kind          , x        , y        )          => kindAt(map, x, y) === kind;
