// A tiny static server for a packaged game, using only Node. Run it from the game folder:
//
//   node serve.mjs [port]        (default 8080; 0 picks a free port)
//
// It serves the files beside it on 127.0.0.1 only, so nothing on your network can reach it,
// and opens nothing: it prints the address, and you open that in a browser. Stop it with Ctrl+C.
// A page served from http://127.0.0.1 has a stable address, so a browser keeps its stored
// data for the game between runs, which a file:// page does not promise.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
};

/** A request handler serving the files under `root`; `/` is game.html. Nothing outside `root` is ever read. */
export function createHandler(root) {
  const base = resolve(root);
  return async (request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, { 'content-type': type, 'cache-control': 'no-cache' });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') return send(405, 'text/plain; charset=utf-8', 'Only GET and HEAD are served.\n');
    let path;
    try {
      path = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
    } catch (error) {
      return send(400, 'text/plain; charset=utf-8', `That address could not be read: ${error instanceof Error ? error.message : String(error)}\n`);
    }
    if (path === '/') path = '/game.html';
    const file = normalize(join(base, path));
    if (path.includes('\0') || (file !== base && !file.startsWith(base + sep))) return send(403, 'text/plain; charset=utf-8', 'Outside the game folder.\n');
    let info;
    try {
      info = await stat(file);
    } catch (error) {
      if (error && error.code === 'ENOENT') return send(404, 'text/plain; charset=utf-8', 'Not found.\n');
      throw error;
    }
    if (!info.isFile()) return send(404, 'text/plain; charset=utf-8', 'Not found.\n');
    return send(200, TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', await readFile(file));
  };
}

/** Starts listening; resolves to the running server once it is bound. */
export function serve(root, port = 8080) {
  const handler = createHandler(root);
  const server = createServer((request, response) => {
    handler(request, response).catch(error => {
      response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(`The server failed: ${error instanceof Error ? error.message : String(error)}\n`);
    });
  });
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => done(server));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = process.argv[2] === undefined ? 8080 : Number(process.argv[2]);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`'${process.argv[2]}' is not a port number (0 to 65535).`);
    process.exit(1);
  }
  try {
    const server = await serve(dirname(fileURLToPath(import.meta.url)), port);
    console.log(`Serving the game at http://127.0.0.1:${server.address().port}/  (Ctrl+C to stop)`);
  } catch (error) {
    console.error(`Could not start the server on port ${port}: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
