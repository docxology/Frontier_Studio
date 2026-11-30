// Touch controls. The pure core (touchIntent, createTouchState) takes plain numbers and
// runs in Node; createTouchControls is the thin wrapper that listens to pointer events of
// type 'touch' and draws plain DOM elements over the canvas, never into the game frame.
//
// From above: the left half is a floating directional pad centred where the thumb landed.
// On the ground (chase and first person alike): the left half is the move stick (forward/back, strafe), the right half is
// look (drag sideways to turn, up and down to look up and down), and pushing the stick to its edge sprints. A button steps through the views: top-down, chase, first person, top-down; held for half a second it opens one
// button for each view, so any of them is one gesture away.
// Three more buttons, OK, Back and Menu, make the interface actions (src/input/interface.ts) that drive
// battles, dialogue and the pause menu; the same stick gives the four directions there.

import { IDLE,                            } from '../sim/state.js';
import { VIEW_ORDER, startView, tileView, viewInfo, walksOnGround } from '../sim/view.js';
import { MAX_LOOK, applyStickDeadZone } from './merge.js';
import { NO_DIRECTIONS, NO_UI, UI_ACTIONS, createUiPulses, stickDirections,                            } from './interface.js';

/** The on-screen buttons that make interface actions, with their labels. */
export const TOUCH_UI_BUTTONS                                                                   = [
  { action: 'accept', label: 'OK' },
  { action: 'back', label: 'Back' },
  { action: 'menu', label: 'Menu' },
];

/** The Switch view button: a tap steps to the next view; held this many seconds it opens one button for each view (`VIEW_ORDER`), and a finger that slides onto one and lifts, or a tap on one, goes straight to that view. */
export const LONG_PRESS_SECONDS = 0.5;

                                        

/** One finger on the screen. Positions are in pixels of the touch surface. */
                             
                      
                                                                                            
                           
                          
                          
            
            
                                                               
                
                                           
                
 

                               
                                                                    
                          
                                                                       
                            
                                                
                                   
                                                                                                      
                            
 

export const TOUCH_DEFAULTS               = { radius: 56, deadZone: 0.2, lookSensitivity: 0.006, sprintAt: 0.95 };

/** Which zone a touch beginning at x belongs to: the left half moves, the right half looks. */
export function zoneAt(x        , width        )            {
  return x < width / 2 ? 'move' : 'look';
}

/** The intent for the fingers now down. The one-shot view switch is added by the caller. */
export function touchIntent(touches                       , view          , options               = TOUCH_DEFAULTS)         {
  const mover = touches.find(t => t.zone === 'move');
  let axisX = 0;
  let axisY = 0;
  let sprint = false;
  if (mover) {
    const rawX = (mover.x - mover.startX) / options.radius;
    const rawY = (mover.y - mover.startY) / options.radius;
    const m = Math.hypot(rawX, rawY);
    // Clamp to the unit disc first, so a long drag never exceeds full deflection.
    const k = m > 1 ? 1 / m : 1;
    [axisX, axisY] = applyStickDeadZone(rawX * k, rawY * k, options.deadZone);
    sprint = walksOnGround(view) && Math.min(m, 1) >= options.sprintAt;
  }
  let look = 0;
  let pitch = 0;
  if (walksOnGround(view)) {
    for (const t of touches) if (t.zone === 'look') { look += (t.x - t.prevX) * options.lookSensitivity; pitch -= (t.y - t.prevY) * options.lookSensitivity; } // dragged up looks up, as the mouse moved up does
    look = Math.max(-MAX_LOOK, Math.min(MAX_LOOK, look));
    pitch = Math.max(-MAX_LOOK, Math.min(MAX_LOOK, pitch));
  }
  return { ...IDLE, axisX: axisX + 0, axisY: axisY + 0, look, ...(pitch === 0 ? {} : { pitch: pitch + 0 }), sprint };
}

                             
                                                                    
                                                              
                                               
                       
                                                                          
                    
                                                                                                                        
                   
                                                                                                                                                                                                
                 
                                                                                    
                                        
                                                                                   
                                   
                                            
                       
                                                  
                             
                                                          
                                 
                                                                                             
                                  
                                    
                                                                                                                               
                             
                                                                                 
                               
                                             
                                          
 

export function createTouchState(options               = TOUCH_DEFAULTS)             {
  const touches = new Map                    ();
  let toggle = false;
  let wanted                  = null;
  let pressing = false;
  let heldFor = 0;
  let open = false;
  let over                  = null;
  const down = new Set          ();
  const tapped = new Set          ();
  const pulses = createUiPulses();
  let leaning = NO_DIRECTIONS;
  return {
    get touches() { return [...touches.values()]; },
    down(id, x, y, width) {
      const zone = zoneAt(x, width);
      // One finger per zone; a second finger in a zone that is already held is ignored.
      for (const t of touches.values()) if (t.zone === zone) return;
      touches.set(id, { id, zone, startX: x, startY: y, x, y, prevX: x, prevY: y });
    },
    move(id, x, y) {
      const t = touches.get(id);
      if (t) { t.x = x; t.y = y; }
    },
    up(id) { touches.delete(id); },
    tapToggle() { toggle = true; },
    get choosing() { return open; },
    get over() { return over; },
    viewDown() {
      pressing = true;
      heldFor = 0;
      over = null;
    },
    viewUp() {
      if (!pressing) return;
      pressing = false;
      if (!open) {
        if (heldFor < LONG_PRESS_SECONDS) toggle = true;
        return;
      }
      if (over !== null) {
        wanted = over;
        open = false;
      }
      over = null;
    },
    viewOver(view) { if (open && pressing) over = view; },
    chooseView(view) {
      if (!VIEW_ORDER.includes(view)) throw new RangeError(`'${view}' is not a view.`);
      wanted = view;
      open = false;
      pressing = false; // a second finger chose while the first still held: the hold is over, or the choices would open again
      over = null;
    },
    closeChoices() {
      open = false;
      pressing = false;
      over = null;
    },
    pressUi(action) { down.add(action); tapped.add(action); },
    releaseUi(action) { down.delete(action); },
    readUi(dt) {
      if (pressing && !open) {
        heldFor += dt;
        if (heldFor >= LONG_PRESS_SECONDS) open = true;
      }
      const stick = touchIntent([...touches.values()], tileView() ?? startView(), options); // the menus are steered like a tile view: no sprint, no look
      leaning = stickDirections(stick.axisX, stick.axisY, leaning);
      const level                            = { ...NO_UI, ...leaning };
      for (const a of UI_ACTIONS) if (down.has(a) || tapped.has(a)) level[a] = true;
      tapped.clear();
      return pulses.step(level, dt);
    },
    read(view) {
      const intent = touchIntent([...touches.values()], view, options);
      for (const t of touches.values()) { t.prevX = t.x; t.prevY = t.y; }
      const out = { ...intent, ...(toggle ? { toggleView: true } : {}), ...(wanted === null ? {} : { setView: wanted }) };
      toggle = false;
      wanted = null;
      return out;
    },
  };
}

/** What the Switch view button's choices say, one for each view in `VIEW_ORDER`. The page may put its own words on them (`TouchControls.label`). */
export const touchViewChoices = ()                                                                 => VIEW_ORDER.map(view => ({ view, label: viewInfo(view).label }));

                                
                               
                                                                     
                             
                                                                                                                                   
                                                                                                          
                                                                                                                            
               
                  
 

function node                                       (tag   , className        )                           {
  const e = document.createElement(tag);
  e.className = className;
  return e;
}

/**
 * Listen for touch pointers on `surface` and draw the controls inside `mount` (which should
 * be positioned). The controls stay hidden until a touch has been seen, so desktop users
 * never meet them.
 */
export function createTouchControls(surface             , mount             , options               = TOUCH_DEFAULTS)                {
  const state = createTouchState(options);
  const overlay = node('div', 'touch-controls');
  overlay.hidden = true;
  const ring = node('div', 'touch-ring');
  const knob = node('div', 'touch-knob');
  ring.hidden = true;
  knob.hidden = true;
  const button = node('button', 'touch-switch');
  button.type = 'button';
  button.textContent = 'Switch view';
  overlay.append(ring, knob, button);
  // The three choices a long press opens are made the first time they are needed, so a game that never uses them carries no extra buttons.
  let choices                                                    = null;
  const words                           = Object.fromEntries(touchViewChoices().map(c => [c.view, c.label]))                            ;
  const makeChoices = () => {
    choices = touchViewChoices().map(({ view }, i) => {
      const b = node('button', `touch-view touch-view-${view}`);
      b.type = 'button';
      b.textContent = words[view] ?? viewInfo(view).label;
      b.hidden = true;
      b.style.cssText = `position:absolute;right:96px;bottom:${24 + i * 64}px;min-width:112px;min-height:56px;padding:8px 14px;border-radius:28px;pointer-events:auto;touch-action:none;`;
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        state.chooseView(view);
        syncChoices();
      });
      overlay.append(b);
      return { view, b };
    });
  };
  const syncChoices = () => {
    if (state.choosing && choices === null) makeChoices();
    if (choices === null) return;
    for (const c of choices) {
      c.b.hidden = !state.choosing;
      c.b.style.outline = state.over === c.view ? '3px solid #f3d58a' : '';
    }
  };
  // The interface buttons are styled here, so the page's stylesheet needs no change.
  const uiButtons = TOUCH_UI_BUTTONS.map(({ action, label }, i) => {
    const b = node('button', `touch-ui touch-${action}`);
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = `position:absolute;right:24px;bottom:${96 + i * 72}px;min-width:56px;min-height:56px;padding:8px 14px;border-radius:28px;pointer-events:auto;touch-action:none;`;
    overlay.append(b);
    return { action, b };
  });
  mount.append(overlay);

  const local = (e              ) => {
    const r = surface.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, width: r.width };
  };
  const place = (e             , x        , y        , size        ) => {
    const o = overlay.getBoundingClientRect();
    const s = surface.getBoundingClientRect();
    e.style.left = `${s.left - o.left + x - size / 2}px`;
    e.style.top = `${s.top - o.top + y - size / 2}px`;
    e.style.width = e.style.height = `${size}px`;
  };
  const redraw = () => {
    const mover = state.touches.find(t => t.zone === 'move');
    ring.hidden = knob.hidden = !mover;
    if (!mover) return;
    const dx = mover.x - mover.startX;
    const dy = mover.y - mover.startY;
    const m = Math.hypot(dx, dy);
    const k = m > options.radius ? options.radius / m : 1;
    place(ring, mover.startX, mover.startY, options.radius * 2);
    place(knob, mover.startX + dx * k, mover.startY + dy * k, options.radius * 0.8);
  };
  const onDown = (e              ) => {
    if (e.pointerType !== 'touch') return;
    overlay.hidden = false;
    const p = local(e);
    state.down(e.pointerId, p.x, p.y, p.width);
    redraw();
  };
  const onMove = (e              ) => {
    if (e.pointerType !== 'touch') return;
    const p = local(e);
    state.move(e.pointerId, p.x, p.y);
    redraw();
  };
  const onEnd = (e              ) => {
    if (e.pointerType !== 'touch') return;
    state.up(e.pointerId);
    redraw();
  };
  // A button that can be seen answers whatever presses it: a finger, a pen, or a mouse on a touch-screen laptop.
  const onButton = (e              ) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId); // a mouse or a pen keeps the press too, so its release and its slide reach the button
    state.viewDown();
  };
  const onButtonMove = (e              ) => {
    // The finger that holds the button keeps this pointer, so what it is over is found by position.
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const hit = choices?.find(c => c.b === under);
    state.viewOver(hit?.view ?? null);
    syncChoices();
  };
  const onButtonUp = () => {
    state.viewUp();
    syncChoices();
  };
  const onSurfaceDown = () => {
    if (state.choosing) {
      state.closeChoices(); // a touch anywhere else closes the choices
      syncChoices();
    }
  };
  const uiDown = (action          ) => (e              ) => {
    e.preventDefault();
    state.pressUi(action);
  };
  const uiUp = (action          ) => (e              ) => {
    state.releaseUi(action);
  };
  const uiHandlers = uiButtons.map(({ action, b }) => ({ b, down: uiDown(action), up: uiUp(action) }));
  for (const h of uiHandlers) {
    h.b.addEventListener('pointerdown', h.down);
    h.b.addEventListener('pointerup', h.up);
    h.b.addEventListener('pointercancel', h.up);
  }
  surface.addEventListener('pointerdown', onSurfaceDown);
  surface.addEventListener('pointerdown', onDown);
  surface.addEventListener('pointermove', onMove);
  surface.addEventListener('pointerup', onEnd);
  surface.addEventListener('pointercancel', onEnd);
  button.addEventListener('pointerdown', onButton);
  button.addEventListener('pointermove', onButtonMove);
  button.addEventListener('pointerup', onButtonUp);
  button.addEventListener('pointercancel', onButtonUp);
  return {
    read: view => state.read(view),
    readUi: dt => {
      const held = state.readUi(dt);
      syncChoices();
      return held;
    },
    label(next) {
      button.textContent = next.switchView;
      Object.assign(words, next.views);
      for (const c of choices ?? []) c.b.textContent = words[c.view] ?? viewInfo(c.view).label;
    },
    show() { overlay.hidden = false; },
    dispose() {
      surface.removeEventListener('pointerdown', onDown);
      surface.removeEventListener('pointermove', onMove);
      surface.removeEventListener('pointerup', onEnd);
      surface.removeEventListener('pointercancel', onEnd);
      button.removeEventListener('pointerdown', onButton);
      button.removeEventListener('pointermove', onButtonMove);
      button.removeEventListener('pointerup', onButtonUp);
      button.removeEventListener('pointercancel', onButtonUp);
      surface.removeEventListener('pointerdown', onSurfaceDown);
      for (const h of uiHandlers) {
        h.b.removeEventListener('pointerdown', h.down);
        h.b.removeEventListener('pointerup', h.up);
        h.b.removeEventListener('pointercancel', h.up);
      }
      overlay.remove();
    },
  };
}
