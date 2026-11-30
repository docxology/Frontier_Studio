// The validation panel's logic: where each problem path belongs, what is only a warning, and grouping.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readProject } from './support/project.ts';
import { validateProject, type Project } from '../src/content/project.ts';
import { classify, group, renderProblems, rows, warnings } from '../src/studio/problems.ts';
import { AREAS, KINDS, RULES, WARNINGS, areaOf, explain, problemCodesMarkdown } from '../src/content/remedies.ts';
import { existsSync, mkdtempSync, readFileSync, readdirSync, cpSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installFakeDom, type FakeElement } from './support/fakedom.ts';
import { checkStrings } from '../src/content/strings.ts';
import { parseFocus as parseArtFocus } from '../src/studio/art/model.ts';
import { parseFocus as parseCreatureFocus } from '../src/studio/creatures/model.ts';
import { parseFocus as parseEncounterFocus } from '../src/studio/encounters/model.ts';
import { parseFocus as parseMapFocus } from '../src/studio/map/model.ts';
import { parseFocus as parseMoveFocus } from '../src/studio/moves/model.ts';
import { parseFocus as parseRevealFocus } from '../src/studio/reveal/model.ts';
import { parseLoc } from '../src/studio/story/model.ts';
import { readProjectFolder } from '../tools/project.mjs';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { generatorNames } from '../src/world/generators/index.ts';

const at = (path: string) => classify({ path, message: '' });
const starter = () => readProject();
const asProject = (value: unknown): Project => value as Project;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

test('classify names the workshop and the item for each kind of path', () => {
  assert.deepEqual(at('species[2].stats.pace'), { workshop: 'creatures', label: 'Species 3: pace' });
  assert.deepEqual(at('species[0].moves[1]'), { workshop: 'creatures', label: 'Species 1: move 2' });
  assert.deepEqual(at('species[1]'), { workshop: 'creatures', label: 'Species 2' });
  assert.deepEqual(at('moves[3].power'), { workshop: 'moves', label: 'Move 4: power' });
  assert.deepEqual(at('world.start.x'), { workshop: 'map', label: 'Start position: x' });
  assert.deepEqual(at('world.maps[1]'), { workshop: 'map', label: 'World: map 2' });
  assert.deepEqual(at('world.regions[0].hue'), { workshop: 'palette', label: 'World region 1: hue' });
  assert.deepEqual(at('maps/meadow.json#layers.ground[3]'), { workshop: 'map', label: 'Map meadow: ground row 4' });
  assert.deepEqual(at('maps/meadow.json#regions[1].hue'), { workshop: 'palette', label: 'Map meadow, region 2: hue' });
  assert.deepEqual(at('maps/meadow.json#tileset'), { workshop: 'map', label: 'Map meadow: tileset' });
  assert.deepEqual(at('reveal'), { workshop: 'palette', label: 'Reveal' });
  assert.deepEqual(at('reveal.stages.sketch'), { workshop: 'palette', label: 'Reveal: stages.sketch' });
  assert.deepEqual(at('tilesets[0].kinds[1].color'), { workshop: 'art', label: 'Tileset 1, kind 2: color' });
  assert.deepEqual(at('tilesets[0].kinds'), { workshop: 'art', label: 'Tileset 1: kinds' });
  assert.deepEqual(at('name'), { workshop: null, label: 'Project: name' });
  assert.deepEqual(at(''), { workshop: null, label: 'Project' });
});

test('every workshop a path is sent to exists in the registry', () => {
  const ids = new Set(WORKSHOPS.map(w => w.id));
  for (const path of ['species[0]', 'moves[0]', 'world.start', 'reveal', 'tilesets[0]', 'maps/a.json#regions[0]', 'maps/a.json#layers.ground[0]']) {
    const { workshop } = at(path);
    assert.ok(workshop !== null && ids.has(workshop), path);
  }
});

test('the starter has no warnings', () => {
  const { stored, maps } = starter();
  assert.deepEqual(validateProject(stored, generatorNames(), maps), []);
  assert.deepEqual(warnings(asProject(stored), maps), []);
});

test('warnings find what the current format can show', () => {
  const { stored, maps } = starter();
  const p = clone(stored);
  p.moves.push({ id: 'idle', name: 'Idle', hue: null, power: 1 });
  p.species[1].moves = ['nudge']; // Fernwick (128) loses its own-hue move.
  p.world.maps.push('annex');
  p.tilesets.push({ id: 'spare', kinds: p.tilesets[0].kinds });
  const annex = clone(maps.meadow) as any;
  annex.name = 'annex';
  annex.regions.push({ name: 'Ghostfield', hue: 300 });
  const all = { ...maps, annex };
  assert.deepEqual(validateProject(p, generatorNames(), all), []);
  const got = warnings(asProject(p), all).map(w => w.path).sort();
  assert.deepEqual(got, [
    'maps/annex.json#regions[3]',
    `moves[${stored.moves.length}]`, // idle
    'species[1].moves',
    'tilesets[1]',
    `world.maps[${stored.world.maps.length}]`, // annex
  ].sort());
});

test('a move that a species only learns is not reported, and one that nothing teaches is', () => {
  const { stored, maps } = starter();
  const p = clone(stored);
  p.moves.push({ id: 'late-bloom', name: 'Late Bloom', hue: null, power: 1 });
  const index = p.moves.length - 1;
  assert.deepEqual(warnings(asProject(p), maps).map(w => w.path), [`moves[${index}]`], 'nothing teaches it yet');
  assert.match(warnings(asProject(p), maps)[0]!.message, /No species knows or learns 'Late Bloom'/);
  p.species[1].learnset = [...(p.species[1].learnset ?? []), { level: 20, move: 'late-bloom' }];
  assert.deepEqual(validateProject(p, generatorNames(), maps), []);
  assert.deepEqual(warnings(asProject(p), maps), [], 'a learnset counts');
});

test('a generated world warns only about moves and species', () => {
  const p = clone(starter().stored);
  p.world = { generator: 'sample', seed: 1, width: 60, height: 36, regions: [{ name: 'A', hue: 10 }] };
  p.moves.push({ id: 'idle', name: 'Idle', hue: null, power: 1 });
  assert.deepEqual(warnings(asProject(p)).map(w => w.path), [`moves[${p.moves.length - 1}]`]);
});

test('a deliberately broken project yields rows in the right workshop with the right label', () => {
  const { stored, maps } = starter();
  const p = clone(stored);
  p.species[2].stats.pace = 0;
  p.moves[1].power = 999;
  p.world.start.x = -1;
  p.tilesets[0].kinds[1].color = [2, 0, 0];
  p.reveal = { stages: 3 };
  p.name = '';
  const m = clone(maps) as any;
  m.meadow.layers.ground[3] = 'zz';
  const problems = validateProject(p, generatorNames(), m);
  const list = rows(problems);
  const find = (path: string) => list.find(r => r.path === path)!;
  assert.deepEqual([find('species[2].stats.pace').workshop, find('species[2].stats.pace').label], ['creatures', 'Species 3: pace']);
  assert.deepEqual([find('moves[1].power').workshop, find('moves[1].power').label], ['moves', 'Move 2: power']);
  assert.deepEqual([find('world.start.x').workshop, find('world.start.x').label], ['map', 'Start position: x']);
  assert.equal(find('tilesets[0].kinds[1].color[0]').workshop, 'art');
  assert.equal(list.find(r => r.path.startsWith('reveal'))!.workshop, 'palette');
  assert.equal(find('maps/meadow.json#layers.ground[3]').label, 'Map meadow: ground row 4');
  assert.equal(find('name').workshop, null);
  assert.ok(list.every(r => r.severity === 'error'));
  const groups = group(list);
  assert.deepEqual(new Set(groups.map(g => g.workshop)), new Set(['creatures', 'moves', 'map', 'art', 'palette', null]));
  assert.equal(groups.reduce((n, g) => n + g.rows.length, 0), list.length);
});

test('rows put errors before warnings and group keeps row order', () => {
  const list = rows([{ path: 'moves[0]', message: 'e' }], [{ path: 'moves[1]', message: 'w' }, { path: 'species[0].moves', message: 'w' }]);
  assert.deepEqual(list.map(r => r.severity), ['error', 'warning', 'warning']);
  const groups = group(list);
  assert.deepEqual(groups.map(g => [g.workshop, g.rows.map(r => r.path)]), [['moves', ['moves[0]', 'moves[1]']], ['creatures', ['species[0].moves']]]);
});

// ---- Q-19: every problem says how to fix it ----------------------------------

const DOCS = join(import.meta.dirname, '..', 'docs');
const slug = (heading: string): string => heading.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');
const anchors = (file: string): Set<string> => new Set([...readFileSync(join(DOCS, file), 'utf8').matchAll(/^#{1,6} (.+)$/gm)].map(m => slug(m[1]!)));

test('every kind of problem has a code, a one-sentence remedy and a link that resolves', () => {
  assert.ok(KINDS.length > 100, `${KINDS.length} kinds`);
  assert.equal(new Set(KINDS.map(k => k.code)).size, KINDS.length, 'codes are unique');
  assert.equal(KINDS.length, Object.keys(AREAS).length * Object.keys(RULES).length + Object.keys(WARNINGS).length);
  for (const k of KINDS) {
    assert.match(k.code, /^[a-z-]+\/[a-z-]+$/, k.code);
    assert.ok(k.code.startsWith(`${k.area}/`), k.code);
    assert.match(k.remedy, /^[A-Z][^\n]*[.]$/, `${k.code} has a remedy that is one sentence`);
    assert.ok(!/[.!?] [A-Z]/.test(k.remedy), `${k.code} has one sentence, not two`);
    const [file, anchor] = k.doc.split('#') as [string, string];
    assert.ok(existsSync(join(DOCS, file)), `${k.code} links to ${file}, which exists`);
    assert.ok(anchors(file).has(anchor), `${k.code} links to ${k.doc}, whose heading exists`);
  }
});

test('docs/PROJECT_FORMAT.md lists the areas, rules and warnings exactly as the code has them', () => {
  assert.ok(readFileSync(join(DOCS, 'PROJECT_FORMAT.md'), 'utf8').includes(problemCodesMarkdown()), 'the Problem codes section is out of date; write it from problemCodesMarkdown()');
  assert.ok(anchors('PROJECT_FORMAT.md').has('problem-codes'));
});

test('messages of each rule are classified as that rule, in the area their path points into', () => {
  const cases: [string, string, string][] = [
    ['species[2].stats.pace', 'an integer from 1 to 255 is required', 'species/range'],
    ['species[0].moves[1]', "no move has the id 'zz'", 'species/unknown-reference'],
    ['species[1].id', "'fernwick' is used twice", 'species/duplicate'],
    ['species[0].id', 'a lowercase id is required', 'species/id-format'],
    ['species[0].name', 'a non-empty string is required', 'species/shape'],
    ['moves[0].category', "'strike', 'guard' or 'mend' is required", 'moves/choice'],
    ['moves[0].effects[0].stat', "a 'lift' effect needs a stat to change (force, guard or pace)", 'moves/needs'],
    ['items[0].amount', 'a tonic needs the vigor it restores', 'items/needs'],
    ['tilesets[0].kinds', 'a tileset needs a kind that is both solid and a wall, for the edge of the world', 'tilesets/needs'],
    ['tilesets[0].kinds[1].color', 'three numbers from 0 to 255 (red, green, blue) are required', 'tilesets/range'],
    ['world.start', "(3, 4) in map 'meadow' is blocked; the player could not stand there", 'world/blocked'],
    ['world.regions[0].hue', 'a hue in [0, 360) is required', 'regions/range'],
    ['world.start.map', "no map named 'zz' is listed in world.maps", 'world/unknown-reference'],
    ['world.generator', 'expected one of: sample, cave', 'world/choice'],
    ['events[0].trigger.kind', 'one of start, interact, enter, flag', 'events/choice'],
    ['events[0].steps[1].flag', "no flag or counter named 'zz' is declared in the project's flags", 'events/unknown-reference'],
    ['tasks[0].id', 'a lowercase id is required', 'tasks/id-format'],
    ['flags[0].kind', "'flag' or 'counter' is required", 'flags/choice'],
    ['encounters[0].zone', 'zone 1 has two tables', 'encounters/duplicate'],
    ['encounters[0].entries[0].level', 'the lowest level 9 is above the highest, 2', 'encounters/range'],
    ['start.party[0].species', "no species has the id 'zz'", 'start/unknown-reference'],
    ['reveal', 'an object is required', 'reveal/shape'],
    ['languages.others[0]', 'a language code such as en, es or pt-br is required', 'languages/id-format'],
    ['name', 'a non-empty string is required', 'project/shape'],
    ['', 'a project is a JSON object', 'project/shape'],
    ['maps/meadow.json#layers.ground[3]', 'cell 2 holds 99; expected a tile kind id from 0 to 7', 'map/range'],
    ['maps/meadow.json#layers.bogus', 'not a layer; the layers are ground, objects, collision', 'map/unknown-field'],
    ['maps/meadow.json#tileset', "the project has no tileset with the id 'zz'", 'map/unknown-reference'],
    ['maps/meadow.json#regions[1].hue', 'a hue in [0, 360) is required', 'map-regions/range'],
    ['maps/meadow.json#entities[0].id', "'sign' is used by another entity; ids are unique", 'map-entities/duplicate'],
    ['maps/meadow.json#entities[0].challenger.flag', "the project declares no flag 'zz'; declare it in \"flags\" so the defeat can be recorded", 'map-entities/unknown-reference'],
    ['maps/meadow.json#warps[0].to', "(1, 1) in map 'hut' is blocked; the player could not stand there", 'map-warps/blocked'],
    ['maps/meadow.json#warps[0].to.map', "no map named 'zz' is listed in world.maps", 'map-warps/unknown-reference'],
    ['strings/es.json#species.x.name', 'stale translation: no text in the project has this key', 'strings/stale-translation'],
    ['world.maps[2]', 'the map file maps/zz.json was not supplied', 'world/unknown-reference'],
    ['events[0].map', 'a generated world has no maps', 'events/world-kind'],
    ['world.generator', "a world is either generated or authored; 'maps' cannot appear with 'generator'", 'world/world-kind'],
    ['species[0].becomes', 'an achromatic species has no region of its hue to be attuned to', 'species/hue-less'],
    ['items[0].amount', 'a lens filter shifts the odds by 1 to 40 points', 'items/range'],
    ['format', 'expected 6', 'project/format'],
    ['maps/meadow.json#name', "expected 'meadow', the name the project lists", 'map/mismatch'],
    ['maps/meadow.json#layers.ground', '14 rows, expected 16', 'map/grid'],
    ['maps/meadow.json#layers.ground[2]', 'run 3 (\'x\') is not a value or a value x count', 'map/grid'],
    ['strings/es.json', "the project lists the language 'es' but supplies no table for it", 'strings/language-list'],
    ['languages.others[0]', "'en' is the default language, whose text is written in the project itself", 'languages/language-list'],
    ['project.json', 'cannot read project.json: ENOENT', 'project/file'],
    ['maps/meadow.json', 'maps/meadow.json is not valid JSON: Unexpected token', 'map/file'],
  ];
  for (const [path, message, code] of cases) assert.equal(explain({ path, message }).code, code, `${path}: ${message}`);
});

test('every message the validators can produce for a broken starter, its maps and its string tables has a rule of its own, never the catch-all', () => {
  const { stored, maps } = starter();
  const { strings } = readProjectFolder(join(import.meta.dirname, '..', 'games', 'starter'));
  assert.ok(Object.keys(strings).length > 0, 'the starter has a string table to break');
  const leavesOf = (root: unknown): string[] => {
    const out: string[] = [];
    const walk = (v: unknown, path: string): void => {
      if (v !== null && typeof v === 'object') for (const [k, child] of Object.entries(v)) walk(child, Array.isArray(v) ? `${path}[${k}]` : path ? `${path}.${k}` : k);
      if (path !== '') out.push(path);
    };
    walk(root, '');
    const firsts = new Map<string, string>(); // one leaf of each shape (`species[].stats.pace`): the others are the same rule again
    for (const path of out) if (!firsts.has(path.replace(/\[\d+\]/g, '[]'))) firsts.set(path.replace(/\[\d+\]/g, '[]'), path);
    return [...firsts.values()];
  };
  const setAt = (root: any, path: string, value: unknown): void => {
    const tokens = path.split(/[.[\]]+/).filter(Boolean);
    let at = root;
    for (const t of tokens.slice(0, -1)) at = at[t];
    if (value === undefined) delete at[tokens.at(-1)!];
    else at[tokens.at(-1)!] = value;
  };
  const BAD: unknown[] = [null, -1, 'zz', 1e9, [], {}, true, undefined, 'a-b', 0.5];
  const seen = new Map<string, number>();
  const loose: string[] = [];
  let problems = 0;
  const note = (problem: { path: string; message: string }): void => {
    const k = explain(problem);
    problems++;
    assert.ok(KINDS.some(x => x.code === k.code), `${problem.path} is classified ${k.code}`);
    assert.ok(k.remedy.length > 20 && k.doc.includes('.md#'), `${k.code} says how to fix it`);
    assert.equal(k.area, areaOf(problem.path), problem.path);
    seen.set(k.code, (seen.get(k.code) ?? 0) + 1);
    if (k.rule === 'other') loose.push(`${problem.path}: ${problem.message}`);
  };
  for (const path of leavesOf(stored)) for (const bad of BAD) {
    const broken = clone(stored);
    setAt(broken, path, bad);
    validateProject(broken, generatorNames()).forEach(note); // the maps are broken below, once each
  }
  const BAD_MAP: unknown[] = [null, -1, 'zz', {}, undefined, 0.5]; // a map is checked whole each time, so fewer values
  for (const name of Object.keys(maps)) for (const path of leavesOf(maps[name])) for (const bad of BAD_MAP) {
    const file = clone(maps[name]);
    setAt(file, path, bad);
    validateProject(stored, generatorNames(), { ...maps, [name]: file }).forEach(note);
  }
  for (const language of Object.keys(strings)) for (const key of Object.keys(strings[language] as object).slice(0, 12)) for (const bad of BAD) {
    const table = clone(strings) as Record<string, Record<string, unknown>>; // a table is flat: its keys hold dots, so they are not paths
    if (bad === undefined) delete table[language]![key];
    else table[language]![key] = bad;
    checkStrings(asProject(stored), maps, table).forEach(note);
  }
  checkStrings(asProject(stored), maps, { ...clone(strings), es: { ...(strings.es as object), 'zz.nothing': 'text' } }).forEach(note); // a key that matches nothing
  checkStrings(asProject(stored), maps, {}).forEach(note); // a listed language with no table
  checkStrings(asProject(stored), maps, { ...clone(strings), en: {}, xx: {} }).forEach(note); // the default language, and one that is not listed
  const twin = clone(stored);
  twin.species[1].id = twin.species[0].id;
  assert.ok(validateProject(twin, generatorNames()).some(p => explain(p).code === 'species/duplicate'), 'a repeated id is a duplicate');
  const extra = clone(maps.meadow) as any;
  extra.layers.bogus = [];
  extra.entities[0].zz = 1; // a field nothing reads
  validateProject(stored, generatorNames(), { ...maps, meadow: extra }).forEach(note);
  const walled = clone(stored);
  walled.world.start = { ...walled.world.start, x: 0, y: 0 }; // the edge of a map is a wall
  validateProject(walled, generatorNames(), maps).forEach(note);
  assert.deepEqual(loose, [...new Set(loose)].slice(0, 0), `messages that no rule describes:\n${[...new Set(loose)].slice(0, 20).join('\n')}`);
  assert.ok(problems > 500, `${problems} problems classified`);
  for (const rule of ['unknown-reference', 'choice', 'range', 'id-format', 'needs', 'shape', 'grid', 'blocked', 'format', 'mismatch', 'world-kind', 'stale-translation', 'language-list', 'unknown-field']) {
    assert.ok([...seen.keys()].some(c => c.endsWith(`/${rule}`)), `a real problem was classified as ${rule}`);
  }
  assert.ok(seen.size >= 40, `${seen.size} different codes seen`);
});

test('every problem a workshop owns names a place that workshop can land on', () => {
  // Each workshop exports the parser of the focus it is handed; the paths below are what the validators really report.
  const { stored, maps } = starter();
  const broken = clone(stored);
  broken.species[2].stats.pace = 0;
  broken.species[0].moves[0] = 'zz';
  broken.moves[1].power = 999;
  broken.tilesets[0].kinds[1].color = [2, 0, 0];
  broken.reveal = { stages: 3 };
  broken.encounters[0].entries[0].weight = -1;
  broken.encounters[0].chance = 5;
  broken.flags[0].id = 'Bad Id';
  broken.tasks[0].name = '';
  broken.events[0].steps[0] = 5;
  broken.world.start.x = -1;
  const m = clone(maps) as any;
  m.meadow.layers.ground[3] = 'zz';
  m.meadow.regions[0].hue = 'red';
  m.meadow.entities[0].x = 999;
  const list = rows(validateProject(broken, generatorNames(), m));
  const landed = new Map<string, number>();
  for (const row of list) {
    if (row.workshop === null) continue;
    const parse: Record<string, (path: string) => unknown> = {
      creatures: parseCreatureFocus, moves: parseMoveFocus, art: parseArtFocus, palette: parseRevealFocus, story: parseLoc,
      encounters: p => (Object.keys(parseEncounterFocus(p)).length > 0 ? parseEncounterFocus(p) : null),
      map: p => (Object.keys(parseMapFocus(p)).length > 0 ? parseMapFocus(p) : null),
    };
    assert.ok(row.workshop in parse, `the workshop '${row.workshop}' has a focus parser here`);
    assert.notEqual(parse[row.workshop]!(row.path), null, `${row.workshop} cannot land on ${row.path}`);
    landed.set(row.workshop, (landed.get(row.workshop) ?? 0) + 1);
  }
  assert.deepEqual([...landed.keys()].sort(), ['art', 'creatures', 'encounters', 'map', 'moves', 'palette', 'story']);
  assert.deepEqual(classify({ path: 'encounters[1].entries[2].level.max', message: '' }), { workshop: 'encounters', label: 'Encounter table 2, entry 3: level.max' });
  assert.deepEqual(classify({ path: 'encounters[0].chance', message: '' }), { workshop: 'encounters', label: 'Encounter table 1: chance' });
});

test('every warning kind has its own code and remedy, found by what its message says', () => {
  const { stored, maps } = starter();
  const p = clone(stored);
  p.moves.push({ id: 'idle', name: 'Idle', hue: null, power: 1 });
  p.species[1].moves = ['nudge'];
  p.world.maps.push('annex');
  p.tilesets.push({ id: 'spare', kinds: p.tilesets[0].kinds });
  p.species.push({ ...clone(p.species[0]), id: 'hermit', name: 'Hermit' });
  const annex = clone(maps.meadow) as any;
  annex.name = 'annex';
  annex.regions.push({ name: 'Ghostfield', hue: 300 });
  const all = { ...maps, annex };
  const codes = new Set(rows([], warnings(asProject(p), all)).map(r => r.code));
  for (const code of ['moves/warn-unused', 'species/warn-own-hue', 'species/warn-unmeetable', 'world/warn-unreachable', 'tilesets/warn-tileset-unused', 'map-regions/warn-region-empty']) assert.ok(codes.has(code), `${code} among ${[...codes].join(', ')}`);
  assert.equal(explain({ path: 'maps/a.json#regions[1]', message: "In 'a' the regions 'X' and 'Y' touch, but their hues are hard to tell apart even with full colour vision (distance 3, least 10). Move one hue further round the wheel." }).code, 'map-regions/warn-hue-clash');
  for (const r of rows([], warnings(asProject(p), all))) assert.ok(r.remedy.length > 20 && r.doc.includes('#'), r.code);
});

test('the panel shows the code and the remedy under each row, and a click opens the workshop at the field the path names', () => {
  const dom = installFakeDom();
  try {
    const host = (document as any).createElement('div') as FakeElement;
    const opened: [string, string][] = [];
    const problems = [{ path: 'species[2].stats.pace', message: 'an integer from 1 to 255 is required' }, { path: 'name', message: 'a non-empty string is required' }];
    renderProblems(host as unknown as HTMLElement, { problems, warnings: [], titles: new Map([['creatures', 'Creatures']]), open: (workshop, focus) => void opened.push([workshop, focus]) });
    const text = host.textContent;
    assert.match(text, /Fix: Bring the number inside the range the message names\./);
    assert.match(text, /species\/range/);
    assert.match(text, /docs\/PROJECT_FORMAT\.md#species/);
    assert.match(text, /Fix: Replace the value with one of the shape/, 'a project field no workshop owns has a remedy too');
    const buttons = host.find(e => e.tag === 'button');
    assert.equal(buttons.length, 1, 'only a problem a workshop owns is a button');
    assert.equal(buttons[0]!.attributes.get('data-workshop'), 'creatures');
    assert.equal(buttons[0]!.attributes.get('data-focus'), 'species[2].stats.pace');
    buttons[0]!.click();
    assert.deepEqual(opened, [['creatures', 'species[2].stats.pace']]);
  } finally {
    dom.restore();
  }
});

test('every workshop a problem can open reads the focus it is handed', () => {
  const ids = new Set(['species[0]', 'moves[0]', 'world.start', 'world.maps[0]', 'world.regions[0]', 'flags[0]', 'tasks[0]', 'events[0]', 'reveal', 'tilesets[0]', 'maps/a.json#layers.ground[0]', 'maps/a.json#regions[0]'].map(path => classify({ path, message: '' }).workshop));
  const src = join(import.meta.dirname, '..', 'src', 'studio');
  const files = readdirSync(src, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => join(src, d.name, 'index.ts')).filter(existsSync);
  for (const id of ids) {
    assert.ok(id !== null);
    const file = files.find(f => new RegExp(`\\bid: '${id}'`).test(readFileSync(f, 'utf8')));
    assert.ok(file, `the workshop '${id}' has a folder`);
    assert.match(readFileSync(file!, 'utf8'), /\.focus\b/, `${id} reads the focus it is handed`);
  }
});

test('the command line prints each problem with its code and remedy, and --json carries them', () => {
  const dir = mkdtempSync(join(tmpdir(), 'frontier-problems-'));
  try {
    const game = join(dir, 'broken');
    cpSync(join(import.meta.dirname, '..', 'games', 'starter'), game, { recursive: true, filter: src => !/[\\/]build$/.test(src) });
    const file = join(game, 'project.json');
    const stored = JSON.parse(readFileSync(file, 'utf8'));
    stored.species[0].stats.pace = 0;
    writeFileSync(file, JSON.stringify(stored));
    const tool = join(import.meta.dirname, '..', 'tools', 'frontier.mjs');
    const text = spawnSync(process.execPath, [tool, 'validate', game], { encoding: 'utf8' });
    assert.equal(text.status, 1);
    assert.match(text.stderr, /error: species\[0\]\.stats\.pace: .*\n {4}\[species\/range\] Bring the number inside the range the message names\. See docs\/PROJECT_FORMAT\.md#species\./);
    const json = spawnSync(process.execPath, [tool, 'validate', game, '--json'], { encoding: 'utf8' });
    const body = JSON.parse(json.stdout);
    assert.equal(body.ok, false);
    const first = body.problems.find((p: { path: string }) => p.path === 'species[0].stats.pace');
    assert.equal(first.code, 'species/range');
    assert.match(first.remedy, /range/);
    assert.equal(first.doc, 'docs/PROJECT_FORMAT.md#species');
    const checked = JSON.parse(spawnSync(process.execPath, [tool, 'test', game, '--json'], { encoding: 'utf8' }).stdout);
    assert.ok(checked.problems.some((p: { message: string }) => /species\[0\]\.stats\.pace: .*\[species\/range\] Bring the number inside the range/.test(p.message)), '`frontier test` carries the fix too');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
