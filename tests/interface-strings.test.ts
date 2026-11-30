// Interface text in more than one language (Q-08): a project's string table supplies the engine's own words for any
// language it declares and overrides the built-in ones key by key; the validator and the studio's problems list name
// the keys a declared language lacks; Tickwood's French table translates every interface key.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkStrings, languagesOf, missingStrings, staleStrings } from '../src/content/strings.ts';
import { INTERFACE_NAMESPACES, isInterfaceKey } from '../src/core/textkeys.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawText, missingGlyphs, resetMissingGlyphs } from '../src/render/text.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { warnings } from '../src/studio/problems.ts';
import { growthLines } from '../src/ui/growth.ts';
import { drawMenu, NO_MENU_INPUT, openMenu, stepMenu, topScreen } from '../src/ui/menu.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { createSettingsScreen, type SettingsEnv } from '../src/ui/screens/settings.ts';
import { INTERFACE_TABLES, checkInterfaceStrings, interfaceKeys, missingInterfaceStrings, setLanguage, setProjectStrings, t } from '../src/ui/strings.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const tickwood = () => readProject('tickwood');
const fr = (): Record<string, string> => tickwood().stringTables.fr as Record<string, string>;
const tables = () => tickwood().stringTables as Record<string, Record<string, string>>;
const EXACT = new Set(interfaceKeys());

/** Run `body` with the game shown in `code` and these project tables loaded, then put English back. */
function inLanguage<T>(code: string, projectTables: Record<string, Record<string, string>>, body: () => T): T {
  setProjectStrings(projectTables);
  setLanguage(code);
  try {
    return body();
  } finally {
    setLanguage('en');
    setProjectStrings({});
  }
}

test('a project table supplies interface words for a language with no built-in table, and a key it leaves out shows English', () => {
  assert.equal(t('pause.resume'), 'Resume');
  inLanguage('de', { de: { 'pause.resume': 'Weiter', 'common.back': '' } }, () => {
    assert.equal(t('pause.resume'), 'Weiter');
    assert.equal(t('common.back'), 'Back', 'an empty entry counts as not translated');
    assert.equal(t('pause.title'), 'Paused', 'a key the table lacks shows English');
    assert.equal(t('battle.itemUsed', { name: 'Oel' }), 'You used Oel.');
  });
  assert.equal(t('pause.resume'), 'Resume', 'nothing leaks after the project is closed');
});

test('a project table overrides a built-in table key by key, and the rest of the built-in table still shows', () => {
  inLanguage('es', { es: { 'pause.resume': 'Continuar' } }, () => {
    assert.equal(t('pause.resume'), 'Continuar');
    assert.equal(t('pause.title'), 'Pausa', 'the built-in Spanish is kept for every other key');
  });
  assert.equal(INTERFACE_TABLES.es!['pause.resume'], 'Seguir', 'the built-in table itself is not changed');
});

test('a table for one language never shows in another', () => {
  inLanguage('es', { fr: { 'pause.resume': 'Reprendre' } }, () => assert.equal(t('pause.resume'), 'Seguir'));
  inLanguage('en', { fr: { 'pause.resume': 'Reprendre' } }, () => assert.equal(t('pause.resume'), 'Resume'));
});

test('interface keys live in their own namespaces, apart from the project text keys', () => {
  for (const key of interfaceKeys()) assert.ok(isInterfaceKey(key), `${key} is in no interface namespace; add its first word to INTERFACE_NAMESPACES`);
  for (const word of INTERFACE_NAMESPACES) assert.ok(interfaceKeys().some(k => k.startsWith(`${word}.`)), `no key uses the namespace ${word}`);
  for (const key of ['species.a.name', 'moves.a.name', 'items.a.name', 'tasks.a.name', 'events.a.steps[0].pages[0]', 'maps.m.regions[0].name', 'world.regions[0].name']) assert.equal(isInterfaceKey(key), false, key);
  assert.equal(isInterfaceKey('verb'), false);
  assert.equal(isInterfaceKey('verbs.x'), false);
});

test('Tickwood\'s French table translates every interface key, in words and in values', () => {
  const { stored, maps } = tickwood();
  const project = bootFromDisk('tickwood').project;
  assert.deepEqual(missingInterfaceStrings(languagesOf(project), tables()).filter(m => m.language === 'fr'), [{ language: 'fr', missing: [] }]);
  assert.deepEqual(interfaceKeys().filter(k => !fr()[k]), []);
  assert.deepEqual(checkInterfaceStrings(tables()), [], 'every {name} of the English is in the French');
  assert.deepEqual(checkStrings(project, maps, tables(), EXACT), [], 'no stale key, with the exact list of interface keys');
  assert.deepEqual(staleStrings(project, maps, tables(), EXACT), []);
  assert.doesNotThrow(() => bootProject(stored, { maps, strings: tables() }), 'the project still boots with interface words in its table');
  const same = interfaceKeys().filter(k => fr()[k] === INTERFACE_TABLES.en![k]);
  assert.ok(same.length <= 8, `most keys differ from English; these are the same: ${same.join(', ')}`);
});

test('menus, growth and settings read in French in Tickwood', () => {
  const { state } = bootFromDisk('tickwood');
  inLanguage('fr', tables(), () => {
    const pause = createPauseMenu();
    assert.equal(pause.title, 'Pause');
    assert.deepEqual(pause.items.map(i => i.label), ['Groupe', 'Sac', 'Index', 'Carnet', 'Réserve', 'Carte du monde', 'Sauvegarder', 'Réglages', 'Reprendre']);
    const growth = growthLines({ type: 'creature-changed', from: 'cogsprout', into: 'cogbloom', level: 14, where: 'party', index: 0, learned: ['cog-whirl'], pending: [] }, state);
    assert.deepEqual(growth, ['Ton Cogsprout s\'est accordé à sa terre. Voici Cogbloom !', 'Cogbloom connaît maintenant Tourbillon d\'engrenage.']);
    let values = { defaultView: 'topdown', fov: 66.8, turnSpeed: 1, headBob: false, fixedHorizon: false, reducedMotion: false, stageCues: false, volume: 1, muted: false, highContrast: false, prompt: true, groundDisplay: true, gpuGround: false, hintsSeen: [] } as ReturnType<SettingsEnv['values']>;
    let language = 'fr';
    const env: SettingsEnv = { values: () => values, change: p => { values = { ...values, ...p }; }, languages: ['en', 'es', 'fr'], language: () => language, chooseLanguage: c => { language = c; } };
    const settings = createSettingsScreen(env);
    assert.equal(settings.title, 'Réglages');
    assert.deepEqual(settings.items.map(i => i.label), ['Départ: Vue de dessus', 'Champ de vision: 67', 'Rotation: 1.00', 'Balancement: non', 'Horizon fixe: non', 'Mouvement réduit: non', 'Marques d\'étape: non', 'Contraste élevé: non', 'Invite d\'action: oui', 'Affichage au sol: oui', 'Sol par le GPU: non', 'Conseils: 0 sur 4 montrés', 'Langue: Français', 'Volume: 100%', 'Muet: non', 'Retour']);
    assert.equal(settings.items[0]!.detail, 'Où commence la partie');
  });
  assert.equal(createPauseMenu().title, 'Paused');
});

test('the French menu draws without a missing-glyph mark, and every French interface word is a letter the font has', () => {
  resetMissingGlyphs();
  inLanguage('fr', tables(), () => {
    const stack = openMenu(createPauseMenu());
    stepMenu(stack, NO_MENU_INPUT, 1 / 60);
    const frame = createFrame(240, 160);
    assert.ok(drawMenu(frame, stack));
    assert.ok(topScreen(stack)!.items.length > 5);
    for (const key of interfaceKeys()) assert.doesNotThrow(() => drawText(frame, t(key, { name: 'N', reason: 'r', key: 'K', view: 'v', vigor: 1, max: 2, stored: 0, level: 'l', percent: 5, hue: 3, force: 1, guard: 1, pace: 1, moves: 'm', from: 'a', into: 'b' }), 0, 0, [1, 1, 1], { strict: true }), key);
  });
  assert.deepEqual(missingGlyphs(), []);
});

test('the validator and the studio name the keys a declared language lacks', () => {
  const { maps } = tickwood();
  const project = { ...bootFromDisk('tickwood').project, languages: { default: 'en', others: ['es', 'fr', 'de'] } };
  const partial = { ...tables(), de: { 'pause.resume': 'Weiter', 'species.paletick.name': 'Paletick' } };
  const found = warnings(project, maps, partial);
  const german = found.filter(w => w.path === 'strings/de.json');
  assert.equal(german.length, 2, 'one warning for the interface words, one for the project text');
  const words = german.find(w => /interface/.test(w.message))!;
  assert.match(words.message, new RegExp(`${interfaceKeys().length - 1} keys`), 'it counts the keys without words (resume has them)');
  for (const key of interfaceKeys().filter(k => k !== 'pause.resume')) assert.ok(words.message.includes(key), `it names ${key}`);
  assert.deepEqual(words.message.slice(words.message.indexOf('English for ') + 12, -1).split(', '), interfaceKeys().filter(k => k !== 'pause.resume'), 'exactly the keys without words, in the order of the English table');
  assert.ok(german.some(w => /translation and show in the default language|no 'de' translation/.test(w.message)));
  assert.deepEqual(found.filter(w => w.path === 'strings/fr.json' || w.path === 'strings/es.json'), [], 'French and Spanish lack nothing');
  assert.deepEqual(missingInterfaceStrings({ default: 'en', others: ['es'] }, {}), [{ language: 'en', missing: [] }, { language: 'es', missing: [] }], 'the built-in Spanish needs no table');
  assert.ok(missingStrings(project, maps, partial as never).find(m => m.language === 'de')!.missing.length > 100);
});

test('the default language has no table, so its interface words are the built-in ones and a missing language is reported against them', () => {
  const report = missingInterfaceStrings({ default: 'de', others: [] }, { de: { 'pause.resume': 'Weiter' } });
  assert.equal(report[0]!.missing.length, interfaceKeys().length, 'a default language table is not read: the project text is already in that language');
});

test('a misspelt interface key and words that drop a value are problems', () => {
  const { maps } = tickwood();
  const project = bootFromDisk('tickwood').project;
  const bad = { ...tables(), fr: { ...fr(), 'pause.titel': 'Pause', 'battle.itemUsed': 'Tu as utilisé un objet.', 'growth.learned': '{name} connaît {moves} et {extra}.' } };
  const problems = [...checkStrings(project, maps, bad, EXACT), ...checkInterfaceStrings(bad)].map(p => p.path).sort();
  assert.deepEqual(problems, ['strings/fr.json#battle.itemUsed', 'strings/fr.json#growth.learned', 'strings/fr.json#pause.titel']);
  assert.deepEqual(checkInterfaceStrings({ fr: { 'pause.resume': 7 as never } }), [], 'a value that is not text is checkStrings\' business');
  assert.deepEqual(checkStrings(project, maps, { ...tables(), fr: { ...fr(), 'pause.title': 7 as never } }, EXACT).map(p => p.path), ['strings/fr.json#pause.title']);
});
