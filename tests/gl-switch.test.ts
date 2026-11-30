// R-08, the run-time switch: the top-down ground is the reference's unless the player turned the GPU ground on, and then the GPU's
// when it can draw the frame, with the reason said when it cannot. Node has no GPU: the shader's text runs through the GLSL
// interpreter (tests/support/gl-node.ts) for the drawing, and a stand-in WebGL2 context (tests/support/fake-gl.ts) takes the calls
// the browser's painter makes. What a real driver does is on the browser checklist in docs/GL.md.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D02, compareFrames } from '../src/gl/compare.ts';
import { createGroundSwitch } from '../src/gl/switch.ts';
import { createGlTopDown, GlUnavailable, type GroundPainter } from '../src/gl/topdown.ts';
import { createGlTopDownFor, createWebGlPainter } from '../src/gl/webgl.ts';
import { prepareTopDown } from '../src/gl/data.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { createViewSet, drawingOf } from '../src/render/views.ts';
import { STORAGE_KEY, createSettingsStore, type KeyValueStorage } from '../src/settings/store.ts';
import { TOPDOWN } from '../src/sim/view.ts';
import { NO_MENU_INPUT, openMenu, stepMenu, topScreen } from '../src/ui/menu.ts';
import { createSettingsScreen, type SettingsEnv, type SettingsValues } from '../src/ui/screens/settings.ts';
import { fakeGl } from './support/fake-gl.ts';
import { programFor, runGround } from './support/gl-node.ts';
import { exportPlayer } from './support/player-drive.ts';
import { seedSave } from './support/seed-save.ts';
import { bootFromDisk } from './support/project.ts';

/** The shader's text run in Node for every fifth column and row (as tests/gl.test.ts does): a tenth of a frame, hit and miss across every tile. */
const nodePainter: GroundPainter = (input, state, frame) => { runGround(programFor(state.tuning), input, frame, 5, 2); };

const frameOf = (state = bootFromDisk().state) => {
  state.field.values.fill(0.6);
  state.time = 12.5;
  return state;
};

test('with the switch off the frame is the reference\'s, byte for byte, and no GPU view is ever made', () => {
  let made = 0;
  const ground = createGroundSwitch(() => false, () => { made++; return createGlTopDown(nodePainter); });
  const state = frameOf();
  const reference = createFrame(240, 160);
  drawTopDown(state, reference);
  const drawn = createFrame(240, 160);
  ground.view(state, drawn);
  assert.deepEqual(drawn.data, reference.data);
  assert.equal(made, 0);
  assert.equal(ground.status(), null);
  assert.equal(ground.report(), null);
});

test('with the switch on the GPU draws the ground within D-02, once made; turning it off returns the reference at once', () => {
  let on = true;
  let made = 0;
  const ground = createGroundSwitch(() => on, () => { made++; return createGlTopDown(nodePainter); });
  const state = frameOf();
  const reference = createFrame(240, 160);
  drawTopDown(state, reference);
  const gpu = createFrame(240, 160);
  gpu.data.fill(7);
  ground.view(state, gpu);
  ground.view(state, gpu);
  assert.equal(made, 1, 'the GPU view is made once');
  assert.equal(ground.report()!.renderer, 'gpu');
  assert.equal(ground.status(), null, 'nothing to say when the GPU drew it');
  const stats = compareFrames(reference, gpu, 5, 2);
  assert.ok(stats.within >= D02.share && stats.max <= D02.worst, `${(stats.within * 100).toFixed(2)}% within ${D02.near}, the largest difference ${stats.max}`);
  on = false;
  const off = createFrame(240, 160);
  ground.view(state, off);
  assert.deepEqual(off.data, reference.data);
  assert.equal(ground.status(), null);
});

test('a frame the shader refuses, no WebGL2, a lost context and a driver that refuses the shader each fall back to the reference and say why', () => {
  const state = frameOf();
  const reference = createFrame(240, 160);
  drawTopDown(state, reference);

  const marks = createGroundSwitch(() => true, () => createGlTopDown(nodePainter));
  const a = createFrame(240, 160);
  marks.view(state, a, { access: { cues: true, thinMist: false } });
  assert.match(marks.status() ?? '', /stage marks/i);
  marks.view(state, a);
  assert.equal(marks.status(), null, 'the next frame is the GPU\'s again');

  const none = createGroundSwitch(() => true, () => createGlTopDownFor({ getContext: () => null }));
  const b = createFrame(240, 160);
  none.view(state, b);
  assert.deepEqual(b.data, reference.data);
  assert.match(none.status() ?? '', /no WebGL2 context/);

  const stand = fakeGl();
  const lost = createGroundSwitch(() => true, () => createGlTopDown(createWebGlPainter(stand.gl)));
  stand.lose();
  const c = createFrame(240, 160);
  lost.view(state, c);
  assert.deepEqual(c.data, reference.data);
  assert.match(lost.status() ?? '', /lost/);

  const refusing = fakeGl();
  refusing.accept = false;
  const driver = createGroundSwitch(() => true, () => createGlTopDown(createWebGlPainter(refusing.gl)));
  const d = createFrame(240, 160);
  driver.view(state, d);
  driver.view(state, d);
  assert.deepEqual(d.data, reference.data);
  assert.match(driver.status() ?? '', /did not accept the vertex shader: ERROR: 0:12/);
  assert.equal(refusing.made.shaders, 1, 'a refusal is remembered; the driver is not asked again every frame');
});

test('the WebGL painter draws one triangle a frame, and a restored context starts again from nothing', () => {
  const state = frameOf();
  const stand = fakeGl();
  const paint = createWebGlPainter(stand.gl);
  const frame = createFrame(240, 160);
  const input = () => prepareTopDown(state, 240, 160, {});
  paint(input(), state, frame, {});
  paint(input(), state, frame, {});
  assert.deepEqual([stand.made.programs, stand.made.textures, stand.made.draws], [1, 4, 2], 'one program and four textures are made once and reused');
  stand.lose();
  assert.throws(() => paint(input(), state, frame, {}), GlUnavailable);
  stand.restore();
  paint(input(), state, frame, {});
  assert.deepEqual([stand.made.programs, stand.made.textures, stand.made.draws], [2, 8, 3], 'after a restore the program and the textures are made again');
});

test('a host draws a view with an override only when it names one; the registered drawing is untouched', () => {
  const mine = () => undefined;
  const set = createViewSet({}, { [TOPDOWN]: mine });
  assert.equal(set.slot(TOPDOWN).draw, mine);
  assert.equal(set.slot('chase').draw, drawingOf('chase').draw);
  assert.equal(createViewSet().slot(TOPDOWN).draw, drawTopDown);
  assert.equal(drawingOf(TOPDOWN).draw, drawTopDown);
});

const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: k => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

test('the GPU ground setting is off by default, is kept, and a damaged value is said and ignored', () => {
  const storage = memory();
  const store = createSettingsStore(() => storage, () => false);
  assert.equal(store.get().gpuGround, false);
  store.update({ gpuGround: true });
  assert.equal(createSettingsStore(() => storage, () => false).get().gpuGround, true);
  storage.data.set(STORAGE_KEY, JSON.stringify({ gpuGround: 'yes' }));
  const bad = createSettingsStore(() => storage, () => false);
  assert.equal(bad.get().gpuGround, false);
  assert.ok(bad.notes().some(n => n.includes("'gpuGround'")));
});

test('the Settings row toggles it and gives the reason in its detail only while it is on and the CPU is drawing', () => {
  let values: SettingsValues = { defaultView: 'topdown', fov: 66.8, turnSpeed: 1, headBob: false, fixedHorizon: false, reducedMotion: false, stageCues: false, volume: 1, muted: false, highContrast: false, prompt: true, groundDisplay: true, gpuGround: false, hintsSeen: [] };
  let why: string | null = 'This browser gave no WebGL2 context.';
  const env: SettingsEnv = { values: () => values, change: p => { values = { ...values, ...p }; }, languages: ['en'], language: () => 'en', chooseLanguage: () => undefined, gpuStatus: () => why };
  const stack = openMenu(createSettingsScreen(env));
  const row = () => topScreen(stack)!.items.find(i => i.label.startsWith('GPU ground'))!;
  assert.equal(row().label, 'GPU ground: off');
  assert.equal(row().detail, 'Top-down ground drawn with WebGL2', 'off: no reason, the plain detail');
  row().onConfirm();
  assert.equal(row().label, 'GPU ground: on');
  assert.equal(row().detail, 'Drawn without the GPU now: This browser gave no WebGL2 context.');
  why = null;
  assert.equal(row().detail, 'Top-down ground drawn with WebGL2');
  row().onAdjust!(-1);
  assert.equal(row().label, 'GPU ground: off');
  stepMenu(stack, NO_MENU_INPUT, 1 / 60);
});

test('the exported player draws the same picture with the setting on in a browser that cannot compile the shader, and keeps the setting', async () => {
  const player = exportPlayer();
  try {
    const hashes: number[] = [];
    for (const gpuGround of [false, true]) {
      const storage = new Map<string, string>();
      seedSave(storage, s => { s.view = 'topdown'; });
      player.settings(storage, { gpuGround, hintsSeen: ['move', 'interact', 'menu', 'view'] });
      hashes.push(await player.boot({ storage }, page => {
        page.start.dispatch('click', {});
        page.run(8);
        return page.canvas.drawn.at(-1)!.hash;
      }));
    }
    assert.equal(hashes[0], hashes[1], 'the stand-in page gives a context that refuses the shader, so the CPU view drew both pictures');
  } finally {
    player.cleanup();
  }
});
