// Stored frames catch what property tests cannot: a wall in the wrong place, a changed texture, a moved reveal curve.
// Re-record on purpose with `node tools/golden.mjs --record`.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GOLDEN_DIR, decodePng, digest, readDigests, scenes } from './golden/scenes.ts';

const stored = readDigests();

for (const scene of scenes()) {
  test(`golden frame ${scene.name}`, () => {
    const want = stored[scene.name];
    assert.ok(want, `${scene.name}: no stored digest; record with: node tools/golden.mjs --record`);
    const got = digest(scene.render());
    assert.equal(got, want, `${scene.name}: the frame changed. If intended, re-record with: node tools/golden.mjs --record`);
    const png = decodePng(readFileSync(new URL(`${scene.name}.png`, GOLDEN_DIR)));
    assert.equal(digest(png), want, `${scene.name}.png does not match its digest; re-record`);
  });
}

test('golden frames: every stored digest belongs to a scene', () => {
  const names = new Set(scenes().map(s => s.name));
  assert.deepEqual(Object.keys(stored).filter(n => !names.has(n)), []);
  assert.equal(names.size, 30);
});
