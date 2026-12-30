// The single source of every number the two manuscripts state, read from the repository itself.
//
// A number a manuscript prints is a token, {{STAGE_SPECTRUM}}, never a typed digit. This file computes
// each token from the code, the data or the tests that own the fact, and checks that the manuscripts
// type no number of their own.
//
//   node tools/manuscripts/facts.mjs --tokens                 the token map, as JSON
//   node tools/manuscripts/facts.mjs --table                  the tokens as a Markdown table, with where each comes from
//   node tools/manuscripts/facts.mjs --check [name|all]       fail on a typed number, an unknown token, an uncited
//                                                             bibliography entry, a citation with no entry, an unknown
//                                                             figure, a bad config, or a name the franchise patterns catch
//   node tools/manuscripts/facts.mjs --hydrate <manuscript dir> <out dir>
//                                                             write the sections with every token replaced
//   node tools/manuscripts/facts.mjs --digest <name>          the digest of everything a render of <name> depends on
//   node tools/manuscripts/facts.mjs --stamp <name> [commit]  after a render: record the PDF's digest beside the sources' digest
//   node tools/manuscripts/facts.mjs --stale <name>           fail when the recorded PDF was rendered from older sources
//
// To add a token: add one `fact(...)` line to computeFacts(), with the camelCase key (hullPeakAt becomes
// HULL_PEAK_AT), its value as a string, and a short note on where it comes from. Compute it from the
// source that owns it; never repeat a constant here that the code could be asked for.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { LAYERS, HEADLESS } from '../boundaries.mjs';
import { ROOT, isMain, requireNode, walk } from '../lib.mjs';
import { FIGURES, FIGURE_PREFIX } from './figure-files.mjs';
import { figureDigests } from './figures.mjs';
import { MANUSCRIPTS, figuresDir, names, pdfDir, pdfFile, projectDir, recordFile, sourceDir } from './paths.mjs';

export { MANUSCRIPTS, figuresDir, names, pdfDir, pdfFile, projectDir, recordFile, sourceDir };
import { CAPTURE_AMOUNT, CAPTURE_RADIUS } from '../../src/world/deeds.ts';
import { DEFAULT_TUNING, REVEAL_STAGES, SIGHT_CAP, reveal } from '../../src/reveal/reveal.ts';
import { CAPTURE_CEILING, CAPTURE_FLOOR, ACCORD_WEIGHT, FAMILIARITY_WEIGHT, NEUTRAL_ACCORD, WEAKNESS_WEIGHT } from '../../src/rules/capture.ts';
import { MAX_STAGE, MAX_PARTY, RUN_BONUS } from '../../src/rules/battle.ts';
import { MAX_KNOWN_MOVES, MAX_LEVEL, MAX_QUIRK, STAT_NAMES } from '../../src/rules/creature.ts';
import { HUE_REACH, STAGE_ORDER } from '../../src/rules/growth.ts';
import { effectiveness } from '../../src/rules/elements.ts';
import { ITEM_KINDS } from '../../src/rules/items.ts';
import { CAPTURED_VALUE, KNOWLEDGE_LEVELS, MASTERED_VALUE, MASTERY_LEVEL, PARTY_SIZE, SEEN_CEILING, SEEN_STEP, SEEN_VALUE, STORAGE_SIZE } from '../../src/rules/party.ts';
import { LOW_VIGOR, SKILLS, STEADY_FOCUS, SWITCH_MARGIN } from '../../src/rules/opponent.ts';
import { STORY_DEFS } from '../../src/content/script.ts';
import { WORKSHOPS } from '../../src/studio/workshops.ts';
import { TUNING as PLAY_TUNING } from '../../src/sim/step.ts';
import { INTERACT_REACH } from '../../src/world/entities.ts';
import { MAX_LENS_SHIFT } from '../../src/rules/battle-items.ts';
import { SCRAMBLE } from '../../src/rules/battle.ts';
import { AUTOSAVE_SECONDS } from '../../src/runtime/storage.ts';
import { FOV_MIN, FOV_MAX, TURN_MIN, TURN_MAX } from '../../src/render/comfort.ts';
import { THIN_MIST } from '../../src/reveal/access.ts';
import { WALK_INTERVAL } from '../../src/reveal/moments.ts';
import { MENU_ROWS } from '../../src/render/battle.ts';
import { PAUSE_DESTINATIONS } from '../../src/ui/screens/pause.ts';
import { HINTS } from '../../src/ui/notices.ts';
import { DEFAULT_RULES, MAX_DIFFICULTIES } from '../../src/rules/ruleset.ts';
import { generatorNames } from '../../src/world/generators/index.ts';
import { architectureFacts } from './facts-architecture.mjs';
import { TOUCH_UI_BUTTONS } from '../../src/input/touch.ts';
import { defaultGame, gameDir, gameIds } from '../games.mjs';

/** The game the manuscripts draw and count: the studio's default game (studio.json). */
const EXAMPLE_GAME = defaultGame();

requireNode();

// ---- Where the manuscripts live ------------------------------------------------------------------------------

/** Guidance files the template never renders (its EXCLUDED_DOC_FILENAMES), plus the LaTeX preamble. */
const NOT_PROSE = new Set(['README.md', 'AGENTS.md', 'MANUSCRIPT_STATUS.md', 'SYNTAX.md', 'preamble.md']);

/** A section file is numbered: 00_abstract.md, 01_introduction.md, ..., 99_references.md. */
export const SECTION_FILE = /^\d\d_[a-z][a-z0-9_-]*\.md$/;

// ---- The facts -----------------------------------------------------------------------------------------------

const read = path => readFileSync(join(ROOT, path), 'utf8');
const readJson = path => JSON.parse(read(path));
const s = value => String(value);
const cap = word => word[0].toUpperCase() + word.slice(1);
const lines = text => text.split('\n').length - (text.endsWith('\n') ? 1 : 0);

/** One digit of the sight cap: three decimals, never a rounded claim of a whole number. */
const d3 = value => value.toFixed(3);

/** The first capture group of a pattern in a file, or an error naming both. */
function grab(path, pattern) {
  const m = read(path).match(pattern);
  if (!m) throw new Error(`${path}: could not find ${pattern}`);
  return m[1];
}

/** How many tests a file declares: its `it(` and `test(` calls. A loop that declares tests counts once. */
const declaredTests = text => (text.match(/^\s*(?:it|test)(?:\.\w+)?\(/gm) ?? []).length;

/**
 * Every fact, in the order the tokens are listed. Each is `fact(key, value, source)`; the value is a
 * string. The source is a short note on where it is read from, printed by --table.
 */
/** The publication fields of a manuscript's config.yaml that a release fills in; each is '' until then. */
export function publicationOf(name, dir = sourceDir(name)) {
  const path = join(dir, 'config.yaml');
  const cfg = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const field = key => (cfg.match(new RegExp(`^\\s*${key}:\\s*"([^"]*)"`, 'm')) || [])[1] ?? '';
  return { release_status: field('release_status'), last_published_version: field('last_published_version'), doi: field('doi'), version_doi: field('version_doi'), version_record: field('version_record') };
}

export function computeFacts() {
  const out = [];
  const fact = (key, value, source) => {
    if (typeof value !== 'string' || value === '') throw new Error(`fact ${key}: the value must be a non-empty string, not ${JSON.stringify(value)}`);
    if (out.some(f => f.key === key)) throw new Error(`fact ${key} is defined twice`);
    out.push({ key, value, source });
  };

  const pkg = readJson('package.json');
  fact('version', pkg.manuscriptVersion, 'package.json manuscriptVersion');
  fact('nodeMinimum', read('.node-version').trim().split('.')[0], '.node-version (major)');

  // A released manuscript's DOIs, from its own config: the one for all versions, and the one of this version.
  for (const name of names()) {
    const pub = publicationOf(name);
    if (pub.doi) fact(`${name}Doi`, pub.doi, `publication.doi in the ${name} manuscript's config.yaml (all versions)`);
    if (pub.version_doi) fact(`${name}VersionDoi`, pub.version_doi, `publication.version_doi in the ${name} manuscript's config.yaml`);
  }

  // The reveal: src/reveal/reveal.ts and the golden file that pins it.
  const t = DEFAULT_TUNING;
  fact('stageCount', s(REVEAL_STAGES.length), 'REVEAL_STAGES in src/reveal/reveal.ts');
  fact('stageSketch', s(t.stages.sketch), 'DEFAULT_TUNING.stages.sketch');
  fact('stageMono', s(t.stages.mono), 'DEFAULT_TUNING.stages.mono');
  fact('stageSpectrum', s(t.stages.spectrum), 'DEFAULT_TUNING.stages.spectrum');
  fact('stageMetallic', s(t.stages.metallic), 'DEFAULT_TUNING.stages.metallic');
  fact('sightCap', d3(SIGHT_CAP), 'SIGHT_CAP in src/reveal/reveal.ts, to three places');
  fact('sightCapOffsetDenominator', s(Math.round(1 / t.sightCapOffset)), 'DEFAULT_TUNING.sightCapOffset is one over this');
  fact('texelsMin', s(reveal(0).texels), 'reveal(0).texels');
  fact('texelsMax', s(reveal(1).texels), 'reveal(1).texels');
  fact('texelsFrom', s(t.texels.from), 'DEFAULT_TUNING.texels.from');
  fact('texelsTo', s(t.texels.to), 'DEFAULT_TUNING.texels.to');
  fact('mistFrom', s(t.mist.from), 'DEFAULT_TUNING.mist.from');
  fact('mistTo', s(t.mist.to), 'DEFAULT_TUNING.mist.to');
  fact('saturationFrom', s(t.saturation.from), 'DEFAULT_TUNING.saturation.from');
  fact('saturationTo', s(t.saturation.to), 'DEFAULT_TUNING.saturation.to');
  fact('hueFrom', s(t.hue.from), 'DEFAULT_TUNING.hue.from');
  fact('hueTo', s(t.hue.to), 'DEFAULT_TUNING.hue.to');
  fact('metallicFrom', s(t.metallic.from), 'DEFAULT_TUNING.metallic.from');
  fact('metallicTo', s(t.metallic.to), 'DEFAULT_TUNING.metallic.to');
  fact('hueSpanMax', s(reveal(1).hueSpan), 'reveal(1).hueSpan, in degrees');
  fact('rampCount', s(['texels', 'mist', 'saturation', 'hue', 'metallic'].filter(k => k in t).length), 'ramps in DEFAULT_TUNING');
  fact('revealGoldenPoints', s(readJson('tests/reveal.golden.json').reveal.length), 'points in tests/reveal.golden.json');
  fact('captureDeedRadius', s(CAPTURE_RADIUS), 'CAPTURE_RADIUS in src/world/deeds.ts');
  fact('captureDeedAmount', s(CAPTURE_AMOUNT), 'CAPTURE_AMOUNT in src/world/deeds.ts');

  // Layers: tools/boundaries.mjs and the files under src/.
  const layers = Object.keys(LAYERS);
  const srcFiles = walk(join(ROOT, 'src')).filter(f => f.endsWith('.ts'));
  fact('layerCount', s(layers.length), 'layers in tools/boundaries.mjs');
  fact('headlessLayerCount', s(HEADLESS.length), 'HEADLESS in tools/boundaries.mjs');
  fact('browserLayerCount', s(layers.length - HEADLESS.length), 'layers not in HEADLESS');
  fact('allowedImports', s(layers.reduce((n, l) => n + LAYERS[l].length, 0)), 'sum of the allowed imports of every layer');
  fact('srcFiles', s(srcFiles.length), 'TypeScript files under src/');
  fact('srcLines', s(srcFiles.reduce((n, f) => n + lines(readFileSync(join(ROOT, 'src', f), 'utf8')), 0)), 'lines in those files');
  for (const layer of layers) {
    fact(`layerFiles${cap(layer)}`, s(srcFiles.filter(f => f.split('/')[0] === layer).length), `files in src/${layer}/`);
    fact(`layerMayImport${cap(layer)}`, s(LAYERS[layer].length), `LAYERS.${layer} in tools/boundaries.mjs`);
  }

  // Rules: constants exported from src/rules and the rules' own folder of files.
  fact('maxLevel', s(MAX_LEVEL), 'MAX_LEVEL in src/rules/creature.ts');
  fact('maxKnownMoves', s(MAX_KNOWN_MOVES), 'MAX_KNOWN_MOVES');
  fact('maxQuirk', s(MAX_QUIRK), 'MAX_QUIRK');
  fact('statCount', s(STAT_NAMES.length), 'STAT_NAMES in src/rules/creature.ts');
  fact('partySize', s(PARTY_SIZE), 'PARTY_SIZE in src/rules/party.ts');
  fact('storageSize', s(STORAGE_SIZE), 'STORAGE_SIZE');
  fact('masteryLevel', s(MASTERY_LEVEL), 'MASTERY_LEVEL');
  fact('knowledgeLevelCount', s(KNOWLEDGE_LEVELS.length), 'KNOWLEDGE_LEVELS');
  fact('seenValue', s(SEEN_VALUE), 'SEEN_VALUE');
  fact('seenStep', s(SEEN_STEP), 'SEEN_STEP');
  fact('seenCeiling', s(SEEN_CEILING), 'SEEN_CEILING');
  fact('capturedValue', s(CAPTURED_VALUE), 'CAPTURED_VALUE');
  fact('masteredValue', s(MASTERED_VALUE), 'MASTERED_VALUE');
  fact('hueReach', s(HUE_REACH), 'HUE_REACH in src/rules/growth.ts, in degrees');
  fact('growthStageCount', s(STAGE_ORDER.length), 'STAGE_ORDER in src/rules/growth.ts');
  fact('maxBattleStage', s(MAX_STAGE), 'MAX_STAGE in src/rules/battle.ts');
  fact('maxBattleParty', s(MAX_PARTY), 'MAX_PARTY in src/rules/battle.ts');
  fact('runBonus', s(RUN_BONUS), 'RUN_BONUS in src/rules/battle.ts');
  fact('captureFloor', s(CAPTURE_FLOOR), 'CAPTURE_FLOOR in src/rules/capture.ts');
  fact('captureCeiling', s(CAPTURE_CEILING), 'CAPTURE_CEILING');
  fact('weaknessWeight', s(WEAKNESS_WEIGHT), 'WEAKNESS_WEIGHT');
  fact('accordWeight', s(ACCORD_WEIGHT), 'ACCORD_WEIGHT');
  fact('familiarityWeight', s(FAMILIARITY_WEIGHT), 'FAMILIARITY_WEIGHT');
  fact('neutralAccord', s(NEUTRAL_ACCORD), 'NEUTRAL_ACCORD');
  fact('skillCount', s(SKILLS.length), 'SKILLS in src/rules/opponent.ts');
  fact('lowVigor', s(LOW_VIGOR), 'LOW_VIGOR');
  fact('switchMargin', s(SWITCH_MARGIN), 'SWITCH_MARGIN');
  fact('steadyFocus', s(STEADY_FOCUS), 'STEADY_FOCUS');
  const swings = Array.from({ length: 360 }, (_, d) => effectiveness(d, 0));
  fact('effectivenessMax', s(Math.max(...swings)), 'the largest effectiveness(a, d) over whole-degree hues (src/rules/elements.ts)');
  fact('effectivenessMin', s(Math.min(...swings)), 'the smallest effectiveness(a, d) over whole-degree hues');
  fact('itemKindCount', s(ITEM_KINDS.length), 'ITEM_KINDS in src/rules/items.ts');

  // The studio and the story language.
  fact('workshopCount', s(WORKSHOPS.length), 'WORKSHOPS in src/studio/workshops.ts');
  fact('workshopsLive', s(WORKSHOPS.filter(w => w.status !== 'planned').length), 'workshops whose status is not planned');
  fact('workshopsPlanned', s(WORKSHOPS.filter(w => w.status === 'planned').length), 'workshops whose status is planned');
  const steps = STORY_DEFS.step.oneOf.map(o => o.properties.do.const);
  fact('stepTypeCount', s(steps.length), 'step types in STORY_DEFS (src/content/script.ts)');
  fact('maxSteps', grab('src/content/script.ts', /const MAX_STEPS = (\d+)/), 'MAX_STEPS in src/content/script.ts');

  // Performance and the golden frames.
  fact('benchBudgetMs', grab('tools/bench.mjs', /export const BUDGET_MS = (\d+)/), 'BUDGET_MS in tools/bench.mjs');
  fact('benchFailFactor', grab('tools/bench.mjs', /export const FAIL_FACTOR = ([\d.]+)/), 'FAIL_FACTOR in tools/bench.mjs');
  const sizes = [...read('tools/bench.mjs').matchAll(/\['(top-down|first-person)', \w+, (\d+), (\d+)\]/g)];
  const size = view => sizes.find(m => m[1] === view);
  if (!size('top-down') || !size('first-person')) throw new Error('tools/bench.mjs: could not find the shipped frame sizes');
  fact('topdownWidth', size('top-down')[2], 'the top-down size in tools/bench.mjs');
  fact('topdownHeight', size('top-down')[3], 'the top-down size in tools/bench.mjs');
  fact('firstpersonWidth', size('first-person')[2], 'the first-person size in tools/bench.mjs');
  fact('firstpersonHeight', size('first-person')[3], 'the first-person size in tools/bench.mjs');
  fact('tilePixels', grab('src/render/topdown.ts', /export const TILE_PX = (\d+)/), 'TILE_PX in src/render/topdown.ts');
  fact('goldenFrames', s(Object.keys(readJson('tests/golden/digests.json')).length), 'entries in tests/golden/digests.json');

  // Tests, counted statically so that producing the number never runs the suite.
  const testFiles = readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.ts'));
  fact('testFiles', s(testFiles.length), 'tests/*.test.ts');
  fact('testCases', s(testFiles.reduce((n, f) => n + declaredTests(read(`tests/${f}`)), 0)), 'it( and test( declarations in those files');

  // Reader pages. Contributor guides do not contribute to the published counts.
  const isReaderPage = file => file.endsWith('.md') && file !== 'AGENTS.md';
  const docs = readdirSync(join(ROOT, 'docs')).filter(isReaderPage);
  const handbook = existsSync(join(ROOT, 'docs', 'handbook')) ? readdirSync(join(ROOT, 'docs', 'handbook')).filter(isReaderPage) : [];
  fact('docPages', s(docs.length), 'docs/*.md');
  fact('handbookPages', s(handbook.length), 'docs/handbook/*.md');

  // The starter project, read as data.
  const starter = readJson(`games/${EXAMPLE_GAME}/project.json`);
  const maps = starter.world.maps.map(m => readJson(`games/${EXAMPLE_GAME}/maps/${m}.json`));
  const hues = starter.species.map(sp => sp.hue).filter(h => typeof h === 'number');
  const regionNames = new Set(maps.flatMap(m => (m.regions ?? []).map(r => r.name)));
  fact('starterMaps', s(maps.length), 'maps listed by the example game project.json');
  fact('starterRegions', s(regionNames.size), 'distinct region names across the starter maps');
  fact('starterSpecies', s(starter.species.length), 'species in the example game project.json');
  fact('starterAchromatic', s(starter.species.length - hues.length), 'species with no hue');
  fact('starterHues', s(new Set(hues).size), 'distinct species hues');
  fact('starterMoves', s(starter.moves.length), 'moves in the example game project.json');
  fact('starterItems', s(starter.items.length), 'items in the example game project.json');
  fact('starterEncounterZones', s(starter.encounters.length), 'encounter zones in the example game project.json');
  fact('starterTasks', s((starter.tasks ?? []).length), 'tasks in the example game project.json');
  const meadow = maps[0];
  fact('starterWidth', s(meadow.width), 'width of the first starter map');
  fact('starterHeight', s(meadow.height), 'height of the first starter map');

  // What a player meets: the handbook's own numbers (the walking, the looking, the controls and the saves).
  fact('sightRadius', s(PLAY_TUNING.sightRadius), 'TUNING.sightRadius in src/sim/step.ts, in tiles');
  fact('beaconRadius', s(PLAY_TUNING.beaconRadius), 'TUNING.beaconRadius in src/sim/step.ts, in tiles');
  fact('sprintFactor', s(PLAY_TUNING.sprintFactor), 'TUNING.sprintFactor in src/sim/step.ts');
  fact('interactReach', s(INTERACT_REACH), 'INTERACT_REACH in src/world/entities.ts, in tiles');
  fact('maxLensShift', s(MAX_LENS_SHIFT), 'MAX_LENS_SHIFT in src/rules/battle-items.ts, in percentage points');
  fact('scrambleRecoil', s(SCRAMBLE.recoilPercent), 'SCRAMBLE.recoilPercent in src/rules/battle.ts, in percent');
  fact('autosaveSeconds', s(AUTOSAVE_SECONDS), 'AUTOSAVE_SECONDS in src/runtime/storage.ts');
  fact('fovMin', s(FOV_MIN), 'FOV_MIN in src/render/comfort.ts, in degrees');
  fact('fovMax', s(FOV_MAX), 'FOV_MAX in src/render/comfort.ts, in degrees');
  fact('turnMin', s(TURN_MIN), 'TURN_MIN in src/render/comfort.ts');
  fact('turnMax', s(TURN_MAX), 'TURN_MAX in src/render/comfort.ts');
  fact('thinMist', s(THIN_MIST), 'THIN_MIST in src/reveal/access.ts');
  fact('menuRows', s(MENU_ROWS), 'MENU_ROWS in src/render/battle.ts');
  fact('pauseEntries', s(PAUSE_DESTINATIONS.length), 'PAUSE_DESTINATIONS in src/ui/screens/pause.ts');
  fact('hintCount', s(HINTS.length), 'HINTS in src/ui/notices.ts: the first-minute hints of the exported player');
  fact('ruleCount', s(Object.keys(DEFAULT_RULES).length), 'the fields of DEFAULT_RULES in src/rules/ruleset.ts: the rules a project may tune');
  fact('difficultyMax', s(MAX_DIFFICULTIES), 'MAX_DIFFICULTIES in src/rules/ruleset.ts: the most difficulty presets a project lists');
  fact('generatorCount', s(generatorNames().length), 'the world generators registered in src/world/generators/index.ts');
  fact('walkPulseInterval', s(WALK_INTERVAL), 'WALK_INTERVAL in src/reveal/moments.ts, in seconds');
  fact('touchButtons', s(TOUCH_UI_BUTTONS.length + 1), 'TOUCH_UI_BUTTONS in src/input/touch.ts plus the Switch view button');
  const playedThrough = gameIds().filter(id => ['playthrough.json', 'playthrough-chase.json', 'playthrough-firstperson.json'].every(f => existsSync(join(gameDir(id), 'recordings', f))));
  fact('gamesPlayedThrough', s(playedThrough.length), 'games under games/ with a whole-game recording in each of the three views (recordings/playthrough*.json)');
  fact('stirSeconds', grab('src/studio/playtest/index.ts', /t - lastStir < (\d+)/), 'the stir pause in src/studio/playtest/index.ts, in seconds');

  // The numbers only the architecture paper states (tools/manuscripts/facts-architecture.mjs).
  architectureFacts(fact);

  return out;
}

/** camelCase fact names become UPPER_SNAKE tokens: hullPeakAt -> HULL_PEAK_AT. */
export const tokenName = key => key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();

/** The token map, sorted by name. */
export function tokens(facts = computeFacts()) {
  const map = Object.fromEntries(facts.map(f => [tokenName(f.key), f.value]));
  return Object.fromEntries(Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The tokens as a Markdown table with each one's source. */
export function table(facts = computeFacts()) {
  const rows = facts.map(f => [tokenName(f.key), f.value, f.source]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return ['| Token | Value | Source |', '|---|---|---|', ...rows.map(([k, v, src]) => `| \`{{${k}}}\` | ${v} | ${src} |`)].join('\n');
}

// ---- Reading a manuscript ------------------------------------------------------------------------------------

const TOKEN = /\{\{([A-Z][A-Z0-9_]*)\}\}/g;
const sha256 = data => createHash('sha256').update(data).digest('hex');

/** The prose sections of a manuscript source directory, sorted. */
export const sectionFiles = dir => (existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.md') && !NOT_PROSE.has(f)).sort() : []);

/** Entry keys of a BibTeX file. */
export const bibKeys = text => [...text.matchAll(/@(?!comment\b|string\b|preamble\b)\w+\s*\{\s*([^,\s]+)\s*,/gi)].map(m => m[1]);

const blank = text => text.replace(/[^\n]/g, ' ');

/**
 * The prose of one section with everything that is not prose blanked, line numbers kept: fenced code,
 * comments, code spans, tokens, link targets, labels, block fences, addresses and citations. Math is
 * blanked by the caller, because math has its own rule.
 */
function proseOf(text) {
  return text
    .replace(/^```[\s\S]*?^```/gm, blank)
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/`[^`\n]*`/g, blank)
    .replace(TOKEN, blank)
    .replace(/\]\([^)\s]*\)(\{[^}]*\})?/g, m => ']' + blank(m.slice(1)))
    .replace(/\{#[^}]*\}/g, blank)
    .replace(/\{[^}\n]*\.[a-z][^}\n]*\}/g, blank)
    .replace(/^:::.*$/gm, blank)
    .replace(/<https?:\/\/[^>\s]*>/g, blank)
    .replace(/\[[^[\]]*@[^[\]]*\]/g, blank)
    .replace(/^\s*\|?[\s:|-]*-{3,}[\s:|-]*\|?\s*$/gm, blank)  // a table's rule line
    .replace(/^(#{1,6}\s+)\d+(?:\.\d+)*(?=\s)/gm, (m, hashes) => hashes + ' '.repeat(m.length - hashes.length))  // typed section numbering
    .replace(/^(\s*)\d+[.)](?=\s)/gm, (m, space) => space + ' '.repeat(m.length - space.length));  // ordered-list markers
}

/** Problems with the numbers one section types: any digit outside math, and a result (two digits or a decimal) inside it. */
function numberProblems(path, text) {
  const out = [];
  let body = proseOf(text);
  const lineOf = index => body.slice(0, index).split('\n').length;
  // Math is `$...$`, `$$...$$`, and `\(...\)`: the last is what a statement written as raw LaTeX uses, because the template reads only that form as math there.
  body = body.replace(/\$\$[\s\S]*?\$\$|\$(?:[^$\n]|\n(?![ \t]*\n))+?\$|\\\((?:[^\n]|\n(?![ \t]*\n))+?\\\)/g, (span, index) => {
    const inner = span.replace(/\\[a-zA-Z]+/g, m => ' '.repeat(m.length));
    for (const n of inner.matchAll(/\d*\.\d+|\d{2,}/g)) out.push(`${path}:${lineOf(index + n.index)}: ${n[0]} in math is a result; make it a token`);
    return blank(span);
  });
  body.split('\n').forEach((line, i) => {
    for (const n of line.matchAll(/\d+(?:[.,]\d+)*/g)) out.push(`${path}:${i + 1}: ${n[0]} is typed; make it a token or write it as a word`);
  });
  return out;
}

// ---- The franchise-name check ---------------------------------------------------------------------------------

const PATTERN_DIGESTS = join(ROOT, 'tools', 'manuscripts', 'franchise.sha256');

/** Lower-case letters of a word with accents removed: "Pokémon" and "pokemon" are one word. */
const plain = word => word.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** Every run of one to three consecutive words of a text, plain and joined by one space. */
export function phrases(text) {
  const words = wordsOf(text);
  const out = new Set();
  for (let i = 0; i < words.length; i++) for (let n = 1; n <= 3 && i + n <= words.length; n++) out.add(words.slice(i, i + n).join(' '));
  return out;
}

/** The plain words of a phrase. */
const wordsOf = phrase => phrase.split(/[^\p{L}]+/u).map(plain).filter(Boolean);

/** The digest a pattern is stored under: SHA-256 of its plain, space-joined words (one to three of them). */
export const patternDigest = phrase => sha256(wordsOf(phrase).join(' '));

/**
 * Names of other people's games, found without this repository containing any. The committed file holds
 * only SHA-256 digests of plain one-to-three word phrases; every phrase of every manuscript file is
 * hashed and looked up. A person can add their own patterns, as regular expressions one to a line, in a
 * file outside the repository named by FRONTIER_FRANCHISE_PATTERNS.
 */
export function franchiseProblems(files, options = {}) {
  const out = [];
  const digests = new Set();
  const file = options.digestFile ?? PATTERN_DIGESTS;
  if (existsSync(file)) for (const line of readFileSync(file, 'utf8').split('\n')) if (/^[0-9a-f]{64}$/.test(line.trim())) digests.add(line.trim());
  const extra = options.patternFile ?? process.env.FRONTIER_FRANCHISE_PATTERNS;
  const regexes = [];
  if (extra) {
    if (!existsSync(extra)) throw new Error(`FRONTIER_FRANCHISE_PATTERNS names ${extra}, which does not exist`);
    for (const line of readFileSync(extra, 'utf8').split('\n')) if (line.trim() && !line.trim().startsWith('#')) regexes.push(new RegExp(line.trim(), 'iu'));
  }
  for (const [path, text] of files) {
    text.split('\n').forEach((line, i) => {
      for (const phrase of phrases(line)) if (digests.has(sha256(phrase))) out.push(`${path}:${i + 1}: a name that the franchise digests list; describe the genre, never someone else's game`);
      for (const re of regexes) if (re.test(line)) out.push(`${path}:${i + 1}: matches a pattern of FRONTIER_FRANCHISE_PATTERNS`);
    });
  }
  return out;
}

// ---- The check -----------------------------------------------------------------------------------------------

/** The citation keys and the labels a text refers to with [@...]. */
function references(text) {
  const keys = new Set();
  const labels = new Set();
  for (const m of text.matchAll(/\[([^[\]]*@[^[\]]*)\]/g)) for (const k of m[1].matchAll(/@([A-Za-z0-9_]+(?::[A-Za-z0-9_-]+)?|[A-Za-z0-9_][A-Za-z0-9_-]*)/g)) (k[1].includes(':') ? labels : keys).add(k[1]);
  return { keys, labels };
}

/**
 * Problems in one manuscript source directory. `T` is the token map; `options.rootLabel` names the
 * directory in messages; `options.figureNames` is the set of figures a section may place.
 */
export function directoryProblems(dir, T, options = {}) {
  const out = [];
  const label = options.rootLabel ?? relative(ROOT, dir);
  if (!existsSync(dir)) return [`${label}: missing`];
  const sections = sectionFiles(dir);
  if (!sections.length) out.push(`${label}: no sections`);
  const figureNames = options.figureNames ?? new Set(Object.keys(FIGURES));
  const bibFile = join(dir, 'references.bib');
  const bibText = existsSync(bibFile) ? readFileSync(bibFile, 'utf8') : '';
  if (!existsSync(bibFile)) out.push(`${label}/references.bib: missing`);
  const bib = new Set(bibKeys(bibText));
  const cited = new Set();
  const declared = new Set();
  const texts = new Map(sections.map(f => [f, readFileSync(join(dir, f), 'utf8')]));

  for (const f of sections) {
    if (!SECTION_FILE.test(f)) out.push(`${label}/${f}: a section file is named NN_name.md (two digits, a lower-case name)`);
    for (const m of texts.get(f).matchAll(/\{#((?:sec|fig|tbl|eq|def|prop|thm|lst):[\w-]+)[^}]*\}/g)) {
      if (declared.has(m[1])) out.push(`${label}/${f}: the label ${m[1]} is declared twice`);
      declared.add(m[1]);
    }
  }
  for (const f of sections) {
    const path = `${label}/${f}`;
    const text = texts.get(f);
    const first = text.split('\n').find(l => l.trim() !== '');
    if (!first || !/^#\s+\S/.test(first)) out.push(`${path}: a section starts with a level-one heading`);
    for (const m of text.matchAll(TOKEN)) if (!(m[1] in T)) out.push(`${path}: unknown token {{${m[1]}}}`);
    out.push(...numberProblems(path, text));
    const { keys, labels } = references(text);
    for (const k of keys) {
      cited.add(k);
      if (!bib.has(k)) out.push(`${path}: [@${k}] has no entry in references.bib`);
    }
    for (const l of labels) if (!declared.has(l)) out.push(`${path}: [@${l}] refers to a label that is not declared`);
    for (const m of text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const target = m[1];
      if (!target.startsWith(FIGURE_PREFIX)) out.push(`${path}: the image ${target} must live under ${FIGURE_PREFIX}`);
      else if (!figureNames.has(target.slice(FIGURE_PREFIX.length))) out.push(`${path}: the image ${target} is not a figure tools/manuscripts/figures.mjs draws`);
    }
    for (const m of text.matchAll(/\$\$[\s\S]*?\$\$/g)) {
      if (!/^[ \t]*\{#eq:[\w-]+\}/.test(text.slice(m.index + m[0].length))) out.push(`${path}:${text.slice(0, m.index).split('\n').length}: a display equation needs an {#eq:...} label straight after it`);
    }
  }
  for (const key of bib) if (!cited.has(key)) out.push(`${label}/references.bib: ${key} is never cited`);
  for (const m of bibText.matchAll(/\bdoi\s*=\s*[{"]([^}"]*)[}"]/gi)) if (!/^10\.\d{4,9}\/\S+$/.test(m[1].trim())) out.push(`${label}/references.bib: ${m[1]} is not a DOI`);
  return out;
}

/** Problems with one manuscript's config.yaml: literal fields that must agree with the repository. */
export function configProblems(name, dir = sourceDir(name)) {
  const out = [];
  const path = join(dir, 'config.yaml');
  const label = `docs/manuscript/${MANUSCRIPTS[name].lane}/docs/manuscript/config.yaml`;
  if (!existsSync(path)) return [`${label}: missing`];
  const cfg = readFileSync(path, 'utf8');
  // The renderer reads the hydrated copy, so a token is allowed where the version is stated and nowhere else.
  for (const m of cfg.matchAll(TOKEN)) if (m[1] !== 'VERSION') out.push(`${label}: {{${m[1]}}} in the config; only {{VERSION}} is hydrated there`);
  const version = readJson('package.json').manuscriptVersion;
  for (const field of ['version', 'intended_version']) {
    const found = [...cfg.matchAll(new RegExp(`^\\s*${field}:\\s*"?([^"\\s#]*)"?`, 'gm'))].map(m => m[1]);
    if (!found.length) out.push(`${label}: ${field} is missing`);
    for (const v of found) if (v !== '{{VERSION}}' && v !== version) out.push(`${label}: ${field} ${v || '(empty)'} must be {{VERSION}} (or equal package.json manuscriptVersion ${version})`);
  }
  // A release has a record: `released` needs the version it published, both DOIs and the record's address; `unreleased` has none of them.
  const pub = publicationOf(name, dir);
  const DOI = /^10\.\d{4,9}\/\S+$/;
  if (pub.release_status === 'released') {
    if (pub.last_published_version !== version) out.push(`${label}: release_status is released, but last_published_version is ${pub.last_published_version || '(empty)'} and package.json manuscriptVersion is ${version}`);
    for (const key of ['doi', 'version_doi']) if (!DOI.test(pub[key])) out.push(`${label}: release_status is released, so ${key} must be a DOI; it is ${pub[key] || '(empty)'}`);
    const preamble = join(dir, 'preamble.md');
    if (DOI.test(pub.doi) && existsSync(preamble) && !readFileSync(preamble, 'utf8').includes(`doi:${pub.doi}`)) out.push(`${label}: the cover in preamble.md must show doi:${pub.doi}`);
    if (!/^https:\/\/\S+$/.test(pub.version_record)) out.push(`${label}: release_status is released, so version_record must be the record's address`);
  } else if (pub.release_status === 'unreleased') {
    for (const key of ['last_published_version', 'doi', 'version_doi', 'version_record']) if (pub[key] !== '') out.push(`${label}: release_status is unreleased, so ${key} must be empty; a release has a record`);
  } else out.push(`${label}: release_status is ${pub.release_status || 'missing'}; it is unreleased until a release has a record, then released`);
  if (!/^\s*-\s*name:\s*"Daniel Ari Friedman"/m.test(cfg)) out.push(`${label}: the author is Daniel Ari Friedman`);
  if (!/^\s*title:\s*"[^"]+"/m.test(cfg)) out.push(`${label}: a title is missing`);
  return out;
}

/** Every problem of one manuscript (or of all), as sentences. */
export function manuscriptProblems(name, T = tokens()) {
  if (!(name in MANUSCRIPTS)) return [`unknown manuscript "${name}"; they are ${names().join(', ')}`];
  const dir = sourceDir(name);
  const out = [...configProblems(name), ...directoryProblems(dir, T, { rootLabel: `docs/manuscript/${MANUSCRIPTS[name].lane}/docs/manuscript` })];
  const files = walk(projectDir(name)).filter(f => !f.startsWith('output/') && /\.(md|yaml|bib|py|txt)$/.test(f)).map(f => [`docs/manuscript/${MANUSCRIPTS[name].lane}/${f}`, readFileSync(join(projectDir(name), f), 'utf8')]);
  out.push(...franchiseProblems(files));
  return out;
}

// ---- Hydration and the digest ----------------------------------------------------------------------------------

/** Write the sections of `dir` into `outDir` with every token replaced; config, preamble and bibliography are copied as they are. Throws on an unknown token. */
export function hydrate(dir, outDir, T = tokens()) {
  const unknown = [];
  mkdirSync(outDir, { recursive: true });
  // A renamed or removed section must not keep rendering from a copy left by an earlier run.
  for (const f of readdirSync(outDir)) if (/\.(md|bib|yaml)$/.test(f)) rmSync(join(outDir, f));
  for (const f of readdirSync(dir).sort()) {
    if (f.startsWith('.')) continue; // a hidden entry (an editor's or a tool's folder) is never part of a manuscript
    if (NOT_PROSE.has(f) && f !== 'preamble.md') continue;
    const text = readFileSync(join(dir, f));
    if (f.endsWith('.md') && f !== 'preamble.md') {
      const resolved = text.toString('utf8').replace(TOKEN, (all, key) => {
        if (key in T) return T[key];
        unknown.push(`${f}: {{${key}}}`);
        return all;
      });
      writeFileSync(join(outDir, f), resolved);
    } else if (f === 'config.yaml') {
      writeFileSync(join(outDir, f), text.toString('utf8').replace(TOKEN, (all, key) => {
        if (key in T) return T[key];
        unknown.push(`${f}: {{${key}}}`);
        return all;
      }));
    } else if (/\.(yaml|bib|md)$/.test(f)) writeFileSync(join(outDir, f), text);
  }
  if (unknown.length) throw new Error(`unknown tokens:\n${unknown.join('\n')}`);
}

/** The tokens the rendered files of a manuscript use, with their values. */
function usedTokens(dir, T) {
  const used = new Set();
  for (const f of readdirSync(dir)) if ((f.endsWith('.md') && !NOT_PROSE.has(f)) || f === 'config.yaml') for (const m of readFileSync(join(dir, f), 'utf8').matchAll(TOKEN)) used.add(m[1]);
  return [...used].sort().map(k => `${k}=${T[k]}`);
}

/** Everything a render of `name` depends on that this repository holds, as one digest and a count of files. */
export function sourceDigest(name, T = tokens(), dir = sourceDir(name)) {
  const files = readdirSync(dir).filter(f => !NOT_PROSE.has(f) || f === 'preamble.md').filter(f => /\.(md|yaml|bib)$/.test(f)).sort();
  const parts = files.map(f => `${f}\0${sha256(readFileSync(join(dir, f)))}\n`);
  parts.push(`tokens\0${sha256(usedTokens(dir, T).join('\n'))}\n`);
  // The figures are hashed as drawn (their pixels), never read from output/, which a clean checkout does not have.
  const drawn = Object.entries(figureDigests()).sort(([x], [y]) => (x < y ? -1 : 1));
  for (const [f, digest] of drawn) parts.push(`figure ${f}\0${digest}\n`);
  return { digest: sha256(parts.join('')), files: files.length + drawn.length };
}

// An edition change requires a fresh render, even if only its title page changes.
export function wouldRelabel(previous, edition, pdf) {
  return previous.version !== edition && previous.pdf === pdf;
}

/** Problems with the recorded PDF of `name`: no PDF is a problem only when `required`; a stale one always is. */
export function stampProblems(name, { required = false } = {}) {
  const out = [];
  const rec = recordFile(name);
  const pdf = pdfFile(name);
  if (!existsSync(rec) || !existsSync(pdf)) return required ? [`docs/manuscript/${MANUSCRIPTS[name].lane}: no rendered PDF; render with python3 tools/manuscripts/build.py ${name}`] : out;
  const stamp = JSON.parse(readFileSync(rec, 'utf8'));
  const edition = readJson('package.json').manuscriptVersion;
  if (stamp.name !== name || stamp.version !== edition) out.push(`${name}: PDF record must identify ${name} edition ${edition}`);
  if (stamp.sources !== sourceDigest(name).digest) out.push(`docs/manuscript/${MANUSCRIPTS[name].lane}: the PDF was rendered from older sources; render again with python3 tools/manuscripts/build.py ${name}`);
  if (stamp.pdf !== sha256(readFileSync(pdf))) out.push(`docs/manuscript/${MANUSCRIPTS[name].lane}: the PDF differs from the file the render recorded`);
  return out;
}

// ---- Command line -----------------------------------------------------------------------------------------------

function selected(arg) {
  if (!arg || arg === 'all') return names();
  if (!(arg in MANUSCRIPTS)) {
    console.error(`unknown manuscript "${arg}"; they are ${names().join(', ')}, or all`);
    process.exit(2);
  }
  return [arg];
}

function main(argv) {
  const [command, ...rest] = argv;
  const arg = rest.find(a => !a.startsWith('--'));
  switch (command) {
    case '--tokens':
      process.stdout.write(JSON.stringify(tokens(), null, 2) + '\n');
      return 0;
    case '--table':
      process.stdout.write(table() + '\n');
      return 0;
    case '--check': {
      const T = tokens();
      let bad = 0;
      for (const name of selected(arg)) {
        const problems = manuscriptProblems(name, T);
        for (const p of problems) console.error(p);
        bad += problems.length;
        if (!problems.length) console.log(`ok docs/manuscript/${MANUSCRIPTS[name].lane}: ${sectionFiles(sourceDir(name)).length} sections state numbers only as tokens (${Object.keys(T).length} tokens known)`);
      }
      if (bad) console.error('Write every number the repository computes as a {{TOKEN}}; node tools/manuscripts/facts.mjs --table lists them.');
      return bad ? 1 : 0;
    }
    case '--hydrate': {
      const [dir, outDir] = rest.filter(a => !a.startsWith('--'));
      if (!dir || !outDir) {
        console.error('usage: facts.mjs --hydrate <manuscript dir> <out dir>');
        return 2;
      }
      hydrate(dir, outDir);
      console.log(`hydrated ${dir} into ${outDir}`);
      return 0;
    }
    case '--digest': {
      const [name] = selected(arg);
      const d = sourceDigest(name);
      console.log(`${d.digest} ${d.files}`);
      return 0;
    }
    case '--stamp': {
      const [name] = selected(arg);
      const commit = rest.filter(a => !a.startsWith('--'))[1] ?? null;
      const pdf = pdfFile(name);
      if (!existsSync(pdf)) {
        console.error(`${relative(ROOT, pdf)}: missing; nothing to stamp`);
        return 1;
      }
      const issues = names().flatMap(book => configProblems(book));
      if (issues.length) {
        console.error(issues.join('\n'));
        return 1;
      }
      const version = readJson('package.json').manuscriptVersion;
      const digest = sha256(readFileSync(pdf));
      const path = recordFile(name);
      if (existsSync(path) && wouldRelabel(JSON.parse(readFileSync(path, 'utf8')), version, digest)) {
        console.error(`${name}: refusing to assign edition ${version} to the previous PDF. Render the new edition first.`);
        return 1;
      }
      const record = { name, version, pdf: digest, sources: sourceDigest(name).digest, template_commit: commit };
      mkdirSync(dirname(recordFile(name)), { recursive: true });
      writeFileSync(recordFile(name), JSON.stringify(record, null, 2) + '\n');
      console.log(`stamped ${relative(ROOT, recordFile(name))}: pdf ${record.pdf.slice(0, 12)}, sources ${record.sources.slice(0, 12)}`);
      return 0;
    }
    case '--stale': {
      let bad = 0;
      for (const name of selected(arg)) {
        const problems = stampProblems(name, { required: rest.includes('--required') });
        for (const p of problems) console.error(p);
        bad += problems.length;
        if (!problems.length) console.log(`ok docs/manuscript/${MANUSCRIPTS[name].lane}: ${existsSync(pdfFile(name)) ? 'the PDF was rendered from the current sources' : 'no PDF rendered yet'}`);
      }
      return bad ? 1 : 0;
    }
    default:
      console.error('usage: facts.mjs --tokens | --table | --check [name|all] | --hydrate <dir> <out> | --digest <name> | --stamp <name> [commit] | --stale [name|all] [--required]');
      return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
