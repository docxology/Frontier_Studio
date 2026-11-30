// What the views do with a script's staged moments (src/sim/staging.ts): a fade darkens the finished picture, and a look
// point turns the ground views toward a place and moves the top-down camera onto it. Both are read from the state and never
// written; a state with no staging goes through here unchanged, so no frame of a game that stages nothing moves.

                                        

/** The parts of a state the staging reads. */
                  
                                                                                      
                                                                                                            
 

/**
 * The state as a ground view draws it: when a script points the camera at a place, the player's facing is the bearing of that
 * place from where the player stands (the player's own heading in the state is not touched, and the compass and the figure
 * keep using the state). Without a look point, the very same object.
 */
export function lookedFrom                  (state   )    {
  const look = state.staging?.look;
  if (look === undefined) return state;
  const { x, y } = state.player;
  if (look.x === x && look.y === y) return state;
  return { ...state, player: { ...state.player, angle: Math.atan2(look.y - y, look.x - x) } };
}

/** Darken a finished frame by the state's fade: each colour channel is scaled by one minus the level, so 1 is black. Does nothing at 0. */
export function fadeFrame(frame       , state                         )       {
  const level = state.staging?.fade ?? 0;
  if (level <= 0) return;
  const keep = 1 - Math.min(1, level);
  const d = frame.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = d[i]  * keep;
    d[i + 1] = d[i + 1]  * keep;
    d[i + 2] = d[i + 2]  * keep;
  }
}
