// The colours of menus, dialogue and hints, from one place (X-10). The engine's own look is `DEFAULT_LOOK`; a game that
// sets `presentation.palette` replaces the panel, the writing and the edge and title colour, and the colours that
// only support them (the dimmed writing, the cursor bar) are mixed from those three. Interface colours are not
// revealed: the interface is not part of the world (docs/REVEAL.md).

                                            

                       
                      
                    
                             
                     
                        
                      
                                          
                    
                                              
                    
 

export const DEFAULT_LOOK       = {
  panel: [0.07, 0.08, 0.12],
  ink: [0.96, 0.96, 0.92],
  edge: [0.85, 0.87, 0.92],
  title: [0.98, 0.84, 0.45],
  dim: [0.45, 0.47, 0.54],
  bar: [0.2, 0.26, 0.42],
};

const mix = (a     , b     , t        )      => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The look of a game's palette, or the default look when it has none. */
export function lookOf(palette                                                                              )       {
  if (!palette) return DEFAULT_LOOK;
  return { panel: palette.panel, ink: palette.ink, edge: palette.accent, title: palette.accent, dim: mix(palette.panel, palette.ink, 0.45), bar: mix(palette.panel, palette.accent, 0.3) };
}

let current       = DEFAULT_LOOK;

/** Choose the look every box draws with from now on; a host calls it when a game is opened, with that game's palette or none. */
export function setLook(palette                              )       {
  current = lookOf(palette);
}

/** The look in force. */
export const look = ()       => current;
