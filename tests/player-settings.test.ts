// The exported player's settings: kept per game, chosen through the pause menu's Settings screen, applied from the
// first frame of the next visit. Everything here runs in Node: the store takes a fake storage, the menu is stepped by
// hand, and the page's own code (src/player/main.ts) only wires the browser to these parts.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseStart } from '../src/player/language.ts';
import { pauseEnv, rebuildPauseMenu } from '../src/studio/playtest/pause-env.ts';
import { bootFromDisk } from './support/project.ts';
import { createPauseController } from '../src/player/pause.ts';
import { playerSettingsEnv, settingsValues } from '../src/player/settings-env.ts';
import { createFrame } from '../src/render/frame.ts';
import { DEFAULT_FOV, FOV_MAX, FOV_MIN, TURN_MAX, TURN_MIN } from '../src/render/comfort.ts';
import { STORAGE_KEY, createSettingsStore, playerSettingsKey, type KeyValueStorage } from '../src/settings/store.ts';
import { NO_MENU_INPUT, openMenu, stepMenu, topScreen, type MenuInput, type MenuStack } from '../src/ui/menu.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { createSettingsScreen, stepFov, stepTurn, stepVolume } from '../src/ui/screens/settings.ts';
import { INTERFACE_TABLES, getLanguage, interfaceKeys, onLanguage, setLanguage, t } from '../src/ui/strings.ts';
import { NO_MENU_LEVELS } from '../src/input/interface.ts';

const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const quiet = () => false;
const press = (stack: MenuStack, ...buttons: (keyof MenuInput)[]) => {
  const input = { ...NO_MENU_INPUT } as Record<string, boolean>;
  for (const b of buttons) input[b] = true;
  stepMenu(stack, input as unknown as MenuInput, 1 / 60);
  stepMenu(stack, NO_MENU_INPUT, 1 / 60);
};
const labels = (s: MenuStack): string[] => topScreen(s)!.items.map(i => i.label);
const goTo = (s: MenuStack, prefix: string): void => {
  const screen = topScreen(s)!;
  for (let i = 0; i < screen.items.length && !screen.items[screen.cursor]!.label.startsWith(prefix); i++) press(s, 'down');
  assert.ok(screen.items[screen.cursor]!.label.startsWith(prefix), `the cursor reached '${prefix}': ${labels(s).join(' | ')}`);
};

test('each game keeps its own record, and the studio\'s record is another', () => {
  assert.notEqual(playerSettingsKey('starter'), playerSettingsKey('tickwood'));
  assert.notEqual(playerSettingsKey('starter'), STORAGE_KEY);
  const storage = memory();
  const a = createSettingsStore(() => storage, quiet, playerSettingsKey('starter'));
  const b = createSettingsStore(() => storage, quiet, playerSettingsKey('tickwood'));
  a.update({ volume: 0.3, defaultView: 'chase', stageCues: true });
  b.update({ muted: true });
  assert.deepEqual([...storage.data.keys()].sort(), [playerSettingsKey('starter'), playerSettingsKey('tickwood')].sort());
  const again = createSettingsStore(() => storage, quiet, playerSettingsKey('starter')).get();
  assert.deepEqual([again.volume, again.defaultView, again.stageCues, again.muted], [0.3, 'chase', true, false]);
  const other = createSettingsStore(() => storage, quiet, playerSettingsKey('tickwood')).get();
  assert.deepEqual([other.volume, other.muted, other.defaultView], [1, true, 'topdown']);
  assert.equal(createSettingsStore(() => storage, quiet).get().volume, 1, 'the studio\'s default key is untouched');
});

test('the pause menu of the player lists only what is real, and Settings opens the real screen', () => {
  const store = createSettingsStore(() => memory(), quiet, playerSettingsKey('g'));
  const env = playerSettingsEnv(store, {});
  const menu = openMenu(createPauseMenu({ onlyReal: true, settings: env }));
  assert.deepEqual(labels(menu), ['Settings', 'Resume']);
  press(menu, 'confirm');
  assert.equal(topScreen(menu)!.title, 'Settings');
  assert.ok(labels(menu).some(l => l.startsWith('View at start')));
  // The studio's menu, with no environment, is as it was: every destination, Settings a placeholder.
  const studio = openMenu(createPauseMenu());
  assert.deepEqual(labels(studio), ['Party', 'Bag', 'Index', 'Journal', 'Storage', 'World map', 'Save', 'Settings', 'Resume']);
});

test('the settings screen changes each row, shows the change at once, and the store keeps it', () => {
  const storage = memory();
  const store = createSettingsStore(() => storage, quiet, playerSettingsKey('g'));
  const menu = openMenu(createSettingsScreen(playerSettingsEnv(store, {})));
  // View at start: from above, to chase, to first person, round again.
  assert.equal(labels(menu)[0], 'View at start: Top-down');
  press(menu, 'right');
  assert.equal(labels(menu)[0], 'View at start: Chase');
  assert.equal(store.get().defaultView, 'chase');
  press(menu, 'confirm');
  assert.equal(store.get().defaultView, 'firstperson');
  press(menu, 'left');
  press(menu, 'left');
  assert.equal(store.get().defaultView, 'topdown');
  // Comfort.
  goTo(menu, 'Field of view');
  press(menu, 'right');
  assert.equal(store.get().fov, stepFov(DEFAULT_FOV, 1));
  goTo(menu, 'Turn speed');
  press(menu, 'right');
  assert.equal(store.get().turnSpeed, 1.25);
  for (const [row, key] of [['Head bob', 'headBob'], ['Fixed horizon', 'fixedHorizon'], ['Reduced motion', 'reducedMotion'], ['Stage marks', 'stageCues'], ['Mute', 'muted']] as const) {
    goTo(menu, row);
    const before = store.get()[key];
    press(menu, 'confirm');
    assert.equal(store.get()[key], !before, row);
    assert.match(labels(menu).find(l => l.startsWith(row))!, new RegExp(`: ${before ? 'off' : 'on'}$`));
  }
  goTo(menu, 'Volume');
  press(menu, 'left');
  assert.equal(store.get().volume, 0.9);
  assert.equal(labels(menu).find(l => l.startsWith('Volume')), 'Volume: 90%');
  // What was chosen is on disk for the next visit.
  const next = createSettingsStore(() => storage, quiet, playerSettingsKey('g')).get();
  assert.deepEqual(settingsValues(next), settingsValues(store.get()));
  assert.equal(next.headBob, true);
});

test('stepped rows stay within their ranges and on their steps', () => {
  assert.equal(stepFov(FOV_MIN, -1), FOV_MIN);
  assert.equal(stepFov(FOV_MAX, 1), FOV_MAX);
  assert.equal(stepFov(66.8, 1), 70);
  assert.equal(stepTurn(TURN_MIN, -1), TURN_MIN);
  assert.equal(stepTurn(TURN_MAX, 1), TURN_MAX);
  assert.equal(stepVolume(0, -1), 0);
  assert.equal(stepVolume(1, 1), 1);
  assert.equal(stepVolume(0.7, 1), 0.8);
  assert.equal(stepVolume(0.30000000000000004, -1), 0.2);
});

test('the language row appears when the game offers two, changes the words at once and is kept for the next visit', () => {
  const project = { languages: { default: 'en', others: ['es'] } };
  const storage = memory();
  const store = createSettingsStore(() => storage, quiet, playerSettingsKey('g'));
  setLanguage('en');
  try {
    const menu = openMenu(createSettingsScreen(playerSettingsEnv(store, project)));
    goTo(menu, 'Language');
    assert.equal(labels(menu).find(l => l.startsWith('Language')), 'Language: English');
    press(menu, 'right');
    assert.equal(getLanguage(), 'es');
    assert.equal(store.get().language, 'es');
    assert.equal(t('settings.language'), 'Idioma');
    assert.equal(labels(menu).find(l => l.startsWith('Idioma')), 'Idioma: Español');
    // The next visit starts in it, with nothing in the address.
    const start = chooseStart({ query: { lang: null, view: null }, gameSettings: storage.getItem(playerSettingsKey('g')), rememberedLanguage: null, studioSettings: null, preferred: ['en-US'] }, project);
    assert.equal(start.language, 'es');
    // A game with one language has no such row.
    const single = openMenu(createSettingsScreen(playerSettingsEnv(store, {})));
    assert.ok(!labels(single).some(l => /^(Language|Idioma)/.test(l)));
  } finally {
    setLanguage('en');
  }
});

test('the screen says why settings are not being kept', () => {
  const blocked = (): KeyValueStorage => { throw new Error('storage is blocked'); };
  const store = createSettingsStore(blocked, quiet, playerSettingsKey('g'));
  const screen = createSettingsScreen(playerSettingsEnv(store, {}));
  assert.match(screen.body ?? '', /cannot be kept in this browser/);
  const fine = createSettingsScreen(playerSettingsEnv(createSettingsStore(() => memory(), quiet), {}));
  assert.equal(fine.body, undefined);
});

test('the start: the address wins, then this game\'s settings, then what the studio saved, then the browser', () => {
  const project = { languages: { default: 'en', others: ['es', 'fr'] } };
  const game = JSON.stringify({ language: 'fr', defaultView: 'chase' });
  const studio = JSON.stringify({ language: 'es', defaultView: 'firstperson' });
  const none = { lang: null, view: null };
  const base = { query: none, gameSettings: null, rememberedLanguage: null, studioSettings: null, preferred: [] as string[] };
  assert.deepEqual(chooseStart(base, project), { language: 'en', view: null, remember: null });
  assert.deepEqual(chooseStart({ ...base, preferred: ['es-MX'] }, project), { language: 'es', view: null, remember: null });
  assert.deepEqual(chooseStart({ ...base, studioSettings: studio, preferred: ['fr'] }, project), { language: 'es', view: 'firstperson', remember: null });
  assert.deepEqual(chooseStart({ ...base, studioSettings: studio, gameSettings: game }, project), { language: 'fr', view: 'chase', remember: null });
  assert.deepEqual(chooseStart({ ...base, studioSettings: studio, gameSettings: game, rememberedLanguage: 'es' }, project), { language: 'fr', view: 'chase', remember: null }, 'a choice made in the menu beats an old remembered one');
  assert.deepEqual(chooseStart({ ...base, rememberedLanguage: 'es', studioSettings: studio }, project).language, 'es');
  assert.deepEqual(chooseStart({ ...base, gameSettings: game, query: { lang: 'es', view: 'topdown' } }, project), { language: 'es', view: 'topdown', remember: 'es' }, 'the address wins and is kept');
  assert.deepEqual(chooseStart({ ...base, query: { lang: 'de', view: 'sideways' } }, project), { language: 'en', view: null, remember: null }, 'a language the game lacks and a view that is not one are ignored');
});

test('the pause controller: Tab or P opens, the keys and the pad drive it, a blocking screen stops the world, Resume closes', () => {
  let allowed = true;
  const store = createSettingsStore(() => memory(), quiet, playerSettingsKey('g'));
  const pause = createPauseController(() => createPauseMenu({ onlyReal: true, settings: playerSettingsEnv(store, {}) }), () => allowed);
  assert.equal(pause.tick(1 / 60, NO_MENU_LEVELS), false, 'closed: the world runs');
  allowed = false;
  assert.equal(pause.key('Tab', true), false, 'not now (a battle or a box is up)');
  assert.equal(pause.open, false);
  allowed = true;
  assert.equal(pause.key('KeyW', true), false, 'an ordinary key is not the menu\'s');
  assert.equal(pause.key('KeyP', true), true);
  assert.equal(pause.open, true);
  pause.key('KeyP', false);
  assert.equal(pause.tick(1 / 60, NO_MENU_LEVELS), true, 'open: the world waits');
  // Confirm on Settings (the first row), by key, then a change by the pad's right button.
  pause.key('Enter', true);
  assert.equal(pause.tick(1 / 60, NO_MENU_LEVELS), true);
  pause.key('Enter', false);
  pause.tick(1 / 60, NO_MENU_LEVELS);
  pause.tick(1 / 60, { ...NO_MENU_LEVELS, right: true });
  pause.tick(1 / 60, NO_MENU_LEVELS);
  assert.equal(store.get().defaultView, 'chase');
  const frame = createFrame(320, 200);
  const before = frame.data.slice();
  pause.draw(frame);
  assert.notDeepEqual(frame.data, before, 'the menu is drawn over the frame');
  // Cancel twice (back out of Settings, then the menu itself is on Resume: cancel closes the pause menu's root).
  pause.key('Escape', true);
  pause.tick(1 / 60, NO_MENU_LEVELS);
  pause.key('Escape', false);
  pause.tick(1 / 60, NO_MENU_LEVELS);
  pause.key('Escape', true);
  assert.equal(pause.tick(1 / 60, NO_MENU_LEVELS), false, 'closed again: the world runs');
  assert.equal(pause.open, false);
  const untouched = frame.data.slice();
  pause.draw(frame);
  assert.deepEqual(frame.data, untouched, 'a closed menu draws nothing');
});

test('changing the language in Settings keeps the player in Settings, on the same row, in the new words', () => {
  const project = { languages: { default: 'en', others: ['es'] } };
  const store = createSettingsStore(() => memory(), quiet, playerSettingsKey('g'));
  const pause = createPauseController(() => createPauseMenu({ onlyReal: true, settings: playerSettingsEnv(store, project) }));
  setLanguage('en');
  const off = onLanguage(() => pause.rebuild());
  const tap = (code: string, levels = NO_MENU_LEVELS) => { pause.key(code, true); pause.key(code, false); pause.tick(1 / 60, levels); pause.tick(1 / 60, NO_MENU_LEVELS); };
  try {
    pause.show();
    tap('Enter'); // into Settings
    for (let i = 0; i < 20 && !pause.screen!.items[pause.screen!.cursor]!.label.startsWith('Language'); i++) tap('ArrowDown');
    assert.match(pause.screen!.items[pause.screen!.cursor]!.label, /^Language: English$/);
    tap('ArrowRight');
    assert.equal(getLanguage(), 'es');
    assert.equal(pause.open, true, 'the menu is still open');
    assert.equal(pause.screen!.title, 'Ajustes', 'still in Settings, now named in Spanish');
    assert.equal(pause.screen!.items[pause.screen!.cursor]!.label, 'Idioma: Español', 'on the same row');
    tap('Escape');
    assert.equal(pause.screen!.title, 'Pausa', 'and Back goes to the pause menu in Spanish');
  } finally {
    off();
    setLanguage('en');
  }
});

test('a key tapped and released between two steps still counts once', () => {
  const store = createSettingsStore(() => memory(), quiet, playerSettingsKey('g'));
  const pause = createPauseController(() => createPauseMenu({ onlyReal: true, settings: playerSettingsEnv(store, {}) }));
  pause.show();
  pause.key('Enter', true);
  pause.key('Enter', false); // up again before the next step
  pause.tick(1 / 60, NO_MENU_LEVELS);
  pause.tick(1 / 60, NO_MENU_LEVELS);
  pause.key('ArrowRight', true);
  pause.key('ArrowRight', false);
  pause.tick(1 / 60, NO_MENU_LEVELS);
  pause.tick(1 / 60, NO_MENU_LEVELS);
  assert.equal(store.get().defaultView, 'chase', 'Settings opened and the first row moved on by one');
  pause.key('ArrowRight', true);
  pause.key('ArrowRight', false);
  pause.tick(1 / 60, NO_MENU_LEVELS);
  pause.tick(1 / 60, NO_MENU_LEVELS);
  assert.equal(store.get().defaultView, 'firstperson', 'a second tap is a second press, and a tap is not repeated');
});

test('every new interface string has its Spanish', () => {
  const keys = interfaceKeys().filter(k => k.startsWith('settings.'));
  assert.ok(keys.length >= 20);
  for (const k of keys) assert.ok(INTERFACE_TABLES.es![k], `es has ${k}`);
});

test('the Playtest pause menu opens the real Settings screen, and a change made there is the studio store\'s', () => {
  const g = bootFromDisk();
  const store = createSettingsStore(() => memory(), quiet); // the studio's own record
  const heard: number[] = [];
  store.onChange(() => heard.push(1)); // what the header's drawer listens to
  const menu = openMenu(createPauseMenu(pauseEnv(g.project, () => g.state, undefined, store)));
  goTo(menu, 'Settings');
  press(menu, 'confirm');
  assert.equal(topScreen(menu)!.title, 'Settings', 'the real screen, not a placeholder');
  assert.ok(labels(menu).some(l => l.startsWith('View at start')));
  press(menu, 'right');
  assert.equal(store.get().defaultView, 'chase', 'the change is in the studio store');
  assert.equal(heard.length, 1, 'the header drawer is told');
  goTo(menu, 'Volume');
  press(menu, 'left');
  assert.equal(store.get().volume, 0.9);
  // A change in the store (the drawer's) shows on the screen at once.
  store.update({ muted: true });
  assert.equal(labels(menu).find(l => l.startsWith('Mute')), 'Mute: on');
  // Without the studio's settings the menu is as it was: Settings opens its placeholder.
  const bare = openMenu(createPauseMenu(pauseEnv(g.project, () => g.state)));
  goTo(bare, 'Settings');
  press(bare, 'confirm');
  assert.match(topScreen(bare)!.body ?? '', /not built yet/);
});

test('changing the language in the Playtest pause menu keeps the player in Settings', () => {
  const g = bootFromDisk();
  const project = { ...g.project, languages: { default: 'en', others: ['es'] } };
  const store = createSettingsStore(() => memory(), quiet);
  const build = () => createPauseMenu(pauseEnv(project, () => g.state, undefined, store));
  setLanguage('en');
  try {
    let menu = openMenu(build());
    const stop = onLanguage(() => { menu = rebuildPauseMenu(menu, build); });
    goTo(menu, 'Settings');
    press(menu, 'confirm');
    goTo(menu, 'Language');
    press(menu, 'right');
    stop();
    assert.equal(store.get().language, 'es');
    assert.equal(topScreen(menu)!.title, t('settings.title'));
    assert.equal(menu.screens.length, 2);
  } finally {
    setLanguage('en');
  }
});

test('a rebuild of the Playtest pause menu does not use an item again: it stops at the destination', () => {
  const g = bootFromDisk();
  g.state.progress.inventory['mist-tonic'] = 2;
  g.state.party = [{ ...g.state.party[0]!, vigor: 5 }];
  const store = createSettingsStore(() => memory(), quiet);
  const build = () => createPauseMenu(pauseEnv(g.project, () => g.state, undefined, store));
  let menu = openMenu(build());
  goTo(menu, 'Bag');
  press(menu, 'confirm');
  press(menu, 'confirm'); // the tonic's page
  press(menu, 'confirm'); // use it on the first creature
  assert.equal(g.state.progress.inventory['mist-tonic'], 1, 'the tonic was used once');
  assert.equal(topScreen(menu)!.title, 'Used');
  menu = rebuildPauseMenu(menu, build);
  assert.equal(g.state.progress.inventory['mist-tonic'], 1, 'rebuilding did not use it again');
  assert.equal(topScreen(menu)!.title, 'Bag', 'the menu shows the destination, in the new words');
  assert.equal(menu.screens.length, 2);
});
