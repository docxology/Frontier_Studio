// The Creatures workshop: a list of the project's species with search, a form for the selected
// one, its derived stats across levels, its place on the hue wheel against the rest of the
// roster, and a placeholder picture at several levels of knowledge. Every change goes through
// the command stack, so the shell's undo covers it; the Playtest reboots on its own when the
// project value changes. The logic is in model.ts, sprite.ts and placeholder.ts (tested in Node);
// this file and sprite-editor.ts are the parts that touch the page.

import { STAT_NAMES, type StatName } from '../../rules/creature.ts';
import { createFrame } from '../../render/frame.ts';
import { drawSprite } from '../../render/sprite.ts';
import { DEFAULT_TUNING, stageOf } from '../../reveal/reveal.ts';
import { commandsFor } from '../commands.ts';
import type { Workshop, WorkshopContext } from '../workshop.ts';
import {
  type Edit, type Placement, type RosterEntry, MAX_STAT, MIN_LEARN_LEVEL,
  addLearnsetRow, createSpecies, deleteSpecies, duplicateSpecies, nearestHue, parseFocus, readMoves, readRoster,
  removeLearnsetRow, renameSpecies, setHue, setLearnsetRow, setStartingMoves, setStat, setYield, statTable, wheelPlacements, wheelPoint,
} from './model.ts';
import { placeholderSprite } from './placeholder.ts';
import { type SpriteUi, newSpriteUi, spriteSection } from './sprite-editor.ts';
import { slotOf, slotPicture } from './sprite.ts';

/** The levels of knowledge the preview shows, from unseen gray to full colour. */
export const PREVIEW_KNOWLEDGE: readonly number[] = [0, 0.3, 0.5, 0.75, 1];

const STAT_COLOURS: Record<StatName, string> = { vigor: '#e07a6a', force: '#e6b84f', guard: '#6fb7e6', pace: '#8fd08a' };

interface Ui {
  selected: string | null;
  search: string;
  /** The last chosen hue, so switching achromatic off again returns to it. */
  lastHue: number;
  /** The side, frame, tool and colour of the sprite editor. */
  sprite: SpriteUi;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label: string, onClick: () => void, title?: string): HTMLButtonElement {
  const b = el('button', '', label);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

function numberInput(path: string, value: number, min: number, max: number, onCommit: (n: number) => void, placeholder?: string): HTMLInputElement {
  const i = el('input');
  i.type = 'number';
  i.min = String(min);
  i.max = String(max);
  i.step = '1';
  i.value = String(value);
  if (placeholder !== undefined) i.placeholder = placeholder;
  i.dataset.path = path;
  i.addEventListener('change', () => onCommit(Number(i.value)));
  return i;
}

function select(path: string, options: readonly { value: string; label: string }[], current: string, onCommit: (v: string) => void): HTMLSelectElement {
  const s = el('select');
  s.dataset.path = path;
  const known = options.some(o => o.value === current);
  for (const o of [...(known ? [] : [{ value: current, label: `${current || '(none)'} (missing)` }]), ...options]) {
    const opt = el('option', '', o.label);
    opt.value = o.value;
    s.append(opt);
  }
  s.value = current;
  s.addEventListener('change', () => onCommit(s.value));
  return s;
}

function labelled(text: string, control: HTMLElement): HTMLLabelElement {
  const l = el('label', 'cr-field');
  l.append(el('span', '', text), control);
  return l;
}

export const creatures: Workshop = {
  id: 'creatures',
  title: 'Creatures',
  blurb: 'Species, hues, stats and move lists.',
  status: 'live',
  mount(host: HTMLElement, context: WorkshopContext): () => void {
    const { store } = context;
    const stack = commandsFor(store);
    const ui = context.keep<Ui>('creatures', () => ({ selected: null, search: '', lastHue: 0, sprite: newSpriteUi() }));
    let pendingFocus: string | null = null;
    let lightRender = false;
    let headingEl: HTMLElement | null = null;
    let viewsEl: HTMLElement | null = null;

    const focus = parseFocus(context.focus);
    if (focus) {
      const target = readRoster(store.value)[focus.index];
      if (target) {
        ui.selected = target.id;
        pendingFocus = context.focus ?? null;
      }
    }

    const root = el('div', 'creatures');
    const side = el('aside', 'cr-side');
    side.setAttribute('aria-label', 'Species');
    const search = el('input');
    search.type = 'search';
    search.placeholder = 'Search species';
    search.setAttribute('aria-label', 'Search species');
    search.value = ui.search;
    const list = el('ul', 'cr-list');
    const notice = el('div', 'cr-notice');
    notice.setAttribute('role', 'status');
    const actions = el('div', 'cr-actions');
    side.append(search, list, actions, notice);
    const detail = el('section', 'cr-detail');
    detail.setAttribute('aria-label', 'Selected species');
    root.append(side, detail);
    host.append(root);

    const say = (text: string, references: readonly { path: string }[] = []) => {
      notice.replaceChildren();
      if (text === '') return;
      notice.append(el('p', '', text));
      if (references.length > 0) {
        const ul = el('ul');
        for (const r of references) ul.append(el('li', '', r.path));
        notice.append(ul);
      }
    };

    /** Run an edit: a refusal is told in the notice and the form shows the stored value again. */
    const apply = (edit: Edit, focusPath?: string, light = false): boolean => {
      if (!edit.ok) {
        say(edit.reason, edit.references);
        render();
        return false;
      }
      say('');
      pendingFocus = focusPath ?? null;
      // A light edit leaves the form and the list buttons in place (rebuilding them mid-click would swallow the click that caused the change event).
      lightRender = light;
      try {
        stack.run(edit.command);
      } catch (error) {
        context.fail(error);
        return false;
      } finally {
        lightRender = false;
      }
      return true;
    };

    const current = (roster: readonly RosterEntry[]): RosterEntry | undefined => roster.find(s => s.id === ui.selected) ?? roster[0];

    function renderList(roster: readonly RosterEntry[], selected: RosterEntry | undefined): void {
      list.replaceChildren();
      const q = ui.search.trim().toLowerCase();
      const shown = roster.filter(s => q === '' || s.name.toLowerCase().includes(q) || s.id.includes(q));
      for (const s of shown) {
        const li = el('li');
        const b = button('', () => {
          ui.selected = s.id;
          render();
        });
        const dot = el('span', 'cr-dot');
        dot.style.background = s.hue === null ? '#8d8f94' : `hsl(${s.hue} 60% 55%)`;
        b.append(dot, el('strong', '', s.name || '(unnamed)'), el('span', 'dim', s.hue === null ? ' achromatic' : ` hue ${s.hue}`));
        b.dataset.id = s.id;
        if (selected && s.id === selected.id) b.setAttribute('aria-current', 'true');
        li.append(b);
        list.append(li);
      }
      if (shown.length === 0) list.append(el('li', 'dim', roster.length === 0 ? 'This project has no species yet.' : 'No species match the search.'));
    }

    function renderActions(roster: readonly RosterEntry[], selected: RosterEntry | undefined): void {
      actions.replaceChildren(
        button('New species', () => {
          const name = `New species ${roster.length + 1}`;
          const edit = createSpecies(store.value, name);
          if (edit.ok) ui.selected = edit.id ?? null;
          apply(edit, edit.ok && edit.id ? `species[${roster.length}].name` : undefined);
        }),
        button('Duplicate', () => {
          if (!selected) return;
          const edit = duplicateSpecies(store.value, selected.id);
          if (edit.ok) ui.selected = edit.id ?? null;
          apply(edit);
        }),
        button('Delete', () => {
          if (!selected) return;
          const before = roster[selected.index - 1] ?? roster[selected.index + 1];
          const edit = deleteSpecies(store.value, selected.id, store.maps);
          if (edit.ok) ui.selected = before?.id ?? null;
          apply(edit);
        }),
      );
      const dup = actions.children[1] as HTMLButtonElement;
      const del = actions.children[2] as HTMLButtonElement;
      dup.disabled = del.disabled = selected === undefined;
    }

    function renderForm(s: RosterEntry): HTMLElement {
      const at = (rest: string) => `species[${s.index}]${rest}`;
      const moves = readMoves(store.value);
      const moveOptions = moves.map(m => ({ value: m.id, label: m.name === m.id ? m.id : `${m.name} (${m.id})` }));
      const form = el('form', 'cr-form');
      form.addEventListener('submit', e => e.preventDefault());

      const name = el('input');
      name.type = 'text';
      name.value = s.name;
      name.dataset.path = at('.name');
      name.addEventListener('change', () => void apply(renameSpecies(store.value, s.id, name.value), at('.name'), true));
      const id = el('code', '', s.id);
      const idNote = el('span', 'dim', ' The id stays when you rename, because other parts of the project use it.');
      const idRow = el('p', 'cr-id');
      idRow.append('Id ', id, idNote);

      const hueBox = el('div', 'cr-hue');
      const achromatic = el('input');
      achromatic.type = 'checkbox';
      achromatic.checked = s.hue === null;
      achromatic.dataset.path = `${at('.hue')}:achromatic`;
      const hue = numberInput(at('.hue'), s.hue ?? ui.lastHue, 0, 359, n => {
        ui.lastHue = n;
        apply(setHue(store.value, s.id, n), at('.hue'), true);
      });
      hue.step = '1';
      hue.disabled = s.hue === null;
      achromatic.addEventListener('change', () => {
        if (achromatic.checked && s.hue !== null) ui.lastHue = s.hue;
        apply(setHue(store.value, s.id, achromatic.checked ? null : ui.lastHue), `${at('.hue')}:achromatic`);
      });
      const achLabel = el('label', 'cr-check');
      achLabel.append(achromatic, ' Achromatic (no hue)');
      hueBox.append(hue, el('span', 'dim', ' degrees, 0 to 359'), achLabel);

      const stats = el('div', 'cr-stats');
      for (const stat of STAT_NAMES) stats.append(labelled(stat, numberInput(at(`.stats.${stat}`), s.stats[stat], 1, MAX_STAT, n => void apply(setStat(store.value, s.id, stat, n), at(`.stats.${stat}`), true))));
      stats.append(labelled('yield', numberInput(at('.yield'), s.yieldWeight, 1, MAX_STAT, n => void apply(setYield(store.value, s.id, n), at('.yield'), true), s.hasYield ? undefined : 'default')));

      const starting = el('fieldset', 'cr-moves');
      starting.append(el('legend', '', 'Starting moves'));
      s.moves.forEach((m, j) => {
        const row = el('div', 'cr-row');
        row.append(
          select(at(`.moves[${j}]`), moveOptions, m, v => void apply(setStartingMoves(store.value, s.id, s.moves.map((x, k) => (k === j ? v : x))), at(`.moves[${j}]`), true)),
          button('Remove', () => void apply(setStartingMoves(store.value, s.id, s.moves.filter((_, k) => k !== j)), at('.moves[0]'))),
        );
        starting.append(row);
      });
      const unused = moveOptions.filter(o => !s.moves.includes(o.value));
      if (unused.length > 0) {
        const pick = select('', unused, unused[0]!.value, () => undefined);
        pick.removeAttribute('data-path');
        const row = el('div', 'cr-row');
        row.append(pick, button('Add move', () => void apply(setStartingMoves(store.value, s.id, [...s.moves, pick.value]), at(`.moves[${s.moves.length}]`))));
        starting.append(row);
      }

      const learn = el('fieldset', 'cr-learn');
      learn.append(el('legend', '', 'Moves learned by level'));
      s.learnset.forEach((row, j) => {
        const r = el('div', 'cr-row');
        r.append(
          el('span', 'dim', 'level'),
          numberInput(at(`.learnset[${j}].level`), row.level, MIN_LEARN_LEVEL, 50, n => void apply(setLearnsetRow(store.value, s.id, j, n, row.move), at(`.learnset[${j}].level`), true)),
          select(at(`.learnset[${j}].move`), moveOptions, row.move, v => void apply(setLearnsetRow(store.value, s.id, j, row.level, v), at(`.learnset[${j}].move`), true)),
          button('Remove', () => void apply(removeLearnsetRow(store.value, s.id, j))),
        );
        learn.append(r);
      });
      if (moves.length > 0) {
        const r = el('div', 'cr-row');
        const level = numberInput('', 5, MIN_LEARN_LEVEL, 50, () => undefined);
        level.removeAttribute('data-path');
        const move = select('', moveOptions, moves[0]!.id, () => undefined);
        move.removeAttribute('data-path');
        r.append(el('span', 'dim', 'level'), level, move, button('Add row', () => void apply(addLearnsetRow(store.value, s.id, Number(level.value), move.value), at(`.learnset[${s.learnset.length}].level`))));
        learn.append(r);
      }

      const sprite = spriteSection({ store, stack, ui: ui.sprite, edit: e => void apply(e, at('.sprite')), say: text => say(text), render }, s);
      form.append(labelled('Name', name), idRow, labelled('Hue', hueBox), stats, starting, learn, sprite);
      return form;
    }

    function drawStatChart(s: RosterEntry): HTMLElement {
      const box = el('figure', 'cr-chart');
      const canvas = el('canvas');
      canvas.width = 420;
      canvas.height = 220;
      const rows = statTable(s);
      const top = Math.max(...rows.map(r => Math.max(r.stats.vigor, r.stats.force, r.stats.guard, r.stats.pace)));
      const last = rows[rows.length - 1]!.stats;
      const first = rows[0]!.stats;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Derived stats of ${s.name} from level 1 to 50. Level 1: ${STAT_NAMES.map(n => `${n} ${first[n]}`).join(', ')}. Level 50: ${STAT_NAMES.map(n => `${n} ${last[n]}`).join(', ')}.`);
      const g = canvas.getContext('2d');
      if (g) {
        const left = 36;
        const bottom = 20;
        const w = canvas.width - left - 8;
        const h = canvas.height - bottom - 8;
        const x = (level: number) => left + ((level - 1) / 49) * w;
        const y = (v: number) => 8 + h - (v / top) * h;
        g.fillStyle = '#17181c';
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.font = '10px ui-monospace, monospace';
        g.fillStyle = '#9a9aa2';
        g.strokeStyle = '#34373f';
        g.lineWidth = 1;
        for (let k = 0; k <= 4; k++) {
          const v = (top * k) / 4;
          g.beginPath();
          g.moveTo(left, y(v) + 0.5);
          g.lineTo(left + w, y(v) + 0.5);
          g.stroke();
          g.fillText(String(Math.round(v)), 4, y(v) + 3);
        }
        for (const lv of [1, 10, 20, 30, 40, 50]) g.fillText(String(lv), x(lv) - 5, canvas.height - 6);
        g.strokeStyle = '#4a4e58';
        g.setLineDash([2, 3]);
        for (const row of s.learnset) {
          g.beginPath();
          g.moveTo(x(row.level) + 0.5, 8);
          g.lineTo(x(row.level) + 0.5, 8 + h);
          g.stroke();
        }
        g.setLineDash([]);
        g.lineWidth = 2;
        for (const stat of STAT_NAMES) {
          g.strokeStyle = STAT_COLOURS[stat];
          g.beginPath();
          rows.forEach((r, i) => (i === 0 ? g.moveTo(x(r.level), y(r.stats[stat])) : g.lineTo(x(r.level), y(r.stats[stat]))));
          g.stroke();
        }
      }
      const legend = el('figcaption', 'cr-legend');
      for (const stat of STAT_NAMES) {
        const k = el('span');
        const sw = el('i');
        sw.style.background = STAT_COLOURS[stat];
        k.append(sw, `${stat} ${first[stat]} to ${last[stat]}`);
        legend.append(k);
      }
      legend.append(el('span', 'dim', 'Dotted lines: levels where a move is learned. An individual adds up to 5 per stat.'));
      box.append(canvas, legend);
      return box;
    }

    function drawWheel(roster: readonly RosterEntry[], s: RosterEntry): HTMLElement {
      const box = el('figure', 'cr-wheel');
      const size = 260;
      const canvas = el('canvas');
      canvas.width = size;
      canvas.height = size;
      const placements = wheelPlacements(roster, s.id);
      const cx = size / 2;
      const cy = size / 2;
      const ringR = 112;
      const dotR = 92;
      const dots: { id: string; x: number; y: number }[] = [];
      const g = canvas.getContext('2d');
      if (g) {
        g.fillStyle = '#17181c';
        g.fillRect(0, 0, size, size);
        g.lineWidth = 14;
        for (let deg = 0; deg < 360; deg++) {
          const a0 = ((deg - 90 - 0.6) * Math.PI) / 180;
          const a1 = ((deg - 90 + 1.6) * Math.PI) / 180;
          g.strokeStyle = `hsl(${deg} 60% 50%)`;
          g.beginPath();
          g.arc(cx, cy, ringR, a0, a1);
          g.stroke();
        }
        const grey = placements.filter(p => p.hue === null);
        grey.forEach((p, i) => dots.push({ id: p.id, x: cx + (i - (grey.length - 1) / 2) * 20, y: cy }));
        for (const p of placements) if (p.hue !== null) {
          const pt = wheelPoint(p.hue, dotR, cx, cy);
          dots.push({ id: p.id, x: pt.x, y: pt.y });
        }
        for (const d of dots) {
          const p = placements.find(q => q.id === d.id)!;
          g.beginPath();
          g.arc(d.x, d.y, p.selected ? 8 : 6, 0, Math.PI * 2);
          g.fillStyle = p.hue === null ? '#8d8f94' : `hsl(${p.hue} 60% 55%)`;
          g.fill();
          g.lineWidth = p.selected ? 3 : 1;
          g.strokeStyle = p.selected ? '#ffffff' : '#17181c';
          g.stroke();
        }
        g.fillStyle = '#9a9aa2';
        g.font = '10px ui-sans-serif, system-ui, sans-serif';
        g.textAlign = 'center';
        if (placements.some(p => p.hue === null)) g.fillText('achromatic', cx, cy + 24);
        g.fillText('0', cx, 14);
        g.textAlign = 'start';
      }
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Hue wheel of the roster with ${s.name} outlined. The list under the wheel gives the same information in words.`);
      canvas.addEventListener('click', e => {
        const r = canvas.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * size;
        const py = ((e.clientY - r.top) / r.height) * size;
        const hit = dots.find(d => Math.hypot(d.x - px, d.y - py) <= 10);
        if (hit) {
          ui.selected = hit.id;
          render();
        }
      });
      const near = nearestHue(roster, s);
      const caption = el('figcaption');
      caption.append(el('p', '', s.hue === null
        ? `${s.name} is achromatic: every attack on it or by it is an even exchange.`
        : near ? `Nearest coloured neighbour: ${roster.find(r => r.id === near.id)!.name}, ${Math.round(near.gap)} degrees away.` : `${s.name} is the only coloured species.`));
      caption.append(placementList(placements, s));
      box.append(canvas, caption);
      return box;
    }

    function placementList(placements: readonly Placement[], s: RosterEntry): HTMLElement {
      const ul = el('ul', 'cr-place');
      for (const p of placements) {
        if (p.selected) continue;
        const li = el('li');
        li.append(el('strong', '', p.name), ` ${p.hue === null ? 'achromatic' : `hue ${p.hue}`}: hits ${s.name} for ×${p.overSelected.toFixed(2)} (${p.verdict}), takes ×${p.underSelected.toFixed(2)} from it`);
        ul.append(li);
      }
      if (ul.children.length === 0) ul.append(el('li', 'dim', `${s.name} is the only species, so there is nothing to compare with.`));
      return ul;
    }

    function drawPreview(s: RosterEntry): HTMLElement {
      const box = el('figure', 'cr-preview');
      const project = store.project();
      const tuning = project?.reveal ?? DEFAULT_TUNING;
      // The species' own picture (the side and frame the editor is on) when it has one and its image is open, else the generated placeholder.
      const slot = slotOf(store.value, s.id);
      const own = slot ? slotPicture(store.value, store.art, slot, ui.sprite.side, ui.sprite.frame) : null;
      const sprite = own ?? placeholderSprite(s.id, s.hue);
      const side = sprite.width;
      const strip = el('div', 'cr-strip');
      for (const knowledge of PREVIEW_KNOWLEDGE) {
        const cell = el('div', 'cr-cell');
        const canvas = el('canvas');
        canvas.width = side;
        canvas.height = side;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `${s.name} at knowledge ${knowledge}`);
        const frame = createFrame(side, side);
        drawSprite(frame, sprite, 0, 0, knowledge, s.hue ?? 0, tuning);
        canvas.getContext('2d')?.putImageData(new ImageData(frame.data as Uint8ClampedArray<ArrayBuffer>, side, side), 0, 0);
        cell.append(canvas, el('span', '', `knowledge ${knowledge}`), el('span', 'dim', stageOf(knowledge, tuning)));
        strip.append(cell);
      }
      box.append(strip, el('figcaption', 'dim', own
        ? `The ${ui.sprite.side}, frame ${ui.sprite.frame + 1}, of the sprite ${slot!.id}. The ramp is the real one: gray and coarse when little is known, the species hue and sharp when all is.`
        : 'A shape generated from the species id, standing in until the species has a sprite. The ramp is the real one: gray and coarse when little is known, the species hue and sharp when all is.'));
      return box;
    }

    function fillViews(views: HTMLElement, roster: readonly RosterEntry[], s: RosterEntry): void {
      const stats = el('section');
      stats.append(el('h3', '', 'Derived stats by level'), drawStatChart(s));
      const wheel = el('section');
      wheel.append(el('h3', '', 'Place on the hue wheel'), drawWheel(roster, s));
      const preview = el('section');
      preview.append(el('h3', '', 'At several levels of knowledge'), drawPreview(s));
      views.replaceChildren(stats, wheel, preview);
    }

    /** After a field edit: update the list entries and the heading in place and redraw the charts. */
    function renderLight(roster: readonly RosterEntry[], s: RosterEntry): void {
      for (const b of list.querySelectorAll<HTMLButtonElement>('button[data-id]')) {
        const entry = roster.find(r => r.id === b.dataset.id);
        if (!entry) continue;
        (b.children[0] as HTMLElement).style.background = entry.hue === null ? '#8d8f94' : `hsl(${entry.hue} 60% 55%)`;
        b.children[1]!.textContent = entry.name || '(unnamed)';
        b.children[2]!.textContent = entry.hue === null ? ' achromatic' : ` hue ${entry.hue}`;
      }
      if (headingEl) headingEl.textContent = s.name || '(unnamed)';
      if (viewsEl) fillViews(viewsEl, roster, s);
    }

    function renderDetail(roster: readonly RosterEntry[], s: RosterEntry | undefined): void {
      detail.replaceChildren();
      if (!s) {
        const none = (store.value as { species?: unknown } | null)?.species;
        detail.append(el('p', 'dim', Array.isArray(none) ? 'There are no species yet. Use New species to make one.' : 'This project has no species list, so there is nothing to edit here.'));
        return;
      }
      headingEl = el('h2', '', s.name || '(unnamed)');
      viewsEl = el('div', 'cr-views');
      fillViews(viewsEl, roster, s);
      detail.append(headingEl, renderForm(s), viewsEl, el('p', 'dim', 'Changes reach the Playtest as soon as they are made. Where a species is met in the tall grass is set by the encounter tables, which the Encounters workshop edits.'));
    }

    function applyFocus(): void {
      let path = pendingFocus;
      pendingFocus = null;
      if (path === null) return;
      const fields = [...detail.querySelectorAll<HTMLElement>('[data-path]')];
      // A path that no longer exists (a removed row) falls back to its parent.
      while (path !== '') {
        const found = fields.find(f => f.dataset.path === path);
        if (found) {
          found.focus();
          found.scrollIntoView({ block: 'nearest' });
          return;
        }
        const cut = Math.max(path.lastIndexOf('.'), path.lastIndexOf('['));
        if (cut <= 0) return;
        path = path.slice(0, cut);
      }
    }

    function render(): void {
      const roster = readRoster(store.value);
      const selected = current(roster);
      if (selected) ui.selected = selected.id;
      if (lightRender && selected && viewsEl?.isConnected) {
        lightRender = false;
        renderLight(roster, selected);
        applyFocus();
        return;
      }
      renderList(roster, selected);
      renderActions(roster, selected);
      renderDetail(roster, selected);
      applyFocus();
    }

    search.addEventListener('input', () => {
      ui.search = search.value;
      renderList(readRoster(store.value), current(readRoster(store.value)));
    });
    const stop = store.subscribe(render);
    render();

    return () => {
      stop();
      root.remove();
    };
  },
};
