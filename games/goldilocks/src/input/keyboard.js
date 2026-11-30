// Keys to intent. The only place that knows which key does what.

                                                        
import { VIEW_ORDER } from '../sim/view.js';
import { axesFor, interactIn, pitchFor, DEFAULT_BINDINGS,               } from './bindings.js';

/** The keys that choose a view directly, in the order of the registry: 1 for the first view, 2 for the next, and so on up to 9 (the number row and the keypad). Read when used, so a view registered later has its key. */
export const viewKeys = ()                                     => Object.fromEntries(VIEW_ORDER.slice(0, 9).flatMap((view, n) => [[`Digit${n + 1}`, view], [`Numpad${n + 1}`, view]]));

/** Radians of pitch one step of a held look key adds (the same as a fully pushed pad stick; the step runs at 60 a second). */
export const KEY_PITCH_STEP = 0.02;

                           
                                                                                           
                               
                        
                                                                                        
                                    
                  
 

export function createKeyboard(target        , bindings                 = () => DEFAULT_BINDINGS)           {
  const down = new Set        ();
  // Keys pressed since the last read, so a tap shorter than one step still counts for one.
  const tapped = new Set        ();
  // Keys freshly pressed (not auto-repeat) since the last read, so one press interacts once.
  const pressed = new Set        ();
  let toggle = false;
  let wanted                  = null;
  const onDown = (e               ) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.code === 'KeyV' && !e.repeat) toggle = true;
    const choice = viewKeys()[e.code];
    if (choice !== undefined && !e.repeat) wanted = choice;
    if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'PageUp' || e.code === 'PageDown') e.preventDefault(); // the arrows and the page keys would scroll the page
    if (!e.repeat) pressed.add(e.code);
    down.add(e.code);
    tapped.add(e.code);
  };
  const onUp = (e               ) => down.delete(e.code);
  const onBlur = () => {
    down.clear();
    tapped.clear();
    pressed.clear();
  };
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);

  return {
    read(view) {
      const toggleView = toggle;
      toggle = false;
      const setView = wanted;
      wanted = null;
      const keys = new Set([...down, ...tapped]);
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const pitch = pitchFor(keys, view, bindings()) * KEY_PITCH_STEP;
      const intent         = { ...axesFor(keys, view, bindings()), ...(pitch === 0 ? {} : { pitch }), toggleView, ...(setView === null ? {} : { setView }), sprint, interact: interactIn(pressed, view, bindings()) };
      tapped.clear();
      pressed.clear();
      return intent;
    },
    requestToggle() {
      toggle = true;
    },
    requestView(view) {
      wanted = view;
    },
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}
