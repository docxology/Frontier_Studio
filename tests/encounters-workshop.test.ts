// The encounters workshop's model: commands that undo exactly, the odds, coverage and warnings
// from the map files, and the seeded walk against the shown odds. Headless.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readProject } from './support/project.ts';
import { decodeMap } from '../src/content/map.ts';
import { encounterSeedOf } from '../src/sim/encounters.ts';
import { commandsFor } from '../src/studio/commands.ts';
import {
  WALK_TOLERANCE_FROM, addEntry, createTable, deleteTable, frequenciesMatch, mapFocusFor, moveEntry, oddsRows, parseFocus, pathOf,
  readTables, removeEntry, setChance, setEntryLevel, setEntryLevels, setEntrySpecies, setEntryWeight, simulateWalk, suggestZone,
  tilesPerMeeting, zoneCoverage, zoneWarnings,
} from '../src/studio/encounters/model.ts';
import { encounters as workshop } from '../src/studio/encounters/index.ts';
import { parseFocus as parseMapFocus } from '../src/studio/map/model.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { oddsOf } from '../src/world/encounters.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const open = (edit?: (stored: Record<string, any>) => void) => {
  const { stored, maps } = readProject();
  const copy = structuredClone(stored);
  edit?.(copy);
  return createProjectStore(copy, generatorNames(), structuredClone(maps));
};
const snapshot = (store: ReturnType<typeof open>) => JSON.stringify(store.value);

/** Run an edit, check it changed the project and stayed valid, then that undo restores it exactly and redo repeats it. */
function undoesExactly(store: ReturnType<typeof open>, edit: () => void, stillValid = true) {
  const before = snapshot(store);
  edit();
  const after = snapshot(store);
  assert.notEqual(after, before, 'the edit changed nothing');
  if (stillValid) assert.equal(store.valid, true, JSON.stringify(store.problems));
  const stack = commandsFor(store);
  assert.equal(stack.undo(), true);
  assert.equal(snapshot(store), before, 'undo did not restore the project');
  assert.equal(stack.redo(), true);
  assert.equal(snapshot(store), after, 'redo did not repeat the edit');
  assert.equal(stack.undo(), true);
  assert.equal(snapshot(store), before);
}

test('the workshop is live in the registry', () => {
  assert.equal(workshop.status, 'live');
  assert.ok(WORKSHOPS.includes(workshop));
  const ids = WORKSHOPS.map((w) => w.id);
  assert.deepEqual(ids, [...new Set(ids)]);
});

test('every edit undoes exactly on the starter', () => {
  const store = open();
  assert.equal(store.valid, true);
  undoesExactly(store, () => assert.equal(createTable(store, 9), 9));
  undoesExactly(store, () => deleteTable(store, 2));
  undoesExactly(store, () => setChance(store, 1, 0.25));
  undoesExactly(store, () => addEntry(store, 1));
  undoesExactly(store, () => addEntry(store, 1, 'cindrel'));
  undoesExactly(store, () => removeEntry(store, 1, 0));
  undoesExactly(store, () => moveEntry(store, 1, 0, 2));
  undoesExactly(store, () => setEntrySpecies(store, 1, 0, 'cindrel'));
  undoesExactly(store, () => setEntryWeight(store, 1, 0, 40));
  undoesExactly(store, () => setEntryLevels(store, 1, 0, 3, 9));
  undoesExactly(store, () => setEntryLevel(store, 1, 0, 'max', 12));
  undoesExactly(store, () => setEntryLevel(store, 1, 0, 'min', 4));
});

test('a reorder is one undo step and keeps the entries', () => {
  const store = open();
  const before = readTables(store.value)[0]!.entries.map((e) => e.species);
  moveEntry(store, 1, 0, 2);
  assert.deepEqual(readTables(store.value)[0]!.entries.map((e) => e.species), [before[1], before[2], before[0]]);
  assert.equal(commandsFor(store).undoLabel, 'Move entry 1 of zone 1 to position 3');
  commandsFor(store).undo();
  assert.deepEqual(readTables(store.value)[0]!.entries.map((e) => e.species), before);
  assert.equal(commandsFor(store).canUndo, false);
});

test('a project with no encounters list gets one, and undo takes it away again', () => {
  const store = open((s) => { delete s.encounters; delete s.start; });
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  const before = snapshot(store);
  createTable(store);
  assert.equal(readTables(store.value).length, 1);
  assert.equal(store.valid, true, JSON.stringify(store.problems));
  commandsFor(store).undo();
  assert.equal(snapshot(store), before);
  assert.equal(Object.hasOwn(store.value as object, 'encounters'), false);
});

test('refusals are sentences and change nothing', () => {
  const store = open();
  const before = snapshot(store);
  assert.throws(() => setEntryLevels(store, 1, 0, 8, 3), /backwards/);
  assert.throws(() => setEntryLevel(store, 1, 0, 'min', 9), /Raise the highest level first/);
  assert.throws(() => setEntryLevel(store, 1, 0, 'max', 1), /Lower the lowest level first/);
  assert.throws(() => setEntryLevels(store, 1, 0, 0, 3), /from 1 to 50/);
  assert.throws(() => setEntryLevels(store, 1, 0, 2, 51), /from 1 to 50/);
  assert.throws(() => setEntryLevels(store, 1, 0, 2.5, 4), /whole number/);
  assert.throws(() => setEntryWeight(store, 1, 0, 0), /from 1 to 1000/);
  assert.throws(() => setEntryWeight(store, 1, 0, 1001), /from 1 to 1000/);
  assert.throws(() => setChance(store, 1, 1.5), /from 0 to 1/);
  assert.throws(() => setChance(store, 1, Number.NaN), /from 0 to 1/);
  assert.throws(() => setEntrySpecies(store, 1, 0, 'nobody'), /no species 'nobody'/);
  assert.throws(() => createTable(store, 1), /already has a table/);
  assert.throws(() => createTable(store, 0), /from 1 to 255/);
  assert.throws(() => createTable(store, 256), /from 1 to 255/);
  assert.throws(() => deleteTable(store, 77), /no encounter table for zone 77/);
  assert.throws(() => setEntryWeight(store, 1, 9, 5), /no entry 9/);
  assert.throws(() => moveEntry(store, 1, 0, 9), /no entry 9/);
  assert.equal(snapshot(store), before);
  assert.equal(commandsFor(store).canUndo, false);
  // The last entry stays.
  const one = open((s) => { s.encounters = [{ zone: 1, chance: 0.1, entries: [s.encounters[0].entries[0]] }]; });
  assert.throws(() => removeEntry(one, 1, 0), /at least one species/);
});

test('a project with no species cannot take a table', () => {
  const store = open();
  const bare = createProjectStore({ ...(store.value as object), species: [], encounters: [] }, generatorNames(), store.maps);
  assert.throws(() => createTable(bare, 4), /needs a species/);
});

test('the odds shown are the odds the game rolls', () => {
  const store = open();
  for (const table of readTables(store.value)) {
    const rows = oddsRows(table);
    const real = oddsOf(table);
    assert.equal(rows.length, table.entries.length);
    table.entries.forEach((e, i) => {
      assert.ok(Math.abs(rows[i]!.speciesPercent - real.get(e.species)! * 100) < 1e-9);
      assert.ok(Math.abs(rows[i]!.percent - (e.weight / table.entries.reduce((n, x) => n + x.weight, 0)) * 100) < 1e-9);
    });
    assert.ok(Math.abs(rows.reduce((n, r) => n + r.percent, 0) - 100) < 1e-9);
  }
  // 6:3:1 reads 60, 30, 10.
  assert.deepEqual(oddsRows(readTables(store.value)[0]!).map((r) => Math.round(r.percent)), [60, 30, 10]);
  // A species listed twice is summed by oddsOf; each entry shows its own share.
  const twice = { zone: 1, chance: 0.5, entries: [
    { species: 'a', weight: 1, level: { min: 1, max: 1 } }, { species: 'b', weight: 2, level: { min: 1, max: 1 } }, { species: 'a', weight: 1, level: { min: 1, max: 1 } },
  ] };
  const rows = oddsRows(twice);
  assert.deepEqual(rows.map((r) => r.percent), [25, 50, 25]);
  assert.deepEqual(rows.map((r) => r.speciesPercent), [50, 50, 50]);
  assert.deepEqual(oddsRows({ zone: 1, chance: 0, entries: [] }), []);
});

test('tiles per meeting is one over the chance', () => {
  assert.equal(tilesPerMeeting(0.12), 1 / 0.12);
  assert.equal(tilesPerMeeting(0.5), 2);
  assert.equal(tilesPerMeeting(0), null);
});

test('coverage matches a brute-force count of the starter maps', () => {
  const { maps, stored } = readProject();
  const brute = new Map<number, Map<string, number>>();
  for (const name of Object.keys(maps)) {
    for (const z of decodeMap(maps[name]).encounters) if (z !== 0) brute.set(z, new Map(brute.get(z) ?? []).set(name, (brute.get(z)?.get(name) ?? 0) + 1));
  }
  assert.ok(brute.size >= 3, 'the starter should paint at least its three zones');
  const coverage = zoneCoverage(maps);
  assert.deepEqual(coverage.map((c) => c.zone), [...brute.keys()].sort((a, b) => a - b));
  for (const c of coverage) {
    const per = brute.get(c.zone)!;
    assert.equal(c.total, [...per.values()].reduce((n, v) => n + v, 0));
    assert.deepEqual(new Map(c.maps.map((m) => [m.map, m.tiles])), per);
  }
  // The starter is consistent: nothing to warn about.
  assert.deepEqual(zoneWarnings(stored, maps), []);
});

test('coverage sums over several maps and skips what cannot be read', () => {
  const { maps } = readProject();
  const meadow = maps.meadow as { layers: { encounters: string[] } };
  const twin = structuredClone(meadow);
  const broken = { ...structuredClone(meadow), layers: { ...structuredClone(meadow).layers, encounters: ['not a row', ...meadow.layers.encounters.slice(1)] } };
  const some = zoneCoverage({ meadow: maps.meadow, twin });
  const one = zoneCoverage({ meadow: maps.meadow });
  assert.deepEqual(some.map((c) => c.total), one.map((c) => c.total * 2));
  assert.equal(some[0]!.maps.length, 2);
  const skipped = zoneCoverage({ broken, junk: 5 });
  assert.ok(skipped.every((c, i) => c.total <= one[i]!.total));
  assert.deepEqual(zoneCoverage({}), []);
});

test('warnings name a painted zone with no table and a table painted nowhere', () => {
  const store = open();
  const maps = store.maps;
  const painted = zoneCoverage(maps).map((c) => c.zone);
  // Take away the table of the lowest painted zone: it is painted with no table.
  deleteTable(store, painted[0]!);
  let warnings = zoneWarnings(store.value, maps);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0]!.kind, 'untabled');
  assert.equal(warnings[0]!.zone, painted[0]);
  assert.match(warnings[0]!.message, /has no table, so nothing is met there/);
  assert.match(warnings[0]!.message, /meadow/);
  // The suggestion is exactly that zone.
  assert.equal(suggestZone(store.value, maps), painted[0]);
  assert.equal(createTable(store), painted[0]);
  assert.deepEqual(zoneWarnings(store.value, maps), []);
  // A table for a zone no map paints.
  createTable(store, 200);
  warnings = zoneWarnings(store.value, maps);
  assert.deepEqual(warnings.map((w) => [w.kind, w.zone]), [['unpainted', 200]]);
  assert.match(warnings[0]!.message, /painted on no map/);
});

test('the suggested zone is the lowest painted one without a table, else the lowest unused id', () => {
  const store = open();
  assert.equal(suggestZone(store.value, store.maps), 8, 'zones 1 to 7 all have tables');
  const full = { ...(store.value as object), encounters: Array.from({ length: 255 }, (_, i) => ({ zone: i + 1, chance: 0, entries: [] })) };
  assert.throws(() => suggestZone(full, {}), /already have a table/);
});

test('the jump to the map workshop is a path the map workshop reads', () => {
  const { maps } = readProject();
  const path = mapFocusFor(2, maps);
  assert.equal(path, 'maps/meadow.json#layers.encounters');
  assert.deepEqual(parseMapFocus(path!), { map: 'meadow', layer: 'encounters' });
  assert.equal(mapFocusFor(99, maps), 'maps/meadow.json#layers.encounters');
  assert.equal(mapFocusFor(1, {}), null);
});

test('a walk is deterministic for a seed and differs between seeds', () => {
  const table = readTables(open().value)[0]!;
  const a = simulateWalk(table, 5000, 12345);
  const b = simulateWalk(table, 5000, 12345);
  assert.deepEqual(a, b);
  const c = simulateWalk(table, 5000, 12346);
  assert.notDeepEqual(a.meetings, c.meetings);
  assert.ok(a.meetings.every((m) => m.tile >= 1 && m.tile <= 5000));
  assert.ok(a.meetings.every((m, i) => i === 0 || m.tile > a.meetings[i - 1]!.tile));
  for (const m of a.meetings) {
    const entry = table.entries.find((e) => e.species === m.species)!;
    assert.ok(m.level >= entry.level.min && m.level <= entry.level.max);
  }
  assert.equal(a.tally.reduce((n, r) => n + r.count, 0), a.meetings.length);
  assert.deepEqual(a.tally.map((r) => r.species), table.entries.map((e) => e.species));
  // A walk with the starter's own seed is a prefix of a longer one: it is the same stream.
  const seed = encounterSeedOf('starter');
  const short = simulateWalk(table, 1000, seed);
  const long = simulateWalk(table, 3000, seed);
  assert.deepEqual(long.meetings.filter((m) => m.tile <= 1000), short.meetings);
});

test('the simulated frequencies match the shown odds over a long walk', () => {
  const store = open();
  for (const table of readTables(store.value)) {
    const result = simulateWalk(table, 200_000, encounterSeedOf('starter') + table.zone);
    assert.ok(result.tiles >= WALK_TOLERANCE_FROM);
    assert.ok(frequenciesMatch(result), JSON.stringify(result.tally));
    const rows = oddsRows(table);
    for (const row of result.tally) {
      const index = table.entries.findIndex((e) => e.species === row.species);
      assert.ok(Math.abs(row.observed - rows[index]!.speciesPercent) <= 1.5, `${row.species}: ${row.observed} against ${rows[index]!.speciesPercent}`);
      assert.equal(row.expected, rows[index]!.speciesPercent);
    }
    // And the meeting rate matches the chance the table states.
    assert.ok(Math.abs(result.rate - table.chance) < 0.005, `rate ${result.rate} against chance ${table.chance}`);
  }
});

test('a walk of edge cases', () => {
  const table = readTables(open().value)[0]!;
  assert.equal(simulateWalk({ ...table, chance: 0 }, 1000, 1).meetings.length, 0);
  assert.equal(simulateWalk({ ...table, chance: 0 }, 1000, 1).tally.every((r) => r.observed === 0), true);
  assert.equal(simulateWalk({ ...table, chance: 1 }, 100, 1).meetings.length, 100);
  assert.equal(simulateWalk({ ...table, entries: [] }, 100, 1).meetings.length, 0);
  assert.throws(() => simulateWalk(table, 0, 1), /walk length/);
  assert.throws(() => simulateWalk(table, 2_000_000, 1), /walk length/);
  assert.throws(() => simulateWalk(table, 10, 1.5), /seed/);
  assert.equal(frequenciesMatch(simulateWalk({ ...table, chance: 0 }, 10, 1)), false);
});

test('focus paths select the table, entry and field', () => {
  assert.deepEqual(parseFocus('encounters[1].entries[0].weight'), { index: 1, entry: 0, field: 'weight' });
  assert.deepEqual(parseFocus('encounters[0].chance'), { index: 0, field: 'chance' });
  assert.deepEqual(parseFocus('encounters[2].entries[1].level.max'), { index: 2, entry: 1, field: 'max' });
  assert.deepEqual(parseFocus('encounters[2].entries[1].level.min'), { index: 2, entry: 1, field: 'min' });
  assert.deepEqual(parseFocus('encounters[2].entries[1].species'), { index: 2, entry: 1, field: 'species' });
  assert.deepEqual(parseFocus('encounters[2].entries[1]'), { index: 2, entry: 1 });
  assert.deepEqual(parseFocus('encounters[3]'), { index: 3 });
  assert.deepEqual(parseFocus('encounters[3].zone'), { index: 3 });
  assert.deepEqual(parseFocus('moves[0]'), {});
  assert.deepEqual(parseFocus(undefined), {});
  // Every path the page writes into data-path is one the parser reads back.
  assert.deepEqual(parseFocus(pathOf(1, 0, 'weight')), { index: 1, entry: 0, field: 'weight' });
  assert.deepEqual(parseFocus(pathOf(1, undefined, 'chance')), { index: 1, field: 'chance' });
  assert.deepEqual(parseFocus(pathOf(1, 2, 'max')), { index: 1, entry: 2, field: 'max' });
});
