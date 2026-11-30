// The menu framework: a stack of screens, each a titled list with a cursor.
// It is plain data stepped by `stepMenu` and overlaid on a finished frame by
// `drawMenu`, so every view shares it, like the dialogue box.
//
// Input is its own tiny type rather than `Intent`. `stepMenu` takes the
// buttons as they are held and turns them into presses itself: a held button
// counts once, and the four directions repeat after a delay.

import { look } from './look.js';
import { GLYPH_H, LINE_HEIGHT } from '../render/font.js';
                                                
import { columnsFor, drawLines, fillRect, wrapText,                 } from '../render/text.js';

                            
                       
                         
                         
                          
                            
                           
 

                                         
export const MENU_BUTTONS                        = ['up', 'down', 'left', 'right', 'confirm', 'cancel'];
export const NO_MENU_INPUT            = { up: false, down: false, left: false, right: false, confirm: false, cancel: false };

/** Seconds a direction is held before it starts repeating. */
export const REPEAT_DELAY = 0.4;
/** Seconds between repeats once a direction is repeating. */
export const REPEAT_INTERVAL = 0.1;
/** List rows shown at once unless a screen asks for another number. */
export const DEFAULT_ROWS = 6;

const REPEATS                        = ['up', 'down', 'left', 'right'];

/** Which button a keyboard `code` is, while a menu is open. The playtest page uses this table. */
export const MENU_KEYS                                       = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', Space: 'confirm', KeyE: 'confirm',
  Escape: 'cancel', Backspace: 'cancel', Tab: 'cancel', KeyP: 'cancel',
};
/** Keys that open the pause menu from the game. */
export const MENU_OPEN_KEYS                    = ['Tab', 'KeyP'];

/** What choosing an item does to the stack. */
                        
                                                          
                                                                                                                  
                                                     
                              
                              

export const push = (screen            )             => ({ kind: 'push', screen });
export const POP             = { kind: 'pop' };
/** Leaves the top `count` screens at once. */
export const popMany = (count        )             => ({ kind: 'pop', count });
export const CLOSE             = { kind: 'close' };
export const STAY             = { kind: 'stay' };

                           
                         
                                                                       
                           
                                                                     
                             
                                       
                                                                                             
                                                  
 

/** Where a panel's parts sit, handed to a screen's own `draw`. `bodyTop` and `listTop` are the first pixel rows of the body text and of the visible list rows. */
                            
                     
                     
                         
                          
                           
                           
 

/** A screen's own drawing, run after the standard panel: swatches, bars, pictures. */
                                                                                     

                             
                         
                                      
                                                                                                                                                      
                
                                                             
                             
                                                               
                        
                                               
                            
                                            
                 
                                       
                 
 

                             
                         
                                      
                         
                              
                         
                            
 

const isEnabled = (item          )          => item.enabled !== false;

/** Build a screen with the cursor on its first enabled item. */
export function createScreen(spec            )             {
  const rows = spec.rows ?? DEFAULT_ROWS;
  if (!Number.isInteger(rows) || rows < 1) throw new RangeError(`A menu screen shows at least one row, not ${rows}.`);
  const first = spec.items.findIndex(isEnabled);
  const screen             = {
    title: spec.title,
    items: spec.items,
    ...(spec.body === undefined ? {} : { body: spec.body }),
    blocking: spec.blocking ?? true,
    rows,
    ...(spec.draw === undefined ? {} : { draw: spec.draw }),
    cursor: Math.max(0, first),
    scroll: 0,
  };
  keepVisible(screen);
  return screen;
}

                            
                                 
                                                                                                   
               
                                                                
                                               
 

/** Open a menu on a root screen. */
export function openMenu(root            )            {
  const heldFor = {}                              ;
  for (const b of MENU_BUTTONS) heldFor[b] = -1;
  return { screens: [root], time: 0, heldFor };
}

export const menuOpen = (stack           )          => stack.screens.length > 0;
export const topScreen = (stack           )                    => stack.screens[stack.screens.length - 1] ?? null;
/** True when the world should not be stepped. */
export const pausesWorld = (stack           )          => stack.screens.some(s => s.blocking);

const repeatsBy = (t        )         => (t < REPEAT_DELAY ? 0 : Math.floor((t - REPEAT_DELAY) / REPEAT_INTERVAL) + 1);

/** The buttons that count as pressed this step: a new press, or for a direction a repeat. */
function pressed(stack           , input           , dt        )            {
  const out = { ...NO_MENU_INPUT }                               ;
  for (const b of MENU_BUTTONS) {
    const before = stack.heldFor[b];
    if (!input[b]) {
      stack.heldFor[b] = -1;
      continue;
    }
    if (before < 0) {
      stack.heldFor[b] = 0;
      out[b] = true;
      continue;
    }
    const after = before + dt;
    stack.heldFor[b] = after;
    if (REPEATS.includes(b) && repeatsBy(after) > repeatsBy(before)) out[b] = true;
  }
  return out;
}

function keepVisible(screen            )       {
  if (screen.cursor < screen.scroll) screen.scroll = screen.cursor;
  else if (screen.cursor >= screen.scroll + screen.rows) screen.scroll = screen.cursor - screen.rows + 1;
  screen.scroll = Math.max(0, Math.min(screen.scroll, Math.max(0, screen.items.length - screen.rows)));
}

/** Move the cursor one enabled item up (-1) or down (+1), wrapping at the ends. With nothing enabled it stays. */
export function moveCursor(screen            , direction        )       {
  const n = screen.items.length;
  for (let i = 1; i <= n; i++) {
    const at = (((screen.cursor + direction * i) % n) + n) % n;
    if (isEnabled(screen.items[at] )) {
      screen.cursor = at;
      break;
    }
  }
  keepVisible(screen);
}

function apply(stack           , action            )       {
  if (action.kind === 'push') stack.screens.push(action.screen);
  else if (action.kind === 'pop') for (let i = 0; i < (action.count ?? 1); i++) stack.screens.pop();
  else if (action.kind === 'close') stack.screens.length = 0;
}

/** Advance the menu by `dt` seconds with the buttons as held now. Does nothing once the stack is empty. */
export function stepMenu(stack           , input           , dt        )       {
  if (!menuOpen(stack)) return;
  stack.time += dt;
  const hit = pressed(stack, input, dt);
  const screen = topScreen(stack) ;
  if (hit.up) moveCursor(screen, -1);
  if (hit.down) moveCursor(screen, 1);
  const item = screen.items[screen.cursor];
  if (item && isEnabled(item)) {
    if (hit.left) item.onAdjust?.(-1);
    if (hit.right) item.onAdjust?.(1);
    if (hit.confirm) {
      apply(stack, item.onConfirm());
      return;
    }
  }
  if (hit.cancel) apply(stack, POP);
}

// Drawing.

const MARGIN = 4;
const PADDING = 4;
const MAX_WIDTH = 150;

/** The panel's rectangle for a screen in a frame of the given size. */
export function menuRect(frameWidth        , frameHeight        , screen            )                                                          {
  const width = Math.min(MAX_WIDTH, frameWidth - 2 * MARGIN);
  const bodyLines = screen.body === undefined ? 0 : wrapText(screen.body, width - 2 * PADDING).length;
  const hasDetail = screen.items.some(i => i.detail !== undefined);
  const rows = Math.min(screen.rows, screen.items.length);
  const lines = 1 + bodyLines + rows + (hasDetail ? 1 : 0);
  const height = Math.min(frameHeight - 2 * MARGIN, lines * LINE_HEIGHT + 2 * PADDING + 4);
  return { x: Math.floor((frameWidth - width) / 2), y: Math.floor((frameHeight - height) / 2), width, height };
}

const clip = (text        , maxWidth        )         => {
  const cols = columnsFor(maxWidth);
  return text.length <= cols ? text : text.slice(0, Math.max(0, cols - 1)) + '.';
};

/** Overlay the top screen on a frame a view has already drawn. Returns the panel's rectangle, or null when closed. */
export function drawMenu(frame       , stack           )                    {
  const screen = topScreen(stack);
  if (!screen) return null;
  const r = menuRect(frame.width, frame.height, screen);
  const { edge: EDGE, panel: PANEL, ink: INK, dim: DIM, bar: BAR, title: TITLE } = look();
  fillRect(frame, r.x, r.y, r.width, r.height, EDGE);
  fillRect(frame, r.x + 1, r.y + 1, r.width - 2, r.height - 2, PANEL);
  const inner = r.width - 2 * PADDING;
  const left = r.x + PADDING;
  let y = r.y + PADDING;
  drawLines(frame, [clip(screen.title, inner)], left, y, TITLE);
  y += LINE_HEIGHT + 2;
  const bodyTop = y;
  if (screen.body !== undefined) {
    const lines = wrapText(screen.body, inner);
    drawLines(frame, lines, left, y, INK);
    y += lines.length * LINE_HEIGHT;
  }
  const listTop = y;
  const shown = screen.items.slice(screen.scroll, screen.scroll + screen.rows);
  shown.forEach((item, row) => {
    const index = screen.scroll + row;
    const enabled = isEnabled(item);
    const on = index === screen.cursor;
    if (on) fillRect(frame, r.x + 2, y - 1, r.width - 4, GLYPH_H + 2, BAR);
    drawLines(frame, [(on ? '> ' : '  ') + clip(item.label, inner - 12)], left, y, enabled ? INK : DIM);
    y += LINE_HEIGHT;
  });
  // Arrows at the right edge say the list goes on above or below.
  const ax = r.x + r.width - PADDING - 5;
  const top = r.y + PADDING + LINE_HEIGHT + 2;
  if (screen.scroll > 0) for (let i = 0; i < 3; i++) fillRect(frame, ax + i, top + 2 - i, 5 - 2 * i, 1, INK);
  if (screen.scroll + screen.rows < screen.items.length) for (let i = 0; i < 3; i++) fillRect(frame, ax + i, y - 5 + i, 5 - 2 * i, 1, INK);
  const detail = screen.items[screen.cursor]?.detail;
  if (detail !== undefined) drawLines(frame, [clip(detail, inner)], left, y + 2, DIM);
  screen.draw?.(frame, { x: r.x, y: r.y, width: r.width, height: r.height, bodyTop, listTop }, screen);
  return { x: r.x, y: r.y, width: r.width, height: r.height, lines: 0 };
}
