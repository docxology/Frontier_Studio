// R-08: the GPU top-down renderer against the reference. Node has no GPU, so the shader's own text runs through a GLSL interpreter
// (tests/support/glsl.ts) on the data the renderer builds, and the frames it draws are compared with the software view's by the
// measure D-02 sets: at least 99.5% of pixels within 2 of 255 on every channel, none more than 16 off. What only a browser can show
// (that a driver accepts the source, how a GPU rounds, the speed) is in docs/GL.md and tests/gl.browser.md's checklist, not here.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRng, hash } from '../src/core/rng.ts';
import { GlUnavailable, createGlTopDown } from '../src/gl/topdown.ts';
import { D02, compareFrames } from '../src/gl/compare.ts';
import { createGlTopDownFor } from '../src/gl/webgl.ts';
import { prepareTopDown, topDownSupport } from '../src/gl/data.ts';
import { PROCEDURAL_CODES, TILE_TEXELS, topDownFragment } from '../src/gl/shader.ts';
import { type Frame, type ViewOptions, createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { drawingOf } from '../src/render/views.ts';
import { BAYER } from '../src/reveal/detail.ts';
import { metalTop } from '../src/reveal/metal.ts';
import { mistNoise } from '../src/reveal/mist.ts';
import { APPLY, DEFAULT_TUNING, type RevealTuning } from '../src/reveal/reveal.ts';
import type { GameState } from '../src/sim/state.ts';
import { VIEW_ORDER } from '../src/sim/view.ts';
import { TILES } from '../src/world/tiles.ts';
import { FIXTURE_SCENES, LEVELS, PLACES, digest, readDigests } from './golden/scenes.ts';
import { nodePainter, programFor, runGround } from './support/gl-node.ts';
import { compileGlsl } from './support/glsl.ts';
import { bootFromDisk, fixtureState } from './support/project.ts';

/** D-02 (docs/DECISIONS.md), as src/gl/compare.ts holds it: the share of pixels that must be within `NEAR`, and the largest difference any pixel may have. */
const { near: NEAR, share: SHARE, worst: WORST } = D02;
/** The shader runs for every STRIDEth column and row from OFFSET: a tenth of a frame, hit and miss across every tile's texels. */
const STRIDE = 5;
const OFFSET = 2;
/** The clock of the golden scenes (tests/golden/scenes.ts). */
const CLOCK = 12.5;

/** Draws a state with the reference and with the GPU pipeline run in Node, and measures them. */
function measure(state: GameState, options: ViewOptions = {}, width = 240, height = 160): { renderer: string; reasons: readonly string[]; stats: ReturnType<typeof compareFrames>; reference: Frame; drawn: Frame } {
  const reference = createFrame(width, height);
  drawTopDown(state, reference, options);
  const drawn = createFrame(width, height);
  drawn.data.fill(7); // so a pixel the shader did not write cannot pass for a match
  const gpu = createGlTopDown((input, s, frame) => { runGround(programFor(s.tuning), input, frame, STRIDE, OFFSET); });
  gpu.view(state, drawn, options);
  const last = gpu.last()!;
  return { renderer: last.renderer, reasons: last.reasons, stats: compareFrames(reference, drawn, STRIDE, OFFSET, NEAR), reference, drawn };
}

function assertMatches(name: string, m: ReturnType<typeof measure>): void {
  assert.equal(m.renderer, 'gpu', `${name}: the GPU renderer fell back: ${m.reasons.join(' ')}`);
  assert.ok(m.stats.within >= SHARE, `${name}: only ${(m.stats.within * 100).toFixed(2)}% of ${m.stats.pixels} pixels are within ${NEAR}`);
  assert.ok(m.stats.max <= WORST, `${name}: a pixel differs by ${m.stats.max} at ${JSON.stringify(m.stats.at)}`);
}

const field = (state: GameState, f: (x: number, y: number) => number): void => {
  const { width, values } = state.field;
  for (let i = 0; i < values.length; i++) values[i] = f(i % width, Math.floor(i / width));
};

// ---- the golden scenes ----

const stored = readDigests();
let largest = 0;
/** How many tiles with a hue read per pixel (near a region border) the golden scenes put in view: the border path must be exercised. */
let borderTiles = 0;

for (const level of LEVELS) {
  for (const place of PLACES) {
    const name = `topdown-e${String(Math.round(level * 100)).padStart(3, '0')}-${place.key}`;
    test(`the GPU top-down ground matches the golden scene ${name}`, () => {
      const state = bootFromDisk().state;
      state.field.values.fill(level);
      state.time = CLOCK;
      Object.assign(state.player, { x: place.x, y: place.y, angle: place.angle });
      state.view = 'topdown';
      const m = measure(state);
      // The reference frame is the golden frame: the scene is rebuilt here, so hold it to the stored digest.
      assert.equal(digest(m.reference), stored[name], `${name}: the scene built here is not the golden scene`);
      assertMatches(name, m);
      largest = Math.max(largest, m.stats.max);
      const tiles = prepareTopDown(state, 240, 160).textures.uTile.data;
      for (let t = 0; t < tiles.length; t += TILE_TEXELS * 4) if (tiles[t + 12]! < 0) borderTiles++;
    });
  }
}

/** The fixed-world golden scenes of the top-down view: two the shader draws, two it refuses (a region palette, the stage marks). */
const drawnByShader = new Set(['edge', 'relief']);
for (const f of FIXTURE_SCENES) {
  const name = `fixture-${f.name}-topdown`;
  test(`the GPU top-down ground meets D-02 on the golden scene ${name}, or falls back to the reference and says why`, () => {
    const state = fixtureState(f.fixture);
    field(state, f.field);
    state.time = CLOCK;
    if (f.player) Object.assign(state.player, f.player);
    state.view = 'topdown';
    const m = measure(state, f.options ?? {});
    assert.equal(digest(m.reference), stored[name], `${name}: the scene built here is not the golden scene`);
    if (drawnByShader.has(f.name)) {
      assertMatches(name, m);
      largest = Math.max(largest, m.stats.max);
    } else {
      assert.equal(m.renderer, 'software', `${name} is one the shader refuses`);
      assert.ok(m.reasons.length > 0);
      assert.equal(compareFrames(m.reference, m.drawn).max, 0);
    }
  });
}

test('the largest channel difference over the golden top-down scenes is within the D-02 limit, and the border path was in them', () => {
  assert.ok(largest <= WORST, `the largest difference was ${largest}`);
  assert.ok(borderTiles > 0, 'no golden scene had a tile near a region border, so the per-pixel hue was never compared');
  console.log(`gl: the largest channel difference over the golden top-down scenes (15 of the starter, 2 fixed worlds), shader text run in Node: ${largest} of 255; ${borderTiles} border tiles compared`);
});

// ---- what the golden scenes do not show ----

test('a ragged edge of exploration, with the glint and the mist moving, matches the reference', () => {
  const rng = createRng(8);
  for (let i = 0; i < 6; i++) {
    const state = bootFromDisk().state;
    field(state, (x, y) => ((x * 7 + y * 13 + Math.floor(rng() * 5)) % 17) / 16);
    state.time = 1 + rng() * 3000;
    state.player.x = 8.5 + Math.floor(rng() * 44);
    state.player.y = 5.5 + Math.floor(rng() * 25);
    assertMatches(`ragged ${i}`, measure(state));
  }
});

test('the corner of the map, where the window of tiles is cut by the edge, matches the reference', () => {
  for (const [x, y] of [[0.5, 0.5], [59.5, 0.5], [0.5, 35.5], [59.5, 35.5]] as const) {
    const state = bootFromDisk().state;
    field(state, (cx, cy) => ((cx * 3 + cy * 5) % 11) / 10);
    state.time = 90.25;
    Object.assign(state.player, { x, y });
    assertMatches(`corner ${x},${y}`, measure(state));
  }
});

test('the other frame sizes match the reference', () => {
  for (const [w, h] of [[320, 200], [160, 100], [241, 161]] as const) {
    const state = bootFromDisk().state;
    field(state, (x, y) => ((x * 5 + y * 3) % 13) / 12);
    state.time = 40;
    state.player.x = 30.5;
    state.player.y = 18.5;
    assertMatches(`${w}x${h}`, measure(state, {}, w, h));
  }
});

test('the dithered change of detail matches the reference', () => {
  const state = bootFromDisk().state;
  field(state, (x, y) => ((x * 5 + y * 3) % 11) / 10);
  Object.assign(state, { tuning: { ...state.tuning, detail: 'dither' } });
  state.player.x = 20.5;
  state.player.y = 10.5;
  assertMatches('dither', measure(state));
});

test('thin mist and reduced motion match the reference', () => {
  const state = bootFromDisk().state;
  field(state, (x, y) => ((x * 5 + y * 3) % 11) / 10);
  state.time = 321.5;
  state.player.x = 20.5;
  state.player.y = 10.5;
  assertMatches('thin', measure(state, { access: { thinMist: true } }));
  assertMatches('reduced', measure(state, { reducedMotion: true }));
  // Reduced motion holds the clock: two different clocks draw one frame.
  const a = measure(state, { reducedMotion: true }).drawn;
  state.time = 7;
  const b = measure(state, { reducedMotion: true }).drawn;
  assert.deepEqual(a.data, b.data);
});

test('a tuning of the project\'s own changes the shader and still matches the reference', () => {
  const state = bootFromDisk().state;
  const tuning: RevealTuning = { ...DEFAULT_TUNING, texels: { from: 0.1, to: 0.5 }, mist: { from: 0.05, to: 0.55 }, saturation: { from: 0.35, to: 0.6 }, hue: { from: 0.65, to: 0.8 }, metallic: { from: 0.8, to: 0.95 } };
  assert.notEqual(topDownFragment(tuning), topDownFragment(DEFAULT_TUNING), 'the ramps are in the shader text');
  Object.assign(state, { tuning });
  field(state, (x, y) => ((x * 7 + y * 3) % 19) / 18);
  state.time = 55;
  state.player.x = 25.5;
  state.player.y = 14.5;
  assertMatches('tuning', measure(state));
});

test('procedural tiles (trees, water, tall grass, beacons) and drawn tiles over a map with heights match the reference', () => {
  for (const name of ['plain', 'relief'] as const) {
    const state = fixtureState(name);
    field(state, x => Math.min(1, (x + 0.5) / 24));
    state.time = CLOCK;
    assertMatches(`fixture ${name}`, measure(state, {}, 384, 256)); // the whole world: every stripe and the ring of trees
    assertMatches(`fixture ${name} (frame of the golden scenes)`, measure(state));
  }
  // Every procedural texture is exercised by the plain world's stripes and ring of trees.
  const codes = new Set(prepareTopDown(fixtureState('plain'), 384, 256).textures.uTile.data.filter((_, i) => i % (TILE_TEXELS * 4) === 0));
  for (const code of Object.values(PROCEDURAL_CODES)) assert.ok(codes.has(code), `no tile of procedural code ${code} in the plain world's window`);
  assert.ok(codes.has(0), 'the default texture is exercised');
});

// ---- what it refuses ----

test('what the shader does not draw falls back to the reference, byte for byte, and says why', () => {
  const marks = fixtureState('plain');
  field(marks, x => Math.min(1, (x + 0.5) / 24));
  const options: ViewOptions = { access: { cues: true, thinMist: false } };
  const cases: [string, GameState, ViewOptions, RegExp][] = [
    ['stage marks', marks, options, /stage marks/],
    ['a region palette', (() => { const s = fixtureState('regions'); s.field.values.fill(0.7); return s; })(), {}, /colour order or mist tint/],
    ['a map smaller than the frame', (() => { const s = fixtureState('plain'); return s; })(), {}, /smaller than the frame/],
  ];
  for (const [what, state, opts, reason] of cases) {
    const width = what === 'a map smaller than the frame' ? 400 : 240;
    const reference = createFrame(width, 160);
    drawTopDown(state, reference, opts);
    const drawn = createFrame(width, 160);
    const gpu = createGlTopDown(nodePainter);
    gpu.view(state, drawn, opts);
    assert.equal(gpu.last()!.renderer, 'software', what);
    assert.match(gpu.last()!.reasons.join(' '), reason, what);
    assert.deepEqual(drawn.data, reference.data, `${what}: the fallback is the reference's frame`);
    assert.throws(() => prepareTopDown(state, width, 160, opts), /cannot draw this frame/);
  }
});

test('with no painter every frame is the reference\'s, with the reason; a lost context is said, any other error is not hidden', () => {
  const state = bootFromDisk().state;
  field(state, x => (x % 10) / 10);
  const reference = createFrame(240, 160);
  drawTopDown(state, reference);
  const told: string[] = [];
  const none = createGlTopDown(null, 'There is no WebGL2 here.', r => told.push(r.reasons.join(' ')));
  const a = createFrame(240, 160);
  none.view(state, a);
  none.view(state, a);
  assert.deepEqual(a.data, reference.data);
  assert.deepEqual(told, ['There is no WebGL2 here.'], 'a reason is announced once, not each frame');

  const lost = createGlTopDown(() => { throw new GlUnavailable('The WebGL2 context was lost.'); });
  const b = createFrame(240, 160);
  lost.view(state, b);
  assert.deepEqual(b.data, reference.data);
  assert.deepEqual(lost.last()!.reasons, ['The WebGL2 context was lost.']);

  const broken = createGlTopDown(() => { throw new Error('a bug in the painter'); });
  assert.throws(() => broken.view(state, createFrame(240, 160)), /a bug in the painter/);

  // A canvas that gives no WebGL2 context, as a browser without it does.
  const canvas = { getContext: (): null => null };
  const without = createGlTopDownFor(canvas as unknown as Parameters<typeof createGlTopDownFor>[0]);
  const c = createFrame(240, 160);
  without.view(state, c);
  assert.deepEqual(c.data, reference.data);
  assert.match(without.last()!.reasons.join(' '), /no WebGL2 context/);
});

// ---- the software renderer stays the default and nothing is changed ----

test('the software view is still the registered drawing, the GPU view is no view of the registry, and drawing changes no state', () => {
  assert.equal(drawingOf('topdown').draw, drawTopDown);
  assert.deepEqual([...VIEW_ORDER], ['topdown', 'chase', 'firstperson']);
  const state = bootFromDisk().state;
  field(state, x => (x % 10) / 10);
  const before = JSON.stringify({ p: state.player, t: state.time, f: [...state.field.values], e: state.events.length, v: state.view });
  createGlTopDown(nodePainter).view(state, createFrame(240, 160));
  assert.equal(JSON.stringify({ p: state.player, t: state.time, f: [...state.field.values], e: state.events.length, v: state.view }), before);
});

// ---- the data the shader reads ----

test('the window of tiles, the field and the hue patches are what the reference reads', () => {
  const state = bootFromDisk().state;
  state.player.x = 30.5;
  state.player.y = 18.5;
  field(state, (x, y) => ((x + y) % 7) / 6);
  const input = prepareTopDown(state, 240, 160);
  const { uField, uTile, uPatch } = input.textures;
  const nx = uTile.width / TILE_TEXELS;
  const ny = uTile.height;
  assert.equal(uField.width, nx + 2);
  assert.equal(uField.height, ny + 2);
  assert.ok(input.origin.every(Number.isInteger), 'the camera origin is a whole pixel');
  // Every window cell is the field's value at that tile.
  for (let j = 0; j < uField.height; j++) {
    for (let i = 0; i < uField.width; i++) {
      const x = Math.min(59, Math.max(0, input.tile0[0] - 1 + i));
      const y = Math.min(35, Math.max(0, input.tile0[1] - 1 + j));
      assert.equal(uField.data[j * uField.width + i], state.field.values[y * 60 + x]);
    }
  }
  // Each tile near a region border has a patch; the rest hold their steady hue.
  const patches = new Set<number>();
  for (let t = 0; t < nx * ny; t++) {
    const hue = uTile.data[t * TILE_TEXELS * 4 + 12]!;
    const patch = uTile.data[t * TILE_TEXELS * 4 + 13]!;
    if (hue < 0) patches.add(patch);
    else assert.equal(patch, -1);
  }
  assert.equal(uPatch.height, 16 * Math.max(1, patches.size));
  assert.deepEqual([...patches].sort((a, b) => a - b), [...patches.keys()].map((_, k) => k), 'patches are numbered from 0 without a gap');
});

// ---- pieces of the shader, one at a time ----

const fragment = compileGlsl(topDownFragment());

test('the shader\'s hash is the reference\'s hash', () => {
  const rng = createRng(3);
  for (let i = 0; i < 2000; i++) {
    const [a, b, c, d] = [0, 0, 0, 0].map(() => Math.floor((rng() - 0.5) * 2 ** 31) | 0) as [number, number, number, number];
    const want = hash(a, b, c, d);
    const got = fragment.call('hash4', a, b, c, d);
    assert.ok(Math.abs(got - want) <= 2 ** -23, `hash4(${a}, ${b}, ${c}, ${d}) = ${got}, the reference's is ${want}`);
  }
  assert.ok(Math.abs(fragment.call('hash4', 0, 0, 0, 0) - hash(0, 0, 0, 0)) < 1e-9);
});

test('the shader\'s ordered-dither rank is the reference\'s table', () => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) assert.equal(fragment.call('bayerRank', x, y), BAYER[(y << 2) | x]! * 16 - 0.5, `bayerRank(${x}, ${y})`);
});

test('the shader\'s drifting mist and glint are the reference\'s', () => {
  const rng = createRng(21);
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const x = rng() * 60;
    const y = rng() * 36;
    const t = rng() * 2000;
    worst = Math.max(worst, Math.abs(fragment.call('mistNoise', Math.fround(x), Math.fround(y), Math.fround(t)) - mistNoise(Math.fround(x), Math.fround(y), Math.fround(t))));
  }
  assert.ok(worst < 2e-4, `the mist noise differs by ${worst}`);
  for (let i = 0; i < 400; i++) {
    const tx = Math.floor(rng() * 60);
    const ty = Math.floor(rng() * 36);
    const t = Math.fround(rng() * 2000);
    const want = metalTop({ key: 'water' }, tx, ty, t); // gain 1: the band alone, plus the base
    const band = fragment.call('sweepBand', tx, ty, t);
    assert.ok(Math.abs(0.15 + 0.85 * band - want) < 2e-4, `the glint at ${tx},${ty},${t}`);
  }
});

test('the shader text carries the tuning\'s ramps', () => {
  const text = topDownFragment();
  assert.ok(text.startsWith('#version 300 es\n'));
  for (const [name, ramp] of Object.entries({ revMist: DEFAULT_TUNING.mist, revSaturation: DEFAULT_TUNING.saturation, revHueSpan: DEFAULT_TUNING.hue, revMetallic: DEFAULT_TUNING.metallic })) {
    const line = text.split('\n').find(l => l.startsWith(`float ${name}(`))!;
    assert.ok(line.includes(`ss(${Number.isInteger(ramp.from) ? `${ramp.from}.0` : ramp.from}, `), `${name} reads the tuning's ramp: ${line}`);
  }
  // A kind the tile table names with a procedural code is drawn by the branch of that code.
  for (const key of Object.keys(PROCEDURAL_CODES)) assert.ok(TILES.some(k => k.key === key), `the built-in kinds include '${key}'`);
});

test('the numbers the shader is generated from (APPLY) are the literals of applyRevealInto', () => {
  const source = readFileSync(new URL('../src/reveal/reveal.ts', import.meta.url), 'utf8');
  const literal = (pattern: RegExp): number => {
    const m = source.match(pattern);
    assert.ok(m, `applyRevealInto no longer matches ${pattern}`);
    return Number(m[1]);
  };
  assert.equal(APPLY.tintFloor, literal(/const tintFloor = ([\d.]+) \* \(1 - p\.hueSpan/));
  assert.equal(APPLY.metalContrast, literal(/\(1 \+ ([\d.]+) \* p\.metallic\)/));
  assert.equal(APPLY.metalLight, literal(/\+ ([\d.]+) \* p\.metallic \* spec \* spec/));
  assert.equal(APPLY.mistWeight, literal(/clamp\(([\d.]+) \* p\.mist \+ extraMist/));
});
