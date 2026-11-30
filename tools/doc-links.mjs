// Every relative link in the Markdown documents must point at a file or folder that exists.
// The documents are the root's own Markdown files, source under docs/ and the guides in games/ (not those of a game kept in a repository of its own, which is not part of this tree and answers for its own links). Links to a web
// address, to a place in the same page (#section) and links inside code are left alone; the
// part of a link after # or ? is dropped before the path is looked up.
//
//   node tools/doc-links.mjs        prints every broken link and exits 1 when there is one

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { ROOT, isMain, requireNode, walk } from './lib.mjs';
import { FIGURES, FIGURE_PREFIX } from './manuscripts/figure-files.mjs';
import { names, projectDir, sourceDir } from './manuscripts/paths.mjs';
import { incubatedGameIds } from './games.mjs';

const manuscriptSources = new Set(names().map(name => relative(ROOT, sourceDir(name))));
const manuscriptOutputs = names().map(name => `${relative(ROOT, join(projectDir(name), 'output'))}/`);
const generatedFigureLinks = new Set(Object.keys(FIGURES).map(name => `${FIGURE_PREFIX}${name}`));

/** The Markdown documents to read, as paths relative to the repository, sorted. */
export function docFiles(root = ROOT) {
  const top = readdirSync(root, { withFileTypes: true }).filter(e => e.isFile() && e.name.endsWith('.md')).map(e => e.name);
  const docs = existsSync(join(root, 'docs'))
    ? walk(join(root, 'docs')).filter(f => f.endsWith('.md')).map(f => `docs/${f}`)
      .filter(f => !manuscriptOutputs.some(output => f.startsWith(output)))
    : [];
  const incubated = new Set(incubatedGameIds(root));
  const games = existsSync(join(root, 'games')) ? walk(join(root, 'games')).filter(f => f.endsWith('.md') && !incubated.has(f.split('/')[0])).map(f => `games/${f}`) : [];
  return [...top, ...docs, ...games].sort();
}

/** The link targets in Markdown text: `[text](target)` and `[label]: target`, with fenced and inline code removed first. */
export function linkTargets(text) {
  const prose = text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '').replace(/`[^`\n]*`/g, '');
  const targets = [];
  for (const m of prose.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) targets.push(m[1]);
  for (const m of prose.matchAll(/^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s+"[^"]*")?\s*$/gm)) targets.push(m[1]);
  return targets;
}

/** True for a target that is not a path in this repository: a web address, a mail link, a page anchor or a root-absolute path. */
const external = target => /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#') || target.startsWith('/');

/** One sentence per relative link whose file or folder does not exist. */
export function checkDocLinks(root = ROOT) {
  const problems = [];
  for (const file of docFiles(root)) {
    const dir = dirname(join(root, file));
    for (const target of linkTargets(readFileSync(join(root, file), 'utf8'))) {
      if (external(target)) continue;
      const path = decodeURIComponent(target.replace(/[#?].*$/, ''));
      if (path === '') continue;
      if (manuscriptSources.has(dirname(file)) && generatedFigureLinks.has(path)) continue;
      if (!existsSync(resolve(dir, path))) problems.push(`${file}: the link '${target}' points at '${path}', which does not exist`);
    }
  }
  return problems;
}

if (isMain(import.meta.url)) {
  requireNode();
  const problems = checkDocLinks();
  for (const p of problems) console.error(p);
  console.log(problems.length === 0 ? 'every relative link in the documents resolves' : `${problems.length} broken link${problems.length === 1 ? '' : 's'}`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}
