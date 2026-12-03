// The creator's handbook (docs/handbook/) is checked against the code and the files it describes:
// the tutorial's project (templates/first-route/) validates, boots, can be walked to its beacon and
// exports; the tutorial's edits, applied to the blank template, give exactly that project; every
// command line the handbook quotes names a tool and options that exist; every link resolves; and
// the worked numbers on the page about the reveal are the ones the code gives.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
// @ts-expect-error plain JavaScript tool modules without declarations
import { checkDocLinks, linkTargets } from '../tools/doc-links.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { exportGame } from '../tools/export.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { parseArgs as parseFrontierArgs } from '../tools/frontier.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { checkFolder, templateNames } from '../tools/new-game.mjs';
import { skeletonDir } from './support/project.ts';
import { readProjectDir } from '../tools/project.mjs';
import { bootProject, mapNames } from '../src/runtime/boot.ts';
import { DEFAULT_TUNING, applyReveal, quantize, reveal, sightCap, stageOf } from '../src/reveal/reveal.ts';
import { step } from '../src/sim/step.ts';
import type { GameState, Intent } from '../src/sim/state.ts';
import { PREVIEW_EXPLORATIONS } from '../src/studio/art/model.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { kindAt } from '../src/world/map.ts';

const ROOT = new URL('../', import.meta.url).pathname;
const HANDBOOK = join(ROOT, 'docs', 'handbook');
const TEMPLATE = skeletonDir('first-route');
const PAGES = ['README.md', 'tutorial.md', 'playtest.md', 'maps.md', 'regions.md', 'creatures.md', 'moves.md', 'story.md', 'encounters.md', 'art.md', 'sound.md', 'rules.md', 'export.md', 'settings.md', 'designing-for-the-reveal.md', 'starter-game.md'];
const read = (...parts: string[]): string => readFileSync(join(...parts), 'utf8');
const page = (name: string): string => read(HANDBOOK, name);
const temp = (): string => mkdtempSync(join(tmpdir(), 'frontier-handbook-'));

const IDLE: Intent = { axisX: 0, axisY: 0, turn: 0, toggleView: false };
const DT = 1 / 60;

/** The project in a folder, booted. */
function boot(dir: string): { stored: Record<string, any>; project: ReturnType<typeof bootProject>['project']; state: GameState } {
  const { stored, maps, atlases } = readProjectDir(dir);
  return { stored, ...bootProject(stored, { maps, atlases }) };
}

/** Walks the player to the middle of a tile along one axis at a time, with the intents a keyboard produces. */
function walkTo(state: GameState, x: number, y: number): void {
  const clamp = (v: number): number => Math.max(-1, Math.min(1, v));
  for (const axis of ['axisX', 'axisY'] as const) {
    const target = axis === 'axisX' ? x : y;
    for (let i = 0; i < 2000; i++) {
      const at = axis === 'axisX' ? state.player.x : state.player.y;
      if (Math.abs(target - at) < 0.02) break;
      step(state, { ...IDLE, [axis]: clamp((target - at) * 8) }, DT);
    }
    assert.ok(Math.abs(target - (axis === 'axisX' ? state.player.x : state.player.y)) < 0.05, `the player could not walk to ${axis === 'axisX' ? 'column' : 'row'} ${target}`);
  }
}

// ---- The tutorial's project ----

test('the tutorial project is a template, and it validates', () => {
  assert.ok((templateNames() as string[]).includes('first-route'));
  assert.deepEqual(checkFolder(TEMPLATE), []);
});

test('the tutorial project boots with three species, a party of one and one beacon', () => {
  const { project, state } = boot(TEMPLATE);
  assert.equal(project.id, 'first-route');
  assert.deepEqual(project.species.map(s => s.id), ['wisp', 'fernkin', 'tidepip']);
  assert.deepEqual(state.party.map(c => c.species), ['wisp']);
  const beacons: number[][] = [];
  for (let y = 0; y < state.map.height; y++) for (let x = 0; x < state.map.width; x++) if (kindAt(state.map, x, y).key === 'beacon') beacons.push([x, y]);
  assert.deepEqual(beacons, [[21, 4]]);
});

test('the route can be walked from the start to the beacon, and the beacon lights', () => {
  const { state } = boot(TEMPLATE);
  assert.equal(state.litBeacons.size, 0);
  for (const [x, y] of [[14.5, 8.5], [14.5, 4.5], [21.5, 4.5]] as const) walkTo(state, x, y);
  assert.equal(Math.floor(state.player.x), 21);
  assert.equal(Math.floor(state.player.y), 4);
  assert.equal(state.litBeacons.size, 1);
  assert.ok(state.events.some(e => e.type === 'beacon-lit' && e.x === 21 && e.y === 4));
});

test('the tall grass holds the encounter zone, and only the two wild species turn up in it', () => {
  const { state } = boot(TEMPLATE);
  // Count the meetings themselves: with no battle data a meeting is raised and no battle stops the walk.
  state.battleData = null;
  walkTo(state, 6.5, 8.5);
  const along = state.events.filter(e => e.type === 'encounter').length;
  assert.equal(along, 0, 'the path holds no encounter zone');
  walkTo(state, 6.5, 10.5);
  for (let pass = 0; pass < 40; pass++) walkTo(state, pass % 2 === 0 ? 12.5 : 6.5, 10.5);
  const met = state.events.flatMap(e => (e.type === 'encounter' ? [e] : []));
  assert.ok(met.length > 20, `met ${met.length} creatures in 240 tiles at a chance of one in three`);
  assert.deepEqual([...new Set(met.map(e => e.species))].sort(), ['fernkin', 'tidepip']);
  for (const e of met) {
    assert.equal(e.zone, 1);
    assert.ok(e.level >= 2 && e.level <= 4, `level ${e.level}`);
  }
  assert.ok(met.filter(e => e.species === 'fernkin').length > met.filter(e => e.species === 'tidepip').length, 'fernkin has three times the weight');
});

test('the tutorial project exports twice to the same bytes and boots from the exported files', async () => {
  const a = temp();
  const b = temp();
  try {
    const files: string[] = exportGame(TEMPLATE, a);
    assert.deepEqual(exportGame(TEMPLATE, b), files);
    for (const f of files) assert.ok(readFileSync(join(a, f)).equals(readFileSync(join(b, f))), f);
    for (const f of ['index.html', 'project.json', 'maps/field.json', 'CREDITS.md', 'src/player/main.js']) assert.ok(files.includes(f), `missing ${f}`);
    assert.deepEqual(files.filter(f => /^src\/(studio|app)\//.test(f)), []);
    writeFileSync(join(a, 'package.json'), '{"type":"module"}');
    const stored = JSON.parse(read(a, 'project.json'));
    const maps: Record<string, unknown> = {};
    for (const name of mapNames(stored)) maps[name] = JSON.parse(read(a, 'maps', `${name}.json`));
    const exported = await import(pathToFileURL(join(a, 'src/runtime/boot.js')).href);
    const { project, state } = exported.bootProject(stored, { maps });
    assert.equal(project.id, 'first-route');
    assert.equal(state.player.x, 3.5);
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

// ---- The tutorial's edits give the project ----

/** The fenced blocks of a page: `[language, text]`. */
function fences(text: string): Array<[string, string]> {
  return [...text.matchAll(/^```(\w*)\n([\s\S]*?)^```$/gm)].map(m => [m[1]!, m[2]!]);
}

/** Applies one unified-diff block to text, checking that every context and removed line is where the diff says. */
function applyDiff(text: string, diff: string): string {
  const lines = text.split('\n');
  const hunks = diff.split('\n').reduce<string[][]>((all, line) => {
    if (line.startsWith('@@')) all.push([line]);
    else if (all.length > 0 && line !== '') all[all.length - 1]!.push(line);
    return all;
  }, []);
  let shift = 0;
  for (const [header, ...body] of hunks) {
    const start = Number(/^@@ -(\d+)/.exec(header!)![1]) - 1 + shift;
    const before = body.filter(l => l[0] !== '+').map(l => l.slice(1));
    const after = body.filter(l => l[0] !== '-').map(l => l.slice(1));
    assert.deepEqual(lines.slice(start, start + before.length), before, `a hunk of the tutorial does not match the file at line ${start + 1}`);
    lines.splice(start, before.length, ...after);
    shift += after.length - before.length;
  }
  return lines.join('\n');
}

test('the tutorial\'s map edits, applied in order to the blank template, give the template\'s map file exactly', () => {
  const diffs = fences(page('tutorial.md')).filter(([lang]) => lang === 'diff').map(([, body]) => body);
  assert.equal(diffs.length, 3, 'the route, the beacon and the grass');
  let text = read(skeletonDir('blank'), 'maps', 'field.json');
  for (const d of diffs) text = applyDiff(text, d);
  assert.equal(text, read(TEMPLATE, 'maps', 'field.json'));
});

test('the tutorial\'s project.json edits, applied to the blank template, give the template\'s project.json', () => {
  const blocks = fences(page('tutorial.md')).filter(([lang]) => lang === 'json').map(([, body]) => body);
  const project = JSON.parse(read(skeletonDir('blank'), 'project.json'));
  project.id = 'first-route';
  project.name = 'First Route';
  for (const body of blocks) {
    if (body.trimStart().startsWith('"encounters"')) Object.assign(project, JSON.parse(`{${body}}`));
    else {
      const item = JSON.parse(body);
      (Array.isArray(project.species) && 'stats' in item ? project.species : project.moves).push(item);
    }
  }
  assert.deepEqual(project, JSON.parse(read(TEMPLATE, 'project.json')));
});

// ---- Command lines, links and pages ----

/** Splits a command line into words, keeping quoted words whole. */
const words = (line: string): string[] => [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(m => m[1] ?? m[2]!);

/** Every `node tools/...` command in a page: lines of fenced blocks (after a `$ `) and inline code. */
function commandsIn(text: string): string[] {
  const out: string[] = [];
  for (const [, body] of fences(text)) for (const line of body.split('\n')) if (/^\$ node tools\//.test(line)) out.push(line.slice(2));
  const prose = text.replace(/^```[^\n]*\n[\s\S]*?^```$/gm, '');
  for (const m of prose.matchAll(/`(node tools\/[^`]+)`/g)) out.push(m[1]!);
  return out;
}

test('every command line the handbook quotes names a tool that exists and options it accepts', () => {
  const documented = new Set([...read(ROOT, 'docs', 'CLI.md').matchAll(/^\| `(\w+)[ `]/gm)].map(m => m[1]));
  let checked = 0;
  for (const name of PAGES) {
    for (const command of commandsIn(page(name))) {
      const [node, tool, ...rest] = words(command);
      assert.equal(node, 'node', command);
      assert.match(tool!, /^tools\/[\w-]+\.mjs$/, command);
      assert.ok(existsSync(join(ROOT, tool!)), `${name}: '${command}' names ${tool}, which does not exist`);
      if (tool === 'tools/frontier.mjs') {
        const sub = rest[0]!;
        assert.ok(documented.has(sub), `${name}: '${command}': '${sub}' is not a command in docs/CLI.md`);
        assert.ok(['validate', 'render', 'play', 'info', 'test', 'warnings', 'playthrough', 'new', 'fork', 'export', 'package', 'serve', 'studio', 'list', 'build', 'coverage', 'site'].includes(sub), `${name}: '${command}'`);
        if (['validate', 'render', 'play', 'info', 'test', 'warnings', 'playthrough', 'package', 'serve', 'studio'].includes(sub)) {
          const { positional, flags } = parseFrontierArgs(rest.slice(1));
          assert.ok(positional.length >= 1, `${name}: '${command}' needs a game folder or id`);
          if (sub === 'render') {
            assert.ok(['topdown', 'firstperson', 'chase'].includes(flags.view), `${name}: '${command}' needs --view topdown, firstperson or chase`);
            assert.ok(flags.out, `${name}: '${command}' needs --out`);
            if (flags.explore !== undefined) assert.ok(flags.explore === 'sight' || (Number(flags.explore) >= 0 && Number(flags.explore) <= 1) || /^<.*>$/.test(flags.explore), `${name}: '${command}' --explore`);
          }
          if (sub === 'play') assert.equal(positional.length, 2, `${name}: '${command}' needs a recording`);
        }
      } else if (tool === 'tools/new-game.mjs') {
        const positional = rest.filter((w, i) => !w.startsWith('--') && !(i > 0 && ['--name', '--out'].includes(rest[i - 1]!)));
        assert.equal(positional.length, 2, `${name}: '${command}' takes a template and an id`);
        for (const w of rest.filter(x => x.startsWith('--'))) assert.ok(['--name', '--out'].includes(w), `${name}: '${command}' has the option ${w}`);
        assert.ok((templateNames() as string[]).includes(positional[0]!), `${name}: '${command}' names a template that does not exist`);
      } else if (tool === 'tools/export.mjs') {
        assert.equal(rest.filter(w => !w.startsWith('--')).length, 2, `${name}: '${command}' takes a project folder and an output folder`);
      }
      checked++;
    }
  }
  assert.ok(checked >= 15, `only ${checked} commands were found; the parser may have stopped seeing them`);
});

test('every relative link in the handbook, and in every other document, points at a file that exists', () => {
  assert.deepEqual(checkDocLinks(), []);
});

test('only registered manuscript figure links may refer to generated files', () => {
  const dir = temp();
  try {
    const source = join(dir, 'docs', 'manuscript', 'Frontier_Studio_Architecture', 'docs', 'manuscript');
    mkdirSync(source, { recursive: true });
    writeFileSync(join(source, '03_architecture.md'), [
      '![Layers](../../output/figures/fig_layers.png)',
      '![Unknown](../../output/figures/fig_unknown.png)',
    ].join('\n'));
    assert.deepEqual(checkDocLinks(dir).map((problem: string) => /'([^']+)'/.exec(problem)![1]), [
      '../../output/figures/fig_unknown.png',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the link checker sees a missing file, an anchor in a good file, and ignores code and web addresses', () => {
  const dir = temp();
  try {
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(dir, 'docs', 'there.md'), '# There\n');
    writeFileSync(join(dir, 'README.md'), [
      '[good](docs/there.md) [anchor](docs/there.md#there) [same page](#top) [web](https://example.org/a.md)',
      '[bad](docs/missing.md) [also bad](docs/nowhere.md#x "title")',
      '`[in code](docs/code.md)`',
      '```',
      '[fenced](docs/fenced.md)',
      '```',
      '[ref]: docs/ref-missing.md',
    ].join('\n'));
    assert.deepEqual(checkDocLinks(dir).map((p: string) => /'([^']+)'/.exec(p)![1]), ['docs/missing.md', 'docs/nowhere.md#x', 'docs/ref-missing.md']);
    assert.deepEqual(linkTargets('[a](b.md) `[c](d.md)`'), ['b.md']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the handbook has every page it promises, and the top-level README and its own README list them', () => {
  const contributorGuide = 'AGENTS.md';
  const markdown = readdirSync(HANDBOOK).filter(file => file.endsWith('.md'));
  assert.ok(markdown.includes(contributorGuide), 'the handbook has a scoped contributor guide');
  // The published handbookPages fact counts reader pages and excludes the contributor guide.
  const readerPages = markdown.filter(file => file !== contributorGuide).sort();
  assert.deepEqual(readerPages, [...PAGES].sort());
  const contents = page('README.md');
  const listedPages = (linkTargets(contents) as string[]).map(target => join(HANDBOOK, target.replace(/#.*$/, '')));
  assert.ok(!listedPages.includes(join(HANDBOOK, contributorGuide)), 'the handbook index lists only reader pages from its folder');
  for (const name of PAGES.filter(p => p !== 'README.md')) assert.ok(contents.includes(`](${name})`), `docs/handbook/README.md does not link ${name}`);
  assert.ok(read(ROOT, 'README.md').includes('](docs/handbook/README.md)'));
});

test('every live workshop has a handbook page headed with the title the studio shows', () => {
  const pages: Record<string, string> = { playtest: 'playtest.md', map: 'maps.md', palette: 'regions.md', creatures: 'creatures.md', moves: 'moves.md', story: 'story.md', encounters: 'encounters.md', art: 'art.md', sound: 'sound.md', rules: 'rules.md', export: 'export.md' };
  // Every workshop that runs has a page: a new live workshop fails here until it gets one.
  assert.deepEqual(WORKSHOPS.filter(w => w.status === 'live').map(w => w.id).sort(), Object.keys(pages).sort());
  for (const [id, file] of Object.entries(pages)) {
    const workshop = WORKSHOPS.find(w => w.id === id);
    assert.ok(workshop, `there is no workshop '${id}'`);
    assert.equal(workshop.status, 'live', `${id} is not live, so its page describes something that does not run`);
    assert.ok(page(file).startsWith(`# ${workshop.title}\n`), `${file} should start with '# ${workshop.title}'`);
  }
});

test('the constants the handbook names are in the files it names them from', () => {
  const quoted: Array<[string, string[]]> = [
    ['src/runtime/storage.ts', ['AUTOSAVE_SECONDS', 'SLOTS']],
    ['src/studio/playtest/overlays.ts', ['OVERLAY_NAMES']],
    ['src/studio/playtest/tools.ts', ['TIME_SCALES']],
    ['src/studio/map/model.ts', ['MIN_SIZE', 'MAX_SIZE']],
    ['src/studio/creatures/model.ts', ['MAX_STAT', 'MIN_LEARN_LEVEL', 'MAX_LEARNSET']],
    ['src/studio/creatures/index.ts', ['PREVIEW_KNOWLEDGE']],
    ['src/studio/moves/model.ts', ['MAX_EFFECTS', 'WHEEL_STEP']],
    ['src/studio/art/model.ts', ['PREVIEW_EXPLORATIONS']],
    ['src/rules/creature.ts', ['MAX_LEVEL', 'DEFAULT_YIELD', 'MAX_KNOWN_MOVES']],
    ['src/rules/elements.ts', ['effectiveness']],
    ['src/input/bindings.ts', ['DEFAULT_BINDINGS']],
    ['src/reveal/reveal.ts', ['REVEAL_STAGES', 'DEFAULT_TUNING', 'sightCap', 'quantize']],
    ['src/world/regions.ts', ['BLEND_TILES', 'hueAt']],
    ['src/world/deeds.ts', ['CAPTURE_RADIUS', 'CAPTURE_AMOUNT']],
    ['src/sim/step.ts', ['beaconRadius', 'beaconRate']],
  ];
  const all = PAGES.map(page).join('\n');
  for (const [file, names] of quoted) {
    const source = read(ROOT, file);
    for (const name of names) {
      assert.match(source, new RegExp(`\\b${name}\\b`), `${file} no longer has ${name}`);
      assert.ok(all.includes(`\`${name}`), `the handbook no longer names ${name}`);
    }
    assert.ok(all.includes(`\`${file}\``) || all.includes(file.replace(/^src\/(studio\/)?/, '').split('/')[0]!), `the handbook does not point at ${file}`);
  }
});

// ---- The page about the reveal: its worked numbers are the code's ----

/** The data rows of the table that contains `heading` in its header row, or else the first table after the line that does. */
function tableAfter(text: string, heading: string): string[][] {
  const lines = text.split('\n');
  const at = lines.findIndex(l => l.includes(heading));
  assert.ok(at >= 0, `no text '${heading}'`);
  const table: string[][] = [];
  for (let i = at; i < lines.length; i++) {
    if (!lines[i]!.trimStart().startsWith('|')) {
      if (table.length > 0) break;
      continue;
    }
    table.push(lines[i]!.split('|').slice(1, -1).map(c => c.trim()));
  }
  return table.slice(2);
}

const design = page('designing-for-the-reveal.md');
const lightness = (c: readonly number[]): number => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;

test('the strip\'s five exploration values land in the stages the design page names, with the default tuning', () => {
  const rows = tableAfter(design, 'With the default tuning they land one in each stage:');
  assert.deepEqual(rows.map(r => Number(r[0])), [...PREVIEW_EXPLORATIONS]);
  assert.deepEqual(rows.map(r => r[1]), PREVIEW_EXPLORATIONS.map(e => stageOf(e, DEFAULT_TUNING)));
});

test('the coarse stages read the pixels the design page lists, for a cell 16 pixels across', () => {
  const rows = tableAfter(design, 'Pixels of a 16-pixel cell that are read');
  assert.equal(rows.length, 4);
  for (const [blocks, listed] of rows) {
    const t = Number(blocks);
    const read = new Set<number>();
    for (let px = 0; px < 16; px++) read.add(Math.floor(quantize((px + 0.5) / 16, t) * 16));
    const want = listed === 'all of them' ? Array.from({ length: 16 }, (_, i) => i) : listed!.split(',').map(Number);
    assert.deepEqual([...read].sort((a, b) => a - b), want, `${t} blocks`);
  }
});

test('the lightness table is what the blank tileset gives at the sight cap in a region of hue 120', () => {
  const kinds: Array<{ key: string; color: [number, number, number] }> = JSON.parse(read(skeletonDir('blank'), 'project.json')).tilesets[0].kinds;
  const params = reveal(sightCap());
  assert.equal(params.stage, 'mono');
  const rows = tableAfter(design, 'Lightness here is 0.2126 R + 0.7152 G + 0.0722 B');
  assert.deepEqual(rows.map(r => r[0]), kinds.map(k => k.key));
  for (const [i, k] of kinds.entries()) {
    const mono = applyReveal(k.color, params, 120, 0, 0);
    assert.equal(rows[i]![1], lightness(k.color).toFixed(2), `${k.key} as drawn`);
    assert.equal(rows[i]![2], lightness(mono).toFixed(2), `${k.key} in Mono`);
  }
  const byKey = Object.fromEntries(kinds.map(k => [k.key, k.color]));
  const mono = (key: string): number => lightness(applyReveal(byKey[key]!, params, 120, 0, 0));
  assert.ok(Math.abs(mono('rock') - mono('grass')) < 0.01, 'rock is grass in Mono');
  assert.ok(lightness(byKey.water!) < lightness(byKey.grass!) && mono('water') > mono('grass'), 'the order of water and grass flips');
  assert.ok(mono('sand') > mono('path') && mono('beacon') > mono('path') && lightness(byKey.sand!) > lightness(byKey.path!), 'sand and the beacon stay lighter than the path');
});

test('standing on the beacon opens a circle around it; standing at the start stops at the sight cap', () => {
  const at = (state: GameState, x: number, y: number): number => state.field.values[y * state.map.width + x]!;
  const beacon = boot(TEMPLATE).state;
  Object.assign(beacon.player, { x: 21.5, y: 4.5 });
  for (let i = 0; i < 300; i++) step(beacon, IDLE, DT);
  assert.equal(at(beacon, 21, 4), 1);
  assert.equal(at(beacon, 18, 4), 1);
  assert.equal(at(beacon, 15, 4).toFixed(2), '0.75');
  const start = boot(TEMPLATE).state;
  for (let i = 0; i < 300; i++) step(start, IDLE, DT);
  assert.equal(at(start, 3, 8), Math.fround(sightCap(start.tuning)));
  assert.equal(at(start, 6, 8), Math.fround(sightCap(start.tuning)));
  assert.equal(stageOf(at(start, 3, 8), start.tuning), 'mono');
});
