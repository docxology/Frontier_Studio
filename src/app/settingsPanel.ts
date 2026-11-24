// The settings panel: click an action, press a key to rebind it; toggles for comfort and sound.

import { ACTIONS, keyLabel, VIEW_IDS } from '../input/bindings.ts';
import type { ActionId } from '../input/bindings.ts';
import type { ViewMode } from '../sim/state.ts';
import type { SettingsStore } from './settings.ts';

const VIEW_TITLES: Record<ViewMode, string> = { topdown: 'Top-down keys', firstperson: 'First person keys' };

/** Fill `root` with the panel and keep it in step with the store. */
export function mountSettingsPanel(root: HTMLElement, store: SettingsStore, target: Window): void {
  let listening: { view: ViewMode; action: ActionId } | null = null;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  };
  const check = (label: string, get: () => boolean, set: (v: boolean) => void): HTMLLabelElement => {
    const row = el('label');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = get();
    box.addEventListener('change', () => set(box.checked));
    row.append(box, ` ${label}`);
    return row;
  };

  const render = () => {
    const s = store.get();
    root.replaceChildren();
    const note = el('p');
    note.id = 'settings-note';
    note.setAttribute('role', 'status');
    note.textContent = store.notes().join(' ');
    note.hidden = store.notes().length === 0;
    root.append(el('h2', 'Settings'), note);
    for (const view of VIEW_IDS) {
      root.append(el('h3', VIEW_TITLES[view]));
      const list = el('ul');
      for (const { id, label } of ACTIONS[view]) {
        const item = el('li');
        const button = el('button');
        button.type = 'button';
        const active = listening?.view === view && listening.action === id;
        button.textContent = active ? 'Press a key (Esc to cancel)' : (s.bindings[view][id] ?? []).map(keyLabel).join(', ');
        button.addEventListener('click', () => {
          listening = active ? null : { view, action: id };
          render();
        });
        item.append(el('span', label), button);
        list.append(item);
      }
      root.append(list);
    }
    const reset = el('button', 'Restore default keys');
    reset.type = 'button';
    reset.addEventListener('click', () => store.resetBindings());
    root.append(reset, el('h3', 'Comfort and sound'));
    const volume = el('input');
    volume.type = 'range';
    volume.min = '0';
    volume.max = '1';
    volume.step = '0.05';
    volume.value = String(s.volume);
    volume.addEventListener('change', () => store.update({ volume: Number(volume.value) }));
    const volumeRow = el('label', 'Master volume ');
    volumeRow.append(volume);
    root.append(
      check('Reduce motion', () => s.reducedMotion, (v) => store.update({ reducedMotion: v })),
      check('High contrast', () => s.highContrast, (v) => store.update({ highContrast: v })),
      volumeRow,
      check('Mute', () => s.muted, (v) => store.update({ muted: v })),
      el('p', 'Sound is not in the game yet; volume and mute are kept for when it is.'),
    );
  };

  // Capture phase and stopImmediatePropagation, so the key that rebinds never also moves the player.
  target.addEventListener(
    'keydown',
    (e) => {
      if (!listening) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape') listening = null;
      else {
        const { view, action } = listening;
        listening = null;
        store.rebind(view, action, e.code);
        return;
      }
      render();
    },
    true,
  );
  store.onChange(render);
  render();
}
