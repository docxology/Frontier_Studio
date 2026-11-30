// The studio's local routes (tools/studio-api.mjs): what the Export workshop and the new-game wizard call. The handler is asked
// directly with stand-in requests (no port is opened), against the real games, and what it writes is compared byte for byte
// with what the command line writes.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
// @ts-expect-error plain JavaScript tool module without declarations
import { checkFolder } from '../tools/new-game.mjs';
// @ts-expect-error plain JavaScript tool modules without declarations
import { exportGame, credits, creditsMarkdown } from '../tools/export.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { studioHandler } from '../tools/serve.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { refusal } from '../tools/studio-api.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { walk } from '../tools/lib.mjs';
import { projectDir } from './support/project.ts';

const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const FRONTIER = join(ROOT, 'tools', 'frontier.mjs');
const scratch = mkdtempSync(join(tmpdir(), 'frontier-api-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

const HOST = '127.0.0.1:5173';
interface Answer { status: number; type: string | undefined; body: any }

/** Asks a handler for a route the way a browser on the studio's own page would: a stand-in request with a body, no socket. */
async function ask(handler: (req: unknown, res: unknown) => Promise<void>, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Answer> {
  let out: Answer = { status: 0, type: undefined, body: '' };
  const res = {
    writeHead(status: number, h: Record<string, string>) { out = { ...out, status, type: h['content-type'] }; },
    end(text: string | Uint8Array) { out = { ...out, body: Buffer.from(text).toString('utf8') }; },
  };
  const req = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), {
    url: path, method, headers: { host: HOST, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
  });
  await handler(req, res);
  try { out = { ...out, body: JSON.parse(out.body) }; } catch { /* not JSON: the route is not one of the API's */ }
  return out;
}

/** Every file of a folder with its bytes, by path. */
const bytesOf = (dir: string): Record<string, string> => Object.fromEntries((walk(dir) as string[]).map(f => [f, readFileSync(join(dir, f)).toString('base64')]));
const cli = (...args: string[]) => {
  const r = spawnSync(process.execPath, [FRONTIER, ...args], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
};

/** A repository's worth of games for the routes that make one: a copy of the skeletons and of the starter, nothing else. */
function miniRoot(name: string): string {
  const root = join(scratch, name);
  mkdirSync(join(root, 'games'), { recursive: true });
  cpSync(join(ROOT, 'templates'), join(root, 'templates'), { recursive: true });
  cpSync(projectDir(), join(root, 'games', 'starter'), { recursive: true, filter: s => !/^(recordings|build)(\/|$)/.test(relative(projectDir(), s)) });
  writeFileSync(join(root, 'studio.json'), JSON.stringify({ defaultGame: 'starter' }));
  return root;
}

describe('the studio answers only this machine, and only about the games under games/', () => {
  const out = join(scratch, 'refusals');
  const studio = studioHandler(ROOT, { outRoot: out });

  it('refuses another address, another site, another host name and a body that is not JSON', async () => {
    assert.equal(refusal({ headers: { host: HOST }, socket: { remoteAddress: '127.0.0.1' } }), null);
    assert.equal(refusal({ headers: { host: HOST }, socket: { remoteAddress: '::1' } }), null);
    assert.match(refusal({ headers: { host: HOST }, socket: { remoteAddress: '192.168.1.5' } }), /only this machine/);
    assert.match(refusal({ headers: { host: 'studio.example.com' }, socket: { remoteAddress: '127.0.0.1' } }), /127\.0\.0\.1 or localhost/);
    assert.match(refusal({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }), /127\.0\.0\.1 or localhost/, 'a request with no Host at a real socket');
    assert.match(refusal({ headers: { host: HOST, origin: 'https://evil.example' } }), /only the page it served/);
    for (const path of ['/_studio/status', '/_studio/export/check?game=starter']) {
      assert.equal((await ask(studio, 'GET', path, undefined, { host: 'evil.example:5173' })).status, 403, path);
      assert.equal((await ask(studio, 'GET', path, undefined, { origin: 'https://evil.example' })).status, 403, path);
    }
    const write = await ask(studio, 'POST', '/_studio/export/write', { game: 'starter', kind: 'standalone' }, { origin: 'https://evil.example' });
    assert.equal(write.status, 403);
    const text = await ask(studio, 'POST', '/_studio/export/write', { game: 'starter', kind: 'standalone' }, { 'content-type': 'text/plain' });
    assert.equal(text.status, 415);
    assert.equal(existsSync(out), false, 'nothing was written');
  });

  it('refuses a game that is a path, a name with a slash or one that is not there, and lists the games there are', async () => {
    for (const game of ['../templates/blank', '/etc', 'starter/../starter', 'no-such-game', '', 7, null, `${ROOT}games/starter`]) {
      const r = await ask(studio, 'GET', `/_studio/export/check?game=${encodeURIComponent(String(game))}`);
      assert.equal(r.status, 400, String(game));
      assert.match(r.body.problems[0], /is not a game under games\/\. The games are: .*starter/);
      const w = await ask(studio, 'POST', '/_studio/export/write', { game, kind: 'standalone' });
      assert.equal(w.status, 400, String(game));
    }
    const noGame = await ask(studio, 'GET', '/_studio/export/check');
    assert.equal(noGame.status, 400);
    assert.equal(existsSync(out), false);
  });

  it('answers 404 for a route that is not there and 405 for the wrong method, and the studio\'s static files are as they were', async () => {
    assert.equal((await ask(studio, 'GET', '/_studio/nothing')).status, 404);
    assert.equal((await ask(studio, 'POST', '/_studio/status', {})).status, 405);
    assert.equal((await ask(studio, 'GET', '/_studio/export/write')).status, 405);
    assert.equal((await ask(studio, 'GET', '/_studio/__proto__')).status, 404);
    const index = await ask(studio, 'GET', '/games/index.json');
    assert.equal(index.status, 200);
    assert.ok(Array.isArray(index.body.games));
    const status = await ask(studio, 'GET', '/_studio/status');
    assert.equal(status.status, 200);
    assert.equal(status.body.ok, true);
    assert.ok(status.body.games.includes('starter'));
    assert.equal(status.body.defaultGame, 'starter');
  });

  it('refuses a kind of export it does not have, and a body that is not an object', async () => {
    const kind = await ask(studio, 'POST', '/_studio/export/write', { game: 'starter', kind: '../../etc' });
    assert.equal(kind.status, 400);
    assert.match(kind.body.problems[0], /is not a kind of export\. The kinds are: standalone, desktop, site/);
    assert.equal((await ask(studio, 'POST', '/_studio/export/write', [1])).status, 400);
    assert.equal(existsSync(out), false);
  });
});

describe('the Export workshop\'s routes', () => {
  const out = join(scratch, 'out');
  const studio = studioHandler(ROOT, { outRoot: out });

  it('check lists what an export holds, its size, and the credits it will write, as the exporter makes them', async () => {
    const r = await ask(studio, 'GET', '/_studio/export/check?game=starter');
    assert.equal(r.status, 200);
    assert.equal(r.body.valid, true);
    assert.deepEqual(r.body.problems, []);
    const direct = join(scratch, 'direct-check');
    const written: string[] = exportGame(projectDir(), direct);
    assert.deepEqual(r.body.files.map((f: { path: string }) => f.path), written);
    for (const f of r.body.files as { path: string; bytes: number }[]) assert.equal(f.bytes, readFileSync(join(direct, f.path)).length, f.path);
    assert.equal(r.body.bytes, (r.body.files as { bytes: number }[]).reduce((n, f) => n + f.bytes, 0));
    assert.equal(r.body.credits, creditsMarkdown(credits(projectDir())));
    assert.equal(r.body.credits, readFileSync(join(direct, 'CREDITS.md'), 'utf8'), 'the credits shown are the credits written');
    assert.deepEqual(Object.keys(r.body.destinations), ['standalone', 'desktop', 'site']);
    assert.match(r.body.destinations.desktop, /starter-desktop$/);
    assert.equal(existsSync(out), false, 'checking writes nothing');
  });

  it('check refuses a game the validator refuses, with the validator\'s sentences, and writes nothing', async () => {
    const root = miniRoot('broken-root');
    const file = join(root, 'games', 'starter', 'project.json');
    const project = JSON.parse(readFileSync(file, 'utf8'));
    project.species[0].moves = ['no-such-move'];
    writeFileSync(file, JSON.stringify(project));
    const broken = studioHandler(root, { outRoot: join(root, 'out') });
    const r = await ask(broken, 'GET', '/_studio/export/check?game=starter');
    assert.equal(r.status, 200);
    assert.equal(r.body.valid, false);
    const cliRun = spawnSync(process.execPath, [FRONTIER, 'validate', join(root, 'games', 'starter'), '--json'], { encoding: 'utf8' });
    assert.equal(cliRun.status, 1);
    const said = (JSON.parse(cliRun.stdout).problems as { path: string; message: string }[]).map(p => (p.path ? `${p.path}: ${p.message}` : p.message));
    assert.deepEqual(r.body.problems, said, 'the sentences are `frontier validate`\'s, one for one');
    assert.deepEqual(r.body.problems, checkFolder(join(root, 'games', 'starter')), 'and what the other tools say');
    assert.ok(r.body.problems.some((p: string) => /no-such-move/.test(p)));
    assert.deepEqual(r.body.files, []);
    assert.equal(r.body.credits, null);
    const w = await ask(broken, 'POST', '/_studio/export/write', { game: 'starter', kind: 'standalone' });
    assert.equal(w.status, 422, 'a game the validator refuses is not exported');
    assert.deepEqual(w.body.problems, r.body.problems);
    assert.equal(existsSync(join(root, 'out')), false);
  });

  it('a standalone export is the command line\'s export, byte for byte', async () => {
    const r = await ask(studio, 'POST', '/_studio/export/write', { game: 'starter', kind: 'standalone' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.out, join(out, 'starter'));
    assert.equal(r.body.relative, relative(ROOT, join(out, 'starter')));
    const viaCli = join(scratch, 'cli-export');
    cli('export', 'starter', viaCli);
    const mine = bytesOf(join(out, 'starter'));
    const theirs = bytesOf(viaCli);
    assert.deepEqual(Object.keys(mine), Object.keys(theirs), 'the same files');
    assert.deepEqual(mine, theirs, 'the same bytes');
    assert.equal(r.body.files, Object.keys(theirs).length);
    const check = await ask(studio, 'GET', '/_studio/export/check?game=starter');
    assert.equal(check.body.bytes, r.body.bytes, 'the size the check showed is the size written');
    // Writing again empties and rewrites the same folder, as the command line does.
    const again = await ask(studio, 'POST', '/_studio/export/write', { game: 'starter', kind: 'standalone' });
    assert.equal(again.status, 200);
    assert.deepEqual(bytesOf(join(out, 'starter')), theirs);
  });

  it('with no output folder named, it writes into out/ of the repository, as the command line does', async () => {
    const root = miniRoot('default-out-root');
    const mine = studioHandler(root);
    const r = await ask(mine, 'POST', '/_studio/export/write', { game: 'starter', kind: 'standalone' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.out, join(root, 'out', 'starter'));
    assert.equal(r.body.relative, join('out', 'starter'));
    assert.ok(existsSync(join(root, 'out', 'starter', 'index.html')));
    const check = await ask(mine, 'GET', '/_studio/export/check?game=starter');
    assert.deepEqual(check.body.destinations, { standalone: join('out', 'starter'), desktop: join('out', 'starter-desktop'), site: join('out', 'starter-site') });
    const site = await ask(mine, 'POST', '/_studio/export/write', { game: 'starter', kind: 'site' });
    assert.equal(site.status, 400, 'a site is built from the repository this tool lives in, not from another root');
  });

  it('a desktop folder is the command line\'s package, byte for byte', async () => {
    const r = await ask(studio, 'POST', '/_studio/export/write', { game: 'starter', kind: 'desktop' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.out, join(out, 'starter-desktop'));
    const viaCli = join(scratch, 'cli-package');
    cli('package', 'starter', viaCli);
    assert.deepEqual(bytesOf(join(out, 'starter-desktop')), bytesOf(viaCli));
    assert.ok(existsSync(join(out, 'starter-desktop', 'game.html')));
    assert.ok(existsSync(join(out, 'starter-desktop', 'CREDITS.md')));
  });

  it('a site is the site builder\'s, for this game alone and without the studio', async () => {
    const r = await ask(studio, 'POST', '/_studio/export/write', { game: 'starter', kind: 'site' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.out, join(out, 'starter-site'));
    const files = walk(join(out, 'starter-site')) as string[];
    assert.ok(files.includes('index.html') && files.includes('games/starter/index.html') && files.includes('games/starter/credits.html'));
    assert.ok(!files.some(f => f.startsWith('studio/')), 'the creator\'s site does not carry the studio');
    assert.ok(!files.some(f => f.startsWith('games/') && !f.startsWith('games/starter/')), 'and has no other game');
    // @ts-expect-error plain JavaScript tool module without declarations
    const { buildSite } = await import('../tools/site.mjs');
    const direct = join(scratch, 'direct-site');
    buildSite(direct, { games: ['starter'], studio: false, manuscripts: false, repo: null });
    assert.deepEqual(bytesOf(join(out, 'starter-site')), bytesOf(direct));
  });
});

describe('the new-game wizard\'s routes', () => {
  it('options lists the skeletons and the games that can be forked', async () => {
    const studio = studioHandler(miniRoot('options-root'));
    const r = await ask(studio, 'GET', '/_studio/new-game/options');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.templates, ['blank', 'first-route', 'no-battles']);
    assert.deepEqual(r.body.games, [{ id: 'starter', name: JSON.parse(readFileSync(join(projectDir(), 'project.json'), 'utf8')).name }]);
    assert.equal(r.body.defaultLanguage, 'en');
  });

  it('makes a valid game from a skeleton with a name, other languages and a signature hue, as the tool does', async () => {
    const root = miniRoot('skeleton-root');
    const studio = studioHandler(root);
    const r = await ask(studio, 'POST', '/_studio/new-game', { id: 'my-game', name: 'My Game', template: 'blank', languages: ['es', 'pt-br'], hue: 200 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.dir, join(root, 'games', 'my-game'));
    assert.deepEqual(checkFolder(r.body.dir), [], 'valid, strings included');
    const project = JSON.parse(readFileSync(join(r.body.dir, 'project.json'), 'utf8'));
    assert.deepEqual([project.id, project.name, project.languages], ['my-game', 'My Game', { default: 'en', others: ['es', 'pt-br'] }]);
    assert.deepEqual(JSON.parse(readFileSync(join(r.body.dir, 'strings', 'es.json'), 'utf8')), {});
    assert.ok(existsSync(join(r.body.dir, 'strings', 'pt-br.json')));
    const map = JSON.parse(readFileSync(join(r.body.dir, 'maps', `${project.world.start.map}.json`), 'utf8'));
    assert.equal(map.regions[0].hue, 200, 'the signature hue is the first region of the start map');
    // The skeleton is as it was, and the studio's list now has the game.
    assert.equal(JSON.parse(readFileSync(join(root, 'templates', 'blank', 'maps', 'field.json'), 'utf8')).regions[0].hue, 120);
    const list = await ask(studio, 'GET', '/games/index.json');
    assert.ok((list.body.games as { id: string }[]).some(g => g.id === 'my-game'));
    // The same call on the command line makes the same folder.
    const viaTool = join(scratch, 'tool-made');
    const run = spawnSync(process.execPath, [join(ROOT, 'tools', 'new-game.mjs'), 'blank', 'my-game', '--name', 'My Game', '--languages', 'es,pt-br', '--hue', '200', '--out', viaTool], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(bytesOf(join(viaTool, 'my-game')), bytesOf(r.body.dir));
  });

  it('forks a game, keeping its own languages when none are asked for and changing them when they are', async () => {
    const root = miniRoot('fork-root');
    const studio = studioHandler(root);
    const kept = await ask(studio, 'POST', '/_studio/new-game', { id: 'copy-one', from: 'starter' });
    assert.equal(kept.status, 200, JSON.stringify(kept.body));
    assert.deepEqual(checkFolder(kept.body.dir), []);
    const source = JSON.parse(readFileSync(join(projectDir(), 'project.json'), 'utf8'));
    assert.deepEqual(JSON.parse(readFileSync(join(kept.body.dir, 'project.json'), 'utf8')).languages, source.languages);
    assert.ok(existsSync(join(kept.body.dir, 'strings', 'es.json')), 'its Spanish came with it');
    const changed = await ask(studio, 'POST', '/_studio/new-game', { id: 'copy-two', name: 'Copy Two', from: 'starter', languages: ['fr'], hue: 300 });
    assert.equal(changed.status, 200, JSON.stringify(changed.body));
    assert.deepEqual(checkFolder(changed.body.dir), [], 'a language dropped leaves no stale table');
    assert.ok(!existsSync(join(changed.body.dir, 'strings', 'es.json')));
    assert.deepEqual(JSON.parse(readFileSync(join(changed.body.dir, 'strings', 'fr.json'), 'utf8')), {});
    const none = await ask(studio, 'POST', '/_studio/new-game', { id: 'copy-three', from: 'starter', languages: [] });
    assert.equal(none.status, 200, JSON.stringify(none.body));
    assert.deepEqual(checkFolder(none.body.dir), []);
    assert.equal(JSON.parse(readFileSync(join(none.body.dir, 'project.json'), 'utf8')).languages, undefined);
    assert.ok(!existsSync(join(none.body.dir, 'strings')));
  });

  it('refuses what is not valid with sentences, and writes nothing', async () => {
    const root = miniRoot('refuse-root');
    const studio = studioHandler(root);
    const before = (walk(join(root, 'games')) as string[]).length;
    const bad: [unknown, RegExp][] = [
      [{ id: 'Bad Id', template: 'blank' }, /not a valid id/],
      [{ id: '../escape', template: 'blank' }, /not a valid id/],
      [{ id: 'x', template: 'blank', from: 'starter' }, /exactly one/],
      [{ id: 'x' }, /exactly one/],
      [{ id: 'x', template: 'nope' }, /not a skeleton/],
      [{ id: 'x', from: '../templates/blank' }, /not a game under games\//],
      [{ id: 'x', template: 'blank', hue: 360 }, /hue is a number of degrees/],
      [{ id: 'x', template: 'blank', languages: ['EN'] }, /up to 8 codes/],
      [{ id: 'x', template: 'blank', languages: ['es', 'es'] }, /listed twice/],
      [{ id: 'x', template: 'blank', name: '' }, /name is text/],
    ];
    for (const [body, message] of bad) {
      const r = await ask(studio, 'POST', '/_studio/new-game', body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.match(r.body.problems.join('\n'), message, JSON.stringify(body));
    }
    const taken = await ask(studio, 'POST', '/_studio/new-game', { id: 'starter', template: 'blank' });
    assert.equal(taken.status, 422);
    assert.match(taken.body.problems[0], /already exists/);
    const dup = await ask(studio, 'POST', '/_studio/new-game', { id: 'x', template: 'blank', languages: ['en'] });
    assert.equal(dup.status, 422);
    assert.match(dup.body.problems[0], /'en' is the default language/);
    assert.equal((walk(join(root, 'games')) as string[]).length, before, 'no folder was made');
    assert.equal(existsSync(join(root, 'games', 'x')), false);
  });
});
