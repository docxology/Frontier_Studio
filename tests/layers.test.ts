// The layer gate and the export walk read imports with one parser (tools/imports.mjs): an import or a re-export split
// over lines is seen like any other, and a forbidden one fails the gate.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';
// @ts-expect-error plain JavaScript tool module without declarations
import { checkBoundaries } from '../tools/boundaries.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { reachable } from '../tools/export.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { scanImports } from '../tools/imports.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { ROOT, walk } from '../tools/lib.mjs';

const specs = (text: string): (string | null)[] => (scanImports(text) as { spec: string | null }[]).map(i => i.spec);

test('an import or re-export split over lines is read like one on a single line', () => {
  const found = scanImports([
    "import {",
    "  a,",
    "  b as c,",
    "} from '../one.ts';",
    "import type {",
    "  T,",
    "} from '../two.ts';",
    "import d,",
    "  * as e",
    "  from '../three.ts';",
    "export {",
    "  x,",
    "} from '../four.ts';",
    "export * from '../five.ts';",
    "export * as ns",
    "  from '../six.ts';",
    "import '../seven.ts';",
    "const m = await import(",
    "  '../eight.ts'",
    ");",
  ].join('\n')) as { spec: string; line: number; kind: string }[];
  assert.deepEqual(found.map(i => i.spec), ['../one.ts', '../two.ts', '../three.ts', '../four.ts', '../five.ts', '../six.ts', '../seven.ts', '../eight.ts']);
  assert.equal(found[0]!.line, 1, 'the line is where the statement starts');
  assert.equal(found[7]!.kind, 'dynamic');
});

test('words that only look like imports are not imports', () => {
  assert.deepEqual(specs([
    "// import { a } from '../comment.ts';",
    "/* export * from '../block.ts'; */",
    "const s = \"import x from '../string.ts'\";",
    "const t = `import y from '../template.ts' ${ 1 + 1 }`;",
    "const r = /import 'z' from/.test(s);",
    "const p = obj.import('../property.ts');",
    "export { local };",
    "export const k = 1;",
    "export default function f() {}",
    "const u = import.meta.url;",
  ].join('\n')), []);
});

test('a dynamic import with a computed specifier is reported, not skipped', () => {
  assert.deepEqual(specs('const m = await import(name);\nconst n = import(`./x${v}.js`);'), [null, null]);
});

test('the parser sees exactly the imports TypeScript sees, in every file of src/ and tests/', () => {
  let files = 0;
  let total = 0;
  for (const dir of ['src', 'tests']) {
    for (const rel of walk(join(ROOT, dir)) as string[]) {
      if (!rel.endsWith('.ts')) continue;
      const text = readFileSync(join(ROOT, dir, rel), 'utf8');
      const expected = ts.preProcessFile(text, true, true).importedFiles.map(f => f.fileName).sort();
      const all = specs(text);
      if (dir === 'src') assert.ok(!all.includes(null), `src/${rel} has a dynamic import with no literal file`);
      const seen = (all.filter(spec => spec !== null) as string[]).sort(); // TypeScript lists only the literal ones
      assert.deepEqual(seen, expected, `${dir}/${rel}`);
      files++;
      total += expected.length;
    }
  }
  assert.ok(files > 250 && total > 1000, `${files} files and ${total} imports compared`);
});

/** A small repository whose only source file is `src/<layer>/probe.ts` holding `text`. */
function repository(layer: string, text: string): string {
  const root = mkdtempSync(join(tmpdir(), 'frontier-layers-'));
  const file = join(root, 'src', layer, 'probe.ts');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return root;
}

test('the real source has no layer problem, and the gate sees every import', () => {
  assert.deepEqual(checkBoundaries(), []);
});

test('negative control: a forbidden import split over lines fails the gate', () => {
  const root = repository('core', ["import {", "  step,", "} from '../sim/step.ts';", "export const unused = step;", ''].join('\n'));
  try {
    const problems: string[] = checkBoundaries(root);
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.match(problems[0]!, /src\/core\/probe\.ts: the core layer may not import from sim/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('negative control: a forbidden re-export, an outside package and a missing .ts ending each fail, split or not', () => {
  const text = ["export {", "  step", "} from '../sim/step.ts';", "import {", "  x,", "} from 'left-pad';", "import {", "  y,", "} from './local';", ''].join('\n');
  const root = repository('core', text);
  try {
    const problems: string[] = checkBoundaries(root);
    assert.equal(problems.length, 3, problems.join('\n'));
    assert.ok(problems.some(p => /may not import from sim/.test(p)));
    assert.ok(problems.some(p => /imports 'left-pad'/.test(p)));
    assert.ok(problems.some(p => /'\.\/local' must name its file with the \.ts ending/.test(p)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a dynamic import with no literal file fails the gate with its line', () => {
  const root = repository('core', 'export const load = (n: string) => {\n  return import(n);\n};\n');
  try {
    const problems: string[] = checkBoundaries(root);
    assert.deepEqual(problems, ['src/core/probe.ts:2: a dynamic import names no literal file, so the layer rules cannot follow it']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the export walk reads multi-line imports with the same parser', () => {
  const root = mkdtempSync(join(tmpdir(), 'frontier-reach-'));
  try {
    mkdirSync(join(root, 'src', 'a'), { recursive: true });
    writeFileSync(join(root, 'src', 'a', 'entry.ts'), "import {\n  one,\n} from './one.ts';\nexport {\n  two,\n} from './two.ts';\n");
    writeFileSync(join(root, 'src', 'a', 'one.ts'), 'export const one = 1;\n');
    writeFileSync(join(root, 'src', 'a', 'two.ts'), 'export const two = 2;\n');
    assert.deepEqual(reachable('src/a/entry.ts', root), ['src/a/entry.ts', 'src/a/one.ts', 'src/a/two.ts']);
    writeFileSync(join(root, 'src', 'a', 'two.ts'), "export {\n  three,\n} from 'left-pad';\n");
    assert.throws(() => reachable('src/a/entry.ts', root), /imports 'left-pad'/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
