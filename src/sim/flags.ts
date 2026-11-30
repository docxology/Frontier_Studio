// The story's state: flags, counters, the inventory, finished tasks, the entities a script
// has hidden, and where the running script is. All of it is plain data, so it can be saved,
// compared in a digest and rebuilt. Reading it (this file) never changes it except through
// `setFlag`; what a change sets off (triggers, tasks) is in script.ts.

import { parseBeacon, type Compare, type Condition, type FlagKind } from '../content/script.ts';
import type { Entity } from '../world/entities.ts';
import type { GameState } from './state.ts';

/** What a running script waits for: the player to close the box (`say`), a battle's end (`battle`, when asked to wait), a time, or a staged moment (an entity arriving at its tile, the picture finishing its fade). */
export type Waiting = 'say' | 'battle' | 'time' | 'walk' | 'fade';

/** Where the one running script is. Everything is a number, a string or a list of them. */
export interface Runner {
  /** The id of the running script, or null when none runs. */
  script: string | null;
  /** The index of the step being run (or waited on). */
  pc: number;
  waiting: Waiting | null;
  /** Seconds left of a `wait` or a `fade`. */
  timer: number;
  /** Scripts started by triggers while another ran, in order. */
  queue: string[];
}

export interface Progress {
  /** The value of every declared flag and counter; a flag is 0 or 1. */
  readonly flags: Record<string, number>;
  /** How many of each item the player holds; absent means none. */
  readonly inventory: Record<string, number>;
  /** Ids of the tasks done, in the order they were done. */
  readonly done: string[];
  /** Entities a `hide` step took off the map; `show` puts them back. */
  readonly hidden: Entity[];
  readonly runner: Runner;
}

/** What a flag is declared as: its kind and the value it starts with. */
export interface FlagInfo {
  readonly kind: FlagKind;
  readonly initial: number;
}

export const idleRunner = (): Runner => ({ script: null, pc: 0, waiting: null, timer: 0, queue: [] });

/** The progress of a game not yet begun: every flag at its initial value. */
export function createProgress(flags: Readonly<Record<string, FlagInfo>>): Progress {
  return { flags: Object.fromEntries(Object.entries(flags).map(([name, f]) => [name, f.initial])), inventory: {}, done: [], hidden: [], runner: idleRunner() };
}

/**
 * A flag's value: a declared one from the state, or a built-in (`beacon:<x>,<y>`, `task:<id>`, `item:<id>`) from the game. Anything else is 0.
 * A beacon name that names a map (`beacon:<x>,<y>@<map>`) reads that map, wherever the player is. A bare one reads `home`, the map the
 * condition speaks of (a task's own map), and the map being played when no `home` is given.
 */
export function getFlag(state: GameState, name: string, home?: string): number {
  const beacon = parseBeacon(name);
  if (beacon) {
    const at = beacon.map ?? home ?? state.world.current;
    const slot = Object.hasOwn(state.world.maps, at) ? state.world.maps[at] : undefined;
    if (!slot) return 0;
    return beacon.x < slot.map.width && beacon.y < slot.map.height && slot.litBeacons.has(beacon.y * slot.map.width + beacon.x) ? 1 : 0;
  }
  if (name.startsWith('task:')) return state.progress.done.includes(name.slice(5)) ? 1 : 0;
  if (name.startsWith('item:')) return state.progress.inventory[name.slice(5)] ?? 0;
  return state.progress.flags[name] ?? 0;
}

const numeric = (v: boolean | number): number => (typeof v === 'boolean' ? (v ? 1 : 0) : v);

function compare(a: number, op: Compare, b: number): boolean {
  switch (op) {
    case '==': return a === b;
    case '!=': return a !== b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
  }
}

/** Whether a condition holds now. `home` is the map a bare beacon name in it speaks of (see `getFlag`). */
export function holds(state: GameState, c: Condition, home?: string): boolean {
  if ('all' in c) return c.all.every(x => holds(state, x, home));
  if ('any' in c) return c.any.some(x => holds(state, x, home));
  if ('not' in c) return !holds(state, c.not, home);
  return compare(getFlag(state, c.flag, home), c.op ?? '==', c.value === undefined ? 1 : numeric(c.value));
}

/** Give a declared flag or counter a value; true when it changed. Throws a sentence for a name the project did not declare. */
export function setFlag(state: GameState, name: string, value: boolean | number): boolean {
  const info = state.story.flags[name];
  if (!info) throw new Error(`'${name}' is not a flag or counter this project declares, so it cannot be set.`);
  const next = info.kind === 'flag' ? (numeric(value) !== 0 ? 1 : 0) : Math.trunc(numeric(value));
  if (state.progress.flags[name] === next) return false;
  state.progress.flags[name] = next;
  return true;
}

/** Change how many of an item the player holds, never below none; true when the count changed. */
export function changeItem(state: GameState, item: string, by: number): boolean {
  const before = state.progress.inventory[item] ?? 0;
  const after = Math.max(0, before + by);
  if (after === before) return false;
  if (after === 0) delete state.progress.inventory[item];
  else state.progress.inventory[item] = after;
  return true;
}
