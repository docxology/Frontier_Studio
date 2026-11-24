import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { SaveError, loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { bloom } from '../src/world/exploration.ts';
import { generateSampleWorld } from '../src/world/generate.ts';

const starter = (): unknown => JSON.parse(readFileSync(new URL('../projects/starter/project.json', import.meta.url), 'utf8'));

function played(): { project: Project; state: GameState } {
  const { project, state } = bootProject(starter());
  for (let i = 0; i < 240; i++) step(state, { ...IDLE, axisX: 1, axisY: i % 50 < 25 ? 0.5 : -0.3, toggleView: i === 100 }, 1 / 60);
  bloom(state.field, 20.5, 20.5, 6, 0.8);
  state.litBeacons.add(7);
  state.litBeacons.add(123);
  return { project, state };
}

test('a played state saves, survives JSON, and loads back', () => {
  const { project, state } = played();
  const wire = JSON.parse(JSON.stringify(saveGame(state, project)));
  const back = loadGame(wire, project, generateSampleWorld(project.world));
  assert.deepEqual(back.player, state.player);
  assert.equal(back.view, state.view);
  assert.equal(back.time, state.time);
  assert.deepEqual([...back.litBeacons].sort((a, b) => a - b), [...state.litBeacons].sort((a, b) => a - b));
  assert.deepEqual(back.events, []);
  assert.equal(back.field.values.length, state.field.values.length);
  assert.ok(Math.max(...state.field.values) > 0.9, 'the test state has real progress');
  let worst = 0;
  state.field.values.forEach((v, i) => (worst = Math.max(worst, Math.abs(v - back.field.values[i]!))));
  assert.ok(worst <= 1 / 255, `field error ${worst} is within one part in 255`);
});

test('a loaded game keeps playing', () => {
  const { project, state } = played();
  const back = loadGame(saveGame(state, project), project, generateSampleWorld(project.world));
  step(back, { ...IDLE, axisX: 1 }, 1 / 60);
  assert.ok(back.time > state.time);
});

test('a save for another project or world size is refused with a message naming it', () => {
  const { project, state } = played();
  const data = saveGame(state, project);
  const map = generateSampleWorld(project.world);
  assert.throws(() => loadGame({ ...data, projectId: 'other' }, project, map), (e: unknown) => {
    assert.ok(e instanceof SaveError);
    assert.match(e.message, /project 'other'.*project 'starter'|project 'other'/);
    assert.ok(e.message.includes(project.id));
    return true;
  });
  assert.throws(() => loadGame({ ...data, width: data.width + 1 }, project, map), /world of \d+ by \d+ tiles, but this world is/);
  assert.throws(() => loadGame({ ...data, format: 99 }, project, map), /format 99/);
});

test('malformed saves are refused, not repaired', () => {
  const { project, state } = played();
  const data = saveGame(state, project);
  const map = generateSampleWorld(project.world);
  assert.throws(() => loadGame(null, project, map), SaveError);
  assert.throws(() => loadGame({ ...data, field: 'AAAA' }, project, map), /field holds 3 tiles/);
  assert.throws(() => loadGame({ ...data, field: '!!!' }, project, map), /base64/);
  assert.throws(() => loadGame({ ...data, view: 'sideways' }, project, map), /view/);
  assert.throws(() => loadGame({ ...data, litBeacons: [-1] }, project, map), /litBeacons/);
  assert.throws(() => loadGame({ ...data, player: { x: 1e6, y: 0, angle: 0 } }, project, map), /outside the world/);
});
