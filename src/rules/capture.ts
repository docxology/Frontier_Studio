// Capture: attuning the lantern-lens to a creature in a wild battle. Pure and seeded: the odds
// are a plain function of what is known, and the outcome is one draw from a generator the caller
// owns. The formulas and the reasons for them are in docs/RULES.md.

import * as trig from '../core/trig.ts';

/** What the odds are made of. */
export interface CaptureInput {
  /** The target's current vigor, and its maximum. */
  readonly vigor: number;
  readonly maxVigor: number;
  /** The target species' signature hue in degrees; null for an achromatic species. */
  readonly creatureHue: number | null;
  /** The hue the lens is set to now (the region's signature hue); null when it has none. */
  readonly lensHue: number | null;
  /** How well the species is known, from 0 (unmet) to 1 (mastered): the knowledge book's value. */
  readonly familiarity: number;
  /** Percentage points a lens filter adds to the odds (0 to 50); absent means none. The odds still stop at CAPTURE_CEILING. */
  readonly shift?: number;
}

export interface CaptureAttempt {
  /** The odds the draw was held against, from CAPTURE_FLOOR to CAPTURE_CEILING. */
  readonly odds: number;
  /** The draw, from 0 up to but not including 1. */
  readonly roll: number;
  readonly success: boolean;
}

/** No attempt is hopeless and none is certain. */
export const CAPTURE_FLOOR = 0.05;
export const CAPTURE_CEILING = 0.95;
/** How much each ingredient adds to the pull; they sum to 1. */
export const WEAKNESS_WEIGHT = 0.5;
export const ACCORD_WEIGHT = 0.3;
export const FAMILIARITY_WEIGHT = 0.2;
/** What a game may tune about the odds (src/rules/ruleset.ts): the floor, the ceiling and the three weights, which sum to 1. */
export interface CaptureTuning {
  readonly floor: number;
  readonly ceiling: number;
  readonly weights: { readonly weakness: number; readonly accord: number; readonly familiarity: number };
}

/** The tuning the constants above make. */
export const DEFAULT_CAPTURE_TUNING: CaptureTuning = { floor: CAPTURE_FLOOR, ceiling: CAPTURE_CEILING, weights: { weakness: WEAKNESS_WEIGHT, accord: ACCORD_WEIGHT, familiarity: FAMILIARITY_WEIGHT } };

/** The accord when either hue is missing: halfway between opposite and equal. */
export const NEUTRAL_ACCORD = 0.5;

const RAD = Math.PI / 180;
const unit = (x: number): number => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);

/** How near two hues are on the wheel: 1 when equal, 0 when opposite, 0.5 a quarter turn apart. */
export function hueAccord(a: number | null, b: number | null): number {
  if (a === null || b === null) return NEUTRAL_ACCORD;
  return (1 + trig.cos((a - b) * RAD)) / 2;
}

/** The share of vigor the target has lost: 0 at full, 1 at none. */
export const weakness = (vigor: number, maxVigor: number): number => (maxVigor > 0 ? unit(1 - vigor / maxVigor) : 1);

/** The chance, from the floor to the ceiling (CAPTURE_FLOOR and CAPTURE_CEILING unless the game tunes them) in hundredths, that one attempt attunes the creature. */
export function captureOdds(input: CaptureInput, tuning: CaptureTuning = DEFAULT_CAPTURE_TUNING): number {
  const pull = tuning.weights.weakness * weakness(input.vigor, input.maxVigor)
    + tuning.weights.accord * hueAccord(input.lensHue, input.creatureHue)
    + tuning.weights.familiarity * unit(input.familiarity);
  const lifted = tuning.floor + (tuning.ceiling - tuning.floor) * unit(pull) + unit((input.shift ?? 0) / 100);
  return Math.round(Math.min(tuning.ceiling, lifted) * 100) / 100;
}

/** One attempt: draws once from `next` (a seeded generator, as `createRng` makes) and succeeds when the draw is below the odds. */
export function attemptCapture(input: CaptureInput, next: () => number, tuning: CaptureTuning = DEFAULT_CAPTURE_TUNING): CaptureAttempt {
  const odds = captureOdds(input, tuning);
  const roll = next();
  return { odds, roll, success: roll < odds };
}
