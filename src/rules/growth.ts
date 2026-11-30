// Change of form. A species may name a form it becomes (`becomes`); a creature of it
// changes once the player has grown attuned to a region of the creature's own hue.
// Pure and original; the rule and its reasons are in docs/RULES.md. The rules layer
// cannot read the world, so the attunement figures arrive as plain parameters.

import { MAX_KNOWN_MOVES, derivedStats, moveDetails, offered, type Creature, type KnownMove, type MoveData, type SpeciesData } from './creature.ts';

/** The reveal stages in the order of `REVEAL_STAGES` (src/reveal/reveal.ts); a share list has one entry for each. */
export const STAGE_ORDER = ['unseen', 'sketch', 'mono', 'spectrum', 'metallic'] as const;
export type StageName = (typeof STAGE_ORDER)[number];
/** How far a region's hue may be from a creature's, in degrees, and still count as its own. */
export const HUE_REACH = 30;

/** What a species becomes and what must be true first. */
export interface Becomes {
  readonly species: string;
  /** The creature must have reached this level. Default none. */
  readonly level?: number;
  /** At least `share` of a matching region's tiles are at `stage` or later. */
  readonly attunement: { readonly stage: StageName; readonly share: number };
}

export interface FormData extends SpeciesData {
  /** `null` is an achromatic creature, which can have no form tied to a hue. */
  readonly hue: number | null;
  readonly becomes?: Becomes;
}

/** One region as the rules see it: its hue and the share of its tiles at each reveal stage (`Attunement.shares`). */
export interface RegionFigures {
  readonly hue: number | null;
  readonly shares: readonly number[];
}

/** The share of a region's tiles at `stage` or later. */
export function shareAtLeast(shares: readonly number[], stage: StageName): number {
  return shares.slice(STAGE_ORDER.indexOf(stage)).reduce((a, b) => a + b, 0);
}

/** Whether two hues are within `HUE_REACH` degrees of each other, around the circle. */
export function hueNear(a: number, b: number): boolean {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d) <= HUE_REACH;
}

export type Readiness = { readonly ready: true; readonly into: string } | { readonly ready: false; readonly reason: string };

/** Whether a creature may change now, and into what; otherwise a sentence saying what is missing. */
export function readyToChange(creature: Creature, species: FormData, regions: readonly RegionFigures[]): Readiness {
  const b = species.becomes;
  if (creature.species !== species.id) return { ready: false, reason: `the creature is a ${creature.species}, not a ${species.id}` };
  if (!b) return { ready: false, reason: 'this species does not change form' };
  if (b.level !== undefined && creature.level < b.level) return { ready: false, reason: `it must reach level ${b.level} first` };
  if (species.hue === null) return { ready: false, reason: 'an achromatic species has no region of its hue' };
  const own = regions.filter(r => r.hue !== null && hueNear(r.hue, species.hue!));
  if (own.length === 0) return { ready: false, reason: 'no region has its hue' };
  const best = Math.max(...own.map(r => shareAtLeast(r.shares, b.attunement.stage)));
  if (best < b.attunement.share) return { ready: false, reason: `you have not grown attuned enough to its region: ${Math.floor(best * 100)} of ${Math.round(b.attunement.share * 100)} percent at ${b.attunement.stage} or later` };
  return { ready: true, into: b.species };
}

export type Changed =
  | { readonly ok: true; readonly creature: Creature; readonly learned: readonly string[]; readonly pending: readonly string[] }
  | { readonly ok: false; readonly reason: string };

/**
 * The creature as `to`: the same level, experience, variation and known moves with their uses, and the same
 * share of its maximum vigor (a fainted creature stays fainted; a living one keeps at least 1). Moves `to`
 * teaches at or below the level are added when there is room, and listed as pending when there is not.
 */
export function change(creature: Creature, from: SpeciesData, to: SpeciesData, moves: Readonly<Record<string, MoveData>>): Changed {
  if (creature.species !== from.id) return { ok: false, reason: `the creature is a ${creature.species}, not a ${from.id}` };
  if (from.id === to.id) return { ok: false, reason: 'it would change into itself' };
  const before = derivedStats(from.stats, creature.variation, creature.level).vigor;
  const after = derivedStats(to.stats, creature.variation, creature.level).vigor;
  const vigor = creature.vigor <= 0 ? 0 : Math.min(after, Math.max(1, Math.round((creature.vigor * after) / before)));
  const known: KnownMove[] = [...creature.moves];
  const learned: string[] = [];
  const pending: string[] = [];
  for (const l of [...(to.learnset ?? [])].filter(l => l.level <= creature.level).sort((a, b) => a.level - b.level)) {
    if (known.some(k => k.id === l.move) || pending.includes(l.move)) continue;
    const move = moves[l.move];
    if (!move) return { ok: false, reason: `no move has the id '${l.move}'` };
    if (known.length < MAX_KNOWN_MOVES) { known.push({ id: l.move, uses: moveDetails(move).uses }); learned.push(l.move); } else pending.push(l.move);
  }
  return { ok: true, creature: { ...creature, species: to.id, vigor, moves: known, ...offered(creature, pending) }, learned, pending };
}

/** What the format cannot say about `becomes` in a project's raw `species` list: not itself, a species with a hue, no cycles. */
export function checkForms(species: unknown): { path: string; message: string }[] {
  const problems: { path: string; message: string }[] = [];
  if (!Array.isArray(species)) return problems;
  const rec = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
  const target = new Map<string, string>();
  for (const s of species) {
    const sp = rec(s);
    const b = rec(sp?.becomes);
    if (sp && typeof sp.id === 'string' && b && typeof b.species === 'string') target.set(sp.id, b.species);
  }
  species.forEach((s, i) => {
    const sp = rec(s);
    if (!sp || typeof sp.id !== 'string' || !target.has(sp.id)) return;
    const at = `species[${i}].becomes`;
    if (sp.hue === null) problems.push({ path: at, message: 'an achromatic species has no region of its hue to be attuned to' });
    if (target.get(sp.id) === sp.id) return void problems.push({ path: `${at}.species`, message: 'a species cannot become itself' });
    const seen = new Set([sp.id]);
    for (let next = target.get(sp.id); next !== undefined; next = target.get(next)) {
      if (seen.has(next)) { problems.push({ path: `${at}.species`, message: `the forms loop back to '${next}'` }); break; }
      seen.add(next);
    }
  });
  return problems;
}
