// The run-time switch between the reference's top-down ground and the WebGL2 one (R-08).
//
// `createGroundSwitch(enabled, makeGpu)` returns a `View` for a host to draw the top-down view with. While `enabled()` is false it is
// `drawTopDown`, byte for byte, and no canvas is made and no context asked for. While it is true each frame goes to the GPU view
// (src/gl/topdown.ts), which hands the frame back to the reference with a reason when WebGL2 is missing, the context is lost or the
// frame needs what the shader refuses; `status()` says that reason, so a Settings row can show it. The GPU view (and with it the canvas) is made on the first
// frame that needs it, so a game nobody switched it on for never touches WebGL.
//
// Nothing here reaches a state, a save or a recording: it only chooses which drawing fills a frame.

                                               
import { drawTopDown } from '../render/topdown.js';
                                                             

                               
                                                                                    
                      
     
                                                                                                                                    
                                                                        
     
                                       
                                                                                                   
                                              
 

/**
 * `makeGpu` makes the GPU view the first time a frame needs it and is called at most once; a page passes
 * `() => createGlTopDownFor(document.createElement('canvas'))` (src/gl/webgl.ts), a canvas that is never shown.
 */
export function createGroundSwitch(enabled               , makeGpu                 )               {
  let gpu                   = null;
  let current = false; // whether the last frame was asked of the GPU view
  const view       = (state, frame, options) => {
    if (!enabled()) {
      current = false;
      drawTopDown(state, frame, options);
      return;
    }
    gpu ??= makeGpu();
    current = true;
    gpu.view(state, frame, options);
  };
  const report = ()                       => gpu?.last() ?? null;
  const status = ()                => {
    if (!current || !enabled()) return null;
    const r = report();
    return r === null || r.renderer === 'gpu' ? null : r.reasons.join(' ');
  };
  return { view, status, report };
}
