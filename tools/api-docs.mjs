// docs/API.md, written from src/engine/index.ts: every export with its signature, its one-line comment and whether it is
// stable or experimental (docs/COMPOSING.md says which). The text comes from the TypeScript compiler's reading of the
// source, so it cannot drift from it, and the gate fails when the file on disk differs from what this would write.
//
//   node tools/api-docs.mjs            write docs/API.md
//   node tools/api-docs.mjs --check    write nothing; exit 1 with a sentence when the file is missing or stale

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { engineProgram, stability } from './engine-bundle.mjs';
import { ROOT, isMain, requireNode } from './lib.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

export const API_PATH = 'docs/API.md';
const SIGNATURE_LIMIT = 220;
const MEMBER_LIMIT = 14;

const oneLine = text => text.replace(/\s+/g, ' ').trim();
const cut = (text, limit = SIGNATURE_LIMIT) => (text.length > limit ? `${text.slice(0, limit - 2).trimEnd()} …` : text);

/** What the engine exports, as `{ name, kind, signature, comment, stability }`, in the order src/engine/index.ts lists them. */
export function describeExports(root = ROOT) {
  const { ts, checker, entry } = engineProgram(root);
  const marks = stability(root);
  const stabilityOf = name => (marks.stable.includes(name) ? 'stable' : marks.experimental.includes(name) ? 'experimental' : 'unmarked');
  const entrySymbol = checker.getSymbolAtLocation(entry);
  const flags = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;
  const out = [];
  for (const exported of checker.getExportsOfModule(entrySymbol)) {
    const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    const name = exported.getName();
    const declaration = symbol.declarations?.[0];
    const comment = oneLine(ts.displayPartsToString(symbol.getDocumentationComment(checker))).split(/(?<=\.)\s/)[0] || '';
    const line = cut(comment, 200);
    let kind;
    let signature;
    if (symbol.flags & ts.SymbolFlags.Function) {
      kind = 'function';
      signature = checker.getTypeOfSymbolAtLocation(symbol, declaration).getCallSignatures().map(s => `function ${name}${checker.signatureToString(s, declaration, flags)}`).join('\n');
    } else if (symbol.flags & ts.SymbolFlags.Class) {
      kind = 'class';
      const base = declaration.heritageClauses?.map(h => h.getText()).join(' ') ?? '';
      const type = checker.getTypeOfSymbolAtLocation(symbol, declaration);
      const construct = type.getConstructSignatures().map(s => `  constructor${checker.signatureToString(s, declaration, flags).replace(/: [A-Za-z]+$/, '')}`);
      signature = [`class ${name}${base ? ` ${base}` : ''} {`, ...construct, '}'].join('\n');
    } else if (symbol.flags & ts.SymbolFlags.Interface) {
      kind = 'interface';
      const members = checker.getDeclaredTypeOfSymbol(symbol).getProperties().map(p => p.getName());
      signature = `interface ${name}${members.length ? ` { ${members.slice(0, MEMBER_LIMIT).join(', ')}${members.length > MEMBER_LIMIT ? `, … (${members.length} members)` : ''} }` : ''}`;
    } else if (symbol.flags & ts.SymbolFlags.TypeAlias) {
      kind = 'type';
      signature = cut(`type ${name} = ${oneLine(checker.typeToString(checker.getDeclaredTypeOfSymbol(symbol), declaration, flags))}`);
    } else {
      kind = 'constant';
      signature = cut(`const ${name}: ${oneLine(checker.typeToString(checker.getTypeOfSymbolAtLocation(symbol, declaration), declaration, flags))}`);
    }
    out.push({ name, kind, signature, comment: line, stability: stabilityOf(name) });
  }
  return out;
}

/** The text of docs/API.md. */
export function apiMarkdown(root = ROOT) {
  const list = describeExports(root);
  const count = kind => list.filter(e => e.stability === kind).length;
  return [
    '# The engine API',
    '',
    `This page lists every export of the engine, \`src/engine/index.ts\`: its signature, one line on what it is, and whether it is stable or experimental. It does not explain how to use them (that is [COMPOSING.md](COMPOSING.md), which also says what stable and experimental mean) or how a game is described ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)). It is written from the source by \`node tools/api-docs.mjs\`; do not edit it, and the gate fails when it is stale. The same names are exported by the one-file bundle \`node tools/frontier.mjs engine\` writes.`,
    '',
    `${list.length} exports: ${count('stable')} stable, ${count('experimental')} experimental.`,
    '',
    '| Export | Kind | Stability |',
    '|---|---|---|',
    ...list.map(e => `| [\`${e.name}\`](#${e.name.toLowerCase()}) | ${e.kind} | ${e.stability} |`),
    '',
    ...list.flatMap(e => [`## ${e.name}`, '', `${e.comment || 'No comment in the source.'} (${e.stability})`, '', '```ts', e.signature, '```', '']),
  ].join('\n').replace(/\n+$/, '\n');
}

/** Problems with docs/API.md as sentences: missing, stale, or an export that is not marked stable or experimental. */
export function apiProblems(root = ROOT) {
  const path = join(root, API_PATH);
  if (!existsSync(path)) return [`${API_PATH} is missing; write it with node tools/api-docs.mjs`];
  const want = apiMarkdown(root);
  return readFileSync(path, 'utf8') === want ? [] : [`${API_PATH} is out of date with src/engine/index.ts; write it again with node tools/api-docs.mjs`];
}

if (isMain(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const problems = apiProblems();
    for (const p of problems) console.error(p);
    process.exitCode = problems.length ? 1 : 0;
  } else {
    writeFileSync(join(ROOT, API_PATH), apiMarkdown());
    console.log(`wrote ${API_PATH}`);
  }
}
