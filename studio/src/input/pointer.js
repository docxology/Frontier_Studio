// Mouse look. Movement counts only while the pointer is locked to the canvas.
// The browser objects come in as parameters, so tests can pass fakes.

                                              
import { IDLE } from '../sim/state.js';

                                
                                
 

                                  
                                       
                          
                                                                   
                                                                      
 

                              
                                                                                         
                  
                                                                   
                  
                           
                                             
                      
                                                                                
                 
                  
 

export const DEFAULT_SENSITIVITY = 0.0025;

export function createPointerLook(target               , doc                 , sensitivity = DEFAULT_SENSITIVITY)              {
  let pixels = 0;
  const isLocked = () => doc.pointerLockElement === target;
  const onMove = (e                        ) => {
    if (isLocked() && Number.isFinite(e.movementX)) pixels += e.movementX ;
  };
  const onLockChange = () => {
    if (!isLocked()) pixels = 0;
  };
  doc.addEventListener('mousemove', onMove);
  doc.addEventListener('pointerlockchange', onLockChange);
  const self              = {
    sensitivity,
    get locked() {
      return isLocked();
    },
    request() {
      if (!isLocked()) target.requestPointerLock();
    },
    release() {
      if (isLocked()) doc.exitPointerLock();
      pixels = 0;
    },
    read() {
      const look = isLocked() ? pixels * self.sensitivity : 0;
      pixels = 0;
      return { ...IDLE, look };
    },
    dispose() {
      doc.removeEventListener('mousemove', onMove);
      doc.removeEventListener('pointerlockchange', onLockChange);
    },
  };
  return self;
}
