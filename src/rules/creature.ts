// An individual creature and the pure functions around it: derived stats, experience,
// levelling and learning moves. The formulas and the reasons for them are in
// docs/RULES.md. Everything here takes plain species and move values as parameters
// (the content layer's SpeciesDef and MoveDef fit these shapes) and uses no randomness
// except the one seeded draw in `rollVariation`.

import { createRng } from '../core/rng.ts';

export const MAX_LEVEL = 50;
/** The experience a level asks for is `quadratic * n * n + linear * n`, with n the level minus 1, rounded down; a game may tune both (src/rules/ruleset.ts). */
export interface ExperienceCurve {
  readonly quadratic: number;
  readonly linear: number;
}
export const DEFAULT_EXPERIENCE_CURVE: ExperienceCurve = { quadratic: 6, linear: 4 };
/** A creature knows at most this many moves at once. */
export const MAX_KNOWN_MOVES = 4;
/** The most an individual's variation adds to one stat. */
export const MAX_QUIRK = 5;
export const DEFAULT_ACCURACY = 100;
export const DEFAULT_USES = 20;
export const DEFAULT_YIELD = 40;

export type StatName = 'vigor' | 'force' | 'guard' | 'pace';
export const STAT_NAMES: readonly StatName[] = ['vigor', 'force', 'guard', 'pace'];
export type Stats = Readonly<Record<StatName, number>>;

export type MoveCategory = 'strike' | 'surge' | 'support';
export type EffectKind = 'raise' | 'lower' | 'mend' | 'recoil';

export interface MoveEffect {
  readonly kind: EffectKind;
  readonly stat?: 'force' | 'guard' | 'pace';
  readonly amount: number;
  readonly target?: 'self' | 'foe';
}

/** The parts of a move this module reads. Optional parts take the documented defaults. */
export interface MoveData {
  readonly id: string;
  readonly hue: number | null;
  readonly power: number;
  readonly accuracy?: number;
  readonly category?: MoveCategory;
  readonly uses?: number;
  readonly effects?: readonly MoveEffect[];
}

/** A move with every default filled in. */
export interface MoveDetails {
  readonly id: string;
  readonly hue: number | null;
  readonly power: number;
  readonly accuracy: number;
  readonly category: MoveCategory;
  readonly uses: number;
  /** Each effect with its target resolved: `lower` aims at the foe, the others at the user. */
  readonly effects: readonly (MoveEffect & { readonly target: 'self' | 'foe' })[];
}

export interface SpeciesData {
  readonly id: string;
  readonly stats: Stats;
  /** Moves known at creation, in order. */
  readonly moves: readonly string[];
  readonly learnset?: readonly { readonly level: number; readonly move: string }[];
  readonly yield?: number;
}

export interface KnownMove {
  readonly id: string;
  /** Uses left. */
  readonly uses: number;
}

export interface Creature {
  readonly species: string;
  readonly level: number;
  /** Total experience earned; the level follows from it. */
  readonly experience: number;
  /** Current vigor: 0 is fainted, `derivedStats(...).vigor` is full. */
  readonly vigor: number;
  readonly moves: readonly KnownMove[];
  /** Individual variation: a small flat bonus per stat, drawn once from a seed. */
  readonly variation: Stats;
  /** Moves the creature reached but had no room for (four are known), oldest first, offered to `learnPending`. Absent when there are none. */
  readonly pending?: readonly string[];
}

export const moveDetails = (move: MoveData): MoveDetails => ({
  id: move.id,
  hue: move.hue,
  power: move.power,
  accuracy: move.accuracy ?? DEFAULT_ACCURACY,
  category: move.category ?? 'strike',
  uses: move.uses ?? DEFAULT_USES,
  effects: (move.effects ?? []).map(e => ({ ...e, target: e.target ?? (e.kind === 'lower' ? 'foe' : 'self') })),
});

const clampLevel = (level: number): number => Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));

/** One stat other than vigor: base scales from half at level 1 to nearly triple at the cap, plus the quirk and 2. */
export const statAt = (base: number, quirk: number, level: number): number => {
  const l = clampLevel(level);
  return Math.floor((base * (l + 9)) / 20) + quirk + 2;
};

/** Vigor: scales faster than the others and adds 2 per level, so it always rises. */
export const vigorAt = (base: number, quirk: number, level: number): number => {
  const l = clampLevel(level);
  return Math.floor((base * (l + 9)) / 14) + 2 * l + 6 + quirk;
};

export function derivedStats(base: Stats, variation: Stats, level: number): Stats {
  return {
    vigor: vigorAt(base.vigor, variation.vigor, level),
    force: statAt(base.force, variation.force, level),
    guard: statAt(base.guard, variation.guard, level),
    pace: statAt(base.pace, variation.pace, level),
  };
}

/** Four quirks from 0 to MAX_QUIRK, drawn in a fixed order from one seed. */
export function rollVariation(seed: number): Stats {
  const rng = createRng(seed);
  const draw = (): number => Math.floor(rng() * (MAX_QUIRK + 1));
  return { vigor: draw(), force: draw(), guard: draw(), pace: draw() };
}

/** Total experience at which a creature reaches `level`. Level 1 needs none. */
export const experienceForLevel = (level: number, curve: ExperienceCurve = DEFAULT_EXPERIENCE_CURVE): number => {
  const n = clampLevel(level) - 1;
  return curve.quadratic * n * n + curve.linear * n;
};

/** The level that `experience` earns, capped at `cap` (MAX_LEVEL unless the game lowers it). */
export function levelForExperience(experience: number, cap: number = MAX_LEVEL, curve: ExperienceCurve = DEFAULT_EXPERIENCE_CURVE): number {
  let level = 1;
  while (level < cap && experience >= experienceForLevel(level + 1, curve)) level++;
  return level;
}

/** The part of a game's rules that levelling reads (src/rules/ruleset.ts holds all of them). */
export interface LevelRules {
  readonly levelCap: number;
  readonly experience: ExperienceCurve;
}

/** Experience for defeating a creature of `foeLevel` whose species weighs `foeYield`. */
export const experienceAward = (foeYield: number, foeLevel: number): number => Math.floor((foeYield * clampLevel(foeLevel)) / 4) + 1;

/** The moves a species knows at `level`: its starting moves, then those learned by then; the latest four. */
export function movesAtLevel(species: SpeciesData, level: number): string[] {
  const order = [...species.moves, ...[...(species.learnset ?? [])].filter(l => l.level <= level).sort((a, b) => a.level - b.level).map(l => l.move)];
  const unique = order.filter((id, i) => order.lastIndexOf(id) === i);
  return unique.slice(-MAX_KNOWN_MOVES);
}

const lookup = (moves: Readonly<Record<string, MoveData>>, id: string): MoveDetails => {
  const move = moves[id];
  if (!move) throw new Error(`creature: no move has the id '${id}'`);
  return moveDetails(move);
};

/** A new creature at `level` (1 to MAX_LEVEL), at full vigor, with variation drawn from `seed`. */
export function createCreature(species: SpeciesData, level: number, seed: number, moves: Readonly<Record<string, MoveData>>, curve: ExperienceCurve = DEFAULT_EXPERIENCE_CURVE): Creature {
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) throw new Error(`creature: level ${level} is outside 1 to ${MAX_LEVEL}`);
  const variation = rollVariation(seed);
  return {
    species: species.id,
    level,
    experience: experienceForLevel(level, curve),
    vigor: vigorAt(species.stats.vigor, variation.vigor, level),
    moves: movesAtLevel(species, level).map(id => ({ id, uses: lookup(moves, id).uses })),
    variation,
  };
}

export const statsOf = (creature: Creature, species: SpeciesData): Stats => derivedStats(species.stats, creature.variation, creature.level);

export interface Gain {
  readonly creature: Creature;
  readonly levelsGained: number;
  /** Moves added on the way up. */
  readonly learned: readonly string[];
  /** Moves reached but not learned because four are known; offer them to `learnMove`. */
  readonly pending: readonly string[];
}

/** Adds experience. On a level-up, current vigor rises by the gain in maximum vigor (a fainted creature stays at 0). */
export function gainExperience(creature: Creature, species: SpeciesData, amount: number, moves: Readonly<Record<string, MoveData>>, rules: LevelRules = { levelCap: MAX_LEVEL, experience: DEFAULT_EXPERIENCE_CURVE }): Gain {
  if (!(amount >= 0)) throw new Error(`creature: experience gain ${amount} is not a non-negative number`);
  // A creature already past a lowered cap keeps what it has.
  const top = Math.max(creature.experience, experienceForLevel(rules.levelCap, rules.experience));
  const experience = Math.min(creature.experience + Math.floor(amount), top);
  // A gain never lowers a level, whatever curve the experience was counted on.
  const level = creature.level > rules.levelCap ? creature.level : Math.max(creature.level, levelForExperience(experience, rules.levelCap, rules.experience));
  if (level === creature.level) return { creature: { ...creature, experience }, levelsGained: 0, learned: [], pending: [] };
  const before = vigorAt(species.stats.vigor, creature.variation.vigor, creature.level);
  const after = vigorAt(species.stats.vigor, creature.variation.vigor, level);
  const known = [...creature.moves];
  const learned: string[] = [];
  const pending: string[] = [];
  for (const l of [...(species.learnset ?? [])].filter(l => l.level > creature.level && l.level <= level).sort((a, b) => a.level - b.level)) {
    if (known.some(k => k.id === l.move) || learned.includes(l.move) || pending.includes(l.move)) continue;
    if (known.length < MAX_KNOWN_MOVES) { known.push({ id: l.move, uses: lookup(moves, l.move).uses }); learned.push(l.move); } else pending.push(l.move);
  }
  const vigor = creature.vigor > 0 ? creature.vigor + (after - before) : 0;
  return { creature: { ...creature, experience, level, vigor, moves: known, ...offered(creature, pending) }, levelsGained: level - creature.level, learned, pending };
}

/** The `pending` field a creature has once `more` moves are offered to it: what it was offered before, then these, none twice. Empty when there is nothing to offer, so the field stays absent. */
export function offered(creature: Pick<Creature, 'pending' | 'moves'>, more: readonly string[]): { readonly pending?: readonly string[] } {
  const all = [...(creature.pending ?? []), ...more].filter((id, i, list) => list.indexOf(id) === i && !creature.moves.some(m => m.id === id));
  return all.length === 0 ? {} : { pending: all };
}

/**
 * Settles the oldest move the creature was offered: `replace` is the position of the move to forget, or null to keep
 * what it has and let the offer go. A creature with room learns the move without forgetting one. Throws when nothing is offered or
 * `replace` names no move.
 */
export function learnPending(creature: Creature, replace: number | null, moves: Readonly<Record<string, MoveData>>): Creature {
  const [move, ...rest] = creature.pending ?? [];
  if (move === undefined) throw new Error('creature: no move is waiting to be learned');
  const { pending: _gone, ...bare } = creature;
  const left = rest.length === 0 ? {} : { pending: rest };
  if (replace === null || creature.moves.some(m => m.id === move)) return { ...bare, ...left };
  if (creature.moves.length < MAX_KNOWN_MOVES) return { ...learnMove(bare, move, moves), ...left };
  return { ...learnMove(bare, move, moves, replace), ...left };
}

/** Learns `moveId`; when four are known, `replace` is the position to forget. */
export function learnMove(creature: Creature, moveId: string, moves: Readonly<Record<string, MoveData>>, replace?: number): Creature {
  if (creature.moves.some(m => m.id === moveId)) throw new Error(`creature: already knows '${moveId}'`);
  const entry: KnownMove = { id: moveId, uses: lookup(moves, moveId).uses };
  if (creature.moves.length < MAX_KNOWN_MOVES) return { ...creature, moves: [...creature.moves, entry] };
  if (replace === undefined || !Number.isInteger(replace) || replace < 0 || replace >= creature.moves.length) throw new Error('creature: four moves are known; say which position to replace');
  return { ...creature, moves: creature.moves.map((m, i) => (i === replace ? entry : m)) };
}
