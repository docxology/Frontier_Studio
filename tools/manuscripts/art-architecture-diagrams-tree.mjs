// The architecture paper's diagrams of what is on disk: a game folder and what booting does with it, what an export, a desktop
// folder and the public site contain, and the verification pyramid with the counts read from the repository.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { LAYERS } from '../boundaries.mjs';
import { ROOT } from '../lib.mjs';
import { defaultGame, gameDir, gameIds } from '../games.mjs';
import { lineWidth } from '../../src/render/text.ts';
import { ARROW, BLUE, GRAY, GREEN, INK, PAPER, PURPLE, SOFT, TONE, VERMILION, arrow, badge, box, caption, fade, finish, frameRect, grab, inOrder, key, line, list, para, path, rect, sheet, source, tag, text } from './art-architecture-diagrams-kit.mjs';

// ---- A game folder, and what booting does with it ---------------------------------------------------------------------

/** The files and folders of a game, from disk, with what an export carries. */
function gameTree(id) {
  const dir = gameDir(id);
  const carried = new Set(['project.json', 'maps', 'strings', 'art']);
  return readdirSync(dir)
    .sort()
    .map(name => {
      const isDir = statSync(join(dir, name)).isDirectory();
      const children = isDir ? readdirSync(join(dir, name)).sort() : [];
      return { name, isDir, children, carried: carried.has(name) };
    });
}

function project() {
  inOrder('src/runtime/boot.ts', ['migrate(stored)', 'validateProject(value', 'checkStrings(project', 'checkTuning(project.reveal)', 'loadWorld(project', 'bindArt(', 'createGame(map']);
  const id = defaultGame();
  const tree = gameTree(id);
  const projectKeys = Object.keys(JSON.parse(readFileSync(join(gameDir(id), 'project.json'), 'utf8')));
  const W = 1500;
  const H = 880;
  const out = sheet(W, H);
  caption(out, `a game is a folder: games/${id}/, and what booting does with it`);
  // ---- The tree ----
  const x0 = 30;
  let y = 84;
  const row = 22;
  const draw = (str, x, color = INK, scale = 2) => {
    text(out, str, x, y, color, scale);
  };
  tree.forEach((e, i) => {
    const last = i === tree.length - 1;
    const tone = e.carried ? 'green' : 'gray';
    rect(out, x0, y - 2, 22, 22, TONE[tone].fill);
    frameRect(out, x0, y - 2, 22, 22, TONE[tone].edge, 2);
    draw(e.isDir ? `${e.name}/` : e.name, x0 + 34, e.carried ? INK : GRAY, 3);
    y += 32;
    if (e.isDir && e.children.length > 0) {
      const shown = e.children.slice(0, 7);
      const more = e.children.length - shown.length;
      const names = shown.join('  ') + (more > 0 ? `  and ${more} more` : '');
      for (const rowText of wrapNames(names, 560)) {
        draw(rowText, x0 + 60, GRAY, 2);
        y += row;
      }
      y += 6;
    }
  });
  y += 8;
  const kx = key(out, x0, y, 'green', 'an export carries it') + 40;
  key(out, x0 + kx, y, 'gray', 'it stays in the repository');
  // ---- project.json ----
  y += 56;
  text(out, 'project.json holds', x0, y, INK, 3);
  let cx = x0;
  let cy = y + 38;
  for (const k of projectKeys) {
    const w = lineWidth(k, 2) + 28;
    if (cx + w > 700) {
      cx = x0;
      cy += 42;
    }
    rect(out, cx, cy, w, 34, [1, 1, 1]);
    frameRect(out, cx, cy, w, 34, SOFT, 2);
    text(out, k, cx + 14, cy + 9, INK, 2);
    cx += w + 10;
  }
  // ---- The boot pipeline ----
  const stages = [
    ['migrate', 'older formats are migrated; a newer one is refused', 'gray'],
    ['validate', 'the project and its map files: every problem, with a path', 'blue'],
    ['check strings', 'the string tables, or the list of languages', 'blue'],
    ['check the tuning', 'checkTuning, when the project carries a reveal tuning', 'blue'],
    ['load the world', 'the maps, with their art bound', 'green'],
    ['build the game', 'createGame, then the starting party', 'orange'],
  ];
  const px = 740;
  const bw = 400;
  const bh = 96;
  const gap = 18;
  text(out, 'bootProject, in order', px, 70, INK, 3);
  stages.forEach(([title, body, tone], i) => {
    const yy = 110 + i * (bh + gap);
    box(out, px, yy, bw, bh, { tone, title, body: [body], align: 'left', ts: 3, bs: 2, pad: 12 });
    if (i > 0) arrow(out, [[px + 50, yy - gap - 1], [px + 50, yy - 1]]);
    if (i >= 1 && i <= 3) arrow(out, [[px + bw + 3, yy + bh / 2], [px + bw + 40, yy + bh / 2]], { color: VERMILION });
  });
  const errY = 110 + 1 * (bh + gap);
  box(out, px + bw + 44, errY, 1470 - (px + bw + 44), 3 * (bh + gap) - gap, { tone: 'orange', title: 'ProjectError', body: ['the problems of the stage that found any, all together; the later stages do not run', 'the studio opens such a project anyway, lists the problems and shows a message instead of a game'], align: 'left', ts: 3, bs: 2 });
  return finish(out, 'fig_ar_project.png');
}

/** Names wrapped into lines no wider than `width` pixels at scale two. */
function wrapNames(str, width) {
  const rows = [];
  let cur = '';
  for (const word of str.split('  ')) {
    const next = cur === '' ? word : `${cur}  ${word}`;
    if (lineWidth(next, 2) > width && cur !== '') {
      rows.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur !== '') rows.push(cur);
  return rows;
}

// ---- What an export, a desktop folder and the site contain --------------------------------------------------------------

/** The layers of src/ that the player's entry point reaches by following imports, by the same recurrence as the exporter, on the source text. */
export function exportedLayers() {
  const seen = new Set();
  const queue = ['player/main.ts'];
  const src = join(ROOT, 'src');
  while (queue.length) {
    const rel = queue.pop();
    if (seen.has(rel)) continue;
    seen.add(rel);
    const code = readFileSync(join(src, rel), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    for (const m of code.matchAll(/(?:^|\n)\s*(?:import|export)\b[^'";]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      if (/^\s*(?:import|export)\s+type\b/.test(m[0])) continue; // erased before the exporter follows imports
      const spec = m[1] || m[2] || m[3];
      if (spec.startsWith('.')) queue.push(posix.normalize(posix.join(dirname(rel), spec)));
    }
  }
  const layers = new Set([...seen].map(f => f.split('/')[0]));
  return { files: seen.size, layers: [...layers].sort() };
}

function exportTrees() {
  const { files, layers } = exportedLayers();
  const all = Object.keys(LAYERS);
  const left = all.filter(l => !layers.includes(l)).sort();
  const games = gameIds();
  const W = 1500;
  const H = 800;
  const out = sheet(W, H);
  caption(out, 'what is shipped: an export, a desktop folder, the public site');
  const colW = 460;
  const xs = [30, 520, 1010];
  const top = 84;
  const heads = [['an export of one game', 'blue'], ['a desktop folder', 'green'], ['the public site', 'orange']];
  heads.forEach(([t, tone], i) => {
    fade(out, xs[i], top, colW, 46, tone);
    frameRect(out, xs[i], top, colW, 46, TONE[tone].edge, 2);
    text(out, t, xs[i] + 14, top + 11, INK, 3);
  });
  const item = (i, yy, name, note, tone = 'gray') => {
    rect(out, xs[i] + 12, yy, 18, 18, TONE[tone].fill);
    frameRect(out, xs[i] + 12, yy, 18, 18, TONE[tone].edge, 2);
    const sc = lineWidth(name, 3) > colW - 60 ? 2 : 3;
    text(out, name, xs[i] + 42, yy + (sc === 2 ? 4 : 0), INK, sc);
    if (note) {
      const rows = wrapText2(note, colW - 70);
      rows.forEach((r, k) => text(out, r, xs[i] + 42, yy + 28 + k * 20, GRAY, 2));
      return yy + 36 + rows.length * 20;
    }
    return yy + 36;
  };
  // Export.
  let y = top + 66;
  y = item(0, y, 'index.html', 'the page the game runs', 'blue');
  y = item(0, y, 'project.json', 'copied byte for byte', 'blue');
  y = item(0, y, 'maps/  strings/  art/', 'and any other folder the project names', 'blue');
  y = item(0, y, 'src/', `${files} modules: only what the player's entry reaches, in ${layers.length} layers (${layers.join(', ')})`, 'blue');
  y = item(0, y, 'CREDITS.md  credits.json', 'written from the provenance records', 'blue');
  y = item(0, y, 'LICENSE  NOTICE', 'travel with every export', 'blue');
  y += 8;
  para(out, `Left behind: ${left.join(', ')}, the recordings and the game's own build folder. Two exports of one game are byte for byte alike.`, xs[0] + 12, y, colW - 30, VERMILION, 2);
  // Desktop folder.
  y = top + 66;
  y = item(1, y, 'game.html', 'the whole game in one page: the exported modules joined into one script, the project, maps, strings and art in a table', 'green');
  y = item(1, y, 'CREDITS.md  credits.json', '', 'green');
  y = item(1, y, 'LICENSE  NOTICE', '', 'green');
  y = item(1, y, 'play.command  play.sh  play.bat', 'one launcher for each of three families of operating system', 'green');
  y = item(1, y, 'serve.mjs', 'a small static server in plain Node', 'green');
  y = item(1, y, 'README.txt', '', 'green');
  y += 8;
  para(out, 'It is not an installer or a signed application, and no browser engine is bundled.', xs[1] + 12, y, colW - 30, GRAY, 2);
  // Site.
  y = top + 66;
  y = item(2, y, 'index.html  about.html', 'the landing page, and the licence', 'orange');
  y = item(2, y, 'games/<id>/', `an export of each of the ${games.length} games, with its credits page, licence and notice, and a link back to all games`, 'orange');
  y = item(2, y, 'studio/', 'the studio built statically, with its own copy of the games, so its game picker works', 'orange');
  y = item(2, y, 'pictures/', 'one picture of each game', 'orange');
  y = item(2, y, 'manuscripts/', 'the rendered papers, when they exist', 'orange');
  y = item(2, y, 'LICENSE  NOTICE  .nojekyll', '', 'orange');
  y += 8;
  para(out, 'Plain HTML with inline styles and no script, font or outside request; every address is relative, so the site works from the root of a host and from a sub-path.', xs[2] + 12, y, colW - 30, GRAY, 2);
  para(out, 'The desktop folder is made from an export, and the site holds an export of each game; the studio, in the site, is a separate page.', 30, H - 70, 1400, GRAY, 2);
  return finish(out, 'fig_ar_export.png');
}

/** Words wrapped to `width` pixels at scale two. */
function wrapText2(str, width) {
  const rows = [];
  let cur = '';
  for (const word of str.split(' ')) {
    const next = cur === '' ? word : `${cur} ${word}`;
    if (lineWidth(next, 2) > width && cur !== '') {
      rows.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur !== '') rows.push(cur);
  return rows;
}

// ---- The verification pyramid -------------------------------------------------------------------------------------------

function evidence() {
  const tests = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.ts'));
  const declared = tests.reduce((n, f) => n + (readFileSync(join(ROOT, 'tests', f), 'utf8').match(/^\s*(?:it|test)(?:\.\w+)?\(/gm) ?? []).length, 0);
  const golden = Object.keys(JSON.parse(source('tests/golden/digests.json'))).length;
  const revealPoints = JSON.parse(source('tests/reveal.golden.json')).reveal.length;
  const gate = (source('tools/check.mjs').match(/^ {2}\{ id: '[a-z-]+'/gm) ?? []).length; // the entries of CHECKS, one line of the gate each
  const floor = grab('tests/parity.test.ts', /seen\.states >= (\d+)/);
  const games = gameIds();
  const playthroughs = games.reduce((n, id) => n + list(`games/${id}/recordings`).filter(f => f.startsWith('playthrough')).length, 0);
  const W = 1500;
  const H = 840;
  const out = sheet(W, H);
  caption(out, 'the evidence, from what runs on every change to what it leaves open');
  const levels = [
    ['not covered', '', 'gray', 'open', 'the pages in a real browser, sound, touch, a GPU renderer, and frames of partly explored ground in the gate'],
    ['golden frames', `${golden} frames`, 'purple', 'pins how it looks', `stored pictures of the three views; reveal() at ${revealPoints} points; applyReveal on stored cases`],
    ['whole-game recordings', `${playthroughs} of ${games.length} games`, 'green', 'pins how it plays', 'a scripted player plays each game in each view; replayed to a digest, and regenerated when the rules change'],
    ['parity and the reference', `${floor} states or more`, 'orange', 'pins that the views agree', 'random states in the three views against a description that draws nothing; the slow renderer against the fast'],
    ['tests', `${declared} in ${tests.length} files`, 'blue', 'pins what each part does', 'the rules, the reveal, the views, the studio and the tools, run in Node'],
    ['the gate', `${gate} checks`, 'gray', 'keeps the tree honest', 'layers, provenance, schema, strings, links, games, export and types, on a clean export of one commit'],
  ];
  const cx = 470;
  const top = 84;
  const lh = 104;
  const gap = 12;
  levels.forEach(([title, count, tone, head, body], i) => {
    const y = top + i * (lh + gap);
    const w = 300 + i * 118;
    const x = Math.round(cx - w / 2);
    fade(out, x, y, w, lh, tone);
    frameRect(out, x, y, w, lh, TONE[tone].edge, 2);
    const rows = wrapText2(title, w - 24).length;
    const t3 = lineWidth(title, 3) <= w - 24 ? [title] : null;
    if (t3) text(out, title, Math.round(x + (w - lineWidth(title, 3)) / 2), y + (count ? 18 : 40), INK, 3);
    else text(out, title, Math.round(x + (w - lineWidth(title, 2)) / 2), y + (count ? 22 : 44), INK, 2);
    if (count) text(out, count, Math.round(x + (w - lineWidth(count, 3)) / 2), y + 60, tone === 'gray' ? INK : TONE[tone].edge, 3);
    void rows;
    text(out, head, 960, y + 6, tone === 'gray' ? INK : TONE[tone].edge, 3);
    wrapText2(body, 510).forEach((r, k) => text(out, r, 960, y + 40 + k * 20, GRAY, 2));
    line(out, x + w + 6, y + lh / 2, 950, y + lh / 2, [0.8, 0.8, 0.78], 1, 4);
  });
  const bottom = top + levels.length * (lh + gap);
  para(out, 'Cheap checks that run on every change are at the base, and stored, slower artifacts above them. Benchmarks are outside the gate, because timing depends on the machine.', 30, bottom + 10, 1400, GRAY, 2);
  return finish(out, 'fig_ar_evidence.png');
}

export const TREE_DIAGRAMS = {
  'fig_ar_project.png': project,
  'fig_ar_export.png': exportTrees,
  'fig_ar_evidence.png': evidence,
};
