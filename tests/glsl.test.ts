// The GLSL interpreter of tests/support/glsl.ts is what stands in for a GPU in tests/gl.test.ts, so it is tested on its own: does it
// compute what GLSL ES 3.00 says, and does it refuse what a driver would refuse.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileGlsl } from './support/glsl.ts';

const wrap = (body: string, extra = ''): string => `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
${extra}
out vec4 outColor;
${body}
void main() { outColor = vec4(0.0, 0.0, 0.0, 1.0); }
`;

test('float arithmetic is rounded to 32 bits after every operation', () => {
  const p = compileGlsl(wrap('float third(float a) { return a / 3.0; }\nfloat sum(float a, float b, float c) { return a + b + c; }'));
  assert.equal(p.call('third', Math.fround(1)), Math.fround(1 / 3));
  assert.notEqual(p.call('third', 1), 1 / 3);
  // 0.1 + 0.2 + 0.3 differs in 32 and 64 bits.
  assert.equal(p.call('sum', Math.fround(0.1), Math.fround(0.2), Math.fround(0.3)), Math.fround(Math.fround(Math.fround(0.1) + Math.fround(0.2)) + Math.fround(0.3)));
});

test('integers wrap at 32 bits, unsigned integers do not go negative, shifts and division follow GLSL', () => {
  const p = compileGlsl(wrap(`
int mul(int a, int b) { return a * b; }
uint umul(uint a, uint b) { return a * b; }
uint usub(uint a, uint b) { return a - b; }
int div(int a, int b) { return a / b; }
int sar(int a) { return a >> 1; }
uint shr(uint a) { return a >> 1; }
int toInt(float x) { return int(x); }
uint toUint(int x) { return uint(x); }
`));
  assert.equal(p.call('mul', 65536, 65536), 0);
  assert.equal(p.call('mul', 2147483647, 2), -2);
  assert.equal(p.call('umul', 0x9e3779b1, 0x85ebca6b), Math.imul(0x9e3779b1, 0x85ebca6b) >>> 0);
  assert.equal(p.call('usub', 1, 2), 4294967295);
  assert.equal(p.call('div', -7, 2), -3, 'integer division truncates toward zero');
  assert.equal(p.call('sar', -3), -2, 'a signed shift keeps the sign');
  assert.equal(p.call('shr', 4294967295), 2147483647, 'an unsigned shift does not');
  assert.equal(p.call('toInt', -2.9), -2);
  assert.equal(p.call('toUint', -1), 4294967295);
});

test('mod is x - y * floor(x / y), also for negative numbers; floor, abs, clamp, min, max, vectors', () => {
  const p = compileGlsl(wrap(`
float m(float x, float y) { return mod(x, y); }
float c(float x) { return clamp(x, 0.0, 1.0); }
vec3 v(vec3 a, vec3 b) { return max(a, b) + min(a, b) * 2.0; }
float len(float x, float y) { return length(vec2(x, y)); }
vec2 sw(vec3 a) { return a.zx; }
float tern(float a) { return a > 0.5 ? 1.0 : (a < 0.25 ? -1.0 : 0.0); }
float loop(int n) { float s = 0.0; for (int i = 0; i < n; i++) { if (i == 3) return s; s += 1.5; } return s; }
`));
  assert.equal(p.call('m', -1, 360), 359);
  assert.equal(p.call('m', 721, 360), 1);
  assert.equal(p.call('c', 7), 1);
  assert.deepEqual(p.call('v', [1, 5, 3], [4, 2, 3]), [4 + 2, 5 + 4, 3 + 6]);
  assert.equal(p.call('len', 3, 4), 5);
  assert.deepEqual(p.call('sw', [1, 2, 3]), [3, 1]);
  assert.deepEqual([0.9, 0.4, 0.1].map(a => p.call('tern', a)), [1, 0, -1]);
  assert.equal(p.call('loop', 10), 4.5);
  assert.equal(p.call('loop', 2), 3);
});

test('texelFetch reads a float texture, an 8-bit normalized one, and refuses an address outside the texture', () => {
  const p = compileGlsl(wrap(`
vec4 at(int x, int y) { return texelFetch(uT, ivec2(x, y), 0); }
vec4 b(int x, int y) { return texelFetch(uB, ivec2(x, y), 0); }
`, 'uniform sampler2D uT;\nuniform sampler2D uB;'));
  p.uniforms['uT'] = { width: 2, height: 1, channels: 1, data: new Float32Array([0.25, 0.5]) };
  p.uniforms['uB'] = { width: 1, height: 1, channels: 4, data: new Uint8Array([255, 51, 0, 255]), normalized: true };
  assert.deepEqual(p.call('at', 1, 0), [0.5, 0, 0, 1]);
  assert.deepEqual(p.call('b', 0, 0), [1, Math.fround(0.2), 0, 1]);
  assert.throws(() => p.call('at', 2, 0), /outside a 2x1 texture/);
  assert.throws(() => p.call('at', 0, -1), /outside/);
});

test('it refuses what a driver would refuse', () => {
  const bad: [string, RegExp][] = [
    ['float f() { return 1; }', /returns float, not int/],
    ['float f(float a) { return a + 1; }', /no implicit conversion/],
    ['int f(int a) { return a * 2.0; }', /no implicit conversion/],
    ['float f(float a) { return nothing(a); }', /not a function/],
    ['float f(float a) { return b; }', /not declared/],
    ['float f(float a) { float half = a; return half; }', /reserved word/],
    ['float f(float a) { bool flat = true; return a; }', /reserved word/],
    ['float f(float a) { int i = a; return a; }', /cannot initialize/],
    ['float f(float a) { vec3 v = vec3(1.0, 2.0); return a; }', /needs 3 components/],
    ['float f(float a) { if (a) return 1.0; return 0.0; }', /needs a bool/],
    ['float f(float a) { return a.x; }', /not a field/],
    ['float f(float a) { return a & 1; }', /needs two ints/],
  ];
  for (const [source, why] of bad) assert.throws(() => compileGlsl(wrap(source)), why, source);
  assert.throws(() => compileGlsl('void other() {}'), /no main/);
});

test('an unset uniform, an undeclared uniform and a runaway loop are errors', () => {
  const p = compileGlsl(wrap('', 'uniform float uA;'));
  assert.throws(() => p.run(0.5, 0.5), /never set/);
  assert.throws(() => { p.uniforms['uB'] = 1; }, /declares no uniform/);
  const loop = compileGlsl(wrap('float spin() { float s = 0.0; for (int i = 0; i < 2000000000; i++) { s += 1.0; } return s; }'));
  assert.throws(() => loop.call('spin'), /more than 100000 times/);
});

test('main writes outColor, and gl_FragCoord is the pixel centre', () => {
  const p = compileGlsl(`#version 300 es
precision highp float;
out vec4 outColor;
void main() { outColor = vec4(gl_FragCoord.x, gl_FragCoord.y, 0.0, 1.0); }
`);
  assert.deepEqual(p.run(3.5, 7.5), [3.5, 7.5, 0, 1]);
});
