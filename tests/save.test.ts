import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { SaveError, loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { bloom } from '../src/world/exploration.ts';
import { bootFromDisk } from './support/project.ts';

function played(): { project: Project; state: GameState } {
  const { project, state } = bootFromDisk();
  for (let i = 0; i < 240; i++) step(state, { ...IDLE, axisX: 1, axisY: i % 50 < 25 ? 0.5 : -0.3, toggleView: i === 100 }, 1 / 60);
  bloom(state.field, 20.5, 20.5, 6, 0.8);
  state.litBeacons.add(7);
  state.litBeacons.add(123);
  return { project, state };
}

test('a played state saves, survives JSON, and loads back', () => {
  const { project, state } = played();
  const wire = JSON.parse(JSON.stringify(saveGame(state, project)));
  const back = loadGame(wire, project, state.map);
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
  const back = loadGame(saveGame(state, project), project, state.map);
  step(back, { ...IDLE, axisX: 1 }, 1 / 60);
  assert.ok(back.time > state.time);
});

test('a save for another project or world size is refused with a message naming it', () => {
  const { project, state } = played();
  const data = saveGame(state, project);
  const map = state.map;
  assert.throws(() => loadGame({ ...data, projectId: 'other' }, project, map), (e: unknown) => {
    assert.ok(e instanceof SaveError);
    assert.match(e.message, /project 'other'.*project 'starter'|project 'other'/);
    assert.ok(e.message.includes(project.id));
    return true;
  });
  assert.throws(() => loadGame({ ...data, width: data.width + 1 }, project, map), /world of \d+ by \d+ tiles, but this world is/);
  assert.throws(() => loadGame({ ...data, format: 99 }, project, map), /format 99/);
});

test('a save whose party, storage or knowledge names a species or move the project no longer has is refused', () => {
  const { project, state } = played();
  const data = saveGame(state, project);
  const map = state.map;
  const ghost = { species: 'ghost-species', level: 5, experience: 0, vigor: 10, moves: [{ id: 'no-such-move', uses: 3 }], variation: { vigor: 0, force: 0, guard: 0, pace: 0 } };
  for (const name of ['party', 'storage']) {
    const saved = name === 'party' ? { ...data, party: [ghost] } : { ...data, storage: [ghost] };
    assert.throws(() => loadGame(saved, project, map), (e: unknown) => {
      assert.ok(e instanceof SaveError);
      assert.match(e.message, new RegExp(`${name}\\[0\\] is a 'ghost-species', which this project does not have`));
      assert.match(e.message, new RegExp(`${name}\\[0\\] knows 'no-such-move', which this project does not have`));
      return true;
    }, name);
  }
  assert.throws(() => loadGame({ ...data, knowledge: { 'ghost-species': { level: 'seen', value: 0.5 } } }, project, map), /knowledge names 'ghost-species', which this project does not have/);
  // A species the project had when the save was written and has since removed: the save is unreadable, not a crash later.
  const species = project.species[0]!;
  const move = project.moves[0]!;
  const before = { species: species.id, level: 3, experience: 0, vigor: 10, moves: [{ id: move.id, uses: 1 }], variation: { vigor: 0, force: 0, guard: 0, pace: 0 } };
  const removed = { ...project, species: project.species.filter(s => s.id !== species.id) };
  assert.throws(() => loadGame({ ...data, party: [before] }, removed, map), new RegExp(`party\\[0\\] is a '${species.id}', which this project does not have`));
});

test('a save naming a species or move after an Object.prototype property is refused, not found on the prototype', () => {
  const { project, state } = played();
  const data = saveGame(state, project);
  const map = state.map;
  for (const key of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const creature = { species: key, level: 5, experience: 0, vigor: 10, moves: [{ id: key, uses: 3 }], variation: { vigor: 0, force: 0, guard: 0, pace: 0 } };
    assert.throws(() => loadGame({ ...data, party: [creature] }, project, map), (e: unknown) => {
      assert.ok(e instanceof SaveError);
      assert.match(e.message, new RegExp(`party\\[0\\] is a '${key}', which this project does not have`));
      assert.match(e.message, new RegExp(`party\\[0\\] knows '${key}', which this project does not have`));
      return true;
    }, key);
    assert.throws(() => loadGame({ ...data, storage: [creature] }, project, map), /which this project does not have/, `storage ${key}`);
    assert.throws(() => loadGame({ ...data, knowledge: { [key]: { level: 'seen', value: 0.5 } } }, project, map), new RegExp(`knowledge names '${key}', which this project does not have`), `knowledge ${key}`);
  }
});

test('malformed saves are refused, not repaired', () => {
  const { project, state } = played();
  const data = saveGame(state, project);
  const map = state.map;
  assert.throws(() => loadGame(null, project, map), SaveError);
  assert.throws(() => loadGame({ ...data, field: 'AAAA' }, project, map), /field holds 3 tiles/);
  assert.throws(() => loadGame({ ...data, field: '!!!' }, project, map), /base64/);
  assert.throws(() => loadGame({ ...data, view: 'sideways' }, project, map), /view/);
  assert.throws(() => loadGame({ ...data, litBeacons: [-1] }, project, map), /litBeacons/);
  assert.throws(() => loadGame({ ...data, player: { x: 1e6, y: 0, angle: 0 } }, project, map), /outside the world/);
});
