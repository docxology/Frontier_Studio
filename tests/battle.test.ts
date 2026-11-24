import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/core/rng.ts';
import { validateProject } from '../src/content/project.ts';
import {
  MAX_STAGE, baseDamage, checkMoves, choose, legalActions, runChance, stagedStat, startBattle,
  type Action, type Battle, type BattleData, type BattleEvent, type SideId,
} from '../src/rules/battle.ts';
import { createCreature, statsOf, type Creature, type MoveData } from '../src/rules/creature.ts';
import { readProject } from './support/project.ts';

const { stored } = readProject();
const baseMoves: Record<string, MoveData> = Object.fromEntries(stored.moves.map((m: MoveData) => [m.id, m]));
const extra: Record<string, MoveData> = {
  wobble: { id: 'wobble', hue: null, power: 40, accuracy: 1 },
  rally: { id: 'rally', hue: null, power: 0, category: 'support', effects: [{ kind: 'raise', stat: 'force', amount: 2 }] },
  rally6: { id: 'rally6', hue: null, power: 0, category: 'support', effects: [{ kind: 'raise', stat: 'force', amount: 6 }] },
  sap: { id: 'sap', hue: null, power: 0, category: 'support', effects: [{ kind: 'lower', stat: 'guard', amount: 3 }] },
  mend: { id: 'mend', hue: null, power: 0, category: 'support', effects: [{ kind: 'mend', amount: 50 }] },
  once: { id: 'once', hue: null, power: 30, uses: 1 },
  heavy: { id: 'heavy', hue: null, power: 200, effects: [{ kind: 'recoil', amount: 50 }] },
};
const data: BattleData = {
  species: Object.fromEntries(stored.species.map((s: any) => [s.id, s])),
  moves: { ...baseMoves, ...extra },
};
const make = (id: string, level: number, seed = 1, moves?: string[]): Creature => {
  const c = createCreature(data.species[id]!, level, seed, data.moves);
  return moves ? { ...c, moves: moves.map(m => ({ id: m, uses: data.moves[m]!.uses ?? 20 })) } : c;
};
const run = (b: Battle, a0: Action, a1: Action) => choose(b, [a0, a1], data);
const use = (slot: number): Action => ({ kind: 'move', slot });
const types = (events: readonly BattleEvent[]) => events.map(e => e.type);
const only = <T extends BattleEvent['type']>(events: readonly BattleEvent[], type: T) => events.filter((e): e is Extract<BattleEvent, { type: T }> => e.type === type);

test('the same seed and choices give the same battle, event for event, and the state is plain data', () => {
  const play = (seed: number) => {
    let b = startBattle({ kind: 'wild', player: [make('cindrel', 12, 3), make('brookit', 10, 4)], foe: [make('fernwick', 12, 5)], seed }, data);
    const log: BattleEvent[] = [];
    for (let i = 0; i < 40 && b.phase !== 'ended'; i++) {
      const r = b.phase === 'replace' ? choose(b, [legalActions(b, 0)[0] ?? null, legalActions(b, 1)[0] ?? null], data) : run(b, use(i % 2), use(i % 2 === 0 ? 1 : 0));
      log.push(...r.events); b = r.state;
    }
    return { b, log };
  };
  const a = play(77);
  assert.deepEqual(play(77), a);
  assert.ok(a.log.length > 5);
  assert.deepEqual(JSON.parse(JSON.stringify(a.b)), a.b);
  assert.notDeepEqual(play(78).log, a.log);
});

test('the input state is never mutated', () => {
  const b = startBattle({ kind: 'wild', player: [make('cindrel', 8)], foe: [make('fernwick', 8)], seed: 5 }, data);
  const frozen = structuredClone(b);
  run(b, use(1), use(0));
  assert.deepEqual(b, frozen);
});

test('the faster creature acts first, a switch comes before a move, and an exact tie is a seeded draw', () => {
  const fast = make('cindrel', 10);
  const slow = make('brookit', 10);
  assert.ok(statsOf(fast, data.species.cindrel!).pace > statsOf(slow, data.species.brookit!).pace);
  const b = startBattle({ kind: 'trainer', player: [slow, make('mistling', 10)], foe: [fast, make('mistling', 10)], seed: 1 }, data);
  assert.deepEqual(only(run(b, use(0), use(0)).events, 'move').map(e => e.side), [1, 0]);
  const sw = run(b, { kind: 'switch', to: 1 }, use(0));
  assert.deepEqual(types(sw.events).slice(0, 3), ['turn', 'switch', 'move']);
  // Tie: the same creature on both sides; the two seeds below must disagree on who goes first.
  const firsts = new Set<SideId>();
  for (let seed = 0; seed < 20; seed++) {
    const t = startBattle({ kind: 'wild', player: [make('mistling', 10, 1)], foe: [make('mistling', 10, 1)], seed }, data);
    firsts.add(only(run(t, use(0), use(0)).events, 'move')[0]!.side);
  }
  assert.equal(firsts.size, 2);
});

test('hue advantage multiplies damage, and the two directions of a pairing sum to 2', () => {
  const tackle = { ...extra.once!, id: 'a', hue: 128, power: 60, uses: 20 };
  const local: BattleData = { ...data, moves: { ...data.moves, green: tackle, red: { ...tackle, id: 'red', hue: 24 } } };
  const mk = (id: string, m: string) => ({ ...createCreature(local.species[id]!, 20, 2, local.moves), moves: [{ id: m, uses: 20 }] });
  const go = (att: Creature, def: Creature) => choose(startBattle({ kind: 'wild', player: [att], foe: [def], seed: 9 }, local), [use(0), use(0)], local);
  const hits = only(go(mk('fernwick', 'green'), mk('cindrel', 'green')).events, 'hit');
  const strong = hits.find(h => h.side === 0)!;
  const weak = only(go(mk('cindrel', 'red'), mk('fernwick', 'red')).events, 'hit').find(h => h.side === 0)!;
  assert.ok(strong.multiplier !== 1 && weak.multiplier !== 1);
  assert.equal(strong.advantage, strong.multiplier > 1 ? 'strong' : 'weak');
  assert.ok(Math.abs(strong.multiplier + weak.multiplier - 2) < 0.011);
  const even = only(go(mk('fernwick', 'green'), mk('fernwick', 'green')).events, 'hit')[0]!;
  assert.equal(even.multiplier, 1); assert.equal(even.advantage, 'even');
  const achromatic = only(go(mk('fernwick', 'green'), mk('mistling', 'green')).events, 'hit').find(h => h.side === 0)!;
  assert.equal(achromatic.multiplier, 1);
  assert.ok(strong.damage > 0 && strong.spread >= 90 && strong.spread <= 100);
  assert.ok(strong.damage <= strong.maxVigor);
});

test('strike uses force and surge uses pace, both against guard', () => {
  const strike = { id: 'k', hue: null, power: 50, category: 'strike' as const };
  const surge = { ...strike, id: 's', category: 'surge' as const };
  const local: BattleData = { ...data, moves: { ...data.moves, k: strike, s: surge } };
  const fast = { ...createCreature(local.species.cindrel!, 20, 1, local.moves), moves: [{ id: 'k', uses: 9 }, { id: 's', uses: 9 }] };
  const stats = statsOf(fast, local.species.cindrel!);
  assert.ok(stats.pace > stats.force);
  const target = createCreature(local.species.brookit!, 20, 1, local.moves);
  const b = startBattle({ kind: 'wild', player: [fast], foe: [{ ...target, moves: [{ id: 'k', uses: 9 }] }], seed: 3 }, local);
  const dmg = (slot: number) => only(choose(b, [use(slot), use(0)], local).events, 'hit').find(h => h.side === 0)!.damage;
  assert.ok(dmg(1) > dmg(0));
  assert.equal(baseDamage(50, 20, 100, 50), Math.floor((50 * 29 * 100) / (50 * 36)));
});

test('a miss spends the use, does no damage and applies no effects', () => {
  let missed = 0;
  for (let seed = 0; seed < 30 && missed === 0; seed++) {
    const b = startBattle({ kind: 'wild', player: [make('cindrel', 10, 1, ['wobble'])], foe: [make('brookit', 10, 1, ['nudge'])], seed }, data);
    const r = run(b, use(0), use(0));
    const miss = only(r.events, 'miss')[0];
    if (!miss) continue;
    missed++;
    assert.equal(miss.accuracy, 1);
    assert.ok(miss.roll >= 1);
    assert.equal(r.state.sides[0].party[0]!.moves[0]!.uses, 19);
    assert.ok(!only(r.events, 'hit').some(h => h.side === 0));
    assert.equal(r.state.sides[1].party[0]!.vigor, b.sides[1].party[0]!.vigor);
    assert.ok(r.state.sides[0].party[0]!.vigor < b.sides[0].party[0]!.vigor); // the foe still hit back
  }
  assert.ok(missed > 0);
});

test('raise and lower change stages within the bounds and report the real change', () => {
  const b = startBattle({ kind: 'wild', player: [make('cindrel', 10, 1, ['rally6', 'sap'])], foe: [make('brookit', 10, 1, ['nudge'])], seed: 2 }, data);
  const r1 = run(b, use(0), use(0));
  assert.deepEqual(only(r1.events, 'stage').map(e => [e.side, e.stat, e.change, e.stage]), [[0, 'force', 6, 6]]);
  assert.equal(r1.state.sides[0].stages.force, MAX_STAGE);
  const r2 = run(r1.state, use(0), use(0));
  assert.deepEqual(only(r2.events, 'stage').map(e => [e.change, e.stage]), [[0, 6]]);
  const r3 = run(r2.state, use(1), use(0));
  assert.deepEqual(only(r3.events, 'stage').map(e => [e.side, e.stat, e.change]), [[1, 'guard', -3]]);
  assert.equal(r3.state.sides[1].stages.guard, -3);
  assert.equal(stagedStat(40, 6), 100); assert.equal(stagedStat(40, -6), 16); assert.equal(stagedStat(1, -6), 1); assert.equal(stagedStat(40, 99), 100);
});

test('mend restores vigor up to the maximum and recoil costs the user a share of the damage', () => {
  const hurt = { ...make('cindrel', 10, 1, ['mend', 'heavy']) };
  const max = statsOf(hurt, data.species.cindrel!).vigor;
  const b = startBattle({ kind: 'wild', player: [{ ...hurt, vigor: 10 }], foe: [make('brookit', 10, 1, ['nudge'])], seed: 4 }, data);
  const m = only(run(b, use(0), use(0)).events, 'mend')[0]!;
  assert.ok(m.amount > 0 && m.amount <= Math.floor(max / 2) && m.vigor <= max);
  const full = startBattle({ kind: 'wild', player: [hurt], foe: [make('brookit', 10, 1, ['nudge'])], seed: 4 }, data);
  assert.equal(only(run(full, use(0), use(0)).events, 'mend')[0]!.amount, 0);
  const r = run(startBattle({ kind: 'wild', player: [hurt], foe: [make('brookit', 10, 1, ['nudge'])], seed: 4 }, data), use(1), use(0));
  const hit = only(r.events, 'hit').find(h => h.side === 0)!;
  const recoil = only(r.events, 'recoil')[0]!;
  assert.equal(recoil.side, 0);
  assert.equal(recoil.amount, Math.max(1, Math.floor(hit.damage / 2)));
});

test('a faint forces a switch before the next turn, and experience goes to the creatures that fought', () => {
  const strong = { ...make('cindrel', 30, 1, ['heavy']) };
  const b = startBattle({ kind: 'trainer', player: [strong, make('mistling', 5, 2)], foe: [{ ...make('brookit', 5, 1), vigor: 1 }, make('brookit', 5, 2)], seed: 8 }, data);
  const r = run(b, use(0), use(0));
  const t = types(r.events);
  assert.ok(t.indexOf('faint') > t.indexOf('hit') && t.indexOf('experience') > t.indexOf('faint'));
  assert.equal(only(r.events, 'faint')[0]!.side, 1);
  assert.equal(r.state.phase, 'replace'); assert.deepEqual(r.state.pending, [1]); assert.equal(r.state.turn, b.turn + 1);
  assert.deepEqual(only(r.events, 'needs-replacement')[0]!.sides, [1]);
  assert.throws(() => run(r.state, use(0), use(0)), /may not/);
  assert.deepEqual(legalActions(r.state, 1), [{ kind: 'switch', to: 1 }]);
  assert.deepEqual(legalActions(r.state, 0), []);
  const exp = only(r.events, 'experience')[0]!;
  assert.equal(exp.index, 0); assert.ok(exp.amount >= 1);
  assert.equal(r.state.sides[0].party[0]!.experience, strong.experience + exp.amount);
  const after = choose(r.state, [null, { kind: 'switch', to: 1 }], data);
  assert.deepEqual(only(after.events, 'switch').map(e => [e.side, e.forced]), [[1, true]]);
  assert.equal(after.state.phase, 'choose'); assert.equal(after.state.turn, r.state.turn);
  assert.deepEqual(after.state.fought, [0]);
});

test('experience can level a creature up and is reported', () => {
  const b = startBattle({ kind: 'wild', player: [make('cindrel', 1, 1, ['heavy'])], foe: [{ ...make('fernwick', 20, 1, ['sap']), vigor: 1 }], seed: 8 }, data);
  const r = run(b, use(0), use(0));
  const exp = only(r.events, 'experience')[0]!;
  assert.ok(exp.levelsGained > 0 && exp.level === r.state.sides[0].party[0]!.level);
  assert.equal(r.state.outcome, 'won');
});

test('a voluntary switch resets stages and the fainted cannot be chosen', () => {
  const b0 = startBattle({ kind: 'trainer', player: [make('cindrel', 10, 1, ['rally']), make('brookit', 10), { ...make('mistling', 10), vigor: 0 }], foe: [make('brookit', 10, 1, ['nudge'])], seed: 3 }, data);
  const b1 = run(b0, use(0), use(0)).state;
  assert.equal(b1.sides[0].stages.force, 2);
  assert.deepEqual(legalActions(b1, 0).filter(a => a.kind === 'switch'), [{ kind: 'switch', to: 1 }]);
  const r = run(b1, { kind: 'switch', to: 1 }, use(0));
  assert.deepEqual(only(r.events, 'switch').map(e => [e.side, e.from, e.to, e.forced]), [[0, 0, 1, false]]);
  assert.equal(r.state.sides[0].active, 1); assert.equal(r.state.sides[0].stages.force, 0);
  assert.deepEqual(r.state.fought, [0, 1]);
  assert.throws(() => run(b1, { kind: 'switch', to: 2 }, use(0)), /may not/);
  assert.throws(() => run(b1, { kind: 'switch', to: 0 }, use(0)), /may not/);
});

test('running: only in wild battles, only for the player, and it eventually works', () => {
  const trainer = startBattle({ kind: 'trainer', player: [make('mistling', 5)], foe: [make('mistling', 5)], seed: 1 }, data);
  assert.throws(() => run(trainer, { kind: 'run' }, use(0)), /may not/);
  const wild = startBattle({ kind: 'wild', player: [make('mistling', 5)], foe: [make('mistling', 5)], seed: 1 }, data);
  assert.throws(() => run(wild, use(0), { kind: 'run' }), /may not/);
  assert.equal(runChance(50, 50, 0), 50); assert.equal(runChance(10, 90, 0), 10); assert.equal(runChance(10, 90, 6), 100);
  let fled = 0; let failed = 0;
  for (let seed = 0; seed < 40; seed++) {
    let b = startBattle({ kind: 'wild', player: [make('brookit', 20)], foe: [make('cindrel', 20)], seed }, data);
    for (let i = 0; i < 12 && b.phase !== 'ended'; i++) {
      const r = run(b, { kind: 'run' }, use(0));
      const ev = only(r.events, 'run')[0]!;
      assert.ok(ev.chance >= 1 && ev.chance <= 100 && ev.roll >= 0 && ev.roll <= 99);
      if (ev.success) { fled++; assert.equal(r.state.outcome, 'fled'); assert.equal(r.state.phase, 'ended'); assert.equal(types(r.events).at(-1), 'end'); assert.ok(!types(r.events).includes('move')); } else failed++;
      b = r.state;
    }
    assert.equal(b.outcome, 'fled');
  }
  assert.ok(fled === 40 && failed > 0);
});

test('uses run out and the creature falls back to a costly scramble', () => {
  const b0 = startBattle({ kind: 'wild', player: [make('cindrel', 15, 1, ['once'])], foe: [{ ...make('brookit', 40, 1, ['sap']) }], seed: 6 }, data);
  const r1 = run(b0, use(0), use(0));
  assert.equal(r1.state.sides[0].party[0]!.moves[0]!.uses, 0);
  assert.deepEqual(legalActions(r1.state, 0).filter(a => a.kind !== 'switch' && a.kind !== 'run'), [{ kind: 'scramble' }]);
  assert.throws(() => run(r1.state, use(0), use(0)), /may not/);
  const r2 = run(r1.state, { kind: 'scramble' }, use(0));
  const m = only(r2.events, 'move').find(e => e.side === 0)!;
  assert.equal(m.move, 'scramble'); assert.equal(m.usesLeft, null);
  const hit = only(r2.events, 'hit').find(h => h.side === 0)!;
  const recoil = only(r2.events, 'recoil')[0]!;
  assert.equal(recoil.amount, Math.max(1, Math.floor(hit.damage / 4)));
});

test('both outcomes: winning by emptying the opponent, losing by being emptied', () => {
  const won = run(startBattle({ kind: 'wild', player: [make('cindrel', 30, 1, ['heavy'])], foe: [{ ...make('mistling', 3), vigor: 1 }], seed: 1 }, data), use(0), use(0));
  assert.equal(won.state.outcome, 'won'); assert.equal(won.state.phase, 'ended');
  assert.deepEqual(types(won.events).slice(-4), ['recoil', 'faint', 'experience', 'end']);
  assert.equal(types(won.events).at(-1), 'end');
  assert.throws(() => choose(won.state, [use(0), use(0)], data), /over/);
  const lost = run(startBattle({ kind: 'wild', player: [{ ...make('mistling', 3), vigor: 1 }], foe: [make('cindrel', 30, 1, ['heavy'])], seed: 1 }, data), use(0), use(0));
  assert.equal(lost.state.outcome, 'lost');
  assert.deepEqual(only(lost.events, 'end'), [{ type: 'end', outcome: 'lost' }]);
  assert.ok(!types(lost.events).includes('experience'));
});

test('a blow that empties both parties through recoil is won by the side that struck', () => {
  const striker = { ...make('cindrel', 40, 1, ['heavy']), vigor: 1 };
  const r = run(startBattle({ kind: 'wild', player: [striker], foe: [{ ...make('mistling', 3), vigor: 1 }], seed: 1 }, data), use(0), use(0));
  assert.deepEqual(only(r.events, 'faint').map(f => f.side), [1, 0]);
  assert.equal(r.state.outcome, 'won');
});

test('setup and actions are validated with sentences', () => {
  assert.throws(() => startBattle({ kind: 'wild', player: [], foe: [make('mistling', 3)], seed: 1 }, data), /1 to 6/);
  assert.throws(() => startBattle({ kind: 'wild', player: [make('mistling', 3)], foe: [make('mistling', 3), make('mistling', 3)], seed: 1 }, data), /exactly one/);
  assert.throws(() => startBattle({ kind: 'wild', player: [{ ...make('mistling', 3), vigor: 0 }], foe: [make('mistling', 3)], seed: 1 }, data), /fainted/);
  const b = startBattle({ kind: 'wild', player: [make('mistling', 3)], foe: [make('mistling', 3)], seed: 1 }, data);
  assert.throws(() => choose(b, [use(7), use(0)], data), /may not/);
  assert.throws(() => choose(b, [null, use(0)], data), /no action/);
});

test('checkMoves reports raise and lower effects with no stat, and validateProject includes them', () => {
  const moves = [{ id: 'a' }, { id: 'b', effects: [{ kind: 'mend', amount: 5 }, { kind: 'raise', amount: 1 }] }, { id: 'c', effects: [{ kind: 'lower', stat: 'pace', amount: 1 }, { kind: 'lower', amount: 2 }] }, 7, { effects: 'x' }];
  assert.deepEqual(checkMoves(moves).map(p => p.path), ['moves[1].effects[1].stat', 'moves[2].effects[1].stat']);
  assert.deepEqual(checkMoves(stored.moves), []);
  const bad = structuredClone(stored);
  bad.moves[1].effects = [{ kind: 'raise', amount: 1 }];
  assert.ok(validateProject(bad).some(p => p.path === 'moves[1].effects[0].stat' && /needs a stat/.test(p.message)));
  assert.deepEqual(validateProject(stored), []);
  assert.throws(() => startBattle({ kind: 'wild', player: [make('mistling', 3)], foe: [make('mistling', 3)], seed: 1 }, { ...data, moves: { ...data.moves, bad: { id: 'bad', hue: null, power: 1, effects: [{ kind: 'raise', amount: 1 }] } } }), /needs a stat/);
});

test('many seeded random battles between the starter species terminate and never reach an illegal state', () => {
  const ids = Object.keys(data.species);
  for (let seed = 1; seed <= 150; seed++) {
    const pick = createRng(seed * 7919);
    const party = (n: number) => Array.from({ length: n }, (_, i) => make(ids[Math.floor(pick() * ids.length)]!, 1 + Math.floor(pick() * 30), seed * 10 + i));
    const kind = seed % 3 === 0 ? 'trainer' : 'wild';
    let b = startBattle({ kind, player: party(1 + Math.floor(pick() * 3)), foe: party(kind === 'wild' ? 1 : 1 + Math.floor(pick() * 3)), seed }, data);
    let steps = 0;
    while (b.phase !== 'ended') {
      assert.ok(++steps < 2000, `seed ${seed} did not end`);
      const pickFor = (s: SideId): Action | null => { const l = legalActions(b, s); return l.length ? l[Math.floor(pick() * l.length)]! : null; };
      const r = choose(b, [pickFor(0), pickFor(1)], data);
      for (const side of r.state.sides) {
        assert.ok(side.active >= 0 && side.active < side.party.length);
        for (const c of side.party) {
          assert.ok(c.vigor >= 0 && c.vigor <= statsOf(c, data.species[c.species]!).vigor);
          for (const m of c.moves) assert.ok(m.uses >= 0);
        }
        for (const v of Object.values(side.stages)) assert.ok(v >= -MAX_STAGE && v <= MAX_STAGE);
      }
      for (const e of r.events) if (e.type === 'hit') assert.ok(e.damage >= 1 && e.vigor >= 0);
      assert.ok(r.state.rng.draws >= b.rng.draws);
      assert.equal(r.state.phase === 'ended', r.state.outcome !== null);
      if (r.state.phase === 'replace') assert.ok(r.state.pending.every(s => !(r.state.sides[s].party[r.state.sides[s].active]!.vigor > 0)));
      b = r.state;
    }
    assert.ok(['won', 'lost', 'fled'].includes(b.outcome!));
  }
});
