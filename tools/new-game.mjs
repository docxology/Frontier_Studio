// Makes a new game folder under games/: from a skeleton under templates/, or as a fork of any existing game.
//
//   node tools/new-game.mjs <template> <id> [--name "Name"] [--out games/]
//   node tools/new-game.mjs --from <game folder or id> <id> [--name "Name"] [--out games/]
//   npm run new -- blank my-game --name "My Game"
//
// The copy gets the new id and name, is validated with its map files, and is written only when it is
// valid. What belongs to the game it came from is not copied: its recordings (their digests are of
// that game), its build/ folder and playthrough.mjs (they rewrite that game's files), its checks.mjs and
// its README.md. The fork gets a fresh README.md with the commands for its own id. Every problem is
// printed and the exit status is 1.

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { validateProject } from '../src/content/project.ts';
import { checkStrings, languageNames } from '../src/content/strings.ts';
import { checkInterfaceStrings, interfaceKeys } from '../src/ui/strings.ts';
import { mapNames } from '../src/runtime/boot.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { GAMES, TEMPLATES, resolveGame, templateIds } from './games.mjs';
import { ROOT, isMain, requireNode } from './lib.mjs';

export const ID_PATTERN = /^[a-z0-9-]+$/;
/** Top-level names in a game folder that belong to that game alone and are not copied into a fork. */
const SKIPPED = new Set(['recordings', 'build', 'playthrough.mjs', 'checks.mjs', 'README.md']);

/** Names of the skeletons: every folder under templates/ that holds a project.json. */
export const templateNames = (root = ROOT) => templateIds(root);

/** The commands that operate a game folder, as a README states them. Shared so every README says the same. */
export function operatingCommands(id) {
  return [
    ['Check the project', `node tools/frontier.mjs validate ${id}`],
    ['Run every check: project, strings, art records, every recording replayed against its digest', `node tools/frontier.mjs test ${id}`],
    ['Replay a recording', `node tools/frontier.mjs play ${id} <recording.json>`],
    ['Draw a frame to a PNG', `node tools/frontier.mjs render ${id} --view topdown --out ${id}.png`],
    ['Play the exported game in a browser', `node tools/frontier.mjs serve ${id}`],
    ['Open the studio on this game', `node tools/frontier.mjs studio ${id}`],
    ['Export a standalone game into out/', `node tools/frontier.mjs export ${id}`],
    ['Package the export as a desktop folder', `node tools/frontier.mjs package ${id}`],
    ['Fork it into games/<new-id>/', `node tools/frontier.mjs new --from ${id} <new-id>`],
  ];
}

/** The README.md of a new game: what the folder is and the exact commands that operate it. */
export function gameReadme({ id, name, source }) {
  return [
    `# ${name}`,
    '',
    `A game folder for Frontier Studio: ${source}. It is complete and self-contained: \`project.json\` (the project, [format](../../docs/PROJECT_FORMAT.md)), \`maps/\`, \`art/\` with its provenance record, \`strings/\` and \`recordings/\`. Edit it in the studio or by hand; every command below takes this folder or its id.`,
    '',
    '## Commands',
    '',
    'Run these from the repository root.',
    '',
    ...operatingCommands(id).flatMap(([what, command]) => [`${what}:`, '', '```', command, '```', '']),
    'The command line is described in [docs/CLI.md](../../docs/CLI.md).',
    '',
  ].join('\n');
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
  if (found.length === 0) for (const p of [...checkStrings(stored, maps, strings, new Set(interfaceKeys())), ...checkInterfaceStrings(strings)]) problems.push(`${p.path}: ${p.message}`);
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

/**
 * A record in art/PROVENANCE.json may name a generator in the game's own build/ folder. A copy does not carry
 * build/, so the sentence is made true: it names the game the file was copied from instead.
 */
function rewriteGeneratorNotes(to, sourceName) {
  const file = join(to, 'art', 'PROVENANCE.json');
  if (!existsSync(file) || existsSync(join(to, 'build'))) return;
  const record = JSON.parse(readFileSync(file, 'utf8'));
  let changed = false;
  for (const entry of Object.values(record.files ?? {})) {
    const next = typeof entry.origin === 'string' ? entry.origin.replace(/Source of truth: build\/\S+ in this game folder, which regenerates the file\./, `Copied from ${sourceName}, whose build/ folder regenerates it; this folder has no generator.`) : null;
    if (next !== null && next !== entry.origin) {
      entry.origin = next;
      changed = true;
    }
  }
  if (changed) writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
}

/**
 * Makes games/<id> (or <out>/<id>) from a skeleton (`template`) or as a fork of a game (`from`, a folder or an id).
 * Returns { dir } on success, or { problems } and writes nothing.
 */
export function newGame({ template, from, id, name, out, root = ROOT }) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) return { problems: [`'${id}' is not a valid id: use lowercase letters, digits and hyphens.`] };
  if ((template === undefined) === (from === undefined)) return { problems: ['name exactly one of a skeleton (a template) and --from <game>.'] };
  let source;
  let label;
  if (from !== undefined) {
    try {
      const game = resolveGame(from, { root });
      source = game.dir;
      label = `a fork of ${game.id}`;
    } catch (error) {
      return { problems: [error.message] };
    }
  } else {
    if (!templateNames(root).includes(template)) return { problems: [`unknown template '${template}'. The templates are: ${templateNames(root).join(', ')}.`] };
    source = join(root, TEMPLATES, template);
    label = `made from the ${template} skeleton`;
  }
  const to = join(out ?? join(root, GAMES), id);
  if (existsSync(to)) return { problems: [`${to} already exists; choose another id or remove it first.`] };
  let stored;
  try {
    stored = JSON.parse(readFileSync(join(source, 'project.json'), 'utf8'));
  } catch (error) {
    return { problems: [`the source's project.json cannot be read: ${error.message}`] };
  }
  const made = { ...stored, id, name: name ?? id };
  const problems = checkProject(made, source);
  if (problems.length) return { problems: [`the new game would not be valid:`, ...problems.map(p => `  ${p}`)] };
  mkdirSync(to, { recursive: true });
  cpSync(source, to, { recursive: true, filter: src => !SKIPPED.has(src.slice(source.length + 1).split('/')[0]) });
  writeFileSync(join(to, 'project.json'), JSON.stringify(made, null, 2) + '\n');
  rewriteGeneratorNotes(to, basename(source));
  writeFileSync(join(to, 'README.md'), gameReadme({ id, name: made.name, source: label }));
  return { dir: to };
}

function parseArgs(argv) {
  const positional = [];
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (['--name', '--out', '--from'].includes(argv[i])) {
      if (argv[i + 1] === undefined) throw new Error(`${argv[i]} needs a value`);
      o[argv[i].slice(2)] = argv[++i];
    } else if (argv[i].startsWith('--')) throw new Error(`unknown option '${argv[i]}'`);
    else positional.push(argv[i]);
  }
  const usage = 'usage: node tools/new-game.mjs <template> <id> [--name "Name"] [--out games/]  or  --from <game> <id>';
  if (o.from === undefined && positional.length !== 2) throw new Error(usage);
  if (o.from !== undefined && positional.length !== 1) throw new Error(usage);
  const [template, id] = o.from === undefined ? positional : [undefined, positional[0]];
  return { template, from: o.from, id, name: o.name, out: o.out ? resolve(o.out) : undefined };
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
  const result = newGame(args);
  if (result.problems) {
    console.error(result.problems.join('\n'));
    process.exit(1);
  }
  console.log(`created ${result.dir}`);
}
