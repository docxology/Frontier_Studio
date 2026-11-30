// The battle screen as a page uses it: the glue between a page's keys and loop and the presentation
// machine in battle.ts. A page tells the session about key presses and `battle-turn` events, passes
// each step's intent through `shape` (which, while a battle is on, replaces it with the player's
// battle choices), and calls `draw` over whichever view is showing. Pure and headless: the page's
// own code is only the two key listeners and the event subscription.

import { drawBattle } from '../render/battle.js';
import { drawStagedBattle } from '../render/battle3d.js';
                                                
import { IDLE,                             } from '../sim/state.js';
import { viewInfo } from '../sim/view.js';
import { battleScene, feedBattle, openBattleScreen, stepBattleScreen,                   } from './battle.js';
import { MENU_BUTTONS, MENU_KEYS, NO_MENU_INPUT,                                 } from './menu.js';

                                                                                                                        

                                
                                                                    
                           
                                                                   
                                       
                                                                                                                                             
                                            
                                                                                                                                                                        
                                   
                                                     
                     
                                                    
                               
                                                                                                                                          
                                            
                                                                                                                                                                                                                              
                                                                                                            
 

export function createBattleSession(state                        )                {
  let screen                      = null;
  const codes = new Set        ();
  let other            = NO_MENU_INPUT;

  const ensure = (s                  )                      => {
    if (!s || !s.battle || !s.battleData) {
      screen = null;
      return null;
    }
    return (screen ??= openBattleScreen(s));
  };
  const held = ()            => {
    const out = { ...other }                               ;
    for (const code of codes) {
      const button = MENU_KEYS[code];
      if (button !== undefined && MENU_BUTTONS.includes(button)) out[button] = true;
    }
    return out             ;
  };

  return {
    get active() {
      return state()?.battle != null;
    },
    get screen() {
      return state()?.battle == null ? null : screen;
    },
    key(code, down) {
      const used = MENU_KEYS[code] !== undefined && state()?.battle != null;
      if (down) {
        if (used) codes.add(code);
      } else codes.delete(code);
      return used;
    },
    device(buttons) {
      other = buttons;
    },
    releaseAll() {
      codes.clear();
    },
    feed(event) {
      const s = state();
      const open = ensure(s);
      if (open && s) feedBattle(open, s, event.from, event.events);
    },
    shape(intent, dt) {
      const s = state();
      const open = ensure(s);
      if (!open || !s) {
        other = NO_MENU_INPUT;
        return intent;
      }
      const out = stepBattleScreen(open, s, held(), dt);
      other = NO_MENU_INPUT;
      return { ...IDLE, toggleView: intent.toggleView, ...(intent.setView === undefined ? {} : { setView: intent.setView }), ...(out.battle === undefined ? {} : { battle: out.battle }), ...(out.confirm === undefined ? {} : { confirm: true }) };
    },
    draw(frame, options) {
      const s = state();
      const open = ensure(s);
      if (!open || !s) return;
      const scene = battleScene(open, s, frame.width, frame.height);
      if (viewInfo(s.view).family === 'eyes' || viewInfo(s.view).family === 'behind') drawStagedBattle(frame, scene, s, options);
      else drawBattle(frame, scene);
    },
  };
}
