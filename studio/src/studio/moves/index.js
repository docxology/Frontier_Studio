// The Moves workshop: a searchable list of the project's moves, a form for the selected
// one (fields and effects), and the hue chart as a wheel. Every edit goes through the
// command stack (see model.ts), so it can be undone; the Playtest follows the store and
// boots the edited project. This file is the browser part; the logic is in model.ts.

                                                                
import {
  CATEGORIES, EFFECT_KINDS, EFFECT_STATS, EFFECT_TARGETS, MAX_EFFECTS,                                                
  addEffect, createMove, deleteMove, duplicateMove, hueAtPoint, hueChart, parseFocus, pointOnWheel, readMoves, removeEffect,
  setEffectField, setMoveField, speciesMarks, usersOf,
} from './model.js';

                      
                          
                
                                                                                         
                                      
 

const SIZE = 340;
const C = SIZE / 2;
const R_OUT = 140;
const R_IN = 96;

function el                                       (tag   , className = '', text         )                           {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Red below 1, gray at 1, green above, brighter the further it is. */
function advantageColour(multiplier        )         {
  const t = Math.max(-1, Math.min(1, (multiplier - 1) / 0.5));
  const hue = t >= 0 ? 130 : 5;
  return `hsl(${hue} ${Math.round(Math.abs(t) * 55)}% ${Math.round(34 + Math.abs(t) * 6)}%)`;
}

function drawWheel(canvas                   , attackHue               , value         )       {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot draw the hue chart: no 2D canvas.');
  g.clearRect(0, 0, SIZE, SIZE);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cells = hueChart(attackHue);
  for (const cell of cells) {
    // Angles are clockwise from the top; canvas angles start at the right, so turn by a quarter.
    const a0 = cell.from - Math.PI / 2;
    const a1 = cell.to - Math.PI / 2;
    g.beginPath();
    g.arc(C, C, R_OUT, a0, a1);
    g.arc(C, C, R_IN, a1, a0, true);
    g.closePath();
    g.fillStyle = advantageColour(cell.multiplier);
    g.fill();
    g.strokeStyle = '#17181c';
    g.stroke();
    // The defender's own hue, as a thin band outside the ring.
    g.beginPath();
    g.arc(C, C, R_OUT + 8, a0, a1);
    g.arc(C, C, R_OUT + 2, a1, a0, true);
    g.closePath();
    g.fillStyle = `hsl(${cell.hue} 70% 55%)`;
    g.fill();
    const at = pointOnWheel(cell.hue, (R_OUT + R_IN) / 2, C, C);
    g.fillStyle = '#e6e4de';
    g.font = '9px ui-sans-serif, system-ui, sans-serif';
    g.fillText(cell.multiplier.toFixed(2).replace(/^0/, ''), at.x, at.y);
  }
  g.fillStyle = '#9a9aa2';
  g.font = '11px ui-sans-serif, system-ui, sans-serif';
  g.fillText(attackHue === null ? 'achromatic' : `attack ${Math.round(attackHue)}°`, C, C - 6);
  g.fillText('defender hue around', C, C + 10);
  if (attackHue !== null) {
    const tip = pointOnWheel(attackHue, R_IN - 6, C, C);
    g.strokeStyle = `hsl(${attackHue} 80% 62%)`;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(C, C);
    g.lineTo(tip.x, tip.y);
    g.stroke();
    g.lineWidth = 1;
  }
  // The roster, marked just outside the hue band.
  for (const mark of speciesMarks(value, attackHue)) {
    if (mark.hue === null) continue;
    const p = pointOnWheel(mark.hue, R_OUT + 20, C, C);
    g.beginPath();
    g.arc(p.x, p.y, 8, 0, Math.PI * 2);
    g.fillStyle = `hsl(${mark.hue} 70% 55%)`;
    g.fill();
    g.strokeStyle = '#17181c';
    g.stroke();
    g.fillStyle = '#17181c';
    g.font = 'bold 9px ui-sans-serif, system-ui, sans-serif';
    g.fillText(mark.name.slice(0, 2), p.x, p.y);
  }
}

function mountMoves(host             , ctx                 )             {
  const { store } = ctx;
  const state = ctx.keep            ('moves', () => ({ selected: null, query: '', chartHue: undefined }));
  const root = el('div', 'moves');
  host.append(root);
  let refocus                = null;
  let focusRequest = ctx.focus;

  const message = el('p', 'moves-message dim');
  message.setAttribute('role', 'status');
  const say = (text        ) => { message.textContent = text; };

  // Run an edit; a refusal is shown in the page, not thrown past the form.
  const attempt = (path               , edit            ) => {
    refocus = path;
    try {
      edit();
      say('');
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      render();
    }
  };

  const field = (label        , path        , control             ) => {
    const wrap = el('label', 'moves-field');
    wrap.append(el('span', '', label), control);
    control.dataset.path = path;
    return wrap;
  };
  const numberInput = (value                    , placeholder        , commit                                 ) => {
    const input = el('input');
    input.type = 'number';
    input.step = '1';
    input.value = value === undefined ? '' : String(value);
    input.placeholder = placeholder;
    input.addEventListener('change', () => commit(input.value.trim() === '' ? undefined : Number(input.value)));
    return input;
  };
  const select = (options                   , value                    , commit                     , blank         ) => {
    const s = el('select');
    if (blank !== undefined) s.append(new Option(blank, ''));
    for (const o of options) s.append(new Option(o, o));
    s.value = value ?? '';
    s.addEventListener('change', () => commit(s.value));
    return s;
  };

  const list = el('section', 'moves-list');
  list.setAttribute('aria-label', 'Moves');
  const form = el('section', 'moves-form');
  form.setAttribute('aria-label', 'Selected move');
  const chart = el('section', 'moves-chart');
  chart.setAttribute('aria-label', 'Hue chart');
  root.append(list, form, chart);

  const canvas = el('canvas', 'moves-wheel');
  canvas.width = SIZE;
  canvas.height = SIZE;
  canvas.setAttribute('role', 'img');
  const chartHueInput = el('input');
  chartHueInput.type = 'number';
  chartHueInput.min = '0';
  chartHueInput.max = '359';
  const chartNote = el('p', 'dim');
  const roster = el('ul', 'moves-roster');
  const follow = el('button', '', 'Follow the selected move');
  follow.type = 'button';
  const gray = el('button', '', 'Achromatic');
  gray.type = 'button';
  const chartBar = el('div', 'moves-chartbar');
  const hueLabel = el('label', 'moves-field');
  hueLabel.append(el('span', '', 'Attack hue (degrees)'), chartHueInput);
  chartBar.append(hueLabel, follow, gray);
  chart.append(el('h2', '', 'Hue chart'), chartBar, canvas, chartNote, roster);

  const selectedRow = ()                      => readMoves(store.value).find((m) => m.id === state.selected);
  const chartAttack = ()                => (state.chartHue !== undefined ? state.chartHue : (selectedRow()?.hue ?? null));

  const renderChart = () => {
    const attack = chartAttack();
    chartHueInput.value = attack === null ? '' : String(Math.round(attack));
    chartHueInput.dataset.path = 'chart-hue';
    drawWheel(canvas, attack, store.value);
    const marks = speciesMarks(store.value, attack);
    canvas.setAttribute('aria-label', `Hue chart for an attack of ${attack === null ? 'no hue' : `${Math.round(attack)} degrees`}: the multiplier against every defender hue, in steps of ten degrees. ${marks.length} species marked.`);
    chartNote.textContent = state.chartHue === undefined
      ? 'Following the selected move. Click the wheel or type a hue to try another attack.'
      : 'A hue you picked. The wheel shows the multiplier of this attack against each defender hue; green is an advantage, red a disadvantage.';
    roster.replaceChildren(...marks.map((m) => {
      const li = el('li');
      const dot = el('span', 'moves-dot');
      dot.style.background = m.hue === null ? '#8d8f94' : `hsl(${m.hue} 70% 55%)`;
      li.append(dot, `${m.name} (${m.hue === null ? 'no hue' : `${Math.round(m.hue)}°`}): ×${m.multiplier.toFixed(2)}`);
      return li;
    }));
  };

  const renderList = () => {
    const search = el('input');
    search.type = 'search';
    search.placeholder = 'Search moves';
    search.value = state.query;
    search.setAttribute('aria-label', 'Search moves');
    search.addEventListener('input', () => {
      state.query = search.value;
      renderList();
      const again = list.querySelector                  ('input[type=search]');
      again?.focus();
      again?.setSelectionRange(again.value.length, again.value.length);
    });
    const q = state.query.trim().toLowerCase();
    const rows = readMoves(store.value).filter((m) => q === '' || m.name.toLowerCase().includes(q) || m.id.includes(q));
    const ul = el('ul');
    for (const m of rows) {
      const li = el('li');
      const b = el('button', m.id === state.selected ? 'active' : '');
      b.type = 'button';
      b.append(el('strong', '', m.name || m.id), el('span', 'dim', ` ${m.category ?? 'strike'}, power ${m.power}`));
      b.addEventListener('click', () => { state.selected = m.id; render(); });
      li.append(b);
      ul.append(li);
    }
    const add = el('button', '', 'Add a move');
    add.type = 'button';
    add.addEventListener('click', () => attempt(null, () => { state.selected = createMove(store); }));
    list.replaceChildren(el('h2', '', 'Moves'), search, ul, rows.length === 0 ? el('p', 'dim', q === '' ? 'This project has no moves yet.' : 'No move matches.') : el('span'), add);
  };

  const renderForm = () => {
    const m = selectedRow();
    if (!m) {
      form.replaceChildren(el('h2', '', 'Move'), el('p', 'dim', 'Pick a move on the left, or add one.'), message);
      return;
    }
    const at = readMoves(store.value).findIndex((r) => r.id === m.id);
    const base = `moves[${at}]`;
    const edit = (f           , path        ) => (v                                    ) => attempt(path, () => setMoveField(store, m.id, f, v));

    const name = el('input');
    name.value = m.name;
    name.addEventListener('change', () => edit('name', `${base}.name`)(name.value));

    const hue = numberInput(m.hue ?? undefined, 'none (achromatic)', (v) => edit('hue', `${base}.hue`)(v === undefined ? null : v));
    hue.min = '0';
    hue.max = '359';
    const power = numberInput(m.power, '0 to 250', (v) => edit('power', `${base}.power`)(v));
    const accuracy = numberInput(m.accuracy, '100 when blank', (v) => edit('accuracy', `${base}.accuracy`)(v));
    const category = select(CATEGORIES, m.category, (v) => edit('category', `${base}.category`)(v === '' ? undefined : v), 'strike (default)');
    const uses = numberInput(m.uses, '20 when blank', (v) => edit('uses', `${base}.uses`)(v));

    const buttons = el('div', 'moves-actions');
    const dup = el('button', '', 'Duplicate');
    dup.type = 'button';
    dup.addEventListener('click', () => attempt(null, () => { state.selected = duplicateMove(store, m.id); }));
    const del = el('button', '', 'Delete');
    del.type = 'button';
    del.addEventListener('click', () => {
      const result = deleteMove(store, m.id);
      if (result.ok) { state.selected = null; say(''); } else { say(result.message); render(); }
    });
    buttons.append(dup, del);

    const users = usersOf(store.value, m.id);
    const used = el('p', 'dim', users.length === 0 ? 'No species knows or learns this move.' : `Used by ${users.map((u) => `${u.name} (${u.how})`).join(', ')}.`);

    const effects = el('fieldset', 'moves-effects');
    effects.append(el('legend', '', `Effects (${m.effects.length} of ${MAX_EFFECTS})`));
    m.effects.forEach((e, i) => {
      const path = `${base}.effects[${i}]`;
      const set = (f             ) => (v                             ) => attempt(`${path}.${f}`, () => setEffectField(store, m.id, i, f, v));
      const row = el('div', 'moves-effect');
      row.append(
        field('Kind', `${path}.kind`, select(EFFECT_KINDS, e.kind, (v) => set('kind')(v))),
        field('Stat', `${path}.stat`, select(EFFECT_STATS, e.stat, (v) => set('stat')(v === '' ? undefined : v), 'none')),
        field('Amount', `${path}.amount`, numberInput(e.amount, '1 to 100', (v) => set('amount')(v))),
        field('Target', `${path}.target`, select(EFFECT_TARGETS, e.target, (v) => set('target')(v === '' ? undefined : v), 'default')),
      );
      const rm = el('button', '', 'Remove');
      rm.type = 'button';
      rm.addEventListener('click', () => attempt(null, () => removeEffect(store, m.id, i)));
      row.append(rm);
      effects.append(row);
    });
    const addFx = el('button', '', 'Add an effect');
    addFx.type = 'button';
    addFx.addEventListener('click', () => attempt(null, () => addEffect(store, m.id)));
    effects.append(addFx);

    form.replaceChildren(
      el('h2', '', m.name || m.id),
      el('p', 'dim', `id ${m.id}`),
      field('Name', `${base}.name`, name), field('Hue (degrees)', `${base}.hue`, hue), field('Power', `${base}.power`, power),
      field('Accuracy', `${base}.accuracy`, accuracy), field('Category', `${base}.category`, category), field('Uses', `${base}.uses`, uses),
      effects, used, buttons, message,
    );
  };

  const putFocus = (path               ) => {
    if (path === null) return;
    const target = root.querySelector             (`[data-path="${path}"]`);
    target?.focus();
  };

  function render() {
    const rows = readMoves(store.value);
    if (state.selected === null || !rows.some((m) => m.id === state.selected)) state.selected = rows[0]?.id ?? null;
    renderList();
    renderForm();
    renderChart();
    if (focusRequest !== undefined) {
      const wanted = parseFocus(focusRequest);
      focusRequest = undefined;
      const row = wanted ? rows[wanted.index] : undefined;
      if (wanted && row) {
        state.selected = row.id;
        renderList();
        renderForm();
        renderChart();
        refocus = ctx.focus ?? null;
      }
    }
    putFocus(refocus);
    refocus = null;
  }

  follow.addEventListener('click', () => { state.chartHue = undefined; renderChart(); });
  gray.addEventListener('click', () => { state.chartHue = null; renderChart(); });
  chartHueInput.addEventListener('change', () => {
    const v = chartHueInput.value.trim();
    state.chartHue = v === '' ? null : ((Number(v) % 360) + 360) % 360;
    renderChart();
  });
  canvas.addEventListener('click', (event) => {
    const box = canvas.getBoundingClientRect();
    const scale = SIZE / box.width;
    const h = hueAtPoint((event.clientX - box.left) * scale, (event.clientY - box.top) * scale, C, C, R_IN - 10);
    if (h === null) return;
    state.chartHue = Math.round(h);
    renderChart();
  });

  render();
  const stop = store.subscribe(render);
  return () => {
    stop();
    root.remove();
  };
}

export const moves           = {
  id: 'moves',
  title: 'Moves',
  blurb: 'Moves and the hue chart.',
  status: 'live',
  mount: mountMoves,
};
