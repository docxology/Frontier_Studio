                                            
                                                         
                                                     
                                                 

/** A pixel buffer shaped like the browser's ImageData, so views can be drawn and checked without a browser. */
                        
                         
                          
                                                  
                                   
 

export const createFrame = (width        , height        )        => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

export function put(frame       , x        , y        , c     )       {
  const i = (y * frame.width + x) * 4;
  frame.data[i] = c[0] * 255;
  frame.data[i + 1] = c[1] * 255;
  frame.data[i + 2] = c[2] * 255;
  frame.data[i + 3] = 255;
}

/** A view draws one simulation state into a frame. It reads the state and never changes it. */
                                         
                                                                                                                                
                                    
                                                                                                                          
                          
                                                                                                                                      
                                 
                                                                                                                                                                      
                                  
                                                                                                                                 
                             
                                                                                                               
                                  
  

/** The options are presentation only; a view without them draws with the defaults. */
                                                                                   
