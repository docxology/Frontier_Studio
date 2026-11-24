import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { projectSchema } from '../src/content/schema.ts';
import {
  MAX_KNOWN_MOVES, MAX_LEVEL, STAT_NAMES, createCreature, derivedStats, experienceAward, experienceForLevel, gainExperience,
  learnMove, levelForExperience, moveDetails, movesAtLevel, rollVariation, statsOf, type Stats,
} from '../src/rules/creature.ts';
import { readProject } from './support/project.ts';

const { stored } = readProject();
const species = (id: string) => stored.species.find((s: { id: string }) => s.id === id);
const moves: Record<string, any> = Object.fromEntries(stored.moves.map((m: { id: string }) => [m.id, m]));
const none: Stats = { vigor: 0, force: 0, guard: 0, pace: 0 };
const base: Stats = { vigor: 40, force: 35, guard: 35, pace: 50 };

test('the starter validates under the extended format and uses the new fields', () => {
  assert.deepEqual(validateProject(stored), []);
  assert.ok(stored.moves.some((m: any) => m.effects) && stored.species.some((s: any) => s.learnset));
});

test('a project without any of the optional fields is still valid', () => {
  const plain = structuredClone(stored);
  for (const m of plain.moves) for (const k of ['accuracy', 'category', 'uses', 'effects']) delete m[k];
  for (const s of plain.species) { delete s.learnset; delete s.yield; }
  assert.deepEqual(validateProject(plain), []);
});

test('bad optional fields are reported with their paths', () => {
  const bad = structuredClone(stored);
  bad.moves[0].accuracy = 0;
  bad.moves[0].category = 'smash';
  bad.moves[1].effects = [{ kind: 'lower', stat: 'vigor', amount: 1 }];
  bad.species[0].learnset = [{ level: 1, move: 'nope' }];
  const paths = validateProject(bad).map(p => p.path);
  for (const p of ['moves[0].accuracy', 'moves[0].category', 'moves[1].effects[0].stat', 'species[0].learnset[0].level', 'species[0].learnset[0].move']) assert.ok(paths.includes(p), p);
});

test('the schema learnset level cap matches the rules level cap', () => {
  const species = (projectSchema(2) as any).fields.species.items.fields.learnset.of.items.fields.level;
  assert.equal(species.max, MAX_LEVEL);
});

test('derived stats at level 1, the middle and the cap', () => {
  assert.deepEqual(derivedStats(base, none, 1), { vigor: 36, force: 19, guard: 19, pace: 27 });
  assert.deepEqual(derivedStats(base, none, 25), { vigor: 153, force: 61, guard: 61, pace: 87 });
  assert.deepEqual(derivedStats(base, none, MAX_LEVEL), { vigor: 274, force: 105, guard: 105, pace: 149 });
  assert.deepEqual(derivedStats(base, { vigor: 5, force: 5, guard: 0, pace: 3 }, 1), { vigor: 41, force: 24, guard: 19, pace: 30 });
});

test('stats rise with level and never decrease, for every base value', () => {
  for (const b of [1, 7, 35, 50, 120, 255]) {
    for (const q of [0, 5]) {
      let prev = derivedStats({ vigor: b, force: b, guard: b, pace: b }, { vigor: q, force: q, guard: q, pace: q }, 1);
      for (let level = 2; level <= MAX_LEVEL; level++) {
        const now = derivedStats({ vigor: b, force: b, guard: b, pace: b }, { vigor: q, force: q, guard: q, pace: q }, level);
        for (const s of STAT_NAMES) assert.ok(now[s] >= prev[s], `${s} b${b} L${level}`);
        assert.ok(now.vigor > prev.vigor);
        prev = now;
      }
      const top = derivedStats({ vigor: b, force: b, guard: b, pace: b }, { vigor: q, force: q, guard: q, pace: q }, MAX_LEVEL);
      const low = derivedStats({ vigor: b, force: b, guard: b, pace: b }, { vigor: q, force: q, guard: q, pace: q }, 1);
      for (const s of STAT_NAMES) assert.ok(top[s] > low[s]);
    }
  }
});

test('levels above the cap give the cap, never more', () => {
  assert.deepEqual(derivedStats(base, none, 99), derivedStats(base, none, MAX_LEVEL));
});

test('experience thresholds: level 1, the middle and the cap', () => {
  assert.equal(experienceForLevel(1), 0);
  assert.equal(experienceForLevel(2), 10);
  assert.equal(experienceForLevel(25), 3552);
  assert.equal(experienceForLevel(MAX_LEVEL), 14602);
  for (let l = 2; l <= MAX_LEVEL; l++) assert.ok(experienceForLevel(l) > experienceForLevel(l - 1));
  for (let l = 1; l <= MAX_LEVEL; l++) {
    assert.equal(levelForExperience(experienceForLevel(l)), l);
    if (l > 1) assert.equal(levelForExperience(experienceForLevel(l) - 1), l - 1);
  }
  assert.equal(levelForExperience(10 ** 9), MAX_LEVEL);
});

test('the experience award grows with the foe level and yield', () => {
  assert.equal(experienceAward(40, 1), 11);
  assert.equal(experienceAward(40, 20), 201);
  assert.ok(experienceAward(50, 20) > experienceAward(40, 20));
});

test('variation comes from the seed alone, within range', () => {
  assert.deepEqual(rollVariation(7), rollVariation(7));
  const seen = new Set<string>();
  for (let seed = 0; seed < 200; seed++) {
    const v = rollVariation(seed);
    for (const s of STAT_NAMES) assert.ok(Number.isInteger(v[s]) && v[s] >= 0 && v[s] <= 5);
    seen.add(JSON.stringify(v));
  }
  assert.ok(seen.size > 20);
});

test('a new creature has full vigor, starting moves with full uses and its own variation', () => {
  const c = createCreature(species('fernwick'), 1, 42, moves);
  assert.equal(c.species, 'fernwick');
  assert.equal(c.level, 1);
  assert.equal(c.experience, 0);
  assert.equal(c.vigor, statsOf(c, species('fernwick')).vigor);
  assert.deepEqual(c.moves, [{ id: 'nudge', uses: 35 }, { id: 'frond-lash', uses: 25 }]);
  assert.deepEqual(createCreature(species('fernwick'), 1, 42, moves), c);
  assert.throws(() => createCreature(species('fernwick'), 0, 1, moves), /level/);
  assert.throws(() => createCreature(species('fernwick'), MAX_LEVEL + 1, 1, moves), /level/);
});

test('a creature created at a higher level knows what it would have learned', () => {
  assert.deepEqual(movesAtLevel(species('mistling'), 1), ['nudge']);
  assert.deepEqual(movesAtLevel(species('mistling'), 12), ['nudge', 'cold-spill', 'frond-lash']);
  const many = { id: 'x', stats: base, moves: ['a', 'b'], learnset: [{ level: 3, move: 'c' }, { level: 4, move: 'd' }, { level: 5, move: 'e' }] };
  assert.deepEqual(movesAtLevel(many, 50), ['b', 'c', 'd', 'e']);
  assert.equal(createCreature(species('mistling'), 12, 1, moves).experience, experienceForLevel(12));
});

test('gaining experience levels up, raises vigor by the maximum gained and learns moves', () => {
  const sp = species('mistling');
  const c = createCreature(sp, 4, 3, moves);
  const hurt = { ...c, vigor: 10 };
  const g = gainExperience(hurt, sp, experienceForLevel(5) - c.experience, moves);
  assert.equal(g.levelsGained, 1);
  assert.equal(g.creature.level, 5);
  assert.deepEqual(g.learned, ['cold-spill']);
  const gain = statsOf(g.creature, sp).vigor - statsOf(c, sp).vigor;
  assert.equal(g.creature.vigor, 10 + gain);
  assert.deepEqual(g.creature.moves.map(m => m.id), ['nudge', 'cold-spill']);
  assert.equal(hurt.level, 4);
});

test('experience short of a level changes only experience; a fainted creature stays fainted', () => {
  const sp = species('brookit');
  const c = createCreature(sp, 3, 1, moves);
  const g = gainExperience(c, sp, 1, moves);
  assert.equal(g.levelsGained, 0);
  assert.equal(g.creature.experience, c.experience + 1);
  const up = gainExperience({ ...c, vigor: 0 }, sp, 10 ** 6, moves);
  assert.equal(up.creature.level, MAX_LEVEL);
  assert.equal(up.creature.vigor, 0);
  assert.equal(up.creature.experience, experienceForLevel(MAX_LEVEL));
  assert.throws(() => gainExperience(c, sp, -1, moves), /experience/);
});

test('a fifth move is held back until the player chooses what to forget', () => {
  const sp = { id: 'x', stats: base, moves: ['nudge', 'frond-lash', 'cold-spill', 'coal-breath'], learnset: [{ level: 2, move: 'extra' }] };
  const all = { ...moves, extra: { id: 'extra', hue: null, power: 10, uses: 7 } };
  const c = createCreature(sp, 1, 1, all);
  assert.equal(c.moves.length, MAX_KNOWN_MOVES);
  const g = gainExperience(c, sp, 10, all);
  assert.deepEqual(g.pending, ['extra']);
  assert.equal(g.creature.moves.length, MAX_KNOWN_MOVES);
  assert.throws(() => learnMove(g.creature, 'extra', all), /replace/);
  const swapped = learnMove(g.creature, 'extra', all, 0);
  assert.deepEqual(swapped.moves[0], { id: 'extra', uses: 7 });
  assert.throws(() => learnMove(swapped, 'extra', all, 1), /already/);
});

test('move defaults and resolved effect targets', () => {
  assert.deepEqual(moveDetails({ id: 'm', hue: null, power: 5 }), { id: 'm', hue: null, power: 5, accuracy: 100, category: 'strike', uses: 20, effects: [] });
  const d = moveDetails(moves['frond-lash']);
  assert.equal(d.effects[0]?.target, 'foe');
  assert.equal(moveDetails(moves['coal-breath']).effects[0]?.target, 'self');
});
