// X-06: the desktop folder. The bundle is run for real in Node against a stand-in for the few
// browser calls the player makes, so "the single file starts the game" is checked without a browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInThisContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
// @ts-expect-error the tools are plain .mjs without types
import { exportGame } from '../tools/export.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { BundleError, bundleScript, order, safeInline, transformModule } from '../tools/package/bundle.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { PackageError, packageGame, singleFile } from '../tools/package/package.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { createHandler } from '../tools/package/serve.template.mjs';
import { decodePng } from './support/png.ts';
import { projectDir } from './support/project.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const temp = () => mkdtempSync(join(tmpdir(), 'frontier-package-test-'));
const sandbox = (fn: (dirs: { exported: string; out: string }) => void | Promise<void>) => async () => {
  const exported = temp();
  const out = temp();
  try {
    exportGame(projectDir(), exported);
    await fn({ exported, out });
  } finally {
    rmSync(exported, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
};

const transform = (id: string, source: string, known: string[] = ['a/dep.js', 'b/other.js']) => {
  const problems: string[] = [];
  const result = transformModule(id, source, new Set([id, ...known]), problems);
  return { ...result, problems };
};

describe('the bundler turns modules into one script', () => {
  it('rewrites imports and exports of every form the exported engine uses', () => {
    const r = transform('a/m.js', [
      "import { one, two as deux } from './dep.js';",
      'import {',
      '  three,',
      "              } from '../b/other.js';",
      "import * as ns from './dep.js';",
      "export { four, five as cinq } from './dep.js';",
      'export const SIX = 6;',
      'export function seven() { return SIX; }',
      'export async function eight() {}',
      'export class Nine {}',
      'const ten = 10;',
      'export { ten, ten as dix };',
      '',
    ].join('\n'));
    assert.deepEqual(r.problems, []);
    assert.deepEqual(r.deps, ['a/dep.js', 'b/other.js']);
    assert.match(r.body, /const \{ one, two: deux \} = __r\("a\/dep\.js"\);/);
    assert.match(r.body, /const \{ three \} = __r\("b\/other\.js"\);/);
    assert.match(r.body, /const ns = __r\("a\/dep\.js"\);/);
    assert.match(r.body, /^const SIX = 6;$/m);
    const returned = /return \{ (.*) \};$/.exec(r.body)?.[1]?.split(', ') ?? [];
    assert.deepEqual([...returned].sort(), ['Nine', 'SIX', 'cinq: __re0.five', 'dix: ten', 'eight', 'four: __re0.four', 'seven', 'ten']);
    assert.ok(!/^\s*(import|export)\b/m.test(r.body));
    new Function('__r', r.body); // it parses as a function body
  });

  it('refuses what it cannot bundle, naming each problem', () => {
    const cases: [string, RegExp][] = [
      ["import thing from './dep.js';", /default imports/],
      ["import { a } from 'left-pad';", /no outside dependencies/],
      ["import { a } from './missing.js';", /not in the exported game/],
      ['export default 1;', /does not handle/],
      ['export const { a } = {};', /plain name/],
      ['const u = import.meta.url;', /import\.meta/],
      ["const m = await import('./dep.js');", /dynamic import/],
    ];
    for (const [source, message] of cases) assert.match(transform('a/m.js', source).problems.join('\n'), message, source);
  });

  it('orders modules dependencies first, and names a circle instead of looping', () => {
    const problems: string[] = [];
    const graph = new Map([['c', ['b']], ['b', ['a']], ['a', []]]);
    assert.deepEqual(order(graph, problems), ['a', 'b', 'c']);
    assert.deepEqual(problems, []);
    order(new Map([['x', ['y']], ['y', ['x']]]), problems);
    assert.match(problems[0] ?? '', /in a circle \(x -> y -> x\)/);
    assert.throws(() => bundleScript({ 'x.js': "import { a } from './y.js';", 'y.js': "import { a } from './x.js'; export const b = 1;" }, {}, 'x.js'), BundleError);
  });

  it('runs a tiny graph, with live fetch answers for embedded files and a fall-through for the rest', async () => {
    const script = bundleScript(
      { 'm/main.js': "import { greet } from './lib.js';\nexport const out = greet('x');", 'm/lib.js': 'export const greet = n => `hi ${n}`;' },
      { 'maps/a.json': Buffer.from('{"k":"</script>"}'), 'art/t.png': Buffer.from([1, 2, 3, 255]) },
      'm/main.js',
      { run: false },
    );
    assert.ok(!/<\/script/i.test(script), 'no closing tag can end the inline script early');
    const real = globalThis.fetch;
    const calls: string[] = [];
    globalThis.fetch = (async (input: string) => { calls.push(String(input)); return new Response('real'); }) as typeof fetch;
    try {
      const req = runInThisContext(script) as (id: string) => { out: string };
      assert.equal(req('m/main.js').out, 'hi x');
      const own = await fetch('./maps/a.json');
      assert.equal(own.status, 200);
      assert.equal(own.headers.get('content-type'), 'application/json');
      assert.deepEqual(await own.json(), { k: '</script>' });
      assert.deepEqual([...new Uint8Array(await (await fetch('./art/t.png?x=1')).arrayBuffer())], [1, 2, 3, 255]);
      assert.equal(await (await fetch('./not-there.json')).text(), 'real');
      assert.deepEqual(calls, ['./not-there.json']);
    } finally {
      globalThis.fetch = real;
    }
    assert.equal(safeInline('a</SCRIPT>b<!--c'), 'a<\\/SCRIPT>b<\\!--c');
  });
});

describe('the desktop folder', () => {
  it('holds one HTML file and the launchers, and the same bytes every time', sandbox(({ exported, out }) => {
    const other = temp();
    try {
      const files: string[] = packageGame(exported, out);
      assert.deepEqual(files, ['CREDITS.md', 'LICENSE', 'NOTICE', 'README.txt', 'credits.json', 'game.html', 'play.bat', 'play.command', 'play.sh', 'serve.mjs']);
      for (const f of ['LICENSE', 'NOTICE']) assert.ok(readFileSync(join(out, f)).equals(readFileSync(join(ROOT, f))), `${f} is the repository's`);
      assert.match(readFileSync(join(out, 'README.txt'), 'utf8'), /Apache\s+License 2\.0/);
      assert.ok(!readFileSync(join(out, 'game.html'), 'utf8').includes('Apache License, Version 2.0'), 'the licence text sits beside the page, not inside it');
      assert.deepEqual(packageGame(exported, other), files);
      for (const f of files) assert.ok(readFileSync(join(out, f)).equals(readFileSync(join(other, f))), `${f} differs between two runs`);
      const html = readFileSync(join(out, 'game.html'), 'utf8');
      assert.match(html, /<title>Starter Frontier<\/title>/);
      assert.equal(html.match(/<\/script>/g)?.length, 1);
      assert.ok(!/type="module"|src="\.\//.test(html), 'nothing is loaded from another file');
      assert.ok(html.includes('./CREDITS.md'), 'the credits link stays, and the file sits beside the page');
      for (const studio of ['src/studio/', 'src/app/']) assert.ok(!html.includes(studio));
      // The export is read, never changed.
      assert.equal(readFileSync(join(exported, 'index.html'), 'utf8').includes('type="module"'), true);
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  }));

  it('starts the game from the single file: boots the starter and draws a frame, with no network and no other file', sandbox(async ({ exported }) => {
    const html = singleFile(exported);
    const script = html.slice(html.indexOf('<script>\n') + 9, html.lastIndexOf('</script>'));
    const art = decodePng(readFileSync(join(exported, 'art/frontier-tiles.png')));
    const drawn: { width: number; height: number; lit: number }[] = [];
    const failure = { hidden: true, textContent: '' };
    class FakeCanvas { width = 240; height = 160; style = {}; addEventListener() {} getContext() { return { putImageData: (image: { width: number; height: number; data: Uint8ClampedArray }) => drawn.push({ width: image.width, height: image.height, lit: image.data.reduce((n, v) => n + (v ? 1 : 0), 0) }) }; } }
    const canvas = new FakeCanvas();
    const frames: (() => void)[] = [];
    const set: Record<string, unknown> = {
      HTMLCanvasElement: FakeCanvas,
      document: { getElementById: (id: string) => (id === 'view' ? canvas : id === 'failure' ? failure : null), addEventListener() {}, pointerLockElement: null, exitPointerLock() {} },
      addEventListener() {},
      innerWidth: 960,
      innerHeight: 640,
      location: { search: '' },
      matchMedia: () => ({ matches: false }),
      ImageData: class { data: Uint8ClampedArray; width: number; height: number; constructor(data: Uint8ClampedArray, width: number, height: number) { this.data = data; this.width = width; this.height = height; } },
      OffscreenCanvas: class { getContext() { return { drawImage() {}, getImageData: () => art }; } },
      createImageBitmap: async () => ({ width: art.width, height: art.height }),
      requestAnimationFrame: (f: () => void) => frames.push(f),
    };
    const saved = new Map<string, PropertyDescriptor | undefined>();
    const realFetch = globalThis.fetch;
    for (const [k, v] of Object.entries({ ...set, window: globalThis })) {
      saved.set(k, Object.getOwnPropertyDescriptor(globalThis, k));
      Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
    }
    saved.set('navigator', Object.getOwnPropertyDescriptor(globalThis, 'navigator'));
    Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [] }, configurable: true, writable: true });
    globalThis.fetch = (async (url: string) => { throw new Error(`the packaged game reached for ${url}`); }) as typeof fetch;
    try {
      runInThisContext(script);
      for (let i = 0; i < 50 && drawn.length === 0; i++) await new Promise(r => setTimeout(r, 5));
      assert.equal(failure.textContent, '', 'the page showed a failure');
      assert.equal(drawn.length > 0, true, 'the game drew nothing');
      const first = drawn[0]!;
      assert.deepEqual([first.width, first.height], [240, 160]);
      assert.ok(first.lit > 0);
      assert.equal(frames.length > 0, true, 'the game loop was scheduled');
    } finally {
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(globalThis, k, d);
        else delete (globalThis as Record<string, unknown>)[k];
      }
      globalThis.fetch = realFetch;
    }
  }));

  it('refuses a folder that is not an export, and an output that would swallow the export', sandbox(({ exported, out }) => {
    const empty = temp();
    try {
      assert.throws(() => packageGame(empty, out), (e: unknown) => e instanceof PackageError && /not an exported game/.test((e as Error).message));
      assert.throws(() => packageGame(exported, exported), (e: unknown) => e instanceof PackageError && /separate folders/.test((e as Error).message));
      assert.throws(() => packageGame(exported, join(exported, 'desktop')), PackageError);
      assert.throws(() => packageGame(join(exported, 'src'), exported), PackageError);
      writeFileSync(join(exported, 'index.html'), '<html></html>');
      assert.throws(() => packageGame(exported, out), (e: unknown) => e instanceof PackageError && /different version of the exporter/.test((e as Error).message));
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  }));

  it('writes launchers that parse, are executable where it matters, and say what they do', sandbox(({ exported, out }) => {
    packageGame(exported, out);
    for (const f of ['play.command', 'play.sh']) {
      assert.ok(readFileSync(join(out, f), 'utf8').startsWith('#!/bin/sh\n'));
      assert.equal(statSync(join(out, f)).mode & 0o111, 0o111, `${f} should be executable`);
      if (process.platform !== 'win32') assert.equal(spawnSync('sh', ['-n', join(out, f)]).status, 0, `${f} must parse as sh`);
    }
    const bat = readFileSync(join(out, 'play.bat'), 'utf8');
    assert.ok(bat.includes('\r\n') && !/[^\r]\n/.test(bat), 'play.bat uses CRLF line endings');
    for (const f of ['play.command', 'play.sh', 'play.bat']) assert.match(readFileSync(join(out, f), 'utf8'), /--app=/);
    const note = readFileSync(join(out, 'README.txt'), 'utf8');
    assert.match(note, /Starter Frontier/);
    assert.match(note, /not an installer and not a signed application/);
    assert.match(note, /no browser inside it/);
  }));

  it('serves only its own folder', sandbox(async ({ out }) => {
    writeFileSync(join(out, 'game.html'), '<p>hi</p>');
    mkdirSync(join(out, 'art'));
    writeFileSync(join(out, 'art/x.png'), 'png');
    chmodSync(join(out, 'game.html'), 0o644);
    const handler = createHandler(out);
    const ask = async (url: string, method = 'GET') => {
      const seen: { status?: number; headers?: Record<string, string>; body?: unknown } = {};
      await handler({ url, method }, { writeHead: (s: number, h: Record<string, string>) => { seen.status = s; seen.headers = h; }, end: (b: unknown) => { seen.body = b; } });
      return seen;
    };
    const home = await ask('/');
    assert.equal(home.status, 200);
    assert.match(home.headers!['content-type']!, /text\/html/);
    assert.equal(String(home.body), '<p>hi</p>');
    assert.equal((await ask('/art/x.png')).headers!['content-type'], 'image/png');
    assert.equal((await ask('/game.html?x=1')).status, 200);
    assert.equal((await ask('/nope')).status, 404);
    assert.equal((await ask('/art')).status, 404);
    assert.equal((await ask('/../package.json')).status, 404); // the address parser already resolves the dots
    assert.equal((await ask('/..%2f..%2fetc%2fpasswd')).status, 403);
    assert.equal((await ask('/art/..%2f..%2f..%2fetc%2fpasswd')).status, 403);
    assert.equal((await ask('/%00')).status, 403);
    assert.equal((await ask('/', 'POST')).status, 405);
    assert.equal((await ask('/', 'HEAD')).body, undefined);
  }));

  it('writes the repository\'s licence and notice when the export it reads is from before they travelled with it', sandbox(({ exported, out }) => {
    rmSync(join(exported, 'LICENSE'));
    rmSync(join(exported, 'NOTICE'));
    const files: string[] = packageGame(exported, out);
    assert.ok(files.includes('LICENSE') && files.includes('NOTICE'));
    assert.ok(readFileSync(join(out, 'LICENSE')).equals(readFileSync(join(ROOT, 'LICENSE'))));
    assert.equal(statSync(join(exported, 'index.html')).isFile(), true, 'the export is not changed');
  }));

  it('is one registered subcommand of the frontier tool, which exports the game by id first', sandbox(({ out }) => {
    const run = spawnSync(process.execPath, [join(ROOT, 'tools/frontier.mjs'), 'package', 'starter', out, '--json'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    const body = JSON.parse(run.stdout);
    assert.equal(body.ok, true);
    assert.equal(body.files, 10);
    assert.equal(statSync(join(out, 'game.html')).isFile(), true);
  }));
});
