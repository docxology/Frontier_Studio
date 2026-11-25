// Record a play session and play it back exactly. The step is deterministic, so a
// recording is only the project id, the seed, and one intent per fixed step.

import { type Project, isGenerated, validateProject } from '../content/project.ts';
import { decodeBattleAction, encodeBattleAction, isBattleCode } from './battles.ts';
import { encounterSetup } from './encounters.ts';
import { generatorNames } from '../world/generators/index.ts';
import { type MapFiles, loadWorld } from './load.ts';
import { resetOthers, rewind } from './maps.ts';
import { resetRest } from './rest.ts';
import { storyDigest } from './script.ts';
import { applyStart } from './start.ts';
import type { GameState, Intent } from './state.ts';
import { createGame, step } from './step.ts';
import { worldDigest } from './worldsave.ts';

export const RECORDING_FORMAT = 1;

/** Every recorded step advances the game by this many seconds. */
export const REPLAY_DT = 1 / 60;

/** Replays report a digest every this many steps. */
export const CHECKPOINT_EVERY = 100;

/**
 * Compact JSON form. `runs` holds the intents in order, one run per stretch of equal
 * intents: `[count, axisX, axisY, turn, toggleView]` with `toggleView` as 0 or 1.
 * A run with mouse look or sprint carries two more entries: `look` in radians and
 * `sprint` as 0 or 1. A run that interacts or confirms carries two more after those:
 * `interact` and `confirm`, each 0 or 1 (so it has nine entries, with `look` and `sprint`
 * written as 0 when unused). A run that makes a battle choice carries a tenth entry, `battle`, the
 * number `encodeBattleAction` gives the choice (src/sim/battles.ts); a run with none stays at nine or fewer.
 * Runs of five, seven and nine entries, made before, still replay.
 * Expanded, there is exactly one intent per step.
 */
/** One stretch of equal intents; entries six and seven are present only with mouse look or sprint, eight and nine only with interact or confirm, ten only with a battle choice. */
export type Run = readonly [count: number, axisX: number, axisY: number, turn: number, toggleView: number, look?: number, sprint?: number, interact?: number, confirm?: number, battle?: number];

export interface Recording {
  readonly format: number;
  /** Id of the project the session was played in. */
  readonly project: string;
  /** World seed of a generated project, checked on replay so a changed world is caught. Absent for an authored one. */
  readonly seed?: number;
  /** Name of the start map of an authored project, checked on replay. Absent for a generated one. */
  readonly map?: string;
  readonly runs: readonly Run[];
  /** Digest of the state after the last step. */
  readonly digest: string;
}

export class ReplayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReplayError';
  }
}

/** A fresh game for a project, validated first. An authored world needs its map files. */
export function newGame(project: Project, maps: MapFiles = {}): GameState {
  const problems = validateProject(project, generatorNames(), maps);
  if (problems.length > 0) throw new ReplayError('The project is not valid:\n' + problems.map(p => `  ${p.path || '(root)'}: ${p.message}`).join('\n'));
  // The party the project starts with is part of the game (a battle needs it), as in a booted or restarted one.
  return applyStart(createGame(loadWorld(project, maps), undefined, encounterSetup(project)), project);
}

/**
 * Put a live state back to the start of its game, keeping the same object. The world is the one
 * the state already has, so an authored project needs no map files here; `project`, when given,
 * supplies the starting party.
 */
export function restart(state: GameState, project?: Project): void {
  const fresh = createGame(rewind(state));
  Object.assign(state.player, fresh.player);
  state.view = fresh.view;
  state.time = 0;
  state.field.values.set(fresh.field.values);
  state.litBeacons.clear();
  state.deeds.length = 0;
  state.entities.splice(0, state.entities.length, ...fresh.entities);
  // A game's own first events (a start script's dialogue) are the fresh game's.
  state.events.splice(0, state.events.length, ...fresh.events);
  Object.assign(state.watch, fresh.watch);
  state.encounters.rng = state.encounters.seed;
  state.battle = null;
  resetRest(state);
  Object.assign(state.progress, fresh.progress);
  resetOthers(state, fresh);
  // The creatures carried go back to what the project starts with (nothing, when no project is given).
  state.party = [];
  state.storage = [];
  state.knowledge = {};
  if (project) applyStart(state, project);
}

/** FNV-1a over bytes in two lanes, as 16 hex digits. Not cryptographic; it compares states. */
function fnv(bytes: Uint8Array): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const byte of bytes) {
    a = Math.imul(a ^ byte, 0x01000193) >>> 0;
    b = Math.imul(b ^ byte, 0x85ebca6b) >>> 0;
    b = (b ^ (b >>> 13)) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** A digest of what play changes: player, view, clock, exploration field and lit beacons. */
export function digest(state: GameState): string {
  const head = new Float64Array([state.player.x, state.player.y, state.player.angle, state.time, state.view === 'topdown' ? 0 : 1]);
  const beacons = Int32Array.from([...state.litBeacons].sort((x, y) => x - y));
  // Pending deeds are hashed only when there are some: a state without them digests as it always did.
  const pending = state.deeds.length > 0 ? [new TextEncoder().encode(JSON.stringify(state.deeds))] : [];
  // The encounter generator is part of the state only for a project that has encounter tables.
  const rng = state.encounters.tables.length > 0 || state.encounters.rng !== state.encounters.seed ? [Uint32Array.of(state.encounters.rng)] : [];
  const parts = [head, state.field.values, beacons, ...rng].map(p => new Uint8Array(p.buffer, p.byteOffset, p.byteLength)).concat(pending);
  // The story joins the digest only once it has moved off its start, so a game without one digests as it always did.
  const story = storyDigest(state);
  if (story !== '') parts.push(new TextEncoder().encode(story));
  // The other maps join only once one has been changed, or the player stands on another, so a game that stays on its start map digests as it did.
  const maps = worldDigest(state);
  if (maps !== '') parts.push(new TextEncoder().encode(maps));
  // A battle joins the digest only while one is on, so a game that never fights digests as it always did.
  if (state.battle !== null) parts.push(new TextEncoder().encode(JSON.stringify(state.battle)));
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return fnv(all);
}

/** Make an intent exact: no negative zero, no other fields, so live play and replay agree. */
const clean = (i: Intent): Intent => ({
  axisX: i.axisX + 0, axisY: i.axisY + 0, turn: i.turn + 0, toggleView: i.toggleView === true,
  look: (i.look ?? 0) + 0, sprint: i.sprint === true, interact: i.interact === true, confirm: i.confirm === true,
  ...(i.battle === undefined ? {} : { battle: i.battle }),
});

export interface Recorder {
  /** Advance the game by one recorded step and remember the intent. */
  step(intent: Intent): void;
  /** Finish and return the recording. The recorder cannot be used afterwards. */
  stop(): Recording;
}

/** Start recording a game that has not yet taken a step. */
export function record(project: Project, state: GameState): Recorder {
  if (state.time !== 0) throw new ReplayError('A recording starts at the beginning of a game; restart the game first.');
  const runs: [number, number, number, number, number, number?, number?, number?, number?, number?][] = [];
  let stopped = false;
  return {
    step(intent) {
      if (stopped) throw new ReplayError('This recording has been stopped.');
      const i = clean(intent);
      const last = runs[runs.length - 1];
      const toggle = i.toggleView ? 1 : 0;
      const look = i.look ?? 0;
      const sprint = i.sprint ? 1 : 0;
      const act = i.interact ? 1 : 0;
      const ok = i.confirm ? 1 : 0;
      const fight = i.battle === undefined ? 0 : encodeBattleAction(i.battle);
      const same = last && last[1] === i.axisX && last[2] === i.axisY && last[3] === i.turn && last[4] === toggle && (last[5] ?? 0) === look && (last[6] ?? 0) === sprint && (last[7] ?? 0) === act && (last[8] ?? 0) === ok && (last[9] ?? 0) === fight;
      if (same) last[0]++;
      else if (fight !== 0) runs.push([1, i.axisX, i.axisY, i.turn, toggle, look, sprint, act, ok, fight]);
      else if (act !== 0 || ok !== 0) runs.push([1, i.axisX, i.axisY, i.turn, toggle, look, sprint, act, ok]);
      else runs.push(look !== 0 || sprint !== 0 ? [1, i.axisX, i.axisY, i.turn, toggle, look, sprint] : [1, i.axisX, i.axisY, i.turn, toggle]);
      step(state, i, REPLAY_DT);
    },
    stop() {
      stopped = true;
      const world = project.world;
      const where = isGenerated(world) ? { seed: world.seed } : { map: world.start.map };
      return { format: RECORDING_FORMAT, project: project.id, ...where, runs, digest: digest(state) };
    },
  };
}

/** Check a parsed recording and say everything wrong with it. */
export function checkRecording(value: unknown): string[] {
  const bad: string[] = [];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ['a recording is a JSON object'];
  const r = value as Record<string, unknown>;
  if (r.format !== RECORDING_FORMAT) bad.push(`format: expected ${RECORDING_FORMAT}`);
  if (typeof r.project !== 'string' || r.project === '') bad.push('project: expected a project id');
  if (r.seed !== undefined && typeof r.seed !== 'number') bad.push('seed: expected a number');
  if (r.map !== undefined && typeof r.map !== 'string') bad.push('map: expected a map name');
  if (r.seed === undefined && r.map === undefined) bad.push('seed: expected a world seed (or map: the start map name)');
  if (typeof r.digest !== 'string') bad.push('digest: expected a string');
  if (!Array.isArray(r.runs)) bad.push('runs: expected a list');
  else {
    r.runs.forEach((run, n) => {
      const ok = Array.isArray(run) && (run.length === 5 || run.length === 7 || run.length === 9 || run.length === 10) && run.every(v => typeof v === 'number' && Number.isFinite(v));
      if (!ok) bad.push(`runs[${n}]: expected [count, axisX, axisY, turn, toggleView], or the same with look and sprint, or with interact and confirm too, and a battle choice last`);
      else if (!Number.isInteger(run[0]) || run[0] < 1) bad.push(`runs[${n}]: count must be a whole number of at least 1`);
      else if (run[4] !== 0 && run[4] !== 1) bad.push(`runs[${n}]: toggleView must be 0 or 1`);
      else if (run.length >= 7 && run[6] !== 0 && run[6] !== 1) bad.push(`runs[${n}]: sprint must be 0 or 1`);
      else if (run.length >= 9 && ((run[7] !== 0 && run[7] !== 1) || (run[8] !== 0 && run[8] !== 1))) bad.push(`runs[${n}]: interact and confirm must be 0 or 1`);
      else if (run.length === 10 && !isBattleCode(run[9] as number)) bad.push(`runs[${n}]: the battle choice ${String(run[9])} is not one of 0, 1 to 4, 5, 6, 7, 11 to 16 or 20 to 59`);
    });
  }
  return bad;
}

/** How many steps a recording holds. */
export const stepCount = (recording: Recording): number => recording.runs.reduce((n, run) => n + run[0], 0);

export interface ReplayResult {
  readonly state: GameState;
  /** Digest after the last step. */
  readonly digest: string;
  /** Digest after every `CHECKPOINT_EVERY`th step: entry n is the state after step (n + 1) * CHECKPOINT_EVERY. */
  readonly checkpoints: readonly string[];
}

/** Play a recording from the start of its project. Throws a ReplayError if it does not belong to the project. */
export function replay(project: Project, recording: Recording, maps: MapFiles = {}): ReplayResult {
  const problems = checkRecording(recording);
  if (problems.length > 0) throw new ReplayError('The recording is not valid:\n' + problems.map(p => `  ${p}`).join('\n'));
  if (recording.project !== project.id) throw new ReplayError(`The recording was made in project '${recording.project}', not '${project.id}'.`);
  const world = project.world;
  if (isGenerated(world)) {
    if (recording.seed !== world.seed) throw new ReplayError(`The recording used world seed ${recording.seed}; the project has ${world.seed}.`);
  } else if (recording.map !== undefined && recording.map !== world.start.map) {
    // A recording that carries only a seed was made before authored worlds; the digest still catches a changed world.
    throw new ReplayError(`The recording started in map '${recording.map}'; the project starts in '${world.start.map}'.`);
  }
  const state = newGame(project, maps);
  const checkpoints: string[] = [];
  let n = 0;
  for (const run of recording.runs) {
    const [count, axisX, axisY, turn, toggle] = run;
    const choice = decodeBattleAction(run[9] ?? 0);
    const intent: Intent = { axisX, axisY, turn, toggleView: toggle === 1, look: run[5] ?? 0, sprint: run[6] === 1, interact: run[7] === 1, confirm: run[8] === 1, ...(choice === undefined ? {} : { battle: choice }) };
    for (let k = 0; k < count; k++) {
      step(state, intent, REPLAY_DT);
      if (++n % CHECKPOINT_EVERY === 0) checkpoints.push(digest(state));
    }
  }
  return { state, digest: digest(state), checkpoints };
}
