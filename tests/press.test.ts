// `frontier press` (tools/press.mjs): a game's own repository, played without the studio. The tests press one small game
// into temporary folders and check the layout, the index, that two presses are the same bytes, that the pressed root is a
// site of one game that plays offline, that the desktop folder is the one `package` writes, and what is refused.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, describe, it } from 'node:test';
// @ts-expect-error the tools are plain .mjs without types
import { PRESS_INDEX, PressError, creditsNote, pressGame, versionOf } from '../tools/press.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { bootProblems, linkProblems, offlineProblems } from '../tools/site.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { exportGame } from '../tools/export.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { packageGame } from '../tools/package/package.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { walk } from '../tools/lib.mjs';
import { gameDir } from '../tools/games.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const COMMIT = '0123abc';
const temp = () => mkdtempSync(join(tmpdir(), 'frontier-press-test-'));
const files = (dir: string): string[] => walk(dir);

/** A game kept somewhere else, as a submodule's folder is: cairnpost copied without its generator, with a VERSION and a CREDITS.md. */
function elsewhere(): string {
  const dir = join(temp(), 'away');
  cpSync(gameDir('cairnpost'), dir, { recursive: true, filter: src => !/\/build(\/|$)/.test(src) });
  writeFileSync(join(dir, 'VERSION'), '1.2.3\n');
  writeFileSync(join(dir, 'CREDITS.md'), '# Credits\n\nThe story is told after [a source](https://example.org/source) and `nothing else`.\n\n- one <b>thing</b>\n');
  return dir;
}

describe('pressing a game', () => {
  const game = elsewhere();
  const out = temp();
  const pressed = pressGame(game, out, { studioCommit: COMMIT });
  after(() => { rmSync(dirname(game), { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); });

  it('writes the export as the root of a branch, the desktop folder under desktop/, and an index that says what it wrote', () => {
    const all = files(out);
    assert.deepEqual(all, pressed.files);
    for (const f of ['index.html', 'project.json', 'maps/lowpost.json', 'art/cairnpost-tiles.png', 'strings/es.json', 'CREDITS.md', 'LICENSE', 'NOTICE', 'sw.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'share.png', 'credits.html', '.nojekyll', PRESS_INDEX, 'desktop/game.html', 'desktop/play.sh', 'desktop/serve.mjs']) assert.ok(all.includes(f), f);
    assert.ok(!all.some(f => f.startsWith('recordings/') || f === 'checks.mjs' || f === 'VERSION'), 'a game\'s studio-only files stay behind');
    const index = JSON.parse(readFileSync(join(out, PRESS_INDEX), 'utf8'));
    assert.deepEqual(index.game, { id: 'away', name: 'Cairnpost', version: '1.2.3' });
    assert.deepEqual(index.studio, { commit: COMMIT });
    assert.deepEqual(index.files.map((f: { path: string }) => f.path), all.filter(f => f !== PRESS_INDEX), 'every file but the index itself, sorted');
    for (const f of index.files as { path: string; bytes: number; sha256: string }[]) assert.equal(statSync(join(out, f.path)).size, f.bytes, f.path);
    assert.equal(pressed.bytes, all.reduce((n, f) => n + statSync(join(out, f)).size, 0));
  });

  it('is the same bytes twice, and a second press into the same folder changes nothing', () => {
    const again = temp();
    try {
      pressGame(game, again, { studioCommit: COMMIT });
      assert.deepEqual(files(again), files(out));
      for (const f of files(out)) assert.ok(readFileSync(join(again, f)).equals(readFileSync(join(out, f))), `${f} differs`);
      pressGame(game, out, { studioCommit: COMMIT });
      assert.deepEqual(files(out), files(again));
      for (const f of files(out)) assert.ok(readFileSync(join(again, f)).equals(readFileSync(join(out, f))), `${f} differs after pressing again`);
    } finally {
      rmSync(again, { recursive: true, force: true });
    }
  });

  it('has the export\'s files byte for byte (but its page), and the package\'s desktop folder byte for byte', () => {
    const plain = temp();
    try {
      const exported = exportGame(game, join(plain, 'export'));
      for (const f of exported.filter((x: string) => x !== 'index.html')) assert.ok(readFileSync(join(out, f)).equals(readFileSync(join(plain, 'export', f))), `${f} is not the export's`);
      packageGame(join(plain, 'export'), join(plain, 'desktop'));
      for (const f of files(join(plain, 'desktop'))) assert.ok(readFileSync(join(out, 'desktop', f)).equals(readFileSync(join(plain, 'desktop', f))), `desktop/${f} is not the package's`);
      assert.deepEqual(files(join(out, 'desktop')), files(join(plain, 'desktop')));
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  });

  it('is a site of one game: its links resolve, it installs and plays offline, and it boots', async () => {
    const site = temp();
    try {
      // The offline and boot checks read the site's layout, games/<id>/, so the pressed root is checked in that place, without desktop/ and the index the worker leaves out.
      const at = join(site, 'games', 'away');
      cpSync(out, at, { recursive: true, filter: src => !/\/(desktop|press\.json)$/.test(src) && !src.endsWith('/desktop/') });
      // The one address that leaves the folder is the link the game's own CREDITS.md makes, which a person follows and nothing fetches.
      assert.deepEqual(linkProblems(out, { repo: 'https://example.org/source' }), [], 'the pressed folder: no link or import leaves it or dangles');
      assert.deepEqual(offlineProblems(site, ['away']), []);
      assert.deepEqual(await bootProblems(site, ['away']), []);
      const worker = readFileSync(join(out, 'sw.js'), 'utf8');
      assert.ok(!worker.includes('desktop/') && !worker.includes(PRESS_INDEX), 'the worker keeps the game, not the desktop folder or the index');
      const page = readFileSync(join(out, 'index.html'), 'utf8');
      assert.ok(!page.includes('id="site-bar"') && !page.includes('../../'), 'no strip that links to a site above, and no address above the folder');
      assert.ok(page.includes('href="./credits.html"') && page.includes('content="./share.png"') && !page.includes('og:url'));
      const credits = readFileSync(join(out, 'credits.html'), 'utf8');
      assert.ok(credits.includes('<a href="https://example.org/source">a source</a>') && credits.includes('<code>nothing else</code>') && credits.includes('one &lt;b&gt;thing&lt;/b&gt;'), 'the game\'s own CREDITS.md is on the credits page, escaped');
    } finally {
      rmSync(site, { recursive: true, force: true });
    }
  });

  it('writes absolute addresses under --url, and only then', () => {
    const o = temp();
    try {
      pressGame(game, o, { studioCommit: COMMIT, url: 'https://example.org/away/' });
      const page = readFileSync(join(o, 'index.html'), 'utf8');
      assert.ok(page.includes('<meta property="og:url" content="https://example.org/away/">') && page.includes('content="https://example.org/away/share.png"'));
      assert.deepEqual(JSON.parse(readFileSync(join(o, PRESS_INDEX), 'utf8')).url, 'https://example.org/away/');
      const site = temp();
      try {
        cpSync(o, join(site, 'games', 'away'), { recursive: true, filter: src => !/\/(desktop|press\.json)$/.test(src) });
        assert.deepEqual(offlineProblems(site, ['away'], { url: 'https://example.org/away/' }).filter((p: string) => !/og:image/.test(p)), []);
      } finally {
        rmSync(site, { recursive: true, force: true });
      }
    } finally {
      rmSync(o, { recursive: true, force: true });
    }
  });
});

describe('the folder pressed into', () => {
  const game = elsewhere();
  after(() => rmSync(dirname(game), { recursive: true, force: true }));

  it('keeps what is not the press\'s (.git, CNAME), replaces what an earlier press wrote, and refuses a folder that is neither empty nor a press', () => {
    const out = temp();
    try {
      mkdirSync(join(out, '.git'));
      writeFileSync(join(out, '.git', 'HEAD'), 'ref: refs/heads/pages\n');
      writeFileSync(join(out, 'CNAME'), 'example.org\n');
      pressGame(game, out, { studioCommit: COMMIT });
      writeFileSync(join(out, 'notes.txt'), 'mine');
      writeFileSync(join(game, 'VERSION'), '1.2.4\n');
      pressGame(game, out, { studioCommit: COMMIT });
      assert.equal(readFileSync(join(out, '.git', 'HEAD'), 'utf8'), 'ref: refs/heads/pages\n');
      assert.equal(readFileSync(join(out, 'CNAME'), 'utf8'), 'example.org\n');
      assert.equal(readFileSync(join(out, 'notes.txt'), 'utf8'), 'mine', 'a file the press did not write is left');
      assert.equal(JSON.parse(readFileSync(join(out, PRESS_INDEX), 'utf8')).game.version, '1.2.4');
      writeFileSync(join(game, 'VERSION'), '1.2.3\n');

      const stranger = temp();
      writeFileSync(join(stranger, 'precious.txt'), 'mine');
      assert.throws(() => pressGame(game, stranger, { studioCommit: COMMIT }), (e: unknown) => e instanceof PressError && /holds no press\.json/.test((e as Error).message));
      assert.deepEqual(readdirSync(stranger), ['precious.txt']);
      rmSync(stranger, { recursive: true, force: true });
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it('refuses the game folder, the studio and anything holding either, and writes nothing', () => {
    for (const bad of [game, join(game, 'dist'), dirname(game), ROOT, join(ROOT, 'src'), join(ROOT, 'games', 'saltwrack', 'out')]) {
      const existed = existsSync(bad);
      assert.throws(() => pressGame(game, bad, { studioCommit: COMMIT }), (e: unknown) => e instanceof PressError, bad);
      assert.equal(existsSync(bad), existed, `${bad} is as it was`);
    }
  });

  it('refuses a bad address, commit or version, and a folder that is no game', () => {
    const out = join(temp(), 'o');
    assert.throws(() => pressGame(game, out, { url: 'example.org' }), /closing slash/);
    assert.throws(() => pressGame(game, out, { studioCommit: 'not-a-commit' }), /not a commit hash/);
    assert.throws(() => pressGame(dirname(game), out, { studioCommit: COMMIT }), /holds no project\.json/);
    writeFileSync(join(game, 'VERSION'), 'next\n');
    assert.throws(() => pressGame(game, out, { studioCommit: COMMIT }), /not a version like 0\.1\.0/);
    assert.throws(() => versionOf(game), PressError);
    writeFileSync(join(game, 'VERSION'), '1.2.3\n');
    assert.equal(existsSync(out), false, 'nothing was written');
  });

  it('refuses a press index that lists files outside the folder and leaves them in place', () => {
    const parent = temp();
    const out = join(parent, 'out');
    const sentinel = join(parent, 'sentinel.txt');
    try {
      mkdirSync(out);
      writeFileSync(sentinel, 'keep');
      writeFileSync(join(out, PRESS_INDEX), JSON.stringify({ files: [{ path: '../sentinel.txt' }] }));
      assert.throws(() => pressGame(game, out, { studioCommit: COMMIT }), (e: unknown) => e instanceof PressError && /outside/.test((e as Error).message));
      assert.equal(readFileSync(sentinel, 'utf8'), 'keep');
      for (const path of ['/etc/hosts', join(parent, 'sentinel.txt')]) {
        writeFileSync(join(out, PRESS_INDEX), JSON.stringify({ files: [{ path }] }));
        assert.throws(() => pressGame(game, out, { studioCommit: COMMIT }), PressError, path);
      }
      assert.equal(readFileSync(sentinel, 'utf8'), 'keep');
    } finally {
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it('refuses a game whose assets have no record, naming each, and writes nothing', () => {
    const copy = elsewhere();
    const out = join(temp(), 'o');
    try {
      rmSync(join(copy, 'art', 'PROVENANCE.json'));
      assert.throws(() => pressGame(copy, out, { studioCommit: COMMIT }), (e: unknown) => e instanceof PressError && /PROVENANCE|provenance|record/i.test((e as Error).message));
      assert.equal(existsSync(out), false);
    } finally {
      rmSync(dirname(copy), { recursive: true, force: true });
    }
  });
});

describe('the credits note', () => {
  it('turns the game\'s own CREDITS.md into escaped HTML: headings, lists, paragraphs and https links only', () => {
    assert.equal(creditsNote('# A\n\n## B'), '<h2>A</h2>\n<h3>B</h3>');
    assert.equal(creditsNote('- x\n- <y>'), '<ul><li>x</li><li>&lt;y&gt;</li></ul>');
    assert.equal(creditsNote('see [it](javascript:alert(1)) and [that](https://a.example/b)'), '<p>see [it](javascript:alert(1)) and <a href="https://a.example/b">that</a></p>');
  });
});

describe('frontier press', () => {
  it('presses a game by id, prints what it wrote as JSON, and says what is missing', () => {
    const out = temp();
    try {
      const run = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'tools/frontier.mjs'), 'press', ...args, '--json'], { encoding: 'utf8' });
      const ok = run('saltwrack', out, '--studio-commit', COMMIT);
      assert.equal(ok.status, 0, ok.stdout + ok.stderr);
      const body = JSON.parse(ok.stdout);
      assert.equal(body.ok, true);
      assert.equal(body.files, files(out).length);
      assert.equal(body.studioCommit, COMMIT);
      assert.equal(body.version, null);
      assert.ok(existsSync(join(out, 'desktop', 'game.html')));
      const none = run('saltwrack');
      assert.equal(none.status, 1);
      assert.match(JSON.parse(none.stdout).problems[0].message, /usage: press <game> <outDir>/);
      const bad = run('saltwrack', join(ROOT, 'src'));
      assert.equal(bad.status, 1);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
