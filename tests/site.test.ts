// The public site (tools/site.mjs): what a build writes, what it refuses, and what its check finds wrong. The tests build one
// game into a temporary folder; `node tools/frontier.mjs site --check` builds every game and the studio and takes a few seconds more.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { decodePng } from './support/png.ts';
// @ts-expect-error the tools are plain .mjs without types
import { MARKER, SiteError, aboutPage, bootProblems, buildSite, controls, firstParagraph, gameInfo, landingPage, linkProblems, outDirProblems, pictureOf, publicAddress, publishInstructions, sameFolder, trackedFolders } from '../tools/site.mjs';
import { gameIds, incubatedGameIds, presentGameIds } from '../tools/games.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const REPO = 'https://example.org/someone/frontier';
const temp = () => mkdtempSync(join(tmpdir(), 'frontier-site-test-'));
const one = { games: ['saltwrack'], studio: false, manuscripts: false, repo: REPO };
const write = (root: string, rel: string, text: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};
const read = (root: string, rel: string) => readFileSync(join(root, rel), 'utf8');

describe('the output folder', () => {
  it('is emptied only when it is empty, missing or an earlier site build; a stranger is refused with nothing touched', () => {
    const out = temp();
    try {
      write(out, 'precious.txt', 'mine');
      assert.throws(() => buildSite(out, one), (e: unknown) => e instanceof SiteError && /not empty and is not a previous site build/.test((e as Error).message));
      assert.equal(read(out, 'precious.txt'), 'mine');
      rmSync(join(out, 'precious.txt'));
      buildSite(out, one); // empty: fine
      assert.ok(existsSync(join(out, MARKER)));
      write(out, 'stale.txt', 'left over');
      buildSite(out, one); // an earlier build: emptied and written again
      assert.ok(!existsSync(join(out, 'stale.txt')));
      assert.ok(existsSync(join(out, '.nojekyll')));
      buildSite(join(out, 'inner-never-made-before'), one); // a missing folder is made, even inside a build
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  it('refuses the repository, a folder that holds it, a tracked folder, a place inside one, and a file', () => {
    const scratch = temp();
    try {
      write(scratch, 'a-file', 'x');
      symlinkSync(join(ROOT, 'src'), join(scratch, 'link-to-src'));
      for (const bad of [ROOT, dirname(ROOT), join(ROOT, 'src'), join(ROOT, 'games', 'newgame'), join(ROOT, 'docs'), join(ROOT, 'tools'), join(ROOT, 'node_modules'), join(scratch, 'a-file'), join(scratch, 'link-to-src', 'out')]) {
        assert.ok((outDirProblems(bad) as string[]).length > 0, `${bad} should be refused`);
        assert.throws(() => buildSite(bad, one), SiteError, bad);
      }
      assert.deepEqual(outDirProblems(join(ROOT, 'dist', 'site')), []); // the default is untracked
      assert.deepEqual(outDirProblems(join(scratch, 'fresh')), []);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  it('knows the tracked folders without git, as a clean export of a commit has none', () => {
    const root = temp();
    try {
      for (const d of ['src', 'docs', 'dist', 'out', 'node_modules']) mkdirSync(join(root, d));
      assert.deepEqual(trackedFolders(root), ['.git', 'docs', 'node_modules', 'src']);
      assert.ok((trackedFolders(ROOT) as string[]).includes('tools'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('a build of one game', () => {
  const built = (() => {
    const out = temp();
    const result = buildSite(out, one);
    return { out, result };
  })();

  it('is static, sub-path safe and complete: the landing page, the licence, a game with its credits, a picture, .nojekyll', () => {
    const { out, result } = built;
    for (const f of ['index.html', 'about.html', 'LICENSE', 'NOTICE', '.nojekyll', MARKER, 'games/saltwrack/index.html', 'games/saltwrack/LICENSE', 'games/saltwrack/NOTICE', 'games/saltwrack/credits.html', 'games/saltwrack/CREDITS.md', 'games/saltwrack/credits.json', 'pictures/saltwrack.png', 'pictures/saltwrack-unseen.png']) {
      assert.ok(result.files.includes(f), `missing ${f}`);
    }
    assert.equal(read(out, '.nojekyll'), '');
    assert.ok(read(out, 'LICENSE').includes('Apache License'));
    assert.deepEqual(linkProblems(out, { repo: REPO }), []);
    for (const page of ['index.html', 'about.html', 'games/saltwrack/index.html', 'games/saltwrack/credits.html']) {
      const html = read(out, page);
      assert.doesNotMatch(html.replaceAll(`href="${REPO}"`, ''), /\b(?:href|src)="(?:\/|https?:|\/\/)/, `${page} has an absolute address`);
    }
    assert.match(read(out, 'index.html'), new RegExp(`href="${REPO}"`));
  });

  it('is the same bytes every time, in a new folder and in the same one', () => {
    const other = temp();
    try {
      buildSite(other, one);
      assert.deepEqual(sameFolder(built.out, other), []);
      buildSite(built.out, one);
      assert.deepEqual(sameFolder(built.out, other), []);
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });

  it('draws the picture with the real top-down view: a deterministic 240 by 160 PNG, gray and coarse before and in colour after', () => {
    const full = readFileSync(join(built.out, 'pictures/saltwrack.png'));
    const unseen = readFileSync(join(built.out, 'pictures/saltwrack-unseen.png'));
    assert.ok(pictureOf('saltwrack', 1).equals(full));
    const a = decodePng(full);
    const b = decodePng(unseen);
    assert.deepEqual([a.width, a.height, b.width, b.height], [240, 160, 240, 160]);
    const colourful = (p: { data: Uint8ClampedArray }) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (Math.abs(p.data[i]! - p.data[i + 1]!) > 12 || Math.abs(p.data[i + 1]! - p.data[i + 2]!) > 12) n++; return n; };
    assert.ok(colourful(a) > 20 * colourful(b), 'the explored picture has colour the unexplored one lacks');
  });

  it('puts a link back above the game, outside the area the game is fitted to, and gives the game its own title and credits page', () => {
    const html = read(built.out, 'games/saltwrack/index.html');
    assert.match(html, /<title>Saltwrack<\/title>/);
    assert.ok(html.indexOf('id="site-bar"') < html.indexOf('id="stage"'), 'the bar is a sibling above the stage');
    assert.match(html, /<nav id="site-bar"[^>]*><a href="\.\.\/\.\.\/index\.html">/);
    assert.match(html, /top: var\(--bar, 0px\)/, 'the stage starts below the bar');
    assert.match(html, /:root\{--bar:44px\}/);
    assert.match(html, /href="\.\/credits\.html"/);
    assert.doesNotMatch(html, /<!-- site-bar -->/);
    assert.match(read(built.out, 'games/saltwrack/credits.html'), /frontier-5x8/);
  });

  it('boots its game headlessly at a sub-path address, draws a first frame behind "tap to start", and fetches only its own files', async () => {
    assert.deepEqual(await bootProblems(built.out, ['saltwrack']), []);
  });

  it('says what Frontier Studio is, how to play, the licence and where the source is, with no script and no outside address', () => {
    const html = read(built.out, 'index.html');
    assert.match(html, /<h1>/);
    assert.match(html, /<main id="main">/);
    assert.match(html, /<header class="top">/);
    assert.match(html, /<footer>/);
    assert.match(html, /Tap it, or press any key, to begin/);
    assert.match(html, /<title>Frontier Studio: play the games<\/title>/);
    assert.doesNotMatch(html, /<script|<link|@import|url\(/i);
    assert.match(html, /prefers-color-scheme:dark/);
    assert.match(html, /name="viewport"/);
    assert.match(html, /:focus-visible/);
    assert.match(html, /alt="A short film of Saltwrack/, 'the card is a film (P-11), described in words');
    const about = read(built.out, 'about.html');
    assert.match(about, /Apache License 2\.0/);
    assert.match(about, /proprietary/);
    assert.match(about, /public/);
  });

  it('leaves no trace outside its folder', () => {
    rmSync(built.out, { recursive: true, force: true });
    assert.ok(!existsSync(built.out));
  });
});

describe('the landing page', () => {
  it('lists every game under games/ with its name, a paragraph, a picture, a Play button and what it shows', () => {
    const ids: string[] = gameIds();
    assert.ok(ids.length >= 3);
    const infos = ids.map((id: string) => gameInfo(id));
    const html: string = landingPage(infos, { repo: REPO });
    for (const info of infos) {
      assert.ok(html.includes(`href="games/${info.id}/index.html"`), `${info.id} has no Play link`);
      assert.ok(html.includes(`Play ${info.name}`));
      assert.ok(html.includes(`src="pictures/${info.id}-film.png"`), `${info.id}: the card moves`);
      assert.ok(html.includes(`srcset="pictures/${info.id}.png"`), `${info.id}: and holds still, as the picture, for a person who asked for less motion`);
      assert.ok(info.description.length > 40 && !/\.md\b/.test(info.description), `${info.id}: ${info.description}`);
      assert.ok(info.facts.length >= 3);
      for (const fact of info.facts) assert.ok(html.includes(fact.replace(/&/g, '&amp;')), fact);
    }
    assert.equal((html.match(/<li class="card">/g) ?? []).length, ids.length);
  });

  it('states the controls from the engine tables: the keys, pause, the views, touch buttons', () => {
    const c = controls();
    const rows = Object.fromEntries(c.rows.map((r: { what: string; groups: string[][] }) => [r.what, r.groups.map(g => g.join(' '))]));
    assert.deepEqual(rows['Walk, seen from above'], ['W A S D', '↑ ← ↓ →']);
    assert.deepEqual(rows['Pause menu and settings'], ['Tab', 'P']);
    assert.deepEqual(rows['Switch view'], ['V']);
    assert.deepEqual(rows['Go to the chase view'], ['2']);
    assert.deepEqual(c.touchButtons, ['OK', 'Back', 'Menu']);
  });

  it('describes the pad and touch ways of choosing a view from the input tables, and the page says them', () => {
    const c = controls();
    assert.deepEqual(c.pad.choose, [{ button: 'LB', view: 'top-down' }, { button: 'RB', view: 'chase' }, { button: 'RT', view: 'first person' }]);
    assert.equal(c.pad.switchView, 'Y');
    assert.deepEqual(c.pad.run, ['L3', 'LB'], 'the page glosses L3 as a click of the left stick');
    assert.deepEqual(c.touch.views, ['Top-down', 'Chase', 'First person']);
    assert.equal(c.touch.holdSeconds, 0.5);
    const html: string = landingPage([], { repo: null });
    assert.match(html, /hold <strong>Y<\/strong> and press <strong>LB<\/strong> for top-down, <strong>RB<\/strong> for chase, <strong>RT<\/strong> for first person/);
    assert.match(html, /hold it for 0\.5 seconds to open 3 buttons, <strong>Top-down<\/strong>, <strong>Chase<\/strong>, <strong>First person<\/strong>/);
  });

  it('carries the first paragraph of a README without the sentences that point elsewhere', () => {
    const md = '# Title\n\n[badge]\n\nA small game about [tides](docs/x.md) and `salt`. It has **three** maps. Everything is below. This page says how to run it. See games/other/ for more.\n\nSecond.';
    assert.equal(firstParagraph('# Only a title'), null);
    assert.equal(firstParagraph(md.replace('[badge]\n\n', '')), 'A small game about tides and salt. It has three maps.');
  });

  it('about says the licence in a paragraph: Apache 2.0, forks including proprietary ones welcome', () => {
    assert.match(aboutPage({ repo: null }), /Apache License 2\.0[\s\S]*proprietary/);
  });
});

describe('the check', () => {
  it('finds a link that does not resolve, an absolute path, an outside address, a missing fragment and a stylesheet that loads something', () => {
    const root = temp();
    try {
      write(root, 'index.html', '<a href="about.html#top">ok</a><a href="gone.html">x</a><a href="/abs.html">x</a><img src="https://elsewhere.test/a.png"><a href="about.html#nope">x</a><a href="sub/">dir</a><a href="#local">l</a><h2 id="local"></h2><style>a{background:url(https://elsewhere.test/b.png)}</style><a href="https://example.org/repo">repo</a>');
      write(root, 'about.html', '<h1 id="top">About</h1>');
      write(root, 'sub/index.html', '<script src="../missing.js"></script>');
      const found: string[] = linkProblems(root, { repo: 'https://example.org/repo' });
      const has = (re: RegExp) => assert.ok(found.some(p => re.test(p)), `no problem matching ${re}: ${found.join(' | ')}`);
      has(/gone\.html.*not in the site/);
      has(/\/abs\.html.*absolute path/);
      has(/elsewhere\.test\/a\.png.*absolute or external/);
      has(/#nope/);
      has(/stylesheet loads https:\/\/elsewhere\.test\/b\.png/);
      has(/missing\.js/);
      assert.equal(found.length, 6, found.join('\n'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('finds script that imports or fetches what is not there or not relative, and any network API', () => {
    const root = temp();
    try {
      write(root, 'a.js', ["import { x } from './b.js';", "import { y } from './nothere.js';", "import { z } from 'left-pad';", "fetch('/data.json');", "fetch('./b.js');", "fetch('https://elsewhere.test/x');", 'fetch(`${base}art/${file}`);', "const w = new WebSocket('wss://x.test');", "// fetch('/in-a-comment.json')"].join('\n'));
      write(root, 'b.js', 'export const x = 1;');
      const found: string[] = linkProblems(root);
      const has = (re: RegExp) => assert.ok(found.some(p => re.test(p)), `no problem matching ${re}: ${found.join(' | ')}`);
      has(/imports '\.\/nothere\.js'/);
      has(/imports 'left-pad'.*not a relative path/);
      has(/reaches for '\/data\.json'.*absolute path/);
      has(/reaches for 'https:\/\/elsewhere\.test\/x'/);
      has(/uses WebSocket/);
      assert.ok(!found.some(p => /in-a-comment|b\.js/.test(p)), found.join('\n'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('finds a game that does not boot (a missing map), and one whose address leaves the site', async () => {
    const out = temp();
    try {
      buildSite(out, one);
      rmSync(join(out, 'games/saltwrack/maps/strand.json'));
      const found: string[] = await bootProblems(out, ['saltwrack']);
      assert.ok(found.some(p => /showed a failure.*strand/.test(p)), found.join('\n'));
      const other = temp();
      try {
        buildSite(other, one);
        const main = join(other, 'games/saltwrack/src/player/main.js');
        writeFileSync(main, readFileSync(main, 'utf8').replace("'./project.json'", "'/project.json'"));
        const escaped: string[] = await bootProblems(other, ['saltwrack']);
        assert.ok(escaped.some(p => /outside \/repo\//.test(p)), escaped.join('\n'));
      } finally {
        rmSync(other, { recursive: true, force: true });
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});

describe('publishing, which this tool only describes', () => {
  it('strips credentials and .git from a remote, whichever way it is written', () => {
    assert.equal(publicAddress('https://user:secret@github.com/owner/repo.git'), 'https://github.com/owner/repo');
    assert.equal(publicAddress('git@github.com:owner/repo.git'), 'https://github.com/owner/repo');
    assert.equal(publicAddress('https://github.com/owner/repo/'), 'https://github.com/owner/repo');
    assert.equal(publicAddress('file:///somewhere'), null);
    assert.equal(publicAddress(''), null);
  });

  it('refuses a --repo that is no address, before building anything', () => {
    const tree = temp();
    try {
      const run = spawnSync(process.execPath, [join(ROOT, 'tools/frontier.mjs'), 'site', join(tree, 'out'), '--repo', 'nonsense'], { encoding: 'utf8' });
      assert.equal(run.status, 1);
      assert.match(run.stderr, /not an http\(s\) or git address/);
      assert.equal(existsSync(join(tree, 'out')), false);
    } finally {
      rmSync(tree, { recursive: true, force: true });
    }
  });

  it('prints the commands of a clean temporary clone, the gh-pages branch, one commit and an ordinary push, and the Pages settings', () => {
    const text: string = (publishInstructions('/tmp/tree', REPO) as string[]).join('\n');
    for (const part of ['git clone --no-checkout', 'git switch gh-pages 2>/dev/null || git switch --orphan gh-pages', 'git rm -r -q --ignore-unmatch .', 'cp -R "$site"/. .', 'git add --all', 'git commit', 'git push origin gh-pages', 'Deploy from a branch', 'gh-pages', 'public', 'private']) assert.ok(text.includes(part), part);
    assert.ok(text.includes(`${REPO}.git`));
    assert.doesNotMatch(text, /\bgh (?:repo|api|pr)\b/);
    assert.doesNotMatch(text, /--force|\+gh-pages/, 'publishing never forces a push');
  });

  it('`frontier site --branch-tree <dir>` builds the tree there and prints the commands, without contacting anything', () => {
    const tree = temp();
    try {
      const run = spawnSync(process.execPath, [join(ROOT, 'tools/frontier.mjs'), 'site', '--branch-tree', tree, '--repo', REPO], { encoding: 'utf8' });
      assert.equal(run.status, 0, run.stderr);
      assert.match(run.stdout, /git switch --orphan gh-pages/);
      assert.ok(existsSync(join(tree, 'index.html')) && existsSync(join(tree, '.nojekyll')) && existsSync(join(tree, 'studio/index.html')));
      for (const id of gameIds()) assert.ok(existsSync(join(tree, 'games', id, 'index.html')));
      const refused = spawnSync(process.execPath, [join(ROOT, 'tools/frontier.mjs'), 'site', join(ROOT, 'src'), '--repo', REPO], { encoding: 'utf8' });
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, /overlaps src\//);
    } finally {
      rmSync(tree, { recursive: true, force: true });
    }
  });
});

describe('incubated games on the site', () => {
  it('are refused by name unless asked for, and built when asked and present', () => {
    const present = (incubatedGameIds() as string[]).filter(id => (presentGameIds() as string[]).includes(id));
    const out = temp();
    try {
      // A game that is not tracked here is no game of the site, with or without its files.
      assert.throws(() => buildSite(out, { ...one, games: ['no-such-incubated-game'], incubated: true }), SiteError);
      for (const id of present) {
        assert.throws(() => buildSite(out, { ...one, games: [id] }), (e: unknown) => e instanceof SiteError && /no such game/.test((e as Error).message), id);
        const built = buildSite(out, { ...one, games: [id], incubated: true });
        assert.deepEqual(built.games, [id]);
        assert.ok(existsSync(join(out, 'games', id, 'index.html')), `${id} has no page`);
      }
      // Asking for incubated games never drops a tracked one.
      for (const id of gameIds() as string[]) assert.ok((presentGameIds() as string[]).includes(id), id);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
