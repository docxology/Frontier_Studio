// Development server. Serves the repository as it is and strips types from
// .ts files on the way out, so there is no build step while working.
//
//   node tools/serve.mjs [port]      default 5173, or PORT

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import nodeModule from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { ROOT, requireNode } from './lib.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

const port = Number(process.argv[2] || process.env.PORT || 5173);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.ts': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  };
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = resolve(ROOT, `.${path}`);
    if (!file.startsWith(ROOT + sep)) return send(403, 'text/plain', 'Outside the repository.');
    const ext = extname(file);
    let body = await readFile(file);
    if (ext === '.ts') body = nodeModule.stripTypeScriptTypes(body.toString('utf8'), { mode: 'strip' });
    send(200, TYPES[ext] || 'application/octet-stream', body);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') return send(404, 'text/plain', 'Not found.');
    console.error(error);
    send(500, 'text/plain', String(error.message || error));
  }
}).listen(port, '127.0.0.1', () => console.log(`Frontier Studio: http://127.0.0.1:${port}/`));
