// Text drawn into a frame with the Frontier bitmap font, with word wrapping.
// Text is interface, not world: it is not passed through the reveal.

                                            
import { ADVANCE, GLYPH_H, GLYPH_W, GLYPHS, LINE_HEIGHT, MISSING_GLYPH } from './font.js';
import {             put } from './frame.js';

/** The pixels a piece of text occupies. */
                             
                     
                     
                         
                          
                         
 

                            
                                                  
                          
                                                                       
                             
                                                                                        
                          
                                                                                                                                                           
                            
 

function scaleOf(style           )         {
  const s = style.scale ?? 1;
  if (!Number.isInteger(s) || s < 1) throw new RangeError(`Text scale must be a whole number of at least 1, not ${s}.`);
  return s;
}

const missing = new Set        ();
let onMissing                                  = null;

/** Every character the font lacked when text was drawn, each once, in the order met. A character here was drawn as a hollow box. */
export const missingGlyphs = ()                    => [...missing];

/** Forget what was reported, so the next missing character is reported again (a test's, or a new game's, start). */
export function resetMissingGlyphs()       {
  missing.clear();
}

/** Call `handler` once for each distinct character the font lacks, the first time it is drawn; null removes it. The page uses this to say so in the console. */
export function setMissingGlyphHandler(handler                                 )       {
  onMissing = handler;
}

/** Text is composed (NFC) before it is measured or drawn, so a letter and a combining accent that make one letter the font has are that letter. */
const compose = (text        )         => text.normalize('NFC');

/** The rows for a character: its glyph, or in strict mode a thrown sentence, or the hollow box (reported once). */
function glyphFor(ch        , strict         )                    {
  const glyph = Object.hasOwn(GLYPHS, ch) ? GLYPHS[ch] : undefined;
  if (glyph) return glyph;
  if (strict) throw new RangeError(`The font has no glyph for ${JSON.stringify(ch)}; it covers printable ASCII and the accented Latin letters (docs/PROJECT_FORMAT.md).`);
  if (!missing.has(ch)) {
    missing.add(ch);
    onMissing?.(ch);
  }
  return MISSING_GLYPH;
}

function check(text        )       {
  for (const ch of text) if (ch !== '\n') glyphFor(ch, true);
}

/** Width in pixels of one line of text (no wrapping), including no trailing gap. */
export function lineWidth(line        , scale = 1)         {
  line = compose(line);
  return line.length === 0 ? 0 : ((line.length - 1) * ADVANCE + GLYPH_W) * scale;
}

/** How many characters fit across `maxWidth` pixels. */
export function columnsFor(maxWidth        , scale = 1)         {
  return Math.max(0, Math.floor((maxWidth / scale - GLYPH_W) / ADVANCE) + 1);
}

/** Break text into lines no wider than `maxWidth`. Breaks at spaces and newlines; a word longer than a line is split. */
export function wrapText(text        , maxWidth        , scale = 1, strict = false)           {
  text = compose(text);
  if (strict) check(text);
  const cols = columnsFor(maxWidth, scale);
  if (cols < 1) throw new RangeError(`A width of ${maxWidth} pixels does not fit one character at scale ${scale}.`);
  const out           = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      let rest = word;
      while (rest.length > cols) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(rest.slice(0, cols));
        rest = rest.slice(cols);
      }
      if (line === '') line = rest;
      else if (line.length + 1 + rest.length <= cols) line += ` ${rest}`;
      else {
        out.push(line);
        line = rest;
      }
    }
    out.push(line);
  }
  return out;
}

/** The pixel box that already-wrapped lines occupy when drawn at (x, y). */
export function measureLines(lines                   , x        , y        , scale = 1)             {
  const width = lines.reduce((w, l) => Math.max(w, lineWidth(l, scale)), 0);
  const height = lines.length === 0 ? 0 : ((lines.length - 1) * LINE_HEIGHT + GLYPH_H) * scale;
  return { x, y, width, height, lines: lines.length };
}

/** Fill a rectangle, clipped to the frame. */
export function fillRect(frame       , x        , y        , w        , h        , c     )       {
  const x1 = Math.min(frame.width, x + w);
  const y1 = Math.min(frame.height, y + h);
  for (let py = Math.max(0, y); py < y1; py++) for (let px = Math.max(0, x); px < x1; px++) put(frame, px, py, c);
}

/** Draw already-wrapped lines. Pixels outside the frame are clipped. Returns the box the full text occupies. */
export function drawLines(frame       , lines                   , x        , y        , color     , style            = {})             {
  const scale = scaleOf(style);
  let left = style.limit ?? Infinity;
  const strict = style.strict === true;
  lines.forEach((line, row) => {
    line = compose(line);
    for (let i = 0; i < line.length && left > 0; i++, left--) {
      const glyph = glyphFor(line[i] , strict);
      for (let gy = 0; gy < GLYPH_H; gy++) {
        for (let gx = 0; gx < GLYPH_W; gx++) {
          if (glyph[gy] [gx] === '#') fillRect(frame, x + (i * ADVANCE + gx) * scale, y + (row * LINE_HEIGHT + gy) * scale, scale, scale, color);
        }
      }
    }
  });
  return measureLines(lines, x, y, scale);
}

/** Wrap (if `maxWidth` is set) and draw text. Returns the box it occupies. */
export function drawText(frame       , text        , x        , y        , color     , style            = {})             {
  const scale = scaleOf(style);
  if (style.strict) check(compose(text));
  const lines = style.maxWidth === undefined ? compose(text).split('\n') : wrapText(text, style.maxWidth, scale, style.strict === true);
  return drawLines(frame, lines, x, y, color, style);
}
