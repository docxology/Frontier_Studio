// The creature workshop's model and placeholder picture, headless.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coreStarter, readProject } from './support/project.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawSprite } from '../src/render/sprite.ts';
import { derivedStats } from '../src/rules/creature.ts';
import { effectiveness } from '../src/rules/elements.ts';
import { commandsFor } from '../src/studio/commands.ts';
import {
  addLearnsetRow, createSpecies, deleteSpecies, duplicateSpecies, findReferences, nearestHue, parseFocus, readMoves, readRoster,
  removeLearnsetRow, renameSpecies, setHue, setLearnsetRow, setStartingMoves, setStat, setYield, speciesIdFor, statTable, wheelPlacements, wheelPoint,
} from '../src/studio/creatures/model.ts';
import { PREVIEW_KNOWLEDGE } from '../src/studio/creatures/index.ts';
import { placeholderSprite } from '../src/studio/creatures/placeholder.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const open = () => {
  // The starter's hand-made core without what refers to its species (encounter tables, the starting party), so they can be deleted here.
  const { stored: { encounters: _encounters, start: _start, ...stored }, maps } = coreStarter();
  return createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
};
const ids = (store: ReturnType<typeof open>) => readRoster(store.value).map(s => s.id);

/** Run an edit that must be accepted, on the store's command stack. */
function run(store: ReturnType<typeof open>, edit: ReturnType<typeof createSpecies>) {
  assert.equal(edit.ok, true, edit.ok ? '' : edit.reason);
  if (edit.ok) commandsFor(store).run(edit.command);
  return edit;
}

test('the Creatures workshop is live in the registry', () => {
  const w = WORKSHOPS.find(x => x.id === 'creatures');
  assert.equal(w?.status, 'live');
  assert.equal(w?.backlog, undefined);
});

test('the roster is read in order, with defaults for what the project leaves out', () => {
  const store = open();
  const roster = readRoster(store.value);
  assert.deepEqual(roster.map(s => s.id), ['mistling', 'fernwick', 'brookit', 'cindrel', 'canopant']);
  assert.equal(roster[0]!.hue, null);
  assert.equal(roster[1]!.hue, 128);
  assert.equal(roster[1]!.index, 1);
  assert.equal(readRoster({ species: [{ id: 'x', name: 'X', stats: {}, moves: [] }] })[0]!.yieldWeight, 40);
  assert.deepEqual(readRoster({}), []);
  assert.deepEqual(readRoster(null), []);
  assert.ok(readMoves(store.value).some(m => m.id === 'nudge'));
});

test('ids come from names: lowercase, unique, starting with a letter', () => {
  assert.equal(speciesIdFor('Frond Hopper', []), 'frond-hopper');
  assert.equal(speciesIdFor('Ünï Cörn!', []), 'uni-corn');
  assert.equal(speciesIdFor('9 Lives', []), 'species-9-lives');
  assert.equal(speciesIdFor('!!!', []), 'species');
  assert.equal(speciesIdFor('Fernwick', ['fernwick']), 'fernwick-2');
  assert.equal(speciesIdFor('Fernwick', ['fernwick', 'fernwick-2']), 'fernwick-3');
});

test('a created species is valid, has a unique id, and undo removes it again', () => {
  const store = open();
  const before = store.serialise();
  const made = run(store, createSpecies(store.value, 'Fernwick'));
  assert.equal(made.ok && made.id, 'fernwick-2');
  assert.deepEqual(store.problems, []);
  assert.equal(readRoster(store.value).at(-1)!.name, 'Fernwick');
  assert.deepEqual(readRoster(store.value).at(-1)!.moves, ['nudge']);
  assert.equal(commandsFor(store).undo(), true);
  assert.equal(store.serialise(), before);
});

test('creating needs a name and at least one move in the project', () => {
  const store = open();
  const blank = createSpecies(store.value, '   ');
  assert.equal(blank.ok, false);
  const noMoves = createSpecies({ species: [], moves: [] }, 'Lonely');
  assert.equal(noMoves.ok, false);
  assert.match(noMoves.ok ? '' : noMoves.reason, /at least one move/);
  assert.equal(createSpecies({}, 'X').ok, false);
});

test('a duplicate sits after the original, keeps its learnset, and gets its own id and name', () => {
  const store = open();
  const made = run(store, duplicateSpecies(store.value, 'fernwick'));
  assert.equal(made.ok && made.id, 'fernwick-copy');
  assert.deepEqual(store.problems, []);
  assert.deepEqual(ids(store), ['mistling', 'fernwick', 'fernwick-copy', 'brookit', 'cindrel', 'canopant']);
  const roster = readRoster(store.value);
  assert.equal(roster[2]!.name, 'Fernwick copy');
  assert.deepEqual(roster[2]!.learnset, roster[1]!.learnset);
  const again = run(store, duplicateSpecies(store.value, 'fernwick'));
  assert.equal(again.ok && again.id, 'fernwick-copy-2');
  assert.equal(duplicateSpecies(store.value, 'nope').ok, false);
  // Editing the copy leaves the original alone.
  run(store, setStat(store.value, 'fernwick-copy', 'pace', 99));
  assert.equal(readRoster(store.value)[1]!.stats.pace, 45);
});

test('renaming changes the name and keeps the id', () => {
  const store = open();
  run(store, renameSpecies(store.value, 'brookit', '  Brookling '));
  const s = readRoster(store.value)[2]!;
  assert.equal(s.name, 'Brookling');
  assert.equal(s.id, 'brookit');
  assert.equal(renameSpecies(store.value, 'brookit', ' ').ok, false);
  assert.deepEqual(store.problems, []);
});

test('deleting an unreferenced species works and undoes', () => {
  const store = open();
  run(store, deleteSpecies(store.value, 'cindrel'));
  assert.deepEqual(ids(store), ['mistling', 'fernwick', 'brookit', 'canopant']);
  assert.deepEqual(store.problems, []);
  commandsFor(store).undo();
  assert.equal(ids(store).length, 5);
});

test('deleting a referenced species is refused with every reference listed', () => {
  const store = open();
  const value = {
    ...(store.value as object),
    encounters: [
      { region: 'Fernreach', table: [{ species: 'fernwick', weight: 3 }, { species: 'brookit', weight: 1 }] },
      { region: 'Tarnwater', table: [{ species: 'fernwick', weight: 1 }] },
      { region: 'Emberlow', species: ['cindrel', 'fernwick'] },
    ],
  };
  assert.deepEqual(findReferences(value, 'fernwick').map(r => r.path), ['encounters[0].table[0].species', 'encounters[1].table[0].species', 'encounters[2].species']);
  const refused = deleteSpecies(value, 'fernwick');
  assert.equal(refused.ok, false);
  if (refused.ok) return;
  assert.equal(refused.references?.length, 3);
  assert.match(refused.reason, /encounters\[0\]\.table\[0\]\.species/);
  assert.match(refused.reason, /encounters\[2\]\.species/);
  // A species nothing names still deletes.
  assert.equal(deleteSpecies(value, 'mistling').ok, true);
  // The project is untouched by the refusal, and today's format has no references at all.
  assert.deepEqual(findReferences(store.value, 'fernwick'), []);
  assert.deepEqual(findReferences({ encounters: 'nonsense' }, 'fernwick'), []);
});

test('hue: any degree from 0 to under 360, or achromatic', () => {
  const store = open();
  run(store, setHue(store.value, 'mistling', 300));
  assert.equal(readRoster(store.value)[0]!.hue, 300);
  run(store, setHue(store.value, 'fernwick', null));
  assert.equal(readRoster(store.value)[1]!.hue, null);
  assert.deepEqual(store.problems.map(p => p.path), ['species[1].becomes'], 'Fernwick changes form by its hue, so it cannot lose the hue');
  for (const bad of [360, -1, Number.NaN, Infinity]) assert.equal(setHue(store.value, 'fernwick', bad).ok, false);
});

test('stats and yield stay whole numbers from 1 to 255', () => {
  const store = open();
  run(store, setStat(store.value, 'fernwick', 'vigor', 255));
  run(store, setYield(store.value, 'mistling', 1));
  assert.equal(readRoster(store.value)[1]!.stats.vigor, 255);
  assert.equal(readRoster(store.value)[0]!.yieldWeight, 1);
  assert.deepEqual(store.problems, []);
  for (const bad of [0, 256, 1.5, Number.NaN]) {
    assert.equal(setStat(store.value, 'fernwick', 'force', bad).ok, false);
    assert.equal(setYield(store.value, 'fernwick', bad).ok, false);
  }
  assert.equal(setStat(store.value, 'fernwick', 'luck' as never, 5).ok, false);
});

test('starting moves: at least one, existing, no repeats', () => {
  const store = open();
  run(store, setStartingMoves(store.value, 'mistling', ['nudge', 'cold-spill']));
  assert.deepEqual(readRoster(store.value)[0]!.moves, ['nudge', 'cold-spill']);
  assert.deepEqual(store.problems, []);
  assert.equal(setStartingMoves(store.value, 'mistling', []).ok, false);
  assert.equal(setStartingMoves(store.value, 'mistling', ['nope']).ok, false);
  assert.equal(setStartingMoves(store.value, 'mistling', ['nudge', 'nudge']).ok, false);
});

test('learnset rows: add (creating the list when absent), change, remove, bounded', () => {
  const store = open();
  run(store, addLearnsetRow(store.value, 'fernwick', 20, 'cold-spill'));
  assert.deepEqual(readRoster(store.value)[1]!.learnset.at(-1), { level: 20, move: 'cold-spill' });
  run(store, setLearnsetRow(store.value, 'fernwick', 0, 9, 'cold-spill'));
  assert.deepEqual(readRoster(store.value)[1]!.learnset[0], { level: 9, move: 'cold-spill' });
  run(store, removeLearnsetRow(store.value, 'fernwick', 0));
  assert.equal(readRoster(store.value)[1]!.learnset.length, 1);
  assert.deepEqual(store.problems, []);
  // A species with no learnset key gets one.
  const bare = { moves: [{ id: 'nudge', name: 'Nudge', hue: null, power: 1 }], species: [{ id: 'a', name: 'A', hue: null, stats: { vigor: 1, force: 1, guard: 1, pace: 1 }, moves: ['nudge'] }] };
  const edit = addLearnsetRow(bare, 'a', 2, 'nudge');
  assert.equal(edit.ok, true);
  if (edit.ok) assert.deepEqual(readRoster(edit.command.apply(bare))[0]!.learnset, [{ level: 2, move: 'nudge' }]);
  for (const level of [1, 51, 2.5]) assert.equal(addLearnsetRow(store.value, 'fernwick', level, 'nudge').ok, false);
  assert.equal(addLearnsetRow(store.value, 'fernwick', 5, 'nope').ok, false);
  assert.equal(setLearnsetRow(store.value, 'fernwick', 9, 5, 'nudge').ok, false);
  assert.equal(removeLearnsetRow(store.value, 'fernwick', -1).ok, false);
  const full = { ...bare, species: [{ ...bare.species[0]!, learnset: Array.from({ length: 32 }, () => ({ level: 2, move: 'nudge' })) }] };
  assert.equal(addLearnsetRow(full, 'a', 3, 'nudge').ok, false);
});

test('every edit of a project can be undone back to the same bytes', () => {
  const store = open();
  const before = store.serialise();
  const stack = commandsFor(store);
  stack.group('many edits', () => {
    run(store, createSpecies(store.value, 'Newt'));
    run(store, setHue(store.value, 'newt', 77));
    run(store, setStat(store.value, 'newt', 'guard', 90));
    run(store, addLearnsetRow(store.value, 'newt', 4, 'cold-spill'));
    run(store, deleteSpecies(store.value, 'cindrel'));
  });
  assert.notEqual(store.serialise(), before);
  assert.deepEqual(store.problems, []);
  stack.undo();
  assert.equal(store.serialise(), before);
});

test('the stat table is the rules\' derived stats for every level from 1 to 50', () => {
  const s = readRoster(open().value)[2]!;
  const rows = statTable(s);
  assert.equal(rows.length, 50);
  assert.equal(rows[0]!.level, 1);
  assert.equal(rows[49]!.level, 50);
  const zero = { vigor: 0, force: 0, guard: 0, pace: 0 };
  for (const r of rows) assert.deepEqual(r.stats, derivedStats(s.stats, zero, r.level));
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i]!.stats.vigor > rows[i - 1]!.stats.vigor, 'vigor always rises');
});

test('placements give each species\' advantage over the selected one, and the reverse', () => {
  const roster = readRoster(open().value);
  const placements = wheelPlacements(roster, 'fernwick');
  assert.equal(placements.length, 5);
  const brook = placements.find(p => p.id === 'brookit')!;
  assert.equal(brook.overSelected, effectiveness(208, 128));
  assert.equal(brook.underSelected, effectiveness(128, 208));
  for (const p of placements) assert.ok(Math.abs(p.overSelected + p.underSelected - 2) < 1e-12);
  const mist = placements.find(p => p.id === 'mistling')!;
  assert.equal(mist.overSelected, 1);
  assert.equal(mist.verdict, 'even');
  assert.equal(placements.find(p => p.selected)!.id, 'fernwick');
  assert.deepEqual(wheelPlacements(roster, null).map(p => p.overSelected), [1, 1, 1, 1, 1]);
  assert.ok(placements.some(p => p.verdict === 'advantage') && placements.some(p => p.verdict === 'disadvantage'));
});

test('the nearest coloured neighbour and the wheel geometry', () => {
  const roster = readRoster(open().value).filter(s => s.id !== 'canopant');
  const fern = roster[1]!;
  const near = nearestHue(roster, fern)!;
  assert.equal(near.id, 'brookit');
  assert.equal(near.gap, 80);
  assert.equal(nearestHue(roster, roster[0]!), null);
  assert.equal(nearestHue([fern], fern), null);
  const top = wheelPoint(0, 10, 50, 50);
  assert.ok(Math.abs(top.x - 50) < 1e-9 && Math.abs(top.y - 40) < 1e-9);
  const right = wheelPoint(90, 10, 50, 50);
  assert.ok(Math.abs(right.x - 60) < 1e-9 && Math.abs(right.y - 50) < 1e-9);
});

test('a validation path is parsed into a species position and a field', () => {
  assert.deepEqual(parseFocus('species[2].stats.pace'), { index: 2, field: 'stats.pace' });
  assert.deepEqual(parseFocus('species[0]'), { index: 0, field: '' });
  assert.deepEqual(parseFocus('species[1].learnset[0].level'), { index: 1, field: 'learnset[0].level' });
  assert.equal(parseFocus('moves[1].power'), null);
  assert.equal(parseFocus(undefined), null);
});

test('the placeholder picture is deterministic, mirrored, in the species hue, and differs by id', () => {
  const a = placeholderSprite('fernwick', 128);
  const again = placeholderSprite('fernwick', 128);
  assert.deepEqual(a.data, again.data);
  assert.notDeepEqual(a.data, placeholderSprite('brookit', 128).data);
  let solid = 0;
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4;
      const m = (y * a.width + (a.width - 1 - x)) * 4;
      assert.equal(a.data[i + 3], a.data[m + 3], 'silhouette is symmetric');
      if (a.data[i + 3]) solid++;
    }
  }
  assert.ok(solid > 100 && solid < a.width * a.height, `a blob, not empty or full (${solid} px)`);
  const grey = placeholderSprite('mistling', null);
  for (let i = 0; i < grey.data.length; i += 4) if (grey.data[i + 3]) assert.ok(Math.abs(grey.data[i]! - grey.data[i + 1]!) < 8 && Math.abs(grey.data[i + 1]! - grey.data[i + 2]!) < 8, 'achromatic is gray (the eyes are a near-black)');
});

test('drawn at rising knowledge the placeholder goes from gray to its colour', () => {
  assert.deepEqual([...PREVIEW_KNOWLEDGE], [0, 0.3, 0.5, 0.75, 1]);
  const sprite = placeholderSprite('fernwick', 128);
  const spread = (knowledge: number): number => {
    const frame = createFrame(sprite.width, sprite.height);
    drawSprite(frame, sprite, 0, 0, knowledge, 128);
    let top = 0;
    for (let i = 0; i < frame.data.length; i += 4) if (frame.data[i + 3]) top = Math.max(top, Math.max(frame.data[i]!, frame.data[i + 1]!, frame.data[i + 2]!) - Math.min(frame.data[i]!, frame.data[i + 1]!, frame.data[i + 2]!));
    return top;
  };
  const s = PREVIEW_KNOWLEDGE.map(spread);
  assert.ok(s[0]! < 3, `unseen is gray (${s[0]})`);
  assert.ok(s[4]! > 40, `fully known is coloured (${s[4]})`);
  assert.ok(s[4]! > s[2]! && s[2]! >= s[0]!, 'colour grows with knowledge');
});

test('the starter itself refuses to lose a species its grass and starting party name', () => {
  const { stored } = readProject();
  const refs = findReferences(stored, 'mistling').map(r => r.path);
  assert.ok(refs.some(p => p.startsWith('encounters')), refs.join(', '));
  assert.ok(refs.some(p => p.startsWith('start.party')), refs.join(', '));
  assert.equal(deleteSpecies(stored, 'mistling').ok, false);
});
