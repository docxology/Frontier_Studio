// Where games live, and which one a tool or the studio opens when nobody names one.
//
// A game is a folder under games/ that holds a project.json (docs/PROJECT_FORMAT.md). Every tool that
// takes a game goes through `resolveGame`, and the one place a default is named is studio.json at the
// repository root: { "defaultGame": "<id>" }. The index of games the studio shows is made here too, so
// the development server and the static build agree.
//
// A game may live in a repository of its own and be mounted under games/ as a git submodule (an incubated game,
// docs/EXPORT.md "A game in its own repository"). `.gitmodules` says which folders those are; this file parses it
// (it never runs git). The studio's own gate, manuscripts, golden frames, recordings and public site count only the
// games tracked in this repository (`gameIds`), so they give the same result with and without the submodule fetched;
// the picker and every command still work on an incubated game whose files are present (`presentGameIds`).
//
//   node tools/games.mjs            print the index of games as JSON

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { ROOT, isMain } from './lib.mjs';

export const GAMES = 'games';
export const TEMPLATES = 'templates';
export const CONFIG_FILE = 'studio.json';
/** The index the studio fetches, as a path inside the served tree; it is never a file on disk. */
export const INDEX_PATH = 'games/index.json';
/** The file git keeps the submodules in. */
export const GITMODULES = '.gitmodules';

const isDir = path => existsSync(path) && statSync(path).isDirectory();
const isGame = dir => isDir(dir) && existsSync(join(dir, 'project.json'));

/** studio.json, parsed. Throws a sentence when it is missing or unreadable: there is no silent default. */
export function studioConfig(root = ROOT) {
  const file = join(root, CONFIG_FILE);
  let config;
  try {
    config = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`${CONFIG_FILE} cannot be read (${error.code ?? error.message}); it names the default game as { "defaultGame": "<id>" }.`);
  }
  if (typeof config?.defaultGame !== 'string' || config.defaultGame === '') throw new Error(`${CONFIG_FILE} needs a "defaultGame" naming a folder under games/.`);
  return config;
}

/** The id of the game tools open when none is named, from studio.json. */
export const defaultGame = (root = ROOT) => studioConfig(root).defaultGame;

/**
 * The ids of the games kept in repositories of their own (git submodules), sorted: each `path = games/<id>` line of
 * `.gitmodules`, whether or not the submodule has been fetched. A path outside games/ or below a game is not one. Nothing
 * here runs git, so a clean export of a commit (no .git folder) reads the same file with the same answer.
 */
export function incubatedGameIds(root = ROOT) {
  const file = join(root, GITMODULES);
  if (!existsSync(file)) return [];
  const ids = new Set();
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*path\s*=\s*(.*?)\s*(?:[#;].*)?$/.exec(raw);
    if (m === null) continue;
    const parts = m[1].replace(/^"|"$/g, '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '').split('/');
    if (parts.length === 2 && parts[0] === GAMES && parts[1] !== '' && parts[1] !== '.' && parts[1] !== '..') ids.add(parts[1]);
  }
  return [...ids].sort();
}

/** True when the game's folder is a submodule according to `.gitmodules`. */
export const isIncubated = (id, root = ROOT) => incubatedGameIds(root).includes(id);

/** Every folder under games/ that holds a project.json, by id, sorted: the games a person can open, incubated ones included. A folder with no project.json (a submodule not fetched, a stray folder) is absent. */
export function presentGameIds(root = ROOT) {
  const dir = join(root, GAMES);
  if (!isDir(dir)) return [];
  return readdirSync(dir).filter(name => isGame(join(dir, name))).sort();
}

/**
 * The games tracked in this repository, by id, sorted: the present games that are not incubated. This is the list the gate,
 * the manuscripts, the golden frames, the recordings checks, the static build and the public site use.
 */
export function gameIds(root = ROOT) {
  const incubated = new Set(incubatedGameIds(root));
  return presentGameIds(root).filter(id => !incubated.has(id));
}

/** The incubated games whose files are not there (the submodule is not fetched), sorted. */
export function absentGameIds(root = ROOT) {
  const present = new Set(presentGameIds(root));
  return incubatedGameIds(root).filter(id => !present.has(id));
}

/** One line a person should read about an incubated game that is not there, or null when there is none. */
export function absentNote(id, root = ROOT) {
  return absentGameIds(root).includes(id) ? `${id} is a game in its own repository (a git submodule, ${GITMODULES}) and its folder is empty: run \`git submodule update --init games/${id}\` to fetch it.` : null;
}

/** The folder a game id stands for. */
export const gameDir = (id, root = ROOT) => join(root, GAMES, id);

/** The skeleton folders under templates/, sorted. */
export function templateIds(root = ROOT) {
  const dir = join(root, TEMPLATES);
  return isDir(dir) ? readdirSync(dir).filter(name => isGame(join(dir, name))).sort() : [];
}

/**
 * The game a command line names: a folder holding a project.json (any path), or an id that resolves
 * to games/<id>. With no argument it is the default game, unless `required` says one must be named.
 * Throws a sentence naming the games there are when nothing matches.
 */
export function resolveGame(arg, { root = ROOT, required = true } = {}) {
  if (arg === undefined || arg === null || arg === '') {
    if (required) throw new Error(`a game is needed: a folder or an id from games/ (${presentGameIds(root).join(', ') || 'none yet'}).`);
    arg = defaultGame(root);
  }
  const asPath = resolve(String(arg));
  if (isGame(asPath)) return { id: basename(asPath), dir: asPath };
  if (isGame(gameDir(arg, root))) return { id: String(arg), dir: gameDir(arg, root) };
  const absent = absentNote(String(arg), root);
  if (absent !== null) throw new Error(absent);
  throw new Error(`'${arg}' is not a game folder or a game id. The games are: ${presentGameIds(root).join(', ') || 'none'}.`);
}

/** The recordings a game folder holds: file names under recordings/, sorted. */
export function recordingFiles(dir) {
  const rec = join(dir, 'recordings');
  return isDir(rec) ? readdirSync(rec).filter(n => n.endsWith('.json')).sort() : [];
}

/**
 * The index of games the studio lists: { format, default, games: [{ id, name, path }] }, sorted by id. By default it holds the
 * games tracked here, as the static build and the site write it; with `incubated` it also holds the incubated games whose
 * files are present (each marked `incubated: true`), as the development server and the studio's picker list them.
 */
export function gamesIndex(root = ROOT, { incubated = false } = {}) {
  const tracked = new Set(gameIds(root));
  const ids = incubated ? presentGameIds(root) : [...tracked];
  const games = ids.map(id => {
    // A folder whose project.json does not parse (mid-edit, mid-fork) is listed under its id; `frontier list` reports the problem.
    let stored = null;
    try {
      stored = JSON.parse(readFileSync(join(gameDir(id, root), 'project.json'), 'utf8'));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    const name = stored !== null && typeof stored.name === 'string' && stored.name !== '' ? stored.name : id;
    return { id, name, path: `${GAMES}/${id}/`, ...(tracked.has(id) ? {} : { incubated: true }) };
  });
  return { format: 1, default: defaultGame(root), games };
}

if (isMain(import.meta.url)) console.log(JSON.stringify(gamesIndex(), null, 2));
