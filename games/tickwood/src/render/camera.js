// The top-down camera: where the frame's top-left corner lies in the world, and how a frame
// is scaled to a window. Pure functions of the state and sizes; the camera is view state, so
// nothing here is saved, recorded or part of the simulation digest.
//
//  - The camera follows the player (or the place a script points it at) but stops at the map edges, so no area outside the map is
//    shown while the map is at least as large as the view.
//  - A map smaller than the view (on an axis) is centred on that axis instead.
//  - The origin sits on a whole frame pixel, so the world does not shimmer between pixels as the
//    player walks; figures are placed relative to it and stay put against the world.

/** The parts of a state the camera reads. */
                       
                                                                    
                                                              
                                                                                             
                                                                                    
 

/** One axis, in frame pixels: the top-left of the view in map pixels, whole, clamped or centred. */
export function cameraAxis(playerTile        , viewPx        , mapTiles        , tilePx        )         {
  const mapPx = mapTiles * tilePx;
  if (mapPx <= viewPx) return Math.round((mapPx - viewPx) / 2);
  const wanted = Math.round(playerTile * tilePx - viewPx / 2);
  return Math.min(Math.max(wanted, 0), mapPx - viewPx);
}

/** The world position, in tiles, of the frame's top-left corner. */
export function cameraOrigin(state             , frameWidth        , frameHeight        , tilePx        )                                {
  const at = state.staging?.look ?? state.player;
  return {
    left: cameraAxis(at.x, frameWidth, state.map.width, tilePx) / tilePx,
    top: cameraAxis(at.y, frameHeight, state.map.height, tilePx) / tilePx,
  };
}

/** How a frame is shown in a window: a whole-number scale, and the bars around it. */
                      
                         
                                                  
                         
                          
                                                                                         
                           
                           
 

/**
 * The largest whole-number scale at which a `frameWidth` x `frameHeight` frame fits an
 * `availWidth` x `availHeight` window, centred. A window smaller than the frame still gets
 * scale 1 (the frame is cropped by the window, never blurred); sizes must be positive.
 */
export function fitFrame(frameWidth        , frameHeight        , availWidth        , availHeight        )      {
  const scale = Math.max(1, Math.floor(Math.min(availWidth / frameWidth, availHeight / frameHeight)));
  const width = frameWidth * scale;
  const height = frameHeight * scale;
  return { scale, width, height, offsetX: Math.floor((availWidth - width) / 2), offsetY: Math.floor((availHeight - height) / 2) };
}
