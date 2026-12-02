// The new-game wizard: its form logic, its calls to the studio's local server (the real routes, asked directly) and its page,
// driven through a stand-in page (tests/support/fakedom.ts). The goal: four choices make a valid game folder and open it.

import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { Readable } from 'node:stream';
import { after, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
// @ts-expect-error plain JavaScript tool module without declarations
import { checkFolder } from '../tools/new-game.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { playerHandler, studioHandler } from '../tools/serve.mjs';
import { type FakeElement, installFakeDom } from './support/fakedom.ts';
import { projectDir } from './support/project.ts';
import { waitFor, waitForText } from './support/wait.ts';
import { chooseGame, gameHref } from '../src/app/games.ts';
import { MAX_ID, NEW_GAME_VALUE, createNewGameClient, formProblems, idFromName, idOf, parseLanguages, parseOptions, requestOf, startChoices, type StartOptions, type WizardForm } from '../src/app/newGame.ts';
import { mountNewGame } from '../src/app/newGamePanel.ts';
import { NO_SERVER } from '../src/studio/local.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const scratch = mkdtempSync(join(tmpdir(), 'frontier-wizard-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

type Handler = (req: unknown, res: unknown) => Promise<void>;
const fetchTo = (handler: Handler) => async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
  let status = 0;
  let text = '';
  const res = { writeHead(s: number) { status = s; }, end(body: string | Uint8Array) { text = Buffer.from(body).toString('utf8'); } };
  const req = Object.assign(Readable.from(init.body === undefined ? [] : [Buffer.from(init.body)]), { url, method: init.method ?? 'GET', headers: { host: '127.0.0.1:5173', ...(init.headers ?? {}) } });
  await handler(req, res);
  return { ok: status >= 200 && status < 300, status, headers: { get: () => null }, text: async () => text };
};

/** A repository's worth of skeletons and one game, so a wizard can make folders without touching the real games/. */
function miniRoot(name: string): string {
  const root = join(scratch, name);
  mkdirSync(join(root, 'games'), { recursive: true });
  cpSync(join(ROOT, 'templates'), join(root, 'templates'), { recursive: true });
  cpSync(projectDir(), join(root, 'games', 'starter'), { recursive: true, filter: s => !/^(recordings|build)(\/|$)/.test(relative(projectDir(), s)) });
  writeFileSync(join(root, 'studio.json'), JSON.stringify({ defaultGame: 'starter' }));
  return root;
}

const OPTIONS: StartOptions = { templates: ['blank', 'first-route'], games: [{ id: 'starter', name: 'Starter' }, { id: 'saltwrack', name: 'saltwrack' }] };
const FORM: WizardForm = { name: 'My Game', id: '', start: 'template:blank', languages: '', hue: null };

test('an id comes from a name: lowercase letters and digits, one hyphen between runs, none at the ends', () => {
  assert.equal(idFromName('My Game'), 'my-game');
  assert.equal(idFromName('  The  Reed—Way! 2 '), 'the-reed-way-2');
  assert.equal(idFromName('Épée & Café'), 'epee-cafe');
  assert.equal(idFromName('***'), '');
  assert.ok(idFromName('x'.repeat(100)).length <= MAX_ID);
  assert.equal(idFromName('a'.repeat(39) + ' b'), 'a'.repeat(39), 'cut at the limit, no hyphen left at the end');
  assert.equal(idOf({ ...FORM, id: ' mine ' }), 'mine');
  assert.equal(idOf(FORM), 'my-game');
});

test('languages are read as codes, blank is none, and the start choices are skeletons then forks', () => {
  assert.deepEqual(parseLanguages('es, fr  PT-BR;de'), ['es', 'fr', 'pt-br', 'de']);
  assert.equal(parseLanguages('  ,, '), null);
  assert.deepEqual(startChoices(OPTIONS), [
    { value: 'template:blank', label: 'A new game from the blank skeleton' },
    { value: 'template:first-route', label: 'A new game from the first-route skeleton' },
    { value: 'game:starter', label: 'A fork of Starter (starter)' },
    { value: 'game:saltwrack', label: 'A fork of saltwrack' },
  ]);
});

test('the form says what is wrong, in sentences, and a good form has none', () => {
  assert.deepEqual(formProblems(FORM, OPTIONS), []);
  assert.deepEqual(formProblems({ ...FORM, languages: 'es, fr', hue: 120, start: 'game:starter' }, OPTIONS), []);
  const bad = (patch: Partial<WizardForm>) => formProblems({ ...FORM, ...patch }, OPTIONS).join(' | ');
  assert.match(bad({ name: ' ' }), /needs a name/);
  assert.match(bad({ name: 'x'.repeat(81) }), /at most 80/);
  assert.match(bad({ name: '***' }), /no letters or digits/);
  assert.match(bad({ id: 'Bad Id' }), /not a valid id/);
  assert.match(bad({ id: 'starter' }), /already a game 'starter'/);
  assert.match(bad({ name: 'Starter' }), /already a game 'starter'/, 'a name that makes a taken id is caught too');
  assert.match(bad({ start: 'template:nope' }), /Choose a skeleton or a game/);
  assert.match(bad({ start: '' }), /Choose a skeleton or a game/);
  assert.match(bad({ languages: 'es, English' }), /'english' is not a language code/);
  assert.match(bad({ languages: 'es, es' }), /listed twice/);
  assert.match(bad({ languages: 'en' }), /English is the default/);
  assert.match(bad({ languages: 'a1, b2, c3, d4, e5, f6, g7, h8, i9' }), /language code|at most 8/);
  assert.match(bad({ hue: 360 }), /from 0 up to, not including, 360/);
  assert.match(bad({ hue: -1 }), /from 0 up to/);
});

test('the request is what the server takes: a skeleton or a fork, and only the choices that were made', () => {
  assert.deepEqual(requestOf(FORM), { id: 'my-game', name: 'My Game', template: 'blank' });
  assert.deepEqual(requestOf({ ...FORM, id: 'mine', start: 'game:saltwrack', languages: 'es, fr', hue: 0 }), { id: 'mine', name: 'My Game', from: 'saltwrack', languages: ['es', 'fr'], hue: 0 });
});

test('the client asks the real routes: what to start from, then the game, which is valid and is what the studio then lists', async () => {
  const root = miniRoot('client-root');
  const client = createNewGameClient(fetchTo(studioHandler(root)));
  const options = await client.options();
  assert.deepEqual(options.templates, ['blank', 'first-route', 'no-battles']);
  assert.deepEqual(options.games.map(g => g.id), ['starter']);
  const form: WizardForm = { name: 'Moss Hollow', id: '', start: 'template:blank', languages: 'es', hue: 150 };
  assert.deepEqual(formProblems(form, options), []);
  const made = await client.create(requestOf(form));
  assert.equal(made.id, 'moss-hollow');
  assert.deepEqual(checkFolder(join(root, 'games', 'moss-hollow')), []);
  assert.equal((await client.options()).games.some(g => g.id === 'moss-hollow'), true);
  // The address that opens it is the one the picker uses, and the page's own rule finds the game there.
  const index = JSON.parse(await (await fetchTo(studioHandler(root))('/games/index.json')).text());
  assert.equal(chooseGame(gameHref('moss-hollow').slice(gameHref('moss-hollow').indexOf('?')), index).kind, 'game');
  // A name that is taken is the server's sentence, whole.
  await assert.rejects(() => client.create(requestOf({ ...form, name: 'Moss Hollow' })), /already exists/);
});

test('a studio with no local server says so when the wizard asks: a static host answers 404 for the route, and the answer is read as it is', async () => {
  const staticHost = join(scratch, 'static-host');
  mkdirSync(staticHost, { recursive: true });
  const none = createNewGameClient(fetchTo(playerHandler(staticHost)));
  await assert.rejects(() => none.options(), { message: NO_SERVER });
  await assert.rejects(() => none.create({ id: 'x', name: 'X', template: 'blank' }), { message: NO_SERVER });
  assert.throws(() => parseOptions({ ok: true, templates: 'blank', games: [] }), /does not understand/);
  assert.throws(() => parseOptions({ ok: true, templates: ['blank'], games: [{ id: 1 }] }), /does not understand/);
  assert.deepEqual(parseOptions({ ok: true, templates: ['blank'], games: [{ id: 'a', name: 'A' }] }), { templates: ['blank'], games: [{ id: 'a', name: 'A' }] });
});

// ---- The page ----

const field = (panel: FakeElement, label: string): FakeElement => {
  const hit = panel.find(e => e.attributes.get('aria-label') === label)[0];
  if (!hit) throw new Error(`no control labelled '${label}'`);
  return hit;
};
const type = (control: FakeElement, value: string) => { control.value = value; control.dispatch('input'); };

function mountPage(handler: Handler) {
  const dom = installFakeDom();
  const g = globalThis as Record<string, unknown>;
  const saved = g.fetch;
  g.fetch = fetchTo(handler);
  const panel = document.createElement('div') as unknown as FakeElement;
  panel.hidden = true;
  const opened: string[] = [];
  const wizard = mountNewGame(panel as unknown as HTMLElement, href => void opened.push(href));
  const ready = () => waitFor(() => panel.find(e => e.attributes.get('aria-label') === 'Name of the game').length > 0, 'the new-game form');
  return { panel, opened, wizard, ready, done() { g.fetch = saved; dom.restore(); } };
}

test('four choices make a valid game folder and open it', async () => {
  const root = miniRoot('page-root');
  const page = mountPage(studioHandler(root));
  try {
    assert.equal(page.panel.hidden, true);
    page.wizard.open();
    assert.equal(page.panel.hidden, false);
    await page.ready();
    assert.match(page.panel.textContent, /New game/);
    // The four choices: a name, what to start from, other languages, a signature hue.
    type(field(page.panel, 'Name of the game'), 'Salt Marsh');
    assert.match(page.panel.textContent, /Folder: games\/salt-marsh/);
    const start = field(page.panel, 'Start from');
    start.value = 'game:starter';
    start.dispatch('change');
    type(field(page.panel, 'Other languages'), 'fr');
    const on = field(page.panel, 'Set a signature hue');
    on.checked = true;
    on.dispatch('change');
    type(field(page.panel, 'Signature hue'), '300');
    page.panel.byText('Create and open').click();
    await waitFor(() => page.opened.length > 0, 'the created game to open');
    assert.deepEqual(page.opened, ['?game=salt-marsh']);
    assert.equal(page.panel.hidden, true, 'the wizard closes when the game is open');
    const dir = join(root, 'games', 'salt-marsh');
    assert.deepEqual(checkFolder(dir), []);
    const project = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
    assert.deepEqual([project.id, project.name, project.languages], ['salt-marsh', 'Salt Marsh', { default: 'en', others: ['fr'] }]);
    const map = JSON.parse(readFileSync(join(dir, 'maps', `${project.world.start.map}.json`), 'utf8'));
    assert.equal(map.regions[0].hue, 300);
    assert.ok(existsSync(join(dir, 'strings', 'fr.json')));
  } finally {
    page.done();
  }
});

test('the page keeps the form and lists the problems when a choice is wrong, and makes nothing', async () => {
  const root = miniRoot('page-bad-root');
  const page = mountPage(studioHandler(root));
  try {
    page.wizard.open();
    await page.ready();
    type(field(page.panel, 'Name of the game'), 'Taken');
    type(field(page.panel, 'Folder name (id)'), 'starter');
    type(field(page.panel, 'Other languages'), 'es, nope1');
    page.panel.byText('Create and open').click();
    await waitForText(() => page.panel.textContent, /already a game 'starter'/);
    assert.match(page.panel.textContent, /already a game 'starter'/);
    assert.match(page.panel.textContent, /not a language code/);
    assert.deepEqual(page.opened, []);
    assert.equal(page.panel.hidden, false);
    assert.equal(field(page.panel, 'Name of the game').value, 'Taken', 'what was typed is still there');
    assert.equal(existsSync(join(root, 'games', 'taken')), false);
  } finally {
    page.done();
  }
});

test('the page shows the server\'s own sentence when it refuses, and the form stays open', async () => {
  const root = miniRoot('page-refuse-root');
  const real = studioHandler(root);
  // The folder appears between the wizard's check and its request, so the server is the one to refuse.
  const racing: Handler = async (req, res) => {
    if ((req as { method?: string }).method === 'POST') mkdirSync(join(root, 'games', 'quick'), { recursive: true });
    return real(req, res);
  };
  const page = mountPage(racing);
  try {
    page.wizard.open();
    await page.ready();
    type(field(page.panel, 'Name of the game'), 'Quick');
    page.panel.byText('Create and open').click();
    await waitForText(() => page.panel.textContent, /already exists/);
    assert.match(page.panel.textContent, /games\/quick already exists|quick already exists|already exists/);
    assert.deepEqual(page.opened, []);
    assert.equal(page.panel.hidden, false);
  } finally {
    page.done();
  }
});

test('a studio with no local server says so in the wizard, with nothing to fill in', async () => {
  const staticHost = join(scratch, 'static-host-page');
  mkdirSync(staticHost, { recursive: true });
  const handle: Handler = playerHandler(staticHost);
  const page = mountPage(async (request, response) => {
    await delay(25);
    await handle(request, response);
  });
  try {
    page.wizard.open();
    await waitForText(() => page.panel.textContent, NO_SERVER);
    assert.ok(page.panel.textContent.includes(NO_SERVER));
    assert.equal(page.panel.find(e => e.tag === 'input').length, 0);
  } finally {
    page.done();
  }
});

test('the picker\'s last entry is the wizard, and it is not a game id', () => {
  assert.equal(NEW_GAME_VALUE, '__new-game__');
  assert.equal(chooseGame(`?game=${NEW_GAME_VALUE}`, { default: 'starter', games: [{ id: 'starter', name: 'Starter', path: 'games/starter/' }] }).kind, 'unknown');
});
