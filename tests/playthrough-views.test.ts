// The scripted player plays in any of the three views: a plan of two goals on a skeleton is played from above, in
// chase and in first person, each recording replays to its digest in the view it was played in, and a view that is
// not one of the three is refused with a sentence naming them.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { replay, stepCount } from '../src/sim/replay.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { VIEWS, playGame, playthrough } from '../tools/playthrough/index.mjs';
import { readProjectDir } from '../tools/project.mjs';
import { skeletonDir } from './support/project.ts';

const { stored, maps } = readProjectDir(skeletonDir('blank'));
const project = stored as Project;
const field = maps.field as { layers: { objects: string[] } };

/** The tile of the first beacon in the skeleton's one map. */
function beaconTile(): [number, number] {
  const kinds = (stored as { tilesets: { kinds: { key: string }[] }[] }).tilesets[0]!.kinds;
  const beacon = kinds.findIndex(k => k.key === 'beacon');
  for (const [y, row] of field.layers.objects.entries()) {
    let x = 0;
    for (const run of row.split(' ')) {
      const [value, count = '1'] = run.split('x');
      if (Number(value) === beacon) return [x, y];
      x += Number(count);
    }
  }
  throw new Error('the skeleton has no beacon');
}

const plan = {
  recordings: { topdown: 'a.json', chase: 'b.json', firstperson: 'c.json' },
  goals: ({ go }: { go: (map: string, tile: [number, number]) => unknown }) => [go('field', beaconTile())],
};

test('the three views are the views a playthrough can be made in', () => {
  assert.deepEqual(VIEWS, ['topdown', 'chase', 'firstperson']);
});

for (const view of ['topdown', 'chase', 'firstperson'] as const) {
  test(`a plan is played in ${view}, ends on the beacon in that view, and its recording replays to its digest`, () => {
    const { recording, state } = playGame(stored, maps, plan, { view });
    assert.equal(state.view, view);
    assert.equal(state.litBeacons.size, 1, 'the beacon is lit');
    const result = replay(project, recording, maps);
    assert.equal(result.digest, recording.digest);
    assert.equal(result.state.view, view);
    assert.ok(stepCount(recording) > 20);
  });
}

test('chase and first person walk the same way: the same goal takes the same number of steps', () => {
  const chase = playGame(stored, maps, plan, { view: 'chase' });
  const ground = playGame(stored, maps, plan, { view: 'firstperson' });
  assert.equal(stepCount(chase.recording), stepCount(ground.recording));
  assert.notEqual(chase.recording.digest, ground.recording.digest, 'the view is part of the digest');
});

test('a view that is not one of the three is refused, naming them', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'frontier-views-'));
  try {
    const { cpSync } = await import('node:fs');
    cpSync(skeletonDir('blank'), dir, { recursive: true });
    writeFileSync(join(dir, 'playthrough.mjs'), `export const recordings = { topdown: 'a.json' };\nexport const goals = () => [];\n`);
    await assert.rejects(() => playthrough(dir, { views: ['sideways'], check: true }), /a view is topdown, chase or firstperson, not 'sideways'/);
    await assert.rejects(() => playthrough(dir, { views: ['chase'], check: true }), /records no chase playthrough; it lists topdown/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
