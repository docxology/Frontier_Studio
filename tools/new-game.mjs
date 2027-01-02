// Makes a new game folder under games/: from a skeleton under templates/, or as a fork of any existing game.
//
//   node tools/new-game.mjs <template> <id> [--name "Name"] [--languages es,fr] [--hue 200] [--out games/]
//   node tools/new-game.mjs --from <game folder or id> <id> [--name "Name"] [--languages es,fr] [--hue 200] [--out games/]
//   npm run new -- blank my-game --name "My Game"
//
// The copy gets the new id and name, is validated with its map files, and is written only when it is
// valid. --languages lists the other languages the game offers (each gets a table, empty unless the source has one) and
// --hue sets the signature hue, the hue of the first region of the start map; the studio's new-game wizard asks for both
// through tools/studio-api.mjs. What belongs to the game it came from is not copied: its recordings (their digests are of
// that game), its build/ folder and playthrough.mjs (they rewrite that game's files), its checks.mjs and
// its README.md. The fork gets a fresh README.md with the commands for its own id. Every problem is
// printed and the exit status is 1.

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { formatMap } from '../src/content/map.ts';
import { validateProject } from '../src/content/project.ts';
import { LANGUAGE_CODE, checkStrings, languageNames } from '../src/content/strings.ts';
import { checkInterfaceStrings, interfaceKeys } from '../src/ui/strings.ts';
import { mapNames } from '../src/runtime/boot.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { GAMES, TEMPLATES, resolveGame, templateIds } from './games.mjs';
import { ROOT, isMain, optionValue, requireNode } from './lib.mjs';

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

/**
 * Problems, as sentences, with a project given as parsed JSON and the folder holding its maps/. `over` holds map files
 * (`maps`) and string tables (`strings`) that stand in for the folder's own: what a new game changes before it is written.
 */
export function checkProject(stored, dir, over = {}) {
  const maps = {};
  const problems = [];
  for (const name of mapNames(stored)) {
    const file = join(dir, 'maps', `${name}.json`);
    if (over.maps && Object.hasOwn(over.maps, name)) {
      maps[name] = over.maps[name];
      continue;
    }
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
    if (over.strings && Object.hasOwn(over.strings, language)) {
      strings[language] = over.strings[language];
      continue;
    }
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
 * The changes a new game asks for besides its id and name, as the project they make and the files they replace or add.
 * `languages` is the list of other languages the game offers (the default stays what the source says, English for a skeleton):
 * each takes the source's table when it has one and an empty table otherwise, and a table of a language no longer listed is
 * not copied. `hue` is the signature hue: the hue of the first region of the start map. Returns { made, maps, strings, skip }
 * or { problems }.
 */
function customise(made, source, { languages, hue }) {
  const maps = {};
  const strings = {};
  const skip = new Set();
  const problems = [];
  if (languages !== undefined) {
    const bad = languages.filter(code => typeof code !== 'string' || !LANGUAGE_CODE.test(code));
    if (bad.length > 0) problems.push(`${bad.map(c => `'${c}'`).join(', ')} ${bad.length === 1 ? 'is not a language code' : 'are not language codes'}: use two or three lowercase letters, with a region if you like, such as es or pt-br.`);
    if (new Set(languages).size !== languages.length) problems.push('a language is listed twice.');
    const main = made.languages?.default ?? 'en';
    if (languages.includes(main)) problems.push(`'${main}' is the default language, whose text is written in the project itself.`);
    if (problems.length === 0) {
      const { languages: _old, ...rest } = made;
      if (languages.length === 0) {
        made = rest;
        skip.add('strings');
      } else {
        made = { ...rest, languages: { default: main, others: languages } };
        for (const code of languageNames(readStored(source))) if (!languages.includes(code)) skip.add(`strings/${code}.json`);
        for (const code of languages) {
          const file = join(source, 'strings', `${code}.json`);
          if (!existsSync(file)) strings[code] = {};
        }
      }
    }
  }
  if (hue !== undefined) {
    if (typeof hue !== 'number' || !Number.isFinite(hue) || hue < 0 || hue >= 360) problems.push('the signature hue is a number of degrees from 0 up to, not including, 360.');
    else if (made.world?.regions) made = { ...made, world: { ...made.world, regions: made.world.regions.map((r, i) => (i === 0 ? { ...r, hue } : r)) } };
    else {
      const start = made.world?.start?.map ?? mapNames(made)[0];
      let file;
      try {
        file = JSON.parse(readFileSync(join(source, 'maps', `${start}.json`), 'utf8'));
      } catch (error) {
        problems.push(`maps/${start}.json cannot be read, so its first region cannot take the signature hue: ${error.message}`);
      }
      if (file) maps[start] = { ...file, regions: file.regions.map((r, i) => (i === 0 ? { ...r, hue } : r)) };
    }
  }
  return problems.length > 0 ? { problems } : { made, maps, strings, skip };
}

const readStored = dir => JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));

/**
 * Makes games/<id> (or <out>/<id>) from a skeleton (`template`) or as a fork of a game (`from`, a folder or an id).
 * `languages` (the other languages the game offers) and `hue` (its signature hue) are optional; see `customise`.
 * Returns { dir } on success, or { problems } and writes nothing.
 */
export function newGame({ template, from, id, name, out, root = ROOT, languages, hue }) {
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
  const changes = customise({ ...stored, id, name: name ?? id }, source, { languages, hue });
  if (changes.problems) return { problems: changes.problems };
  const { made } = changes;
  const problems = checkProject(made, source, { maps: changes.maps, strings: changes.strings });
  if (problems.length) return { problems: [`the new game would not be valid:`, ...problems.map(p => `  ${p}`)] };
  mkdirSync(to, { recursive: true });
  const left = src => {
    const rel = src.slice(source.length + 1);
    return !SKIPPED.has(rel.split('/')[0]) && !changes.skip.has(rel) && !changes.skip.has(rel.split('/')[0]);
  };
  cpSync(source, to, { recursive: true, filter: src => src === source || left(src) });
  writeFileSync(join(to, 'project.json'), JSON.stringify(made, null, 2) + '\n');
  for (const [map, file] of Object.entries(changes.maps)) writeFileSync(join(to, 'maps', `${map}.json`), formatMap(file));
  if (Object.keys(changes.strings).length > 0) mkdirSync(join(to, 'strings'), { recursive: true });
  for (const [code, table] of Object.entries(changes.strings)) writeFileSync(join(to, 'strings', `${code}.json`), JSON.stringify(table, null, 2) + '\n');
  rewriteGeneratorNotes(to, basename(source));
  writeFileSync(join(to, 'README.md'), gameReadme({ id, name: made.name, source: label }));
  return { dir: to };
}

function parseArgs(argv) {
  const positional = [];
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (['--name', '--out', '--from', '--languages', '--hue'].includes(argv[i])) {
      const flag = argv[i];
      const value = optionValue(argv, i);
      if (value === undefined) throw new Error(`${flag} needs a value`);
      o[flag.slice(2)] = value;
      i += 1;
    } else if (argv[i].startsWith('--')) throw new Error(`unknown option '${argv[i]}'`);
    else positional.push(argv[i]);
  }
  const usage = 'usage: node tools/new-game.mjs <template> <id> [--name "Name"] [--languages es,fr] [--hue 200] [--out games/]  or  --from <game> <id>';
  if (o.from === undefined && positional.length !== 2) throw new Error(usage);
  if (o.from !== undefined && positional.length !== 1) throw new Error(usage);
  const [template, id] = o.from === undefined ? positional : [undefined, positional[0]];
  const languages = o.languages === undefined ? undefined : o.languages.split(',').map(l => l.trim()).filter(l => l !== '');
  const hue = o.hue === undefined ? undefined : Number(o.hue);
  if (hue !== undefined && Number.isNaN(hue)) throw new Error(`--hue is a number of degrees, not '${o.hue}'`);
  return { template, from: o.from, id, name: o.name, out: o.out ? resolve(o.out) : undefined, languages, hue };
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
