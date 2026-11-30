// Q-16 and P-11 on the site (tools/site.mjs): each game installs and plays with no connection, and each card moves. The worker is run
// in Node against stand-ins for the Cache API and the network (tests/support/service-worker.ts): what it keeps is exactly the files
// the build wrote, it serves them with the network off, a new build replaces the old cache and only the old cache, and nothing
// outside the game's folder is ever kept. What only a real browser can show is listed in docs/EXPORT.md, "A public site".
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { decodeApng, decodePng } from '../tools/png.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { main } from '../tools/frontier.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { walk } from '../tools/lib.mjs';
import { newNetwork, newOrigin, runWorker, type Network } from './support/service-worker.ts';
// @ts-expect-error the tools are plain .mjs without types
import { CARD_FILM, SiteError, WORKER, bootProblems, buildSite, cachePrefix, filmOf, headTags, gameInfo, keptFiles, landingPage, manifestOf, offlineProblems, pagesAddress, siteCommand, versionOf, workerOf } from '../tools/site.mjs';

const REPO = 'https://github.com/example/frontier';
const SITE = 'https://example.github.io/frontier/';
const SCOPE = `${SITE}games/saltwrack/`;
const temp = () => mkdtempSync(join(tmpdir(), 'frontier-offline-test-'));
const options = { games: ['saltwrack'], studio: false, manuscripts: false, repo: REPO };
const read = (root: string, rel: string) => readFileSync(join(root, rel), 'utf8');
const bytes = (root: string, rel: string) => new Uint8Array(readFileSync(join(root, rel)));

/** What a server hosting the site at SITE would answer, for every file of a build. */
function serve(root: string, net: Network): void {
  net.files.clear();
  for (const f of walk(root) as string[]) net.files.set(`${SITE}${f}`, { bytes: bytes(root, f), type: 'application/octet-stream' });
  // The game's own address is its page.
  net.files.set(SCOPE, net.files.get(`${SCOPE}index.html`)!);
}

describe('a game kept for offline play', () => {
  let a: string;
  let b: string;
  before(() => {
    a = temp();
    b = temp();
    buildSite(a, { ...options, url: SITE });
    buildSite(b, { ...options, url: `${SITE}next/` }); // a new build: the share tags, so the page, so the digest, differ
  });
  after(() => {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  });

  const gameDir = (root: string) => join(root, 'games', 'saltwrack');
  const gameFiles = (root: string): string[] => (walk(gameDir(root)) as string[]).filter(f => f !== WORKER);

  it('writes a worker, a manifest and icons into the game\'s own folder, and the worker lists exactly the files of that folder', () => {
    const files = gameFiles(a);
    assert.ok(files.includes('manifest.webmanifest') && files.includes('icons/icon-192.png') && files.includes('icons/icon-512.png'));
    assert.ok(files.includes('index.html') && files.includes('project.json') && files.some(f => f.startsWith('maps/')) && files.includes('src/player/main.js'));
    const text = read(gameDir(a), WORKER);
    assert.deepEqual(keptFiles(text), ['./', ...files], 'the list is the folder: every file the build wrote, and the address of the folder itself');
    assert.deepEqual(offlineProblems(a, ['saltwrack'], { url: SITE }), []);
    assert.equal(text.includes(cachePrefix('saltwrack')), true);
    assert.doesNotMatch(text, /importScripts|https?:\/\//);
  });

  it('is versioned by the digest of the files it keeps: any file changed is a new version, the same files the same one', () => {
    const files = gameFiles(a);
    const v = versionOf(gameDir(a), files);
    assert.match(read(gameDir(a), WORKER), new RegExp(`const VERSION = "${v}";`));
    assert.equal(versionOf(gameDir(a), files), v);
    const text = (root: string) => read(gameDir(root), WORKER);
    assert.notEqual(text(a), text(b), 'a build whose page differs has a worker of its own');
    const before = readFileSync(join(gameDir(a), 'project.json'));
    writeFileSync(join(gameDir(a), 'project.json'), Buffer.concat([before, Buffer.from(' ')]));
    assert.notEqual(versionOf(gameDir(a), files), v, 'one byte of one file moves the version');
    writeFileSync(join(gameDir(a), 'project.json'), before);
    assert.equal(versionOf(gameDir(a), files), v);
  });

  it('keeps exactly those files at install, fetched afresh from inside its scope, and nothing else', async () => {
    const net = newNetwork();
    serve(a, net);
    const caches = newOrigin(net);
    const worker = runWorker(read(gameDir(a), WORKER), SCOPE, caches, net);
    await worker.install();
    const names = await caches.keys();
    assert.deepEqual(names, [`${cachePrefix('saltwrack')}${versionOf(gameDir(a), gameFiles(a))}`]);
    const kept = [...caches.stores.get(names[0]!)!.entries.keys()].sort();
    assert.deepEqual(kept, ['', ...gameFiles(a)].map(f => `${SCOPE}${f}`).sort(), 'every file the build wrote, the folder\'s address, and nothing more');
    for (const url of kept) assert.ok(url.startsWith(SCOPE), `${url} is inside the game's folder`);
    assert.deepEqual([...net.asked].sort(), kept, 'the only requests made were for those files');
    assert.equal(worker.skipped(), true);
  });

  it('serves every kept file with the network off, the page at the folder\'s address and with a query too, and the bytes are the build\'s', async () => {
    const net = newNetwork();
    serve(a, net);
    const caches = newOrigin(net);
    const worker = runWorker(read(gameDir(a), WORKER), SCOPE, caches, net);
    await worker.install();
    await worker.activate();
    net.online = false;
    net.asked.length = 0;
    for (const f of gameFiles(a)) {
      const got = await worker.request(`${SCOPE}${f}`);
      assert.equal(got.handled, true, f);
      assert.deepEqual(got.bytes, bytes(gameDir(a), f), f);
    }
    assert.deepEqual((await worker.request(SCOPE)).bytes, bytes(gameDir(a), 'index.html'), 'opening the game by its folder');
    assert.deepEqual((await worker.request(`${SCOPE}index.html?lang=es`)).bytes, bytes(gameDir(a), 'index.html'), 'a language chosen in the address');
    assert.deepEqual(net.asked, [], 'no request went to the network');
    assert.equal(worker.claimed(), true);
  });

  it('answers nothing outside the game\'s folder or that is not a GET, and keeps nothing it fetched for them or for a file it does not have', async () => {
    const net = newNetwork();
    serve(a, net);
    net.files.set('https://elsewhere.example/tracker.js', { bytes: new Uint8Array([1]), type: 'text/javascript' });
    net.files.set(`${SITE}pictures/saltwrack.png`, { bytes: new Uint8Array([2]), type: 'image/png' });
    net.files.set(`${SCOPE}extra.json`, { bytes: new Uint8Array([3]), type: 'application/json' });
    const caches = newOrigin(net);
    const worker = runWorker(read(gameDir(a), WORKER), SCOPE, caches, net);
    await worker.install();
    await worker.activate();
    const store = [...caches.stores.values()][0]!;
    const count = store.entries.size;
    assert.equal((await worker.request('https://elsewhere.example/tracker.js')).handled, false, 'another host');
    assert.equal((await worker.request(`${SITE}pictures/saltwrack.png`)).handled, false, 'the same host, outside the game\'s folder');
    assert.equal((await worker.request(`${SITE}games/starter/index.html`)).handled, false, 'another game of the same site');
    assert.equal((await worker.request(`${SCOPE}index.html`, 'POST')).handled, false, 'a POST');
    // A file inside the folder that the build did not list is fetched, for that request, and not kept.
    assert.deepEqual((await worker.request(`${SCOPE}extra.json`)).bytes, new Uint8Array([3]));
    assert.equal(store.entries.size, count, 'nothing was added to the cache');
    assert.deepEqual([...caches.stores.keys()].length, 1);
    net.online = false;
    await assert.rejects(worker.request(`${SCOPE}extra.json`), /offline/, 'with no connection a file that was never kept is not there');
  });

  it('a new build replaces the old cache and only the old cache, and keeps working with no connection', async () => {
    const net = newNetwork();
    serve(a, net);
    const caches = newOrigin(net);
    const oldWorker = runWorker(read(gameDir(a), WORKER), SCOPE, caches, net);
    await oldWorker.install();
    await oldWorker.activate();
    const oldName = (await caches.keys())[0]!;
    // Things in the same origin that belong to someone else, or to a game whose id starts like this one's, must survive.
    await caches.open('frontier:saltwrack-two:1');
    await caches.open('some-other-app');

    serve(b, net); // the site is built again and published
    const newWorker = runWorker(read(gameDir(b), WORKER), SCOPE, caches, net);
    await newWorker.install();
    assert.equal((await caches.keys()).filter(k => k.startsWith(cachePrefix('saltwrack'))).length, 2, 'both versions are kept until the new one has taken over');
    assert.deepEqual((await oldWorker.request(`${SCOPE}index.html`)).bytes, bytes(gameDir(a), 'index.html'), 'the old worker still serves the old page');
    await newWorker.activate();
    const keys = await caches.keys();
    const newName = `${cachePrefix('saltwrack')}${versionOf(gameDir(b), gameFiles(b))}`;
    assert.ok(!keys.includes(oldName), 'the old cache is gone');
    assert.ok(keys.includes(newName), 'the new one is there');
    assert.ok(keys.includes('frontier:saltwrack-two:1') && keys.includes('some-other-app'), 'what is not this game\'s own is left alone');
    assert.notEqual(oldName, newName);
    net.online = false;
    const page = await newWorker.request(`${SCOPE}index.html`);
    assert.deepEqual(page.bytes, bytes(gameDir(b), 'index.html'), 'the new page, from the new cache');
    assert.notDeepEqual(page.bytes, bytes(gameDir(a), 'index.html'));
    for (const f of gameFiles(b)) assert.deepEqual((await newWorker.request(`${SCOPE}${f}`)).bytes, bytes(gameDir(b), f), f);
  });

  it('a new build that cannot be fetched in full does not touch the old one: the old game still starts with no connection', async () => {
    const net = newNetwork();
    serve(a, net);
    const caches = newOrigin(net);
    const oldWorker = runWorker(read(gameDir(a), WORKER), SCOPE, caches, net);
    await oldWorker.install();
    await oldWorker.activate();
    serve(b, net);
    net.files.delete(`${SCOPE}project.json`); // one file of the new build has not reached the host yet
    const newWorker = runWorker(read(gameDir(b), WORKER), SCOPE, caches, net);
    await assert.rejects(newWorker.install(), /did not arrive/);
    assert.equal(newWorker.skipped(), false, 'a worker that failed to install does not take over');
    net.online = false;
    assert.deepEqual((await oldWorker.request(`${SCOPE}index.html`)).bytes, bytes(gameDir(a), 'index.html'));
    assert.equal((await caches.keys()).filter(k => k.startsWith(cachePrefix('saltwrack'))).length >= 1, true);
  });

  it('refuses at install to keep a file outside its folder, whatever the list says', async () => {
    const net = newNetwork();
    const evil = workerOf('saltwrack', 'abc', ['../../pictures/saltwrack.png']);
    net.files.set(`${SITE}pictures/saltwrack.png`, { bytes: new Uint8Array([9]), type: 'image/png' });
    const caches = newOrigin(net);
    const worker = runWorker(evil, SCOPE, caches, net);
    await assert.rejects(worker.install(), /outside its folder/);
    assert.deepEqual(await caches.keys(), [], 'nothing was opened, let alone kept');
  });

  it('starts from what it keeps: every address the booted page asks for is a kept file, and a file taken off the list is found', async () => {
    assert.deepEqual(await bootProblems(a, ['saltwrack']), []);
    const worker = join(gameDir(a), WORKER);
    const text = readFileSync(worker, 'utf8');
    try {
      writeFileSync(worker, text.replace('"project.json",', ''));
      const found = await bootProblems(a, ['saltwrack']);
      assert.ok(found.some((p: string) => /project\.json.*does not keep/.test(p)), found.join(' | '));
      assert.ok((offlineProblems(a, ['saltwrack'], { url: SITE }) as string[]).some(p => /does not keep project\.json/.test(p)));
    } finally {
      writeFileSync(worker, text);
    }
  });

  it('is installable: a manifest that starts the game inside its folder, icons of the sizes it names, the tags in the page', () => {
    const manifest = JSON.parse(read(gameDir(a), 'manifest.webmanifest'));
    assert.equal(manifest.name, 'Saltwrack');
    assert.equal(manifest.start_url, './index.html');
    assert.equal(manifest.scope, './');
    assert.deepEqual(manifest.icons.map((i: { sizes: string }) => i.sizes), ['192x192', '512x512']);
    for (const icon of manifest.icons) {
      const png = decodePng(readFileSync(join(gameDir(a), icon.src)));
      assert.equal(`${png.width}x${png.height}`, icon.sizes);
      assert.ok(png.data.some((v: number, i: number) => i % 4 !== 3 && v !== 0), 'a picture, not blank');
    }
    assert.equal(manifestOf(gameInfo('saltwrack')), read(gameDir(a), 'manifest.webmanifest'));
    const html = read(gameDir(a), 'index.html');
    assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
    assert.match(html, /navigator\.serviceWorker\.register\('\.\/sw\.js', \{ scope: '\.\/' \}\)/);
    assert.match(html, /<meta name="theme-color" content="#000000">/);
  });

  it('shows the game when its link is pasted: a description and a picture, absolute where the site\'s address is known, relative where it is not', () => {
    const html = read(gameDir(a), 'index.html');
    const info = gameInfo('saltwrack');
    assert.match(html, new RegExp(`<meta property="og:image" content="${SITE}pictures/saltwrack-share\\.png">`));
    assert.match(html, new RegExp(`<meta property="og:url" content="${SITE}games/saltwrack/">`));
    assert.match(html, /<meta property="og:title" content="Saltwrack">/);
    assert.ok(html.includes(`<meta property="og:description" content="${info.description.replace(/&/g, '&amp;')}">`));
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
    const share = decodePng(readFileSync(join(a, 'pictures', 'saltwrack-share.png')));
    assert.deepEqual([share.width, share.height], [600, 315]);
    const relative = headTags(info, null) as string;
    assert.match(relative, /og:image" content="\.\.\/\.\.\/pictures\/saltwrack-share\.png"/);
    assert.doesNotMatch(relative, /og:url/);
    assert.equal(pagesAddress('https://github.com/Owner/Repo'), 'https://owner.github.io/Repo/');
    assert.equal(pagesAddress('https://github.com/Owner/Owner.github.io'), 'https://owner.github.io/');
    assert.equal(pagesAddress('https://gitlab.com/o/r'), null);
    assert.equal(pagesAddress(null), null);
  });

  it('the check names what is wrong: a file the worker does not list, a version that is not the digest, a lying icon, an outside address, a missing share picture', () => {
    const worker = join(gameDir(a), WORKER);
    const original = readFileSync(worker, 'utf8');
    const problems = (): string[] => offlineProblems(a, ['saltwrack'], { url: SITE });
    try {
      writeFileSync(worker, original.replace(/const VERSION = "[0-9a-f]+"/, 'const VERSION = "0000000000000000"'));
      assert.ok(problems().some(p => /not the digest/.test(p)));
      writeFileSync(worker, original.replace('"./",', '"./","extra.png",'));
      assert.ok(problems().some(p => /keeps extra\.png, which the build did not write/.test(p)));
      writeFileSync(worker, original + "\nimportScripts('https://elsewhere.example/x.js');\n");
      assert.ok(problems().some(p => /reaches outside/.test(p)));
      writeFileSync(worker, original);
      const manifest = join(gameDir(a), 'manifest.webmanifest');
      const m = readFileSync(manifest, 'utf8');
      writeFileSync(manifest, m.replace('192x192', '96x96'));
      assert.ok(problems().some(p => /says icons\/icon-192\.png is 96x96, and it is 192x192/.test(p)));
      writeFileSync(manifest, '{');
      assert.ok(problems().some(p => /not valid JSON/.test(p)));
      writeFileSync(manifest, m);
      assert.ok((offlineProblems(a, ['saltwrack'], { url: 'https://other.example/' }) as string[]).some(p => /not under the address the site is built for/.test(p)));
      assert.ok((offlineProblems(a, ['saltwrack'], { url: null }) as string[]).some(p => /none was given/.test(p)));
      assert.deepEqual(problems(), []);
    } finally {
      writeFileSync(worker, original);
    }
    assert.ok((offlineProblems(a, ['no-such-game'], {}) as string[]).some((p: string) => /sw\.js is not there/.test(p)));
  });

  it('refuses an address that is not one, and says it before building anything', async () => {
    await assert.rejects(siteCommand({ outDir: join(a, 'never'), url: 'not an address' }), (e: unknown) => e instanceof SiteError && /--url/.test((e as Error).message));
    assert.equal(await main(['site', join(tmpdir(), 'frontier-offline-never'), '--url', 'ftp://example.org/'], () => undefined), 1);
    assert.equal(readdirSync(a).includes('never'), false);
  });
});

describe('a card that moves', () => {
  it('is the game\'s own playthrough, replayed and drawn: an animated PNG of the size the card gives it, with a picture that changes', () => {
    const film = filmOf('saltwrack') as Buffer;
    const back = decodeApng(film);
    assert.deepEqual([back.width, back.height], CARD_FILM.size);
    assert.ok(back.frames.length > 30 && back.frames.length <= 61, `${back.frames.length} frames`);
    assert.ok(Buffer.from(back.frames[0]!.data).compare(Buffer.from(back.frames.at(-1)!.data)) !== 0, 'the first frame is not the last: it moves');
    assert.ok(back.frames.every((f: { delayMs: number }) => f.delayMs === 100));
    assert.deepEqual(filmOf('saltwrack'), film, 'the same bytes again');
    assert.deepEqual([...film.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.ok(film.length < 1_500_000, `a card film stays small: ${film.length} bytes`);
  });

  it('is on the card of every game that has a recording, with the still picture for a person who asked for less motion, and a game with none keeps its two stills', () => {
    const infos = (['starter', 'saltwrack', 'tickwood'] as string[]).map(id => gameInfo(id));
    for (const i of infos) assert.equal(i.film, `pictures/${i.id}-film.png`);
    const html = landingPage(infos, { repo: REPO }) as string;
    for (const i of infos) {
      assert.ok(html.includes(`<source media="(prefers-reduced-motion: reduce)" srcset="${i.picture}">`), i.id);
      assert.ok(html.includes(`<img class="film" src="${i.film}"`), i.id);
    }
    const still = landingPage([{ ...infos[0]!, film: null }], { repo: REPO }) as string;
    assert.ok(still.includes(`src="${infos[0]!.unseen}"`) && still.includes(`class="seen" src="${infos[0]!.picture}"`));
    assert.ok(!still.includes('<picture>'));
  });
});
