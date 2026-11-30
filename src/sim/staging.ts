// Staged moments: what a script's `fade` and `look-at` steps leave in the state for the views to honour. Both are
// simulation state, because a script waits on them and a recording must replay them, but they are plain data that is
// absent until a script uses it, so a game that stages nothing saves, digests and draws exactly as it did.

import type { GameState } from './state.ts';

/** The staging of a game: how dark the picture is and where the camera points. Each part is absent when it is at rest. */
export interface Staging {
  /** How dark the picture is, above 0 up to 1 (black). Absent means clear. */
  fade?: number;
  /** A place, in tiles, the camera points at instead of the player. Absent means the player. */
  look?: { x: number; y: number };
}

const rest = (s: Staging): boolean => s.fade === undefined && s.look === undefined;

/** How dark the picture is now, 0 to 1. */
export const fadeOf = (state: Pick<GameState, 'staging'>): number => state.staging?.fade ?? 0;

/** Set the fade; a level of 0 takes it away, and with it the staging when nothing else is staged. */
export function setFade(state: GameState, level: number): void {
  const staging: Staging = { ...state.staging };
  if (level > 0) staging.fade = Math.min(1, level);
  else delete staging.fade;
  if (rest(staging)) delete state.staging;
  else state.staging = staging;
}

/** Point the camera at a place (tile coordinates, the middle of a tile being +0.5), or back at the player with `null`. */
export function setLook(state: GameState, at: { readonly x: number; readonly y: number } | null): void {
  const staging: Staging = { ...state.staging };
  if (at !== null) staging.look = { x: at.x, y: at.y };
  else delete staging.look;
  if (rest(staging)) delete state.staging;
  else state.staging = staging;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Read a save's staging back: every reason it is not one, and the value when it is. */
export function loadStaging(data: unknown, width: number, height: number, why: string[]): Staging | undefined {
  if (data === undefined) return undefined;
  if (!isObject(data)) {
    why.push('staging must be an object');
    return undefined;
  }
  const out: Staging = {};
  if (data.fade !== undefined) {
    if (isNum(data.fade) && data.fade > 0 && data.fade <= 1) out.fade = data.fade;
    else why.push('staging.fade must be a number above 0 and at most 1');
  }
  if (data.look !== undefined) {
    const l = data.look;
    if (isObject(l) && isNum(l.x) && isNum(l.y) && l.x >= 0 && l.y >= 0 && l.x <= width && l.y <= height) out.look = { x: l.x, y: l.y };
    else why.push('staging.look must be a place inside the world');
  }
  return rest(out) ? undefined : out;
}

/** The part of the staging a replay digest holds, or '' when nothing is staged. */
export const stagingDigest = (state: Pick<GameState, 'staging'>): string => (state.staging === undefined ? '' : `staging:${state.staging.fade ?? 0},${state.staging.look?.x ?? ''},${state.staging.look?.y ?? ''}`);
