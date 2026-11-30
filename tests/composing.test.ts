// docs/COMPOSING.md: the examples that show the engine used without the studio are run, and the extension points it
// names are real files. An example is a fenced block whose info string is `js run`; it runs from the repository root as an
// ES module (Node strips the types of the .ts files it imports) and must exit with status 0 and nothing on stderr but
// Node's own experimental warning.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as engine from '../src/engine/index.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { engineSurface } from '../tools/engine-bundle.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DOC = readFileSync(join(ROOT, 'docs', 'COMPOSING.md'), 'utf8');

const examples = [...DOC.matchAll(/^```js run\n([\s\S]*?)^```$/gm)].map(m => m[1]!);

test('the document has its examples: boot, step, draw, record and replay, export, validate and generate', () => {
  assert.ok(examples.length >= 6, `${examples.length} runnable examples`);
  for (const topic of ['bootProject', 'step(', 'drawTopDown', 'record(', 'exportGame', 'generateWorld']) assert.ok(examples.some(e => e.includes(topic)), `an example uses ${topic}`);
});

examples.forEach((code, n) => {
  test(`example ${n + 1} of docs/COMPOSING.md runs: ${code.split('\n').find(l => l.startsWith('import {') && !l.includes('node:'))?.slice(0, 70) ?? ''}`, () => {
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: ROOT, encoding: 'utf8' });
    const stderr = run.stderr.split('\n').filter(l => l.trim() !== '' && !/ExperimentalWarning|--trace-warnings/.test(l)).join('\n');
    assert.equal(run.status, 0, run.stderr);
    assert.equal(stderr, '');
  });
});

test('every name the document lists as part of the supported surface is exported by src/engine/index.ts, types included, and nothing else is', () => {
  const table = DOC.split('## The supported surface')[1]!.split('\n## ')[0]!.split('\n').filter(l => l.startsWith('|')).join('\n');
  const listed = new Set([...table.matchAll(/`(\w+)(?:\(|`)/g)].map(m => m[1]!).filter(n => /^[A-Za-z_]+$/.test(n)));
  const exported = new Set([...Object.keys(engine), ...(engineSurface() as { types: string[] }).types]); // a type leaves no runtime name, so the source's own list names them
  for (const name of exported) assert.ok(listed.has(name), `${name} is exported but not listed in docs/COMPOSING.md`);
  for (const name of listed) assert.ok(exported.has(name), `${name} is listed but not exported`);
});

test('the engine surface only re-exports: it holds no code of its own', () => {
  const text = readFileSync(join(ROOT, 'src', 'engine', 'index.ts'), 'utf8').replace(/\/\/[^\n]*/g, '');
  for (const line of text.split('\n').filter(l => l.trim() !== '')) assert.match(line, /^export (type )?\{[^}]+\} from '\.\.\/[a-z]+\/[\w/-]+\.ts';$/, line);
});

test('the files the extension points name exist', () => {
  const named = [...new Set([...DOC.matchAll(/`((?:src|tools|tests|games|docs)\/[\w./<>{}-]+\.(?:ts|mjs|md))`/g)].map(m => m[1]!))].filter(f => !/[<>]/.test(f));
  assert.ok(named.length > 20, `${named.length} files named`);
  for (const file of named) assert.ok(existsSync(join(ROOT, file)), `${file} does not exist`);
});
