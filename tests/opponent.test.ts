import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/core/rng.ts';
import { choose, legalActions, startBattle, type Action, type Battle, type BattleData, type SideId } from '../src/rules/battle.ts';
import { createCreature, statsOf, type Creature, type MoveData } from '../src/rules/creature.ts';
import { SKILLS, chooseOpponentAction, isSkill, opponentRng, type SkillLevel } from '../src/rules/opponent.ts';
import { readProject } from './support/project.ts';

const { stored } = readProject();
const baseMoves: Record<string, MoveData> = Object.fromEntries(stored.moves.map((m: MoveData) => [m.id, m]));
const extra: Record<string, MoveData> = {
  mend: { id: 'mend', hue: null, power: 0, category: 'support', effects: [{ kind: 'mend', amount: 50 }], uses: 3 },
  rally: { id: 'rally', hue: null, power: 0, category: 'support', effects: [{ kind: 'raise', stat: 'force', amount: 2 }] },
  sap: { id: 'sap', hue: null, power: 0, category: 'support', effects: [{ kind: 'lower', stat: 'guard', amount: 3 }] },
  once: { id: 'once', hue: null, power: 30, uses: 1 },
  heavy: { id: 'heavy', hue: null, power: 120, accuracy: 70, effects: [{ kind: 'recoil', amount: 50 }] },
};
const data: BattleData = {
  species: Object.fromEntries(stored.species.map((s: any) => [s.id, s])),
  moves: { ...baseMoves, ...extra },
};
const ids = Object.keys(data.species);
const moveIds = Object.keys(data.moves);
const make = (id: string, level: number, seed = 1, moves?: string[]): Creature => {
  const c = createCreature(data.species[id]!, level, seed, data.moves);
  return moves ? { ...c, moves: moves.map(m => ({ id: m, uses: data.moves[m]!.uses ?? 20 })) } : c;
};
const same = (a: Action, b: Action): boolean => a.kind === b.kind && (a.kind !== 'move' || (b.kind === 'move' && a.slot === b.slot)) && (a.kind !== 'switch' || (b.kind === 'switch' && a.to === b.to));
const isLegal = (state: Battle, side: SideId, action: Action): boolean => legalActions(state, side).some(l => same(l, action));
const asSide = (state: Battle, side: SideId, patch: (c: Creature) => Creature): Battle => {
  const sides = [state.sides[0], state.sides[1]] as [Battle['sides'][0], Battle['sides'][0]];
  sides[side] = { ...sides[side], party: sides[side].party.map((c, i) => (i === sides[side].active ? patch(c) : c)) };
  return { ...state, sides };
};

/** A random party: species, levels and (sometimes) odd move sets such as a creature down to its last uses. */
function randomParty(pick: () => number, seed: number): Creature[] {
  return Array.from({ length: 1 + Math.floor(pick() * 4) }, (_, i) => {
    const moves = pick() < 0.5 ? undefined : Array.from({ length: 1 + Math.floor(pick() * 4) }, () => moveIds[Math.floor(pick() * moveIds.length)]!).filter((m, k, all) => all.indexOf(m) === k);
    const c = make(ids[Math.floor(pick() * ids.length)]!, 1 + Math.floor(pick() * 30), seed * 10 + i, moves);
    return pick() < 0.2 ? { ...c, moves: c.moves.map(m => ({ ...m, uses: Math.floor(pick() * 3) })) } : c;
  });
}

/** Both sides play `skillOf`'s skills until the battle ends; `visit` sees every state before a choice. */
function play(seed: number, skillOf: (side: SideId) => SkillLevel, visit?: (b: Battle) => void): Battle {
  const pick = createRng(seed * 7919);
  const kind = seed % 2 === 0 ? 'trainer' : 'wild';
  const foe = randomParty(pick, seed + 1000);
  let b = startBattle({ kind, player: randomParty(pick, seed), foe: kind === 'wild' ? [foe[0]!] : foe, seed }, data);
  for (let n = 0; b.phase !== 'ended'; n++) {
    assert.ok(n < 3000, `seed ${seed} did not end`);
    visit?.(b);
    const act = (side: SideId): Action | null => (legalActions(b, side).length > 0 ? chooseOpponentAction(b, side, data, skillOf(side)) : null);
    b = choose(b, [act(0), act(1)], data).state;
  }
  return b;
}

test('the policy never chooses an illegal action, at any level, in many random battle states', () => {
  let states = 0;
  let replaces = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const rolls = createRng(seed);
    play(seed, () => SKILLS[Math.floor(rolls() * 3)]!, b => {
      for (const side of [0, 1] as SideId[]) {
        if (legalActions(b, side).length === 0) continue;
        for (const skill of SKILLS) {
          for (const rng of [undefined, createRng(seed + states)]) {
            const action = chooseOpponentAction(b, side, data, skill, rng);
            assert.ok(isLegal(b, side, action), `seed ${seed} turn ${b.turn} ${skill}: ${JSON.stringify(action)} is not legal`);
            if (skill !== 'novice' && action.kind === 'run') assert.fail('only a novice would run');
          }
        }
        states++;
        if (b.phase === 'replace') replaces++;
      }
    });
  }
  assert.ok(states > 1000, `${states} states checked`);
  assert.ok(replaces > 20, `${replaces} of them asked for a replacement`);
});

test('a battle played to the end by every pairing of skills ends with an outcome', () => {
  for (const a of SKILLS) {
    for (const b of SKILLS) {
      for (let seed = 1; seed <= 25; seed++) {
        const end = play(seed, side => (side === 0 ? a : b));
        assert.equal(end.phase, 'ended');
        assert.ok(end.outcome === 'won' || end.outcome === 'lost' || end.outcome === 'fled', `${a} v ${b} seed ${seed}`);
      }
    }
  }
});

test('the choice is a function of the battle, leaves it untouched and follows an rng given', () => {
  const b = startBattle({ kind: 'trainer', player: [make('cindrel', 9, 1), make('brookit', 9, 2)], foe: [make('fernwick', 9, 3, ['nudge', 'frond-lash', 'rally', 'sap']), make('mistling', 7, 4)], seed: 11 }, data);
  const frozen = structuredClone(b);
  for (const skill of SKILLS) {
    assert.deepEqual(chooseOpponentAction(b, 1, data, skill), chooseOpponentAction(b, 1, data, skill), skill);
    assert.deepEqual(chooseOpponentAction(b, 1, data, skill, createRng(5)), chooseOpponentAction(b, 1, data, skill, createRng(5)));
  }
  assert.deepEqual(b, frozen);
  assert.notEqual(opponentRng(b, 0)(), opponentRng(b, 1)(), 'the two sides draw differently');
  const seen = new Set<string>();
  for (let s = 0; s < 60; s++) seen.add(JSON.stringify(chooseOpponentAction(b, 1, data, 'novice', createRng(s))));
  assert.ok(seen.size > 1, 'a novice with different draws chooses differently');
});

test('a novice picks uniformly among the legal actions', () => {
  const b = startBattle({ kind: 'trainer', player: [make('cindrel', 9)], foe: [make('fernwick', 9, 3), make('brookit', 9, 4), make('mistling', 9, 5)], seed: 3 }, data);
  const legal = legalActions(b, 1);
  assert.equal(legal.filter(a => a.kind === 'switch').length, 2);
  const counts = new Map<string, number>();
  const rng = createRng(99);
  for (let i = 0; i < 4000; i++) {
    const key = JSON.stringify(chooseOpponentAction(b, 1, data, 'novice', rng));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  assert.equal(counts.size, legal.length);
  const share = 4000 / legal.length;
  for (const n of counts.values()) assert.ok(n > share * 0.8 && n < share * 1.2, `uneven: ${[...counts.values()]}`);
});

test('a steady opponent takes the hue advantage, does not waste a mend at full vigor, and never switches by choice', () => {
  // Brook blue (208) strikes fern green (128) hard: cold-spill beats nudge, which is even against anything.
  const wide = startBattle({ kind: 'trainer', player: [make('fernwick', 10)], foe: [make('brookit', 10, 2, ['nudge', 'cold-spill']), make('cindrel', 10, 3)], seed: 4 }, data);
  for (let s = 0; s < 40; s++) {
    const a = chooseOpponentAction(wide, 1, data, 'steady', createRng(s));
    assert.ok(a.kind === 'move', 'attacks rather than switching');
  }
  const picks = new Map<number, number>();
  for (let s = 0; s < 200; s++) {
    const a = chooseOpponentAction(wide, 1, data, 'steady', createRng(s)) as Extract<Action, { kind: 'move' }>;
    picks.set(a.slot, (picks.get(a.slot) ?? 0) + 1);
  }
  assert.ok((picks.get(1) ?? 0) > 150, `cold-spill chosen ${picks.get(1)} of 200`);

  const full = startBattle({ kind: 'trainer', player: [make('brookit', 10)], foe: [make('mistling', 10, 2, ['mend', 'nudge'])], seed: 4 }, data);
  for (const skill of ['steady', 'keen'] as const) for (let s = 0; s < 40; s++) {
    assert.deepEqual(chooseOpponentAction(full, 1, data, skill, createRng(s)), { kind: 'move', slot: 1 }, `${skill} keeps its mend for when it is needed`);
  }
});

test('a keen opponent mends when low, and not when the foe would undo it or when it is well', () => {
  const foe = (level: number): Battle => startBattle({ kind: 'trainer', player: [make('mistling', level, 1, ['nudge'])], foe: [make('mistling', 12, 2, ['mend', 'nudge'])], seed: 8 }, data);
  const low = (b: Battle): Battle => asSide(b, 1, c => ({ ...c, vigor: Math.floor(statsOf(c, data.species[c.species]!).vigor * 0.25) }));
  for (let s = 0; s < 20; s++) assert.deepEqual(chooseOpponentAction(low(foe(3)), 1, data, 'keen', createRng(s)), { kind: 'move', slot: 0 }, 'weak foe, low vigor: mend');
  assert.deepEqual(chooseOpponentAction(foe(3), 1, data, 'keen'), { kind: 'move', slot: 1 }, 'at full vigor it attacks');
  const hurt = asSide(foe(3), 1, c => ({ ...c, vigor: Math.floor(statsOf(c, data.species[c.species]!).vigor * 0.6) }));
  assert.deepEqual(chooseOpponentAction(hurt, 1, data, 'keen'), { kind: 'move', slot: 1 }, 'not low enough to mend');
  const crushed = low(foe(40));
  assert.deepEqual(chooseOpponentAction(crushed, 1, data, 'keen'), { kind: 'move', slot: 1 }, 'a mend the foe undoes in one blow is not worth a use');
});

test('a keen opponent leaves a lost matchup for a won one, and a steady one stays', () => {
  // Fern green strikes ember orange hard; the brook-hued bench member answers fern green in kind.
  const b = startBattle({ kind: 'trainer', player: [make('fernwick', 14, 1, ['nudge', 'frond-lash'])], foe: [make('cindrel', 14, 2, ['nudge', 'coal-breath']), make('brookit', 14, 3)], seed: 5 }, data);
  const action = chooseOpponentAction(b, 1, data, 'keen');
  assert.deepEqual(action, { kind: 'switch', to: 1 });
  assert.equal(chooseOpponentAction(b, 1, data, 'steady').kind, 'move');
  const even = startBattle({ kind: 'trainer', player: [make('cindrel', 14, 2)], foe: [make('cindrel', 14, 2), make('brookit', 14, 3)], seed: 5 }, data);
  assert.equal(chooseOpponentAction(even, 1, data, 'keen').kind, 'move', 'an even matchup is not worth a free hit');
  const alone = startBattle({ kind: 'trainer', player: [make('fernwick', 14)], foe: [make('cindrel', 14, 2)], seed: 5 }, data);
  assert.equal(chooseOpponentAction(alone, 1, data, 'keen').kind, 'move', 'with no one to switch to it fights on');
});

test('a replacement is a switch, the best fit for a careful opponent; a side with nothing to choose is refused', () => {
  const b = startBattle({ kind: 'trainer', player: [make('fernwick', 14, 1, ['nudge', 'frond-lash'])], foe: [make('cindrel', 14, 2), make('mistling', 14, 3), make('brookit', 14, 4)], seed: 5 }, data);
  const fainted = { ...asSide(b, 1, c => ({ ...c, vigor: 0 })), phase: 'replace' as const, pending: [1] as SideId[] };
  for (const skill of SKILLS) assert.equal(chooseOpponentAction(fainted, 1, data, skill).kind, 'switch', skill);
  assert.deepEqual(chooseOpponentAction(fainted, 1, data, 'keen'), { kind: 'switch', to: 2 }, 'the brook-hued creature fares best against fern green');
  assert.throws(() => chooseOpponentAction(fainted, 0, data, 'keen'), /no action to choose/);
  assert.throws(() => chooseOpponentAction(b, 1, data, 'cunning' as SkillLevel), /not a skill level/);
  assert.ok(isSkill('keen') && !isSkill('cunning'));
});

/** Wins for `skill` against `rival` over `n` seeded battles of even parties, each fought from both sides. */
function winRate(skill: SkillLevel, rival: SkillLevel, n: number): number {
  let wins = 0;
  for (let seed = 1; seed <= n; seed++) {
    const pick = createRng(seed * 31 + 7);
    const size = 2 + (seed % 3);
    const mine = Array.from({ length: size }, (_, i) => make(ids[Math.floor(pick() * ids.length)]!, 8 + Math.floor(pick() * 8), seed * 10 + i));
    const theirs = mine.map((c, i) => make(c.species, c.level, seed * 10 + i + 500));
    for (const swap of [false, true]) {
      let b = startBattle({ kind: 'trainer', player: swap ? theirs : mine, foe: swap ? mine : theirs, seed: seed * 2 + (swap ? 1 : 0) }, data);
      const skillOf = (side: SideId): SkillLevel => ((side === 0) !== swap ? skill : rival);
      for (let k = 0; b.phase !== 'ended'; k++) {
        assert.ok(k < 3000);
        const act = (side: SideId): Action | null => (legalActions(b, side).length > 0 ? chooseOpponentAction(b, side, data, skillOf(side)) : null);
        b = choose(b, [act(0), act(1)], data).state;
      }
      if ((b.outcome === 'won') !== swap) wins++;
    }
  }
  return wins / (2 * n);
}

test('skill pays: over seeded even battles keen beats novice, steady beats novice, keen beats steady', () => {
  const keenVsNovice = winRate('keen', 'novice', 300);
  const steadyVsNovice = winRate('steady', 'novice', 300);
  const keenVsSteady = winRate('keen', 'steady', 300);
  console.log(`# win rates over 600 battles each: keen v novice ${keenVsNovice.toFixed(3)}, steady v novice ${steadyVsNovice.toFixed(3)}, keen v steady ${keenVsSteady.toFixed(3)}`);
  assert.ok(keenVsNovice > 0.85, `keen v novice ${keenVsNovice}`);
  assert.ok(steadyVsNovice > 0.8, `steady v novice ${steadyVsNovice}`);
  assert.ok(keenVsSteady > 0.55, `keen v steady ${keenVsSteady}`);
});
