// X-09 and Q-13: the rules a game tunes without code, and the difficulties a player chooses. A game that sets no
// rules plays as it always did (its recordings replay, which tests/determinism.test.ts holds); a fixture game with other
// numbers behaves accordingly; a difficulty is part of the state, a save and a recording.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Project, validateProject } from '../src/content/project.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { CAPTURE_CEILING, CAPTURE_FLOOR, ACCORD_WEIGHT, FAMILIARITY_WEIGHT, WEAKNESS_WEIGHT, captureOdds } from '../src/rules/capture.ts';
import { MAX_LEVEL, createCreature, experienceForLevel, gainExperience, levelForExperience } from '../src/rules/creature.ts';
import { PARTY_SIZE } from '../src/rules/party.ts';
import { DEFAULT_RULES, RULE_RANGES, resolveRules, rulebookOf, rulesFor, rulesProblems } from '../src/rules/ruleset.ts';
import { applyCapture } from '../src/sim/capture.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { type MenuAction, applyMenuAction, decodeMenuAction, difficultyPosition, encodeMenuAction, isMenuCode } from '../src/sim/menu-actions.ts';
import { type Recording, digest, newGame, record, replay } from '../src/sim/replay.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { TUNING, step } from '../src/sim/step.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { kindAt } from '../src/world/map.ts';
import { playerSettingsEnv } from '../src/player/settings-env.ts';
import { type KeyValueStorage, createSettingsStore } from '../src/settings/store.ts';
import { createSettingsScreen } from '../src/ui/screens/settings.ts';
import { readProject } from './support/project.ts';

// The fixture game tunes its own balance (`rules`); these tests need a project with none, so its block is dropped.
const disk = ((): ReturnType<typeof readProject> => {
  const whole = readProject();
  const { rules: _ownRules, ...plain } = whole.stored as Record<string, unknown>;
  return { ...whole, stored: plain } as ReturnType<typeof readProject>;
})();
const withRules = (patch: Record<string, unknown>): Project => ({ ...structuredClone(disk.stored), ...patch }) as Project;
const problemsOf = (project: Project): string[] => validateProject(project, generatorNames(), disk.maps).map(p => `${p.path}: ${p.message}`);
const boot = (project: Project): GameState => bootProject(project, { maps: disk.maps, atlases: disk.atlases }).state;
const DT = 1 / 60;
const exploredCells = (state: GameState): number => state.field.values.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);

test('the defaults are the constants of the files that own them, and TUNING reads them', () => {
  assert.equal(DEFAULT_RULES.sightRadius, TUNING.sightRadius);
  assert.equal(DEFAULT_RULES.beaconRadius, TUNING.beaconRadius);
  assert.deepEqual(DEFAULT_RULES.capture, { floor: CAPTURE_FLOOR, ceiling: CAPTURE_CEILING, weights: { weakness: WEAKNESS_WEIGHT, accord: ACCORD_WEIGHT, familiarity: FAMILIARITY_WEIGHT } });
  assert.equal(DEFAULT_RULES.levelCap, MAX_LEVEL);
  assert.equal(DEFAULT_RULES.partySize, PARTY_SIZE);
  assert.equal(experienceForLevel(25, DEFAULT_RULES.experience), experienceForLevel(25));
  assert.deepEqual(resolveRules(), DEFAULT_RULES);
  assert.deepEqual(resolveRules({}), DEFAULT_RULES);
});

test('a block overrides only what it names, deep', () => {
  const rules = resolveRules({ sightRadius: 2, capture: { floor: 0.2, weights: { weakness: 0.2, accord: 0.3, familiarity: 0.5 } } });
  assert.equal(rules.sightRadius, 2);
  assert.equal(rules.beaconRadius, DEFAULT_RULES.beaconRadius);
  assert.deepEqual(rules.capture, { floor: 0.2, ceiling: CAPTURE_CEILING, weights: { weakness: 0.2, accord: 0.3, familiarity: 0.5 } });
  assert.deepEqual(DEFAULT_RULES.capture.weights, { weakness: WEAKNESS_WEIGHT, accord: ACCORD_WEIGHT, familiarity: FAMILIARITY_WEIGHT }, 'the defaults are never changed');
});

test('the ranges are validated, with every problem reported', () => {
  assert.deepEqual(problemsOf(withRules({ rules: {} })), []);
  const bad = problemsOf(withRules({ rules: { sightRadius: 0, beaconRadius: 99, levelCap: 1, partySize: PARTY_SIZE + 1, experience: { quadratic: 0, linear: 0 }, foeDamage: 10, experienceGain: 1000 } }));
  for (const path of ['rules.sightRadius', 'rules.beaconRadius', 'rules.levelCap', 'rules.partySize', 'rules.experience', 'rules.foeDamage', 'rules.experienceGain']) assert.ok(bad.some(p => p.startsWith(path)), `${path} in ${bad.join(' | ')}`);
  assert.ok(problemsOf(withRules({ rules: { capture: { weights: { weakness: 0.5, accord: 0.5, familiarity: 0.5 } } } })).some(p => /add up to 1/.test(p)));
  assert.ok(problemsOf(withRules({ rules: { capture: { floor: 0.5, ceiling: 0.5 } } })).some(p => /below the ceiling/.test(p)));
  assert.equal(rulesProblems({ capture: { floor: 0.1, ceiling: 0.9 } }, 'rules').length, 0);
});

test('a game that begins or meets more than its rules allow is refused', () => {
  const stored = structuredClone(disk.stored) as Project;
  const party = stored.start!.party;
  const small = problemsOf({ ...stored, rules: { partySize: 1 } } as Project);
  assert.equal(small.some(p => p.startsWith('start.party:')), party.length > 1);
  const low = problemsOf({ ...stored, rules: { levelCap: 2 } } as Project);
  assert.ok(low.some(p => /^start\.party\[\d+\]\.level: .* above the level cap, 2/.test(p)));
});

test('a difficulty preset may not change what shapes a saved party', () => {
  const ok = problemsOf(withRules({ difficulties: [{ id: 'gentle', name: 'Gentle', rules: { foeDamage: 50, capture: { floor: 0.3 } } }] }));
  assert.deepEqual(ok, []);
  assert.equal(rulesFor(rulebookOf({ difficulties: [{ id: 'gentle', rules: { foeDamage: 50 } }] }), 'gentle').foeDamage, 50);
  assert.equal(rulesFor(rulebookOf({}), 'gentle'), DEFAULT_RULES, 'an unknown id is the standard');
  // What shapes a saved party cannot be changed by a preset.
  for (const key of ['levelCap', 'partySize', 'experience']) {
    const found = problemsOf(withRules({ difficulties: [{ id: 'x', name: 'X', rules: { [key]: key === 'experience' ? { linear: 3 } : 3 } }] }));
    assert.ok(found.some(p => p.startsWith(`difficulties[0].rules.${key}: not a field of a difficulty preset`)), `${key}: ${found.join(' | ')}`);
  }
  assert.ok(problemsOf(withRules({ difficulties: [{ id: 'a', name: 'A', rules: {} }, { id: 'a', name: 'B', rules: {} }] })).some(p => /used twice/.test(p)));
});

test('a game with no rules block has the defaults, and a game with one has them in force', () => {
  assert.equal(boot(disk.stored as Project).rules, DEFAULT_RULES);
  const state = boot(withRules({ rules: { sightRadius: 2, partySize: 2 } }));
  assert.equal(state.rules.sightRadius, 2);
  assert.equal(state.rules.partySize, 2);
  assert.equal(state.battleData!.rules, state.rules, 'a battle reads the same rules');
});

test('a smaller sight radius opens less ground in the same walk', () => {
  const walk = (project: Project): number => {
    const state = boot(project);
    for (let i = 0; i < 120; i++) step(state, IDLE, DT);
    return exploredCells(state);
  };
  assert.ok(walk(withRules({ rules: { sightRadius: 1.5 } })) < walk(disk.stored as Project));
  assert.ok(walk(withRules({ rules: { sightRadius: 9 } })) > walk(disk.stored as Project));
});

test('a larger beacon radius opens more ground when a beacon is lit', () => {
  const lit = (radius: number): number => {
    const state = boot(withRules({ rules: { beaconRadius: radius } }));
    const w = state.map.width;
    const cell = Array.from({ length: w * state.map.height }, (_, i) => i).find(i => kindAt(state.map, i % w, Math.floor(i / w)).key === 'beacon');
    assert.ok(cell !== undefined, 'the starter map has a beacon');
    state.player.x = (cell % w) + 0.5;
    state.player.y = Math.floor(cell / w) + 0.5;
    for (let i = 0; i < 60; i++) step(state, IDLE, DT);
    return exploredCells(state);
  };
  assert.ok(lit(14) > lit(2));
});

test('the capture floor, ceiling and weights change the odds', () => {
  const worst = { vigor: 100, maxVigor: 100, creatureHue: 0, lensHue: 180, familiarity: 0 };
  const best = { vigor: 0, maxVigor: 100, creatureHue: 90, lensHue: 90, familiarity: 1 };
  const rules = resolveRules({ capture: { floor: 0.3, ceiling: 0.6 } });
  assert.equal(captureOdds(worst, rules.capture), 0.3);
  assert.equal(captureOdds(best, rules.capture), 0.6);
  assert.equal(captureOdds(worst), CAPTURE_FLOOR, 'the default stays');
  const familiar = resolveRules({ capture: { weights: { weakness: 0, accord: 0, familiarity: 1 } } });
  assert.ok(captureOdds({ ...worst, familiarity: 1 }, familiar.capture) > captureOdds(worst, familiar.capture));
  assert.equal(captureOdds({ ...worst, vigor: 0 }, familiar.capture), captureOdds(worst, familiar.capture), 'weakness no longer counts');
});

test('the level cap and the experience curve decide how a creature grows', () => {
  const species = (disk.stored as Project).species[0]!;
  const moves = Object.fromEntries((disk.stored as Project).moves.map(m => [m.id, m]));
  const c = createCreature(species, 5, 1, moves);
  const capped = gainExperience(c, species, 10 ** 6, moves, { levelCap: 8, experience: DEFAULT_RULES.experience });
  assert.equal(capped.creature.level, 8);
  assert.equal(capped.creature.experience, experienceForLevel(8));
  const steepCurve = { quadratic: 30, linear: 20 };
  const mine = createCreature(species, 5, 1, moves, steepCurve);
  assert.equal(mine.experience, experienceForLevel(5, steepCurve), 'a creature is made on the game\'s curve');
  const steep = gainExperience(mine, species, 100, moves, { levelCap: MAX_LEVEL, experience: steepCurve });
  assert.equal(steep.creature.level, 5, 'a hundred points do not make a level of a steep curve');
  assert.equal(steep.creature.experience, mine.experience + 100);
  const cheap = { quadratic: 0, linear: 1 };
  const cheapGain = gainExperience(createCreature(species, 3, 1, moves, cheap), species, 5, moves, { levelCap: MAX_LEVEL, experience: cheap });
  assert.equal(cheapGain.creature.level, 3 + 5, 'on a curve of one point a level, five points are five levels');
  const mismatched = gainExperience(c, species, 1, moves, { levelCap: MAX_LEVEL, experience: steepCurve });
  assert.equal(mismatched.creature.level, 5, 'a gain never lowers a level');
  assert.equal(levelForExperience(experienceForLevel(12, { quadratic: 1, linear: 1 }), MAX_LEVEL, { quadratic: 1, linear: 1 }), 12);
  const past = gainExperience({ ...c, level: 20, experience: experienceForLevel(20) }, species, 50, moves, { levelCap: 8, experience: DEFAULT_RULES.experience });
  assert.equal(past.creature.level, 20, 'a creature above a lowered cap keeps its level');
});

test('a smaller party sends a capture to storage', () => {
  const state = boot(withRules({ rules: { partySize: 1 } }));
  state.party = state.party.slice(0, 1);
  const species = (disk.stored as Project).species[0]!;
  const moves = Object.fromEntries((disk.stored as Project).moves.map(m => [m.id, m]));
  const placed = applyCapture(state, createCreature(species, 3, 9, moves), { x: 1, y: 1 });
  assert.equal(placed.ok && placed.placed, 'storage');
});

test('a game with rules replays to the digest it recorded, and a save keeps them', () => {
  const project = withRules({ rules: { sightRadius: 2, beaconRadius: 3 } });
  const state = newGame(project, disk.maps);
  assert.equal(state.rules.sightRadius, 2, 'a replayed game is built with the rules');
  const recorder = record(project, state);
  for (let i = 0; i < 90; i++) recorder.step({ ...IDLE, axisX: i < 45 ? 1 : 0, axisY: i < 45 ? 0 : 1 });
  const recording = recorder.stop();
  assert.equal(replay(project, recording, disk.maps).digest, recording.digest);
  const plain = replay(disk.stored as Project, recording, disk.maps).digest;
  assert.notEqual(plain, recording.digest, 'the same moves with the default rules end elsewhere');
  const loaded = loadGame(JSON.parse(JSON.stringify(saveGame(state, project))), project, state.map);
  assert.equal(loaded.rules.sightRadius, 2);
  assert.equal(loaded.rules.beaconRadius, 3);
});

test('the range table is the one the schema and the document read', () => {
  assert.deepEqual(RULE_RANGES.partySize, [1, PARTY_SIZE]);
  assert.deepEqual(RULE_RANGES.levelCap, [2, MAX_LEVEL]);
});

// ---- Q-13 ------------------------------------------------------------------------------------

const hard = { id: 'hard', name: 'Hard', rules: { foeDamage: 200, experienceGain: 50, capture: { floor: 0.01, ceiling: 0.6 } } };
const gentle = { id: 'gentle', name: 'Gentle', rules: { foeDamage: 50 } };
const withDifficulties = (): Project => withRules({ difficulties: [gentle, hard] });

test('a difficulty is a menu action that changes the rules in force and names the preset', () => {
  const state = boot(withDifficulties());
  assert.equal(state.difficulty, undefined);
  assert.ok(applyMenuAction(state, { kind: 'difficulty', at: 2 }).ok);
  assert.equal(state.difficulty, 'hard');
  assert.equal(state.rules.foeDamage, 200);
  assert.equal(state.rules.sightRadius, DEFAULT_RULES.sightRadius, 'what a preset does not name stays');
  assert.equal(state.battleData!.rules, state.rules, 'a battle reads the same rules');
  assert.equal(applyMenuAction(state, { kind: 'difficulty', at: 3 }).ok, false, 'there is no third preset');
  assert.ok(applyMenuAction(state, { kind: 'difficulty', at: 1 }).ok);
  assert.equal(state.rules.foeDamage, 50);
  assert.ok(applyMenuAction(state, { kind: 'difficulty', at: 0 }).ok);
  assert.equal(state.difficulty, undefined, 'the standard is the absence of a choice');
  assert.equal(state.rules, DEFAULT_RULES);
});

test('a difficulty changes the outcome of the same battle', () => {
  const outcome = (at: number) => {
    const state = boot(withDifficulties());
    applyMenuAction(state, { kind: 'difficulty', at });
    assert.ok(beginBattle(state, { species: state.party[0]!.species, level: 6 }));
    // The same choices every time: the first move, until the battle ends or 40 turns pass.
    for (let turn = 0; turn < 40 && state.battle!.phase !== 'ended'; turn++) step(state, { ...IDLE, battle: { kind: 'move', slot: 0 } }, DT);
    return { phase: state.battle!.phase, mine: state.battle!.sides[0].party.map(c => c.vigor), theirs: state.battle!.sides[1].party.map(c => c.vigor), turn: state.battle!.turn };
  };
  const [standard, easy, difficult] = [outcome(0), outcome(1), outcome(2)];
  assert.notDeepEqual(easy, standard);
  assert.notDeepEqual(difficult, standard);
  assert.deepEqual(outcome(2), difficult, 'the same difficulty gives the same battle');
});

test('the standard difficulty leaves the state, the save and the digest as they were; a choice is in all three', () => {
  const project = withDifficulties();
  const state = boot(project);
  const plain = digest(state);
  assert.equal('difficulty' in saveGame(state, project), false);
  applyMenuAction(state, { kind: 'difficulty', at: 2 });
  assert.notEqual(digest(state), plain, 'a chosen difficulty is part of the digest');
  const saved = JSON.parse(JSON.stringify(saveGame(state, project)));
  assert.equal(saved.difficulty, 'hard');
  const loaded = loadGame(saved, project, state.map);
  assert.equal(loaded.difficulty, 'hard');
  assert.equal(loaded.rules.foeDamage, 200);
  assert.equal(loaded.battleData!.rules, loaded.rules);
  assert.throws(() => loadGame({ ...saved, difficulty: 'nightmare' }, project, state.map), /not one of this game's difficulties/);
  applyMenuAction(state, { kind: 'difficulty', at: 0 });
  assert.equal(digest(state), plain);
});

test('a recording carries the difficulty chosen before it began and changes made during it', () => {
  const project = withDifficulties();
  const live = newGame(project, disk.maps);
  applyMenuAction(live, { kind: 'difficulty', at: 1 });
  const recorder = record(project, live);
  for (let i = 0; i < 30; i++) recorder.step({ ...IDLE, axisX: 1 });
  recorder.step({ ...IDLE, menu: { kind: 'difficulty', at: 2 } });
  for (let i = 0; i < 30; i++) recorder.step({ ...IDLE, axisY: 1 });
  const recording: Recording = recorder.stop();
  const again = replay(project, recording, disk.maps);
  assert.equal(again.digest, recording.digest);
  assert.equal(again.state.difficulty, 'hard');
  // A recording that began on the standard rules carries nothing for them.
  const plain = record(project, newGame(project, disk.maps));
  plain.step({ ...IDLE, axisX: 1 });
  assert.deepEqual(plain.stop().runs, [[1, 1, 0, 0, 0]]);
  // A first step that has a menu change of its own is not given a second one.
  const busy = newGame(project, disk.maps);
  applyMenuAction(busy, { kind: 'difficulty', at: 1 });
  const both = record(project, busy);
  both.step({ ...IDLE, menu: { kind: 'up', at: 1 } });
  const two = both.stop();
  assert.equal(two.runs.length, 2);
  assert.equal(replay(project, two, disk.maps).digest, two.digest);
});

test('the codes of the older menu actions are unchanged and the new ones round-trip', () => {
  assert.equal(encodeMenuAction({ kind: 'use', item: 2, at: 3 }), 1 + 8 * (3 + 6 * 2));
  assert.deepEqual(['up', 'down', 'store', 'release'].map(kind => encodeMenuAction({ kind: kind as 'up', at: 4 })), [2, 3, 4, 5].map(k => k + 8 * 4));
  const all: MenuAction[] = [
    { kind: 'difficulty', at: 0 }, { kind: 'difficulty', at: 6 }, { kind: 'withdraw', at: 0 }, { kind: 'withdraw', at: 59 },
    { kind: 'learn', at: 0, replace: null }, { kind: 'learn', at: 5, replace: 3 }, { kind: 'learn', at: 2, replace: 0 },
  ];
  for (const a of all) assert.deepEqual(decodeMenuAction(encodeMenuAction(a)), a, JSON.stringify(a));
  assert.equal(new Set(all.map(encodeMenuAction)).size, all.length);
  for (const bad of [7, 15, 6 + 8 * 3, 6 + 8 * (0 + 8 * 7), 6 + 8 * (1 + 8 * 60), 6 + 8 * (2 + 8 * 30)]) assert.equal(isMenuCode(bad), false, String(bad));
  assert.throws(() => encodeMenuAction({ kind: 'withdraw', at: 60 }), RangeError);
  assert.throws(() => encodeMenuAction({ kind: 'learn', at: 0, replace: 4 }), RangeError);
});

test('Settings has a Difficulty row only when the game has presets, and a choice reaches the state and the store', () => {
  const memory = (): KeyValueStorage => { const data = new Map<string, string>(); return { getItem: k => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }; };
  const rowsOf = (project: Project, state: GameState, store: ReturnType<typeof createSettingsStore>) => {
    const env = playerSettingsEnv(store, project, undefined, { state: () => state, act: action => applyMenuAction(state, action) });
    return createSettingsScreen(env).items;
  };
  const plain = boot(disk.stored as Project);
  assert.equal(rowsOf(disk.stored as Project, plain, createSettingsStore(memory, () => false)).some(i => i.label.startsWith('Difficulty')), false);

  const project = withDifficulties();
  const state = boot(project);
  const store = createSettingsStore(memory, () => false);
  const row = rowsOf(project, state, store).find(i => i.label.startsWith('Difficulty'))!;
  assert.equal(row.label, 'Difficulty: Standard');
  row.onAdjust!(1);
  assert.equal(row.label, 'Difficulty: Gentle');
  assert.equal(state.difficulty, 'gentle');
  assert.equal(store.get().difficulty, 'gentle', 'the next new game starts on it');
  row.onAdjust!(-1);
  row.onAdjust!(-1);
  assert.equal(row.label, 'Difficulty: Hard', 'the row wraps');
  assert.equal(state.rules.foeDamage, 200);
  row.onAdjust!(1);
  assert.equal(state.difficulty, undefined);
  assert.equal(store.get().difficulty, null);
  const kept = memory();
  const first = createSettingsStore(() => kept, () => false);
  first.update({ difficulty: 'hard' });
  assert.equal(createSettingsStore(() => kept, () => false).get().difficulty, 'hard');
  assert.equal(difficultyPosition(state, 'hard'), 2);
  assert.equal(difficultyPosition(state, 'nightmare'), 0, 'an id the game lacks is the standard');
});

test('the fixture game keeps its balance in rules, which a booted game has in force', () => {
  const whole = readProject();
  const ruled = (whole.stored as { rules?: { foeDamage?: number } }).rules;
  assert.ok(ruled?.foeDamage !== undefined && ruled.foeDamage < 100, 'the starter lessens the damage of its foes');
  assert.equal(bootProject(whole.stored as Project, { maps: whole.maps, atlases: whole.atlases }).state.rules.foeDamage, ruled.foeDamage);
});
