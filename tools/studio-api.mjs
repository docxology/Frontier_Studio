// The studio's local endpoints: what the Export workshop and the new-game wizard call on the server that serves the studio.
// They are the command line's own tools behind a few JSON routes, so what the studio writes is what the command line writes
// (tools/export.mjs, tools/package/package.mjs, tools/site.mjs, tools/new-game.mjs); nothing here reimplements them.
//
// The routes are small on purpose, and they only ever name a game by its id under games/, never by a path:
//
//   GET  /_studio/status                      { ok, defaultGame, games: [id] }: answers on a studio served by this server, and nowhere else
//   GET  /_studio/export/check?game=<id>      validate, list what an export holds and its size, and the credits it writes
//   POST /_studio/export/write                { game, kind: standalone | desktop | site }: write it into the output folder
//   GET  /_studio/new-game/options            the skeletons, the games that can be forked, the default language
//   POST /_studio/new-game                    { id, name, template | from, languages?, hue? }: make games/<id>
//
// An export is written to a fixed place in the output folder (out/ of the repository, as the command line's default):
// out/<id>, out/<id>-desktop or out/<id>-site. The caller names no destination. The check is the same as the command
// line's export: the validator's own sentences come back whole, and nothing is written when there are any.
//
// Local only. The server listens on 127.0.0.1; on top of that every route refuses a connection that is not from the
// loopback address, a request whose Host is not a loopback name (so a page on another site cannot reach it through a
// rebound name), and a write whose Origin is another site or whose body is not JSON (which a page on another site cannot send
// without a permission the server never gives).

import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { LANGUAGE_CODE } from '../src/content/strings.ts';
import { defaultGame, gameDir, gamesIndex, presentGameIds, templateIds } from './games.mjs';
import { ROOT, walk } from './lib.mjs';

/** The kinds of export the workshop offers, and the folder each is written to (in the output folder), by game id. */
export const EXPORT_KINDS = {
  standalone: id => id,
  desktop: id => `${id}-desktop`,
  site: id => `${id}-site`,
};

/** The most a request body may hold. A new game's form is a few hundred bytes. */
const MAX_BODY = 64 * 1024;
const LOOPBACK_ADDRESS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOOPBACK_HOST = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/;

class ApiError extends Error {
  constructor(status, problems) {
    const list = Array.isArray(problems) ? problems : [problems];
    super(list.join('\n'));
    this.status = status;
    this.problems = list;
  }
}

/** Why a request from this connection is refused, or null when it is a request from this machine for this studio. */
export function refusal(req) {
  const remote = req.socket?.remoteAddress;
  if (remote !== undefined && !LOOPBACK_ADDRESS.has(remote)) return 'The studio answers only this machine.';
  const host = req.headers?.host;
  if (host === undefined ? req.socket !== undefined : !LOOPBACK_HOST.test(host)) return 'The studio answers only a request addressed to 127.0.0.1 or localhost.';
  const origin = req.headers?.origin;
  if (origin !== undefined && host !== undefined && origin !== `http://${host}`) return 'The studio answers only the page it served.';
  return null;
}

async function readJson(req) {
  const type = String(req.headers?.['content-type'] ?? '');
  if (!/^application\/json\b/i.test(type)) throw new ApiError(415, 'A write is sent as application/json.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new ApiError(413, `The request is larger than ${MAX_BODY} bytes.`);
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (error) {
    throw new ApiError(400, `The request is not JSON: ${error.message}`);
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new ApiError(400, 'The request is a JSON object.');
  return body;
}

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * The folder of a game named by id. Only ids of folders under games/ are accepted, so a path, a name with a slash or `..`
 * and a folder somewhere else are all refused with the list of games there are.
 */
function gameOf(root, id) {
  const ids = presentGameIds(root);
  if (typeof id !== 'string' || !ids.includes(id)) throw new ApiError(400, `'${String(id)}' is not a game under games/. The games are: ${ids.join(', ') || 'none'}.`);
  return { id, dir: gameDir(id, root) };
}

/** Every file of a folder with its size, sorted by path. */
function listing(dir) {
  return walk(dir).map(path => ({ path, bytes: statSync(join(dir, path)).size }));
}

/**
 * What `frontier validate <game>` says about the game's folder, one sentence for each problem, the way it prints them
 * (`path: message`): the files that cannot be read, then the validator's problems (booting binds the art and checks the reveal
 * tuning too). A game that boots is also held to the string-table check the gate runs on every game (`checkFolder`), so a
 * table with a stale key is refused too.
 */
async function validationProblems(dir) {
  const { readProjectFolder } = await import('./project.mjs');
  const { bootProject, ProjectError } = await import('../src/runtime/boot.ts');
  const { checkFolder } = await import('./new-game.mjs');
  const say = p => (typeof p === 'string' ? p : p.path ? `${p.path}: ${p.message}` : p.message);
  const folder = readProjectFolder(dir);
  if (folder.stored === null) return folder.problems.map(say);
  try {
    bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
  } catch (error) {
    if (error instanceof ProjectError) return [...folder.problems, ...error.problems].map(say);
    throw error;
  }
  return folder.problems.length > 0 ? folder.problems.map(say) : checkFolder(dir);
}

/** What an export of the game holds, how big it is, the credits it writes, and the problems that stop it. Writes nothing that stays. */
async function checkExport(root, outRoot, game) {
  const { ExportError, exportGame, credits, creditsMarkdown } = await import('./export.mjs');
  const destinations = Object.fromEntries(Object.entries(EXPORT_KINDS).map(([kind, name]) => [kind, relative(root, join(outRoot, name(game.id)))]));
  const problems = await validationProblems(game.dir);
  const base = { ok: true, game: game.id, destinations };
  if (problems.length > 0) return { ...base, valid: false, problems, files: [], bytes: 0, credits: null };
  const scratch = mkdtempSync(join(tmpdir(), 'frontier-check-'));
  try {
    exportGame(game.dir, scratch);
    const files = listing(scratch);
    return { ...base, valid: true, problems: [], files, bytes: files.reduce((n, f) => n + f.bytes, 0), credits: creditsMarkdown(credits(game.dir)) };
  } catch (error) {
    if (error instanceof ExportError) return { ...base, valid: false, problems: error.problems, files: [], bytes: 0, credits: null };
    throw error;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Writes the export. The same calls as `frontier export`, `package` and `site`, into the fixed place for the kind. */
async function writeExport(root, outRoot, game, kind) {
  if (!Object.hasOwn(EXPORT_KINDS, kind)) throw new ApiError(400, `'${String(kind)}' is not a kind of export. The kinds are: ${Object.keys(EXPORT_KINDS).join(', ')}.`);
  const { ExportError, exportGame } = await import('./export.mjs');
  const invalid = await validationProblems(game.dir); // the exporter checks the art's records; a creator's export also needs a project that validates
  if (invalid.length > 0) throw new ApiError(422, invalid);
  const out = join(outRoot, EXPORT_KINDS[kind](game.id));
  try {
    let files;
    if (kind === 'standalone') files = exportGame(game.dir, out);
    else if (kind === 'desktop') {
      const { packageGame } = await import('./package/package.mjs');
      const scratch = mkdtempSync(join(tmpdir(), 'frontier-package-'));
      try {
        exportGame(game.dir, scratch);
        files = packageGame(scratch, out);
      } finally {
        rmSync(scratch, { recursive: true, force: true });
      }
    } else {
      if (resolve(root) !== resolve(ROOT)) throw new ApiError(400, 'A site is built from the repository this tool lives in.');
      const { buildSite } = await import('./site.mjs');
      // This game alone, without the studio or the manuscripts, and no link to the source: the creator's own page of their game.
      files = buildSite(out, { games: [game.id], studio: false, manuscripts: false, repo: null }).files;
    }
    const bytes = files.reduce((n, f) => n + statSync(join(out, f)).size, 0);
    return { ok: true, game: game.id, kind, out, relative: relative(root, out), files: files.length, bytes };
  } catch (error) {
    const { PackageError } = await import('./package/package.mjs');
    const { SiteError } = await import('./site.mjs');
    if (error instanceof ExportError || error instanceof PackageError || error instanceof SiteError) throw new ApiError(422, error.problems);
    throw error;
  }
}

async function newGameOptions(root) {
  return { ok: true, templates: templateIds(root), games: gamesIndex(root, { incubated: true }).games.map(({ id, name }) => ({ id, name })), defaultLanguage: 'en' };
}

/** Makes games/<id> with `newGame`, from a skeleton or as a fork of a game under games/. The caller names no folder. */
async function makeGame(root, body) {
  const { ID_PATTERN, newGame } = await import('./new-game.mjs');
  const problems = [];
  const { id, name, template, from, languages, hue } = body;
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) problems.push(`'${String(id)}' is not a valid id: use lowercase letters, digits and hyphens.`);
  if (name !== undefined && (typeof name !== 'string' || name.trim() === '' || name.length > 80)) problems.push('The name is text of 1 to 80 characters.');
  if ((template === undefined) === (from === undefined)) problems.push('Name exactly one of a skeleton (template) and a game to fork (from).');
  if (template !== undefined && !templateIds(root).includes(template)) problems.push(`'${String(template)}' is not a skeleton. The skeletons are: ${templateIds(root).join(', ')}.`);
  if (from !== undefined && !presentGameIds(root).includes(from)) problems.push(`'${String(from)}' is not a game under games/. The games are: ${presentGameIds(root).join(', ') || 'none'}.`);
  if (languages !== undefined) {
    if (!Array.isArray(languages) || languages.length > 8 || !languages.every(l => typeof l === 'string' && LANGUAGE_CODE.test(l))) problems.push('The other languages are up to 8 codes such as es or pt-br.');
    else if (new Set(languages).size !== languages.length) problems.push('A language is listed twice.');
  }
  if (hue !== undefined && (typeof hue !== 'number' || !Number.isFinite(hue) || hue < 0 || hue >= 360)) problems.push('The hue is a number of degrees from 0 up to, not including, 360.');
  if (problems.length > 0) throw new ApiError(400, problems);
  const result = newGame({
    ...(template === undefined ? { from: gameDir(from, root) } : { template }),
    id, ...(name === undefined ? {} : { name: name.trim() }), root,
    ...(languages === undefined ? {} : { languages }), ...(hue === undefined ? {} : { hue }),
  });
  if (result.problems) throw new ApiError(422, result.problems);
  return { ok: true, id, name: name?.trim() ?? id, dir: result.dir, relative: relative(root, result.dir) };
}

/**
 * The studio's API: `(req, res) => Promise<void>` for a request whose path starts with /_studio/. `outRoot` is where exports
 * are written (the repository's out/ by default, as the command line's); it is the server's choice, never the caller's.
 * A write to one place is refused while another is under way.
 */
export function studioApi({ root = ROOT, outRoot = join(root, 'out') } = {}) {
  const busy = new Set();
  const routes = {
    'GET /_studio/status': async () => ({ ok: true, defaultGame: defaultGame(root), games: presentGameIds(root) }),
    'GET /_studio/export/check': async (_req, url) => checkExport(root, outRoot, gameOf(root, url.searchParams.get('game'))),
    'POST /_studio/export/write': async req => {
      const body = await readJson(req);
      const game = gameOf(root, body.game);
      const key = `export:${game.id}`;
      if (busy.has(key)) throw new ApiError(409, `An export of ${game.id} is already being written.`);
      busy.add(key);
      try {
        return await writeExport(root, outRoot, game, body.kind);
      } finally {
        busy.delete(key);
      }
    },
    'GET /_studio/new-game/options': async () => newGameOptions(root),
    'POST /_studio/new-game': async req => {
      const body = await readJson(req);
      const key = `new:${String(body.id)}`;
      if (busy.has(key)) throw new ApiError(409, `A game '${String(body.id)}' is already being made.`);
      busy.add(key);
      try {
        return await makeGame(root, body);
      } finally {
        busy.delete(key);
      }
    },
  };
  return async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    try {
      const why = refusal(req);
      if (why !== null) throw new ApiError(403, why);
      const url = new URL(req.url, 'http://localhost');
      const method = req.method ?? 'GET';
      const route = routes[`${method} ${url.pathname}`];
      if (route === undefined) {
        const known = Object.keys(routes).some(r => r.endsWith(` ${url.pathname}`));
        throw new ApiError(known ? 405 : 404, known ? `${url.pathname} does not answer ${method}.` : `There is no ${url.pathname}.`);
      }
      send(200, await route(req, url));
    } catch (error) {
      if (error instanceof ApiError) return send(error.status, { ok: false, problems: error.problems });
      console.error(error);
      send(500, { ok: false, problems: [String(error.message || error)] });
    }
  };
}
