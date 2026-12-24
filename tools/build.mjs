// Static build: the studio as plain files any web server can host, with every game under games/ and
// the index of games the page lists (tools/games.mjs). Types are stripped file by file; nothing is bundled.
// A game's build/ folder is not copied: it makes the game's files, and the page does not need it. A game kept in a
// repository of its own (an incubated game, tools/games.mjs) is not copied either, so the build is the same with and without it.
//
//   node tools/build.mjs [outDir]    default dist/

import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import nodeModule from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { GAMES, INDEX_PATH, gamesIndex, incubatedGameIds } from './games.mjs';
import { ROOT, isMain, requireNode, walk } from './lib.mjs';
import { emptyOutDir, markerText } from './outdir.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

/** The file at the root of a build that says an earlier build wrote the folder, so a later one may empty it. */
export const BUILD_MARKER = '.frontier-build.json';
const BUILD_MARKER_TEXT = markerText('frontier-studio build');

export const toJs = text => text.replace(/((?:from|import)\s*\(?\s*['"])(\.{1,2}\/[^'"]+)\.ts(['"])/g, '$1$2.js$3');

export function build(outDir) {
  const emptied = emptyOutDir(outDir, { marker: BUILD_MARKER, what: 'build', markerText: BUILD_MARKER_TEXT });
  if (emptied.problems.length > 0) throw new Error(emptied.problems.join('\n'));
  let modules = 0;
  for (const rel of walk(join(ROOT, 'src'))) {
    if (!rel.endsWith('.ts')) continue;
    const target = join(outDir, 'src', rel.replace(/\.ts$/, '.js'));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, toJs(nodeModule.stripTypeScriptTypes(readFileSync(join(ROOT, 'src', rel), 'utf8'), { mode: 'strip' })));
    modules++;
  }
  writeFileSync(join(outDir, 'index.html'), readFileSync(join(ROOT, 'index.html'), 'utf8').replace('./src/app/main.ts', './src/app/main.js'));
  const incubated = new Set(incubatedGameIds());
  cpSync(join(ROOT, GAMES), join(outDir, GAMES), { recursive: true, filter: src => { const parts = relative(join(ROOT, GAMES), src).split(sep); return parts[1] !== 'build' && !incubated.has(parts[0]); } });
  writeFileSync(join(outDir, INDEX_PATH), JSON.stringify(gamesIndex(), null, 2) + '\n');
  return { modules };
}

if (isMain(import.meta.url)) {
  const outDir = resolve(process.argv[2] || join(ROOT, 'dist'));
  try {
    const { modules } = build(outDir);
    console.log(`built ${modules} modules into ${outDir}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
