// F-16: the simulation steps the same on every JavaScript engine. The language fixes addition, subtraction,
// multiplication, division and square root to the last bit but not `Math.sin` and its relatives, so the layers
// that decide what happens (core, sim, world, rules) own their sine, cosine, arctangent and length
// (src/core/trig.ts), a gate check keeps the built-ins out of them, and a whole game replays to its stored digest
// even when the engine's own functions are swapped for ones that are slightly wrong.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Project } from '../src/content/project.ts';
import * as trig from '../src/core/trig.ts';
import { createRng } from '../src/core/rng.ts';
import { RECORDING_FORMAT, type Recording, replay } from '../src/sim/replay.ts';
import { gameIds, recordingFiles } from '../tools/games.mjs';
import { gameFile, projectDir, readProject } from './support/project.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

test('the own sine, cosine, arctangent and length stay within their stated error of the built-ins', () => {
  const rnd = createRng(16);
  let sin = 0;
  let cos = 0;
  let atan = 0;
  let len = 0;
  for (let i = 0; i < 200000; i++) {
    const a = (rnd() - 0.5) * 4000; // far more turning than a game does
    sin = Math.max(sin, Math.abs(trig.sin(a) - Math.sin(a)));
    cos = Math.max(cos, Math.abs(trig.cos(a) - Math.cos(a)));
    const y = (rnd() - 0.5) * 40;
    const x = (rnd() - 0.5) * 40;
    atan = Math.max(atan, Math.abs(trig.atan2(y, x) - Math.atan2(y, x)));
    len = Math.max(len, Math.abs(trig.length(x, y) / Math.hypot(x, y) - 1));
  }
  assert.ok(sin < 2e-16, `sin is off by ${sin}`);
  assert.ok(cos < 2e-16, `cos is off by ${cos}`);
  assert.ok(atan < 2e-15, `atan2 is off by ${atan}`);
  assert.ok(len < 1e-15, `length is off by ${len}`);
});

test('the own functions are exact where a game relies on it: the four axes and no turn', () => {
  assert.equal(trig.sin(0), 0);
  assert.equal(trig.cos(0), 1);
  assert.equal(trig.atan2(0, 1), 0);
  assert.equal(trig.atan2(1, 0), Math.PI / 2);
  assert.equal(trig.atan2(-1, 0), -Math.PI / 2);
  assert.equal(trig.atan2(0, -1), Math.PI);
  assert.equal(trig.length(3, 4), 5);
  assert.ok(Number.isNaN(trig.sin(Infinity)) && Number.isNaN(trig.cos(NaN)) && Number.isNaN(trig.atan2(NaN, 1)));
});

// ---- The gate check ---------------------------------------------------------------------

/** What the layers may call on `Math`: results the language fixes to the last bit, and the constants. */
const ALLOWED = new Set(['floor', 'ceil', 'round', 'trunc', 'abs', 'min', 'max', 'sqrt', 'sign', 'imul', 'fround', 'clz32', 'PI', 'E', 'SQRT2', 'SQRT1_2', 'LN2', 'LN10', 'LOG2E', 'LOG10E']);

/** The layers whose results decide what happens, and the one file that may name the built-ins (it keeps them for recordings of format 2 and earlier). */
const LAYERS = ['src/core', 'src/sim', 'src/world', 'src/rules'];
const EXEMPT = new Set(['src/core/trig.ts']);

const sourceFiles = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap(name => {
    const path = `${dir}/${name}`;
    return statSync(join(ROOT, path)).isDirectory() ? sourceFiles(path) : path.endsWith('.ts') ? [path] : [];
  });

/** The code of a file with comments and string and template text blanked out, line numbers kept. */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/(['"`])(?:\\.|(?!\1)[^\\\n])*\1/g, m => m[0] + ' '.repeat(m.length - 2) + m[0])
    .replace(/\/\/.*$/gm, '');
}

/** Every place a source text reaches for a function the engine may round differently, as `line: text`. */
export function transcendentalCalls(text: string): string[] {
  const found: string[] = [];
  code(text).split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/\bMath\b(?:\s*\.\s*([A-Za-z0-9_]+))?/g)) {
      if (m[1] === undefined || !ALLOWED.has(m[1])) found.push(`${i + 1}: ${line.trim()}`);
    }
    // A power with an exponent that is not a whole-number literal is a transcendental in disguise.
    for (const m of line.matchAll(/\*\*\s*([^\s;,)]*)/g)) if (!/^\d+$/.test(m[1]!)) found.push(`${i + 1}: ${line.trim()}`);
  });
  return found;
}

test('gate: no file under src/core, src/sim, src/world or src/rules calls a transcendental Math function', () => {
  const problems: string[] = [];
  for (const file of LAYERS.flatMap(sourceFiles)) {
    if (EXEMPT.has(file)) continue;
    for (const hit of transcendentalCalls(readFileSync(join(ROOT, file), 'utf8'))) problems.push(`${relative('.', file)}:${hit}`);
  }
  assert.deepEqual(problems, [], 'use src/core/trig.ts (sin, cos, atan2, length) instead; docs/DECISIONS.md, "The step\'s own maths"');
});

test('gate: the check itself sees a built-in call, a bare Math, a fractional power and a destructured function, and ignores comments and text', () => {
  assert.equal(transcendentalCalls('const a = Math.sin(x);').length, 1);
  assert.equal(transcendentalCalls('const a = Math . hypot(x, y);').length, 1);
  assert.equal(transcendentalCalls('const { cos } = Math;').length, 1);
  assert.equal(transcendentalCalls('const a = x ** 0.5;').length, 1);
  assert.equal(transcendentalCalls('const a = x ** y;').length, 1);
  assert.equal(transcendentalCalls('const a = Math.pow(x, 2);').length, 1);
  assert.deepEqual(transcendentalCalls('const a = Math.floor(x) + Math.sqrt(y) + x ** 2 + Math.PI; // Math.sin\n/* Math.cos */ const s = "Math.tan";'), []);
});

// ---- A whole game with the built-ins swapped -------------------------------------------

/** Every function of `Math` that the language leaves to the engine, swapped for one that is wrong in the ninth digit. */
function withPerturbedMath<T>(fn: () => T): T {
  const names = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'exp', 'expm1', 'log', 'log2', 'log10', 'log1p', 'pow', 'cbrt', 'hypot'] as const;
  const saved = names.map(name => [name, Math[name]] as const);
  try {
    for (const [name, original] of saved) {
      const wrong = (...args: number[]): number => (original as (...a: number[]) => number)(...args) * (1 + 1e-9) + 1e-12;
      (Math as unknown as Record<string, unknown>)[name] = wrong;
    }
    return fn();
  } finally {
    for (const [name, original] of saved) (Math as unknown as Record<string, unknown>)[name] = original;
  }
}

test('the perturbation really changes the built-ins (the test below would otherwise prove nothing)', () => {
  assert.notEqual(withPerturbedMath(() => Math.sin(1)), Math.sin(1));
  assert.notEqual(withPerturbedMath(() => Math.hypot(3, 4)), 5);
  assert.equal(Math.sin(1), Math.sin(1));
});

for (const id of gameIds() as string[]) {
  const { stored, maps } = readProject(id);
  const project = stored as Project;
  for (const name of recordingFiles(projectDir(id)) as string[]) {
    const recording: Recording = JSON.parse(readFileSync(gameFile(`recordings/${name}`, id), 'utf8'));
    if (recording.format !== RECORDING_FORMAT) continue; // older formats were made with the engine's own maths and say so
    test(`${id}/${name}: replays to its stored digest with the engine's own maths swapped for slightly wrong ones`, () => {
      const result = withPerturbedMath(() => replay(project, recording, maps));
      assert.equal(result.digest, recording.digest);
    });
  }
}
