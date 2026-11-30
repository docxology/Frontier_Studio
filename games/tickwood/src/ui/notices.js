// Lines the game says on its own account, not a script's: a creature has changed form (`creature-changed`) and, for a
// page that wants it, that a lost battle brought the player back to the last place rested (`party-recovered`). A
// script's `say` and these use the one box a page has, and a box replaces the one open, so a notice shown at the
// moment it happens could cover a script's page the player had not read (and closing it would confirm that page
// unseen). So notices wait in a queue and are shown one at a time, each only when nothing else is being said: no
// box open, no script running or waiting to run, no battle on. Their words are made when they are shown, in the
// language of that moment. Pure: the page says when it is ready and what showing means.
//
// The first minute's hints are here too, because they are the game speaking on its own account, but they are not
// notices: a hint never opens a box (a box takes the keys and would stop the pause menu from opening), it is a line
// drawn over the picture while play goes on, shown once for each of four moments and remembered by name.

import { look } from './look.js';
import { GLYPH_H, LINE_HEIGHT } from '../render/font.js';
                                                
import { drawLines, fillRect, wrapText } from '../render/text.js';
                                                 
import { target } from '../sim/interact.js';
                                                 
import { growthLines } from './growth.js';
import { t } from './strings.js';

                          
                               
                           
                                                                                                                 
                                                                          
                                                                                                                  
                                       
 

/** Collect the notices from `bus`. `state` is read when a notice is made (a load replaces it). `recovery` also collects `party-recovered`. */
export function createNotices(bus          , state                 , { recovery = false }                                  = {})          {
  const queue                                 = [];
  bus.on('creature-changed', e => void queue.push(() => growthLines(e, state())));
  if (recovery) bus.on('party-recovered', () => void queue.push(() => [t('rest.recovered')]));
  return {
    get pending() {
      return queue.length;
    },
    post(lines) {
      queue.push(() => lines);
    },
    release(ready, show) {
      if (!ready) return;
      // A notice with nothing to say (a game with no battle data to name species by) is dropped, and the next is shown.
      for (let made = queue.shift(); made !== undefined; made = queue.shift()) {
        const lines = made();
        if (lines.length > 0) return show(lines);
      }
    },
  };
}

// ---- The first minute's hints ----------------------------------------------------------------------------------

/** The four hints, in the order their moments usually come: how to walk, how to see the other views, what can be used, and the pause menu. */
export const HINTS = ['walk', 'view', 'interact', 'menu']         ;
                                            

/** The device a hint speaks in terms of: the keyboard, a gamepad or a touch screen, whichever the player used last. */
                                                  

/** Seconds a hint stays at least, and at most, once it begins. */
export const HINT_MIN = 3;
export const HINT_MAX = 9;
/** Seconds of quiet after a hint before the next may begin. */
export const HINT_GAP = 4;

/** What the hints watch, as plain numbers the page counts. */
                              
                                          
                      
                                                                                                                                      
                         
                                           
                          
                                        
                          
                                                    
                               
                                                      
                           
                                                             
                                
                                                              
                             
 

                        
                                   
                                  
                                                                                                                                      
                                   
 

/** `seen` is what is remembered now; `remember` is told each hint as it ends, once. */
export function createHints(seen                         , remember                      )        {
  let current                = null;
  let shown = 0;
  let quiet = HINT_GAP; // the first hint may come at once
  let at = { viewChanges: 0, interactions: 0, menuOpens: 0 };
  const unseen = (id        ) => !seen().includes(id);
  const done = (id        , c             )          =>
    id === 'walk' ? c.walked >= 2 : id === 'view' ? c.viewChanges > at.viewChanges : id === 'interact' ? c.interactions > at.interactions : c.menuOpens > at.menuOpens;
  /** Whether the moment of `id` has come. */
  const due = (id        , c             )          =>
    id === 'walk' ? c.played >= 0.5 : id === 'interact' ? c.facing : id === 'view' ? c.walked >= 6 || c.played >= 25 : c.played >= 50;
  return {
    get current() {
      return current;
    },
    step(c) {
      if (c.busy) return;
      if (current !== null) {
        shown += c.dt;
        if ((shown >= HINT_MIN && done(current, c)) || shown >= HINT_MAX) {
          remember(current);
          current = null;
          quiet = 0;
        }
        return;
      }
      quiet += c.dt;
      if (quiet < HINT_GAP) return;
      const next = HINTS.find(id => unseen(id) && due(id, c));
      if (next === undefined) return;
      current = next;
      shown = 0;
      at = { viewChanges: c.viewChanges, interactions: c.interactions, menuOpens: c.menuOpens };
    },
  };
}

/** What the hints watch, counted from the game's steps; one per game, made again when a game begins. */
                            
                                                                                
                            
                                                                                                                                                                                                  
                                                                               
 

/** Counts time played, tiles walked, view changes, things used and menu openings from `first` on, and feeds `hints` (unless `allSeen()`). */
export function createHintWatch(first           , hints       , allSeen               )            {
  const counts = { played: 0, walked: 0, viewChanges: 0, interactions: 0, menuOpens: 0, view: first.view, x: first.player.x, y: first.player.y, menu: false };
  return {
    menu(open) {
      if (open && !counts.menu) counts.menuOpens++;
      counts.menu = open;
    },
    step(state, dt, busy, interacted) {
      counts.played += dt;
      const moved = Math.hypot(state.player.x - counts.x, state.player.y - counts.y);
      if (moved < 2) counts.walked += moved; // a jump (a warp, a load) is not walking
      counts.x = state.player.x;
      counts.y = state.player.y;
      if (state.view !== counts.view) counts.viewChanges++;
      counts.view = state.view;
      if (interacted) counts.interactions++;
      if (!allSeen()) hints.step({ dt, busy, played: counts.played, walked: counts.walked, viewChanges: counts.viewChanges, facing: target(state) !== null, interactions: counts.interactions, menuOpens: counts.menuOpens });
    },
  };
}

/** The key (or button) names a hint speaks in, for the device: what to press to walk, switch the view, use something and open the menu. */
                            
                        
                        
                            
                        
                                                                          
                          
 

/** The text of a hint, in the active language and the terms of `device` (`hint.<id>.<device>` in src/ui/strings.ts). */
export const hintText = (id        , device            , words           )         => t(`hint.${id}.${device}`, { ...words });

/** Draw a hint over a finished frame: a small panel above the bottom edge, so it covers neither the prompt nor a dialogue box. Interface, not world: it is not passed through the reveal. */
export function drawHint(frame       , text        )       {
  const margin = 4;
  const pad = 3;
  const lines = wrapText(text, frame.width - 2 * (margin + pad)).slice(0, 4);
  const height = (lines.length - 1) * LINE_HEIGHT + GLYPH_H + 2 * pad;
  const y = frame.height - margin - 34 - height;
  const { edge: HINT_EDGE, panel: HINT_PANEL, ink: HINT_INK } = look();
  fillRect(frame, margin, y, frame.width - 2 * margin, height, HINT_EDGE);
  fillRect(frame, margin + 1, y + 1, frame.width - 2 * margin - 2, height - 2, HINT_PANEL);
  drawLines(frame, lines, margin + pad, y + pad, HINT_INK);
}
