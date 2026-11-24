import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRng } from '../src/core/rng.ts';
import { canCapture, choose, startBattle, type Action, type BattleData } from '../src/rules/battle.ts';
import {
  CAPTURE_CEILING, CAPTURE_FLOOR, attemptCapture, captureOdds, hueAccord, type CaptureInput,
} from '../src/rules/capture.ts';
import { createCreature, statsOf, type Creature, type MoveData } from '../src/rules/creature.ts';
import { PARTY_SIZE, STORAGE_SIZE, knowledgeOf } from '../src/rules/party.ts';
import { applyCapture } from '../src/sim/capture.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const base: CaptureInput = { vigor: 50, maxVigor: 100, creatureHue: 100, lensHue: 160, familiarity: 0.3 };

test('odds rise as the target weakens, as the hues agree and as the species is better known', () => {
  const series = (make: (t: number) => CaptureInput) => [0, 0.25, 0.5, 0.75, 1].map(t => captureOdds(make(t)));
  const nondecreasing = (xs: number[]) => xs.every((x, i) => i === 0 || x >= xs[i - 1]!);
  const weak = series(t => ({ ...base, vigor: 100 * (1 - t) }));
  const accord = series(t => ({ ...base, lensHue: 100 + 180 * (1 - t) }));
  const known = series(t => ({ ...base, familiarity: t }));
  for (const xs of [weak, accord, known]) {
    assert.ok(nondecreasing(xs), String(xs));
    assert.ok(xs[4]! > xs[0]!, String(xs));
  }
  // Each ingredient moves the odds on its own, the others held.
  assert.ok(captureOdds({ ...base, vigor: 20 }) > captureOdds({ ...base, vigor: 80 }));
  assert.ok(captureOdds({ ...base, lensHue: 100 }) > captureOdds({ ...base, lensHue: 280 }));
  assert.ok(captureOdds({ ...base, familiarity: 1 }) > captureOdds({ ...base, familiarity: 0 }));
});

test('odds stay within the floor and ceiling at every end, and survive bad numbers', () => {
  const worst = captureOdds({ vigor: 100, maxVigor: 100, creatureHue: 0, lensHue: 180, familiarity: 0 });
  const best = captureOdds({ vigor: 0, maxVigor: 100, creatureHue: 90, lensHue: 90, familiarity: 1 });
  assert.equal(worst, CAPTURE_FLOOR);
  assert.equal(best, CAPTURE_CEILING);
  for (const input of [
    { ...base, vigor: -5 }, { ...base, vigor: 500 }, { ...base, maxVigor: 0 }, { ...base, familiarity: 7 }, { ...base, familiarity: Number.NaN },
    { ...base, creatureHue: null }, { ...base, lensHue: null }, { ...base, creatureHue: 720, lensHue: -360 },
  ]) {
    const odds = captureOdds(input);
    assert.ok(odds >= CAPTURE_FLOOR && odds <= CAPTURE_CEILING, `${JSON.stringify(input)} -> ${odds}`);
  }
  assert.equal(hueAccord(40, 40), 1);
  assert.ok(Math.abs(hueAccord(0, 90) - 0.5) < 1e-9);
  assert.ok(Math.abs(hueAccord(0, 180)) < 1e-9);
  assert.equal(hueAccord(null, 10), 0.5);
});

test('the same seed gives the same outcome, and a draw is spent each time', () => {
  const run = (seed: number) => { const next = createRng(seed); return [0, 1, 2, 3, 4, 5].map(() => attemptCapture(base, next)); };
  assert.deepEqual(run(11), run(11));
  assert.notDeepEqual(run(11), run(12));
  const a = attemptCapture(base, () => 0);
  const b = attemptCapture(base, () => 0.999);
  assert.equal(a.success, true);
  assert.equal(b.success, false);
  assert.equal(a.odds, captureOdds(base));
});

// ---- The resolver --------------------------------------------------------------------------

const { stored } = readProject();
const moves: Record<string, MoveData> = Object.fromEntries(stored.moves.map((m: MoveData) => [m.id, m]));
const data: BattleData = { species: Object.fromEntries(stored.species.map((s: any) => [s.id, s])), moves, lensHue: 100, knowledge: { fernwick: 0.5 } };
const make = (id: string, level: number, seed = 1): Creature => createCreature(data.species[id]!, level, seed, moves);
const capture: Action = { kind: 'capture' };
const wild = (seed: number) => startBattle({ kind: 'wild', player: [make('cindrel', 12, 3)], foe: [make('fernwick', 12, 5)], seed }, data);

test('a capture is refused in a trainer battle and offered in a wild one', () => {
  const trainer = startBattle({ kind: 'trainer', player: [make('cindrel', 12)], foe: [make('fernwick', 12)], seed: 1 }, data);
  assert.equal(canCapture(trainer, 0), false);
  assert.throws(() => choose(trainer, [capture, { kind: 'move', slot: 0 }], data), /may not/);
  const b = wild(1);
  assert.equal(canCapture(b, 0), true);
  assert.equal(canCapture(b, 1), false);
  assert.throws(() => choose(b, [{ kind: 'move', slot: 0 }, capture], data), /may not/);
});

test('a successful attempt ends the battle as captured; a failed one continues with the opponent acting', () => {
  let won: ReturnType<typeof choose> | null = null;
  let lost: ReturnType<typeof choose> | null = null;
  for (let seed = 0; seed < 200 && !(won && lost); seed++) {
    const r = choose(wild(seed), [capture, { kind: 'move', slot: 0 }], data);
    const attempt = r.events.find(e => e.type === 'capture-attempt');
    assert.ok(attempt && attempt.type === 'capture-attempt');
    assert.equal(attempt.species, 'fernwick');
    assert.equal(attempt.success, attempt.roll < attempt.odds);
    if (attempt.success) won ??= r; else lost ??= r;
  }
  assert.ok(won && lost, 'both outcomes occur across seeds');
  assert.equal(won.state.phase, 'ended');
  assert.equal(won.state.outcome, 'captured');
  assert.deepEqual(won.events.at(-1), { type: 'end', outcome: 'captured' });
  assert.ok(!won.events.some(e => e.type === 'move' || e.type === 'experience'));
  assert.equal(won.state.sides[1].party[won.state.sides[1].active]!.species, 'fernwick');

  assert.equal(lost.state.phase, 'choose');
  assert.equal(lost.state.outcome, null);
  assert.equal(lost.state.turn, 2);
  const kinds = lost.events.map(e => e.type);
  assert.ok(kinds.indexOf('capture-attempt') < kinds.indexOf('move'), 'the attempt comes first, then the opponent moves');
  const mover = lost.events.find(e => e.type === 'move');
  assert.ok(mover && mover.type === 'move' && mover.side === 1);
});

test('the same battle seed gives the same capture, and the odds use the battle data', () => {
  assert.deepEqual(choose(wild(9), [capture, { kind: 'move', slot: 0 }], data), choose(wild(9), [capture, { kind: 'move', slot: 0 }], data));
  const odds = (d: BattleData) => (choose(wild(9), [capture, { kind: 'move', slot: 0 }], d).events.find(e => e.type === 'capture-attempt') as any).odds;
  const fern = data.species.fernwick!;
  const f = createCreature(fern, 12, 5, moves);
  assert.equal(odds(data), captureOdds({ vigor: f.vigor, maxVigor: statsOf(f, fern).vigor, creatureHue: fern.hue, lensHue: 100, familiarity: 0.5 }));
  assert.ok(odds({ ...data, knowledge: {} }) < odds(data));
});

// ---- The simulation ------------------------------------------------------------------------

const newcomer = (species: string): Creature => make(species, 5, 77);
const speciesIds: string[] = stored.species.map((s: any) => s.id);

test('applyCapture adds to the party, marks knowledge and asks for the deed only the first time', () => {
  const { state } = bootFromDisk();
  const species = speciesIds.find(id => knowledgeOf(state.knowledge, id).level === 'unmet' && !state.party.some(c => c.species === id))!;
  assert.ok(species);
  const before = state.party.length;
  const first = applyCapture(state, newcomer(species), { x: 7, y: 9 });
  assert.deepEqual(first, { ok: true, placed: 'party', first: true });
  assert.equal(state.party.length, before + 1);
  assert.equal(state.party.at(-1)!.species, species);
  assert.equal(knowledgeOf(state.knowledge, species).level, 'captured');
  assert.equal(state.deeds.length, 1);
  assert.equal(state.deeds[0]!.kind, 'capture');
  assert.deepEqual([state.deeds[0]!.x, state.deeds[0]!.y], [7, 9]);

  state.deeds.length = 0;
  const second = applyCapture(state, newcomer(species), { x: 7, y: 9 });
  assert.deepEqual(second, { ok: true, placed: 'party', first: false });
  assert.equal(state.deeds.length, 0);
  assert.equal(knowledgeOf(state.knowledge, species).level, 'captured');
});

test('applyCapture uses storage when the party is full, and changes nothing when both are full', () => {
  const { state } = bootFromDisk();
  const species = speciesIds[0]!;
  state.party = Array.from({ length: PARTY_SIZE }, () => newcomer(species));
  state.storage = [];
  const r = applyCapture(state, newcomer(species), { x: 1, y: 1 });
  assert.equal(r.ok && r.placed, 'storage');
  assert.equal(state.party.length, PARTY_SIZE);
  assert.equal(state.storage.length, 1);

  state.storage = Array.from({ length: STORAGE_SIZE }, () => newcomer(species));
  const other = speciesIds.find(id => knowledgeOf(state.knowledge, id).level === 'unmet' && id !== species)!;
  state.deeds.length = 0;
  const refused = applyCapture(state, newcomer(other), { x: 1, y: 1 });
  assert.equal(refused.ok, false);
  assert.equal(state.storage.length, STORAGE_SIZE);
  assert.equal(state.deeds.length, 0);
  assert.equal(knowledgeOf(state.knowledge, other).level, 'unmet');
});
