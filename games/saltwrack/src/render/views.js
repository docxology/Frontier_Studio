// The drawing half of the view registry (the facts half is src/sim/view.ts). A view is registered with its facts and a
// drawing; the player, the Playtest, the transition and the tools ask here for the drawing and for a frame of the size
// the game wants, and never name a view. The three shipped views are the first three entries; `registerView` adds
// another, and it then cycles, draws, switches and records with no change to a shipped file.

import { CHASE, FIRSTPERSON, TOPDOWN, defineView, removeView, viewInfo,                } from '../sim/view.js';
                                                 
import { drawChase } from './chase.js';
import { createFrame,                       } from './frame.js';
import { drawFirstPerson } from './firstperson.js';
import { drawChaseHud, drawHud,                 } from './hud.js';
import { drawPrompt } from './prompt.js';
import { drawTopDown } from './topdown.js';

/** What the heads-up pass of a view is given: the display options, and whether the prompt shows (the Settings row; absent means yes). */
                                                                        

/** What a view draws with. */
                              
                      
                                                                                      
                                                                                   
                                                                                                                
                              
 

const drawings = new Map                     ([
  [TOPDOWN, { draw: drawTopDown, hud: (frame, state, o) => { if (o.prompt !== false) drawPrompt(frame, state, o.interactKey === undefined ? {} : { key: o.interactKey }); } }],
  [CHASE, { draw: drawChase, hud: (frame, state, o) => { drawChaseHud(frame, state, o); } }],
  [FIRSTPERSON, { draw: drawFirstPerson, hud: (frame, state, o) => { drawHud(frame, state, o); }, standsUp: true }],
]);

/** Register a view: its facts for the simulation and the inputs, and its drawing. */
export function registerView(facts           , drawing             )       {
  defineView(facts);
  drawings.set(facts.name, drawing);
}

/** Take a view registered with `registerView` out again (a test that added one puts the registry back). */
export function unregisterView(name        )       {
  removeView(name);
  drawings.delete(name);
}

/** The drawing of a registered view. */
export function drawingOf(name        )              {
  viewInfo(name); // names a bad view in its message
  const d = drawings.get(name);
  if (!d) throw new Error(`The view '${name}' is registered without a drawing.`);
  return d;
}

/** One view as a host uses it: its drawing, its frame and its facts. */
                                               
                            
                        
 

/** The frame size of each view a game sets (its `presentation.frames`); a view not named here keeps its registered size. */
                                                                                                       

/** The set of views a host draws with: one frame each, made on first use at the registered size or the game's own. */
                          
                               
 

/**
 * A host may draw a view another way than the registered one (the opt-in GPU ground, src/gl/switch.ts): `draws` names the view and
 * the function to draw it with. The registered drawing stays the default and the reference; nothing else in the slot changes.
 */
                                                           

export function createViewSet(sizes             = {}, draws                = {})          {
  const made = new Map                  ();
  return {
    slot(name) {
      let s = made.get(name);
      if (!s) {
        const facts = viewInfo(name);
        const size = sizes[name] ?? facts.size;
        s = { ...drawingOf(name), draw: draws[name] ?? drawingOf(name).draw, facts, frame: createFrame(size.width, size.height) };
        made.set(name, s);
      }
      return s;
    },
  };
}
