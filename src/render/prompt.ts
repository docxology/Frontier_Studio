// The interaction prompt: a short line naming the key and the action ("F  Read") when the
// player is pointing at something. The target is the simulation's `target(state)`, so the
// prompt, the reticle and the interact key can never disagree. It follows the reveal like the
// rest of the display: in unknown ground it is exactly gray. It reads the state and never changes it.

import { withPalette } from '../reveal/order.ts';
import { applyReveal, reveal } from '../reveal/reveal.ts';
import { target, type Target } from '../sim/interact.ts';
import type { GameState } from '../sim/state.ts';
import { valueAt } from '../world/exploration.ts';
import { regionAt } from '../world/map.ts';
import type { Frame } from './frame.ts';
import { GLYPH_H } from './font.ts';
import { drawText, fillRect, lineWidth } from './text.ts';

export interface PromptOptions {
  /** The label of the interact key. Absent: "F". */
  readonly key?: string;
  /** Where to centre the prompt's top edge. Absent: the middle of the frame's bottom. */
  readonly at?: { readonly x: number; readonly y: number };
  /** Pixels per text unit. Absent: 1 in a small frame, 2 in a large one. */
  readonly unit?: number;
}

const VERBS: Readonly<Record<string, string>> = { sign: 'Read', person: 'Talk', item: 'Take', door: 'Open', creature: 'Look', beacon: 'Look' };

let verbText: ((key: string) => string) | null = null;

/** Hand the prompt its words in another language: `text` is given the kind of target (`sign`, `person`, ... or `use`). The interface layer sets this; absent means English. */
export function setVerbText(text: ((key: string) => string) | null): void {
  verbText = text;
}

/** The action named for a target: by its kind, "Use" for a kind of the author's own. */
export const verbFor = (t: Target): string => {
  if (t.entity?.opens === true && t.entity.open === true) return verbText === null ? 'Close' : verbText('doorShut'); // an open door is closed by the same key
  const english = Object.hasOwn(VERBS, t.kind) ? VERBS[t.kind]! : 'Use';
  return verbText === null ? english : verbText(Object.hasOwn(VERBS, t.kind) ? t.kind : 'use');
};

/** The prompt text for a target: the key, two spaces, the action. Null for no target. */
export const promptText = (t: Target | null, key = 'F'): string | null => (t ? `${key.replace(/[^\x20-\x7e]/g, '?')}  ${verbFor(t)}` : null);

/** Draw the prompt for the current target. Returns the text drawn, or null when there is no target and nothing was drawn. */
export function drawPrompt(frame: Frame, state: GameState, options: PromptOptions = {}): string | null {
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
