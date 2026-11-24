// Turns an exported game's ES modules and data files into ONE classic script, so the game
// can sit inside a single HTML file and open from file:// (browsers refuse module files and
// fetch() there). No bundler and no dependency: the exported modules follow a small, fixed
// shape (single-purpose imports and exports at the start of a line), and anything outside
// that shape is a loud error rather than a guess.
//
// The script holds a table of module functions, a tiny `require`, and a `fetch` shim that
// answers the player's requests for project.json, maps, strings and art from the embedded
// table (anything else goes to the real fetch). Output depends only on the input bytes.

import { posix } from 'node:path';

/** Raised when a module or file cannot be bundled; `problems` are sentences. */
export class BundleError extends Error {
  constructor(problems) {
    super(problems.join('\n'));
    this.problems = problems;
  }
}

const NAME = /^[A-Za-z_$][\w$]*$/;
const IMPORT_FROM = /^import\s*(\*\s*as\s+[\w$]+|[\w$]+|\{[^}]*\})\s*from\s*(['"])([^'"\n]+)\2\s*;?[ \t]*$/gm;
const IMPORT_BARE = /^import\s*(['"])([^'"\n]+)\1\s*;?[ \t]*$/gm;
const EXPORT_FROM = /^export\s*\{([^}]*)\}\s*from\s*(['"])([^'"\n]+)\2\s*;?[ \t]*$/gm;
const EXPORT_LIST = /^export\s*\{([^}]*)\}\s*;?[ \t]*$/gm;
const EXPORT_DECL = /^export\s+((?:async\s+)?function\s*\*?\s*|const\s+|let\s+|var\s+|class\s+)([^\s({=;]*)/gm;
const LEFTOVER = /^[ \t]*(?:import|export)\b(?!\s*\()(?!\.)/m;

/** `a, b as c` into [['a','a'], ['c','b']] as [local, original]; a name that is not an identifier is an error. */
function pairs(list, id, problems) {
  const out = [];
  for (const raw of list.split(',')) {
    const item = raw.trim();
    if (!item) continue;
    const m = /^([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(item);
    if (!m || !NAME.test(m[1])) problems.push(`${id}: cannot bundle the import/export item '${item}'.`);
    else out.push([m[2] ?? m[1], m[1]]);
  }
  return out;
}

/**
 * One module: its source with imports turned into `__r(...)` reads and exports turned into a returned object.
 * `known` is the set of module ids that exist. Returns `{ body, deps }`.
 */
export function transformModule(id, source, known, problems) {
  const deps = [];
  const head = [];
  const returned = [];
  const resolve = spec => {
    if (!spec.startsWith('.')) {
      problems.push(`${id} imports '${spec}'; a packaged game has no outside dependencies.`);
      return null;
    }
    const target = posix.normalize(posix.join(posix.dirname(id), spec));
    if (!known.has(target)) {
      problems.push(`${id} imports ${spec}, which is not in the exported game.`);
      return null;
    }
    if (!deps.includes(target)) deps.push(target);
    return target;
  };
  let n = 0;
  let text = source.replace(IMPORT_FROM, (_all, what, _q, spec) => {
    const target = resolve(spec);
    if (target === null) return '';
    if (what.startsWith('*')) head.push(`const ${what.replace(/^\*\s*as\s+/, '')} = __r(${JSON.stringify(target)});`);
    else if (what.startsWith('{')) {
      const names = pairs(what.slice(1, -1), id, problems).map(([local, orig]) => (local === orig ? local : `${orig}: ${local}`));
      if (names.length) head.push(`const { ${names.join(', ')} } = __r(${JSON.stringify(target)});`);
    } else problems.push(`${id}: default imports are not supported ('${what}').`);
    return '';
  });
  text = text.replace(IMPORT_BARE, (_all, _q, spec) => {
    const target = resolve(spec);
    if (target !== null) head.push(`__r(${JSON.stringify(target)});`);
    return '';
  });
  text = text.replace(EXPORT_FROM, (_all, list, _q, spec) => {
    const target = resolve(spec);
    if (target === null) return '';
    const holder = `__re${n++}`;
    head.push(`const ${holder} = __r(${JSON.stringify(target)});`);
    for (const [exported, orig] of pairs(list, id, problems)) returned.push(`${exported}: ${holder}.${orig}`);
    return '';
  });
  text = text.replace(EXPORT_LIST, (_all, list) => {
    for (const [exported, local] of pairs(list, id, problems)) returned.push(exported === local ? local : `${exported}: ${local}`);
    return '';
  });
  text = text.replace(EXPORT_DECL, (_all, keyword, name) => {
    if (!NAME.test(name)) problems.push(`${id}: cannot bundle an export that is not a plain name ('export ${keyword}${name}').`);
    else returned.push(name);
    return `${keyword}${name}`;
  });
  const left = LEFTOVER.exec(text);
  if (left) problems.push(`${id}: an import or export is in a form the packager does not handle: ${text.slice(left.index, left.index + 60).trim()}`);
  if (/\bimport\.meta\b|\bimport\s*\(/.test(text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ''))) problems.push(`${id}: import.meta and dynamic import() cannot be bundled into a single file.`);
  const body = `${head.join('\n')}${head.length ? '\n' : ''}${text}\nreturn { ${[...new Set(returned)].join(', ')} };`;
  return { body, deps };
}

/** Module ids in dependency order (dependencies first), or an error naming a cycle. Sorted so output never depends on walk order. */
export function order(graph, problems) {
  const state = new Map();
  const out = [];
  const visit = (id, path) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      problems.push(`modules import each other in a circle (${[...path, id].join(' -> ')}); the packager cannot bundle that.`);
      return;
    }
    state.set(id, 1);
    for (const dep of [...graph.get(id)].sort()) visit(dep, [...path, id]);
    state.set(id, 2);
    out.push(id);
  };
  for (const id of [...graph.keys()].sort()) visit(id, []);
  return out;
}

/** `</script` and `<!--` cannot sit inside an inline script; the escaped forms mean the same in a string or regex. */
export const safeInline = code => code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

const BINARY = /\.(png|jpe?g|gif|webp|ogg|mp3|wav|woff2?|ttf|otf)$/i;
const TYPES = { json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', md: 'text/markdown', txt: 'text/plain' };
const typeOf = path => TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? 'application/octet-stream';

/** The fetch shim and the embedded files: `files` maps a path such as 'maps/hut.json' to a Buffer. */
function filesTable(files) {
  const rows = Object.keys(files).sort().map(path => {
    const data = files[path];
    const entry = BINARY.test(path) ? { t: typeOf(path), b: Buffer.from(data).toString('base64') } : { t: typeOf(path), s: Buffer.from(data).toString('utf8') };
    return `${JSON.stringify(path)}: ${JSON.stringify(entry)}`;
  });
  return `{\n${rows.join(',\n')}\n}`;
}

const RUNTIME = `var __defs = __MODULES__;
var __done = Object.create(null);
var __busy = Object.create(null);
function __r(id) {
  if (id in __done) return __done[id];
  if (!(id in __defs)) throw new Error('The packaged game has no module ' + id + '.');
  if (__busy[id]) throw new Error('The module ' + id + ' imports itself in a circle.');
  __busy[id] = true;
  __done[id] = __defs[id](__r);
  __busy[id] = false;
  return __done[id];
}
var __files = __FILES__;
var __fetch = globalThis.fetch;
globalThis.fetch = function (input, init) {
  var url = typeof input === 'string' ? input : input && input.url ? input.url : '';
  var key = url.replace(/^\\.\\//, '').split(/[?#]/)[0];
  if (Object.prototype.hasOwnProperty.call(__files, key)) {
    var f = __files[key];
    var body = f.b === undefined ? f.s : Uint8Array.from(atob(f.b), function (c) { return c.charCodeAt(0); });
    return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': f.t } }));
  }
  return __fetch.apply(this, arguments);
};`;

/**
 * The single script for a game.
 * `modules` maps a module id (such as 'src/player/main.js') to its JavaScript source, `files` maps a data path to a Buffer,
 * `entry` is the module to run. With `run: false` the script ends by returning the `require` function instead of running
 * the entry (tests use that). Throws a BundleError listing every problem.
 */
export function bundleScript(modules, files, entry, { run = true } = {}) {
  const problems = [];
  const known = new Set(Object.keys(modules));
  if (!known.has(entry)) throw new BundleError([`the entry module ${entry} is not in the exported game.`]);
  const graph = new Map();
  const bodies = new Map();
  for (const id of [...known].sort()) {
    const { body, deps } = transformModule(id, modules[id], known, problems);
    graph.set(id, deps);
    bodies.set(id, body);
  }
  const sequence = order(graph, problems);
  if (problems.length) throw new BundleError(problems);
  const defs = `{\n${sequence.map(id => `${JSON.stringify(id)}: function (__r) {\n${bodies.get(id)}\n}`).join(',\n')}\n}`;
  const runtime = RUNTIME.replace('__MODULES__', () => defs).replace('__FILES__', () => filesTable(files));
  const code = `(function () {\n'use strict';\n${runtime}\n${run ? `__r(${JSON.stringify(entry)});` : 'return __r;'}\n})();`;
  return safeInline(code);
}
