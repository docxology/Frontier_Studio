// The Encounters workshop: the zones with how much of each map they cover, the selected
// zone's table as an editable grid with odds bars, a seeded walk that lists what would be
// met, and the warnings. Every edit goes through the command stack (see model.ts). This file
// is the browser part; the logic is in model.ts.

import { encounterSeedOf } from '../../sim/encounters.ts';
import type { Workshop, WorkshopContext } from '../workshop.ts';
import {
  MAX_LEVEL, MAX_WALK, MAX_WEIGHT, MIN_LEVEL, WALK_TOLERANCE_POINTS, type WalkResult,
  addEntry, createTable, deleteTable, frequenciesMatch, mapFocusFor, moveEntry, oddsRows, parseFocus, pathOf, readSpecies, readTables,
  removeEntry, setChance, setEntryLevel, setEntrySpecies, setEntryWeight, simulateWalk, tilesPerMeeting, zoneColour, zoneCoverage,
  zoneWarnings,
} from './model.ts';

interface EncountersState {
  selected: number | null;
  tiles: number;
  seed: number | null;
  walk: { readonly zone: number; readonly table: string; readonly result: WalkResult } | null;
}

/** How many meetings the walk lists; the tally always counts all of them. */
const LISTED = 200;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

const button = (label: string, onClick: () => void, title?: string) => {
  const b = el('button', '', label);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
};

const pct = (n: number) => `${n.toFixed(1)}%`;

function mountEncounters(host: HTMLElement, ctx: WorkshopContext): () => void {
  const { store } = ctx;
  const state = ctx.keep<EncountersState>('encounters', () => ({ selected: null, tiles: 10000, seed: null, walk: null }));
  const root = el('div', 'enc');
  host.append(root);
  let refocus: string | null = null;
  let focusRequest = ctx.focus;

  const message = el('p', 'enc-message');
  message.setAttribute('role', 'status');
  const say = (text: string) => { message.textContent = text; };

  // Run an edit; a refusal is shown in the page, not thrown past the form.
  const attempt = (path: string | null, edit: () => void) => {
    refocus = path;
    try {
      edit();
      say('');
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      render();
    }
  };

  const zonesPane = el('section', 'enc-zones');
  zonesPane.setAttribute('aria-label', 'Zones');
  const tablePane = el('section', 'enc-table');
  tablePane.setAttribute('aria-label', 'Selected table');
  const sidePane = el('section', 'enc-side');
  sidePane.setAttribute('aria-label', 'Walk and warnings');
  root.append(zonesPane, tablePane, sidePane);

  const swatch = (zone: number) => {
    const s = el('span', 'enc-swatch');
    s.style.background = zoneColour(zone);
    s.setAttribute('aria-hidden', 'true');
    return s;
  };

  const renderZones = () => {
    const tables = readTables(store.value);
    const coverage = zoneCoverage(store.maps);
    const warnings = zoneWarnings(store.value, store.maps);
    const zones = [...new Set([...tables.map((t) => t.zone), ...coverage.map((c) => c.zone)])].sort((a, b) => a - b);
    const ul = el('ul');
    for (const zone of zones) {
      const table = tables.find((t) => t.zone === zone);
      const cover = coverage.find((c) => c.zone === zone);
      const b = el('button', zone === state.selected ? 'active' : '');
      b.type = 'button';
      b.append(swatch(zone), el('strong', '', `Zone ${zone}`));
      b.append(el('span', 'dim', table ? ` ${Math.round(table.chance * 1000) / 10}% a tile` : ' no table'));
      b.append(el('span', 'dim enc-cover', cover ? cover.maps.map((m) => `${m.map}: ${m.tiles}`).join(', ') : 'painted nowhere'));
      if (warnings.some((w) => w.zone === zone)) b.append(el('span', 'enc-flag', 'check'));
      b.addEventListener('click', () => { state.selected = zone; render(); });
      const li = el('li');
      li.append(b);
      ul.append(li);
    }
    const add = button('Add a table', () => attempt(null, () => { state.selected = createTable(store); }), 'Takes the lowest painted zone that has no table');
    zonesPane.replaceChildren(el('h2', '', 'Zones'), zones.length === 0 ? el('p', 'dim', 'No zone is painted and no table exists yet.') : ul, add);
  };

  const renderTable = () => {
    const tables = readTables(store.value);
    const at = tables.findIndex((t) => t.zone === state.selected);
    const table = tables[at];
    if (!table) {
      const painted = state.selected !== null;
      const note = painted ? `Zone ${state.selected} is painted on a map but has no table, so nothing is met there.` : 'Pick a zone on the left, or add a table.';
      const children: HTMLElement[] = [el('h2', '', 'Table'), el('p', 'dim', note)];
      if (painted) children.push(button(`Create the table for zone ${state.selected}`, () => attempt(null, () => { createTable(store, state.selected!); })));
      tablePane.replaceChildren(...children, message);
      return;
    }
    const species = readSpecies(store.value);
    const odds = oddsRows(table);
    const zone = table.zone;

    const chance = el('input');
    chance.type = 'number';
    chance.min = '0';
    chance.max = '100';
    chance.step = '0.5';
    chance.value = String(Math.round(table.chance * 10000) / 100);
    chance.dataset.path = pathOf(at, undefined, 'chance');
    chance.addEventListener('change', () => attempt(chance.dataset.path!, () => setChance(store, zone, Number(chance.value) / 100)));
    const perMeeting = tilesPerMeeting(table.chance);
    const chanceRow = el('label', 'enc-field');
    chanceRow.append(el('span', '', 'Chance per tile (%)'), chance);
    const expected = el('p', 'dim', perMeeting === null ? 'Nothing is ever met in this zone.' : `On average one meeting every ${perMeeting.toFixed(1)} tiles walked.`);

    const grid = el('table', 'enc-grid');
    const head = el('tr');
    for (const h of ['Species', 'Weight', 'Levels', 'Odds', '']) head.append(el('th', '', h));
    const gridHead = el('thead');
    gridHead.append(head);
    grid.append(gridHead);
    const body = el('tbody');
    table.entries.forEach((entry, i) => {
      const row = el('tr');
      const sp = el('select');
      for (const s of species) sp.append(new Option(s.name, s.id));
      if (!species.some((s) => s.id === entry.species)) sp.append(new Option(`${entry.species} (missing)`, entry.species));
      sp.value = entry.species;
      sp.dataset.path = pathOf(at, i, 'species');
      sp.setAttribute('aria-label', `Species of entry ${i + 1}`);
      sp.addEventListener('change', () => attempt(sp.dataset.path!, () => setEntrySpecies(store, zone, i, sp.value)));

      const num = (value: number, field: 'weight' | 'min' | 'max', lo: number, hi: number, label: string, commit: (v: number) => void) => {
        const input = el('input');
        input.type = 'number';
        input.min = String(lo);
        input.max = String(hi);
        input.step = '1';
        input.value = String(value);
        input.dataset.path = pathOf(at, i, field);
        input.setAttribute('aria-label', label);
        input.addEventListener('change', () => attempt(input.dataset.path!, () => commit(Number(input.value))));
        return input;
      };
      const weight = num(entry.weight, 'weight', 1, MAX_WEIGHT, `Weight of entry ${i + 1}`, (v) => setEntryWeight(store, zone, i, v));
      const min = num(entry.level.min, 'min', MIN_LEVEL, MAX_LEVEL, `Lowest level of entry ${i + 1}`, (v) => setEntryLevel(store, zone, i, 'min', v));
      const max = num(entry.level.max, 'max', MIN_LEVEL, MAX_LEVEL, `Highest level of entry ${i + 1}`, (v) => setEntryLevel(store, zone, i, 'max', v));

      const bar = el('div', 'enc-bar');
      const fill = el('span');
      fill.style.width = `${Math.max(0, Math.min(100, odds[i]!.percent))}%`;
      bar.append(fill);
      const shown = el('span', 'enc-pct', pct(odds[i]!.percent));
      if (Math.abs(odds[i]!.speciesPercent - odds[i]!.percent) > 1e-9) shown.title = `The species is listed more than once: ${pct(odds[i]!.speciesPercent)} in all.`;
      const oddsCell = el('td', 'enc-odds');
      oddsCell.append(bar, shown);

      const levels = el('td', 'enc-levels');
      levels.append(min, el('span', '', ' to '), max);
      const tools = el('td', 'enc-tools');
      const up = button('Up', () => attempt(null, () => moveEntry(store, zone, i, i - 1)));
      up.disabled = i === 0;
      const down = button('Down', () => attempt(null, () => moveEntry(store, zone, i, i + 1)));
      down.disabled = i === table.entries.length - 1;
      tools.append(up, down, button('Remove', () => attempt(null, () => removeEntry(store, zone, i))));
      const c1 = el('td');
      c1.append(sp);
      const c2 = el('td');
      c2.append(weight);
      row.append(c1, c2, levels, oddsCell, tools);
      body.append(row);
    });
    grid.append(body);

    const actions = el('div', 'enc-actions');
    actions.append(
      button('Add a species', () => attempt(null, () => addEntry(store, zone))),
      button('Delete the table', () => attempt(null, () => { deleteTable(store, zone); state.selected = null; })),
    );
    const jump = mapFocusFor(zone, store.maps);
    if (jump !== null && ctx.open) {
      const open = ctx.open.bind(ctx);
      actions.append(button('Paint this zone in the map workshop', () => open('map', jump), 'Opens the map with the encounters layer in focus'));
    }
    const heading = el('h2');
    heading.append(swatch(zone), `Zone ${zone}`);
    tablePane.replaceChildren(heading, chanceRow, expected, grid, actions, message);
  };

  const renderSide = () => {
    const tables = readTables(store.value);
    const table = tables.find((t) => t.zone === state.selected);
    const children: HTMLElement[] = [el('h2', '', 'Simulate a walk')];
    if (!table) children.push(el('p', 'dim', 'Pick a table to walk through.'));
    else {
      const seedDefault = state.seed ?? encounterSeedOf(String((store.value as { id?: unknown } | null)?.id ?? ''));
      const tiles = el('input');
      tiles.type = 'number';
      tiles.min = '1';
      tiles.max = String(MAX_WALK);
      tiles.value = String(state.tiles);
      tiles.setAttribute('aria-label', 'Tiles to walk');
      const seed = el('input');
      seed.type = 'number';
      seed.step = '1';
      seed.value = String(seedDefault);
      seed.setAttribute('aria-label', 'Seed');
      const tilesLabel = el('label', 'enc-field');
      tilesLabel.append(el('span', '', 'Tiles'), tiles);
      const seedLabel = el('label', 'enc-field');
      seedLabel.append(el('span', '', 'Seed'), seed);
      const run = button('Walk', () => {
        state.tiles = Number(tiles.value);
        state.seed = Number(seed.value);
        try {
          state.walk = { zone: table.zone, table: JSON.stringify(table), result: simulateWalk(table, state.tiles, state.seed) };
          say('');
        } catch (error) {
          say(error instanceof Error ? error.message : String(error));
        }
        render();
      });
      children.push(tilesLabel, seedLabel, run);
      const walk = state.walk;
      if (walk && walk.zone === table.zone && walk.table === JSON.stringify(table)) {
        const r = walk.result;
        children.push(el('p', '', `${r.meetings.length} meetings in ${r.tiles} tiles (${pct(r.rate * 100)} a tile; the table says ${pct(table.chance * 100)}). Same seed, same walk.`));
        const tally = el('table', 'enc-tally');
        const th = el('tr');
        for (const h of ['Species', 'Met', 'Seen', 'Shown']) th.append(el('th', '', h));
        const tallyHead = el('thead');
        tallyHead.append(th);
        tally.append(tallyHead);
        const tb = el('tbody');
        for (const row of r.tally) {
          const tr = el('tr');
          tr.append(el('td', '', row.species), el('td', '', String(row.count)), el('td', '', pct(row.observed)), el('td', '', pct(row.expected)));
          tb.append(tr);
        }
        tally.append(tb);
        children.push(tally);
        children.push(el('p', 'dim', frequenciesMatch(r)
          ? `Every species is within ${WALK_TOLERANCE_POINTS} points of its shown odds.`
          : `A short walk can sit further than ${WALK_TOLERANCE_POINTS} points from the shown odds; lengthen it to see them converge.`));
        const ol = el('ol', 'enc-meetings');
        for (const m of r.meetings.slice(0, LISTED)) ol.append(el('li', '', `tile ${m.tile}: ${m.species}, level ${m.level}`));
        children.push(ol);
        if (r.meetings.length > LISTED) children.push(el('p', 'dim', `The first ${LISTED} meetings are listed; the tally counts all ${r.meetings.length}.`));
      } else if (walk) children.push(el('p', 'dim', 'The table changed since the last walk. Walk again.'));
    }
    const warnings = zoneWarnings(store.value, store.maps);
    const list = el('ul', 'enc-warnings');
    for (const w of warnings) list.append(el('li', '', w.message));
    children.push(el('h2', '', 'Warnings'), warnings.length === 0 ? el('p', 'dim', 'Every painted zone has a table and every table is painted.') : list);
    sidePane.replaceChildren(...children);
  };

  function render() {
    const tables = readTables(store.value);
    if (focusRequest !== undefined) {
      const wanted = parseFocus(focusRequest);
      focusRequest = undefined;
      const row = wanted.index === undefined ? undefined : tables[wanted.index];
      if (row) {
        state.selected = row.zone;
        refocus = ctx.focus ?? null;
      }
    }
    const zones = new Set([...tables.map((t) => t.zone), ...zoneCoverage(store.maps).map((c) => c.zone)]);
    if (state.selected === null || !zones.has(state.selected)) state.selected = tables[0]?.zone ?? [...zones].sort((a, b) => a - b)[0] ?? null;
    renderZones();
    renderTable();
    renderSide();
    if (refocus !== null) root.querySelector<HTMLElement>(`[data-path="${refocus}"]`)?.focus();
    refocus = null;
  }

  render();
  const stop = store.subscribe(render);
  return () => {
    stop();
    root.remove();
  };
}

export const encounters: Workshop = {
  id: 'encounters',
  title: 'Encounters',
  blurb: 'What lives where: tables, odds and a walk.',
  status: 'live',
  mount: mountEncounters,
};
