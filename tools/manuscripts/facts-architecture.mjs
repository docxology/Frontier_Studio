// The numbers only the architecture manuscript states, as facts for computeFacts() in facts.mjs.
//
// Kept in its own file so that adding a number for this paper never edits the lines another manuscript's
// author is editing. Each fact is read from the module, the data file or the test that owns it; where a
// number is a literal inside a function (the reveal's colour weights, the damage divisor) it is read from
// that function's text with a pattern that names the surrounding code, and the pattern throws, naming the
// file, when the code no longer matches.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { ROOT, walk } from '../lib.mjs';
import { LAYERS } from '../boundaries.mjs';
import { scanImports } from '../imports.mjs';
import { FIGURES } from './figure-files.mjs';
import { sourceDir } from './paths.mjs';
import { REVEAL_STAGES, MIST_COLOR, reveal } from '../../src/reveal/reveal.ts';
import { SWEEP_SECONDS, DEFAULT_GAIN } from '../../src/reveal/metal.ts';
import { CELLS, MARK_STRENGTH, MIN_HUE_DELTA_E, STAGE_MARKS } from '../../src/reveal/access.ts';
import { PULSE_SECONDS, MAX_PULSES, WALK_RADIUS, STRONG_RADIUS } from '../../src/reveal/moments.ts';
import { CUTOFF_FOG, CUTOFF_OPEN, ALL_VOICES, RAMP_SECONDS } from '../../src/audio/reveal.ts';
import { BLEND_TILES } from '../../src/world/regions.ts';
import { MAX_MIST_TINT } from '../../src/core/palette.ts';
import { HEIGHTS } from '../../src/world/heights.ts';
import { PLANE } from '../../src/render/firstperson.ts';
import { CHASE } from '../../src/render/chase.ts';
import { VIEW_ORDER } from '../../src/sim/state.ts';
import { RAY_STEPS } from '../../src/render/visible.ts';
import { TUNING } from '../../src/sim/step.ts';
import { WALK } from '../../src/sim/walk.ts';
import { REPLAY_DT, CHECKPOINT_EVERY, RECORDING_FORMAT } from '../../src/sim/replay.ts';
import { SAVE_FORMAT } from '../../src/sim/save.ts';
import { PROJECT_FORMAT } from '../../src/content/project.ts';
import { MAP_FORMAT } from '../../src/content/map.ts';
import { SLOTS } from '../../src/runtime/storage.ts';
import { DEFAULT_HISTORY_LIMIT } from '../../src/studio/commands.ts';
import { SCRAMBLE } from '../../src/rules/battle.ts';
import { catalog, coverageOf } from '../coverage.mjs';
import { gameDir, gameIds, templateIds } from '../games.mjs';

const read = path => readFileSync(join(ROOT, path), 'utf8');
const one = v => Number(v).toFixed(1);

/** The first capture group of a pattern in a file, or an error naming both. */
function grab(path, pattern) {
  const m = read(path).match(pattern);
  if (!m) throw new Error(`${path}: could not find ${pattern}`);
  return m[1];
}

export function architectureFacts(fact) {
  // The reveal: the stage table, the colour formula and the views' smoothing.
  fact('stageUnseen', String(REVEAL_STAGES[0].from), 'REVEAL_STAGES[0].from in src/reveal/reveal.ts');
  fact('detailLevelCount', String(Math.log2(reveal(1).texels / reveal(0).texels) + 1), 'the levels of detail between the least and the most texels, as powers of two');
  fact('tintFloor', grab('src/reveal/reveal.ts', /const tintFloor = ([\d.]+) \* \(1 - p\.hueSpan/), 'tintFloor in applyRevealInto, src/reveal/reveal.ts');
  fact('mistWeight', grab('src/reveal/reveal.ts', /clamp\(([\d.]+) \* p\.mist \+ extraMist/), 'the weight of the tile mist in applyRevealInto');
  fact('metalContrast', grab('src/reveal/reveal.ts', /\(1 \+ ([\d.]+) \* p\.metallic\)/), 'the contrast gain of the metallic stage in applyRevealInto');
  fact('metalGlint', grab('src/reveal/reveal.ts', /\+ ([\d.]+) \* p\.metallic \* spec \* spec/), 'the glint gain of the metallic stage in applyRevealInto');
  fact('mistGray', String(MIST_COLOR[0]), 'MIST_COLOR in src/reveal/reveal.ts (red, green and blue are equal)');
  fact('mistLayerCount', String((read('src/reveal/mist.ts').match(/\{ scale: /g) ?? []).length), 'noise layers in src/reveal/mist.ts');
  fact('mistSwing', grab('src/reveal/mist.ts', /\* ([\d.]+) \* body;/), 'the swing of the mist noise in mistExtraWith, src/reveal/mist.ts');
  fact('smoothingLevels', grab('src/render/sample.ts', /const LEVELS = (\d+);/), 'LEVELS in src/render/sample.ts: exploration is rounded to one over this');
  fact('metalSweepSeconds', String(SWEEP_SECONDS), 'SWEEP_SECONDS in src/reveal/metal.ts');
  fact('metalDefaultGain', String(DEFAULT_GAIN), 'DEFAULT_GAIN in src/reveal/metal.ts');
  fact('metalBase', grab('src/reveal/metal.ts', /const BASE = ([\d.]+);/), 'BASE in src/reveal/metal.ts');
  fact('blendTiles', String(BLEND_TILES), 'BLEND_TILES in src/world/regions.ts');
  fact('maxMistTint', String(MAX_MIST_TINT), 'MAX_MIST_TINT in src/core/palette.ts');
  fact('pulseSeconds', String(PULSE_SECONDS), 'PULSE_SECONDS in src/reveal/moments.ts');
  fact('maxPulses', String(MAX_PULSES), 'MAX_PULSES in src/reveal/moments.ts');
  fact('walkPulseRadius', String(WALK_RADIUS), 'WALK_RADIUS in src/reveal/moments.ts, in tiles');
  fact('strongPulseRadius', String(STRONG_RADIUS), 'STRONG_RADIUS in src/reveal/moments.ts, in tiles');
  fact('cutoffFog', String(CUTOFF_FOG), 'CUTOFF_FOG in src/audio/reveal.ts, in hertz');
  fact('cutoffOpen', String(CUTOFF_OPEN), 'CUTOFF_OPEN in src/audio/reveal.ts, in hertz');
  fact('allVoices', String(ALL_VOICES), 'ALL_VOICES in src/audio/reveal.ts');
  fact('soundRampSeconds', String(RAMP_SECONDS), 'RAMP_SECONDS in src/audio/reveal.ts');

  // Reading the reveal without colour vision.
  fact('markCells', String(CELLS), 'CELLS in src/reveal/access.ts: the mark grid is this many cells on a side');
  for (const stage of ['sketch', 'mono', 'spectrum', 'metallic']) {
    let n = 0;
    for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) if (STAGE_MARKS[stage](x, y)) n++;
    fact(`marks${stage[0].toUpperCase()}${stage.slice(1)}`, String(n), `cells marked in the ${stage} pattern of STAGE_MARKS in src/reveal/access.ts`);
  }
  fact('markCellTotal', String(CELLS * CELLS), 'CELLS squared');
  fact('markStrength', String(MARK_STRENGTH), 'MARK_STRENGTH in src/reveal/access.ts');
  fact('minHueDeltaE', String(MIN_HUE_DELTA_E), 'MIN_HUE_DELTA_E in src/reveal/access.ts');

  // The simulation.
  fact('stepRate', String(Math.round(1 / REPLAY_DT)), 'one over REPLAY_DT in src/sim/replay.ts: recorded steps per second');
  fact('checkpointEvery', String(CHECKPOINT_EVERY), 'CHECKPOINT_EVERY in src/sim/replay.ts');
  fact('recordingFormat', String(RECORDING_FORMAT), 'RECORDING_FORMAT in src/sim/replay.ts');
  fact('saveFormat', String(SAVE_FORMAT), 'SAVE_FORMAT in src/sim/save.ts');
  fact('projectFormat', String(PROJECT_FORMAT), 'PROJECT_FORMAT in src/content/project.ts');
  fact('mapFormat', String(MAP_FORMAT), 'MAP_FORMAT in src/content/map.ts');
  fact('saveSlots', String(SLOTS.length), 'SLOTS in src/runtime/storage.ts');
  fact('sightRate', String(TUNING.sightRate), 'TUNING.sightRate in src/sim/step.ts, exploration per second at the player');
  fact('beaconRate', String(TUNING.beaconRate), 'TUNING.beaconRate in src/sim/step.ts, exploration per second at the beacon');
  fact('walkSpeed', String(TUNING.walkSpeed), 'TUNING.walkSpeed in src/sim/step.ts, tiles per second');
  fact('turnSpeed', String(TUNING.turnSpeed), 'TUNING.turnSpeed in src/sim/step.ts, radians per second');
  fact('bodyRadius', String(TUNING.bodyRadius), 'TUNING.bodyRadius in src/sim/step.ts, in tiles');
  fact('turnDelay', String(WALK.turnDelay), 'WALK.turnDelay in src/sim/walk.ts, in seconds');
  fact('stageEventReach', String(Math.ceil(Math.max(TUNING.sightRadius, TUNING.beaconRadius)) + 1), 'ceil(max(sight radius, beacon radius)) + 1: the square, in tiles either side of the player, in which a stage change is announced');
  fact('heightEye', String(HEIGHTS.eye), 'HEIGHTS.eye in src/world/heights.ts, in tiles');
  fact('heightStep', String(HEIGHTS.step), 'HEIGHTS.step in src/world/heights.ts, in tiles');
  fact('heightMaxDrop', String(HEIGHTS.maxDrop), 'HEIGHTS.maxDrop in src/world/heights.ts, in levels');
  fact('heightMaxRise', String(HEIGHTS.maxRise), 'HEIGHTS.maxRise in src/world/heights.ts, in levels');
  fact('heightMaxWall', String(HEIGHTS.maxWall), 'HEIGHTS.maxWall in src/world/heights.ts, in quarter tiles');
  fact('eyePositions', String(grab('src/world/sight.ts', /const EYE_OFFSETS = \[([^\]]*)\]/).split(',').length ** 2), 'EYE_OFFSETS squared in src/world/sight.ts: the eye positions across a tile');
  fact('planeLength', String(PLANE), 'PLANE in src/render/firstperson.ts: half the camera plane');
  fact('viewCount', String(VIEW_ORDER.length), 'VIEW_ORDER in src/sim/state.ts');
  fact('chaseBack', String(CHASE.back), 'CHASE.back in src/render/chase.ts, in tiles');
  fact('chaseHeight', String(CHASE.height), 'CHASE.height in src/render/chase.ts, in tiles');
  fact('chaseHideFigure', String(CHASE.hideFigure), 'CHASE.hideFigure in src/render/chase.ts, in tiles');
  fact('chaseShowFigure', String(CHASE.showFigure), 'CHASE.showFigure in src/render/chase.ts, in tiles');
  fact('chaseSightDepth', String(CHASE.sightDepth), 'CHASE.sightDepth in src/render/chase.ts, in tiles');
  fact('rayStepLimit', String(RAY_STEPS), 'RAY_STEPS in src/render/visible.ts: grid cells a ray crosses before it gives up');

  // Battles: the literals inside the resolver.
  const damage = read('src/rules/battle.ts').match(/Math\.floor\(\(power \* \(level \+ (\d+)\) \* attack\) \/ \(defence \* (\d+)\)\)/);
  if (!damage) throw new Error('src/rules/battle.ts: could not find the base damage formula');
  fact('damageLevelOffset', damage[1], 'the level offset of baseDamage in src/rules/battle.ts');
  fact('damageDivisor', damage[2], 'the divisor of baseDamage in src/rules/battle.ts');
  const spread = read('src/rules/battle.ts').match(/const spread = (\d+) \+ Math\.floor\(roll\(w\) \* (\d+)\)/);
  if (!spread) throw new Error('src/rules/battle.ts: could not find the damage spread');
  fact('spreadMin', spread[1], 'the least spread of a hit, in percent, in src/rules/battle.ts');
  fact('spreadMax', String(Number(spread[1]) + Number(spread[2]) - 1), 'the greatest spread of a hit, in percent: the least plus the draw range minus one');
  fact('scramblePower', String(SCRAMBLE.power), 'SCRAMBLE.power in src/rules/battle.ts');

  // The studio.
  fact('historyLimit', String(DEFAULT_HISTORY_LIMIT), 'DEFAULT_HISTORY_LIMIT in src/studio/commands.ts');

  // Games, skeletons and what each game uses: read from the folders under games/ and templates/.
  const ids = gameIds();
  const camel = id => id.replace(/-(\w)/g, (_, c) => c.toUpperCase());
  const features = catalog();
  fact('gameCount', String(ids.length), 'folders under games/ that hold a project.json');
  fact('skeletonCount', String(templateIds().length), 'folders under templates/');
  fact('coverageFeatures', String(features.length), 'features in catalog() of tools/coverage.mjs');
  let threeViews = 0;
  const recordings = { topdown: 0, chase: 0, firstperson: 0 };
  for (const id of ids) {
    const dir = gameDir(id);
    const project = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8'));
    const key = camel(id).replace(/^./, c => c.toUpperCase());
    const maps = (project.world?.maps ?? []).length;
    fact(`game${key}Maps`, String(maps), `maps listed by games/${id}/project.json`);
    fact(`game${key}Species`, String(project.species.length), `species in games/${id}/project.json`);
    fact(`game${key}Tasks`, String((project.tasks ?? []).length), `tasks in games/${id}/project.json`);
    fact(`game${key}Languages`, String(1 + readdirSync(join(dir, 'strings')).filter(f => f.endsWith('.json')).length), `the default language and the tables under games/${id}/strings/`);
    fact(`game${key}Features`, String(coverageOf(dir, features).filter(f => f.count > 0).length), `features of tools/coverage.mjs that games/${id} uses`);
    const have = view => existsSync(join(dir, 'recordings', view === 'topdown' ? 'playthrough.json' : `playthrough-${view}.json`));
    for (const view of Object.keys(recordings)) if (have(view)) recordings[view]++;
    if (Object.keys(recordings).every(have)) threeViews++;
  }
  // 08_verification.md says each game has a whole-game recording in each of the three views; a game that lacks one makes that false.
  if (threeViews !== ids.length) throw new Error(`games: ${ids.length - threeViews} of ${ids.length} games lack a whole-game recording in one of the three views; the paper says each has one in each view (08_verification.md, 12_limitations.md)`);
  fact('playthroughTopdown', String(recordings.topdown), 'games with recordings/playthrough.json');
  fact('playthroughChase', String(recordings.chase), 'games with recordings/playthrough-chase.json');
  fact('playthroughFirstperson', String(recordings.firstperson), 'games with recordings/playthrough-firstperson.json');
  fact('playthroughRecordings', String(recordings.topdown + recordings.chase + recordings.firstperson), 'whole-game recordings of the three views, summed over the games');
  fact('gamesInThreeViews', String(threeViews), 'games with a whole-game recording in each of the three views');
  fact('licenceName', grab('tools/export.mjs', /export const LICENCE = \{ name: '([^']+)'/), 'LICENCE.name in tools/export.mjs');

  // The open work: the backlog entries the next-actions list names, counted once each (TODO.md, "Do next").
  const todo = read('TODO.md');
  const doNext = todo.match(/^## Do next\n([\s\S]*?)^## /m);
  if (!doNext) throw new Error('TODO.md: could not find the "Do next" section');
  fact('openBacklogEntries', String(new Set(doNext[1].match(/\*\*[A-Z]-\d+\*\*/g) ?? []).size), 'backlog keys in bold in the "Do next" list of TODO.md, each counted once');

  // The gate: one line for each check of tools/check.mjs (each entry of its CHECKS list).
  const gate = read('tools/check.mjs');
  const checks = gate.match(/^ {2}\{ id: '[a-z-]+'/gm) ?? [];
  if (checks.length === 0 || !gate.includes("{ id: 'tests'") || !gate.includes("{ id: 'types'")) throw new Error('tools/check.mjs: could not find the CHECKS list with the tests and types checks');
  fact('gateChecks', String(checks.length), 'entries of the CHECKS list in tools/check.mjs, one line of the gate each');

  // Verification.
  const parity = read('tests/parity.test.ts');
  const seeds = (parity.match(/\.\.\.\[([\d, ]+)\]\.map\(seed/) ?? [])[1];
  if (seeds === undefined) throw new Error('tests/parity.test.ts: could not find the generated seeds');
  fact('parityStatesPerWorld', grab('tests/parity.test.ts', /const STATES_PER_WORLD = (\d+);/), 'STATES_PER_WORLD in tests/parity.test.ts');
  fact('parityWorlds', String(seeds.split(',').length + 1), 'the starter plus one generated world for each seed in tests/parity.test.ts');
  fact('parityStateFloor', grab('tests/parity.test.ts', /seen\.states >= (\d+)/), 'the least number of states the parity test asserts it visited');
  const scenes = read('tests/golden/scenes.ts');
  fact('goldenLevels', String(grab('tests/golden/scenes.ts', /const LEVELS: readonly number\[\] = \[([^\]]*)\]/).split(',').length), 'exploration levels in tests/golden/scenes.ts');
  fact('goldenPlaces', String((scenes.match(/const PLACES[\s\S]*?\n\];/)[0].match(/\{ key: '/g) ?? []).length), 'places in tests/golden/scenes.ts');
  const fp = scenes.match(/key: 'firstperson'[^}]*width: (\d+), height: (\d+)/);
  if (!fp) throw new Error('tests/golden/scenes.ts: could not find the first-person golden size');
  fact('goldenFirstpersonWidth', fp[1], 'the first-person width of the golden scenes');
  fact('goldenFirstpersonHeight', fp[2], 'the first-person height of the golden scenes');
  const digests = Object.keys(JSON.parse(read('tests/golden/digests.json'))).length;
  fact('goldenExtraScenes', String(digests - VIEW_ORDER.length * Number(grab('tests/golden/scenes.ts', /const LEVELS: readonly number\[\] = \[([^\]]*)\]/).split(',').length) * (scenes.match(/const PLACES[\s\S]*?\n\];/)[0].match(/\{ key: '/g) ?? []).length), 'entries in tests/golden/digests.json beyond the grid of every view, level and place');
  const fixtureWorlds = (scenes.match(/export const FIXTURE_SCENES[\s\S]*?\n\];/)?.[0].match(/^ {2}\{\n? *name: '/gm) ?? []).length;
  if (fixtureWorlds === 0) throw new Error('tests/golden/scenes.ts: could not find the fixed-world scenes');
  fact('goldenFixtureWorlds', String(fixtureWorlds), 'fixed-world scenes in FIXTURE_SCENES of tests/golden/scenes.ts, each drawn in every view');
  fact('goldenFixtureScenes', String(fixtureWorlds * VIEW_ORDER.length), 'the fixed-world scenes times the views');
  fact('goldenChaseExtras', String(digests - VIEW_ORDER.length * Number(grab('tests/golden/scenes.ts', /const LEVELS: readonly number\[\] = \[([^\]]*)\]/).split(',').length) * (scenes.match(/const PLACES[\s\S]*?\n\];/)[0].match(/\{ key: '/g) ?? []).length - fixtureWorlds * VIEW_ORDER.length), 'the golden scenes beyond the grid and the fixed worlds: the chase view\'s own scenes');
  fact('goldenClock', grab('tests/golden/scenes.ts', /const CLOCK = ([\d.]+);/), 'CLOCK in tests/golden/scenes.ts: the clock of every golden scene');
  fact('revealGoldenApply', String(JSON.parse(read('tests/reveal.golden.json')).apply.length), 'applyReveal cases in tests/reveal.golden.json');
  fact('tuningGridPoints', String(Number(grab('src/reveal/reveal.ts', /for \(let i = 0; i <= (\d+); i\+\+\) points\.add/)) + 1), 'the grid checkTuning samples, in src/reveal/reveal.ts');

  // Performance: the record tools/manuscripts/measure.mjs wrote, never a fresh timing.
  const m = JSON.parse(read('tools/manuscripts/measurements.json'));
  const row = (list, view, size) => {
    const r = list.find(x => x.view === view && x.size === size);
    if (!r) throw new Error(`tools/manuscripts/measurements.json: no ${view} ${size} row; run node tools/manuscripts/measure.mjs`);
    return r;
  };
  const frame = (key, list, view, size) => {
    const r = row(list, view, size);
    fact(`${key}Low`, one(r.low), `lowest of ${m.runs} medians, ${view} ${size}, in tools/manuscripts/measurements.json`);
    fact(`${key}High`, one(r.high), `highest of ${m.runs} medians, ${view} ${size}, in tools/manuscripts/measurements.json`);
  };
  // The paper says what these numbers mean, not only what they are: every benchmark case meets its budget, all gradient cases
  // stay under the line where the benchmark fails, the first-person and chase gradient cases are over the shipped-size budget,
  // and the top-down gradient case stays within it. A re-measure that breaks any of these would make the prose false while the
  // check stayed green, so it stops here.
  const limit = Number(grab('tools/bench.mjs', /export const BUDGET_MS = (\d+)/));
  const failFactor = Number(grab('tools/bench.mjs', /export const FAIL_FACTOR = ([\d.]+)/));
  for (const r of m.benchmark) {
    if (!(r.high <= r.budget)) throw new Error(`tools/manuscripts/measurements.json: ${r.view} ${r.size} took up to ${r.high} ms, over its budget of ${r.budget} ms; the paper says every benchmark case meets its budget (section 09_performance.md)`);
  }
  for (const r of m.gradient) {
    const underFail = r.high < limit * failFactor;
    const overBudget = r.low > limit;
    const withinBudget = r.high <= limit;
    const ok = r.view === 'top-down' ? underFail && withinBudget : underFail && overBudget;
    if (!ok) {
      const claim = r.view === 'top-down' ? `within the ${limit} ms budget and under ${limit * failFactor} ms` : `over the ${limit} ms budget and under ${limit * failFactor} ms`;
      throw new Error(`tools/manuscripts/measurements.json: the ${r.view} gradient case took ${r.low} to ${r.high} ms; the paper says it is ${claim} (09_performance.md, 11_limitations.md, 00_abstract.md, 02_goals.md)`);
    }
  }
  frame('perfTopdown', m.benchmark, 'top-down', '240x160');
  frame('perfTopdownDouble', m.benchmark, 'top-down', '480x320');
  frame('perfFirst', m.benchmark, 'first-person', '320x200');
  frame('perfFirstDouble', m.benchmark, 'first-person', '640x400');
  frame('perfGradientTopdown', m.gradient, 'top-down', '240x160');
  frame('perfGradientFirst', m.gradient, 'first-person', '320x200');
  frame('perfChase', m.benchmark, 'chase', '320x200');
  frame('perfChaseDouble', m.benchmark, 'chase', '640x400');
  frame('perfGradientChase', m.gradient, 'chase', '320x200');
  fact('perfMachine', m.machine, 'the machine named in tools/manuscripts/measurements.json');
  fact('perfNode', m.node, 'the Node version named in tools/manuscripts/measurements.json');
  fact('perfDate', m.measuredOn, 'the date named in tools/manuscripts/measurements.json');
  fact('perfRuns', String(m.runs), 'runs of the benchmark in tools/manuscripts/measurements.json');
  fact('perfFrames', String(m.frames), 'frames timed in each run');
  fact('perfWarmup', String(m.warmup), 'frames drawn before timing in each run');
  const budget = Number(grab('tools/bench.mjs', /export const BUDGET_MS = (\d+)/));
  const factor = Number(grab('tools/bench.mjs', /export const FAIL_FACTOR = ([\d.]+)/));
  fact('benchFailMs', String(budget * factor), 'BUDGET_MS times FAIL_FACTOR in tools/bench.mjs: where a shipped-size frame fails');
  fact('benchDoubleBudgetMs', String(budget * 4), 'four times BUDGET_MS: the budget of a frame twice as wide and tall');
  fact('benchDoubleFailMs', String(budget * 4 * factor), 'four times BUDGET_MS times FAIL_FACTOR: where a double-size frame fails');
  fact('frameBudgetMs', String(Math.round(1000 / Number(grab('src/studio/playtest/index.ts', /const STEP = 1 \/ (\d+);/)) * 10) / 10), 'one thousand over the step rate, in milliseconds');

  formalFacts(fact);
}


// ---- The formal reading: what the statements and diagrams of the paper count ---------------------------------------

function formalFacts(fact) {
  // Layers as an order: ranks, maximal layers, and the pairs that lie below a layer without being imported by it.
  const names = Object.keys(LAYERS);
  const below = new Map();
  const reach = l => {
    if (below.has(l)) return below.get(l);
    below.set(l, null); // a cycle would come back here
    const set = new Set();
    for (const k of LAYERS[l]) {
      set.add(k);
      const inner = reach(k);
      if (inner === null) throw new Error(`tools/boundaries.mjs: ${l} and ${k} import each other through a cycle; the paper says the layers are partially ordered`);
      for (const r of inner) set.add(r);
    }
    below.set(l, set);
    return set;
  };
  for (const l of names) reach(l);
  for (const l of names) if (l !== 'core' && !below.get(l).has('core')) throw new Error(`tools/boundaries.mjs: ${l} does not lie above core; the paper says core is the least layer`);
  const rank = {};
  const rankOf = l => (rank[l] ??= LAYERS[l].length === 0 ? 0 : 1 + Math.max(...LAYERS[l].map(rankOf)));
  names.forEach(rankOf);
  const imported = new Set(Object.values(LAYERS).flat());
  const maximal = names.filter(l => !imported.has(l));
  if (names.filter(l => LAYERS[l].length === 0).join() !== 'core') throw new Error('tools/boundaries.mjs: core is no longer the only layer that imports nothing');
  if (maximal.join() !== 'engine,player,app') throw new Error(`tools/boundaries.mjs: the maximal layers are ${maximal.join(', ')}; the paper names engine, player and app`);
  fact('layerRankCount', String(Math.max(...Object.values(rank)) + 1), 'the number of ranks of the layer order: one more than the longest chain of imports');
  fact('maximalLayerCount', String(maximal.length), 'layers that no layer may import (engine, player, app)');
  let indirect = 0;
  for (const l of names) for (const k of below.get(l)) if (!LAYERS[l].includes(k)) indirect++;
  fact('layerIndirectPairs', String(indirect), 'pairs of layers where one lies below the other through a chain and not by a direct import');
  if (!(LAYERS.ui.includes('sim') && LAYERS.ui.includes('render') && !LAYERS.ui.includes('world') && below.get('ui').has('world'))) throw new Error('tools/boundaries.mjs: the ui layer no longer reaches world only through sim; the paper uses that pair as its example');

  // The import statements of the tree, read by the one reader the gate and the export walk share (tools/imports.mjs).
  const src = join(ROOT, 'src');
  let all = 0;
  for (const rel of walk(src)) {
    if (!rel.endsWith('.ts')) continue;
    const layer = rel.split('/')[0];
    for (const { spec } of scanImports(readFileSync(join(src, rel), 'utf8'))) {
      all++;
      if (spec === null) throw new Error(`src/${rel} has a dynamic import with no literal file; the paper says the gate follows every import`);
      if (!spec.startsWith('.')) throw new Error(`src/${rel} imports ${spec}; the paper says no import names a package`);
      const target = posix.normalize(posix.join(dirname(rel), spec)).split('/')[0];
      if (target !== layer && !LAYERS[layer].includes(target)) throw new Error(`src/${rel}: the ${layer} layer may not import from ${target}; the paper says no violation exists`);
    }
  }
  fact('importStatements', String(all), 'import and re-export statements under src/, read by scanImports in tools/imports.mjs, the reader the gate and the export walk share');

  // Tuning: the constants of checkTuning.
  fact('detailFirstTexels', grab('src/reveal/reveal.ts', /p\.saturation > NEAR && p\.texels < (\d+)\)/), 'the texel count below which no saturation may appear, in checkTuning of src/reveal/reveal.ts');
  fact('tuningTolerance', `10^{-${grab('src/reveal/reveal.ts', /const NEAR = 1e-(\d+);/)}}`, 'NEAR in src/reveal/reveal.ts: the tolerance of checkTuning, as a power of ten for use in mathematics');

  // The paper's own statements and diagrams, counted from its sources and from the figure list.
  const dir = sourceDir('architecture');
  let statements = 0;
  for (const f of readdirSync(dir).filter(f => /^\d\d_.*\.md$/.test(f))) statements += (readFileSync(join(dir, f), 'utf8').match(/\\begin\{(?:definition|invariant|proposition|lemma|corollary|property|procedure)\}/g) ?? []).length;
  fact('statementCount', String(statements), 'definitions, invariants, lemmas, propositions, corollaries, properties and algorithms in the sections of the architecture paper');
  fact('figureDiagramCount', String(Object.keys(FIGURES).filter(f => f.startsWith('fig_ar_') && !/^fig_ar_(cover|plate\d)\.png$/.test(f)).length), 'diagrams of the architecture paper in tools/manuscripts/figure-files.mjs, besides its cover and plates');
}
