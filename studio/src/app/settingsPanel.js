// The settings panel: click an action, press a key to rebind it; toggles for comfort and sound.

import { ACTIONS, keyLabel, VIEW_IDS } from '../input/bindings.js';
                                                                    
                                                       
import { allLanguages, resolveLanguage } from '../content/strings.js';
import { VIEW_ORDER, viewNamed } from '../sim/state.js';
import { languageLabel, viewLabel } from '../ui/strings.js';
import { FOV_MAX, FOV_MIN, TURN_MAX, TURN_MIN } from '../render/comfort.js';
                                                          

const VIEW_TITLES                                = { topdown: 'Top-down keys', firstperson: 'Chase and first person keys' };

/** Fill `root` with the panel and keep it in step with the store. */
/** `project` gives the open project's languages (a project with none offers no choice); asked again at every redraw, so a project opened later is seen. */
export function mountSettingsPanel(root             , store               , target        , project                                           = () => ({}))       {
  let listening                                                   = null;

  const el =                                        (tag   , text = '')                           => {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  };
  const check = (label        , get               , set                      )                   => {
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
    root.append(reset);
    const offered = allLanguages(project());
    if (offered.length > 1) {
      // Q-04: the language of the game's text, not of this studio. Changing it redraws the game's text at once.
      const pick = el('select');
      for (const code of offered) {
        const option = el('option', languageLabel(code));
        option.value = code;
        pick.append(option);
      }
      pick.value = resolveLanguage(s.language, project());
      pick.addEventListener('change', () => store.update({ language: pick.value }));
      const row = el('label', 'Game language ');
      row.append(pick);
      root.append(el('h3', 'Language'), row);
    }
    const volume = el('input');
    volume.type = 'range';
    volume.min = '0';
    volume.max = '1';
    volume.step = '0.05';
    volume.value = String(s.volume);
    volume.addEventListener('change', () => store.update({ volume: Number(volume.value) }));
    const volumeRow = el('label', 'Master volume ');
    volumeRow.append(volume);
    const slider = (label        , min        , max        , step        , value        , set                     , unit = '')                   => {
      const input = el('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(value);
      const shown = el('span', ` ${Math.round(value * 100) / 100}${unit}`);
      input.addEventListener('input', () => { shown.textContent = ` ${Math.round(Number(input.value) * 100) / 100}${unit}`; set(Number(input.value)); });
      const row = el('label', `${label} `);
      row.append(input, shown);
      return row;
    };
    // Triple View: the view a new game starts in. Names come from the interface table, so the choice reads in the game's language.
    const startView = el('select');
    for (const view of VIEW_ORDER) {
      const option = el('option', viewLabel(view));
      option.value = view;
      startView.append(option);
    }
    startView.value = s.defaultView;
    startView.addEventListener('change', () => {
      const chosen = viewNamed(startView.value);
      if (chosen !== null) store.update({ defaultView: chosen });
    });
    const startRow = el('label', 'Starting view ');
    startRow.append(startView);
    root.append(
      el('h3', 'View'),
      startRow,
      el('p', 'V steps through the views (top-down, chase, first person); 1, 2 and 3 choose one.'),
      el('h3', 'Chase and first-person comfort'),
      slider('Field of view', FOV_MIN, FOV_MAX, 1, s.fov, (v) => store.update({ fov: v }), ' degrees'),
      slider('Turn speed', TURN_MIN, TURN_MAX, 0.05, s.turnSpeed, (v) => store.update({ turnSpeed: v }), 'x'),
      check('Head bob while walking (first person only)', () => s.headBob, (v) => store.update({ headBob: v })),
      check('Fixed horizon (no bob, and a chase camera that keeps its tilt)', () => s.fixedHorizon, (v) => store.update({ fixedHorizon: v })),
      el('h3', 'Comfort and sound'),
    );
    root.append(
      check('Reduce motion', () => s.reducedMotion, (v) => store.update({ reducedMotion: v })),
      check('High contrast', () => s.highContrast, (v) => store.update({ highContrast: v })),
      check('Draw the top-down ground with WebGL2 (falls back to the CPU view, and says why in the pause menu)', () => s.gpuGround, (v) => store.update({ gpuGround: v })),
      check('Stage marks (a pattern for each stage, readable without colour)', () => s.stageCues, (v) => store.update({ stageCues: v })),
      volumeRow,
      check('Mute', () => s.muted, (v) => store.update({ muted: v })),
      el('p', 'Volume and mute apply to the sound of the game, which starts on the first key or pointer input.'),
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
