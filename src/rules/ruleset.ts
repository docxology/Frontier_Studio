// The numbers of the game that a project may tune without code: how far the player sees, how far a beacon
// reaches, the odds of an attunement, the level cap, the party size and the experience curve. `DEFAULT_RULES`
// holds today's values, each the constant of the file that owns it; a project's `rules` block overrides some of
// them, and a difficulty preset overrides the few that are safe to change in the middle of a game. Pure data and
// pure functions; the reasons for the defaults are in docs/RULES.md and the shape in docs/PROJECT_FORMAT.md.

import { CAPTURE_CEILING, CAPTURE_FLOOR, ACCORD_WEIGHT, FAMILIARITY_WEIGHT, WEAKNESS_WEIGHT, type CaptureTuning } from './capture.ts';
import { DEFAULT_EXPERIENCE_CURVE, MAX_LEVEL, type ExperienceCurve } from './creature.ts';
import { PARTY_SIZE } from './party.ts';

/** The rules in force for a game. Every field has a default, so a game that sets none plays as it always did. */
export interface Rules {
  /** How far, in tiles, the player sees the ground open as they walk. */
  readonly sightRadius: number;
  /** How far, in tiles, a lit beacon opens the ground. */
  readonly beaconRadius: number;
  /** The odds of an attunement (capture): the floor, the ceiling and the weights of the three ingredients, which sum to 1. */
  readonly capture: CaptureTuning;
  /** The highest level a creature reaches by experience. At most MAX_LEVEL. */
  readonly levelCap: number;
  /** The most creatures the party holds. At most PARTY_SIZE. */
  readonly partySize: number;
  /** Experience to reach a level: `quadratic * n * n + linear * n`, with n the level minus 1. */
  readonly experience: ExperienceCurve;
  /** Percent of its damage a hit of the opposing side deals; 100 is the plain rule. */
  readonly foeDamage: number;
  /** Percent of the experience a won fight gives; 100 is the plain rule. */
  readonly experienceGain: number;
}

export const DEFAULT_RULES: Rules = {
  sightRadius: 4.5,
  beaconRadius: 8,
  capture: { floor: CAPTURE_FLOOR, ceiling: CAPTURE_CEILING, weights: { weakness: WEAKNESS_WEIGHT, accord: ACCORD_WEIGHT, familiarity: FAMILIARITY_WEIGHT } },
  levelCap: MAX_LEVEL,
  partySize: PARTY_SIZE,
  experience: DEFAULT_EXPERIENCE_CURVE,
  foeDamage: 100,
  experienceGain: 100,
};

type Deep<T> = { readonly [K in keyof T]?: T[K] extends object ? Deep<T[K]> : T[K] };

/** What a project writes in `rules`: any field of `Rules`, and inside a nested one any part of it. */
export type RulesDef = Deep<Rules>;

/** What a difficulty preset may change: the rules that bear on play, not those that shape a saved party (the level cap, the party size and the curve). */
export type PresetRulesDef = Deep<Omit<Rules, 'levelCap' | 'partySize' | 'experience'>>;

/** The ranges the validator and the JSON Schema share; `[min, max]` is inclusive. */
export const RULE_RANGES = {
  sightRadius: [1, 12],
  beaconRadius: [1, 16],
  captureFloor: [0, 0.5],
  captureCeiling: [0.5, 1],
  weight: [0, 1],
  levelCap: [2, MAX_LEVEL],
  partySize: [1, PARTY_SIZE],
  quadratic: [0, 50],
  linear: [0, 50],
  foeDamage: [25, 300],
  experienceGain: [25, 400],
} as const;

/** The most difficulty presets a project lists. */
export const MAX_DIFFICULTIES = 6;

/** How far apart the three capture weights may be from summing to 1. */
export const WEIGHT_SUM_TOLERANCE = 1e-6;

const merge = <T extends object>(base: T, over: Deep<T> | undefined): T => {
  if (over === undefined) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined) continue;
    const was = out[key];
    out[key] = typeof value === 'object' && value !== null && typeof was === 'object' && was !== null ? merge(was, value as Deep<object>) : value;
  }
  return out as T;
};

/** The rules a project's `rules` block makes: the defaults with its values over them. */
export const resolveRules = (rules?: RulesDef): Rules => merge(DEFAULT_RULES, rules);

/** What a project declares about its rules: the base block and the named presets. */
export interface Rulebook {
  /** The rules with no preset chosen. */
  readonly base: Rules;
  /** The named presets, in the order the project lists them: an id and what it changes. */
  readonly presets: readonly { readonly id: string; readonly rules: PresetRulesDef }[];
}

export const DEFAULT_RULEBOOK: Rulebook = { base: DEFAULT_RULES, presets: [] };

/** The rulebook of a project's `rules` and `difficulties` values (as `Project` holds them). */
export const rulebookOf = (project: { readonly rules?: RulesDef; readonly difficulties?: readonly { readonly id: string; readonly rules: PresetRulesDef }[] }): Rulebook =>
  ({ base: resolveRules(project.rules), presets: (project.difficulties ?? []).map(d => ({ id: d.id, rules: d.rules })) });

/** The rules for a difficulty id: the base rules with the preset's changes over them. An absent or unknown id means the standard, the base rules. */
export function rulesFor(book: Rulebook, difficulty?: string): Rules {
  const preset = difficulty === undefined ? undefined : book.presets.find(p => p.id === difficulty);
  return preset === undefined ? book.base : merge(book.base, preset.rules as RulesDef);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What the schema cannot say about a `rules` block (or a preset's): the capture weights sum to 1, the floor is below the ceiling and the curve asks for something. Path-and-message pairs; none when the block is sound. */
export function rulesProblems(rules: unknown, path: string): { path: string; message: string }[] {
  const problems: { path: string; message: string }[] = [];
  if (!isObject(rules)) return problems;
  const capture = isObject(rules.capture) ? rules.capture : undefined;
  if (capture !== undefined) {
    const w = isObject(capture.weights) ? capture.weights : undefined;
    if (w !== undefined) {
      const parts = (['weakness', 'accord', 'familiarity'] as const).map(k => w[k]);
      if (parts.every(p => typeof p === 'number') && Math.abs((parts as number[]).reduce((a, b) => a + b, 0) - 1) > WEIGHT_SUM_TOLERANCE) {
        problems.push({ path: `${path}.capture.weights`, message: 'the three capture weights must add up to 1' });
      }
    }
    const floor = typeof capture.floor === 'number' ? capture.floor : DEFAULT_RULES.capture.floor;
    const ceiling = typeof capture.ceiling === 'number' ? capture.ceiling : DEFAULT_RULES.capture.ceiling;
    if ((capture.floor !== undefined || capture.ceiling !== undefined) && floor >= ceiling) {
      problems.push({ path: `${path}.capture`, message: `the capture floor (${floor}) must be below the ceiling (${ceiling})` });
    }
  }
  const curve = isObject(rules.experience) ? rules.experience : undefined;
  if (curve !== undefined) {
    const q = typeof curve.quadratic === 'number' ? curve.quadratic : DEFAULT_RULES.experience.quadratic;
    const l = typeof curve.linear === 'number' ? curve.linear : DEFAULT_RULES.experience.linear;
    if (q + l < 1) problems.push({ path: `${path}.experience`, message: 'the experience curve must ask for something: quadratic and linear cannot both be 0' });
  }
  return problems;
}
