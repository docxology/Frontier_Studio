// The battle screen as a page uses it: the glue between a page's keys and loop and the presentation
// machine in battle.ts. A page tells the session about key presses and `battle-turn` events, passes
// each step's intent through `shape` (which, while a battle is on, replaces it with the player's
// battle choices), and calls `draw` over whichever view is showing. Pure and headless: the page's
// own code is only the two key listeners and the event subscription.

import { drawBattle } from '../render/battle.ts';
import { drawStagedBattle } from '../render/battle3d.ts';
import type { Frame } from '../render/frame.ts';
import { IDLE, type GameState, type Intent } from '../sim/state.ts';
import { viewInfo } from '../sim/view.ts';
import { battleScene, feedBattle, openBattleScreen, stepBattleScreen, type BattleScreen } from './battle.ts';
import { MENU_BUTTONS, MENU_KEYS, NO_MENU_INPUT, type MenuButton, type MenuInput } from './menu.ts';

type TurnEvent = { readonly from: Parameters<typeof feedBattle>[2]; readonly events: Parameters<typeof feedBattle>[3] };

export interface BattleSession {
  /** True while a battle is on in the game this session watches. */
  readonly active: boolean;
  /** The machine, when a battle is on (for tests and consoles). */
  readonly screen: BattleScreen | null;
  /** A key went down or up. True when the key is one the battle screen uses and a battle is on, so the page may keep it from the browser. */
  key(code: string, down: boolean): boolean;
  /** The buttons another device holds this step (a pad's or touch's interface actions, src/input/interface.ts); they count with the keys, for the next `shape` only. */
  device(buttons: MenuInput): void;
  /** Forget every held key (the page lost focus). */
  releaseAll(): void;
  /** A `battle-turn` event arrived from the bus. */
  feed(event: TurnEvent): void;
  /** The intent for the next step: unchanged when no battle is on, otherwise the view switch of `intent` and the battle's own choices. */
  shape(intent: Intent, dt: number): Intent;
  /** Draw the battle over `frame`, covering the view. Does nothing when no battle is on. `options` carry the motion preferences the chase staging follows (`reducedMotion`, `fixedHorizon`), as the views' own options do. */
  draw(frame: Frame, options?: { readonly reducedMotion?: boolean; readonly fixedHorizon?: boolean }): void;
}

export function createBattleSession(state: () => GameState | null): BattleSession {
  let screen: BattleScreen | null = null;
  const codes = new Set<string>();
  let other: MenuInput = NO_MENU_INPUT;

  const ensure = (s: GameState | null): BattleScreen | null => {
    if (!s || !s.battle || !s.battleData) {
      screen = null;
      return null;
    }
    return (screen ??= openBattleScreen(s));
  };
  const held = (): MenuInput => {
    const out = { ...other } as Record<MenuButton, boolean>;
    for (const code of codes) {
      const button = MENU_KEYS[code];
      if (button !== undefined && MENU_BUTTONS.includes(button)) out[button] = true;
    }
    return out as MenuInput;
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
