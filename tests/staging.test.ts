// X-12: staged moments in a script. `walk-to`, `fade` and `look-at` are steps whose results are state (an entity's place, the
// fade level, the point the camera looks at), so a recording replays them in every view, a save resumes them mid-way, and a
// game that stages nothing digests, saves and draws as it did. `face` and `wait` were steps already and are exercised here
// with them.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Project, validateProject } from '../src/content/project.ts';
import { drawChase } from '../src/render/chase.ts';
import { cameraOrigin } from '../src/render/camera.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { fadeFrame, lookedFrom } from '../src/render/staging.ts';
import { type Recording, REPLAY_DT, digest, newGame, record, replay } from '../src/sim/replay.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState, type ViewMode } from '../src/sim/state.ts';
import { fadeOf } from '../src/sim/staging.ts';
import { step } from '../src/sim/step.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { readProject } from './support/project.ts';

const disk = readProject();
const KEEPER = 'keeper'; // a person of the starter's meadow, standing at (9, 8)
const base = disk.stored as Project;
const withScene = (steps: unknown[], extra: Record<string, unknown> = {}): Project => ({ ...structuredClone(base), ...extra, events: [...(base.events ?? []), { id: 'staged', trigger: { kind: 'start' }, steps }] }) as Project;
const problems = (project: Project): string[] => validateProject(project, generatorNames(), disk.maps).map(p => `${p.path}: ${p.message}`);
const entity = (state: GameState, id: string) => state.entities.find(e => e.id === id)!;
const play = (state: GameState, seconds: number): void => { for (let i = 0; i < Math.round(seconds / REPLAY_DT); i++) step(state, IDLE, REPLAY_DT); };
const shot = (draw: (s: GameState, f: Frame) => void, state: GameState, size = 48): Uint8ClampedArray => { const f = createFrame(size, size); draw(state, f); return f.data; };

const SCENE = [
  { do: 'look-at', entity: KEEPER },
  { do: 'face', entity: KEEPER, facing: 'east' },
  { do: 'fade', to: 'black', seconds: 0.5 },
  { do: 'wait', seconds: 0.25 },
  { do: 'walk-to', entity: KEEPER, x: 12, y: 8, speed: 3 },
  { do: 'fade', to: 'clear', seconds: 0.5 },
  { do: 'look-at' },
];

test('the three steps are checked: their fields, their ranges and the entity they name', () => {
  assert.deepEqual(problems(withScene(SCENE)), []);
  const one = (step: unknown): string[] => problems(withScene([step]));
  assert.deepEqual(one({ do: 'walk-to', entity: KEEPER, x: 3, y: 3 }), []);
  assert.ok(one({ do: 'walk-to', entity: 'nobody', x: 3, y: 3 }).some(p => /no entity with the id 'nobody'/.test(p)));
  assert.ok(one({ do: 'walk-to', entity: KEEPER, x: 3, y: 3, speed: 50 }).some(p => /^events\[\d+\]\.steps\[0\]\.speed: a speed in tiles a second/.test(p)));
  assert.ok(one({ do: 'walk-to', entity: KEEPER, x: 300, y: 3 }).some(p => /\.x: a tile column/.test(p)));
  assert.ok(one({ do: 'fade', to: 'red', seconds: 1 }).some(p => /\.to: 'black' or 'clear'/.test(p)));
  assert.ok(one({ do: 'fade', to: 'black', seconds: 99 }).some(p => /\.seconds: a number of seconds from 0 to 20/.test(p)));
  assert.deepEqual(one({ do: 'look-at', x: 4, y: 5 }), []);
  assert.deepEqual(one({ do: 'look-at' }), []);
  assert.ok(one({ do: 'look-at', entity: KEEPER, x: 4 }).some(p => /needs an entity or a tile, not both/.test(p)));
  assert.ok(one({ do: 'look-at', x: 4 }).some(p => /\.y: a tile row/.test(p)));
  assert.ok(one({ do: 'look-at', entity: 'nobody' }).some(p => /no entity with the id/.test(p)));
  assert.ok(one({ do: 'fade', to: 'black', seconds: 1, extra: 1 }).some(p => /not a field of a 'fade' step/.test(p)));
});

test('walk-to walks an entity in a straight line at its speed, turns it toward the tile, waits, and lands on the tile', () => {
  const state = newGame(withScene([{ do: 'walk-to', entity: KEEPER, x: 12, y: 8, speed: 3 }, { do: 'set', flag: 'arrived' }], { flags: [...(base.flags ?? []), { id: 'arrived', kind: 'flag' }] }), disk.maps);
  const start = { x: entity(state, KEEPER).x, y: entity(state, KEEPER).y };
  assert.deepEqual(start, { x: 9.5, y: 8.5 });
  play(state, 0.5);
  const e = entity(state, KEEPER);
  assert.ok(Math.abs(e.x - (start.x + 1.5)) < 1e-6 && e.y === 8.5, `halfway after half a second at 3 tiles a second: ${e.x}`);
  assert.equal(e.facing, 0, 'facing east, the way it walks');
  assert.equal(state.progress.runner.waiting, 'walk');
  assert.equal(state.progress.flags.arrived, 0, 'the script has not gone on');
  play(state, 0.6);
  assert.deepEqual([entity(state, KEEPER).x, entity(state, KEEPER).y], [12.5, 8.5], 'exactly on the middle of the tile');
  assert.equal(state.progress.flags.arrived, 1);
  assert.equal(state.progress.runner.script, null);
});

test('walk-to turns toward the tile on a diagonal and a person already there passes at once', () => {
  const state = newGame(withScene([{ do: 'walk-to', entity: KEEPER, x: 9, y: 8 }, { do: 'walk-to', entity: KEEPER, x: 11, y: 10 }]), disk.maps);
  assert.equal(state.progress.runner.waiting, 'walk', 'the first step, being where it is, was passed');
  play(state, 0.1);
  assert.ok(Math.abs(entity(state, KEEPER).facing - Math.PI / 4) < 1e-9, 'a quarter turn from east to south is half of that');
  play(state, 2);
  assert.deepEqual([entity(state, KEEPER).x, entity(state, KEEPER).y], [11.5, 10.5]);
});

test('fade closes the picture linearly, waits, lands exactly, and leaves nothing behind once clear', () => {
  const state = newGame(withScene([{ do: 'fade', to: 'black', seconds: 1 }, { do: 'wait', seconds: 1 }, { do: 'fade', to: 'clear', seconds: 0.5 }]), disk.maps);
  assert.equal(state.staging, undefined, 'nothing is staged until a step runs');
  play(state, 0.5);
  assert.ok(Math.abs(fadeOf(state) - 0.5) < 1e-6, `half way after half the time: ${fadeOf(state)}`);
  play(state, 0.51);
  assert.equal(fadeOf(state), 1);
  play(state, 0.9);
  assert.equal(fadeOf(state), 1, 'a black picture stays black while the script waits');
  play(state, 0.3);
  assert.ok(fadeOf(state) < 1 && fadeOf(state) > 0);
  play(state, 0.3);
  assert.equal(state.staging, undefined, 'clear is the absence of staging');
  const instant = newGame(withScene([{ do: 'fade', to: 'black', seconds: 0 }]), disk.maps);
  assert.equal(fadeOf(instant), 1, 'no time means at once, and nothing is waited for');
  assert.equal(instant.progress.runner.script, null);
});

test('look-at points the camera at an entity, a tile, or back at the player, and does not wait', () => {
  const state = newGame(withScene([{ do: 'look-at', entity: KEEPER }, { do: 'wait', seconds: 1 }, { do: 'look-at', x: 3, y: 4 }, { do: 'wait', seconds: 1 }, { do: 'look-at' }]), disk.maps);
  assert.deepEqual(state.staging, { look: { x: 9.5, y: 8.5 } });
  play(state, 1.1);
  assert.deepEqual(state.staging, { look: { x: 3.5, y: 4.5 } });
  play(state, 1.1);
  assert.equal(state.staging, undefined);
});

test('a script is busy while it stages: the player does not walk', () => {
  const state = newGame(withScene([{ do: 'fade', to: 'black', seconds: 1 }]), disk.maps);
  const before = { x: state.player.x, y: state.player.y };
  for (let i = 0; i < 30; i++) step(state, { ...IDLE, axisY: -1 }, REPLAY_DT);
  assert.deepEqual({ x: state.player.x, y: state.player.y }, before);
});

test('a game that stages nothing draws, digests and saves as it did', () => {
  const state = newGame(base, disk.maps);
  assert.equal(state.staging, undefined);
  assert.equal('staging' in saveGame(state, base), false);
  assert.equal(digest(state), digest(newGame(base, disk.maps)));
  const topdown = shot(drawTopDown, state);
  fadeFrame(createFrame(2, 2), state);
  assert.deepEqual(shot(drawTopDown, state), topdown);
  assert.equal(lookedFrom(state), state, 'the very same state goes to a ground view');
});

test('the views honour the fade: all three darken to black and back', () => {
  const state = newGame(base, disk.maps);
  const views: [string, (s: GameState, f: Frame) => void][] = [['top-down', drawTopDown], ['chase', drawChase], ['first person', drawFirstPerson]];
  for (const [name, draw] of views) {
    state.staging = undefined as never;
    delete state.staging;
    const clear = shot(draw, state);
    state.staging = { fade: 0.5 };
    const half = shot(draw, state);
    state.staging = { fade: 1 };
    const black = shot(draw, state);
    delete state.staging;
    assert.ok(black.every((v, i) => i % 4 === 3 || v === 0), `${name}: black at 1`);
    assert.ok(half.some((v, i) => i % 4 !== 3 && v > 0), `${name}: not black at one half`);
    for (let i = 0; i < clear.length; i += 4) if (i % 16 === 0) assert.ok(half[i]! <= clear[i]! && half[i]! >= Math.floor(clear[i]! * 0.5) - 1, `${name}: a channel is half of what it was`);
    assert.deepEqual(shot(draw, state), clear, `${name}: the same again once the fade is gone`);
  }
});

test('the views honour the look point: the top-down camera moves onto it and the ground views turn toward it', () => {
  const state = newGame(base, disk.maps);
  state.field.values.fill(0.6); // explored ground has colour and detail to tell one place from another
  const camera = cameraOrigin(state, 64, 64, 8);
  state.staging = { look: { x: 20.5, y: 12.5 } };
  const looked = cameraOrigin(state, 64, 64, 8);
  assert.notDeepEqual(looked, camera);
  assert.ok(Math.abs(looked.left - (20.5 - 4)) < 0.2 && Math.abs(looked.top - (12.5 - 4)) < 0.2, 'centred on the place');
  assert.notDeepEqual(shot(drawTopDown, state), (delete state.staging, shot(drawTopDown, state)));
  state.player.angle = 1.2; // facing south-ish, so a look toward the east is a turn
  const plain = { chase: shot(drawChase, state), first: shot(drawFirstPerson, state) };
  state.staging = { look: { x: state.player.x + 6, y: state.player.y } };
  assert.equal(lookedFrom(state).player.angle, 0, 'toward the east');
  assert.equal(state.player.angle, 1.2, 'the state itself is not touched');
  assert.notDeepEqual(shot(drawFirstPerson, state), plain.first);
  assert.notDeepEqual(shot(drawChase, state), plain.chase);
});

test('a save taken in the middle of a walk, a fade or a look resumes and finishes as the game does', () => {
  const project = withScene(SCENE);
  for (const at of [0.2, 0.6, 1.0, 1.4, 2.0]) {
    const live = newGame(project, disk.maps);
    play(live, at);
    const saved = JSON.parse(JSON.stringify(saveGame(live, project)));
    const loaded = loadGame(saved, project, live.map);
    assert.deepEqual(loaded.staging, live.staging, `the staging at ${at}`);
    assert.equal(loaded.progress.runner.waiting, live.progress.runner.waiting);
    play(live, 3);
    play(loaded, 3);
    assert.equal(loaded.progress.runner.script, null);
    assert.deepEqual([entity(loaded, KEEPER).x, entity(loaded, KEEPER).y], [entity(live, KEEPER).x, entity(live, KEEPER).y], `the walker at ${at}`);
    assert.equal(loaded.staging, undefined);
    assert.equal(live.staging, undefined);
  }
  const mid = newGame(project, disk.maps);
  play(mid, 1.0);
  const data = JSON.parse(JSON.stringify(saveGame(mid, project)));
  assert.throws(() => loadGame({ ...data, story: { ...data.story, runner: { ...data.story.runner, waiting: 'walk', pc: 0 } } }, project, mid.map), /waits on 'walk' but is not on a 'walk-to' step/);
  assert.throws(() => loadGame({ ...data, staging: { fade: 7 } }, project, mid.map), /staging.fade/);
  assert.throws(() => loadGame({ ...data, staging: { look: { x: -1, y: 2 } } }, project, mid.map), /staging.look/);
});

test('a fixture scene with each new step replays to its digest in each of the three views', () => {
  const project = withScene(SCENE);
  for (const view of ['topdown', 'chase', 'firstperson'] as ViewMode[]) {
    const state = newGame(project, disk.maps);
    const recorder = record(project, state);
    recorder.step({ ...IDLE, setView: view });
    for (let i = 0; i < Math.round(4 / REPLAY_DT); i++) recorder.step(IDLE);
    for (let i = 0; i < 30; i++) recorder.step({ ...IDLE, axisX: 1 });
    const recording: Recording = recorder.stop();
    assert.equal(state.view, view);
    assert.equal(state.progress.runner.script, null, 'the scene ended');
    assert.deepEqual([entity(state, KEEPER).x, entity(state, KEEPER).y], [12.5, 8.5]);
    assert.equal(replay(project, recording, disk.maps).digest, recording.digest, view);
    // Taken mid-scene, the digest holds the staging: it differs from the one a scene-less game reaches at the same moment.
    const half = newGame(project, disk.maps);
    play(half, 0.4);
    assert.notEqual(digest(half), digest(newGame(base, disk.maps)));
  }
});

test('the studio lists the steps and the coverage tool names them', async () => {
  const { STEP_KINDS, STEP_ORDER, defaultStep } = await import('../src/studio/story/model.ts');
  for (const kind of ['walk-to', 'fade', 'look-at'] as const) {
    assert.ok(STEP_ORDER.includes(kind), `${kind} is offered`);
    assert.equal(STEP_KINDS[kind].kind, kind);
    const made = defaultStep(kind, { flags: [], tasks: [], items: [], entities: [KEEPER], species: [], maps: [], self: null });
    assert.equal(made.do, kind);
  }
  // @ts-expect-error plain JavaScript tool module without declarations
  const { catalog } = await import('../tools/coverage.mjs');
  const ids = catalog().map((f: { id: string }) => f.id);
  for (const kind of ['walk-to', 'fade', 'look-at']) assert.ok(ids.includes(`step.${kind}`), `coverage lists ${kind}`);
});
