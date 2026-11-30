// The exported player's pause menu: Tab or P opens it, the keys and the pad drive it, and a blocking screen stops the world.
// Pure, so a Node test drives it: the page passes the keys it hears and the levels the devices show, and draws what this draws.
// The screens it opens are src/ui/screens/pause.ts (Settings is the real one).

import type { MenuLevels } from '../input/interface.ts';
import type { Frame } from '../render/frame.ts';
import { drawMenu, MENU_KEYS, MENU_OPEN_KEYS, menuOpen, type MenuButton, type MenuInput, type MenuScreen, type MenuStack, openMenu, pausesWorld, stepMenu, topScreen } from '../ui/menu.ts';

export interface PauseController {
  /** True while the menu is open. */
  readonly open: boolean;
  /** The screen on top, or null when the menu is closed. */
  readonly screen: MenuScreen | null;
  /** Open the menu on a fresh root screen; nothing when it is open already or `canOpen` says not now. */
  show(): void;
  /** Close it. */
  hide(): void;
  /** A key went down (`down` true) or up. True when the menu used the key, so the page should not act on it too. */
  key(code: string, down: boolean): boolean;
  /** Step the menu by `dt` seconds with the buttons of the devices (a pad's, touch's) added to the keys held. True while the world should wait. */
  tick(dt: number, device: MenuLevels): boolean;
  /** Overlay the menu on a finished frame, when it is open. */
  draw(frame: Frame): void;
  /** Build the screens again where the player is (the language changed, so the words they were made with are stale), with each cursor where it was. */
  rebuild(): void;
}

/**
 * `build` makes the root screen; `canOpen` says whether the game may be paused now (not in a battle or a box).
 * `intercept` is offered each key that goes down while the menu is open, before the menu: true means it was taken
 * for something else (the keys screen waiting for a new key), so the menu does not act on it.
 */
export function createPauseController(build: () => MenuScreen, canOpen: () => boolean = () => true, intercept: (code: string) => boolean = () => false): PauseController {
  let menu: MenuStack | null = null;
  const held = new Set<string>();
  // Keys that went down since the last step, even if they are up again by now: a tap shorter than a frame still counts once.
  const tapped = new Set<string>();
  const hide = (): void => {
    menu = null;
    held.clear();
    tapped.clear();
  };
  const show = (): void => {
    if (menu !== null || !canOpen()) return;
    menu = openMenu(build());
  };
  return {
    get open() {
      return menu !== null;
    },
    get screen() {
      return menu === null ? null : topScreen(menu);
    },
    show,
    hide,
    key(code, down) {
      if (!down) {
        held.delete(code);
        return false;
      }
      if (menu !== null) {
        if (intercept(code)) return true;
        if (MENU_KEYS[code] === undefined) return false;
        held.add(code);
        tapped.add(code);
        return true;
      }
      if (!MENU_OPEN_KEYS.includes(code) || !canOpen()) return false;
      show();
      return true;
    },
    tick(dt, device) {
      if (menu === null) return false;
      const levels = { ...device } as Record<MenuButton, boolean>;
      for (const code of held) levels[MENU_KEYS[code]!] = true;
      for (const code of tapped) levels[MENU_KEYS[code]!] = true;
      tapped.clear();
      stepMenu(menu, levels as MenuInput, dt);
      if (!menuOpen(menu)) {
        hide();
        return false;
      }
      return pausesWorld(menu);
    },
    draw(frame) {
      if (menu !== null) drawMenu(frame, menu);
    },
    rebuild() {
      if (menu === null) return;
      // The same screens, in the words of now: build the root again and open the same entries down to where the player was,
      // each with its cursor where it was. Only entries that open a screen are followed (the rows of a screen change a setting).
      const was = menu.screens.map(s => ({ cursor: s.cursor, scroll: s.scroll }));
      const fresh = openMenu(build());
      for (let depth = 0; depth < was.length; depth++) {
        const screen = fresh.screens[depth]!;
        screen.cursor = was[depth]!.cursor;
        screen.scroll = was[depth]!.scroll;
        if (depth === was.length - 1) break;
        const action = screen.items[screen.cursor]?.onConfirm();
        if (action?.kind !== 'push') break;
        fresh.screens.push(action.screen);
      }
      menu = fresh;
    },
  };
}
