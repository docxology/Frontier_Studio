// Packages an exported game as a desktop folder: one self-contained HTML file that opens
// from file:// by double-click, small launcher scripts, and a Node-only local server.
// It does not bundle a browser engine and does not change the export it reads.
//
//   node tools/export.mjs starter out/starter
//   node tools/package/package.mjs out/starter out/starter-desktop

import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, requireNode, walk } from '../lib.mjs';
import { emptyOutDir, markerText, outDirProblems } from '../outdir.mjs';
import { BundleError, bundleScript } from './bundle.mjs';
import { PLAY_BAT, PLAY_MAC, PLAY_SH, readme } from './launchers.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

const HERE = dirname(fileURLToPath(import.meta.url));
export const ENTRY = 'src/player/main.js';
const SCRIPT_TAG = '<script type="module" src="./src/player/main.js"></script>';
/** Exported files that stay beside game.html instead of inside it: the credits, and the licence text and notice they name. */
const KEPT = ['CREDITS.md', 'credits.json', 'LICENSE', 'NOTICE'];
const ROOT = resolve(HERE, '..', '..');

/** Raised when a folder cannot be packaged; `problems` are sentences, and nothing was written. */
export class PackageError extends Error {
  constructor(problems) {
    super(problems.join('\n'));
    this.problems = problems;
  }
}

/** The file at the root of a desktop folder that says an earlier package wrote the folder, so a later one may empty it. */
export const PACKAGE_MARKER = '.frontier-package.json';
const PACKAGE_MARKER_TEXT = markerText('frontier-studio package');
/** The marker an export writes; it is the exporter's, so it stays out of the page and the folder. */
const EXPORT_MARKER = '.frontier-export.json';

const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The single HTML file for the exported game in `exportDir`: its contents as a string. Throws PackageError. */
export function singleFile(exportDir) {
  const dir = resolve(exportDir);
  const need = ['index.html', 'project.json', ENTRY].filter(f => !existsSync(join(dir, f)));
  if (need.length) throw new PackageError([`${dir} is not an exported game: ${need.join(', ')} ${need.length > 1 ? 'are' : 'is'} missing. Run tools/export.mjs first.`]);
  const page = readFileSync(join(dir, 'index.html'), 'utf8');
  if (!page.includes(SCRIPT_TAG)) throw new PackageError([`index.html has no ${SCRIPT_TAG}; this export was made by a different version of the exporter.`]);
  const modules = {};
  const files = {};
  for (const rel of walk(dir)) {
    if (rel.startsWith('src/')) {
      if (rel.endsWith('.js')) modules[rel] = readFileSync(join(dir, rel), 'utf8');
    } else if (rel !== 'index.html' && rel !== EXPORT_MARKER && !KEPT.includes(rel) && !rel.endsWith('PROVENANCE.json')) files[rel] = readFileSync(join(dir, rel));
  }
  let script;
  try {
    script = bundleScript(modules, files, ENTRY);
  } catch (error) {
    if (error instanceof BundleError) throw new PackageError(error.problems);
    throw error;
  }
  const name = String(JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8')).name ?? '');
  const titled = name ? page.replace('<title>Game</title>', () => `<title>${escapeHtml(name)}</title>`) : page;
  // One file loads nothing, so the page's guard against a file that does not arrive has nothing to watch: it is left out.
  const guard = /<!-- load-guard -->[\s\S]*?<!-- \/load-guard -->\n/;
  if (!guard.test(titled)) throw new Error("player.html has no '<!-- load-guard -->' block; the desktop page expects one to leave out.");
  return titled.replace(guard, '').replace(SCRIPT_TAG, () => `<script>\n${script}\n</script>`);
}

/** Writes the desktop folder into `outDir` (emptied first). Returns the sorted list of files written. */
export function packageGame(exportDir, outDir) {
  const from = resolve(exportDir);
  const to = resolve(outDir);
  const inside = (a, b) => a === b || a.startsWith(b + sep);
  if (inside(from, to) || inside(to, from)) throw new PackageError([`The output folder ${to} and the export ${from} must be separate folders: the output is emptied first.`]);
  const outProblems = outDirProblems(to, { marker: PACKAGE_MARKER, what: 'desktop folder' });
  if (outProblems.length > 0) throw new PackageError(outProblems);
  const html = singleFile(from);
  const name = String(JSON.parse(readFileSync(join(from, 'project.json'), 'utf8')).name ?? '');
  // What stays beside game.html. An export made before the licence travelled with it carries no LICENSE or NOTICE: the repository's own are
  // used then, and with neither the folder is refused before anything is written.
  const kept = [];
  for (const f of KEPT) {
    const source = [join(from, f), join(ROOT, f)].find(existsSync);
    if (source) kept.push([f, readFileSync(source)]);
    else if (f === 'LICENSE' || f === 'NOTICE') throw new PackageError([`${f} is neither in the export ${from} nor in the repository, so the desktop folder could not carry the licence.`]);
  }
  const emptied = emptyOutDir(to, { marker: PACKAGE_MARKER, what: 'desktop folder', markerText: PACKAGE_MARKER_TEXT });
  if (emptied.problems.length > 0) throw new PackageError(emptied.problems);
  mkdirSync(emptied.out, { recursive: true });
  const write = (rel, data, mode) => {
    writeFileSync(join(to, rel), data);
    if (mode !== undefined) chmodSync(join(to, rel), mode);
  };
  write('game.html', html);
  for (const [f, data] of kept) write(f, data);
  write('play.command', PLAY_MAC, 0o755);
  write('play.sh', PLAY_SH, 0o755);
  write('play.bat', PLAY_BAT);
  write('serve.mjs', readFileSync(join(HERE, 'serve.template.mjs')));
  write('README.txt', readme(name));
  return walk(to);
}

if (isMain(import.meta.url)) {
  const [exportDir, outDir] = process.argv.slice(2);
  if (!exportDir || !outDir) {
    console.error('usage: node tools/package/package.mjs <exportedGameDir> <outDir>');
    process.exit(1);
  }
  if (!existsSync(exportDir) || !statSync(exportDir).isDirectory()) {
    console.error(`${exportDir} is not a folder; export a project first (node tools/export.mjs <projectDir> <outDir>).`);
    process.exit(1);
  }
  try {
    const files = packageGame(exportDir, outDir);
    console.log(`packaged ${files.length} files into ${resolve(outDir)} (open game.html)`);
  } catch (error) {
    if (!(error instanceof PackageError)) throw error;
    for (const problem of error.problems) console.error(problem);
    process.exit(1);
  }
}
