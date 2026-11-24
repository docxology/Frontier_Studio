// Makes a new project from a template.
//
//   node tools/new-project.mjs <template> <id> [--name "Name"] [--out projects/]
//   npm run new -- blank my-game --name "My Game"
//
// A template is a folder under templates/, or `starter`, which copies projects/starter/ (the
// worked example). The copy gets the new id and name, is validated with its map files, and
// is written only when it is valid. Recordings are not copied: they belong to the project
// they were made in. Every problem is printed and the exit status is 1.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { validateProject } from '../src/content/project.ts';
import { checkStrings, languageNames } from '../src/content/strings.ts';
import { mapNames } from '../src/runtime/boot.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { ROOT, isMain, requireNode } from './lib.mjs';

export const ID_PATTERN = /^[a-z0-9-]+$/;
const SKIPPED = new Set(['recordings']);

/** Names of the templates: every folder under templates/, and `starter`. */
export function templateNames(root = ROOT) {
  const dir = join(root, 'templates');
  const folders = existsSync(dir) ? readdirSync(dir).filter(n => statSync(join(dir, n)).isDirectory()) : [];
  return [...new Set([...folders, 'starter'])].sort();
}

/** The folder a template name stands for, or null when there is no such template. */
export function templateDir(name, root = ROOT) {
  if (!templateNames(root).includes(name)) return null;
  return name === 'starter' && !existsSync(join(root, 'templates', 'starter')) ? join(root, 'projects', 'starter') : join(root, 'templates', name);
}

/** Problems, as sentences, with a project given as parsed JSON and the folder holding its maps/. */
export function checkProject(stored, dir) {
  const maps = {};
  const problems = [];
  for (const name of mapNames(stored)) {
    const file = join(dir, 'maps', `${name}.json`);
    try {
      maps[name] = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      problems.push(`maps/${name}.json cannot be read: ${error.message}`);
    }
  }
  const found = validateProject(stored, generatorNames(), maps);
  for (const p of found) problems.push(`${p.path || '(project)'}: ${p.message}`);
  // String tables (docs/PROJECT_FORMAT.md): a listed language with no table, and a key that matches nothing, are problems.
  const strings = {};
  for (const language of languageNames(stored)) {
    try {
      strings[language] = JSON.parse(readFileSync(join(dir, 'strings', `${language}.json`), 'utf8'));
    } catch (error) {
      problems.push(`strings/${language}.json cannot be read: ${error.message}`);
    }
  }
  // Only a project that is otherwise valid can have its keys listed.
  if (found.length === 0) for (const p of checkStrings(stored, maps, strings)) problems.push(`${p.path}: ${p.message}`);
  return problems;
}

/** Problems with the project in a folder (its project.json and map files); empty when it is valid. */
export function checkFolder(dir) {
  let stored;
  try {
    stored = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
  } catch (error) {
    return [`project.json cannot be read: ${error.message}`];
  }
  return checkProject(stored, dir);
}

/** Copies a template to <out>/<id>. Returns { dir } on success or { problems } and writes nothing. */
export function newProject({ template, id, name, out = join(ROOT, 'projects'), root = ROOT }) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) return { problems: [`'${id}' is not a valid id: use lowercase letters, digits and hyphens.`] };
  const from = templateDir(template, root);
  if (!from) return { problems: [`unknown template '${template}'. The templates are: ${templateNames(root).join(', ')}.`] };
  const to = join(out, id);
  if (existsSync(to)) return { problems: [`${to} already exists; choose another id or remove it first.`] };
  let stored;
  try {
    stored = JSON.parse(readFileSync(join(from, 'project.json'), 'utf8'));
  } catch (error) {
    return { problems: [`the template's project.json cannot be read: ${error.message}`] };
  }
  const made = { ...stored, id, name: name ?? id };
  const problems = checkProject(made, from);
  if (problems.length) return { problems: [`the new project would not be valid:`, ...problems.map(p => `  ${p}`)] };
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, filter: src => !SKIPPED.has(src.slice(from.length + 1).split('/')[0]) });
  writeFileSync(join(to, 'project.json'), JSON.stringify(made, null, 2) + '\n');
  return { dir: to };
}

function parseArgs(argv) {
  const positional = [];
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--name' || argv[i] === '--out') {
      if (argv[i + 1] === undefined) throw new Error(`${argv[i]} needs a value`);
      o[argv[i].slice(2)] = argv[++i];
    } else if (argv[i].startsWith('--')) throw new Error(`unknown option '${argv[i]}'`);
    else positional.push(argv[i]);
  }
  if (positional.length !== 2) throw new Error('usage: node tools/new-project.mjs <template> <id> [--name "Name"] [--out projects/]');
  return { template: positional[0], id: positional[1], name: o.name, out: o.out ? resolve(o.out) : undefined };
}

if (isMain(import.meta.url)) {
  requireNode();
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const result = newProject(args);
  if (result.problems) {
    console.error(result.problems.join('\n'));
    process.exit(1);
  }
  console.log(`created ${result.dir}`);
}
