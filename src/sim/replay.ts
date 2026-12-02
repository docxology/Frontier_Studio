// Record a play session and play it back exactly. The step is deterministic, so a
// recording is only the project id, the seed, and one intent per fixed step.

import { type Project, isGenerated, validateProject } from '../content/project.ts';
import { withBuiltinMath } from '../core/trig.ts';
import { decodeBattleAction, encodeBattleAction, isBattleCode } from './battles.ts';
import { rulebookOf } from '../rules/ruleset.ts';
import { encounterSetup } from './encounters.ts';
import { decodeMenuAction, encodeMenuAction, isMenuCode, type MenuAction } from './menu-actions.ts';
import { generatorNames } from '../world/generators/index.ts';
import { type MapFiles, loadWorld } from './load.ts';
import { resetOthers, rewind } from './maps.ts';
import { resetRest } from './rest.ts';
import { storyDigest } from './script.ts';
import { applyStart } from './start.ts';
import { IDLE, type GameState, type Intent, type ViewMode } from './state.ts';
import { legacyMate, viewInfo, viewOfCode } from './view.ts';
import { createGame, step } from './step.ts';
import { stagingDigest } from './staging.ts';
import { worldDigest } from './worldsave.ts';

/**
 * The format a new recording gets. Format 3 adds the pause menu's changes to the party and the bag as a twelfth entry of a
 * run (`menu`), and a digest that covers the whole state (`digest`); the step it replays uses the maths of src/core/trig.ts,
 * which is the same on every JavaScript engine. Format 4 adds the open doors of the current map to the digest and changes
 * nothing else.
 */
export const RECORDING_FORMAT = 4;

/**
 * The oldest format that still replays. Format 1 was made when there were two views, and its `toggleView` flips between
 * top-down and first person; replaying it keeps that meaning (`legacyMate`), so a recording that toggles still reaches
 * the digest it stored. Format 2 has `toggleView` cycle the three views. Formats 1 and 2 were made with the engine's own
 * `Math.sin`, `Math.cos`, `Math.atan2` and `Math.hypot` and with the shorter digest, and replay with both as they were
 * (`withBuiltinMath`), so they reach their stored digests on the engine that made them and no promise is made for another.
 */
export const OLDEST_FORMAT = 1;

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
 * A run that chooses a view directly (number keys 1 to 3) carries an eleventh entry, `view`: 1 top-down, 2 chase,
 * 3 first person (the tenth is then the battle choice, 0 when there is none); a run that does not stays at ten or fewer.
 * `toggleView` is the cycle of the three views: top-down, chase, first person, top-down. A recording made when there
 * were two views means something else wherever it toggles (docs/TRIPLE_VIEW.md); its inputs load as they were.
 * A run that makes a change in the pause menu carries a twelfth entry, `menu`, the number `encodeMenuAction` gives the change
 * (src/sim/menu-actions.ts); the eleventh is then the view choice, 0 when there is none. Format 3 only.
 * Runs of five, seven, nine, ten and eleven entries, made before, still replay.
 * Expanded, there is exactly one intent per step.
 */
/** One stretch of equal intents; entries six and seven are present only with mouse look or sprint, eight and nine only with interact or confirm, ten only with a battle choice, eleven only with a direct choice of view, twelve only with a change from the pause menu. */
export type Run = readonly [count: number, axisX: number, axisY: number, turn: number, toggleView: number, look?: number, sprint?: number, interact?: number, confirm?: number, battle?: number, view?: number, menu?: number];

/** The number a run's eleventh entry holds for a view (its registry code, src/sim/view.ts), and 0 for none. */
export const viewCode = (view: ViewMode): number => viewInfo(view).code;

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
  return applyStart(createGame(loadWorld(project, maps), undefined, encounterSetup(project), rulebookOf(project)), project);
}

/**
 * Put a live state back to the start of its game, keeping the same object. The world is the one
 * the state already has, so an authored project needs no map files here; `project`, when given,
 * supplies the starting party.
 */
export function restart(state: GameState, project?: Project): void {
  const fresh = createGame(rewind(state), undefined, undefined, state.rulebook);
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
  delete state.staging;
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

/** The number the digest holds for the view showing: top-down 0 and first person 1 as they always were, chase 2 (a new value, so no old digest moves). */
export const viewBit = (view: ViewMode): number => viewInfo(view).bit;


/** JSON with the keys of every object in order, so two equal values always write the same text. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v));

/**
 * A digest of what play changes: player, view, clock, exploration field and lit beacons, and then the parts that join
 * only once they have moved off their start. From format 3 on it also holds the party, the storage, what is known of
 * each species and the rest point, whatever they are, and from format 4 the doors of the current map that stand open (the
 * other maps' open doors are in their own part, `worldDigest`, in every format); an older format digests without them, so a
 * stored recording of that format still reaches its digest. What it covers is listed in docs/TESTING.md.
 */
export function digest(state: GameState, format: number = RECORDING_FORMAT): string {
  const head = new Float64Array([state.player.x, state.player.y, state.player.angle, state.time, viewBit(state.view)]);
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
  // The creatures carried and stored, what is known of each species and where the player last rested.
  if (format >= 3) parts.push(new TextEncoder().encode('roster:' + canonical({ party: state.party, storage: state.storage, knowledge: state.knowledge, rest: state.rest ?? null })));
  // The doors of the current map that stand open, so a door left open or shut moves the digest; nothing is added while all are shut.
  if (format >= 4) {
    const open = state.entities.filter(e => e.open === true).map(e => `${e.id}@${e.x},${e.y}`);
    if (open.length > 0) parts.push(new TextEncoder().encode('doors:' + open.join(';')));
  }
  // What a script's fade and look-at left joins the digest only while something is staged.
  const staged = stagingDigest(state);
  if (staged !== '') parts.push(new TextEncoder().encode(staged));
  // A chosen difficulty joins the digest, so the standard rules digest as they always did.
  if (format >= 3 && state.difficulty !== undefined) parts.push(new TextEncoder().encode('difficulty:' + state.difficulty));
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
  ...(i.setView === undefined ? {} : { setView: i.setView }),
  ...(i.menu === undefined ? {} : { menu: i.menu }),
});

export interface Recorder {
  /** Advance the game by one recorded step and remember the intent. */
  step(intent: Intent): void;
  /** Finish and return the recording. The recorder cannot be used afterwards. */
  stop(): Recording;
}

/**
 * Start recording a game that has not yet taken a step. A difficulty already chosen is carried by the recording's first step
 * as a menu change (the rules are part of the game, and a replay starts with the standard ones); when that step has a menu change of
 * its own, a step of nothing but the difficulty comes first.
 */
export function record(project: Project, state: GameState): Recorder {
  if (state.time !== 0) throw new ReplayError('A recording starts at the beginning of a game; restart the game first.');
  const chosen = state.difficulty === undefined ? -1 : state.rulebook.presets.findIndex(p => p.id === state.difficulty);
  let announce: MenuAction | null = chosen < 0 ? null : { kind: 'difficulty', at: chosen + 1 };
  const runs: [number, number, number, number, number, number?, number?, number?, number?, number?, number?, number?][] = [];
  let stopped = false;
  const recorder: Recorder = {
    step(intent) {
      if (stopped) throw new ReplayError('This recording has been stopped.');
      if (announce !== null) {
        const first = announce;
        announce = null;
        if (intent.menu === undefined) intent = { ...intent, menu: first };
        else recorder.step({ ...IDLE, menu: first });
      }
      const i = clean(intent);
      const last = runs[runs.length - 1];
      const toggle = i.toggleView ? 1 : 0;
      const look = i.look ?? 0;
      const sprint = i.sprint ? 1 : 0;
      const act = i.interact ? 1 : 0;
      const ok = i.confirm ? 1 : 0;
      const fight = i.battle === undefined ? 0 : encodeBattleAction(i.battle);
      const choice = i.setView === undefined ? 0 : viewCode(i.setView);
      const menu = i.menu === undefined ? 0 : encodeMenuAction(i.menu);
      const same = last && last[1] === i.axisX && last[2] === i.axisY && last[3] === i.turn && last[4] === toggle && (last[5] ?? 0) === look && (last[6] ?? 0) === sprint && (last[7] ?? 0) === act && (last[8] ?? 0) === ok && (last[9] ?? 0) === fight && (last[10] ?? 0) === choice && (last[11] ?? 0) === menu;
      if (same) last[0]++;
      else if (menu !== 0) runs.push([1, i.axisX, i.axisY, i.turn, toggle, look, sprint, act, ok, fight, choice, menu]);
      else if (choice !== 0) runs.push([1, i.axisX, i.axisY, i.turn, toggle, look, sprint, act, ok, fight, choice]);
      else if (fight !== 0) runs.push([1, i.axisX, i.axisY, i.turn, toggle, look, sprint, act, ok, fight]);
      else if (act !== 0 || ok !== 0) runs.push([1, i.axisX, i.axisY, i.turn, toggle, look, sprint, act, ok]);
      else runs.push(look !== 0 || sprint !== 0 ? [1, i.axisX, i.axisY, i.turn, toggle, look, sprint] : [1, i.axisX, i.axisY, i.turn, toggle]);
      // Pitch is the eye's tilt, view state the recording does not hold; the live game still tilts while recording.
      step(state, intent.pitch ? { ...i, pitch: intent.pitch } : i, REPLAY_DT);
    },
    stop() {
      stopped = true;
      const world = project.world;
      const where = isGenerated(world) ? { seed: world.seed } : { map: world.start.map };
      return { format: RECORDING_FORMAT, project: project.id, ...where, runs, digest: digest(state) };
    },
  };
  return recorder;
}

/** Check a parsed recording and say everything wrong with it. */
export function checkRecording(value: unknown): string[] {
  const bad: string[] = [];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ['a recording is a JSON object'];
  const r = value as Record<string, unknown>;
  if (!Number.isInteger(r.format) || (r.format as number) < OLDEST_FORMAT || (r.format as number) > RECORDING_FORMAT) bad.push(`format: expected a whole number from ${OLDEST_FORMAT} to ${RECORDING_FORMAT}`);
  if (typeof r.project !== 'string' || r.project === '') bad.push('project: expected a project id');
  if (r.seed !== undefined && typeof r.seed !== 'number') bad.push('seed: expected a number');
  if (r.map !== undefined && typeof r.map !== 'string') bad.push('map: expected a map name');
  if (r.seed === undefined && r.map === undefined) bad.push('seed: expected a world seed (or map: the start map name)');
  if (typeof r.digest !== 'string') bad.push('digest: expected a string');
  if (!Array.isArray(r.runs)) bad.push('runs: expected a list');
  else {
    r.runs.forEach((run, n) => {
      const ok = Array.isArray(run) && (run.length === 5 || run.length === 7 || run.length === 9 || run.length === 10 || run.length === 11 || run.length === 12) && run.every(v => typeof v === 'number' && Number.isFinite(v));
      if (!ok) bad.push(`runs[${n}]: expected [count, axisX, axisY, turn, toggleView], or the same with look and sprint, or with interact and confirm too, a battle choice, a direct choice of view and a change from the pause menu last`);
      else if (!Number.isInteger(run[0]) || run[0] < 1) bad.push(`runs[${n}]: count must be a whole number of at least 1`);
      else if (run[4] !== 0 && run[4] !== 1) bad.push(`runs[${n}]: toggleView must be 0 or 1`);
      else if (run.length >= 7 && run[6] !== 0 && run[6] !== 1) bad.push(`runs[${n}]: sprint must be 0 or 1`);
      else if (run.length >= 9 && ((run[7] !== 0 && run[7] !== 1) || (run[8] !== 0 && run[8] !== 1))) bad.push(`runs[${n}]: interact and confirm must be 0 or 1`);
      else if (run.length >= 10 && !isBattleCode(run[9] as number)) bad.push(`runs[${n}]: the battle choice ${String(run[9])} is not one of 0, 1 to 4, 5, 6, 7, 11 to 16 or 20 to 59`);
      else if (run.length >= 11 && !Number.isInteger(run[10])) bad.push(`runs[${n}]: the view choice must be 0 (none), 1 (top-down), 2 (chase) or 3 (first person)`);
      else if (run.length >= 11 && run[10] !== 0 && viewOfCode(run[10]) === undefined) bad.push(`runs[${n}]: the view choice ${String(run[10])} must be 0 (none), 1 (top-down), 2 (chase) or 3 (first person)`);
      if (ok && run.length === 12) {
        if (!isMenuCode(run[11] as number)) bad.push(`runs[${n}]: the menu change ${String(run[11])} is not one of the codes src/sim/menu-actions.ts gives`);
        else if ((r.format as number) < 3) bad.push(`runs[${n}]: a menu change needs format 3 or later`);
      }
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
  return playRecording(project, recording, maps, true);
}

/** The same simulation and final digest, for callers that have no use for intermediate checkpoints. */
export function replayDigest(project: Project, recording: Recording, maps: MapFiles = {}): string {
  return playRecording(project, recording, maps, false).digest;
}

function playRecording(project: Project, recording: Recording, maps: MapFiles, withCheckpoints: boolean): ReplayResult {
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
  // A recording of format 2 or earlier was made with the engine's own maths and the shorter digest.
  const play = recording.format < 3 ? withBuiltinMath : <T>(fn: () => T): T => fn();
  return play(() => {
    const state = newGame(project, maps);
    const checkpoints: string[] = [];
    const legacy = recording.format === OLDEST_FORMAT;
    let n = 0;
    for (const run of recording.runs) {
      const [count, axisX, axisY, turn, toggle] = run;
      const choice = decodeBattleAction(run[9] ?? 0);
      const view = viewOfCode(run[10]);
      const menu = decodeMenuAction(run[11] ?? 0);
      const intent: Intent = { axisX, axisY, turn, toggleView: toggle === 1, look: run[5] ?? 0, sprint: run[6] === 1, interact: run[7] === 1, confirm: run[8] === 1, ...(choice === undefined ? {} : { battle: choice }), ...(view === undefined ? {} : { setView: view }), ...(menu === undefined ? {} : { menu }) };
      for (let k = 0; k < count; k++) {
        // A format-1 toggle is the old two-view flip, whichever view is showing: chase is never reached.
        step(state, legacy && intent.toggleView ? { ...intent, toggleView: false, setView: legacyMate(state.view) } : intent, REPLAY_DT);
        if (withCheckpoints && ++n % CHECKPOINT_EVERY === 0) checkpoints.push(digest(state, recording.format));
      }
    }
    return { state, digest: digest(state, recording.format), checkpoints };
  });
}
