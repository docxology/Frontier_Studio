// The comparison scenes of src/gl/compare.ts, which tools/gl-compare.html runs on a real GPU, run here on the shader's text in Node:
// every scene must be drawable by the shader or must fall back with a reason, and must meet D-02 either way.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { D02, compareScenes, compareFrames, differenceFrame, meetsD02, runScene } from '../src/gl/compare.ts';
import { createGlTopDown } from '../src/gl/topdown.ts';
import { createFrame } from '../src/render/frame.ts';
import { programFor, runGround } from './support/gl-node.ts';
import { bootFromDisk } from './support/project.ts';

const stride = 5;
const offset = 2;

test('every comparison scene meets D-02 on the shader run in Node, or falls back to the reference and says why', () => {
  const boot = () => bootFromDisk().state;
  const gpu = createGlTopDown((input, state, frame) => { runGround(programFor(state.tuning), input, frame, stride, offset); });
  const ids = new Set<string>();
  let fellBack = 0;
  for (const scene of compareScenes()) {
    assert.ok(!ids.has(scene.id), `${scene.id} is listed twice`);
    ids.add(scene.id);
    assert.ok(scene.label.length > 10 && scene.why.length > 10, `${scene.id} says what it shows and where to look`);
    const r = runScene(scene, boot, gpu, stride, offset);
    assert.ok(r.report !== null);
    assert.ok(r.meets, `${scene.id}: ${(r.stats.within * 100).toFixed(2)}% within ${D02.near}, the largest difference ${r.stats.max} at ${JSON.stringify(r.stats.at)}`);
    if (r.report.renderer === 'software') {
      fellBack++;
      assert.ok(r.report.reasons.length > 0, `${scene.id}: a fallback names its reason`);
      assert.equal(compareFrames(r.reference, r.drawn).max, 0, `${scene.id}: the fallback frame is the reference's`);
    }
  }
  assert.equal(fellBack, 1, 'only the stage marks scene is drawn by the reference');
  assert.ok(ids.has('stage-marks') && ids.has('dither') && ids.has('corner-se') && ids.has('level-070'));
});

test('the measure refuses what D-02 refuses', () => {
  const a = createFrame(10, 10);
  const b = createFrame(10, 10);
  assert.ok(meetsD02(compareFrames(a, b)));
  b.data[0] = 3; // one pixel of a hundred off by 3: 99% within, below the 99.5% bar
  assert.equal(meetsD02(compareFrames(a, b)), false);
  const c = createFrame(1000, 1);
  const d = createFrame(1000, 1);
  d.data[0] = 2; // within the near limit: still equal as far as D-02 goes
  assert.ok(meetsD02(compareFrames(c, d)));
  d.data[4] = 3; // one pixel in a thousand beyond near but within the worst: 99.9% within
  assert.ok(meetsD02(compareFrames(c, d)));
  d.data[8] = 17; // beyond the worst limit
  assert.equal(meetsD02(compareFrames(c, d)), false);
  assert.throws(() => compareFrames(a, c), /not the same size/);
  const diff = differenceFrame(a, b, 16);
  assert.equal(diff.data[0], 48);
  assert.equal(diff.data[4], 0);
});
