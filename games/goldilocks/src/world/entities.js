// Things that stand on the map: signs, people, items, creatures in the open and doors.
// An entity is a thing at a place with a facing and a behaviour. This module is pure
// data and queries; the step (src/sim) moves and resolves them, and the views draw them.
//
// `EntityDef` is the stored form (a tile, a compass word); `Entity` is the live form the
// game state holds (a world position, a facing in radians). The map file stores defs.

import * as trig from '../core/trig.js';

                                                         

/** Facing in radians for each compass word: 0 is east and a quarter turn is south (y grows downward), as for the player. */
export const FACING_ANGLE                                   = { east: 0, south: Math.PI / 2, west: Math.PI, north: -Math.PI / 2 };

export const FACINGS                    = ['north', 'east', 'south', 'west'];

/** What an entity does when the player interacts with it. Only text so far. */
                                    
                        
 

/** How well a challenger fights; the policy for each level is src/rules/opponent.ts. */
                                                           

/** A person who battles on sight (docs/PROJECT_FORMAT.md): what they see, who they bring, what they say and what records their defeat. */
                                
                                                                                                                
                         
                                                                      
                                                                                  
                                  
                                                            
                          
                                                                   
                         
                                                            
                        
 

/** The kinds of thing the engine knows how to draw and place by default, as a runtime list; an author may use any other lowercase name as a kind of their own. */
export const ENTITY_KINDS = ['sign', 'person', 'item', 'creature', 'door']         ;
                                                       

/** The stored form of an entity, as the map file lists it. */
                            
                               
                      
                                                                                       
                        
                               
                     
                     
                            
                           
                                                                                    
                            
                                                                   
                           
                                                                        
                                        
                                                                                                                                                       
                           
                                                                                                                               
                            
                                                          
                                      
 

/** A thing in the running game. Position is in world units, the middle of its tile to begin with. */
                         
                      
                        
            
            
                                    
                 
                           
                          
                                              
                                                                                             
                              
                                                                                                  
                        
                                                                                                                                               
                 
                                                                                                                                                                     
                 
 

/** Kinds that do not block walking unless the map says they do. */
const WALK_THROUGH                    = ['item'];

export const blocksByDefault = (kind        )          => !WALK_THROUGH.includes(kind);

/** The live form of a stored entity, standing in the middle of its tile. */
export function createEntity(def           )         {
  return {
    id: def.id,
    kind: def.kind,
    x: def.x + 0.5,
    y: def.y + 0.5,
    facing: FACING_ANGLE[def.facing ?? 'south'],
    blocks: def.blocks ?? blocksByDefault(def.kind),
    sprite: def.sprite ?? def.kind,
    interact: def.interact ? { text: def.interact.text } : null,
    ...(def.script !== undefined || def.challenger !== undefined ? { scripted: true } : {}),
    ...(def.opens === true ? { opens: true          } : {}),
  };
}

export const createEntities = (defs                       = [])           => defs.map(createEntity);

/** True when a blocking entity stands on the tile (tx, ty). */
export const blockedByEntity = (entities                   , tx        , ty        )          =>
  entities.some(e => e.blocks && e.open !== true && Math.floor(e.x) === tx && Math.floor(e.y) === ty);

/** True when a body of radius r centred on (x, y) overlaps a blocking entity's tile. The same corner test the walls use. */
export const entityBlocks = (entities                   , x        , y        , r        )          =>
  blockedByEntity(entities, Math.floor(x - r), Math.floor(y - r)) ||
  blockedByEntity(entities, Math.floor(x + r), Math.floor(y - r)) ||
  blockedByEntity(entities, Math.floor(x - r), Math.floor(y + r)) ||
  blockedByEntity(entities, Math.floor(x + r), Math.floor(y + r));

/** Whether the player can interact with an entity. The one place later fields (scripts, visibility) plug in. */
export const isInteractable = (e        )          => e.interact !== null || e.scripted === true || e.opens === true;

/** How far from the player's middle to an entity's middle an interaction reaches, in tiles. A player standing against a tile is 0.8 from its middle. */
export const INTERACT_REACH = 1.5;
/** How far to the side of the facing line an entity's middle may be and still be faced: about half a tile. */
export const INTERACT_WIDTH = 0.5;

/**
 * The entity the player would interact with: the nearest one that has an interaction,
 * lies ahead along the facing within `reach`, and is no more than `INTERACT_WIDTH` off
 * the facing line. Defined once here so all three views, the step and the markers agree.
 */
export function interactionTarget(entities                   , player                                                                    , reach = INTERACT_REACH)                {
  const fx = trig.cos(player.angle);
  const fy = trig.sin(player.angle);
  let best                = null;
  let bestDistance = Infinity;
  for (const e of entities) {
    if (!isInteractable(e)) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const ahead = dx * fx + dy * fy;
    const aside = Math.abs(dx * fy - dy * fx);
    if (ahead <= 0 || aside > INTERACT_WIDTH) continue;
    const distance = trig.length(dx, dy);
    if (distance <= reach && distance < bestDistance) {
      best = e;
      bestDistance = distance;
    }
  }
  return best;
}
