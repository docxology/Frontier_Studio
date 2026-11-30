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

import { GLYPH_H, LINE_HEIGHT } from '../render/font.ts';
import type { Frame } from '../render/frame.ts';
import { drawLines, fillRect, wrapText } from '../render/text.ts';
import type { EventBus } from '../sim/events.ts';
import type { GameState } from '../sim/state.ts';
import { growthLines } from './growth.ts';
import { t } from './strings.ts';

export interface Notices {
  /** How many notices wait. */
  readonly pending: number;
  /** When `ready` (nothing else is being said), show the next waiting notice with `show`; at most one a call. */
  release(ready: boolean, show: (lines: readonly string[]) => void): void;
  /** Queue lines the page itself has to say (a save that could not be written), shown like the rest, in order. */
  post(lines: readonly string[]): void;
}

/** Collect the notices from `bus`. `state` is read when a notice is made (a load replaces it). `recovery` also collects `party-recovered`. */
export function createNotices(bus: EventBus, state: () => GameState, { recovery = false }: { readonly recovery?: boolean } = {}): Notices {
  const queue: Array<() => readonly string[]> = [];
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
export const HINTS = ['walk', 'view', 'interact', 'menu'] as const;
export type HintId = (typeof HINTS)[number];

/** The device a hint speaks in terms of: the keyboard, a gamepad or a touch screen, whichever the player used last. */
export type HintDevice = 'keys' | 'pad' | 'touch';

/** Seconds a hint stays at least, and at most, once it begins. */
export const HINT_MIN = 3;
export const HINT_MAX = 9;
/** Seconds of quiet after a hint before the next may begin. */
export const HINT_GAP = 4;

/** What the hints watch, as plain numbers the page counts. */
export interface HintContext {
  /** Seconds of play this step covers. */
  readonly dt: number;
  /** True while something else holds the player's attention (a box, a menu, a battle, a script): a hint waits and its clock stops. */
  readonly busy: boolean;
  /** Seconds of play so far this visit. */
  readonly played: number;
  /** Tiles walked so far this visit. */
  readonly walked: number;
  /** How many times the view has changed so far. */
  readonly viewChanges: number;
  /** True while the player faces something to use. */
  readonly facing: boolean;
  /** How many times the player has used something so far. */
  readonly interactions: number;
  /** How many times the pause menu has been opened so far. */
  readonly menuOpens: number;
}

export interface Hints {
  /** The hint on show, or null. */
  readonly current: HintId | null;
  /** Count one step. A hint ends when the player does what it says (after `HINT_MIN`) or after `HINT_MAX`; ending it remembers it. */
  step(context: HintContext): void;
}

/** `seen` is what is remembered now; `remember` is told each hint as it ends, once. */
export function createHints(seen: () => readonly string[], remember: (id: HintId) => void): Hints {
  let current: HintId | null = null;
  let shown = 0;
  let quiet = HINT_GAP; // the first hint may come at once
  let at = { viewChanges: 0, interactions: 0, menuOpens: 0 };
  const unseen = (id: HintId) => !seen().includes(id);
  const done = (id: HintId, c: HintContext): boolean =>
    id === 'walk' ? c.walked >= 2 : id === 'view' ? c.viewChanges > at.viewChanges : id === 'interact' ? c.interactions > at.interactions : c.menuOpens > at.menuOpens;
  /** Whether the moment of `id` has come. */
  const due = (id: HintId, c: HintContext): boolean =>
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

/** The key (or button) names a hint speaks in, for the device: what to press to walk, switch the view, use something and open the menu. */
export interface HintWords {
  readonly walk: string;
  readonly view: string;
  readonly interact: string;
  readonly menu: string;
  /** The buttons that choose a view directly, for a hint that says so. */
  readonly choose: string;
}

/** The text of a hint, in the active language and the terms of `device` (`hint.<id>.<device>` in src/ui/strings.ts). */
export const hintText = (id: HintId, device: HintDevice, words: HintWords): string => t(`hint.${id}.${device}`, { ...words });

const HINT_PANEL: readonly [number, number, number] = [0.07, 0.08, 0.12];
const HINT_EDGE: readonly [number, number, number] = [0.85, 0.87, 0.92];
const HINT_INK: readonly [number, number, number] = [0.96, 0.96, 0.92];

/** Draw a hint over a finished frame: a small panel above the bottom edge, so it covers neither the prompt nor a dialogue box. Interface, not world: it is not passed through the reveal. */
export function drawHint(frame: Frame, text: string): void {
  const margin = 4;
  const pad = 3;
  const lines = wrapText(text, frame.width - 2 * (margin + pad)).slice(0, 4);
  const height = (lines.length - 1) * LINE_HEIGHT + GLYPH_H + 2 * pad;
  const y = frame.height - margin - 34 - height;
  fillRect(frame, margin, y, frame.width - 2 * margin, height, HINT_EDGE);
  fillRect(frame, margin + 1, y + 1, frame.width - 2 * margin - 2, height - 2, HINT_PANEL);
  drawLines(frame, lines, margin + pad, y + pad, HINT_INK);
}
