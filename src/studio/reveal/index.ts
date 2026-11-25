// The Regions and reveal workshop: the regions with their colours and a hue wheel, a form for
// the selected region, the reveal curves with a control for every tuning number and its live
// invariant message, and the scrubber that draws both views of the open project's game at one
// exploration value. The scrubber draws a throwaway copy of the game; the Playtest's running
// game is never touched. This file is the browser part; the logic is in model.ts.

import { bootProject } from '../../runtime/boot.ts';
import { DEFAULT_TUNING } from '../../reveal/reveal.ts';
import type { GameState } from '../../sim/state.ts';
import type { Workshop, WorkshopContext } from '../workshop.ts';
import { commandsFor } from '../commands.ts';
import {
  CHASE_SIZE, CURVE_NAMES, FIRSTPERSON_SIZE, MAX_BANDS, MAX_MIST_TINT, ORDER_MODES, REGION_COUNT_NOTE, TOPDOWN_SIZE, TUNING_KEYS, TUNING_LABELS,
  type CurveName, type RegionRow, type TuningKey, drawBoth, hasOwnTuning, hexToRgb, neighbourSeparation, neighbourWarnings, parseFocus,
  previewTuning, readRegions, readTuning, regionKey, regionsAreAuthored, resetTuning, revealCurves, rgbToHex, setRegionHue, setRegionMist, setRegionName,
  setRegionOrder, setRegionSky, setTuningNumber, tuningNumber,
} from './model.ts';
import type { Frame } from '../../render/frame.ts';

interface RevealState {
  /** `RegionRow.key` of the selected region. */
  selected: string | null;
  scrub: number;
}

const WHEEL = 220;
const PLOT = { width: 520, height: 220, left: 34, top: 10, right: 10, bottom: 24 };
const CURVE_COLOURS: Record<CurveName, string> = { texels: '#8fb4ff', mist: '#b9b9c4', saturation: '#f0a860', hueSpan: '#7fd49a', metallic: '#e8d36a' };
const CURVE_LABELS: Record<CurveName, string> = { texels: 'Detail', mist: 'Mist', saturation: 'Saturation', hueSpan: 'Hues open', metallic: 'Metallic' };
const STAGE_SHADES = ['#00000000', '#ffffff10', '#ffffff1c', '#ffffff10', '#ffffff1c'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

const swatch = (hue: number): string => `hsl(${hue} 70% 55%)`;

function blit(canvas: HTMLCanvasElement, frame: Frame): void {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot draw the views: no 2D canvas.');
  g.putImageData(new ImageData(frame.data as Uint8ClampedArray<ArrayBuffer>, frame.width, frame.height), 0, 0);
}

function drawWheel(canvas: HTMLCanvasElement, rows: readonly RegionRow[], selected: string | null): void {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot draw the hue wheel: no 2D canvas.');
  const c = WHEEL / 2;
  g.clearRect(0, 0, WHEEL, WHEEL);
  for (let h = 0; h < 360; h += 3) {
    g.beginPath();
    g.arc(c, c, c - 6, ((h - 90) * Math.PI) / 180, ((h + 3.5 - 90) * Math.PI) / 180);
    g.arc(c, c, c - 28, ((h + 3.5 - 90) * Math.PI) / 180, ((h - 90) * Math.PI) / 180, true);
    g.closePath();
    g.fillStyle = swatch(h);
    g.fill();
  }
  rows.forEach((r, i) => {
    const a = ((r.hue - 90) * Math.PI) / 180;
    const x = c + Math.cos(a) * (c - 17);
    const y = c + Math.sin(a) * (c - 17);
    g.beginPath();
    g.arc(x, y, r.key === selected ? 10 : 7, 0, Math.PI * 2);
    g.fillStyle = swatch(r.hue);
    g.fill();
    g.lineWidth = r.key === selected ? 3 : 1.5;
    g.strokeStyle = r.key === selected ? '#ffffff' : '#17181c';
    g.stroke();
    g.fillStyle = '#17181c';
    g.font = 'bold 9px ui-sans-serif, system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(i + 1), x, y);
  });
}

function drawPlot(canvas: HTMLCanvasElement, tuning: ReturnType<typeof readTuning>, scrub: number): void {
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot draw the curves: no 2D canvas.');
  const { width, height, left, top, right, bottom } = PLOT;
  const w = width - left - right;
  const h = height - top - bottom;
  const X = (e: number) => left + e * w;
  const Y = (v: number) => top + (1 - v) * h;
  g.clearRect(0, 0, width, height);
  const curves = revealCurves(tuning);
  curves.stages.forEach((s, i) => {
    g.fillStyle = STAGE_SHADES[i] ?? '#ffffff10';
    g.fillRect(X(s.from), top, X(s.to) - X(s.from), h);
    g.fillStyle = '#9a9aa2';
    g.font = '10px ui-sans-serif, system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(s.name, X(s.from) + 3, top + 2 + (i % 2) * 11);
  });
  g.strokeStyle = '#3a3d46';
  g.lineWidth = 1;
  g.strokeRect(left, top, w, h);
  g.fillStyle = '#9a9aa2';
  g.textBaseline = 'middle';
  g.textAlign = 'right';
  for (const v of [0, 0.5, 1]) g.fillText(String(v), left - 4, Y(v));
  g.textAlign = 'center';
  g.textBaseline = 'top';
  for (const v of [0, 0.25, 0.5, 0.75, 1]) g.fillText(String(v), X(v), top + h + 4);
  for (const name of CURVE_NAMES) {
    g.beginPath();
    curves[name].forEach((v, i) => (i === 0 ? g.moveTo(X(curves.e[i]!), Y(v)) : g.lineTo(X(curves.e[i]!), Y(v))));
    g.strokeStyle = CURVE_COLOURS[name];
    g.lineWidth = 2;
    g.stroke();
  }
  g.beginPath();
  g.moveTo(X(scrub), top);
  g.lineTo(X(scrub), top + h);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1;
  g.stroke();
}

function mountReveal(host: HTMLElement, ctx: WorkshopContext): () => void {
  const { store } = ctx;
  const state = ctx.keep<RevealState>('reveal', () => ({ selected: null, scrub: 0.5 }));
  const root = el('div', 'reveal-ws');
  host.append(root);
  let focusRequest = parseFocus(ctx.focus);
  let focusPath = ctx.focus ?? null;

  const message = el('p', 'reveal-message');
  message.setAttribute('role', 'status');
  const say = (text: string) => { message.textContent = text; };
  const attempt = (edit: () => void) => {
    try {
      edit();
      say('');
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      render();
    }
  };

  const list = el('section', 'reveal-list');
  list.setAttribute('aria-label', 'Regions');
  const form = el('section', 'reveal-form');
  form.setAttribute('aria-label', 'Selected region');
  const tuningPane = el('section', 'reveal-tuning');
  tuningPane.setAttribute('aria-label', 'Reveal tuning');
  const scrubPane = el('section', 'reveal-scrub');
  scrubPane.setAttribute('aria-label', 'Scrubber');
  root.append(list, form, tuningPane, scrubPane);

  const wheel = el('canvas', 'reveal-wheel');
  wheel.width = WHEEL;
  wheel.height = WHEEL;
  wheel.setAttribute('role', 'img');
  const plot = el('canvas', 'reveal-plot');
  plot.width = PLOT.width;
  plot.height = PLOT.height;
  plot.setAttribute('role', 'img');
  const topCanvas = el('canvas', 'reveal-view');
  topCanvas.width = TOPDOWN_SIZE.width;
  topCanvas.height = TOPDOWN_SIZE.height;
  topCanvas.setAttribute('role', 'img');
  topCanvas.setAttribute('aria-label', 'Top-down view with every tile at the scrubber value');
  const chaseCanvas = el('canvas', 'reveal-view');
  chaseCanvas.width = CHASE_SIZE.width;
  chaseCanvas.height = CHASE_SIZE.height;
  chaseCanvas.setAttribute('role', 'img');
  chaseCanvas.setAttribute('aria-label', 'Chase view with every tile at the scrubber value');
  const fpCanvas = el('canvas', 'reveal-view');
  fpCanvas.width = FIRSTPERSON_SIZE.width;
  fpCanvas.height = FIRSTPERSON_SIZE.height;
  fpCanvas.setAttribute('role', 'img');
  fpCanvas.setAttribute('aria-label', 'First-person view with every tile at the scrubber value');

  // The form controls by validation path, so a focus request can find its control.
  const paths = new Map<string, HTMLElement>();
  const field = (label: string, path: string, control: HTMLElement) => {
    const wrap = el('label', 'reveal-field');
    wrap.append(el('span', '', label), control);
    control.setAttribute('data-path', path);
    paths.set(path, control);
    return wrap;
  };
  const number = (value: number | undefined, step: string, commit: (v: number) => void, min?: string, max?: string) => {
    const input = el('input');
    input.type = 'number';
    input.step = step;
    if (min !== undefined) input.min = min;
    if (max !== undefined) input.max = max;
    input.value = value === undefined ? '' : String(value);
    input.addEventListener('change', () => commit(Number(input.value)));
    return input;
  };

  const rows = () => readRegions(store.value, store.maps);
  const selectedRow = (): RegionRow | undefined => rows().find((r) => r.key === state.selected);

  // ---- the throwaway game for the scrubber ----
  let booted: { value: unknown; maps: unknown; game: GameState | null; error: string } | null = null;
  const bootGame = (): { game: GameState | null; error: string } => {
    if (booted && booted.value === store.value && booted.maps === store.maps) return booted;
    let game: GameState | null = null;
    let error = '';
    if (!store.valid) error = 'The project has problems, so there is no game to draw. Fix them (see the validation panel) and the views return.';
    else {
      try {
        game = bootProject(store.value, { maps: store.maps }).state;
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
    }
    booted = { value: store.value, maps: store.maps, game, error };
    return booted;
  };

  const scrubValue = el('output', 'reveal-scrubvalue');
  const scrubInput = el('input');
  scrubInput.type = 'range';
  scrubInput.min = '0';
  scrubInput.max = '1';
  scrubInput.step = '0.01';
  scrubInput.setAttribute('aria-label', 'Exploration for every tile');
  const scrubNote = el('p', 'dim');

  const drawScrub = () => {
    const e = state.scrub;
    scrubInput.value = String(e);
    scrubValue.textContent = e.toFixed(2);
    drawPlot(plot, readTuning(store.value), e);
    const { game, error } = bootGame();
    if (!game) {
      scrubNote.textContent = error;
      return;
    }
    scrubNote.textContent = 'Every tile of the open project\'s game explored to this one value. The Playtest is not touched.';
    const frames = drawBoth(game, e);
    blit(topCanvas, frames.topdown);
    blit(chaseCanvas, frames.chase);
    blit(fpCanvas, frames.firstperson);
  };
  scrubInput.addEventListener('input', () => {
    state.scrub = Number(scrubInput.value);
    drawScrub();
  });

  const views = el('div', 'reveal-views');
  const fig = (title: string, canvas: HTMLCanvasElement) => {
    const f = el('figure');
    f.append(canvas, el('figcaption', 'dim', title));
    return f;
  };
  views.append(fig('Top-down', topCanvas), fig('Chase', chaseCanvas), fig('First person', fpCanvas));
  const scrubRow = el('div', 'reveal-scrubrow');
  scrubRow.append(el('span', '', 'Exploration'), scrubInput, scrubValue);
  scrubPane.append(el('h2', '', 'Scrubber'), scrubRow, views, scrubNote);

  // ---- the regions ----
  const warnings = el('ul', 'reveal-warnings');
  const renderList = () => {
    const rs = rows();
    const ul = el('ul');
    rs.forEach((r, i) => {
      const li = el('li');
      const b = el('button', r.key === state.selected ? 'active' : '');
      b.type = 'button';
      const dot = el('span', 'reveal-dot');
      dot.style.background = swatch(r.hue);
      b.append(dot, el('strong', '', `${i + 1}. ${r.name || '(unnamed)'}`), el('span', 'dim', ` ${Math.round(r.hue)}°${rs.some((o) => o.source !== r.source) ? `, ${r.source}` : ''}`));
      b.addEventListener('click', () => { state.selected = r.key; render(); });
      li.append(b);
      ul.append(li);
    });
    drawWheel(wheel, rs, state.selected);
    wheel.setAttribute('aria-label', `Hue wheel with ${rs.length} regions marked: ${rs.map((r) => `${r.name} at ${Math.round(r.hue)} degrees`).join(', ')}.`);
    wheel.onclick = (event) => {
      const box = wheel.getBoundingClientRect();
      const scale = WHEEL / box.width;
      const x = (event.clientX - box.left) * scale - WHEEL / 2;
      const y = (event.clientY - box.top) * scale - WHEEL / 2;
      const hue = ((Math.atan2(y, x) * 180) / Math.PI + 90 + 360) % 360;
      const row = selectedRow();
      if (row) attempt(() => setRegionHue(store, row.ref, Math.round(hue)));
    };
    const { game } = bootGame();
    const names = game ? game.map.regionTable.map((r) => r.name) : [];
    const touching = game ? neighbourSeparation(game.map.width, game.map.height, game.map.regions, game.map.regionTable.map((r) => r.hue)) : [];
    const sentences = neighbourWarnings(touching, names);
    warnings.replaceChildren(...(sentences.length === 0
      ? [el('li', 'dim', game ? 'Every pair of touching regions has signature hues at least 30 degrees apart.' : 'Hue separation needs a valid project to read the map.')]
      : sentences.map((s) => el('li', 'reveal-warning', s))));
    list.replaceChildren(
      el('h2', '', 'Regions'), ul, wheel,
      el('p', 'dim', 'Click the wheel to set the selected region\'s hue.'),
      el('h2', '', 'Neighbouring hues'), warnings,
      el('p', 'dim', `${regionsAreAuthored(store.value) ? `${REGION_COUNT_NOTE} ` : ''}Hue separation is read from the loaded map.`),
    );
  };

  const renderForm = () => {
    const r = selectedRow();
    if (!r) {
      form.replaceChildren(el('h2', '', 'Region'), el('p', 'dim', 'This project has no regions to edit.'), message);
      return;
    }
    const base = r.key;
    const name = el('input');
    name.value = r.name;
    name.addEventListener('change', () => attempt(() => setRegionName(store, r.ref, name.value)));
    const hue = number(r.hue, '1', (v) => attempt(() => setRegionHue(store, r.ref, v)), '0', '359');

    // The opening order. The reveal does not apply it yet.
    const mode = el('select');
    mode.append(new Option('both ways (default)', ''));
    for (const m of ORDER_MODES) if (m !== 'both') mode.append(new Option(m, m));
    mode.value = r.order && r.order.mode !== 'both' ? r.order.mode : '';
    mode.addEventListener('change', () => attempt(() => {
      if (mode.value === '') setRegionOrder(store, r.ref, undefined);
      else if (mode.value === 'bands') setRegionOrder(store, r.ref, { mode: 'bands', bands: r.order?.bands?.length ? r.order.bands.map((b) => ({ ...b })) : [{ from: Math.round(r.hue), to: (Math.round(r.hue) + 120) % 360 }] });
      else setRegionOrder(store, r.ref, { mode: mode.value as 'clockwise' | 'counter' });
    }));
    const order = el('fieldset', 'reveal-sub');
    order.append(el('legend', '', 'Opening order'), field('Mode', `${base}.order.mode`, mode));
    if (r.order?.mode === 'bands') {
      const bands = r.order.bands ?? [];
      bands.forEach((b, i) => {
        const row = el('div', 'reveal-band');
        const set = (key: 'from' | 'to') => (v: number) => attempt(() => setRegionOrder(store, r.ref, { mode: 'bands', bands: bands.map((x, j) => (j === i ? { ...x, [key]: v } : { ...x })) }));
        const rm = el('button', '', 'Remove');
        rm.type = 'button';
        rm.addEventListener('click', () => attempt(() => setRegionOrder(store, r.ref, { mode: 'bands', bands: bands.filter((_, j) => j !== i).map((x) => ({ ...x })) })));
        row.append(
          field(`Band ${i + 1} from`, `${base}.order.bands[${i}].from`, number(b.from, '1', set('from'), '0', '359')),
          field('to', `${base}.order.bands[${i}].to`, number(b.to, '1', set('to'), '0', '359')), rm);
        order.append(row);
      });
      const add = el('button', '', 'Add a band');
      add.type = 'button';
      add.disabled = bands.length >= MAX_BANDS;
      add.addEventListener('click', () => attempt(() => setRegionOrder(store, r.ref, { mode: 'bands', bands: [...bands.map((x) => ({ ...x })), { from: 0, to: 60 }] })));
      order.append(add);
    }
    order.append(el('p', 'dim', 'Stored and checked, but the reveal does not apply the order yet; it takes effect with R-04.'));

    // The mist tint.
    const mist = el('fieldset', 'reveal-sub');
    mist.append(el('legend', '', 'Mist tint'));
    const mistHue = number(r.mist?.hue, '1', (v) => attempt(() => setRegionMist(store, r.ref, { hue: v, strength: r.mist?.strength ?? 0.1 })), '0', '359');
    const mistStrength = number(r.mist?.strength, '0.01', (v) => attempt(() => setRegionMist(store, r.ref, { hue: r.mist?.hue ?? r.hue, strength: v })), '0', String(MAX_MIST_TINT));
    const mistOff = el('button', '', 'No tint');
    mistOff.type = 'button';
    mistOff.disabled = !r.mist;
    mistOff.addEventListener('click', () => attempt(() => setRegionMist(store, r.ref, undefined)));
    mist.append(field('Hue', `${base}.mist.hue`, mistHue), field(`Strength (0 to ${MAX_MIST_TINT})`, `${base}.mist.strength`, mistStrength), mistOff,
      el('p', 'dim', 'Stored and checked, but the reveal does not apply the tint yet; it takes effect with R-04.'));

    const parts: HTMLElement[] = [el('h2', '', r.name || '(unnamed)'), el('p', 'dim', base), field('Name', `${base}.name`, name), field('Hue (degrees)', `${base}.hue`, hue), order, mist];

    if (r.skyAllowed) {
      const sky = el('fieldset', 'reveal-sub');
      sky.append(el('legend', '', 'Sky (first person)'));
      const colour = (key: 'top' | 'horizon') => {
        const input = el('input');
        input.type = 'color';
        input.value = rgbToHex(r.sky ? r.sky[key] : key === 'top' ? [0.35, 0.5, 0.75] : [0.75, 0.82, 0.9]);
        input.addEventListener('change', () => attempt(() => {
          const other = key === 'top' ? 'horizon' : 'top';
          const keep = r.sky ? r.sky[other] : other === 'top' ? [0.35, 0.5, 0.75] as const : [0.75, 0.82, 0.9] as const;
          setRegionSky(store, r.ref, { top: key === 'top' ? hexToRgb(input.value) : keep, horizon: key === 'horizon' ? hexToRgb(input.value) : keep });
        }));
        return input;
      };
      const skyOff = el('button', '', 'Default sky');
      skyOff.type = 'button';
      skyOff.disabled = !r.sky;
      skyOff.addEventListener('click', () => attempt(() => setRegionSky(store, r.ref, undefined)));
      sky.append(field('Top', `${base}.sky.top`, colour('top')), field('Horizon', `${base}.sky.horizon`, colour('horizon')), skyOff,
        el('p', 'dim', r.sky ? '' : 'Showing the default gradient; pick a colour to give this region its own sky.'));
      parts.push(sky);
    }
    parts.push(message);
    form.replaceChildren(...parts);
  };

  // ---- the tuning ----
  const invariant = el('p', 'reveal-invariant');
  invariant.setAttribute('role', 'status');
  const tuningInputs = new Map<TuningKey, { number: HTMLInputElement; range: HTMLInputElement }>();
  const showInvariant = (problems: readonly string[], saved: boolean) => {
    invariant.textContent = problems.length === 0 ? (saved ? 'Every invariant holds.' : 'Every invariant holds; release to save.') : `Not saved. ${problems.join(' ')}`;
    invariant.setAttribute('data-ok', problems.length === 0 ? 'true' : 'false');
  };
  const renderTuning = () => {
    const tuning = readTuning(store.value);
    tuningInputs.clear();
    const grid = el('div', 'reveal-grid');
    for (const key of TUNING_KEYS) {
      const value = tuningNumber(tuning, key);
      const n = el('input');
      n.type = 'number';
      n.step = '0.01';
      n.min = '0';
      n.max = '1';
      n.value = String(value);
      n.setAttribute('data-path', `reveal.${key}`);
      paths.set(`reveal.${key}`, n);
      const rng = el('input');
      rng.type = 'range';
      rng.min = '0';
      rng.max = key === 'sightCapOffset' ? '0.1' : '1';
      rng.step = key === 'sightCapOffset' ? '0.001' : '0.01';
      rng.value = String(value);
      rng.setAttribute('aria-label', TUNING_LABELS[key]);
      // Dragging only previews; the edit is saved on release, and refused with the invariant's sentence.
      const preview = (v: number) => {
        const p = previewTuning(store.value, { [key]: v });
        showInvariant(p.problems, false);
        if (p.problems.length === 0) drawPlot(plot, p.tuning, state.scrub);
      };
      const commit = (v: number) => {
        try {
          setTuningNumber(store, key, v);
          say('');
        } catch (error) {
          say('');
          showInvariant([error instanceof Error ? error.message : String(error)], false);
          n.value = String(value);
          rng.value = String(value);
          drawPlot(plot, readTuning(store.value), state.scrub);
        }
      };
      n.addEventListener('input', () => preview(Number(n.value)));
      n.addEventListener('change', () => commit(Number(n.value)));
      rng.addEventListener('input', () => { n.value = rng.value; preview(Number(rng.value)); });
      rng.addEventListener('change', () => commit(Number(rng.value)));
      tuningInputs.set(key, { number: n, range: rng });
      const wrap = el('label', 'reveal-tune');
      wrap.append(el('span', '', TUNING_LABELS[key]), rng, n);
      grid.append(wrap);
    }
    const legend = el('div', 'reveal-legend');
    for (const name of CURVE_NAMES) {
      const item = el('span');
      const dot = el('i');
      dot.style.background = CURVE_COLOURS[name];
      item.append(dot, CURVE_LABELS[name]);
      legend.append(item);
    }
    const reset = el('button', '', 'Reset to defaults');
    reset.type = 'button';
    reset.disabled = !hasOwnTuning(store.value);
    reset.addEventListener('click', () => attempt(() => resetTuning(store)));
    const own = hasOwnTuning(store.value);
    showInvariant([], true);
    tuningPane.replaceChildren(
      el('h2', '', 'Reveal curves'),
      plot, legend,
      el('p', 'dim', 'Each curve runs from 0 to 1 against exploration (detail on its 2 to 16 texel scale, hues open on 0 to 360 degrees). The shaded bands are the stages; the white line is the scrubber.'),
      el('p', 'dim', own ? 'This project carries its own tuning.' : `This project uses the default reveal (Sketch at ${DEFAULT_TUNING.stages.sketch}); the first edit writes the whole tuning into the project.`),
      grid, invariant, reset,
    );
  };

  function render() {
    paths.clear();
    const rs = rows();
    if (focusRequest?.target === 'region') {
      const wanted = regionKey(focusRequest.ref);
      const hit = rs.find((r) => r.key === wanted);
      if (hit) state.selected = hit.key;
    }
    if (state.selected === null || !rs.some((r) => r.key === state.selected)) state.selected = rs[0]?.key ?? null;
    renderList();
    renderForm();
    renderTuning();
    drawScrub();
    if (focusRequest !== null) {
      const path = focusRequest.target === 'reveal' ? `reveal.${focusRequest.rest}` : focusPath;
      focusRequest = null;
      const target = path === null ? null : (paths.get(path) ?? null);
      (target ?? (path?.startsWith('reveal') ? tuningPane : form)).scrollIntoView?.({ block: 'center' });
      target?.focus();
    }
  }

  render();
  const stop = store.subscribe(render);
  commandsFor(store);
  return () => {
    stop();
    root.remove();
  };
}

export const revealWorkshop: Workshop = {
  id: 'palette',
  title: 'Regions and reveal',
  blurb: 'Signature hues and the reveal curves.',
  status: 'live',
  mount: mountReveal,
};
