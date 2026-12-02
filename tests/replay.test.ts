import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { withBuiltinMath } from '../src/core/trig.ts';
import { CHECKPOINT_EVERY, ReplayError, digest, newGame as makeGame, record, replay as playBack, replayDigest, restart, stepCount, type Recording } from '../src/sim/replay.ts';
import { IDLE } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { gameFile, generatedStarter, readProject } from './support/project.ts';

const load = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));
const project = (): Project => readProject().stored as Project;
const maps = () => readProject().maps;
const newGame = (p: Project) => makeGame(p, maps());
const replay = (p: Project, r: Recording) => playBack(p, r, maps());
const committed = (): Recording => load(gameFile('recordings/walk.json'));

test('the committed recording replays to its stored digest', () => {
  const recording = committed();
  const result = replay(project(), recording);
  assert.equal(result.digest, recording.digest);
  assert.ok(stepCount(recording) > 0);
  assert.ok(result.state.player.x !== newGame(project()).player.x, 'the session moved the player');
  assert.equal(result.state.view, 'topdown', 'the session switched view twice (format 1: top-down, first person, top-down)');
});

test('final-only replay retains the stored digest and validates both legacy and current recordings', () => {
  const { stored, maps: world } = readProject();
  const project = stored as Project;
  for (const file of ['recordings/walk.json', 'recordings/playthrough.json']) {
    const recording = load<Recording>(gameFile(file));
    assert.equal(replayDigest(project, recording, world), recording.digest, file);
    assert.throws(() => replayDigest(project, { ...recording, project: 'another-project' }, world), ReplayError);
  }
});

test('two replays give equal digests at every hundredth step', () => {
  const a = replay(project(), committed());
  const b = replay(project(), committed());
  assert.equal(a.checkpoints.length, Math.floor(stepCount(committed()) / CHECKPOINT_EVERY));
  assert.ok(a.checkpoints.length >= 3);
  assert.deepEqual(a.checkpoints, b.checkpoints);
  assert.equal(new Set(a.checkpoints).size, a.checkpoints.length, 'checkpoints differ because the state changes');
});

test('a replayed checkpoint matches a live session stepped by hand', () => {
  const recording = committed();
  const live = newGame(project());
  let n = 0;
  const seen: string[] = [];
  // The committed recording is format 1: made with the engine's own maths and the shorter digest, and its toggle is the old flip between top-down and first person, applied by hand here.
  withBuiltinMath(() => {
    for (const [count, axisX, axisY, turn, toggle] of recording.runs) {
      for (let k = 0; k < count; k++) {
        step(live, { axisX, axisY, turn, toggleView: false, ...(toggle === 1 ? { setView: live.view === 'topdown' ? 'firstperson' : 'topdown' } : {}) }, 1 / 60);
        if (++n % CHECKPOINT_EVERY === 0) seen.push(digest(live, recording.format));
      }
    }
  });
  assert.deepEqual(seen, replay(project(), recording).checkpoints);
});

test('recording a live game and replaying it agree, and negative zero is made exact', () => {
  const p = project();
  const recorder = record(p, newGame(p));
  for (let i = 0; i < 50; i++) recorder.step({ ...IDLE, axisX: -0, axisY: 1 });
  recorder.step({ ...IDLE, toggleView: true });
  for (let i = 0; i < 50; i++) recorder.step({ ...IDLE, turn: -1, axisY: -1 });
  const recording = recorder.stop();
  assert.deepEqual(recording.runs.map(r => r[0]), [50, 1, 50], 'equal intents are one run');
  assert.equal(replay(p, JSON.parse(JSON.stringify(recording))).digest, recording.digest);
  assert.throws(() => recorder.step(IDLE), ReplayError);
});

test('the digest sees the player, the view, the field and the lit beacons', () => {
  const p = project();
  const base = newGame(p);
  const same = newGame(p);
  assert.equal(digest(base), digest(same));
  const changes: ((s: ReturnType<typeof newGame>) => void)[] = [
    s => (s.player.x += 0.01),
    s => (s.view = 'firstperson'),
    s => (s.field.values[7] = 0.5),
    s => s.litBeacons.add(3),
    s => (s.time += 1),
  ];
  for (const change of changes) {
    const s = newGame(p);
    change(s);
    assert.notEqual(digest(s), digest(base));
  }
});

test('restart puts a played game back to the start', () => {
  const p = project();
  const s = newGame(p);
  for (let i = 0; i < 90; i++) step(s, { ...IDLE, axisX: 1 }, 1 / 60);
  step(s, { ...IDLE, toggleView: true }, 1 / 60);
  restart(s, p);
  assert.equal(digest(s), digest(newGame(p)));
  assert.equal(s.events.length, 0);
  assert.throws(() => record(p, Object.assign(newGame(p), { time: 1 })), ReplayError);
});

test('a recording that does not fit the project or its own format is refused loudly', () => {
  const p = project();
  assert.throws(() => replay(p, { ...committed(), project: 'other' }), /project 'other'/);
  assert.throws(() => replay(p, { ...committed(), map: 'elsewhere' }), /map 'elsewhere'.*'meadow'/);
  assert.throws(() => replay(p, { project: 'starter', runs: [], digest: 'x', format: 1 }), /seed/);
  const broken = { ...committed(), format: 9, runs: [[0, 0, 0, 0, 0], [1, 0, 0, 0, 2], 'x'] } as unknown as Recording;
  assert.throws(() => replay(p, broken), (e: Error) => /format/.test(e.message) && /runs\[0\]/.test(e.message) && /runs\[1\]/.test(e.message) && /runs\[2\]/.test(e.message));
  const invalid = { ...p, format: 99 };
  assert.throws(() => newGame(invalid), ReplayError);
});

test('a changed step is caught by the stored digest', () => {
  const recording = committed();
  const tampered: Recording = { ...recording, runs: recording.runs.map((r, i) => (i === 0 ? [r[0] - 1, r[1], r[2], r[3], r[4]] as const : r)) };
  assert.notEqual(replay(project(), tampered).digest, recording.digest);
});

test('an authored project records its start map, a generated one its seed, and both replay', () => {
  const authored = project();
  const a = record(authored, newGame(authored));
  for (let i = 0; i < 30; i++) a.step({ ...IDLE, axisX: 1 });
  const recordedA = a.stop();
  assert.equal(recordedA.map, 'meadow');
  assert.equal('seed' in recordedA, false);
  assert.equal(replay(authored, JSON.parse(JSON.stringify(recordedA))).digest, recordedA.digest);

  const generated = generatedStarter() as unknown as Project;
  const g = record(generated, makeGame(generated));
  for (let i = 0; i < 30; i++) g.step({ ...IDLE, axisX: 1 });
  const recordedG = g.stop();
  assert.equal(recordedG.seed, 20261124);
  assert.equal('map' in recordedG, false);
  assert.equal(playBack(generated, recordedG).digest, recordedG.digest);
  assert.throws(() => playBack(generated, { ...recordedG, seed: 1 }), /seed 1/);
});

test('an authored project cannot be played without the map files it lists', () => {
  assert.throws(() => makeGame(project()), /maps\/meadow\.json was not supplied/);
});
