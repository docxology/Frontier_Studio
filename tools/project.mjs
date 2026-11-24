// Reading a project folder from disk, for the tools and the tests. Headless code cannot
// read files, so whoever boots a project from disk goes through here.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { languageNames } from '../src/content/strings.ts';
import { atlasNames, mapNames } from '../src/runtime/boot.ts';
import { decodePng } from './png.mjs';

/** A JSON file, or a problem naming it. */
function readJson(file, label) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    return { problem: { path: label, message: `cannot read ${file}: ${error.code ?? error.message}` } };
  }
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { problem: { path: label, message: `${file} is not valid JSON: ${error.message}` } };
  }
}

/**
 * `project.json` and every map file it lists, read from a project folder. Never throws for a bad
 * folder: what could not be read is in `problems`, each with a path, and `stored` is null when
 * `project.json` itself is unreadable.
 */
export function readProjectFolder(dir) {
  const problems = [];
  const maps = {};
  const project = readJson(join(dir, 'project.json'), 'project.json');
  if (project.problem) return { stored: null, maps, atlases: {}, strings: {}, problems: [project.problem] };
  for (const name of mapNames(project.value)) {
    const map = readJson(join(dir, 'maps', `${name}.json`), `maps/${name}.json`);
    if (map.problem) problems.push(map.problem);
    else maps[name] = map.value;
  }
  const strings = {};
  for (const language of languageNames(project.value)) {
    const table = readJson(join(dir, 'strings', `${language}.json`), `strings/${language}.json`);
    if (table.problem) problems.push(table.problem);
    else strings[language] = table.value;
  }
  const atlases = {};
  for (const file of atlasNames(project.value)) {
    try {
      atlases[file] = decodePng(readFileSync(join(dir, 'art', file)));
    } catch (error) {
      problems.push({ path: `art/${file}`, message: `cannot read the atlas image: ${error.code ?? error.message}` });
    }
  }
  return { stored: project.value, maps, atlases, strings, problems };
}

/** Like `readProjectFolder`, but throws an Error listing every problem. */
export function readProjectDir(dir) {
  const { stored, maps, atlases, strings, problems } = readProjectFolder(dir);
  if (problems.length > 0) throw new Error(problems.map(p => `${p.path}: ${p.message}`).join('\n'));
  return { stored, maps, atlases, strings };
}
