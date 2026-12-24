// The output folder guard shared by the tools that empty a folder before writing (tools/site.mjs, tools/export.mjs,
// tools/build.mjs, tools/package/package.mjs). A folder is refused when it is the repository or holds it, when it
// overlaps a tracked folder of the repository, when it is a file, or when it is not empty and carries no marker of
// the tool that wrote it. The guard runs before anything is removed, so a mistyped path deletes nothing.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { ROOT } from './lib.mjs';

export const inside = (child, parent) => child === parent || child.startsWith(parent + sep);

/** `path` with every symlink resolved as far as the path exists, then the rest appended (macOS temporary folders are links). */
export function realish(path) {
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

/**
 * The top-level folders of the repository whose content is tracked: from git when the root is a git checkout,
 * otherwise (a clean export of a commit has no .git) every top-level folder except the ones git ignores.
 */
export function trackedFolders(root = ROOT) {
  const always = ['.git', 'node_modules'];
  if (existsSync(join(root, '.git'))) {
    const listed = execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const tops = new Set(listed.split('\0').filter(f => f.includes('/')).map(f => f.split('/')[0]));
    return [...new Set([...always, ...tops])].sort();
  }
  const ignored = ['dist', 'out'];
  const dirs = readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory() && !ignored.includes(e.name)).map(e => e.name);
  return [...new Set([...always, ...dirs])].sort();
}

/**
 * The reasons `outDir` cannot be emptied and written to, as sentences; none when it can. `marker` is the file the
 * tool writes at the root of a folder it built, `what` names that folder in the refusal, `defaultOut` is the default
 * the repository's tools use, and `preserved` lists entries that may stand in a folder the tool did not write.
 */
export function outDirProblems(outDir, { root = ROOT, marker, what = 'output', defaultOut = '', preserved = [] } = {}) {
  const out = realish(outDir);
  const base = realpathSync(root);
  const problems = [];
  if (inside(base, out)) problems.push(`${outDir} is the repository or a folder that holds it; the output folder is emptied first, so name a folder of its own${defaultOut === '' ? '' : ` (the default is ${defaultOut})`}.`);
  for (const folder of trackedFolders(root)) {
    const tracked = join(base, folder);
    if (inside(out, tracked) || inside(tracked, out)) problems.push(`${outDir} overlaps ${folder}/, a tracked folder of the repository; the output folder is emptied first, so name a folder of its own.`);
  }
  if (existsSync(out)) {
    if (!statSync(out).isDirectory()) problems.push(`${outDir} is a file, not a folder.`);
    else if (readdirSync(out).length > 0 && !existsSync(join(out, marker))) {
      const strays = readdirSync(out).filter(name => !preserved.includes(name));
      if (strays.length > 0) problems.push(`${outDir} is not empty and is not a previous ${what} (it has no ${marker}); the output folder is emptied first, so name an empty folder or one this tool built.`);
    }
  }
  return problems;
}

/**
 * Empties the folder, making it when it is not there, and writes the marker. Refuses, writing nothing, when the
 * guard above has reasons; the caller raises its own error with `problems`.
 */
export function emptyOutDir(outDir, options = {}) {
  const problems = outDirProblems(outDir, options);
  if (problems.length > 0) return { problems, out: resolve(outDir) };
  const out = resolve(outDir);
  mkdirSync(out, { recursive: true });
  for (const entry of readdirSync(out)) rmSync(join(out, entry), { recursive: true, force: true });
  if (options.marker !== undefined && options.markerText !== undefined) writeFileSync(join(out, options.marker), options.markerText);
  return { problems: [], out };
}

/** The text of a marker file: what wrote the folder, so a later run may empty it. */
export const markerText = generator => JSON.stringify({ generator, format: 1 }, null, 2) + '\n';
