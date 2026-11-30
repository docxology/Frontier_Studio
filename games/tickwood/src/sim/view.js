// The registry of views, in one place, and switching between them. A view is a descriptor here (its name, how it steers,
// its place in the cycle, the numbers a recording and a digest keep for it) plus a drawing function in
// src/render/views.ts. The three shipped views are the first three entries; `defineView` adds another, which then
// joins the cycle, the number keys, the pad's view buttons, the settings row, the recorder and the transition with
// no change to any of those files. This file is the only place the shipped names are written; everything else asks
// the registry (`viewNamed`, `walksOnGround`, `viewInfo`) or holds a descriptor.
//
// `setView` (a direct choice, number keys 1 to 9) wins over `toggleView` (the cycle, in registration order and
// wrapping). Choosing the view already showing changes nothing and raises no event.

                                                    

/** The three families of picture the shared helpers know how to treat; a view of none of them (`other`) gets the plain treatment. */
                                                             

/** What the simulation, the inputs and the recorder need to know about a view. Its drawing function is src/render/views.ts's. */
                            
                                                                                                        
                        
                                                                                         
                         
                                                                 
                        
                                                                                   
                                                                     
                                                                                        
                                  
                                                                                                        
                              
                                                                                              
                            
                                                                                                                    
                        
                                                                                                          
                       
                                                                                      
                        
                                                                                                          
                            
 

/** The names of the shipped views, for the code that has to start somewhere. Everything else reads the registry. */
export const TOPDOWN = 'topdown';
export const CHASE = 'chase';
export const FIRSTPERSON = 'firstperson';

const SHIPPED                       = [
  { name: TOPDOWN, label: 'Top-down', keys: 'WASD or arrows to walk', size: { width: 240, height: 160 }, steer: 'tile', family: 'map', nearness: 0, code: 1, bit: 0, pad: 4, legacy: true },
  { name: CHASE, label: 'Chase', keys: 'W S to walk, A D to strafe, arrows or Q E to turn, the camera follows behind you', size: { width: 320, height: 200 }, steer: 'free', family: 'behind', nearness: 1, code: 2, bit: 2, pad: 5 },
  { name: FIRSTPERSON, label: 'First person', keys: 'W S to walk, A D to strafe, arrows or Q E to turn', size: { width: 320, height: 200 }, steer: 'free', family: 'eyes', nearness: 2, code: 3, bit: 1, pad: 7, legacy: true },
];

const facts = new Map                   (SHIPPED.map(f => [f.name, f]));
/** The views in cycle order, far to near for the shipped three. It is one array that `defineView` and `removeView` change in place, so a held reference stays current. */
export const VIEW_ORDER           = SHIPPED.map(f => f.name);

/** The view a state starts in: the first one registered. */
export const startView = ()         => VIEW_ORDER[0] ;

/** The facts of a registered view; throws for any other name, which is a bug in the caller. */
export function viewInfo(name        )            {
  const f = facts.get(name);
  if (!f) throw new Error(`'${name}' is not a registered view; the views are ${VIEW_ORDER.join(', ')}.`);
  return f;
}

/** The facts of every view, in cycle order. */
export const allViews = ()                       => VIEW_ORDER.map(viewInfo);

/** Register a view. Its name, recording code and digest number must be new, and its code a whole number from 1 to 255 (a run entry). */
export function defineView(f           )       {
  if (!/^[a-z][a-z0-9-]*$/.test(f.name)) throw new RangeError(`A view name is lowercase letters, digits and hyphens, starting with a letter; '${f.name}' is not.`);
  if (facts.has(f.name)) throw new Error(`The view '${f.name}' is already registered.`);
  if (!Number.isInteger(f.code) || f.code < 1 || f.code > 255) throw new RangeError(`The recording code of view '${f.name}' is a whole number from 1 to 255.`);
  if (!Number.isInteger(f.bit) || f.bit < 0) throw new RangeError(`The digest number of view '${f.name}' is a whole number from 0.`);
  if (!(f.size.width > 0 && f.size.height > 0)) throw new RangeError(`The frame of view '${f.name}' needs a width and height above 0.`);
  for (const other of facts.values()) {
    if (other.code === f.code) throw new Error(`The view '${f.name}' reuses the recording code ${f.code} of '${other.name}'.`);
    if (other.bit === f.bit) throw new Error(`The view '${f.name}' reuses the digest number ${f.bit} of '${other.name}'.`);
  }
  facts.set(f.name, f);
  VIEW_ORDER.push(f.name);
}

/** Take a registered view out again (a test that added one puts the registry back). The shipped views cannot be removed. */
export function removeView(name        )       {
  if (SHIPPED.some(f => f.name === name)) throw new Error(`The shipped view '${name}' cannot be removed.`);
  if (!facts.delete(name)) throw new Error(`'${name}' is not a registered view.`);
  const at = VIEW_ORDER.indexOf(name);
  if (at >= 0) VIEW_ORDER.splice(at, 1);
}

/** The view after `view` in the cycle, wrapping from the last to the first. */
export const nextView = (view        )         => VIEW_ORDER[(VIEW_ORDER.indexOf(view) + 1) % VIEW_ORDER.length] ;

/** True when the view is steered by turning and walking (the free views); false for a tile-stepped view. */
export const walksOnGround = (view        )          => viewInfo(view).steer === 'free';

/** The view a name stands for, or null for any other text. */
export const viewNamed = (name         )                => VIEW_ORDER.find(v => v === name) ?? null;

/** The view a recording's run entry stands for, or undefined for 0 or a number that is no view. */
export const viewOfCode = (code                    )                     => VIEW_ORDER.find(v => viewInfo(v).code === code);

/** The view a gamepad button chooses, if any. */
export const viewOfPad = (button        )                     => VIEW_ORDER.find(v => viewInfo(v).pad === button);

/** The first view that is steered by tile steps, or null when none is. */
export const tileView = ()                => VIEW_ORDER.find(v => viewInfo(v).steer === 'tile') ?? null;

/** Where a format-1 toggle goes from `view`: the flip between the two legacy views (a recording made then was never in another). */
export function legacyMate(view        )         {
  const pair = VIEW_ORDER.filter(v => viewInfo(v).legacy === true);
  return pair.find(v => v !== view) ?? pair[0] ;
}

/** The view an intent asks for given the view now showing, or null when it asks for no change. */
export function requestedView(intent        , current        )                {
  const wanted = intent.setView ?? (intent.toggleView ? nextView(current) : null);
  return wanted === null || wanted === current ? null : wanted;
}

/** Apply the view switch an intent asks for, if any, and say so with a `view-changed` event. */
export function switchView(state           , intent        )       {
  const next = requestedView(intent, state.view);
  if (next === null) return;
  const from = state.view;
  state.view = next;
  state.events.push({ type: 'view-changed', view: next, from });
}
