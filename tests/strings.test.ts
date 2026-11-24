// Text in more than one language (Q-04): which text a project has and its keys, tables that
// override by key, stale and missing keys, the interface's own words, accented letters in the
// font, a Spanish game drawn into real frames, and that the simulation does not know the language.

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
// @ts-expect-error the tools are plain .mjs without types
import { exportGame } from '../tools/export.mjs';
import type { Project } from '../src/content/project.ts';
import { validateProject } from '../src/content/project.ts';
import { checkStrings, languageNames, languageProblems, missingStrings, resolveLanguage, stringKeys, translate } from '../src/content/strings.ts';
import { pageKey, regionKey, speakerKey, stepKey } from '../src/core/textkeys.ts';
import { GLYPHS, MISSING_GLYPH } from '../src/render/font.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawHud } from '../src/render/hud.ts';
import { promptText } from '../src/render/prompt.ts';
import { missingGlyphs, resetMissingGlyphs, setMissingGlyphHandler, drawText, wrapText } from '../src/render/text.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { ProjectError, bootProject } from '../src/runtime/boot.ts';
import { createSettingsStore } from '../src/app/settings.ts';
import { digest, replay } from '../src/sim/replay.ts';
import { type GameState, IDLE } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { NO_INPUT, drawDialogue, stepDialogue } from '../src/ui/dialogue.ts';
import { INTERFACE_TABLES, getLanguage, interfaceKeys, localizeSpeech, onLanguage, reopenDialogue, setLanguage, setProjectStrings, t, tr } from '../src/ui/strings.ts';
import { openSpeech } from '../src/ui/speech.ts';
import { PAUSE_DESTINATIONS, createPauseMenu } from '../src/ui/screens/pause.ts';
import { createPartyScreen } from '../src/ui/screens/party.ts';
import { createIndexScreen } from '../src/ui/screens/index.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { bootFromDisk, projectDir, readProject } from './support/project.ts';

const DT = 1 / 60;
const project = (): Project => readProject().stored as Project;
const files = () => readProject();
const es = (): Record<string, string> => files().stringTables.es as Record<string, string>;

/** Run `body` with the game shown in `code` and the starter's tables loaded, and put English back. */
function inLanguage<T>(code: string, body: () => T): T {
  setProjectStrings(files().stringTables as Record<string, Record<string, string>>);
  setLanguage(code);
  try {
    return body();
  } finally {
    setLanguage('en');
    setProjectStrings({});
  }
}

/** Every string that is a spoken page or speaker, a name, a sign's text or a region name, found by walking the files without `stringKeys`. */
function textsInStarter(): Set<string> {
  const found = new Set<string>();
  const { stored, maps } = files();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (typeof v !== 'object' || v === null) return;
    const o = v as Record<string, unknown>;
    if (o.do === 'say') {
      (o.pages as string[]).forEach(p => found.add(p));
      if (typeof o.speaker === 'string') found.add(o.speaker);
    }
    if (typeof o.name === 'string' && ('hue' in o || 'region' in o)) found.add(o.name); // species, moves, tasks, regions
    if (typeof o.interact === 'object' && o.interact !== null) found.add((o.interact as { text: string }).text);
    Object.values(o).forEach(walk);
  };
  walk(stored);
  walk(maps);
  return found;
}

/** Put the player in front of the road sign (or the keeper) and press interact once. */
function facing(state: GameState, id: 'road-sign' | 'keeper'): void {
  const e = state.entities.find(x => x.id === id)!;
  state.player.x = e.x;
  state.player.y = e.y + 1.2;
  state.player.angle = -Math.PI / 2;
  step(state, { ...IDLE, interact: true }, DT);
}

const spoken = (state: GameState) => state.events.filter(e => e.type === 'dialogue-requested');

// ---- Which text there is, and its keys -------------------------------------------------

test('key derivation covers every text the starter contains', () => {
  const entries = stringKeys(project(), files().maps);
  const keys = entries.map(e => e.key);
  assert.equal(new Set(keys).size, keys.length, 'keys are unique');
  const have = new Set(entries.map(e => e.text));
  for (const text of textsInStarter()) assert.ok(have.has(text), `no key for the starter's text: ${text}`);
  for (const must of [
    'species.mistling.name', 'moves.frond-lash.name', 'tasks.light-fernreach.name', 'events.basin-lit.steps[0].pages[0]',
    'maps.meadow.regions[2].name', 'maps.meadow.entities.road-sign.text',
    'maps.meadow.entities.keeper.script[2].steps[1].pages[1]', 'maps.meadow.entities.keeper.script[0].steps[1].speaker',
  ]) assert.ok(keys.includes(must), `missing key ${must}`);
});

test('the key a spoken line carries is a key stringKeys lists, for a sign, a person and an event', () => {
  const { state } = bootFromDisk();
  const listed = new Map(stringKeys(project(), files().maps).map(e => [e.key, e.text]));
  facing(state, 'road-sign');
  const sign = spoken(state)[0]!;
  assert.ok(sign.type === 'dialogue-requested' && sign.key === 'maps.meadow.entities.road-sign.text');
  assert.equal(listed.get(pageKey(sign.key!, 0)), sign.pages[0]);
  const { state: other } = bootFromDisk();
  facing(other, 'keeper');
  const keeper = spoken(other)[0]!;
  assert.ok(keeper.type === 'dialogue-requested' && keeper.key === 'maps.meadow.entities.keeper.script[2].steps[1]');
  keeper.pages.forEach((p, i) => assert.equal(listed.get(pageKey(keeper.key!, i)), p));
  assert.equal(listed.get(speakerKey(keeper.key!)!), keeper.speaker);
  assert.equal(stepKey('event:basin-lit', 0, 'meadow'), 'events.basin-lit.steps[0]');
  assert.equal(stepKey('task:x', 2, null), 'tasks.x.done[2]');
  assert.equal(stepKey('keeper#1', 3, null), null, 'a generated world has no map to point into');
  assert.equal(regionKey(null, 1), 'world.regions[1].name');
});

test('a generated world lists its regions by index', () => {
  const generated = { ...project(), world: { generator: 'sample', seed: 1, width: 20, height: 20, regions: [{ name: 'Alpha', hue: 10 }, { name: 'Beta', hue: 200 }] } } as unknown as Project;
  assert.deepEqual(stringKeys(generated, {}).filter(e => e.key.startsWith('world.')), [{ key: 'world.regions[0].name', text: 'Alpha' }, { key: 'world.regions[1].name', text: 'Beta' }]);
});

// ---- Tables: override, fall back, missing, stale -------------------------------------------

test('a table overrides by key and a missing or empty key falls back to the default text', () => {
  const table = { 'species.mistling.name': 'Brumita', 'species.fernwick.name': '' };
  assert.equal(translate('species.mistling.name', 'Mistling', table), 'Brumita');
  assert.equal(translate('species.fernwick.name', 'Fernwick', table), 'Fernwick', 'an empty string is not a translation');
  assert.equal(translate('species.brookit.name', 'Brookit', table), 'Brookit', 'a key the table lacks');
  assert.equal(translate('constructor', 'fallback', table), 'fallback', 'only the table\'s own keys count');
  assert.equal(translate('species.brookit.name', 'Brookit'), 'Brookit', 'no table at all');
});

test('the starter\'s Spanish table translates every key, and the project is valid and boots with it', () => {
  assert.deepEqual(missingStrings(project(), files().maps, files().stringTables as never), [{ language: 'es', missing: [] }]);
  assert.deepEqual(checkStrings(project(), files().maps, files().stringTables), []);
  assert.deepEqual(validateProject(project(), ['sample', 'cave'], files().maps), []);
  assert.deepEqual(languageNames(project()), ['es']);
  assert.doesNotThrow(() => bootFromDisk());
});

test('missing keys are information, not problems: they are listed and the project stays valid', () => {
  const partial = { es: { 'species.mistling.name': 'Brumita' } };
  const [report] = missingStrings(project(), files().maps, partial);
  assert.equal(report!.language, 'es');
  assert.equal(report!.missing.length, stringKeys(project(), files().maps).length - 1);
  assert.ok(report!.missing.some(m => m.key === 'moves.nudge.name' && m.text === 'Nudge'), 'each lists the default text it would replace');
  assert.deepEqual(checkStrings(project(), files().maps, partial), [], 'a partial table has no problem');
  const f = files();
  assert.doesNotThrow(() => bootProject(f.stored, { maps: f.maps, strings: partial }));
});

test('a stale key is a problem and names its path; boot refuses it', () => {
  const stale = { es: { ...es(), 'species.ghost.name': 'Fantasma', 'maps.meadow.entities.gone.text': 'x' } };
  const problems = checkStrings(project(), files().maps, stale);
  assert.deepEqual(problems.map(p => p.path), ['strings/es.json#species.ghost.name', 'strings/es.json#maps.meadow.entities.gone.text']);
  assert.match(problems[0]!.message, /stale/);
  const f = files();
  assert.throws(() => bootProject(f.stored, { maps: f.maps, strings: stale }), (e: unknown) => e instanceof ProjectError && e.problems.some(p => p.path === 'strings/es.json#species.ghost.name'));
});

test('a listed language with no table, a table for an unlisted language, and the default language\'s table are problems', () => {
  assert.deepEqual(checkStrings(project(), files().maps, {}).map(p => p.path), ['strings/es.json']);
  assert.deepEqual(checkStrings(project(), files().maps, { es: es(), fr: {} }).map(p => p.path), ['strings/fr.json']);
  assert.deepEqual(checkStrings(project(), files().maps, { es: es(), en: {} }).map(p => p.path), ['strings/en.json']);
  assert.deepEqual(checkStrings(project(), files().maps, { es: { 'species.mistling.name': 7 } } as never).map(p => p.path), ['strings/es.json#species.mistling.name']);
});

test('the languages field is checked: codes, repeats, and the default among the others', () => {
  const bad = (languages: unknown) => validateProject({ ...project(), languages }, ['sample', 'cave'], files().maps).map(p => p.path);
  assert.deepEqual(bad({ default: 'en', others: ['es', 'fr'] }), []);
  assert.ok(bad({ default: 'English', others: [] }).includes('languages.default'));
  assert.ok(bad({ default: 'en', others: ['es', 'es'] }).length > 0, 'a repeat');
  assert.ok(bad({ default: 'en' }).some(p => p.startsWith('languages')), 'others is required when languages is given');
  assert.deepEqual(languageProblems({ languages: { default: 'en', others: ['en'] } }).map(p => p.path), ['languages.others[0]']);
  assert.equal(resolveLanguage(null, project()), 'en');
  assert.equal(resolveLanguage('es', project()), 'es');
  assert.equal(resolveLanguage('xx', project()), 'en', 'a language the project lacks falls back to its default');
  assert.equal(resolveLanguage('es', {}), 'en', 'a project with no languages field is English only');
});

// ---- The interface's own words ----------------------------------------------------------------

test('the English and Spanish interface tables have exactly the same keys, and no value is empty', () => {
  const en = Object.keys(INTERFACE_TABLES.en!).sort();
  assert.deepEqual(Object.keys(INTERFACE_TABLES.es!).sort(), en);
  assert.deepEqual(interfaceKeys().sort(), en);
  for (const table of Object.values(INTERFACE_TABLES)) for (const [k, v] of Object.entries(table)) assert.ok(v.length > 0, `${k} is empty`);
  const holes = (v: string) => [...v.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
  for (const k of en) assert.equal(holes(INTERFACE_TABLES.es![k]!), holes(INTERFACE_TABLES.en![k]!), `${k}: the same values are filled in`);
});

test('every t(...) key the interface source uses exists, and every pause destination has words', () => {
  const used = new Set<string>();
  for (const file of ['src/ui/screens/pause.ts', 'src/ui/screens/party.ts', 'src/ui/screens/index.ts', 'src/studio/playtest/index.ts']) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    for (const m of text.matchAll(/\b(?:t|words)\('([^']+)'/g)) used.add(m[1]!);
  }
  assert.ok(used.size > 20, `found the keys (${used.size})`);
  for (const key of used) assert.ok(key in INTERFACE_TABLES.en!, `${key} has no English text`);
  for (const [label] of PAUSE_DESTINATIONS) assert.ok(`pause.${label}` in INTERFACE_TABLES.en!, `no words for the destination ${label}`);
  for (const level of ['unmet', 'seen', 'captured', 'mastered']) assert.ok(`level.${level}` in INTERFACE_TABLES.en!);
  assert.throws(() => t('no.such.key'), /no interface string/);
});

test('the language of the interface follows setLanguage; a language without a table shows English; listeners run', () => {
  let heard = 0;
  const off = onLanguage(() => heard++);
  try {
    assert.equal(t('pause.resume'), 'Resume');
    setLanguage('es');
    assert.equal(t('pause.resume'), 'Seguir');
    assert.equal(t('party.stays', { name: 'Ada', reason: 'x' }), 'Ada se queda donde está: x.');
    setLanguage('fr');
    assert.equal(t('pause.resume'), 'Resume', 'no French table');
    setLanguage('fr');
    assert.equal(heard, 2, 'a change runs the listeners; setting the same language again does not');
  } finally {
    off();
    setLanguage('en');
  }
});

test('the prompt\'s verbs, the pause menu, the party and the index follow the language', () => {
  const sign = { type: 'entity', x: 0, y: 0, distance: 1, lit: false, kind: 'sign' } as never;
  const custom = { ...(sign as object), kind: 'lever' } as never;
  assert.equal(promptText(sign), 'F  Read');
  const labels = () => createPauseMenu().items.map(i => i.label);
  assert.deepEqual(labels().slice(0, 3), ['Party', 'Bag', 'Index']);
  inLanguage('es', () => {
    assert.equal(promptText(sign), 'F  Leer');
    assert.equal(promptText(custom), 'F  Usar');
    assert.deepEqual(labels(), ['Grupo', 'Mochila', 'Índice', 'Mapa del mundo', 'Guardar', 'Ajustes', 'Seguir']);
    assert.equal(createPauseMenu().title, 'Pausa');
    const { project: p, state } = bootFromDisk();
    const env = pauseEnv(p, () => state);
    const party = createPartyScreen(env.party!);
    assert.equal(party.title, 'Grupo');
    assert.match(party.items[0]!.label, /^Mistling N3$/);
    const index = createIndexScreen(env.index!);
    assert.equal(index.title, 'Índice');
    assert.equal(env.party!.card(state.party[0]!).name, 'Mistling');
    assert.ok(env.index!.species.some(s => s.moves.includes('Empujón')), 'move names come from the Spanish table');
  });
  assert.equal(promptText(sign), 'F  Read', 'and English comes back');
  assert.deepEqual(labels().slice(0, 3), ['Party', 'Bag', 'Index']);
});

// ---- A Spanish game, drawn ----------------------------------------------------------------------

/** The sign's dialogue as the playtest builds it, typed out and drawn over the top-down view into a fresh frame. */
function signFrame(): { frame: ReturnType<typeof createFrame>; text: string } {
  const { state } = bootFromDisk();
  facing(state, 'road-sign');
  const event = spoken(state)[0]!;
  assert.equal(event.type, 'dialogue-requested');
  if (event.type !== 'dialogue-requested') throw new Error('unreachable');
  const frame = createFrame(240, 160);
  const said = localizeSpeech(event);
  const box = openSpeech(said.pages, frame.width, said.speaker);
  stepDialogue(box, NO_INPUT, 100);
  drawTopDown(state, frame, {});
  drawDialogue(frame, box);
  return { frame, text: box.pages.map(p => p.join(' ')).join(' ') };
}

test('a sign shows the Spanish text in es and the English in en, drawn into a real frame without a missing glyph', () => {
  resetMissingGlyphs();
  const english = signFrame();
  assert.match(english.text, /Stand on a beacon to open/);
  const spanish = inLanguage('es', signFrame);
  assert.match(spanish.text, /Párate sobre una baliza/);
  assert.match(spanish.text, /^Fernreach\. El camino va hacia el este/);
  assert.notDeepEqual(Array.from(spanish.frame.data), Array.from(english.frame.data), 'a different picture');
  assert.deepEqual(missingGlyphs(), [], 'every character drawn has a glyph');
  assert.equal(drawTextInk(spanish.text), true);
});

/** True when every character of `text` is drawn with its own glyph and not the missing box. */
function drawTextInk(text: string): boolean {
  resetMissingGlyphs();
  drawText(createFrame(400, 40), text, 0, 0, [1, 1, 1]);
  return missingGlyphs().length === 0;
}

test('a person\'s lines and speaker, and the event after the basin, come out in Spanish by key', () => {
  const { state } = bootFromDisk();
  facing(state, 'keeper');
  const event = spoken(state)[0]!;
  if (event.type !== 'dialogue-requested') throw new Error('unreachable');
  assert.deepEqual(localizeSpeech(event), { speaker: 'Keeper', pages: [...event.pages] }, 'English is the text written in the project');
  inLanguage('es', () => {
    const said = localizeSpeech(event);
    assert.equal(said.speaker, 'Guardián');
    assert.match(said.pages[0]!, /^Cuido la vieja cuenca/);
    assert.match(said.pages[1]!, /^Enciéndela/);
    assert.deepEqual(localizeSpeech({ speaker: 'X', pages: ['y'] }), { speaker: 'X', pages: ['y'] }, 'a line with no key stays as written');
    assert.equal(tr('events.basin-lit.steps[0].pages[0]', 'x'), 'La cuenca de Fernreach está encendida. Lejos, al este, Tarnwater espera.');
    assert.equal(tr('events.nothing.steps[0].pages[0]', 'kept'), 'kept');
  });
});

test('changing language rebuilds an open box where it was', () => {
  const frame = createFrame(240, 160);
  const make = () => {
    const said = localizeSpeech({ speaker: null, pages: ['One page of text that is long enough to need a couple of lines in the box.', 'Two.'], key: 'events.x.steps[0]' });
    return openSpeech(said.pages, frame.width, said.speaker);
  };
  const old = make();
  old.page = 1;
  old.shown = 2;
  const fresh = reopenDialogue(old, make());
  assert.equal(fresh.page, 1);
  assert.equal(fresh.shown, 2);
  const short = openSpeech(['Only.'], frame.width);
  assert.equal(reopenDialogue(old, short).page, 0, 'a shorter box cannot be past its last page');
});

test('the heads-up region name goes through the translator, and a letter the font lacks shows as a question mark', () => {
  const { state } = bootFromDisk();
  state.view = 'firstperson';
  const frame = () => createFrame(320, 200);
  resetMissingGlyphs();
  const a = frame();
  drawHud(a, state, {});
  const b = frame();
  drawHud(b, state, { regionName: (id, name) => `${name}${id}` });
  assert.notDeepEqual(Array.from(a.data), Array.from(b.data), 'the callback changed the picture');
  const c = frame();
  drawHud(c, state, { regionName: () => 'Región' });
  const d = frame();
  drawHud(d, state, { regionName: () => 'Regi?n' });
  assert.notDeepEqual(Array.from(c.data), Array.from(d.data), 'the accented letter is drawn, not replaced');
  const e = frame();
  drawHud(e, state, { regionName: () => 'Zone€' });
  assert.deepEqual(missingGlyphs(), [], 'the HUD never reports: it substitutes a question mark');
});

// ---- The font ------------------------------------------------------------------------------------

test('every character in es.json and in the built-in Spanish table has a glyph', () => {
  const chars = new Set<string>();
  for (const v of [...Object.values(es()), ...Object.values(INTERFACE_TABLES.es!), ...Object.values(INTERFACE_TABLES.en!)]) for (const c of v.normalize('NFC')) chars.add(c);
  assert.ok(chars.has('ñ') && chars.has('¿') && chars.has('é') && chars.has('Í'), 'the tables use accents');
  const lacking = [...chars].filter(c => !Object.hasOwn(GLYPHS, c));
  assert.deepEqual(lacking, []);
});

test('the font covers the accented Latin letters of Spanish, French, German and Portuguese', () => {
  const needed = 'áéíóúñüÁÉÍÓÚÑÜ¿¡àèìòùâêîôûäöëïçãõßÀÈÌÒÙÂÊÎÔÛÄÖËÏÇÃÕ«»’“”—…°';
  for (const c of needed) assert.ok(Object.hasOwn(GLYPHS, c), `no glyph for ${c}`);
  for (const c of 'ÁÉÍÓÚÑÂÊÄÖÃÕ') assert.equal(GLYPHS[c]![0]!.includes('#'), true, `${c}: the accent is in row 0`);
  for (const c of 'áéíóúñàèâêäöãõ') assert.equal(GLYPHS[c]![0]!.includes('#') || GLYPHS[c]![1]!.includes('#'), true, `${c}: the accent is in rows 0 and 1`);
  assert.equal(GLYPHS['Ç']![6]!.includes('#'), true, 'the cedilla hangs below');
  assert.notDeepEqual(GLYPHS['n'], GLYPHS['ñ']);
  assert.notDeepEqual(GLYPHS['E'], GLYPHS['É']);
});

test('a character the font lacks draws a visible box and is reported once; strict mode still throws', () => {
  resetMissingGlyphs();
  const heard: string[] = [];
  setMissingGlyphHandler(c => heard.push(c));
  try {
    const frame = createFrame(60, 12);
    const bounds = drawText(frame, 'Ж Ж', 0, 0, [1, 1, 1]);
    assert.equal(bounds.width, 2 * 6 + 5, 'three characters wide, each advancing like any letter');
    const ink = (x: number, y: number) => frame.data[(y * frame.width + x) * 4]! > 0;
    for (const [x, y] of [[0, 0], [4, 0], [0, 5], [4, 5], [0, 2], [4, 2]] as const) assert.ok(ink(x, y), `the box is drawn at ${x},${y}`);
    assert.equal(ink(2, 2), false, 'and it is hollow');
    assert.deepEqual(MISSING_GLYPH.slice(6), ['.....', '.....']);
    drawText(frame, 'Ж', 0, 0, [1, 1, 1]);
    assert.deepEqual(heard, ['Ж'], 'told once, however many times it is drawn');
    assert.deepEqual(missingGlyphs(), ['Ж']);
    assert.throws(() => drawText(frame, 'я', 0, 0, [1, 1, 1], { strict: true }), /no glyph for "я"/);
    assert.throws(() => drawText(frame, 'я', 0, 0, [1, 1, 1], { strict: true, maxWidth: 40 }), /no glyph/);
    assert.throws(() => wrapText('я', 40, 1, true), /no glyph/);
    assert.deepEqual(wrapText('я я', 40), ['я я'], 'lenient wrapping measures it like a letter');
  } finally {
    setMissingGlyphHandler(null);
    resetMissingGlyphs();
  }
});

test('a letter and a combining accent are composed before drawing; unsupported scripts are named by the docs', () => {
  const a = createFrame(20, 10);
  const b = createFrame(20, 10);
  resetMissingGlyphs();
  drawText(a, 'é', 0, 0, [1, 1, 1]);
  drawText(b, 'é', 0, 0, [1, 1, 1]);
  assert.deepEqual(Array.from(a.data), Array.from(b.data));
  assert.deepEqual(missingGlyphs(), []);
  const docs = readFileSync(new URL('../docs/PROJECT_FORMAT.md', import.meta.url), 'utf8');
  for (const word of ['non-Latin', 'right-to-left', 'combining']) assert.ok(docs.includes(word), `the docs say ${word} is not supported`);
});

// ---- The simulation does not know the language ----------------------------------------------------

test('the committed recording and a scripted conversation digest the same in both languages', () => {
  const recording = JSON.parse(readFileSync(new URL('../projects/starter/recordings/walk.json', import.meta.url), 'utf8'));
  const run = (code: string) => inLanguage(code, () => {
    const f = files();
    const replayed = replay(f.stored as Project, recording, f.maps);
    const { state } = bootFromDisk();
    facing(state, 'keeper');
    const events = JSON.stringify(state.events);
    step(state, { ...IDLE, confirm: true }, DT);
    return { replayed: replayed.digest, talked: digest(state), events };
  });
  const english = run('en');
  const spanish = run('es');
  assert.equal(english.replayed, recording.digest, 'the stored digest still holds');
  assert.deepEqual(spanish, english);
});

// ---- Settings and shipping ---------------------------------------------------------------------------

test('the settings store keeps a language choice, null meaning the project\'s default, and refuses a bad saved one', () => {
  const memory = new Map<string, string>();
  const open = () => ({ getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) });
  const store = createSettingsStore(open, () => false);
  assert.equal(store.get().language, null);
  store.update({ language: 'es' });
  assert.equal(createSettingsStore(open, () => false).get().language, 'es');
  store.update({ language: null });
  assert.equal(createSettingsStore(open, () => false).get().language, null);
  memory.set('frontier-studio.settings.v1', JSON.stringify({ language: 'Español!' }));
  const bad = createSettingsStore(open, () => false);
  assert.equal(bad.get().language, null);
  assert.match(bad.notes().join(' '), /language/);
});

test('an exported game carries its string tables, which pass the same check', () => {
  const out = mkdtempSync(join(tmpdir(), 'frontier-strings-'));
  try {
    const written: string[] = exportGame(projectDir(), out);
    assert.ok(written.includes('strings/es.json'));
    assert.deepEqual(JSON.parse(readFileSync(join(out, 'strings', 'es.json'), 'utf8')), es());
    assert.deepEqual(readdirSync(join(out, 'strings')), ['es.json']);
    assert.equal(JSON.parse(readFileSync(join(out, 'project.json'), 'utf8')).languages.default, 'en');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the language stays English in every other test: nothing leaked', () => {
  assert.equal(getLanguage(), 'en');
});
