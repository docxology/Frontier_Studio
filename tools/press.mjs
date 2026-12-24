// Press a game out: everything a game's own repository needs to be played without the studio, written into one folder.
//
//   node tools/frontier.mjs press <game> <outDir> [--url <address>] [--studio-commit <sha>]
//
// A game may live in a repository of its own, mounted under games/ as a git submodule (docs/EXPORT.md, "A game in its own
// repository"). Pressing it writes, laid out to be served from the root of a branch:
//
//   - the standalone export (what `frontier export` writes), made installable and playable offline the way the public
//     site makes each game: a worker (sw.js), a manifest and icons, a share picture, tags, a credits page (credits.html)
//     and a `.nojekyll`;
//   - desktop/, the folder that opens by double click (what `frontier package` writes);
//   - press.json, the index: the game, its version, the studio commit it was pressed with, and every file with its size and digest.
//
// Deterministic: sorted, no times, so the same game and the same studio commit give the same bytes. The worker keeps the
// game's files and leaves out desktop/ and press.json. Nothing is written unless the whole press succeeds, and a later press
// into the same folder replaces what the earlier one wrote (press.json lists it) and leaves everything else, such as `.git`.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { ROOT, walk } from './lib.mjs';
import { ExportError, exportGame } from './export.mjs';
import { packageGame, PackageError } from './package/package.mjs';
import { SiteError, dressGame, gameInfo, shareOf, writeWorkerFile } from './site.mjs';
import { trackedFolders } from './site.mjs';

/** The index of what a press wrote, at the root of the pressed folder. It is also what marks a folder as one this tool pressed. */
export const PRESS_INDEX = 'press.json';
/** The optional file of the game folder that holds its version, one line such as `0.1.0`. */
export const VERSION_FILE = 'VERSION';
/** Where the desktop folder goes, inside the pressed folder. */
export const DESKTOP = 'desktop';
/** What may already stand in a folder pressed into for the first time: the repository of a branch it will be committed to. */
const PRESERVED = ['.git', 'CNAME'];

/** Raised when a game cannot be pressed; `problems` are sentences, and nothing was written. */
export class PressError extends Error {
  constructor(problems) {
    const list = Array.isArray(problems) ? problems : [problems];
    super(list.join('\n'));
    this.problems = list;
  }
}

const inside = (child, parent) => child === parent || child.startsWith(parent + sep);

/** `path` with every symlink resolved as far as the path exists, then the rest appended (macOS temporary folders are links). */
function realish(path) {
  let head = resolve(path);
  const tail = [];
  while (!existsSync(head)) {
    tail.unshift(basename(head));
    const up = dirname(head);
    if (up === head) break;
    head = up;
  }
  return join(realpathSync(head), ...tail);
}

/** The game's version: the line of its VERSION file, or null when it has none. */
export function versionOf(gameDir) {
  const file = join(gameDir, VERSION_FILE);
  if (!existsSync(file)) return null;
  const text = readFileSync(file, 'utf8').trim();
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(text)) throw new PressError(`${VERSION_FILE} holds '${text}', which is not a version like 0.1.0.`);
  return text;
}

/** The commit of the studio checkout (`git rev-parse HEAD` of this repository), or null when it is not a git checkout (a clean export of a commit has none). */
export function studioCommitOf(root = ROOT) {
  if (!existsSync(join(root, '.git'))) return null;
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    return null; // a checkout git cannot read has no commit to record; the index then says so with null
  }
}

/** The reasons `outDir` cannot be pressed into, as sentences; none when it can. */
export function outDirProblems(gameDir, outDir) {
  const out = realish(outDir);
  const game = realish(gameDir);
  const base = realpathSync(ROOT);
  const problems = [];
  if (inside(out, game) || inside(game, out)) problems.push(`${outDir} and the game folder ${gameDir} overlap; press into a folder of its own (a worktree of the pages branch, or a temporary folder).`);
  if (inside(base, out)) problems.push(`${outDir} is the studio repository or a folder that holds it.`);
  for (const folder of trackedFolders(ROOT)) if (folder !== '.git' && (inside(out, join(base, folder)) || inside(join(base, folder), out))) problems.push(`${outDir} overlaps ${folder}/, a tracked folder of the studio.`);
  if (existsSync(out)) {
    if (!statSync(out).isDirectory()) problems.push(`${outDir} is a file, not a folder.`);
    else if (!existsSync(join(out, PRESS_INDEX))) {
      const strays = readdirSync(out).filter(name => !PRESERVED.includes(name));
      if (strays.length > 0) problems.push(`${outDir} is not empty and holds no ${PRESS_INDEX}, so it is not a folder an earlier press wrote (it holds ${strays.slice(0, 4).join(', ')}${strays.length > 4 ? ', ...' : ''}); name an empty folder.`);
    }
  }
  return problems;
}

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A little Markdown as HTML: headings, bullet lists, paragraphs and links. It is the game's own CREDITS.md, shown on the credits page. */
export function creditsNote(markdown) {
  const inline = text => escape(text).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, words, url) => `<a href="${url}">${words}</a>`).replace(/`([^`]+)`/g, '<code>$1</code>');
  return markdown.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(block => {
    const heading = /^(#{1,6})\s+(.*)$/.exec(block);
    if (heading && !block.includes('\n')) return `<h${Math.min(6, heading[1].length + 1)}>${inline(heading[2])}</h${Math.min(6, heading[1].length + 1)}>`;
    const lines = block.split('\n');
    if (lines.every(l => /^[-*]\s+/.test(l))) return `<ul>${lines.map(l => `<li>${inline(l.replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
    return `<p>${inline(lines.join(' '))}</p>`;
  }).join('\n');
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

/**
 * Presses the game folder `gameDir` into `outDir`. Options: `url` (the address the folder will be served at, with a closing slash;
 * the share picture and the page's address in its tags are then absolute) and `studioCommit` (a commit hash, or null for none;
 * left out it is read from the studio checkout). Returns `{ out, files, bytes, index }`, `files` being every path written, sorted.
 */
export function pressGame(gameDir, outDir, { url, studioCommit } = {}) {
  const dir = resolve(gameDir);
  const out = resolve(outDir);
  if (!existsSync(join(dir, 'project.json'))) throw new PressError(`${dir} holds no project.json, so it is not a game folder.`);
  if (url !== undefined && !/^https?:\/\/[^\s/]+\/(?:[^\s?#]*\/)?$/.test(url)) throw new PressError(`--url ${url} is not an http(s) address with a closing slash, such as https://example.github.io/my-game/.`);
  if (studioCommit !== undefined && studioCommit !== null && !/^[0-9a-f]{7,40}$/.test(studioCommit)) throw new PressError(`--studio-commit ${studioCommit} is not a commit hash (7 to 40 hexadecimal digits).`);
  const problems = outDirProblems(dir, out);
  if (problems.length > 0) throw new PressError(problems);
  const version = versionOf(dir);
  const commit = studioCommit === undefined ? studioCommitOf() : studioCommit;

  const scratch = mkdtempSync(join(tmpdir(), 'frontier-press-'));
  try {
    const root = join(scratch, 'root');
    const plain = join(scratch, 'plain');
    let info;
    try {
      info = gameInfo(basename(dir), dir);
      exportGame(dir, root);
      exportGame(dir, plain);
      dressGame(root, info, {
        dir,
        bar: false,
        share: url === undefined ? './share.png' : `${url}share.png`,
        ...(url === undefined ? {} : { pageUrl: url }),
        creditsNote: existsSync(join(dir, 'CREDITS.md')) ? creditsNote(readFileSync(join(dir, 'CREDITS.md'), 'utf8')) : '',
      });
      writeFileSync(join(root, 'share.png'), shareOf(info.id, dir));
      writeFileSync(join(root, '.nojekyll'), '');
      writeWorkerFile(root, info.id);
      packageGame(plain, join(root, DESKTOP));
    } catch (error) {
      if (error instanceof ExportError || error instanceof PackageError || error instanceof SiteError) throw new PressError(error.problems);
      throw error;
    }
    const files = walk(root);
    const entries = files.map(path => { const bytes = readFileSync(join(root, path)); return { path, bytes: bytes.length, sha256: sha256(bytes) }; });
    const index = {
      generator: 'frontier-studio press',
      format: 1,
      game: { id: info.id, name: info.name, version },
      studio: { commit },
      ...(url === undefined ? {} : { url }),
      files: entries,
    };
    writeFileSync(join(root, PRESS_INDEX), JSON.stringify(index, null, 2) + '\n');

    // Only now is anything written to the folder asked for: what an earlier press wrote goes, the rest (.git, CNAME) stays.
    mkdirSync(out, { recursive: true });
    if (existsSync(join(out, PRESS_INDEX))) {
      const earlier = JSON.parse(readFileSync(join(out, PRESS_INDEX), 'utf8'));
      const listed = [...(Array.isArray(earlier.files) ? earlier.files.map(f => f.path) : []), PRESS_INDEX];
      const escaped = listed.filter(path => typeof path !== 'string' || resolve(out, path) === out || !inside(resolve(out, path), out));
      if (escaped.length > 0) throw new PressError(`${join(out, PRESS_INDEX)} lists ${escaped.map(p => `'${String(p)}'`).join(', ')}, which would write outside ${outDir}; fix the index by hand.`);
      for (const path of listed) rmSync(resolve(out, path), { force: true });
      for (const path of [...new Set(listed.map(p => dirname(p)).filter(d => d !== '.'))].sort((a, b) => b.length - a.length)) removeEmpty(out, path);
    }
    const written = walk(root);
    for (const path of written) {
      mkdirSync(dirname(join(out, path)), { recursive: true });
      copyFileSync(join(root, path), join(out, path));
    }
    return { out, files: written, bytes: written.reduce((n, f) => n + statSync(join(root, f)).size, 0), index };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Removes the folder `rel` of `base` and each parent above it while they are empty, never above `base`. */
function removeEmpty(base, rel) {
  for (let path = rel; path !== '.' && path !== ''; path = dirname(path)) {
    const full = resolve(base, path);
    if (full === base || !inside(full, base)) return;
    if (!existsSync(full) || readdirSync(full).length > 0) return;
    rmdirSync(full);
  }
}
