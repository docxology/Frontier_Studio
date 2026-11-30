// The keys screen of the exported player's Settings: every action with the keys that make it, for walking from above
// and for walking on the ground, and a way to change a key (confirm a row, then press the new key; Escape cancels).
// It lives here, not in `ui`, because it reads the input layer's tables (`ACTIONS`, `Bindings`). The words are the
// interface's own (`action.<id>`, `keys.*` in src/ui/strings.ts), so the list reads in the game's language.

import { ACTIONS, VIEW_IDS, keyLabel, type ActionId, type Bindings, type ControlScheme } from '../input/bindings.ts';
import { POP, STAY, createScreen, type MenuItem, type MenuScreen } from '../ui/menu.ts';
import { t } from '../ui/strings.ts';

/** The next key press, taken for a binding instead of for the menu. */
export interface KeyCapture {
  /** True while the next key will be taken. */
  readonly waiting: boolean;
  /** Take the next key press and hand its code to `onKey`. */
  wait(onKey: (code: string) => void): void;
  /** The screen that is waiting (set by `createKeysScreen`). The wait ends when another screen is on top, or the menu is closed. */
  owner: MenuScreen | null;
  /** A key went down while `top` was the screen on top (null when the menu is closed). True when it was taken (the menu must not also act on it); Escape cancels the wait, and so does `top` not being the owner. */
  take(code: string, top: MenuScreen | null): boolean;
  cancel(): void;
}

export function createKeyCapture(): KeyCapture {
  let handler: ((code: string) => void) | null = null;
  const self: KeyCapture = {
    owner: null,
    get waiting() { return handler !== null; },
    wait(onKey) { handler = onKey; },
    take(code, top) {
      if (handler === null) return false;
      if (top !== self.owner) { // the player left the key list (Back on a pad, the menu closed) with a key still awaited: it is not a binding
        handler = null;
        return false;
      }
      const onKey = handler;
      handler = null;
      if (code !== 'Escape') onKey(code);
      return true;
    },
    cancel() { handler = null; },
  };
  return self;
}

export interface KeysEnv {
  /** The bindings now, read on every draw. */
  readonly bindings: () => Bindings;
  /** Bind `code` to an action, replacing that action's keys (src/input/bindings.ts `rebind` refuses reserved keys and a key that is another action's only one). */
  readonly rebind: (scheme: ControlScheme, action: ActionId, code: string) => void;
  /** Back to the usual keys. */
  readonly reset: () => void;
  readonly capture: KeyCapture;
}

const SCHEME_WORDS: Readonly<Record<ControlScheme, string>> = { topdown: 'keys.from', firstperson: 'keys.ground' };

/** The keys screen for `env`. Rows are drawn from the live bindings, so a change shows at once. */
export function createKeysScreen(env: KeysEnv): MenuScreen {
  let said: string | null = null;
  let waitingFor = ''; // which row the capture is for
  const items: MenuItem[] = [];
  for (const scheme of VIEW_IDS) {
    items.push({ label: t(SCHEME_WORDS[scheme]), enabled: false, onConfirm: () => STAY });
    for (const { id } of ACTIONS[scheme]) {
      const keysNow = () => (env.bindings()[scheme][id] ?? []).map(keyLabel).join(' / ');
      items.push({
        get label() { return `${t(`action.${id}`)}: ${env.capture.waiting && waitingFor === `${scheme}.${id}` ? t('keys.press') : keysNow()}`; },
        get detail() { return said ?? t('keys.rowDetail'); },
        onConfirm: () => {
          waitingFor = `${scheme}.${id}`;
          said = null;
          env.capture.wait(code => {
            env.rebind(scheme, id, code);
            said = (env.bindings()[scheme][id] ?? []).includes(code) ? t('keys.bound', { action: t(`action.${id}`), key: keyLabel(code) }) : t('keys.reserved', { key: keyLabel(code) });
          });
          return STAY;
        },
      });
    }
  }
  items.push(
    { get label() { return t('keys.reset'); }, get detail() { return t('keys.resetDetail'); }, onConfirm: () => { env.reset(); said = null; return STAY; } },
    { label: t('common.back'), onConfirm: () => { env.capture.cancel(); return POP; } },
  );
  const screen = createScreen({ title: t('keys.title'), body: t('keys.fixed'), items, rows: 6 });
  env.capture.owner = screen;
  return screen;
}
