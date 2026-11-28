// Where a ground view looks from. First person looks from the player's own eyes; the chase view
// (src/render/chase.ts) looks from a point behind and above them. Both are drawn by the one
// column raycaster in firstperson.ts, which is given an `Eye`.

import { HEIGHTS } from '../world/heights.js';

/** A point of view for the column raycaster. */
                      
                                       
                     
                     
                                                                           
                         
                                                                                                                                                 
                          
 

/** True for the player's own eye height: the drawing code then takes exactly the arithmetic first person always used. */
export const isOwnHeight = (eye     )          => eye.height === HEIGHTS.eye;

/** The eye of someone standing at (x, y) looking along `angle`. */
export const eyeAt = (x        , y        , angle        )      => ({ x, y, angle, height: HEIGHTS.eye });
