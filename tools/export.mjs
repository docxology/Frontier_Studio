// Export a project as a standalone game: plain files any web server can host.
// Only the modules reachable from src/player/main.ts are written, so nothing from
// src/studio or src/app ships. Output is deterministic: sorted, no timestamps.
//
//   node tools/export.mjs <projectDir> <outDir>

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import nodeModule from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';
import { ROOT, isMain, requireNode, walk } from './lib.mjs';
import { toJs } from './build.mjs';
import { atlasNames } from '../src/runtime/boot.ts';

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

/** Writes the game into `outDir` (emptied first). Returns the sorted list of files written, relative to it. */
export function exportGame(projectDir, outDir) {
  const dir = resolve(projectDir);
  const projectFile = join(dir, 'project.json');
  if (!existsSync(projectFile)) throw new Error(`${projectFile} does not exist; pass a project folder.`);
  const projectText = readFileSync(projectFile);
  const stored = JSON.parse(projectText.toString('utf8'));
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
  // Atlases are named by file only and always live in art/, so that folder is carried whenever one is named.
  const art = atlasNames(stored).length > 0 ? ['art'] : [];
  const folders = [...new Set(['maps', ...art, ...referencedFolders(dir, stored)])];
  for (const folder of folders) {
    if (!existsSync(join(dir, folder))) continue;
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
  const [projectDir, outDir] = process.argv.slice(2);
  if (!projectDir || !outDir) {
    console.error('usage: node tools/export.mjs <projectDir> <outDir>');
    process.exit(1);
  }
  const files = exportGame(projectDir, resolve(outDir));
  console.log(`exported ${files.length} files into ${resolve(outDir)}`);
}
