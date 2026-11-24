// The encounters workshop's model: every edit to a project's encounter tables as commands on
// the shared stack, the odds a table shows, the coverage of each zone on the map files, the
// warnings, and a seeded walk that rolls with the game's own `rollEncounter`. Headless on
// purpose (no browser globals), so tests drive it in Node. A refused edit throws a sentence.

import { parseRow } from '../../content/map.ts';
import { oddsOf, rollEncounter, type EncounterTable } from '../../world/encounters.ts';
import { type Path, commandsFor, getAt, insertItemCommand, removeItemCommand, setValueCommand } from '../commands.ts';
import type { ProjectStore } from '../store.ts';

export const MAX_ZONE = 255;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 50;
export const MAX_WEIGHT = 1000;
/** The most tiles one simulated walk may cover. */
export const MAX_WALK = 1_000_000;
/** How far, in percentage points, a long walk's observed share may sit from the shown odds. */
export const WALK_TOLERANCE_POINTS = 1.5;
/** The walk length from which the tolerance is promised: a short walk is mostly luck. */
export const WALK_TOLERANCE_FROM = 100_000;

export interface EntryRow {
  readonly species: string;
  readonly weight: number;
  readonly level: { readonly min: number; readonly max: number };
}

export interface TableRow {
  readonly zone: number;
  readonly chance: number;
  readonly entries: readonly EntryRow[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** The tables of a project value, tolerating a project that is not valid. */
export function readTables(value: unknown): TableRow[] {
  if (!isRecord(value)) return [];
  return list(value.encounters).filter(isRecord).map((t) => ({
    zone: num(t.zone, 0),
    chance: num(t.chance, 0),
    entries: list(t.entries).filter(isRecord).map((e) => {
      const level = isRecord(e.level) ? e.level : {};
      return { species: String(e.species ?? ''), weight: num(e.weight, 0), level: { min: num(level.min, MIN_LEVEL), max: num(level.max, MIN_LEVEL) } };
    }),
  }));
}

/** The species ids and names the project has, in order. */
export function readSpecies(value: unknown): { id: string; name: string }[] {
  if (!isRecord(value)) return [];
  return list(value.species).filter(isRecord).map((s) => ({ id: String(s.id ?? ''), name: String(s.name ?? s.id ?? '') }));
}

const tableIndex = (value: unknown, zone: number): number => {
  const at = readTables(value).findIndex((t) => t.zone === zone);
  if (at < 0) throw new Error(`There is no encounter table for zone ${zone}.`);
  return at;
};

// Coverage -----------------------------------------------------------------------------

export interface ZoneCoverage {
  readonly zone: number;
  /** Tiles painted with the zone on each map file that paints it, by map name. */
  readonly maps: readonly { readonly map: string; readonly tiles: number }[];
  readonly total: number;
}

/**
 * How many tiles each zone covers on each map file. A row that cannot be read is skipped,
 * so a broken file never hides the others. Zone 0 (none) is not a zone and is left out.
 */
export function zoneCoverage(maps: Readonly<Record<string, unknown>>): ZoneCoverage[] {
  const byZone = new Map<number, { map: string; tiles: number }[]>();
  for (const [name, file] of Object.entries(maps)) {
    if (!isRecord(file) || !isRecord(file.layers) || typeof file.width !== 'number') continue;
    const counts = new Map<number, number>();
    for (const row of list(file.layers.encounters)) {
      const cells = parseRow(row, file.width);
      if (typeof cells === 'string') continue;
      for (const z of cells) if (z !== 0) counts.set(z, (counts.get(z) ?? 0) + 1);
    }
    for (const [zone, tiles] of counts) {
      const rows = byZone.get(zone) ?? [];
      rows.push({ map: name, tiles });
      byZone.set(zone, rows);
    }
  }
  return [...byZone.entries()].sort((a, b) => a[0] - b[0]).map(([zone, rows]) => ({ zone, maps: rows, total: rows.reduce((n, r) => n + r.tiles, 0) }));
}

export interface ZoneWarning {
  readonly kind: 'untabled' | 'unpainted';
  readonly zone: number;
  readonly message: string;
}

/** Zones painted with no table (nothing is met there) and tables for zones painted nowhere (they can never be met). */
export function zoneWarnings(value: unknown, maps: Readonly<Record<string, unknown>>): ZoneWarning[] {
  const tables = readTables(value);
  const coverage = zoneCoverage(maps);
  const warnings: ZoneWarning[] = [];
  for (const c of coverage) {
    if (tables.some((t) => t.zone === c.zone)) continue;
    const where = c.maps.map((m) => `${m.map} (${m.tiles})`).join(', ');
    warnings.push({ kind: 'untabled', zone: c.zone, message: `Zone ${c.zone} is painted on ${c.total} ${c.total === 1 ? 'tile' : 'tiles'} of ${where} but has no table, so nothing is met there.` });
  }
  for (const t of tables) {
    if (coverage.some((c) => c.zone === t.zone)) continue;
    warnings.push({ kind: 'unpainted', zone: t.zone, message: `Zone ${t.zone} has a table but is painted on no map, so it can never be met.` });
  }
  return warnings.sort((a, b) => a.zone - b.zone || a.kind.localeCompare(b.kind));
}

/** The zone a new table should take: the lowest painted zone with no table, else the lowest unused id. */
export function suggestZone(value: unknown, maps: Readonly<Record<string, unknown>>): number {
  const taken = new Set(readTables(value).map((t) => t.zone));
  const painted = zoneCoverage(maps).find((c) => !taken.has(c.zone));
  if (painted) return painted.zone;
  for (let z = 1; z <= MAX_ZONE; z++) if (!taken.has(z)) return z;
  throw new Error(`All ${MAX_ZONE} zone ids already have a table.`);
}

/** A map workshop focus path that shows the encounters layer, on a map that paints the zone (else the first map). */
export function mapFocusFor(zone: number, maps: Readonly<Record<string, unknown>>): string | null {
  const painted = zoneCoverage(maps).find((c) => c.zone === zone)?.maps[0]?.map;
  const name = painted ?? Object.keys(maps)[0];
  return name === undefined ? null : `maps/${name}.json#layers.encounters`;
}

/** A colour for a zone's swatch: distinct neighbours, the same every time. */
export function zoneColour(zone: number): string {
  return `hsl(${(zone * 137) % 360} 62% 52%)`;
}

// Odds ---------------------------------------------------------------------------------

export interface OddsRow {
  /** This entry's share of the table, in percent. */
  readonly percent: number;
  /** The species' share of the table (the entry's, plus any other entry of the same species), in percent: `oddsOf` exactly. */
  readonly speciesPercent: number;
}

/** The odds each entry shows, from `oddsOf`, so what the studio shows is what the game rolls. */
export function oddsRows(table: { readonly zone: number; readonly chance: number; readonly entries: readonly EntryRow[] }): OddsRow[] {
  if (table.entries.length === 0) return [];
  const odds = oddsOf(table);
  const weightOf = new Map<string, number>();
  for (const e of table.entries) weightOf.set(e.species, (weightOf.get(e.species) ?? 0) + e.weight);
  return table.entries.map((e) => {
    const speciesShare = odds.get(e.species) ?? 0;
    const sameWeight = weightOf.get(e.species)!;
    const own = sameWeight > 0 ? speciesShare * (e.weight / sameWeight) : 0;
    return { percent: own * 100, speciesPercent: speciesShare * 100 };
  });
}

/** The tiles walked, on average, for each meeting (1 over the chance); null when nothing is ever met. */
export const tilesPerMeeting = (chance: number): number | null => (chance > 0 && Number.isFinite(chance) ? 1 / chance : null);

// Edits --------------------------------------------------------------------------------

const wholeIn = (what: string, v: number, lo: number, hi: number) => {
  if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`${what} must be a whole number from ${lo} to ${hi}, not ${String(v)}.`);
};

const speciesFor = (value: unknown, id: string) => {
  if (!readSpecies(value).some((s) => s.id === id)) throw new Error(`There is no species '${id}' in this project.`);
};

const entryPath = (at: number, i: number): Path => ['encounters', at, 'entries', i];

const entryIndex = (value: unknown, at: number, i: number): number => {
  const count = readTables(value)[at]!.entries.length;
  if (!Number.isInteger(i) || i < 0 || i >= count) throw new Error(`Zone ${readTables(value)[at]!.zone} has ${count} entries; there is no entry ${String(i)}.`);
  return i;
};

/** Add a table for a zone (default: the suggested one) holding one entry of the first species. Returns the zone. */
export function createTable(store: ProjectStore, zone?: number): number {
  const chosen = zone ?? suggestZone(store.value, store.maps);
  wholeIn('A zone id', chosen, 1, MAX_ZONE);
  if (readTables(store.value).some((t) => t.zone === chosen)) throw new Error(`Zone ${chosen} already has a table.`);
  const first = readSpecies(store.value)[0];
  if (!first) throw new Error('A table needs a species to meet, and this project has none yet. Add one in the creatures workshop first.');
  const table = { zone: chosen, chance: 0.1, entries: [{ species: first.id, weight: 1, level: { min: 2, max: 5 } }] };
  const stack = commandsFor(store);
  if (Array.isArray((store.value as { encounters?: unknown }).encounters)) stack.run(insertItemCommand(`Add the table for zone ${chosen}`, ['encounters'], table));
  else stack.run(setValueCommand(`Add the table for zone ${chosen}`, ['encounters'], [table]));
  return chosen;
}

/** Delete the table of a zone. */
export function deleteTable(store: ProjectStore, zone: number): void {
  const at = tableIndex(store.value, zone);
  commandsFor(store).run(removeItemCommand(`Delete the table for zone ${zone}`, ['encounters'], at));
}

/** Set the chance, 0 to 1, of meeting something on each tile entered. */
export function setChance(store: ProjectStore, zone: number, chance: number): void {
  if (!Number.isFinite(chance) || chance < 0 || chance > 1) throw new Error(`The chance must be from 0 to 1 (0.12 is twelve in a hundred), not ${String(chance)}.`);
  const at = tableIndex(store.value, zone);
  commandsFor(store).run(setValueCommand(`Set the chance of zone ${zone} to ${chance}`, ['encounters', at, 'chance'], chance));
}

/** Add an entry at the end. With no species given: the first one the table does not list yet (else the first). */
export function addEntry(store: ProjectStore, zone: number, species?: string): void {
  const at = tableIndex(store.value, zone);
  const all = readSpecies(store.value);
  if (all.length === 0) throw new Error('This project has no species to add.');
  const used = new Set(readTables(store.value)[at]!.entries.map((e) => e.species));
  const chosen = species ?? (all.find((s) => !used.has(s.id)) ?? all[0]!).id;
  speciesFor(store.value, chosen);
  commandsFor(store).run(insertItemCommand(`Add ${chosen} to zone ${zone}`, ['encounters', at, 'entries'], { species: chosen, weight: 1, level: { min: 2, max: 5 } }));
}

/** Remove an entry. The last one stays: a table needs at least one species, and a whole table is deleted instead. */
export function removeEntry(store: ProjectStore, zone: number, index: number): void {
  const at = tableIndex(store.value, zone);
  entryIndex(store.value, at, index);
  if (readTables(store.value)[at]!.entries.length === 1) throw new Error(`Zone ${zone}'s only entry cannot be removed: a table needs at least one species. Delete the table instead.`);
  commandsFor(store).run(removeItemCommand(`Remove entry ${index + 1} from zone ${zone}`, ['encounters', at, 'entries'], index));
}

/** Move an entry to another position in its table, as one undo step. */
export function moveEntry(store: ProjectStore, zone: number, from: number, to: number): void {
  const at = tableIndex(store.value, zone);
  entryIndex(store.value, at, from);
  entryIndex(store.value, at, to);
  if (from === to) return;
  const entry = getAt(store.value, entryPath(at, from));
  const stack = commandsFor(store);
  stack.group(`Move entry ${from + 1} of zone ${zone} to position ${to + 1}`, () => {
    stack.run(removeItemCommand('Take the entry out', ['encounters', at, 'entries'], from));
    stack.run(insertItemCommand('Put the entry back', ['encounters', at, 'entries'], entry, to));
  });
}

export function setEntrySpecies(store: ProjectStore, zone: number, index: number, species: string): void {
  const at = tableIndex(store.value, zone);
  entryIndex(store.value, at, index);
  speciesFor(store.value, species);
  commandsFor(store).run(setValueCommand(`Set entry ${index + 1} of zone ${zone} to ${species}`, [...entryPath(at, index), 'species'], species));
}

export function setEntryWeight(store: ProjectStore, zone: number, index: number, weight: number): void {
  wholeIn('A weight', weight, 1, MAX_WEIGHT);
  const at = tableIndex(store.value, zone);
  entryIndex(store.value, at, index);
  commandsFor(store).run(setValueCommand(`Set the weight of entry ${index + 1} of zone ${zone} to ${weight}`, [...entryPath(at, index), 'weight'], weight));
}

/** Set an entry's inclusive level range. An inverted range (minimum above maximum) is refused with a sentence. */
export function setEntryLevels(store: ProjectStore, zone: number, index: number, min: number, max: number): void {
  wholeIn('A level', min, MIN_LEVEL, MAX_LEVEL);
  wholeIn('A level', max, MIN_LEVEL, MAX_LEVEL);
  if (min > max) throw new Error(`The levels run from ${min} to ${max}, which is backwards: the lowest level cannot be above the highest.`);
  const at = tableIndex(store.value, zone);
  entryIndex(store.value, at, index);
  commandsFor(store).run(setValueCommand(`Set the levels of entry ${index + 1} of zone ${zone} to ${min} to ${max}`, [...entryPath(at, index), 'level'], { min, max }));
}

/** Change one end of an entry's level range, keeping the other. */
export function setEntryLevel(store: ProjectStore, zone: number, index: number, end: 'min' | 'max', value: number): void {
  const at = tableIndex(store.value, zone);
  entryIndex(store.value, at, index);
  const level = readTables(store.value)[at]!.entries[index]!.level;
  if (end === 'min' && Number.isInteger(value) && value > level.max) throw new Error(`The lowest level ${value} would be above the highest, ${level.max}. Raise the highest level first.`);
  if (end === 'max' && Number.isInteger(value) && value < level.min) throw new Error(`The highest level ${value} would be below the lowest, ${level.min}. Lower the lowest level first.`);
  setEntryLevels(store, zone, index, end === 'min' ? value : level.min, end === 'max' ? value : level.max);
}

// The seeded walk ----------------------------------------------------------------------

export interface Meeting {
  /** Which tile of the walk it happened on, counting from 1. */
  readonly tile: number;
  readonly species: string;
  readonly level: number;
}

export interface TallyRow {
  readonly species: string;
  readonly count: number;
  /** The share of all meetings, in percent. */
  readonly observed: number;
  /** The shown odds of the species, in percent. */
  readonly expected: number;
}

export interface WalkResult {
  readonly tiles: number;
  readonly seed: number;
  readonly meetings: readonly Meeting[];
  /** One row per species in the table, in table order. */
  readonly tally: readonly TallyRow[];
  /** Meetings per tile, as a fraction. */
  readonly rate: number;
}

/** Walk `tiles` tiles of the table's zone and roll once per tile with the game's own roll, from a seeded generator state. */
export function simulateWalk(table: EncounterTable, tiles: number, seed: number): WalkResult {
  wholeIn('The walk length', tiles, 1, MAX_WALK);
  if (!Number.isInteger(seed)) throw new Error(`The seed must be a whole number, not ${String(seed)}.`);
  const meetings: Meeting[] = [];
  let state = seed >>> 0;
  for (let tile = 1; tile <= tiles; tile++) {
    const rolled = rollEncounter(table, state);
    state = rolled.rngState;
    if (rolled.result) meetings.push({ tile, species: rolled.result.species, level: rolled.result.level });
  }
  const odds = table.entries.length > 0 ? oddsOf(table) : new Map<string, number>();
  const counts = new Map<string, number>();
  for (const m of meetings) counts.set(m.species, (counts.get(m.species) ?? 0) + 1);
  const tally = [...odds.keys()].map((species) => ({
    species,
    count: counts.get(species) ?? 0,
    observed: meetings.length === 0 ? 0 : ((counts.get(species) ?? 0) / meetings.length) * 100,
    expected: odds.get(species)! * 100,
  }));
  return { tiles, seed: seed >>> 0, meetings, tally, rate: meetings.length / tiles };
}

/** Whether every species' observed share is within `points` percentage points of the shown odds. */
export const frequenciesMatch = (result: WalkResult, points = WALK_TOLERANCE_POINTS): boolean =>
  result.meetings.length > 0 && result.tally.every((r) => Math.abs(r.observed - r.expected) <= points);

// Focus --------------------------------------------------------------------------------

export interface Focus {
  /** Position in the project's `encounters` list. */
  readonly index?: number;
  readonly entry?: number;
  readonly field?: 'chance' | 'species' | 'weight' | 'min' | 'max';
}

/** Read a validation path (`encounters[1].entries[0].weight`, `encounters[0].chance`, `encounters[2].entries[1].level.max`). Anything else gives an empty focus. */
export function parseFocus(path: string | undefined): Focus {
  if (!path) return {};
  const table = /^encounters\[(\d+)\](.*)$/.exec(path);
  if (!table) return {};
  const index = Number(table[1]);
  const rest = table[2]!;
  if (rest === '.chance') return { index, field: 'chance' };
  const entry = /^\.entries\[(\d+)\](.*)$/.exec(rest);
  if (!entry) return { index };
  const at = Number(entry[1]);
  const tail = entry[2]!;
  if (tail === '.species') return { index, entry: at, field: 'species' };
  if (tail === '.weight') return { index, entry: at, field: 'weight' };
  if (tail === '.level.min') return { index, entry: at, field: 'min' };
  if (tail === '.level.max') return { index, entry: at, field: 'max' };
  return { index, entry: at };
}

/** The validation path of a field of the table at `index` (what `data-path` carries in the page). */
export function pathOf(index: number, entry?: number, field?: Focus['field']): string {
  if (entry === undefined) return field === 'chance' ? `encounters[${index}].chance` : `encounters[${index}]`;
  const base = `encounters[${index}].entries[${entry}]`;
  if (field === 'min' || field === 'max') return `${base}.level.${field}`;
  return field ? `${base}.${field}` : base;
}
