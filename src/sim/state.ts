import type { ExplorationField } from '../world/exploration.ts';
import type { WorldMap } from '../world/map.ts';

/** The two ways of looking at the one world. Switching changes nothing in the simulation. */
export type ViewMode = 'topdown' | 'firstperson';

export interface Player {
  x: number;
  y: number;
  /** Facing in radians: 0 is east, a quarter turn is south (y grows downward). */
  angle: number;
}

/** What the player asks for this step, already translated from keys, pad or touch. */
export interface Intent {
  /** -1 to 1. Top-down: west to east. First person: strafe left to right. */
  readonly axisX: number;
  /** -1 to 1. Top-down: north to south. First person: forward (negative) to back. */
  readonly axisY: number;
  /** -1 to 1, first person only: turn left to right. */
  readonly turn: number;
  readonly toggleView: boolean;
}

export const IDLE: Intent = { axisX: 0, axisY: 0, turn: 0, toggleView: false };

export type SimEvent =
  | { readonly type: 'view-changed'; readonly view: ViewMode }
  | { readonly type: 'beacon-lit'; readonly x: number; readonly y: number; readonly region: number };

export interface GameState {
  readonly map: WorldMap;
  readonly field: ExplorationField;
  readonly player: Player;
  view: ViewMode;
  /** Simulated seconds since the game began. */
  time: number;
  /** Cell indices of beacons already lit. */
  readonly litBeacons: Set<number>;
  /** Events since the presentation layer last drained them. */
  readonly events: SimEvent[];
}
