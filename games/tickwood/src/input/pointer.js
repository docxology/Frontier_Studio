// Mouse look. Movement counts only while the pointer is locked to the canvas.
// The browser objects come in as parameters, so tests can pass fakes.

                                              
import { IDLE } from '../sim/state.js';

                                
                                
 

                                  
                                       
                          
                                                                   
                                                                      
 

                              
                                                                                         
                  
                                                                   
                  
                           
                                             
                      
                                                                                                                                                
                 
                  
 

export const DEFAULT_SENSITIVITY = 0.0025;

export function createPointerLook(target               , doc                 , sensitivity = DEFAULT_SENSITIVITY)              {
  let pixels = 0;
  let rows = 0; // vertical movement since the last read: looking up and down
  const isLocked = () => doc.pointerLockElement === target;
  const onMove = (e                                            ) => {
    if (!isLocked()) return;
    if (Number.isFinite(e.movementX)) pixels += e.movementX ;
    if (Number.isFinite(e.movementY)) rows += e.movementY ;
  };
  const onLockChange = () => {
    if (!isLocked()) {
      pixels = 0;
      rows = 0;
    }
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
      rows = 0;
    },
    read() {
      const look = isLocked() ? pixels * self.sensitivity : 0;
      const pitch = isLocked() ? -rows * self.sensitivity : 0; // the mouse moving up looks up
      pixels = 0;
      rows = 0;
      return { ...IDLE, look, ...(pitch === 0 ? {} : { pitch }) };
    },
    dispose() {
      doc.removeEventListener('mousemove', onMove);
      doc.removeEventListener('pointerlockchange', onLockChange);
    },
  };
  return self;
}
