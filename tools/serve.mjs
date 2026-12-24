// Servers. The development server serves the repository as it is and strips types from .ts files on
// the way out, so there is no build step while working; it also answers games/index.json from the
// games folder (tools/games.mjs), the index the static build writes plus any incubated game whose files are present, and the few local routes the Export workshop
// and the new-game wizard call (tools/studio-api.mjs). The player server serves an exported game from a temporary folder.
//
//   node tools/serve.mjs [port]      the studio, default 5173, or PORT
//
// `node tools/frontier.mjs studio <game>` and `serve <game>` start these two for one game.

import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import nodeModule from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { INDEX_PATH, gamesIndex } from './games.mjs';
import { ROOT, isMain, refusal, requireNode } from './lib.mjs';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.ts': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.md': 'text/markdown; charset=utf-8' };

/** True when a request path names a dot-directory (.git and the like) or node_modules, which no server here serves. */
const privatePath = path => path.split('/').some(segment => segment === 'node_modules' || (segment.startsWith('.') && segment !== '.'));

/** A request handler `(req, res) => Promise` that serves files under `root`; `.ts` files are stripped of types when `strip` is set, and `dynamic` maps a path to a body to send instead. */
function createHandler(root, { strip = false, dynamic = {}, api } = {}) {
  return async (req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(body);
    };
    try {
      const refused = refusal(req);
      if (refused !== null) return send(403, 'text/plain', refused);
      let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (privatePath(path)) return send(403, 'text/plain', 'This path is not served: dot-directories and node_modules are left out.');
      if (api && path.startsWith('/_studio/')) return await api(req, res);
      if (path.endsWith('/')) path += 'index.html';
      if (Object.hasOwn(dynamic, path.slice(1))) return send(200, TYPES['.json'], dynamic[path.slice(1)]());
      const file = resolve(root, `.${path}`);
      if (!file.startsWith(root + sep)) return send(403, 'text/plain', 'Outside the served folder.');
      const ext = extname(file);
      let body = await readFile(file);
      if (strip && ext === '.ts') body = nodeModule.stripTypeScriptTypes(body.toString('utf8'), { mode: 'strip' });
      send(200, TYPES[ext] || 'application/octet-stream', body);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'EISDIR') return send(404, 'text/plain', 'Not found.');
      console.error(error);
      send(500, 'text/plain', String(error.message || error));
    }
  };
}

/** Listens on 127.0.0.1; resolves with { server, url, port, close } once it does, or rejects with a sentence (a busy port, say). */
function listen(server, port) {
  return new Promise((done, fail) => {
    server.once('error', error => fail(new Error(error.code === 'EADDRINUSE' ? `port ${port} is already in use; pass --port with another number (0 picks a free one).` : `cannot listen on port ${port}: ${error.message}`)));
    server.listen(port, '127.0.0.1', () => {
      const actual = server.address().port;
      done({ server, port: actual, url: `http://127.0.0.1:${actual}/`, close: () => new Promise(r => { server.closeAllConnections(); server.close(r); }) });
    });
  });
}

/**
 * The studio's request handler: the repository served with types stripped, the index of games answered live, and the
 * studio's local routes (tools/studio-api.mjs) under /_studio/. `outRoot` is where the Export workshop writes (default out/ of `root`).
 */
export function studioHandler(root = ROOT, { outRoot } = {}) {
  let api; // loaded when first asked, so a Node too old for type stripping still reaches requireNode
  const answer = async (req, res) => {
    api ??= (await import('./studio-api.mjs')).studioApi({ root, ...(outRoot === undefined ? {} : { outRoot }) });
    return api(req, res);
  };
  return createHandler(root, { strip: true, dynamic: { [INDEX_PATH]: () => JSON.stringify(gamesIndex(root, { incubated: true })) }, api: answer });
}

/** The player's request handler: the files of an export folder, as they are. */
export const playerHandler = exportDir => createHandler(resolve(exportDir));

/** Serves the studio on 127.0.0.1. */
export function startStudioServer({ port = 5173, root = ROOT, outRoot } = {}) {
  return listen(createServer(studioHandler(root, { outRoot })), port);
}

/** The exported player of a game folder, served from a temporary export that is removed when the server closes. */
export async function startPlayerServer(gameDir, { port = 5174 } = {}) {
  const { exportGame } = await import('./export.mjs'); // lazily, so a Node too old for type stripping still reaches requireNode
  const scratch = mkdtempSync(join(tmpdir(), 'frontier-play-'));
  try {
    exportGame(gameDir, scratch);
    const started = await listen(createServer(playerHandler(scratch)), port);
    const close = started.close;
    return { ...started, close: async () => { await close(); rmSync(scratch, { recursive: true, force: true }); } };
  } catch (error) {
    rmSync(scratch, { recursive: true, force: true });
    throw error;
  }
}

if (isMain(import.meta.url)) {
  requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error
  const { url } = await startStudioServer({ port: Number(process.argv[2] || process.env.PORT || 5173) });
  console.log(`Frontier Studio: ${url}`);
}
