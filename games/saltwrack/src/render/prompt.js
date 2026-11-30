// The interaction prompt: a short line naming the key and the action ("F  Read") when the
// player is pointing at something. The target is the simulation's `target(state)`, so the
// prompt, the reticle and the interact key can never disagree. It follows the reveal like the
// rest of the display: in unknown ground it is exactly gray. It reads the state and never changes it.

import { withPalette } from '../reveal/order.js';
import { applyReveal, reveal } from '../reveal/reveal.js';
import { target,             } from '../sim/interact.js';
                                                 
import { valueAt } from '../world/exploration.js';
import { regionAt } from '../world/map.js';
                                        
import { GLYPH_H } from './font.js';
import { drawText, fillRect, lineWidth } from './text.js';

                                
                                                    
                        
                                                                                         
                                                           
                                                                            
                         
 

const VERBS                                   = { sign: 'Read', person: 'Talk', item: 'Take', door: 'Open', creature: 'Look', beacon: 'Look' };

let verbText                                   = null;

/** Hand the prompt its words in another language: `text` is given the kind of target (`sign`, `person`, ... or `use`). The interface layer sets this; absent means English. */
export function setVerbText(text                                  )       {
  verbText = text;
}

/** The action named for a target: by its kind, "Use" for a kind of the author's own. */
export const verbFor = (t        )         => {
  if (t.entity?.opens === true && t.entity.open === true) return verbText === null ? 'Close' : verbText('doorShut'); // an open door is closed by the same key
  const english = Object.hasOwn(VERBS, t.kind) ? VERBS[t.kind]  : 'Use';
  return verbText === null ? english : verbText(Object.hasOwn(VERBS, t.kind) ? t.kind : 'use');
};

/** The prompt text for a target: the key, two spaces, the action. Null for no target. */
export const promptText = (t               , key = 'F')                => (t ? `${key.replace(/[^\x20-\x7e]/g, '?')}  ${verbFor(t)}` : null);

/** Draw the prompt for the current target. Returns the text drawn, or null when there is no target and nothing was drawn. */
export function drawPrompt(frame       , state           , options                = {})                {
  const text = promptText(target(state), options.key);
  if (text === null) return null;
  const u = options.unit ?? (frame.width >= 280 ? 2 : 1);
  const x0 = Math.floor(state.player.x);
  const y0 = Math.floor(state.player.y);
  const region = regionAt(state.map, x0, y0);
  const p = withPalette(reveal(valueAt(state.field, x0, y0), state.tuning), region);
  const hue = region.hue;
  const ink = applyReveal([0.97, 0.95, 0.88], p, hue);
  const back = applyReveal([0.07, 0.07, 0.09], p, hue);
  const w = lineWidth(text, u);
  const h = GLYPH_H * u;
  const pad = 2 * u;
  const cx = options.at?.x ?? Math.floor(frame.width / 2);
  const top = options.at?.y ?? frame.height - h - 3 * pad;
  const left = cx - Math.floor(w / 2);
  fillRect(frame, left - pad, top - pad, w + 2 * pad, h + 2 * pad, back);
  drawText(frame, text, left, top, ink, { scale: u });
  return text;
}
