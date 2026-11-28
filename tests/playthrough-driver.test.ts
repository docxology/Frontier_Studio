// The scripted player (tools/playthrough/): its path search follows a warp to a tile of the same map, and a challenge goal
// trains in the encounter zone it is given.

import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error plain JavaScript tool module without declarations
import { Driver } from '../tools/playthrough/driver.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { challenge } from '../tools/playthrough/goals.mjs';
import { zoneAt } from '../src/world/encounters.ts';
import { readProject } from './support/project.ts';

const { stored, maps } = readProject();

/** A driver on the starter's meadow with a wall down column 20 and a warp that carries the player across it. */
function walled(view: 'topdown' | 'firstperson' = 'topdown'): any {
  const d = new Driver(stored, maps, { view, maxSteps: 20000 });
  const map = d.state.map;
  const collision = new Uint8Array(map.width * map.height);
  for (let y = 0; y < map.height; y++) collision[y * map.width + 20] = 1;
  Object.assign(map, { collision, warps: [{ x: 18, y: 18, to: { map: 'meadow', x: 22, y: 18, facing: 'east' } }] });
  return d;
}

test('the search follows a warp to a tile of the same map, and finds no way when there is none', () => {
  const d = walled();
  for (const [x, y] of [[10, 18], [18, 18], [22, 18], [25, 18]]) assert.ok(d.open(x, y, x, y), `(${x}, ${y}) is open ground`);
  const path = d.search(10, 18, [25, 18], { sight: false });
  assert.ok(path, 'there is a way across the wall');
  const at = path.findIndex(([x, y]: number[]) => x === 18 && y === 18);
  assert.ok(at > 0, 'it steps onto the warp tile');
  assert.deepEqual(path[at + 1], [22, 18], 'and goes on from where the warp leads');
  assert.deepEqual(path.at(-1), [25, 18]);
  const gap = (i: number): number => Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1]);
  assert.deepEqual(path.map((_: unknown, i: number) => i).filter((i: number) => i > 0 && gap(i) !== 1), [at + 1], 'the warp is the only step to a tile that is not a neighbour');
  d.state.map.warps = [];
  assert.equal(d.search(10, 18, [25, 18], { sight: false }), null, 'without the warp the wall is a wall');
});

test('walking a planned path through a same-map warp ends on the far side, in every view', () => {
  for (const view of ['topdown', 'firstperson'] as const) {
    const d = walled(view);
    for (let i = 0; i < 3000 && !d.at(25, 18); i++) d.walkTo([25, 18], { sight: false });
    assert.ok(d.at(25, 18), `${view}: the player stands on (25, 18), at ${d.anchor()} after ${d.steps} steps`);
    assert.equal(d.map, 'meadow');
  }
});

test('a challenge trains in the encounter zone it is given', () => {
  const d = new Driver(stored, maps, { maxSteps: 60000 });
  const map = d.state.map;
  const zones = [...new Set(Array.from(map.encounters as Uint8Array).filter(z => z > 0))] as number[];
  const reachable = (z: number): boolean => d.search(...d.anchor(), (x: number, y: number) => zoneAt(map, x, y) === z && d.open(x, y, x, y), { zone: true, sight: false }) !== null;
  const nearest = (z: number | null): number => {
    const path = d.search(...d.anchor(), (x: number, y: number) => (z === null ? zoneAt(map, x, y) > 0 : zoneAt(map, x, y) === z) && d.open(x, y, x, y), { zone: true, sight: false });
    return path ? path.length : Infinity;
  };
  const target = zones.filter(reachable).sort((a, b) => nearest(b) - nearest(a))[0]!;
  assert.ok(nearest(target) > nearest(null), 'the zone asked for is not the nearest patch of grass');
  const goal = challenge('meadow', 'tarn-angler', { maps }, 99, target);
  let inZone = false;
  for (let i = 0; i < 20000 && !inZone; i++) {
    if (d.state.battle !== null) d.handleBattle();
    else if (d.state.progress.runner.script !== null) d.handleScript();
    else goal.act(d);
    const [x, y] = d.anchor();
    inZone = zoneAt(map, x, y) === target && d.atRest();
  }
  assert.ok(inZone, `the player reached a tile of zone ${target}`);
  const [x, y] = d.anchor();
  assert.equal(zoneAt(map, x, y), target);
});
