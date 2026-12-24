// Battles inside the simulation. The resolver (src/rules/battle.ts) is pure and decides every
// number; this module only holds the battle in the game state, feeds it the player's choice and a
// seeded opponent's, and carries the result back to the party. Because the battle is part of the
// state, all three views, saves and replays agree on it, and while one is on the world stands still:
// the player cannot move and time does not pass.
//
// Life of a battle:
//   begin   an `encounter` event (or a script's `battle` step) raised in a step starts one, if the
//           project has species and the party has a creature able to act;
//   play    each step takes the `battle` choice of the intent, asks the opponent's policy for the
//           other side, resolves the turn and queues a `battle-turn` event with what happened;
//   leave   a finished battle stays in the state, so a presentation can still tell its last events,
//           until a `confirm` arrives: then the surviving party goes back and the battle is gone.

import type { Project } from '../content/project.ts';
import { createRng } from '../core/rng.ts';
import type { Rules } from '../rules/ruleset.ts';
import { MAX_BATTLE_ITEMS } from '../rules/battle-items.ts';
import { type Action, type Battle, type BattleData, type BattleEvent, type BattleKind, type SideId, canCapture, choose, legalActions, startBattle } from '../rules/battle.ts';
import { MAX_KNOWN_MOVES, MAX_LEVEL, createCreature, moveDetails, statsOf } from '../rules/creature.ts';
import { anyCanAct, creatureProblems, noteHeld, recordSighting } from '../rules/party.ts';
import { advanceRng } from '../world/encounters.ts';
import { regionAt } from '../world/map.ts';
import { applyCapture } from './capture.ts';
import { changeItem } from './flags.ts';
import { chooseOpponentAction as chooseSkilledAction } from '../rules/opponent.ts';
import { challengeOf, challengerLost, challengerWon } from './challengers.ts';
import { applyGrowth } from './growth.ts';
import { recoverFromDefeat } from './rest.ts';
import type { GameState, Intent } from './state.ts';
import { switchView } from './view.ts';

/** What a battle reads from a project, with the names a screen shows. Built from the project; never saved. */
export interface BattleKit extends BattleData {
  readonly speciesNames: Readonly<Record<string, string>>;
  readonly moveNames: Readonly<Record<string, string>>;
}

/** A lookup table that does not inherit from `Object.prototype`, so an id such as `constructor` is missing rather than found. */
const keyed = <V>(pairs: readonly (readonly [string, V])[]): Readonly<Record<string, V>> => {
  const out: Record<string, V> = Object.create(null);
  for (const [key, value] of pairs) out[key] = value;
  return out;
};

export const battleKitOf = (project: Pick<Project, 'species' | 'moves'> & { readonly items?: Project['items'] }, rules?: Rules): BattleKit => ({
  ...(project.items ? { items: project.items } : {}),
  ...(rules ? { rules } : {}),
  species: keyed(project.species.map(s => [s.id, s] as const)),
  moves: keyed(project.moves.map(m => [m.id, m] as const)),
  speciesNames: keyed(project.species.map(s => [s.id, s.name] as const)),
  moveNames: keyed(project.moves.map(m => [m.id, m.name] as const)),
});

export interface Opponent {
  readonly species: string;
  readonly level: number;
}

/** `count` numbers from the game's encounter generator, as whole numbers of 32 bits; the generator moves on past them. */
function drawFromEncounters(state: GameState, count: number): number[] {
  const next = createRng(state.encounters.rng);
  const out = Array.from({ length: count }, () => Math.floor(next() * 4294967296));
  state.encounters.rng = advanceRng(state.encounters.rng, count);
  return out;
}

/**
 * Begin a battle against one creature of `opponent`'s species and level. Both seeds (the creature's
 * variation and the battle's own generator) come from the game's seeded encounter generator, so an
 * encounter roll and the battle that follows it are one deterministic sequence. Returns false, and
 * changes nothing, when the game has no battle data, a battle is already on, nothing in the party can
 * act, or the opponent is not one this project has.
 */
export function beginBattle(state: GameState, opponent: Opponent, kind: BattleKind = 'wild', party: readonly Opponent[] = [opponent]): boolean {
  const kit = state.battleData;
  if (!kit || state.battle !== null || !anyCanAct(state.party)) return false;
  const species = kit.species[opponent.species];
  if (!species || !Number.isInteger(opponent.level) || opponent.level < 1 || opponent.level > MAX_LEVEL) return false;
  // A challenger brings a whole party; every member must be one this project has, or no battle begins.
  if (party.length === 0 || party.some(m => !kit.species[m.species] || !Number.isInteger(m.level) || m.level < 1 || m.level > MAX_LEVEL)) return false;
  const seeds = drawFromEncounters(state, party.length + 1);
  const foe = party.map((m, i) => createCreature(kit.species[m.species]!, m.level, seeds[i]!, kit.moves, state.rules.experience));
  state.battle = startBattle({ kind, player: state.party, foe, seed: seeds[party.length]! }, kit);
  state.events.push({ type: 'battle-started', kind, species: opponent.species, level: opponent.level });
  return true;
}

/** Mixes a battle's seed with where it stands, so the opponent's choice is a fixed function of the battle. */
const policySeed = (battle: Battle): number =>
  (Math.imul(battle.rng.seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(battle.turn + 1, 0xc2b2ae35) ^ Math.imul(battle.rng.draws + 1, 0x27d4eb2f) ^ (battle.phase === 'replace' ? 0x165667b1 : 0)) >>> 0;

/**
 * The opponent's choice: one of its legal actions, uniformly, from a generator seeded by the battle's
 * own seed and where it stands (turn and draws made). It reads the battle and changes nothing, so the
 * same battle always gets the same choice. This is the one place to put a smarter policy; the rest of
 * the module only asks for an action. Null when the opponent has nothing to choose now.
 */
export function chooseOpponentAction(battle: Battle, data: BattleData): Action | null {
  void data;
  const legal = legalActions(battle, 1);
  if (legal.length === 0) return null;
  return legal[Math.floor(createRng(policySeed(battle))() * legal.length)]!;
}

/** What the capture rule reads from the world: how well each species is known, and the hue the lens takes from the region the player stands in. */
function captureContext(state: GameState): { knowledge: Record<string, number>; lensHue: number } {
  const knowledge: Record<string, number> = {};
  for (const [id, k] of Object.entries(state.knowledge)) knowledge[id] = k.value;
  return { knowledge, lensHue: regionAt(state.map, Math.floor(state.player.x), Math.floor(state.player.y)).hue };
}

/** Resolve one step with the player's `own` action (null when the player owes none), then any replacement the opponent alone owes. */
function play(state: GameState, own: Action | null): readonly BattleEvent[] {
  const from = state.battle;
  const kit = state.battleData;
  if (!from || !kit) throw new Error('battle: there is no battle to act in');
  if (from.phase === 'ended') throw new Error('battle: the battle is over; confirm to leave it');
  const events: BattleEvent[] = [];
  let now: Battle = from;
  let mine = now.phase === 'replace' && !now.pending.includes(0) ? null : own;
  // A bag item is spent when it has been used, and only then; one the player does not hold is refused before anything resolves.
  const spent = own?.kind === 'item' ? kit.items?.[own.index]?.id : undefined;
  if (spent !== undefined && (state.progress.inventory[spent] ?? 0) < 1) throw new Error(`battle: there is no '${spent}' in the bag to use`);
  do {
    // A challenger plays at its own skill (src/rules/opponent.ts); a wild creature picks among what it may do.
    const challenge = challengeOf(state);
    const foe = now.phase === 'replace' && !now.pending.includes(1) ? null : challenge ? (legalActions(now, 1).length === 0 ? null : chooseSkilledAction(now, 1, kit, challenge.skill)) : chooseOpponentAction(now, kit);
    const result = choose(now, [mine, foe], { ...kit, ...captureContext(state) });
    events.push(...result.events);
    now = result.state;
    mine = null;
    // A fallen opposing creature is replaced at once: the player has nothing to decide.
  } while (now.phase === 'replace' && !now.pending.includes(0));
  state.battle = now;
  if (spent !== undefined) changeItem(state, spent, -1);
  state.events.push({ type: 'battle-turn', from, events });
  return events;
}

/**
 * The player's action in the battle on. Throws a sentence when there is no battle, it is over, or the
 * action is not legal now. Returns what happened, in order; the same events are queued as `battle-turn`.
 */
export const submitBattleAction = (state: GameState, action: Action): readonly BattleEvent[] => play(state, action);

/** Leave a finished battle: the surviving party goes back, the opponents are noted as seen, a script waiting on the battle goes on. */
export function endBattle(state: GameState): void {
  const battle = state.battle;
  if (!battle || battle.phase !== 'ended' || battle.outcome === null) throw new Error('battle: only a finished battle can be left');
  state.party = battle.sides[0].party;
  // A captured creature joins the party or storage, and a first capture is a deed (src/sim/capture.ts).
  if (battle.outcome === 'captured') {
    const caught = battle.sides[1].party[battle.sides[1].active];
    if (caught) applyCapture(state, caught, { x: state.player.x, y: state.player.y });
  }
  let book = state.knowledge;
  for (const c of battle.sides[1].party) book = recordSighting(book, c.species);
  state.knowledge = noteHeld(book, [...state.party, ...state.storage]);
  state.battle = null;
  // A challenger who lost remembers it and says so; one who won stands ready to challenge again.
  const challenge = challengeOf(state);
  if (challenge) {
    if (battle.outcome === 'won') challengerLost(state, challenge.id);
    else challengerWon(state, challenge.id);
  }
  releaseScript(state);
  state.events.push({ type: 'battle-ended', outcome: battle.outcome });
  // Levels gained in the battle may have made a creature ready to change form (src/sim/growth.ts).
  applyGrowth(state);
  // A lost battle sends the player back to the last place rested and heals the party (src/sim/rest.ts).
  if (battle.outcome === 'lost') recoverFromDefeat(state);
}

/** A script that asked to wait for its battle goes on. */
function releaseScript(state: GameState): void {
  const runner = state.progress.runner;
  if (runner.waiting === 'battle') Object.assign(runner, { waiting: null, pc: runner.pc + 1 });
}

/** One step while a battle is on: only a view switch, the player's choice and the confirm that leaves a finished battle count. */
export function stepBattle(state: GameState, intent: Intent): void {
  const battle = state.battle;
  if (!battle) return;
  switchView(state, intent);
  if (battle.phase === 'ended') {
    if (intent.confirm) endBattle(state);
  } else if (intent.battle) play(state, intent.battle);
  else if (battle.phase === 'replace' && !battle.pending.includes(0)) play(state, null);
}

/**
 * After a step: begin the battle that an `encounter` or `battle-requested` event raised since the step
 * began (index `from` of the event list). The first one that can begin does; a script that waits for a
 * battle that cannot begin (nothing able to fight) is not left waiting for ever.
 */
export function startBattleFromEvents(state: GameState, from: number): void {
  if (!state.battleData) return;
  const end = state.events.length;
  for (let i = from; i < end; i++) {
    const event = state.events[i]!;
    const opponent = event.type === 'encounter' ? { species: event.species, level: event.level } : event.type === 'battle-requested' ? event.opponent : null;
    if (!opponent) continue;
    const asked = event.type === 'battle-requested' && event.party ? event.party : undefined;
    if (asked ? beginBattle(state, opponent, 'trainer', asked) : beginBattle(state, opponent)) return;
    if (event.type === 'battle-requested' && state.battle === null) releaseScript(state);
  }
}

// ---- Recording ---------------------------------------------------------------------

/** The code of the item action with position 0 in the project's items; positions 0 to MAX_BATTLE_ITEMS - 1 take codes 20 to 59. */
export const ITEM_CODE_BASE = 20;

/** A battle choice as one whole number, for the recording format: 0 none, 1 to 4 a move by position, 5 scramble, 6 run, 7 capture, 11 to 16 a switch to a party position, 20 to 59 a bag item by its position in the project's items. */
export const encodeBattleAction = (a: Action): number => (a.kind === 'move' ? 1 + a.slot : a.kind === 'scramble' ? 5 : a.kind === 'run' ? 6 : a.kind === 'capture' ? 7 : a.kind === 'item' ? ITEM_CODE_BASE + a.index : 11 + a.to);

/** Whether `code` is one `encodeBattleAction` can make (or 0, none). */
export const isBattleCode = (code: number): boolean => code === 0 || (Number.isInteger(code) && ((code >= 1 && code <= 1 + MAX_KNOWN_MOVES - 1) || code === 5 || code === 6 || code === 7 || (code >= 11 && code <= 16) || (code >= ITEM_CODE_BASE && code < ITEM_CODE_BASE + MAX_BATTLE_ITEMS)));

/** The choice a code stands for; undefined for 0 and for anything else. */
export function decodeBattleAction(code: number): Action | undefined {
  if (code === 0 || !isBattleCode(code)) return undefined;
  return code <= 4 ? { kind: 'move', slot: code - 1 } : code === 5 ? { kind: 'scramble' } : code === 6 ? { kind: 'run' } : code === 7 ? { kind: 'capture' } : code >= ITEM_CODE_BASE ? { kind: 'item', index: code - ITEM_CODE_BASE } : { kind: 'switch', to: code - 11 };
}

// ---- What a screen shows -----------------------------------------------------------

export interface MoveView {
  id: string;
  name: string;
  uses: number;
  maxUses: number;
  power: number;
  accuracy: number;
}

export interface CreatureView {
  species: string;
  name: string;
  hue: number | null;
  level: number;
  vigor: number;
  maxVigor: number;
  moves: MoveView[];
}

export interface SideView {
  party: CreatureView[];
  /** Position in `party` of the creature in play. */
  active: number;
}

/** A battle with the names and totals a presentation needs, as plain data it may copy and edit while it plays events back. */
export interface BattleView {
  kind: BattleKind;
  phase: Battle['phase'];
  outcome: Battle['outcome'];
  turn: number;
  pending: SideId[];
  sides: [SideView, SideView];
  /** What the player may do now (side 0). */
  legal: Action[];
}

/** The view of a battle. Pure: the same battle gives the same view. */
export function viewBattle(battle: Battle, kit: BattleKit): BattleView {
  const side = (i: SideId): SideView => ({
    active: battle.sides[i].active,
    party: battle.sides[i].party.map(c => {
      const species = kit.species[c.species];
      return {
        species: c.species,
        name: kit.speciesNames[c.species] ?? c.species,
        hue: species?.hue ?? null,
        level: c.level,
        vigor: c.vigor,
        maxVigor: species ? statsOf(c, species).vigor : c.vigor,
        moves: c.moves.map(m => {
          const def = kit.moves[m.id];
          const d = def ? moveDetails(def) : null;
          return { id: m.id, name: kit.moveNames[m.id] ?? m.id, uses: m.uses, maxUses: d?.uses ?? m.uses, power: d?.power ?? 0, accuracy: d?.accuracy ?? 100 };
        }),
      };
    }),
  });
  return {
    kind: battle.kind, phase: battle.phase, outcome: battle.outcome, turn: battle.turn, pending: [...battle.pending],
    sides: [side(0), side(1)], legal: [...legalActions(battle, 0), ...(canCapture(battle, 0) ? [{ kind: 'capture' } as const] : [])],
  };
}

/** A short plain summary of the battle on, for a console or a log; null when there is none. */
export function summarizeBattle(state: GameState): { phase: string; outcome: string | null; turn: number; kind: string; actives: { side: SideId; species: string; level: number; vigor: number; maxVigor: number }[]; legal: Action[] } | null {
  if (!state.battle || !state.battleData) return null;
  const view = viewBattle(state.battle, state.battleData);
  const actives = ([0, 1] as SideId[]).map(side => {
    const c = view.sides[side].party[view.sides[side].active]!;
    return { side, species: c.species, level: c.level, vigor: c.vigor, maxVigor: c.maxVigor };
  });
  return { phase: view.phase, outcome: view.outcome, turn: view.turn, kind: view.kind, actives, legal: view.legal };
}

// ---- Loading -----------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max = Infinity): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** Every reason a saved battle cannot be resumed with this project's species and moves; empty when it can. */
export function battleProblems(value: unknown, kit: BattleKit | null): string[] {
  if (!isObj(value)) return ['battle must be an object'];
  if (!kit) return ['the save holds a battle, but this project has no species or moves to fight with'];
  const why: string[] = [];
  if (value.kind !== 'wild' && value.kind !== 'trainer') why.push("battle.kind must be 'wild' or 'trainer'");
  if (value.lensShift !== undefined && !isInt(value.lensShift, 1, 50)) why.push('battle.lensShift must be a whole number from 1 to 50 when present');
  if (!isInt(value.turn, 1)) why.push('battle.turn must be a whole number of at least 1');
  if (value.phase !== 'choose' && value.phase !== 'replace' && value.phase !== 'ended') why.push("battle.phase must be 'choose', 'replace' or 'ended'");
  if (value.outcome !== null && value.outcome !== 'won' && value.outcome !== 'lost' && value.outcome !== 'fled' && value.outcome !== 'captured') why.push("battle.outcome must be null, 'won', 'lost' or 'fled'");
  if (value.phase === 'ended' && value.outcome === null) why.push('a finished battle must have an outcome');
  if (!Array.isArray(value.pending) || value.pending.some(p => p !== 0 && p !== 1)) why.push('battle.pending must list sides 0 and 1');
  if (!Array.isArray(value.fought) || value.fought.some(f => !isInt(f, 0))) why.push('battle.fought must list party positions');
  const rng = value.rng;
  if (!isObj(rng) || !isInt(rng.seed, -(2 ** 31), 2 ** 32) || !isInt(rng.draws, 0)) why.push('battle.rng must have a whole seed and a count of draws');
  if (!Array.isArray(value.sides) || value.sides.length !== 2) return [...why, 'battle.sides must hold two sides'];
  value.sides.forEach((s: unknown, i) => {
    const at = `battle.sides[${i}]`;
    if (!isObj(s)) return void why.push(`${at} must be an object`);
    const party = s.party;
    if (!Array.isArray(party) || party.length < 1 || party.length > 6) return void why.push(`${at}.party must hold 1 to 6 creatures`);
    party.forEach((c: unknown, k) => {
      const found = creatureProblems(c, `${at}.party[${k}]`);
      why.push(...found);
      if (found.length > 0 || !isObj(c)) return;
      if (!Object.hasOwn(kit.species, c.species as string)) why.push(`${at}.party[${k}] is a '${String(c.species)}', which this project does not have`);
      for (const m of c.moves as { id: string }[]) if (!Object.hasOwn(kit.moves, m.id)) why.push(`${at}.party[${k}] knows '${m.id}', which this project does not have`);
    });
    if (!isInt(s.active, 0, party.length - 1)) why.push(`${at}.active must be a position in the party`);
    if (!isInt(s.runAttempts, 0)) why.push(`${at}.runAttempts must be zero or more`);
    const st = s.stages;
    if (!isObj(st) || (['force', 'guard', 'pace'] as const).some(k => !isInt(st[k], -6, 6))) why.push(`${at}.stages must give force, guard and pace from -6 to 6`);
  });
  return why;
}
