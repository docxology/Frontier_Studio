// The dialogue box: pages of text typed out one character at a time, with a
// prompt to continue. It is plain data stepped by `stepDialogue` and overlaid
// on a finished frame by `drawDialogue`, so every view shares it.
//
// Input is its own tiny type rather than `Intent`: the player pressing a
// confirm key is `{ advance: true }`. Holding the key counts once.

                                            
import { GLYPH_H, LINE_HEIGHT } from '../render/font.js';
                                                
import { drawLines, fillRect, measureLines, wrapText,                 } from '../render/text.js';

                                
                            
 

export const NO_INPUT                = { advance: false };

/** Characters revealed per second. */
export const TYPE_RATE = 40;
/** Wrapped lines per page. */
export const PAGE_LINES = 3;
const MARGIN = 4;
const PADDING = 4;
const PANEL      = [0.07, 0.08, 0.12];
const EDGE      = [0.85, 0.87, 0.92];
const INK      = [0.96, 0.96, 0.92];

                           
                                        
                                                 
                                       
               
                                                                                 
                
                                                                 
               
                                                              
                  
                                                                                  
                
                                                          
                              
 

const charsOnPage = (lines                   )         => lines.reduce((n, l) => n + l.length, 0);

/**
 * Open a box. A string is wrapped to the frame and split into pages of
 * PAGE_LINES lines; an array of strings gives one page each (each wrapped, and
 * rejected if it needs more than PAGE_LINES lines).
 */
export function openDialogue(text                            , frameWidth        )           {
  const inner = frameWidth - 2 * (MARGIN + PADDING);
  let pages            ;
  if (typeof text === 'string') {
    const lines = wrapText(text, inner);
    pages = [];
    for (let i = 0; i < lines.length; i += PAGE_LINES) pages.push(lines.slice(i, i + PAGE_LINES));
  } else {
    pages = text.map(t => {
      const lines = wrapText(t, inner);
      if (lines.length > PAGE_LINES) throw new RangeError(`A dialogue page wraps to ${lines.length} lines; the most is ${PAGE_LINES}: ${JSON.stringify(t)}`);
      return lines;
    });
  }
  if (pages.length === 0) throw new RangeError('A dialogue needs at least one page of text.');
  return { pages, page: 0, shown: 0, time: 0, closed: false, held: false, frameWidth };
}

/** True when the current page is fully typed, so the next advance turns the page. */
export const pageDone = (d          )          => d.shown >= charsOnPage(d.pages[d.page] );

/** Advance time by `dt` seconds with the player's input. A press finishes the typing, then turns the page, then closes the box. */
export function stepDialogue(d          , input               , dt        )       {
  if (d.closed) return;
  d.time += dt;
  const pressed = input.advance && !d.held;
  d.held = input.advance;
  const total = charsOnPage(d.pages[d.page] );
  if (pressed) {
    if (d.shown < total) d.shown = total;
    else if (d.page + 1 < d.pages.length) {
      d.page += 1;
      d.shown = 0;
    } else d.closed = true;
    return;
  }
  d.shown = Math.min(total, d.shown + TYPE_RATE * dt);
}

/** The box's rectangle in a frame of the given size. */
export function dialogueRect(frameWidth        , frameHeight        )                                                          {
  const height = PAGE_LINES * LINE_HEIGHT - (LINE_HEIGHT - GLYPH_H) + 2 * PADDING + LINE_HEIGHT / 2;
  return { x: MARGIN, y: frameHeight - MARGIN - height, width: frameWidth - 2 * MARGIN, height };
}

/** Overlay the box on a frame a view has already drawn. Returns the box's rectangle, or null when closed. */
export function drawDialogue(frame       , d          )                    {
  if (d.closed) return null;
  const r = dialogueRect(frame.width, frame.height);
  fillRect(frame, r.x, r.y, r.width, r.height, EDGE);
  fillRect(frame, r.x + 1, r.y + 1, r.width - 2, r.height - 2, PANEL);
  const lines = d.pages[d.page] ;
  drawLines(frame, lines, r.x + PADDING, r.y + PADDING, INK, { limit: Math.floor(d.shown) });
  if (pageDone(d) && Math.floor(d.time * 2) % 2 === 0) {
    // A small downward arrow at the lower right says "press to continue".
    const ax = r.x + r.width - PADDING - 5;
    const ay = r.y + r.height - PADDING - 4;
    for (let i = 0; i < 3; i++) fillRect(frame, ax + i, ay + i, 5 - 2 * i, 1, INK);
  }
  const full = measureLines(lines, r.x + PADDING, r.y + PADDING);
  return { x: r.x, y: r.y, width: r.width, height: r.height, lines: full.lines };
}
