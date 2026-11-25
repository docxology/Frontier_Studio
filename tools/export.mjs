// Export a project as a standalone game: plain files any web server can host.
// Only the modules reachable from src/player/main.ts are written, so nothing from
// src/studio or src/app ships. Output is deterministic: sorted, no timestamps.
//
//   node tools/export.mjs <game folder or id> <outDir>

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import nodeModule from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';
import { ROOT, isMain, requireNode, walk } from './lib.mjs';
import { toJs } from './build.mjs';
import { atlasNames } from '../src/runtime/boot.ts';
import { resolveGame } from './games.mjs';
import { checkProvenance, readEntries } from './provenance.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

export const ENTRY = 'src/player/main.ts';
const IMPORT = /(?:^|\n)\s*(?:import|export)\b[^'"\n]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

const strip = text => nodeModule.stripTypeScriptTypes(text, { mode: 'strip' });

/** Every source module reachable from `entry` (relative to src root `root`), sorted, found by following imports of the type-stripped code. */
export function reachable(entry = ENTRY, root = ROOT) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const rel = queue.pop();
    if (seen.has(rel)) continue;
    const file = join(root, rel);
    if (!existsSync(file)) throw new Error(`${rel} is imported but does not exist.`);
    seen.add(rel);
    const code = strip(readFileSync(file, 'utf8')).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    for (const m of code.matchAll(IMPORT)) {
      const spec = m[1] || m[2] || m[3];
      if (!spec.startsWith('.')) throw new Error(`${rel} imports '${spec}'; exported games have no outside dependencies.`);
      if (!spec.endsWith('.ts')) throw new Error(`${rel}: '${spec}' must name its file with the .ts ending.`);
      queue.push(posix.normalize(posix.join(dirname(rel), spec)));
    }
  }
  return [...seen].sort();
}

/** Top-level folders of the project, besides maps, that project.json names in a string such as "assets/tiles.png". Recordings are studio-only. */
function referencedFolders(projectDir, stored) {
  const found = new Set();
  const visit = v => {
    if (typeof v === 'string') {
      const m = /^([A-Za-z0-9_-]+)\//.exec(v);
      if (m && m[1] !== 'recordings' && existsSync(join(projectDir, m[1])) && statSync(join(projectDir, m[1])).isDirectory()) found.add(m[1]);
    } else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  visit(stored);
  return [...found].sort();
}

/** Raised when a project cannot be exported; `problems` are sentences, and nothing was written. */
export class ExportError extends Error {
  constructor(problems) {
    super(problems.join('\n'));
    this.problems = problems;
  }
}

/** The project folders that ship, besides maps/: those the game names, whether or not they hold a file. */
function exportFolders(dir, stored) {
  const art = atlasNames(stored).length > 0 ? ['art'] : [];
  const strings = stored.languages ? ['strings'] : []; // Q-04: the tables of a project's other languages
  return [...new Set(['maps', ...art, ...strings, ...referencedFolders(dir, stored)])].filter(f => existsSync(join(dir, f)));
}

/** Folders whose files are assets the game ships: every exported folder but maps/ that holds a file other than JSON. */
function assetFolders(dir, folders) {
  return folders.filter(f => f !== 'maps' && walk(join(dir, f)).some(rel => !rel.endsWith('.json')));
}

/** Problems that stop an export, as sentences: every shipped asset needs a complete record, and so do the engine's own. */
export function exportProblems(projectDir) {
  const dir = resolve(projectDir);
  const stored = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
  return [
    ...assetFolders(dir, exportFolders(dir, stored)).flatMap(f => checkProvenance(join(dir, f), { label: f })),
    ...checkProvenance(join(ROOT, 'assets'), { label: 'assets' }),
  ];
}

/** The credits of a game, from its records: sorted, with no times, so the same project always gives the same text. */
export function credits(projectDir) {
  const dir = resolve(projectDir);
  const stored = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
  return {
    game: String(stored.name ?? ''),
    folders: assetFolders(dir, exportFolders(dir, stored)).sort().map(folder => ({ folder, files: readEntries(join(dir, folder)) })),
    engine: readEntries(join(ROOT, 'assets')),
  };
}

/** CREDITS.md for `credits(...)`. */
export function creditsMarkdown(c) {
  const entry = e => [`- \`${e.file}\``, `  - Origin: ${e.origin}`, `  - Author: ${e.author}`, `  - Terms: ${e.terms}`];
  return [
    `# ${c.game || 'Credits'}`,
    '',
    'Credits for the assets this game ships, from the provenance records kept with them.',
    ...c.folders.flatMap(f => ['', `## ${f.folder}/`, '', ...f.files.flatMap(entry)]),
    '',
    '## Engine',
    '',
    'Bundled with the Frontier Studio engine (`assets/`).',
    '',
    ...c.engine.flatMap(entry),
    '',
  ].join('\n');
}

/** Writes the game into `outDir` (emptied first). Returns the sorted list of files written, relative to it. */
export function exportGame(projectDir, outDir) {
  const dir = resolve(projectDir);
  const projectFile = join(dir, 'project.json');
  if (!existsSync(projectFile)) throw new Error(`${projectFile} does not exist; pass a project folder.`);
  const projectText = readFileSync(projectFile);
  const stored = JSON.parse(projectText.toString('utf8'));
  const problems = exportProblems(dir);
  if (problems.length) throw new ExportError(problems);
  const write = (rel, data) => {
    const target = join(outDir, rel);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  };
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  for (const rel of reachable()) write(rel.replace(/\.ts$/, '.js'), toJs(strip(readFileSync(join(ROOT, rel), 'utf8'))));
  write('index.html', readFileSync(join(ROOT, 'player.html'), 'utf8').replace('./src/player/main.ts', './src/player/main.js'));
  write('project.json', projectText);
  const c = credits(dir);
  write('CREDITS.md', creditsMarkdown(c));
  write('credits.json', JSON.stringify(c, null, 2) + '\n');
  // Atlases are named by file only and always live in art/, so that folder is carried whenever one is named.
  for (const folder of exportFolders(dir, stored)) {
    for (const rel of walk(join(dir, folder))) write(`${folder}/${rel}`, readFileSync(join(dir, folder, rel)));
  }
  return walk(outDir);
}

/**
 * Problems with exporting `projectDir` twice into temp folders, as sentences: studio or app files present,
 * an emitted module that imports a .ts file or one that was not emitted, or two exports that differ.
 */
export function checkExport(projectDir) {
  const problems = [];
  const a = mkdtempSync(join(tmpdir(), 'frontier-export-'));
  const b = mkdtempSync(join(tmpdir(), 'frontier-export-'));
  try {
    const files = exportGame(projectDir, a);
    exportGame(projectDir, b);
    const emitted = new Set(files);
    for (const f of files) {
      if (/^src\/(studio|app)\//.test(f)) problems.push(`${f} must not ship in an exported game`);
      if (!f.endsWith('.js')) continue;
      const code = readFileSync(join(a, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
      for (const m of code.matchAll(IMPORT)) {
        const spec = m[1] || m[2] || m[3];
        if (spec.endsWith('.ts')) problems.push(`${f} still imports ${spec}`);
        else if (spec.startsWith('.') && !emitted.has(posix.normalize(posix.join(dirname(f), spec)))) problems.push(`${f} imports ${spec}, which was not exported`);
      }
    }
    const shipped = files.filter(f => /^[^/]+\//.test(f) && !/^(src|maps)\//.test(f) && !f.endsWith('.json') && !f.endsWith('/PROVENANCE.json'));
    if (!files.includes('CREDITS.md') || !files.includes('credits.json')) problems.push('the export has no CREDITS.md or credits.json');
    else {
      const listed = new Set(JSON.parse(readFileSync(join(a, 'credits.json'), 'utf8')).folders.flatMap(f => f.files.map(e => `${f.folder}/${e.file}`)));
      for (const f of shipped) if (!listed.has(f)) problems.push(`credits.json does not list ${f}`);
      if (!JSON.parse(readFileSync(join(a, 'credits.json'), 'utf8')).engine.some(e => e.file === 'fonts/frontier-5x8.json')) problems.push("credits.json does not credit the engine's bundled font");
    }
    const other = walk(b);
    if (JSON.stringify(files) !== JSON.stringify(other)) problems.push('two exports wrote different lists of files');
    else for (const f of files) if (!readFileSync(join(a, f)).equals(readFileSync(join(b, f)))) problems.push(`two exports differ in ${f}`);
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
  return problems;
}

if (isMain(import.meta.url)) {
  const [game, outDir] = process.argv.slice(2);
  if (!game || !outDir) {
    console.error('usage: node tools/export.mjs <game folder or id> <outDir>');
    process.exit(1);
  }
  let dir;
  try {
    dir = resolveGame(game).dir;
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  let files;
  try {
    files = exportGame(dir, resolve(outDir));
  } catch (error) {
    if (!(error instanceof ExportError)) throw error;
    for (const problem of error.problems) console.error(problem);
    process.exit(1);
  }
  console.log(`exported ${files.length} files into ${resolve(outDir)}`);
}
