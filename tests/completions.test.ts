// Small completions: challenger lines and item text in the string tables, the studio carrying
// strings/ through Open and Save, the player's choice of language, species references in map
// files, problem routing to the story workshop, and words that were out of date.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { checkStrings, missingStrings, stringKeys } from '../src/content/strings.ts';
import { challengerLineKey, itemDescriptionKey, itemNameKey, pageKey, stepKey } from '../src/core/textkeys.ts';
import { chooseLanguage, languageFromSettings } from '../src/player/language.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { classify } from '../src/studio/problems.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { assembleStrings, neededStringPaths, planSave, snapshotOf } from '../src/studio/projectFolder.ts';
import { deleteSpecies, findReferences } from '../src/studio/creatures/model.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { localizeSpeech, setLanguage, setProjectStrings } from '../src/ui/strings.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const DT = 1 / 60;
const files = () => readProject();
const project = (): Project => files().stored as Project;
const es = (): Record<string, string> => files().stringTables.es as Record<string, string>;

// ---- 1. Challenger lines and item text have keys ---------------------------------------

test('item names and descriptions and a challenger\'s two lines have keys, and the Spanish table translates all of them', () => {
  const entries = stringKeys(project(), files().maps);
  const keys = new Set(entries.map(e => e.key));
  const lines = ['before', 'after'] as const;
  for (const which of lines) assert.ok(keys.has(challengerLineKey('meadow', 'tarn-angler', which)));
  for (const item of project().items!) {
    assert.ok(keys.has(itemNameKey(item.id)), item.id);
    if (item.description) assert.ok(keys.has(itemDescriptionKey(item.id)), item.id);
  }
  assert.equal(new Set(entries.map(e => e.key)).size, entries.length, 'keys are unique');
  assert.deepEqual(checkStrings(project(), files().maps, files().stringTables), []);
  assert.deepEqual(missingStrings(project(), files().maps, files().stringTables as Record<string, Record<string, string>>).map(m => m.missing.map(e => e.key)), [[]], 'the starter table lacks nothing');
});

test('a challenger\'s script step points at its line key', () => {
  assert.equal(stepKey('challenge:tarn-angler', 0, 'meadow'), 'maps.meadow.entities.tarn-angler.challenger.before');
  assert.equal(stepKey('after:tarn-angler', 0, 'meadow'), 'maps.meadow.entities.tarn-angler.challenger.after');
  assert.equal(stepKey('challenge:tarn-angler', 0, null), null);
  assert.equal(pageKey('maps.meadow.entities.tarn-angler.challenger.before', 0), 'maps.meadow.entities.tarn-angler.challenger.before');
});

test('the challenger speaks Spanish when the game is shown in Spanish, and English otherwise', () => {
  const { state } = bootFromDisk();
  state.battleData = null;
  const angler = state.entities.find(e => e.id === 'tarn-angler')!;
  Object.assign(state.player, { x: Math.floor(angler.x) + 0.5, y: Math.floor(angler.y) + 6.5, angle: -Math.PI / 2 });
  delete state.player.stepTo;
  delete state.player.walkCtl;
  state.watch.tile = Math.floor(state.player.y) * state.map.width + Math.floor(state.player.x) + 1;
  state.events.length = 0;
  const heard: SimEvent[] = [];
  for (let i = 0; i < 120; i++) {
    step(state as GameState, { ...IDLE, axisY: -1 }, DT);
    heard.push(...state.events.splice(0, state.events.length));
  }
  const said = heard.find(e => e.type === 'dialogue-requested');
  assert.ok(said && said.type === 'dialogue-requested', 'the challenger spoke');
  assert.equal(said.key, 'maps.meadow.entities.tarn-angler.challenger.before');
  setProjectStrings(files().stringTables as Record<string, Record<string, string>>);
  try {
    setLanguage('es');
    assert.equal(localizeSpeech(said).pages[0], es()['maps.meadow.entities.tarn-angler.challenger.before']);
    setLanguage('en');
    assert.equal(localizeSpeech(said).pages[0], said.pages[0]);
  } finally {
    setLanguage('en');
    setProjectStrings({});
  }
});

test('the bag shows item names and descriptions in the active language', () => {
  const { project: booted, state } = bootFromDisk();
  state.progress.inventory['mist-tonic'] = 2;
  const env = pauseEnv(booted, () => state);
  const english = env.bag!.entries().find(e => e.id === 'mist-tonic')!;
  assert.equal(english.name, 'Mist Tonic');
  setProjectStrings(files().stringTables as Record<string, Record<string, string>>);
  try {
    setLanguage('es');
    const spanish = env.bag!.entries().find(e => e.id === 'mist-tonic')!;
    assert.equal(spanish.name, es()['items.mist-tonic.name']);
    assert.equal(spanish.description, es()['items.mist-tonic.description']);
  } finally {
    setLanguage('en');
    setProjectStrings({});
  }
});

// ---- 2. Open folder and Save carry strings/ ---------------------------------------------

test('the strings a project lists are read on open, kept in the store and written back only when changed', () => {
  const { stored, maps, stringTables } = files();
  assert.deepEqual(neededStringPaths(stored), ['strings/es.json']);
  const read = assembleStrings(stored, [{ path: 'strings/es.json', text: JSON.stringify(stringTables.es) }, { path: 'strings/fr.json', text: '{}' }]);
  assert.deepEqual(read, stringTables, 'only the listed language is read');
  assert.deepEqual(assembleStrings(stored, []), {}, 'a missing table is left to validation');
  assert.throws(() => assembleStrings(stored, [{ path: 'strings/es.json', text: '{nope' }]), /strings\/es\.json is not valid JSON/);

  const store = createProjectStore(stored, undefined, maps);
  store.replace(stored, maps, read);
  assert.equal(store.strings, read);
  const base = snapshotOf(store.value, store.maps, store.strings);
  assert.deepEqual(planSave(base, store.value, store.maps, store.strings).writes, [], 'unchanged tables are not rewritten');
  const changed = { es: { ...(read.es as object), 'species.mistling.name': 'Brumita' } };
  const plan = planSave(base, store.value, store.maps, changed);
  assert.deepEqual(plan.writes.map(w => w.path), ['strings/es.json']);
  assert.equal(JSON.parse(plan.writes[0]!.text)['species.mistling.name'], 'Brumita');
  store.replace(stored, maps);
  assert.deepEqual(store.strings, {}, 'another project does not inherit them');
});

// ---- 3. The player's language -----------------------------------------------------------

test('the language the player starts in: address, stored choice, browser languages, default', () => {
  const p = { languages: { default: 'en', others: ['es'] } };
  const none = { query: null, stored: null, preferred: [] as string[] };
  assert.equal(chooseLanguage(none, p), 'en');
  assert.equal(chooseLanguage({ ...none, preferred: ['fr-FR', 'es-MX', 'en'] }, p), 'es', 'the first preferred language the project has, by its base');
  assert.equal(chooseLanguage({ ...none, preferred: ['en-GB'] }, p), 'en');
  assert.equal(chooseLanguage({ ...none, stored: 'es', preferred: ['en'] }, p), 'es', 'a stored choice beats the browser');
  assert.equal(chooseLanguage({ query: 'en', stored: 'es', preferred: ['es'] }, p), 'en', '?lang= wins');
  assert.equal(chooseLanguage({ query: 'ES', stored: null, preferred: [] }, p), 'es', 'case does not matter');
  assert.equal(chooseLanguage({ query: 'xx', stored: 'es', preferred: [] }, p), 'es', 'a language the project lacks is ignored');
  assert.equal(chooseLanguage({ query: 'es', stored: null, preferred: [] }, {}), 'en', 'a project with one language has that one');
  assert.equal(languageFromSettings(JSON.stringify({ language: 'es', volume: 1 })), 'es');
  assert.equal(languageFromSettings('not json'), null);
  assert.equal(languageFromSettings(null), null);
  assert.equal(languageFromSettings('{"language":null}'), null);
});

// ---- 4. Species used by a challenger ----------------------------------------------------

test('a species a challenger fields is a reference, so it cannot be deleted', () => {
  const { stored, maps } = files();
  const refs = findReferences(stored, 'brookit', maps);
  assert.ok(refs.some(r => /^maps\.meadow\.entities\[\d+\]\.challenger\.party\[0\]\.species$/.test(r.path)), JSON.stringify(refs));
  assert.ok(refs.every(r => r.description.length > 0));
  assert.equal(findReferences(stored, 'brookit').some(r => r.path.startsWith('maps.')), false, 'without map files only the project is searched');
  const refused = deleteSpecies(stored, 'brookit', maps);
  assert.equal(refused.ok, false);
  assert.match(refused.ok ? '' : refused.reason, /challenger/);
  const without = structuredClone(maps) as Record<string, any>;
  without.meadow.entities = without.meadow.entities.filter((e: any) => e.id !== 'tarn-angler');
  assert.deepEqual(findReferences(stored, 'brookit', without).filter(r => r.path.startsWith('maps.')), [], 'without the challenger the maps name nothing');
});

// ---- 5. Problem routing -----------------------------------------------------------------

test('problems on flags, tasks and events open the story workshop', () => {
  assert.deepEqual(classify({ path: 'flags[2].id', message: 'x' }), { workshop: 'story', label: 'Flag 3: id' });
  assert.deepEqual(classify({ path: 'tasks[0]', message: 'x' }), { workshop: 'story', label: 'Task 1' });
  assert.deepEqual(classify({ path: 'tasks[1].when.flag', message: 'x' }), { workshop: 'story', label: 'Task 2: when.flag' });
  assert.deepEqual(classify({ path: 'events[3].steps[1].do', message: 'x' }), { workshop: 'story', label: 'Event 4: steps.1.do' });
  assert.equal(classify({ path: 'events', message: 'x' }).workshop, 'story');
});

// ---- 6. Words that were out of date ------------------------------------------------------

test('the creature workshop and the settings panel no longer say things that are not true', () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('src/studio/creatures/index.ts'), /not built yet/);
  assert.doesNotMatch(read('src/app/settingsPanel.ts'), /Sound is not in the game/);
  for (const page of ['creatures', 'playtest', 'tutorial', 'README']) {
    const text = read(`docs/handbook/${page}.md`);
    assert.doesNotMatch(text, /encounter tables that are not built|There is no workshop yet for the encounter|Sound is not in the game/, page);
  }
});
