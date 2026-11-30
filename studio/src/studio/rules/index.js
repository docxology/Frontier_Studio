// The Rules and Look workshop: the numbers a game tunes (`rules`), its named difficulty presets (`difficulties`) and how it presents itself
// (`presentation`: frame sizes, palette, starting view). Each number has a slider and a box, the range the validator holds it to and a
// reset to what it inherits; the palette shows the look it makes and the contrast warning the validation panel would give; every edit is
// one undoable command that the project's own validator accepted (see model.ts). The Playtest reboots on its own when the project value
// changes, so what is set here is what plays there; this file is the browser part, the logic is in model.ts.

                                                                
import { VIEW_ORDER } from '../../sim/view.js';
import {
  MAX_DIFFICULTIES, PALETTE_KEYS, RULE_FIELDS, WEIGHT_KEYS, WEIGHT_RANGE, FRAME_LIMITS,
                                              
  addPreset, effectiveRules, hexToRgb, inheritedRules, lookOfPresentation, paletteContrast, paletteWarnings, parseFocus, readPresentation, readPresets, readRulesBlock,
  removePreset, resetRules, resolvedAt, rgbToHex, setCaptureWeights, setFrame, setPaletteColour, setPresetField, setRule, setStartView, setPaths, STARTING_PALETTE,
  suggestPresetId, valueAt, viewRows,
} from './model.js';

                
               
 

function el                                       (tag   , className = '', text         )                           {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

const button = (label        , onClick            , title         )                    => {
  const b = el('button', '', label);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
};

const css = (rgb                   )         => rgbToHex(rgb                            );

function mountRules(host             , ctx                 )             {
  const { store } = ctx;
  const kept = ctx.keep      ('rules', () => ({ scope: null }));
  const root = el('div', 'rl');
  host.append(root);
  let refocus                = null;
  let focusRequest = ctx.focus;

  const message = el('p', 'rl-message');
  message.setAttribute('role', 'status');
  const say = (text        ) => { message.textContent = text; };

  // Run an edit; a refusal is shown in the page, with the form showing the stored value again.
  const attempt = (path               , edit            ) => {
    refocus = path;
    try {
      edit();
      say('');
      // The edit redrew the page when the project changed, before an edit that also moves the selection had moved it.
      render();
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      render();
    }
  };

  const scopePane = el('section', 'rl-scopes');
  scopePane.setAttribute('aria-label', 'What to tune');
  const rulesPane = el('section', 'rl-rules');
  rulesPane.setAttribute('aria-label', 'Rules');
  const lookPane = el('section', 'rl-look');
  lookPane.setAttribute('aria-label', 'Look');
  root.append(scopePane, rulesPane, lookPane);

  const pathOf = (scope       , f                   )         => {
    if (scope === null) return `rules.${f.join('.')}`;
    const row = readPresets(store.value).find(p => p.id === scope);
    return `difficulties[${row?.index ?? 0}].rules.${f.join('.')}`;
  };

  const renderScopes = () => {
    const presets = readPresets(store.value);
    const ul = el('ul');
    const entry = (scope       , title        , note        ) => {
      const b = el('button', kept.scope === scope ? 'active' : '');
      b.type = 'button';
      b.append(el('strong', '', title), el('span', 'dim', ` ${note}`));
      b.addEventListener('click', () => { kept.scope = scope; say(''); render(); });
      const li = el('li');
      li.append(b);
      ul.append(li);
    };
    entry(null, 'The game', `${setPaths(readRulesBlock(store.value)).length} rules changed`);
    for (const p of presets) entry(p.id, p.name || p.id, `${setPaths(p.rules).length} changed`);
    const add = button('Add a difficulty', () => attempt(null, () => {
      const id = suggestPresetId(store.value);
      addPreset(store, id, id === 'easy' ? 'Easy' : id === 'hard' ? 'Hard' : id);
      kept.scope = id;
    }), `A game lists up to ${MAX_DIFFICULTIES}; Settings shows a Difficulty row when it lists any`);
    add.disabled = presets.length >= MAX_DIFFICULTIES;
    scopePane.replaceChildren(el('h2', '', 'Rules'), ul, add, el('p', 'dim', 'A difficulty changes only some rules and lays them over the game’s own. Its name is shown in Settings.'), message);
  };

  /** One rule: a slider, a box, the range, what it falls back to and a reset. */
  const ruleRow = (scope       , f           )              => {
    const block = scope === null ? readRulesBlock(store.value) : readPresets(store.value).find(p => p.id === scope) .rules;
    const own = valueAt(block, f.path);
    const inherited = resolvedAt(inheritedRules(store.value, scope), f.path);
    const shown = own ?? inherited;
    const path = pathOf(scope, f.path);
    const slider = el('input');
    slider.type = 'range';
    slider.min = String(f.min);
    slider.max = String(f.max);
    slider.step = String(f.step);
    slider.value = String(shown);
    slider.setAttribute('aria-label', `${f.label} (slider)`);
    const box = el('input');
    box.type = 'number';
    box.min = String(f.min);
    box.max = String(f.max);
    box.step = String(f.step);
    box.value = String(shown);
    box.setAttribute('aria-label', f.label);
    box.setAttribute('data-path', path);
    slider.addEventListener('input', () => { box.value = slider.value; });
    slider.addEventListener('change', () => attempt(path, () => setRule(store, scope, f.path, Number(slider.value))));
    box.addEventListener('change', () => attempt(path, () => setRule(store, scope, f.path, box.value === '' ? Number.NaN : Number(box.value))));
    const reset = button('Reset', () => attempt(path, () => setRule(store, scope, f.path, undefined)), scope === null ? `Back to the engine's ${inherited}` : `Back to the game's ${inherited}`);
    reset.disabled = own === undefined;
    const row = el('div', 'rl-row');
    row.append(el('span', 'rl-label', f.label), slider, box, el('span', 'dim', `${f.unit} (${f.min} to ${f.max}${own === undefined ? `; ${scope === null ? 'engine' : 'game'}'s value` : `; ${scope === null ? 'engine' : 'game'}'s is ${inherited}`})`), reset);
    return row;
  };

  const weightsRow = (scope       )              => {
    const block = scope === null ? readRulesBlock(store.value) : readPresets(store.value).find(p => p.id === scope) .rules;
    const own = (block.capture                                                    )?.weights;
    const inherited = inheritedRules(store.value, scope).capture.weights;
    const shown = (own ?? inherited)                          ;
    const path = pathOf(scope, ['capture', 'weights']);
    const inputs = WEIGHT_KEYS.map(k => {
      const i = el('input');
      i.type = 'number';
      i.min = String(WEIGHT_RANGE[0]);
      i.max = String(WEIGHT_RANGE[1]);
      i.step = '0.05';
      i.value = String(shown[k]);
      i.setAttribute('aria-label', `Capture weight: ${k}`);
      return i;
    });
    inputs[0] .setAttribute('data-path', path);
    const sum = el('span', 'dim');
    const total = () => inputs.reduce((a, i) => a + Number(i.value), 0);
    const showSum = () => { sum.textContent = `adds up to ${Math.round(total() * 1e6) / 1e6} (it must be 1)`; };
    showSum();
    for (const i of inputs) i.addEventListener('input', showSum);
    const apply = button('Apply weights', () => attempt(path, () => setCaptureWeights(store, scope, { weakness: Number(inputs[0] .value), accord: Number(inputs[1] .value), familiarity: Number(inputs[2] .value) })), 'The three weights are set together because they must add up to 1');
    const reset = button('Reset', () => attempt(path, () => setCaptureWeights(store, scope, undefined)));
    reset.disabled = own === undefined;
    const row = el('div', 'rl-row rl-weights');
    row.append(el('span', 'rl-label', 'Capture weights'));
    WEIGHT_KEYS.forEach((k, n) => {
      const label = el('label', 'rl-weight');
      label.append(el('span', '', k), inputs[n] );
      row.append(label);
    });
    row.append(sum, apply, reset);
    return row;
  };

  const renderRules = () => {
    const presets = readPresets(store.value);
    if (kept.scope !== null && !presets.some(p => p.id === kept.scope)) kept.scope = null;
    const scope = kept.scope;
    const children                = [];
    if (scope === null) children.push(el('h2', '', 'The game’s rules'), el('p', 'dim', 'Every number starts at the engine’s own value; a project that sets none plays as the engine always has. Each change reaches the Playtest as soon as it is made.'));
    else {
      const row = presets.find(p => p.id === scope) ;
      children.push(el('h2', '', `Difficulty: ${row.name || row.id}`));
      const name = el('input');
      name.type = 'text';
      name.value = row.name;
      name.setAttribute('aria-label', 'Difficulty name');
      name.setAttribute('data-path', `difficulties[${row.index}].name`);
      name.addEventListener('change', () => attempt(`difficulties[${row.index}].name`, () => setPresetField(store, scope, 'name', name.value)));
      const id = el('input');
      id.type = 'text';
      id.value = row.id;
      id.setAttribute('aria-label', 'Difficulty id');
      id.setAttribute('data-path', `difficulties[${row.index}].id`);
      id.addEventListener('change', () => attempt(`difficulties[${row.index}].id`, () => {
        setPresetField(store, scope, 'id', id.value);
        kept.scope = id.value;
      }));
      const nameLabel = el('label', 'rl-row');
      nameLabel.append(el('span', 'rl-label', 'Name'), name);
      const idLabel = el('label', 'rl-row');
      idLabel.append(el('span', 'rl-label', 'Id'), id);
      children.push(nameLabel, idLabel, el('p', 'dim', 'Only the rules that bear on play may change here; the level cap, the party size and the experience curve shape a saved party and belong to the game.'));
    }
    for (const f of RULE_FIELDS) if (scope === null || f.preset) children.push(ruleRow(scope, f));
    children.push(weightsRow(scope));
    const actions = el('div', 'rl-actions');
    const resetAll = button('Reset every rule', () => attempt(null, () => resetRules(store, scope)), 'Takes every number back to what it inherits');
    const block = scope === null ? readRulesBlock(store.value) : presets.find(p => p.id === scope) .rules;
    resetAll.disabled = setPaths(block).length === 0;
    actions.append(resetAll);
    if (scope !== null) actions.append(button('Remove this difficulty', () => attempt(null, () => { removePreset(store, scope); kept.scope = null; })));
    if (ctx.open) {
      const open = ctx.open.bind(ctx);
      actions.append(button('Playtest it', () => open('playtest'), 'The Playtest reboots with these rules as soon as they change'));
    }
    const rules = effectiveRules(store.value, scope);
    children.push(actions, el('p', 'dim', `In force: sight ${rules.sightRadius}, beacon ${rules.beaconRadius}, level cap ${rules.levelCap}, party ${rules.partySize}, foe damage ${rules.foeDamage}%, experience ${rules.experienceGain}%.`));
    rulesPane.replaceChildren(...children);
  };

  const renderLook = () => {
    const presentation = readPresentation(store.value);
    const children                = [el('h2', '', 'Look')];

    // Frames
    const frames = el('table', 'rl-frames');
    frames.setAttribute('aria-label', 'Frame sizes');
    const head = el('tr');
    for (const h of ['View', 'Width', 'Height', '']) head.append(el('th', '', h));
    const thead = el('thead');
    thead.append(head);
    frames.append(thead);
    const tbody = el('tbody');
    for (const view of viewRows()) {
      const own = presentation.frames?.[view.name];
      const size = own ?? view.size;
      const path = `presentation.frames.${view.name}`;
      const dim = (key                    , lo        , hi        ) => {
        const i = el('input');
        i.type = 'number';
        i.min = String(lo);
        i.max = String(hi);
        i.step = '1';
        i.value = String(size[key]);
        i.setAttribute('aria-label', `${view.label} ${key}`);
        i.setAttribute('data-path', `${path}.${key}`);
        return i;
      };
      const w = dim('width', FRAME_LIMITS.minWidth, FRAME_LIMITS.maxWidth);
      const h = dim('height', FRAME_LIMITS.minHeight, FRAME_LIMITS.maxHeight);
      const commit = (focus        ) => attempt(focus, () => setFrame(store, view.name, { width: w.value === '' ? Number.NaN : Number(w.value), height: h.value === '' ? Number.NaN : Number(h.value) }));
      w.addEventListener('change', () => commit(`${path}.width`));
      h.addEventListener('change', () => commit(`${path}.height`));
      const reset = button('Reset', () => attempt(null, () => setFrame(store, view.name, undefined)), `Back to ${view.size.width} by ${view.size.height}`);
      reset.disabled = own === undefined;
      const tr = el('tr');
      const cells = [el('td', '', view.label), el('td'), el('td'), el('td')];
      cells[1] .append(w);
      cells[2] .append(h);
      cells[3] .append(reset, el('span', 'dim', ` own size ${view.size.width} by ${view.size.height}`));
      tr.append(...cells);
      tbody.append(tr);
    }
    frames.append(tbody);
    children.push(el('h3', '', 'Frame sizes'), el('p', 'dim', `A frame is from ${FRAME_LIMITS.minWidth} by ${FRAME_LIMITS.minHeight} to ${FRAME_LIMITS.maxWidth} by ${FRAME_LIMITS.maxHeight} pixels. A view with none draws at its own size.`), frames);

    // Starting view
    const start = el('select');
    start.setAttribute('aria-label', 'Starting view');
    start.setAttribute('data-path', 'presentation.startView');
    start.append(new Option(`(the engine's first: ${VIEW_ORDER[0]})`, ''));
    for (const v of viewRows()) start.append(new Option(v.label, v.name));
    start.value = presentation.startView ?? '';
    start.addEventListener('change', () => attempt('presentation.startView', () => setStartView(store, start.value === '' ? undefined : start.value)));
    const startRow = el('label', 'rl-row');
    startRow.append(el('span', 'rl-label', 'A new game starts in'), start, el('span', 'dim', 'the player’s own choice in Settings still wins'));
    children.push(el('h3', '', 'Starting view'), startRow);

    // Palette
    const palette = presentation.palette;
    const shownPalette = palette ?? STARTING_PALETTE;
    children.push(el('h3', '', 'Palette'));
    for (const key of PALETTE_KEYS) {
      const input = el('input');
      input.type = 'color';
      input.value = css(shownPalette[key]);
      input.setAttribute('aria-label', `Palette: ${key}`);
      input.setAttribute('data-path', `presentation.palette.${key}`);
      input.addEventListener('change', () => attempt(`presentation.palette.${key}`, () => setPaletteColour(store, key              , hexToRgb(input.value))));
      const row = el('label', 'rl-row');
      const meaning = key === 'panel' ? 'the fill of menus and dialogue' : key === 'ink' ? 'the writing' : 'the edge and the title';
      row.append(el('span', 'rl-label', key), input, el('span', 'dim', meaning));
      children.push(row);
    }
    const resetPalette = button('Use the engine’s look', () => attempt(null, () => setPaletteColour(store, 'panel', undefined)));
    resetPalette.disabled = palette === undefined;
    children.push(resetPalette);

    // What the palette makes: a sample box in the look's own colours and the contrast it gives.
    const look = lookOfPresentation(presentation);
    const sample = el('div', 'rl-sample');
    sample.setAttribute('aria-label', 'Sample menu');
    sample.style.background = css(look.panel);
    sample.style.color = css(look.ink);
    sample.style.border = `2px solid ${css(look.edge)}`;
    const title = el('strong', '', 'Party');
    title.style.color = css(look.title);
    const chosen = el('div', '', 'First row (chosen)');
    chosen.style.background = css(look.bar);
    const dimmed = el('div', '', 'Second row (dimmed)');
    dimmed.style.color = css(look.dim);
    sample.append(title, chosen, dimmed);
    const contrast = paletteContrast(store.value);
    const warnings = paletteWarnings(store.value);
    const list = el('ul', 'rl-warnings');
    for (const w of warnings) list.append(el('li', '', w.message));
    children.push(
      sample,
      el('p', 'dim', `Contrast against the panel: writing ${contrast.ink.toFixed(1)} to 1 (it should reach ${contrast.inkLimit}), edge and title ${contrast.accent.toFixed(1)} to 1 (it should reach ${contrast.accentLimit}).`),
      warnings.length === 0 ? el('p', 'dim', 'The palette reads well.') : list,
    );
    lookPane.replaceChildren(...children);
  };

  function render() {
    if (focusRequest !== undefined) {
      const wanted = parseFocus(focusRequest);
      focusRequest = undefined;
      if (wanted) {
        const preset = wanted.preset === null ? undefined : readPresets(store.value).find(p => p.index === wanted.preset);
        kept.scope = preset?.id ?? null;
        refocus = wanted.path;
      }
    }
    renderScopes();
    renderRules();
    renderLook();
    if (refocus !== null) root.querySelector             (`[data-path="${refocus}"]`)?.focus();
    refocus = null;
  }

  render();
  const stop = store.subscribe(render);
  return () => {
    stop();
    root.remove();
  };
}

export const rules           = {
  id: 'rules',
  title: 'Rules and Look',
  blurb: 'Tune the numbers, set difficulties, and choose frames, palette and starting view.',
  status: 'live',
  mount: mountRules,
};
