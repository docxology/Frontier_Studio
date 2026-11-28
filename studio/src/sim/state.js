                                                                                           
                                                     
                                                       
                                                                     
                                              
                                              
                                                             
                                           
                                           
                                       
                                         
                                                   
                                                                
                                                

/**
 * The three ways of looking at the one world (Triple View, docs/TRIPLE_VIEW.md): from above, from a camera behind and
 * above the player (`chase`), and from the player's own eyes. Switching changes nothing in the simulation but how the
 * player is steered: from above by tile steps, in the other two by turning and walking.
 */
                                                           

/** The views from far to near: one press of the switch moves one step along this list and wraps from the end to the start. */
export const VIEW_ORDER                      = ['topdown', 'chase', 'firstperson'];

/** The view after `view` in the cycle: top-down, chase, first person, top-down. */
export const nextView = (view          )           => VIEW_ORDER[(VIEW_ORDER.indexOf(view) + 1) % VIEW_ORDER.length] ;

/** True when the view is steered like first person (turn and walk forward, strafe): chase and first person. Top-down is steered by tile steps. */
export const walksOnGround = (view          )          => view !== 'topdown';

/** The view a name stands for (`topdown`, `chase`, `firstperson`), or null for any other text. */
export const viewNamed = (name         )                  => VIEW_ORDER.find(v => v === name) ?? null;

                         
            
            
                                                                                  
                
                                                                                                                                                            
                
                                                                                                                                                
                                           
                                                                                                                               
                    
 

/** The top-down walk's memory between steps: key signs, the turn delay left, and which axis a held diagonal keeps (0 horizontal, 1 vertical). */
                          
            
            
               
               
 

/** A battle as the simulation holds it, and the choice a player submits to it (src/rules/battle.ts). */
                                 
                                  
                            

/** What the player asks for this step, already translated from keys, pad or touch. */
                         
                                                                                       
                         
                                                                                               
                         
                                                                  
                        
                               
                                                                                                                                               
                              
                                                                                                         
                         
                                                   
                            
                                                                      
                              
                                                                                                                 
                             
                                                                                                                              
                                 
 

export const IDLE         = { axisX: 0, axisY: 0, turn: 0, toggleView: false, look: 0, sprint: false, interact: false, confirm: false };

                      
                                                                                                                                       
                                                                                        
                                                                                                    
                                                                                             
                                                                             
                                                                                    
                                                                                       
                                                                                                                        
                                                                                                           
                                                                                                                                                    
                                                                                                                                                                            
                                                                                
                                                                                                                                                     
                                                                                                                                                                                                                                                                           
                                                                                                                                      
                                                                                                                  
     
                                                                                                               
                                                                                                                                         
                                                                                                                                                                  
   
                                                                                                                
                                                                                                                    
                                                                                                                                           
                                                                                                         
                                                                                    
                                                                
                                                                       
                                                                                                                                                                                                   
                                                                                     
                                                                                                                   
                                                                                                    
                                                                            
                                                                                                                                                           
                                                                                                                                                  
                                                                                                                                       
                                                                                                      
                                                                                                                                                                                                                                                                            
                                                                                                                                                                                                                                                       

/** What the step remembers so it can tell when something is crossed rather than merely held. */
                        
                                                                     
               
                                                  
                 
                                                               
                              
 

/** The encounter tables of the game and the state of the generator that rolls them. Plain data, so it is saved. */
                                 
                                             
                                                    
                        
                                 
              
 

                            
                         
                                   
                          
                 
                                                
               
                                             
                                   
                                                                                           
                         
                                                                                              
                              
                                                               
                              
                                                                           
                        
                                                                                                       
                                
                                      
                                                                                                                                         
                             
                                    
                               
                                                                          
                           
                                                                                                 
                        
                                                                                                                        
                              
                                                                                                                                                                                                                                                      
                        
                                                                                                                            
                             
                                                                                                                                 
                               
                                                                                                
                   
 
