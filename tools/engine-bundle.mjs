// The engine as one file other programs import: the modules reachable from src/engine/index.ts, type-stripped and
// joined into one ES module, with one .d.ts for its types. Nothing is minified and nothing is dated, so two builds
// are the same bytes. docs/COMPOSING.md says what is stable; docs/API.md lists every export.
//
//   node tools/engine-bundle.mjs [outDir]       (or: node tools/frontier.mjs engine [outDir]; default dist/engine)

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import nodeModule, { createRequire } from 'node:module';
import { dirname, join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { reachable } from './export.mjs';
import { scanImports, tokenize } from './imports.mjs';
import { ROOT, isMain, requireNode } from './lib.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

export const ENTRY = 'src/engine/index.ts';
export const BUNDLE_JS = 'frontier-engine.js';
export const BUNDLE_DTS = 'frontier-engine.d.ts';

const strip = text => nodeModule.stripTypeScriptTypes(text, { mode: 'strip' });
const idOf = rel => rel.replace(/^src\//, '');
const fail = (rel, sentence) => { throw new Error(`${rel}: ${sentence} The engine bundle supports only named exports and named imports.`); };

/** The modules of the bundle as `{ id, rel, text }` (id relative to src/), dependencies before their users, ties by name. Throws on an import cycle. */
export function engineModules(root = ROOT) {
  const rels = reachable(ENTRY, root);
  const deps = new Map(rels.map(rel => [rel, [...new Set(scanImports(strip(readFileSync(join(root, rel), 'utf8'))).map(i => posix.normalize(posix.join(dirname(rel), i.spec))))].sort()]));
  const order = [];
  const state = new Map();
  const visit = (rel, path) => {
    if (state.get(rel) === 'done') return;
    if (state.get(rel) === 'open') throw new Error(`The engine bundle cannot join modules that import each other in a cycle: ${[...path.slice(path.indexOf(rel)), rel].join(' -> ')}.`);
    state.set(rel, 'open');
    for (const dep of deps.get(rel)) visit(dep, [...path, rel]);
    state.set(rel, 'done');
    order.push(rel);
  };
  visit(ENTRY, []);
  for (const rel of rels) visit(rel, []);
  return order.map(rel => ({ id: idOf(rel), rel, text: readFileSync(join(root, rel), 'utf8') }));
}

/**
 * One module as the body of a factory: imports become reads of the module they name, exports become assignments
 * on `__exports`. Returns the body and the ids it depends on.
 */
function wrapModule({ id, rel, text }) {
  const code = strip(text);
  const tokens = tokenize(code);
  const edits = [];
  const local = []; // [exported name, local name]
  const uses = [];
  const target = spec => {
    const dep = idOf(posix.normalize(posix.join(dirname(rel), spec)));
    if (!uses.includes(dep)) uses.push(dep);
    return `__use(${JSON.stringify(dep)})`;
  };
  const end = k => (tokens[k + 1]?.t === ';' ? k + 1 : k); // the last token of a statement that ends at k, with its semicolon
  const names = (from, to) => { // `a, b as c` between braces -> [[a, a], [b, c]]
    const out = [];
    for (let k = from; k < to; k++) {
      if (tokens[k].t === ',') continue;
      if (tokens[k + 1]?.t === 'as') { out.push([tokens[k].t, tokens[k + 2].t]); k += 2; } else out.push([tokens[k].t, tokens[k].t]);
    }
    return out;
  };
  let depth = 0;
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k].t;
    if (tokens[k].s !== undefined) continue;
    if (t === '{' || t === '(' || t === '[') depth++;
    else if (t === '}' || t === ')' || t === ']') depth--;
    if (t === 'import' && tokens[k + 1]?.t === '.' && tokens[k + 2]?.t === 'meta') fail(rel, 'uses import.meta.');
    if (t === 'import' && tokens[k + 1]?.t === '(') fail(rel, 'has a dynamic import.');
    if (depth !== 0 || tokens[k - 1]?.t === '.' || (t !== 'import' && t !== 'export')) continue;
    const next = tokens[k + 1];
    if (t === 'import') {
      if (next.s !== undefined) { // import 'x'
        edits.push([tokens[k].start, tokens[end(k + 1)].end, `${target(next.s)};`]);
        continue;
      }
      if (next.t === '*') { // import * as ns from 'x'
        const spec = tokens[k + 5];
        edits.push([tokens[k].start, tokens[end(k + 5)].end, `const ${tokens[k + 3].t} = ${target(spec.s)};`]);
        continue;
      }
      if (next.t !== '{') fail(rel, 'has a default import.');
      let close = k + 2;
      while (tokens[close].t !== '}') close++;
      const parts = names(k + 2, close).map(([from, to]) => (from === to ? from : `${from}: ${to}`));
      edits.push([tokens[k].start, tokens[end(close + 2)].end, `const { ${parts.join(', ')} } = ${target(tokens[close + 2].s)};`]);
      continue;
    }
    // export
    if (next.t === '{') {
      let close = k + 2;
      while (tokens[close].t !== '}') close++;
      const pairs = names(k + 2, close);
      if (tokens[close + 1]?.t === 'from') {
        const read = target(tokens[close + 2].s);
        edits.push([tokens[k].start, tokens[end(close + 2)].end, pairs.map(([from, to]) => `__exports.${to} = ${read}.${from};`).join('\n')]);
      } else {
        for (const [from, to] of pairs) local.push([to, from]);
        edits.push([tokens[k].start, tokens[end(close)].end, '']);
      }
      continue;
    }
    if (next.t === '*') {
      if (tokens[k + 2].t === 'as') edits.push([tokens[k].start, tokens[end(k + 5)].end, `__exports.${tokens[k + 3].t} = ${target(tokens[k + 5].s)};`]);
      else edits.push([tokens[k].start, tokens[end(k + 3)].end, `__star(__exports, ${target(tokens[k + 3].s)});`]);
      continue;
    }
    const drop = [tokens[k].start, next.start, ''];
    if (next.t === 'default') fail(rel, 'has a default export.');
    if (next.t === 'let' || next.t === 'var') fail(rel, `exports a ${next.t}, whose binding could change after it is read.`);
    if (next.t === 'const') {
      // every declarator of the statement: a name followed by `=` at the statement's own depth
      let nest = 0;
      for (let j = k + 2; j < tokens.length; j++) {
        const u = tokens[j].t;
        if (tokens[j].s !== undefined) continue;
        if (u === '{' || u === '(' || u === '[') { if (nest === 0 && j === k + 2) fail(rel, 'exports a destructuring pattern.'); nest++; } else if (u === '}' || u === ')' || u === ']') nest--;
        else if (nest === 0 && u === ';') break;
        else if (nest === 0 && (j === k + 2 || u === ',') && /^[A-Za-z_$]/.test(tokens[j + (u === ',' ? 1 : 0)]?.t ?? '')) { const name = tokens[j + (u === ',' ? 1 : 0)].t; local.push([name, name]); }
      }
    } else if (next.t === 'function' || next.t === 'class' || (next.t === 'async' && tokens[k + 2]?.t === 'function')) {
      let j = k + 2;
      while (tokens[j].t === 'function' || tokens[j].t === '*') j++;
      local.push([tokens[j].t, tokens[j].t]);
    } else fail(rel, `has an export the bundle does not know (${next.t}).`);
    edits.push(drop);
  }
  let body = code;
  for (const [from, to, replacement] of edits.sort((a, b) => b[0] - a[0])) body = body.slice(0, from) + replacement + body.slice(to);
  const exportsAtEnd = local.map(([to, from]) => `__exports.${to} = ${from};`).join('\n');
  return { id, uses, body: `${body.trimEnd()}\n${exportsAtEnd}\n` };
}

/** The runtime names of the engine's surface, in the order src/engine/index.ts lists them (types leave no name). */
export function entryNames(root = ROOT) {
  const entry = engineModules(root).at(-1);
  const w = wrapModule(entry);
  return [...w.body.matchAll(/^__exports\.(\w+) = /gm)].map(m => m[1]);
}

/** The one ES module: every module as a function run once, in dependency order, and the entry's names as its exports. */
export function bundleJs(root = ROOT) {
  const mods = engineModules(root).map(wrapModule);
  const entry = mods.at(-1);
  const names = [...entry.body.matchAll(/^__exports\.(\w+) = /gm)].map(m => m[1]);
  const lines = [
    '// Frontier Studio engine: one ES module with no dependencies. It runs in Node and in a browser.',
    '// Generated by tools/engine-bundle.mjs from src/engine/index.ts. Do not edit; docs/API.md lists the exports and says which are stable.',
    '',
    'const __factories = new Map();',
    'const __cache = new Map();',
    'const __use = id => {',
    '  if (__cache.has(id)) return __cache.get(id);',
    '  const exports = Object.create(null);',
    '  __cache.set(id, exports);',
    '  __factories.get(id)(exports);',
    '  return exports;',
    '};',
    'const __star = (to, from) => { for (const key of Object.keys(from)) to[key] = from[key]; };',
    '',
  ];
  for (const m of mods) {
    lines.push(`// ---- ${m.id}`, `__factories.set(${JSON.stringify(m.id)}, (__exports) => {`, ...m.uses.map(u => `__use(${JSON.stringify(u)});`), m.body.trimEnd(), '});', '');
  }
  lines.push(`const __engine = __use(${JSON.stringify(entry.id)});`, `export const { ${names.join(', ')} } = __engine;`, '');
  return lines.join('\n');
}

// ---- Types --------------------------------------------------------------------

function loadTypeScript() {
  try {
    return createRequire(import.meta.url)('typescript');
  } catch (error) {
    throw new Error(`The engine's types are written by the TypeScript compiler, which is not installed (run npm ci): ${error.message}`);
  }
}

/** A TypeScript program over the engine, for the declarations and for docs/API.md. */
export function engineProgram(root = ROOT) {
  const ts = loadTypeScript();
  const options = {
    target: ts.ScriptTarget.ES2023, lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'], module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true, noUncheckedIndexedAccess: true, erasableSyntaxOnly: true, verbatimModuleSyntax: true, allowImportingTsExtensions: true, skipLibCheck: true, types: [],
    declaration: true, emitDeclarationOnly: true, rootDir: join(root, 'src'), outDir: '/__engine',
  };
  const program = ts.createProgram([join(root, ENTRY)], options);
  return { ts, program, checker: program.getTypeChecker(), entry: program.getSourceFile(join(root, ENTRY)) };
}

const namespaceOf = id => `__${id.replace(/\.ts$/, '').replace(/[^A-Za-z0-9]/g, '_')}`;
const IMPORT_FORM = /\b(import|export)\s+(type\s+)?(\{[^}]*\}|\*\s+as\s+\w+|\w+)\s+from\s+'([^']+)';?/g;

/** One module's declaration text as the body of a namespace: its imports and re-exports become aliases of other namespaces. */
function namespaceBody(id, text) {
  const dir = posix.dirname(id);
  return text.replace(IMPORT_FORM, (whole, kind, _type, clause, spec) => {
    const target = namespaceOf(posix.normalize(posix.join(dir, spec)));
    const alias = kind === 'export' ? 'export import' : 'import';
    if (clause.startsWith('*')) {
      if (kind === 'export') throw new Error(`${id}: a namespace re-export (${whole}) is not supported in the engine's types.`);
      return `import ${clause.replace(/^\*\s+as\s+/, '')} = ${target};`;
    }
    if (!clause.startsWith('{')) throw new Error(`${id}: a default import (${whole}) is not supported in the engine's types.`);
    return clause.slice(1, -1).split(',').map(part => part.trim().replace(/^type\s+/, '')).filter(Boolean).map(part => {
      const [from, to = from] = part.split(/\s+as\s+/);
      return `${alias} ${to} = ${target}.${from};`;
    }).join('\n');
  }).replace(/^(export\s+)?declare\s+/gm, '$1').replace(/^export\s*\{\s*\};?\s*$/gm, '').trim();
}

/** The one .d.ts: each module's declarations inside a namespace of its own, and the entry's names re-exported from them. */
export function bundleDts(root = ROOT) {
  const { program } = engineProgram(root);
  const files = new Map();
  const result = program.emit(undefined, (name, text) => files.set(name, text), undefined, true);
  const problems = result.diagnostics.map(d => String(d.messageText?.messageText ?? d.messageText));
  if (problems.length) throw new Error(`The engine's declarations could not be written:\n${problems.join('\n')}`);
  // Types reach further than code: a module that only declares types leaves no runtime import, but its declarations are needed.
  const ids = [...files.keys()].map(name => name.slice('/__engine/'.length).replace(/\.d\.ts$/, '.ts')).filter(id => id !== idOf(ENTRY)).sort();
  ids.push(idOf(ENTRY));
  const spaces = new Map(ids.map(id => [namespaceOf(id), id]));
  if (spaces.size !== ids.length) throw new Error('Two engine modules would share one namespace in the declarations.');
  const lines = [
    '// Frontier Studio engine: the types of frontier-engine.js.',
    '// Generated by tools/engine-bundle.mjs from src/engine/index.ts. Do not edit; docs/API.md lists the exports and says which are stable.',
    '',
  ];
  const entry = ids.at(-1);
  for (const id of ids.slice(0, -1)) {
    const text = files.get(`/__engine/${id.replace(/\.ts$/, '.d.ts')}`);
    if (text === undefined) throw new Error(`No declarations were written for ${id}.`);
    lines.push(`declare namespace ${namespaceOf(id)} {`, namespaceBody(id, text).replace(/^(?=.)/gm, '  '), '}', '');
  }
  const body = namespaceBody(entry, files.get(`/__engine/${entry.replace(/\.ts$/, '.d.ts')}`));
  lines.push(body.replace(/^export import /gm, 'export import '), '');
  return lines.join('\n');
}

/** Write both files into `outDir`; returns their paths. */
export function buildEngine(outDir, root = ROOT) {
  mkdirSync(outDir, { recursive: true });
  const js = join(outDir, BUNDLE_JS);
  const dts = join(outDir, BUNDLE_DTS);
  writeFileSync(js, bundleJs(root));
  writeFileSync(dts, bundleDts(root));
  return { js, dts };
}

// ---- The surface and its stability --------------------------------------------

/** What src/engine/index.ts exports: `values` (functions, constants, classes) and `types`, each in the order the file lists them. */
export function engineSurface(root = ROOT) {
  const tokens = tokenize(readFileSync(join(root, 'src', 'engine', 'index.ts'), 'utf8'));
  const out = { values: [], types: [] };
  for (let k = 0; k < tokens.length; k++) {
    if (tokens[k].t !== 'export') continue;
    const isType = tokens[k + 1].t === 'type';
    let j = k + (isType ? 3 : 2);
    for (; tokens[j].t !== '}'; j++) {
      if (tokens[j].t === ',' || tokens[j].t === 'as') continue;
      const name = tokens[j + 1]?.t === 'as' ? tokens[j + 2].t : tokens[j].t;
      if (tokens[j + 1]?.t === 'as') j += 2;
      (isType ? out.types : out.values).push(name);
    }
    k = j;
  }
  return out;
}

/** The names docs/COMPOSING.md marks `stable` and `experimental`, from the table under "The supported surface". */
export function stability(root = ROOT) {
  const doc = readFileSync(join(root, 'docs', 'COMPOSING.md'), 'utf8');
  const section = doc.split('## The supported surface')[1]?.split('\n## ')[0] ?? '';
  const out = { stable: [], experimental: [] };
  for (const row of section.split('\n').filter(l => l.startsWith('|') && !/^\|[-| ]+\|$/.test(l) && !l.startsWith('| Need'))) {
    const cells = row.split('|').slice(1, -1);
    const names = cell => [...(cell ?? '').matchAll(/`(\w+)`/g)].map(m => m[1]);
    out.stable.push(...names(cells[1]));
    out.experimental.push(...names(cells[2]));
  }
  return out;
}

/**
 * Problems with the engine's published surface, as sentences: an export that is neither stable nor experimental in
 * docs/COMPOSING.md (or both, or listed twice), a name the document lists that the engine no longer exports (a stable
 * export that disappeared fails here), a bundle that does not export exactly the values of the source, a declaration
 * file that lacks a name, and two builds that differ.
 */
export async function checkEngine(root = ROOT) {
  const problems = [];
  const surface = engineSurface(root);
  const exported = [...surface.values, ...surface.types];
  const { stable, experimental } = stability(root);
  const marks = new Map();
  for (const [kind, names] of [['stable', stable], ['experimental', experimental]]) for (const n of names) marks.set(n, [...(marks.get(n) ?? []), kind]);
  for (const name of exported) {
    const kinds = marks.get(name) ?? [];
    if (kinds.length === 0) problems.push(`${name} is exported by src/engine/index.ts but docs/COMPOSING.md does not say whether it is stable or experimental`);
    else if (kinds.length > 1) problems.push(`docs/COMPOSING.md lists ${name} more than once (${kinds.join(', ')}); it is stable or experimental, not both`);
  }
  for (const [name, kinds] of marks) if (!exported.includes(name)) problems.push(`docs/COMPOSING.md lists the ${kinds[0]} export ${name}, which src/engine/index.ts no longer exports`);
  const dir = mkdtempSync(join(tmpdir(), 'frontier-engine-'));
  try {
    const first = join(dir, 'a');
    const second = join(dir, 'b');
    const a = buildEngine(first, root);
    const b = buildEngine(second, root);
    for (const key of ['js', 'dts']) if (!readFileSync(a[key]).equals(readFileSync(b[key]))) problems.push(`two builds of the engine bundle differ in ${key === 'js' ? BUNDLE_JS : BUNDLE_DTS}`);
    const bundle = await import(pathToFileURL(a.js).href);
    const have = Object.keys(bundle).sort();
    const want = [...surface.values].sort();
    for (const n of want) if (!have.includes(n)) problems.push(`the engine bundle does not export ${n}`);
    for (const n of have) if (!want.includes(n)) problems.push(`the engine bundle exports ${n}, which src/engine/index.ts does not`);
    const dts = readFileSync(a.dts, 'utf8');
    for (const n of exported) if (!new RegExp(`^export import ${n} = `, 'm').test(dts)) problems.push(`the engine's declaration file does not export ${n}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return problems;
}

if (isMain(import.meta.url)) {
  const outDir = resolve(process.argv[2] || join(ROOT, 'dist', 'engine'));
  const { js, dts } = buildEngine(outDir);
  console.log(`wrote ${js} and ${dts}`);
}
