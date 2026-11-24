// The opponent policy: how a person who battles chooses what to do. Pure and seeded. Given a
// battle, the side to act, the project's data and a skill level, it returns one of
// `legalActions(state, side)` and nothing else, so `choose` never refuses it. The levels:
//
//   novice  picks uniformly among the legal actions.
//   steady  attacks, preferring the move whose hue is strongest against the foe's, never
//           switches of its own accord and does not spend a use on a move that could change
//           nothing (a mend at full vigor, a boost already at its limit).
//   keen    scores every action by the damage it is expected to do (accuracy, hue chart,
//           stages, recoil and the foe's remaining vigor), mends when low and the foe cannot
//           out-damage the mend, and switches out of a matchup it is losing into one it wins.
//
// Randomness comes from the generator passed in; without one, from a seed derived from the
// battle itself (its seed, draws so far, turn and the side), so the same battle always
// answers the same way and a recorded session replays exactly. The battle is never changed.
// The reasoning is written down in docs/RULES.md.

import { createRng } from '../core/rng.ts';
import {
  MAX_STAGE, SCRAMBLE, baseDamage, legalActions, stagedStat,
  type Action, type Battle, type BattleData, type BattleSide, type SideId, type Stages,
} from './battle.ts';
import { moveDetails, statsOf, type Creature, type MoveDetails } from './creature.ts';
import { effectiveness } from './elements.ts';

export type SkillLevel = 'novice' | 'steady' | 'keen';
export const SKILLS: readonly SkillLevel[] = ['novice', 'steady', 'keen'];
export const isSkill = (value: unknown): value is SkillLevel => typeof value === 'string' && (SKILLS as readonly string[]).includes(value);

/** Below this fraction of its full vigor a keen opponent looks for a mend. */
export const LOW_VIGOR = 0.4;
/** A keen opponent switches only when the better matchup is this many turns better. */
export const SWITCH_MARGIN = 0.75;
/** A steady opponent follows its best move this percent of the time and otherwise tries any sensible move. */
export const STEADY_FOCUS = 85;

const other = (side: SideId): SideId => (side === 0 ? 1 : 0);
const alive = (c: Creature): boolean => c.vigor > 0;
const pick = <T>(list: readonly T[], rng: () => number): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;

/** The generator used when the caller gives none: fixed by the battle, so the answer is a function of it. */
export function opponentRng(state: Battle, side: SideId): () => number {
  const mixed = Math.imul(state.rng.seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(state.rng.draws + 1, 0xc2b2ae35)
    ^ Math.imul(state.turn + 1, 0x27d4eb2f) ^ Math.imul(side + 1, 0x165667b1);
  const rng = createRng(mixed >>> 0);
  rng();
  return rng;
}

// ---- Reading the board ----------------------------------------------------------------

interface View {
  readonly state: Battle;
  readonly data: BattleData;
}

const speciesOf = (v: View, c: Creature) => {
  const s = v.data.species[c.species];
  if (!s) throw new Error(`opponent: no species has the id '${c.species}'`);
  return s;
};
const maxVigorOf = (v: View, c: Creature): number => statsOf(c, speciesOf(v, c)).vigor;

/** The move a legal action stands for, or null for an action that is not an attack. */
function detailsOf(v: View, user: Creature, action: Action): MoveDetails | null {
  if (action.kind === 'scramble') return moveDetails({ id: SCRAMBLE.id, hue: null, power: SCRAMBLE.power, accuracy: SCRAMBLE.accuracy, category: 'strike', effects: [{ kind: 'recoil', amount: SCRAMBLE.recoilPercent, target: 'self' }] });
  if (action.kind !== 'move') return null;
  const known = user.moves[action.slot];
  const move = known && v.data.moves[known.id];
  if (!move) throw new Error(`opponent: no move has the id '${known?.id ?? action.slot}'`);
  return moveDetails(move);
}

/** Every move a creature could use now, as the actions it would be. */
function attacksOf(c: Creature): Action[] {
  const usable: Action[] = c.moves.flatMap((m, slot) => (m.uses > 0 ? [{ kind: 'move', slot } as Action] : []));
  return usable.length > 0 ? usable : [{ kind: 'scramble' }];
}

/** The hue multiplier of `move` against `target`. */
const hueMultiplier = (v: View, move: MoveDetails, target: Creature): number => effectiveness(move.hue, speciesOf(v, target).hue);

/** What one use of `move` is expected to take from `target`, in vigor: accuracy, the hue chart, stages and the average spread. Support moves take nothing. */
function expectedDamage(v: View, user: Creature, userStages: Stages, target: Creature, targetStages: Stages, move: MoveDetails): number {
  if (move.category === 'support' || move.power <= 0) return 0;
  const attacker = statsOf(user, speciesOf(v, user));
  const defender = statsOf(target, speciesOf(v, target));
  const attack = stagedStat(move.category === 'strike' ? attacker.force : attacker.pace, userStages[move.category === 'strike' ? 'force' : 'pace']);
  const defence = stagedStat(defender.guard, targetStages.guard);
  const multiplier = Math.round(hueMultiplier(v, move, target) * 100);
  const hit = Math.max(1, Math.floor((baseDamage(move.power, user.level, attack, defence) * 95 * multiplier) / 10000));
  return (Math.min(hit, target.vigor) * move.accuracy) / 100;
}

/** The most one creature is expected to do to another in one turn with the moves it has, counting the whole blow even when the target has less vigor than that. */
function bestDamage(v: View, user: Creature, userStages: Stages, target: Creature, targetStages: Stages): number {
  let best = 0;
  const whole = { ...target, vigor: Infinity };
  for (const a of attacksOf(user)) best = Math.max(best, expectedDamage(v, user, userStages, whole, targetStages, detailsOf(v, user, a)!));
  return best;
}

const FRESH: Stages = { force: 0, guard: 0, pace: 0 };

/** How many turns `me` needs to fell `foe` against how many `foe` needs to fell `me`; a positive margin is a matchup `me` wins. */
function turnsMargin(v: View, me: Creature, meStages: Stages, foe: Creature, foeStages: Stages, freeHits: number): number {
  const mine = Math.max(1e-6, bestDamage(v, me, meStages, foe, foeStages));
  const theirs = Math.max(1e-6, bestDamage(v, foe, foeStages, me, meStages));
  const toFell = foe.vigor / mine;
  const toBeFelled = Math.max(0, me.vigor - theirs * freeHits) / theirs;
  return toBeFelled - toFell;
}

// ---- The levels -----------------------------------------------------------------------

/** True when a support move could change nothing now: a mend at full vigor, a boost or a drop already at its limit. */
function wasted(v: View, side: SideId, move: MoveDetails): boolean {
  if (move.category !== 'support' && move.power > 0) return false;
  const own = v.state.sides[side];
  const foe = v.state.sides[other(side)];
  const effects = move.effects;
  if (effects.length === 0) return false;
  return effects.every(e => {
    const at = e.target === 'foe' ? foe : own;
    if (e.kind === 'mend') return at.party[at.active]!.vigor >= maxVigorOf(v, at.party[at.active]!);
    if (e.kind === 'raise' && e.stat) return at.stages[e.stat] >= MAX_STAGE;
    if (e.kind === 'lower' && e.stat) return at.stages[e.stat] <= -MAX_STAGE;
    return false;
  });
}

function steady(v: View, side: SideId, legal: readonly Action[], rng: () => number): Action {
  const me = v.state.sides[side];
  const foe = v.state.sides[other(side)];
  const moves = legal.filter(a => a.kind === 'move');
  const foeCreature = foe.party[foe.active]!;
  const scored = moves.flatMap(a => {
    const move = detailsOf(v, me.party[me.active]!, a)!;
    return wasted(v, side, move) ? [] : [{ a, move, hue: hueMultiplier(v, move, foeCreature), left: me.party[me.active]!.moves[(a as { slot: number }).slot]!.uses }];
  });
  const striking = scored.filter(s => s.move.category !== 'support' && s.move.power > 0);
  if (striking.length > 0) {
    // Hue advantage first, then the harder and surer blow, then the move with more uses to spare.
    const rank = (s: (typeof striking)[number]): number => s.hue * 1e6 + s.move.power * s.move.accuracy + s.left / 100;
    const best = [...striking].sort((x, y) => rank(y) - rank(x))[0]!;
    return rng() * 100 < STEADY_FOCUS || scored.length === 1 ? best.a : pick(scored, rng).a;
  }
  if (scored.length > 0) return pick(scored, rng).a;
  const scramble = legal.find(a => a.kind === 'scramble');
  if (scramble) return scramble;
  const switches = legal.filter(a => a.kind === 'switch');
  return switches.length > 0 ? bench(v, side, switches, rng, false) : pick(legal, rng);
}

/** Which bench creature to bring in: the one that fares best against the foe in play. */
function bench(v: View, side: SideId, switches: readonly Action[], rng: () => number, careful: boolean): Action {
  const me = v.state.sides[side];
  const foe = v.state.sides[other(side)];
  const foeCreature = foe.party[foe.active]!;
  const scored = switches.map(a => {
    const c = me.party[(a as { to: number }).to]!;
    if (careful) return { a, score: turnsMargin(v, c, FRESH, foeCreature, foe.stages, 0) + c.vigor / maxVigorOf(v, c) };
    let hue = 0;
    for (const attack of attacksOf(c)) hue = Math.max(hue, hueMultiplier(v, detailsOf(v, c, attack)!, foeCreature));
    return { a, score: hue };
  });
  const top = Math.max(...scored.map(s => s.score));
  return pick(scored.filter(s => s.score >= top - 1e-9), rng).a;
}

function keen(v: View, side: SideId, legal: readonly Action[], rng: () => number): Action {
  const me = v.state.sides[side];
  const foe = v.state.sides[other(side)];
  const switches = legal.filter(a => a.kind === 'switch');
  if (v.state.phase === 'replace') return bench(v, side, switches, rng, true);
  const mine = me.party[me.active]!;
  const theirs = foe.party[foe.active]!;
  const myMax = maxVigorOf(v, mine);
  const foeMax = maxVigorOf(v, theirs);
  const threat = bestDamage(v, theirs, foe.stages, mine, me.stages);

  // Switch out of a matchup being lost, into one that is won even after taking a hit on the way in.
  const now = turnsMargin(v, mine, me.stages, theirs, foe.stages, 0);
  if (now < 0) {
    let best: { a: Action; margin: number } | null = null;
    for (const a of switches) {
      const c = me.party[(a as { to: number }).to]!;
      const margin = turnsMargin(v, c, FRESH, theirs, foe.stages, 1);
      if (margin > now + SWITCH_MARGIN && margin > 0 && (!best || margin > best.margin)) best = { a, margin };
    }
    if (best) return best.a;
  }

  const scored: { a: Action; score: number }[] = [];
  for (const a of legal) {
    if (a.kind !== 'move' && a.kind !== 'scramble') continue;
    const move = detailsOf(v, mine, a)!;
    const dealt = expectedDamage(v, mine, me.stages, theirs, foe.stages, move);
    let score = dealt / foeMax;
    // The blow that fells the foe outright is worth more than its damage.
    if (dealt > 0 && dealt >= (theirs.vigor * move.accuracy) / 100 - 1e-9) score += 0.5 * (move.accuracy / 100);
    for (const e of move.effects) {
      if (e.kind === 'recoil') score -= (dealt * e.amount) / 100 / myMax;
      else if (e.kind === 'mend') {
        const healed = Math.min(myMax - mine.vigor, Math.max(1, Math.floor((myMax * e.amount) / 100)));
        const worth = healed / myMax;
        // Mending is pointless when the foe takes back more than it gives.
        score += threat >= healed * 0.9 ? 0 : mine.vigor / myMax <= LOW_VIGOR ? 1.5 * worth + 0.5 : 0.1 * worth;
      } else if (e.stat) {
        const own = e.kind === 'raise';
        const at = e.target === 'foe' ? foe.stages : me.stages;
        const room = own ? MAX_STAGE - at[e.stat] : at[e.stat] + MAX_STAGE;
        const turnsLeft = theirs.vigor / Math.max(1, bestDamage(v, mine, me.stages, theirs, foe.stages));
        if (room > 0 && turnsLeft > 2) score += 0.06 * Math.min(e.amount, room);
      }
    }
    // Spare the move with the fewest uses when two are worth the same.
    if (a.kind === 'move') score += mine.moves[a.slot]!.uses / 1e5;
    scored.push({ a, score });
  }
  const top = Math.max(...scored.map(s => s.score));
  return pick(scored.filter(s => s.score >= top - 1e-9), rng).a;
}

/**
 * One of `legalActions(state, side)`. Throws a sentence when that list is empty (the battle is
 * over, or the side has nothing to decide now). `rng` is optional: without it the choice is a
 * function of the battle alone.
 */
export function chooseOpponentAction(state: Battle, side: SideId, data: BattleData, skill: SkillLevel, rng: () => number = opponentRng(state, side)): Action {
  if (!isSkill(skill)) throw new Error(`opponent: '${String(skill)}' is not a skill level; the levels are ${SKILLS.join(', ')}`);
  const legal = legalActions(state, side);
  if (legal.length === 0) throw new Error(`opponent: side ${side} has no action to choose now`);
  const v: View = { state, data };
  const side0: BattleSide = state.sides[side];
  if (!alive(side0.party[side0.active]!) && state.phase !== 'replace') return pick(legal, rng);
  if (skill === 'novice') return pick(legal, rng);
  if (state.phase === 'replace') return bench(v, side, legal, rng, skill === 'keen');
  return skill === 'steady' ? steady(v, side, legal, rng) : keen(v, side, legal, rng);
}
