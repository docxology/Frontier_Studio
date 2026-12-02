// The Export workshop: its model (what it asks the studio's local server and how it shows the answer) and its page, driven
// through a stand-in page (tests/support/fakedom.ts). The server is the real one (tools/studio-api.mjs), asked directly, so a
// test here goes from the page's click to bytes in a folder; the bytes are compared with the command line's in studio-api.test.ts.

import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { Readable } from 'node:stream';
import { after, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
// @ts-expect-error plain JavaScript tool module without declarations
import { exportGame } from '../tools/export.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { playerHandler, studioHandler } from '../tools/serve.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { walk } from '../tools/lib.mjs';
import { type FakeElement, installFakeDom } from './support/fakedom.ts';
import { coreStarter, projectDir } from './support/project.ts';
import { waitForText } from './support/wait.ts';
import { exportWorkshop } from '../src/studio/export/index.ts';
import { EXPORT_KINDS, KIND_INFO, NO_SERVER, createExportClient, formatBytes, gameOfAddress, groupFiles, parseCheck, summary, writtenText } from '../src/studio/export/model.ts';
import { createProjectStore } from '../src/studio/store.ts';
import type { WorkshopContext } from '../src/studio/workshop.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const scratch = mkdtempSync(join(tmpdir(), 'frontier-export-ws-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

type Handler = (req: unknown, res: unknown) => Promise<void>;
type Init = { method?: string; headers?: Record<string, string>; body?: string };

/** A `fetch` that goes straight to the studio's request handler, as the page's would through the browser. */
const fetchTo = (handler: Handler) => async (url: string, init: Init = {}) => {
  let status = 0;
  let type = '';
  let text = '';
  const res = {
    writeHead(s: number, h: Record<string, string>) { status = s; type = h['content-type'] ?? ''; },
    end(body: string | Uint8Array) { text = Buffer.from(body).toString('utf8'); },
  };
  const req = Object.assign(Readable.from(init.body === undefined ? [] : [Buffer.from(init.body)]), { url, method: init.method ?? 'GET', headers: { host: '127.0.0.1:5173', ...(init.headers ?? {}) } });
  await handler(req, res);
  return { ok: status >= 200 && status < 300, status, headers: { get: (n: string) => (n.toLowerCase() === 'content-type' ? type : null) }, text: async () => text };
};

const folderBytes = (dir: string): Record<string, string> => Object.fromEntries((walk(dir) as string[]).map(f => [f, readFileSync(join(dir, f)).toString('base64')]));

test('the workshop is live, and the planned entry is gone', () => {
  const entry = WORKSHOPS.find(w => w.id === 'export');
  assert.ok(entry);
  assert.equal(entry, exportWorkshop);
  assert.equal(entry.status, 'live');
  assert.equal(entry.title, 'Export');
  assert.equal(entry.backlog, undefined);
});

test('the client reads a check, and shows its size, its groups and its one-line summary', async () => {
  const out = join(scratch, 'client-out');
  const client = createExportClient(fetchTo(studioHandler(ROOT, { outRoot: out })));
  assert.equal(await client.defaultGame(), 'starter');
  const check = await client.check('starter');
  assert.deepEqual([check.game, check.valid, check.problems], ['starter', true, []]);
  const direct = join(scratch, 'client-direct');
  const files: string[] = exportGame(projectDir(), direct);
  assert.deepEqual(check.files.map(f => f.path), files);
  assert.equal(summary(check), `Ready: ${files.length} files, ${formatBytes(check.bytes)}.`);
  const groups = groupFiles(check.files);
  assert.equal(groups.reduce((n, g) => n + g.files, 0), files.length);
  assert.equal(groups.reduce((n, g) => n + g.bytes, 0), check.bytes);
  assert.ok(groups.some(g => g.name === 'src/') && groups.some(g => g.name === 'maps/'));
  assert.equal(groups.at(-1)!.name, '(top level)', 'the files beside the folders come last');
  assert.match(check.credits!, /^# /);
  assert.match(check.credits!, /Apache License 2\.0/);
  assert.equal(existsSync(out), false, 'a check writes nothing');
  assert.deepEqual(Object.keys(check.destinations), [...EXPORT_KINDS]);
});

test('sizes, addresses and the words after a write', () => {
  assert.deepEqual([0, 1, 812, 1024, 42300, 5 * 1024 * 1024].map(formatBytes), ['0 bytes', '1 byte', '812 bytes', '1.0 KB', '41.3 KB', '5.0 MB']);
  assert.equal(gameOfAddress('?game=saltwrack', 'starter'), 'saltwrack');
  assert.equal(gameOfAddress('', 'starter'), 'starter');
  assert.equal(gameOfAddress('?lang=es', 'starter'), 'starter');
  for (const kind of EXPORT_KINDS) {
    assert.ok(KIND_INFO[kind].button.startsWith('Write'));
    assert.match(writtenText({ game: 'g', kind, out: '/x/out/g', relative: 'out/g', files: 1, bytes: 812 }), /^Wrote 1 file \(812 bytes\) into out\/g\./);
  }
  assert.equal(summary({ game: 'g', valid: false, problems: ['a', 'b'], files: [], bytes: 0, credits: null, destinations: { standalone: '', desktop: '', site: '' } }), '2 problems stop the export. Nothing can be written until they are fixed.');
});

test('an answer that is not the studio\'s is said plainly: a static host, a page that answers every address, a dead server, an answer of the wrong shape', async () => {
  // A static host (the site build) has no route under /_studio/, so it answers 404 with plain text.
  const staticHost = join(scratch, 'static-host');
  mkdirSync(staticHost, { recursive: true });
  await assert.rejects(() => createExportClient(fetchTo(playerHandler(staticHost))).write('starter', 'standalone'), { message: NO_SERVER });
  await assert.rejects(() => createExportClient(fetchTo(playerHandler(staticHost))).defaultGame(), { message: NO_SERVER });
  // A host that answers the route with its own page (a single-page fallback) is not the studio either.
  const fallback = join(scratch, 'fallback-host');
  mkdirSync(join(fallback, '_studio', 'export'), { recursive: true });
  writeFileSync(join(fallback, '_studio', 'export', 'check'), '<!doctype html><title>x</title>');
  await assert.rejects(() => createExportClient(fetchTo(playerHandler(fallback))).check('starter'), { message: NO_SERVER });
  // A server that is not there: a real connection to a port nothing listens on.
  const dead = createExportClient((url, init) => fetch(`http://127.0.0.1:9${url}`, init));
  await assert.rejects(() => dead.check('starter'), /could not be reached \(.*\)\. This copy of the studio has no local server/);
  // An answer of the wrong shape is refused where it is read.
  assert.throws(() => parseCheck({ ok: true, game: 'g' }), /does not understand/);
  const shape = { ok: true, game: 'g', valid: true, problems: [], files: [{ path: 'a', bytes: -1 }], bytes: 0, credits: null, destinations: { standalone: 'a', desktop: 'b', site: 'c' } };
  assert.throws(() => parseCheck(shape), /size of a that is not a count/);
  assert.throws(() => parseCheck({ ...shape, files: [{ path: 'a', bytes: 1 }], destinations: { standalone: 'a' } }), /named no folder for desktop/);
  assert.equal(parseCheck({ ...shape, files: [{ path: 'a', bytes: 1 }], bytes: 1 }).files.length, 1);
  await assert.rejects(() => createExportClient(fetchTo(studioHandler(ROOT))).write('starter', 'nope' as never), /no kind of export 'nope'/);
});

/** A repository's worth of games for the checks that break one: the starter only. */
function brokenRoot(): string {
  const root = join(scratch, 'broken-root');
  mkdirSync(join(root, 'games'), { recursive: true });
  cpSync(projectDir(), join(root, 'games', 'starter'), { recursive: true, filter: s => !/^(recordings|build)(\/|$)/.test(relative(projectDir(), s)) });
  writeFileSync(join(root, 'studio.json'), JSON.stringify({ defaultGame: 'starter' }));
  const file = join(root, 'games', 'starter', 'project.json');
  const project = JSON.parse(readFileSync(file, 'utf8'));
  project.species[0].moves = ['no-such-move'];
  project.name = 42;
  writeFileSync(file, JSON.stringify(project));
  return root;
}

test('a game that does not validate is refused with the validator\'s own sentences, in a check and in a write', async () => {
  const root = brokenRoot();
  const client = createExportClient(fetchTo(studioHandler(root, { outRoot: join(root, 'out') })));
  const check = await client.check('starter');
  assert.equal(check.valid, false);
  assert.ok(check.problems.length >= 2, check.problems.join('\n'));
  assert.ok(check.problems.some(p => /no-such-move/.test(p)));
  assert.ok(check.problems.some(p => /^name/.test(p)));
  assert.deepEqual(check.files, []);
  assert.equal(check.credits, null);
  await assert.rejects(() => client.write('starter', 'standalone'), error => {
    assert.equal((error as Error).message, check.problems.join('\n'), 'the write says exactly what the check said');
    return true;
  });
  assert.equal(existsSync(join(root, 'out')), false);
});

// ---- The page ----

function mountPage(options: { handler: Handler; search?: string; dirty?: boolean }) {
  const dom = installFakeDom();
  const g = globalThis as Record<string, unknown>;
  const savedFetch = g.fetch;
  g.fetch = fetchTo(options.handler);
  dom.window.location = { search: options.search ?? '' };
  const { stored, maps } = coreStarter();
  const store = createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
  if (options.dirty) store.update(project => ({ ...(project as Record<string, unknown>), name: 'Changed' }));
  const failures: unknown[] = [];
  const context: WorkshopContext = { store, settings: undefined as never, fail: e => void failures.push(e), keep: <T,>(_k: string, create: () => T): T => create() };
  const host = document.createElement('div') as unknown as FakeElement;
  const unmount = exportWorkshop.mount(host as unknown as HTMLElement, context);
  return {
    host, failures,
    text: () => host.textContent,
    done() { unmount(); g.fetch = savedFetch; dom.restore(); },
  };
}

test('the page checks the game on opening and shows the contents, the credits and the three ways to write it', async () => {
  const page = mountPage({ handler: studioHandler(ROOT, { outRoot: join(scratch, 'page-out') }) });
  try {
    assert.match(page.text(), /Checking…/);
    await waitForText(page.text, /Ready: \d+ files, /);
    const text = page.text();
    assert.match(text, /Game: starter/);
    assert.match(text, /Ready: \d+ files, /);
    assert.match(text, /What an export holds/);
    assert.match(text, /src\//);
    assert.match(text, /The credits it writes/);
    assert.match(text, /Apache License 2\.0/);
    for (const kind of EXPORT_KINDS) assert.ok(text.includes(KIND_INFO[kind].button), kind);
    assert.match(text, /out\/starter-desktop|starter-desktop/);
    assert.deepEqual(page.failures, []);
  } finally {
    page.done();
  }
});

test('the page writes a standalone game when asked, and the folder is the command line\'s export', async () => {
  const out = join(scratch, 'page-write-out');
  const page = mountPage({ handler: studioHandler(ROOT, { outRoot: out }), search: '?game=starter' });
  try {
    await waitForText(page.text, /Ready: \d+ files, /);
    const button = page.host.byText(KIND_INFO.standalone.button);
    button.click();
    await waitForText(page.text, /Wrote \d+ files \(/);
    assert.match(page.text(), /Wrote \d+ files \(/);
    assert.match(page.text(), /Serve that folder/);
    const direct = join(scratch, 'page-direct');
    exportGame(projectDir(), direct);
    assert.deepEqual(folderBytes(join(out, 'starter')), folderBytes(direct));
    assert.deepEqual(page.failures, []);
  } finally {
    page.done();
  }
});

test('the page says when the open project has unsaved changes, and that the export is of the saved files', async () => {
  const page = mountPage({ handler: studioHandler(ROOT, { outRoot: join(scratch, 'dirty-out') }), dirty: true });
  try {
    await waitForText(page.text, /Ready: \d+ files, /);
    assert.match(page.text(), /changes that are not saved/);
    assert.match(page.text(), /made from the saved files/);
  } finally {
    page.done();
  }
});

test('the page shows the validator\'s sentences and offers no way to write when the game does not validate', async () => {
  const root = brokenRoot();
  const page = mountPage({ handler: studioHandler(root, { outRoot: join(root, 'out') }) });
  try {
    await waitForText(page.text, 'problems stop the export');
    const text = page.text();
    assert.match(text, /problems stop the export/);
    assert.match(text, /no-such-move/);
    for (const kind of EXPORT_KINDS) assert.ok(!text.includes(KIND_INFO[kind].button), 'no button to write');
    assert.ok(!text.includes('The credits it writes'));
    assert.equal(existsSync(join(root, 'out')), false);
  } finally {
    page.done();
  }
});

test('the page on a studio with no local server says so, instead of failing', async () => {
  const staticHost = join(scratch, 'static-host-page');
  mkdirSync(staticHost, { recursive: true });
  const handle: Handler = playerHandler(staticHost);
  // A static host may take longer than a handful of event-loop turns to read the path.
  const page = mountPage({ handler: async (request, response) => {
    await delay(25);
    await handle(request, response);
  } });
  try {
    await waitForText(page.text, NO_SERVER);
    assert.ok(page.text().includes(NO_SERVER));
    assert.deepEqual(page.failures, []);
  } finally {
    page.done();
  }
});
