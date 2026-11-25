// Where games live, and which one a tool or the studio opens when nobody names one.
//
// A game is a folder under games/ that holds a project.json (docs/PROJECT_FORMAT.md). Every tool that
// takes a game goes through `resolveGame`, and the one place a default is named is studio.json at the
// repository root: { "defaultGame": "<id>" }. The index of games the studio shows is made here too, so
// the development server and the static build agree.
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

/** The folder of every game, by id, sorted: each folder under games/ that holds a project.json. */
export function gameIds(root = ROOT) {
  const dir = join(root, GAMES);
  if (!isDir(dir)) return [];
  return readdirSync(dir).filter(name => isGame(join(dir, name))).sort();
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
    if (required) throw new Error(`a game is needed: a folder or an id from games/ (${gameIds(root).join(', ') || 'none yet'}).`);
    arg = defaultGame(root);
  }
  const asPath = resolve(String(arg));
  if (isGame(asPath)) return { id: basename(asPath), dir: asPath };
  if (isGame(gameDir(arg, root))) return { id: String(arg), dir: gameDir(arg, root) };
  throw new Error(`'${arg}' is not a game folder or a game id. The games are: ${gameIds(root).join(', ') || 'none'}.`);
}

/** The recordings a game folder holds: file names under recordings/, sorted. */
export function recordingFiles(dir) {
  const rec = join(dir, 'recordings');
  return isDir(rec) ? readdirSync(rec).filter(n => n.endsWith('.json')).sort() : [];
}

/** The index of games the studio lists: { format, default, games: [{ id, name, path }] }, sorted by id. */
export function gamesIndex(root = ROOT) {
  const games = gameIds(root).map(id => {
    // A folder whose project.json does not parse (mid-edit, mid-fork) is listed under its id; `frontier list` reports the problem.
    let stored = null;
    try {
      stored = JSON.parse(readFileSync(join(gameDir(id, root), 'project.json'), 'utf8'));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    const name = stored !== null && typeof stored.name === 'string' && stored.name !== '' ? stored.name : id;
    return { id, name, path: `${GAMES}/${id}/` };
  });
  return { format: 1, default: defaultGame(root), games };
}

if (isMain(import.meta.url)) console.log(JSON.stringify(gamesIndex(), null, 2));
