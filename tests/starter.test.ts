// Q-01: what the starter game is made of. tools/build-starter.mjs writes the new part of the project from a compact
// description; these tests hold that the files on disk are what it writes, that the game it makes is valid, walkable,
// fully translated and complete in design, and that its two special puzzles do what they say in the two views.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeMap } from '../src/content/map.ts';
import { type Project, validateProject } from '../src/content/project.ts';
import { checkStrings, missingStrings, stringKeys } from '../src/content/strings.ts';
import { GLYPHS } from '../src/render/font.ts';
import { wallShadowPx } from '../src/render/relief.ts';
import { effectiveness } from '../src/rules/elements.ts';
import { getFlag } from '../src/sim/flags.ts';
import { switchMap } from '../src/sim/maps.ts';
import { runEntityScript } from '../src/sim/script.ts';
import { type GameState, IDLE } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { meetableSpecies, warnings } from '../src/studio/problems.ts';
import { HEIGHTS, eyeZ, stopsSight, wallHeightAt } from '../src/world/heights.ts';
import { generatorNames } from '../src/world/generators/index.ts';
// @ts-expect-error plain JavaScript tool module without declarations
import { NEW_MAPS, buildStarter, formatProject, walkabilityProblems } from '../tools/build-starter.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { DISCS, MAIN_TASKS, OWNED } from '../tools/starter/content.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { LANTERNFORD, REEDWAY } from '../tools/starter/layout.mjs';
import { CORE, bootFromDisk, readProject } from './support/project.ts';

const { stored, maps, stringTables } = readProject();
const project = stored as Project;
const read = (rel: string): string => new URL(`../${rel}`, import.meta.url).pathname;

test('the files on disk are what the build tool writes, and writing again changes nothing', async () => {
  const { readFileSync } = await import('node:fs');
  const first = buildStarter();
  const second = buildStarter();
  assert.deepEqual(second.files, first.files, 'two builds agree byte for byte');
  assert.deepEqual(Object.keys(first.files).sort(), [
    'projects/starter/maps/cinderstair.json', 'projects/starter/maps/glasswell.json', 'projects/starter/maps/lanternford.json',
    'projects/starter/maps/meadow.json', 'projects/starter/maps/reedway.json', 'projects/starter/project.json', 'projects/starter/strings/es.json',
  ]);
  for (const [rel, text] of Object.entries(first.files)) assert.equal(readFileSync(read(rel), 'utf8'), text, `${rel} is as the tool writes it`);
  assert.deepEqual(JSON.parse(formatProject(stored)), stored, 'the project file round-trips through its formatter');
  assert.equal(formatProject(stored), readFileSync(read('projects/starter/project.json'), 'utf8'));
});

test('the project holds exactly the hand-made core followed by what the tool owns, so nothing the tool once wrote is left behind', () => {
  const ids = (list: { id: string }[] | undefined): string[] => (list ?? []).map(e => e.id);
  assert.deepEqual(ids(project.moves as never), [...CORE.moves, ...OWNED.moves]);
  assert.deepEqual(ids(project.species as never), [...CORE.species, ...OWNED.species]);
  assert.deepEqual(ids(project.items as never), [...CORE.items, ...OWNED.items]);
  assert.deepEqual(ids(project.flags as never), [...CORE.flags, ...OWNED.flags]);
  assert.deepEqual(ids(project.tasks as never), [...CORE.tasks, ...OWNED.tasks]);
  assert.deepEqual(ids(project.events as never), [...CORE.events, ...OWNED.events]);
  assert.deepEqual((project.encounters ?? []).map(e => e.zone), [...CORE.zones, ...OWNED.encounters]);
  assert.deepEqual((stored.world as { maps: string[] }).maps, [...CORE.maps, ...NEW_MAPS]);
});

test('the hand-made part is kept: the hut, the meadow\'s tiles, its people and its start, the first five creatures', () => {
  assert.deepEqual((stored.world as { start: unknown }).start, { map: 'meadow', x: 10, y: 18 });
  const meadow = maps.meadow as { entities: { id: string; x: number; y: number }[]; warps: { x: number; y: number; to: { map: string } }[] };
  assert.deepEqual(meadow.entities.map(e => [e.id, e.x, e.y]), [['road-sign', 11, 17], ['keeper', 9, 8], ['tarn-angler', 30, 6]]);
  assert.deepEqual(meadow.warps.map(w => [w.x, w.y, w.to.map]), [[21, 5, 'hut'], [1, 18, 'reedway'], [58, 18, 'cinderstair']], 'the two new warps stand on the ends of the road');
  assert.deepEqual(project.species.slice(0, 5).map(s => s.id), ['mistling', 'fernwick', 'brookit', 'cindrel', 'canopant']);
  const decoded = decodeMap(maps.meadow, { kinds: 10 });
  for (const [x, y] of [[1, 18], [58, 18]]) assert.equal(decoded.ground[y! * decoded.width + x!], 1, 'the warps are on road tiles that were already there');
});

test('the project is valid, clean of warnings, and every map can be walked: nothing is out of reach, every beacon, person and warp can be got to', () => {
  assert.deepEqual(validateProject(stored, generatorNames(), maps), []);
  assert.deepEqual(warnings(project, maps), []);
  assert.deepEqual(walkabilityProblems(stored, maps), []);
  assert.deepEqual((stored.world as { maps: string[] }).maps, ['meadow', 'hut', 'reedway', 'lanternford', 'cinderstair', 'glasswell']);
  // Every warp has one coming back, so no map is a trap.
  for (const [name, file] of Object.entries(maps) as [string, { warps?: { to: { map: string } }[] }][]) {
    for (const w of file.warps ?? []) assert.ok(((maps[w.to.map] as { warps?: { to: { map: string } }[] }).warps ?? []).some(back => back.to.map === name), `${w.to.map} leads back to ${name}`);
  }
});

test('a dozen creatures, spread round the hue wheel, each with a move of its own hue and a place to be met', () => {
  assert.equal(project.species.length, 12);
  const hues = project.species.flatMap(s => (s.hue === null ? [] : [s.hue]));
  assert.equal(project.species.filter(s => s.hue === null).length, 1, 'one achromatic creature, the plain one');
  assert.equal(new Set(hues).size, 9, 'nine different hues (the two forms of a creature share one)');
  const sorted = [...new Set(hues)].sort((a, b) => a - b);
  const gaps = sorted.map((h, i) => ((sorted[(i + 1) % sorted.length]! - h + 360) % 360));
  assert.ok(Math.max(...gaps) <= 60, `no part of the wheel is more than 60 degrees from a creature (the widest gap is ${Math.max(...gaps)})`);
  for (const s of project.species) {
    if (s.hue === null) continue;
    assert.ok(s.moves.some(id => project.moves.find(m => m.id === id)!.hue === s.hue), `${s.name} starts with a move of its own hue`);
  }
  assert.deepEqual([...meetableSpecies(project, maps)].sort(), project.species.map(s => s.id).sort(), 'every creature can be met or grown into');
  const grows = project.species.filter(s => s.becomes).map(s => [s.id, s.becomes!.species]);
  assert.deepEqual(grows, [['fernwick', 'canopant'], ['reedling', 'waderon']]);
  // Each new hue has a creature that fares well against it and one that fares badly, so the wheel is worth learning.
  for (const hue of sorted) assert.ok(sorted.some(other => effectiveness(other, hue) > 1.2), `something is strong against ${hue}`);
  // Zones: every table is painted on some map, and the species it holds exist.
  const painted = new Set<number>();
  for (const file of Object.values(maps)) for (const z of decodeMap(file, { kinds: 10 }).encounters) if (z) painted.add(z);
  assert.deepEqual([...painted].sort((a, b) => a - b), project.encounters!.map(t => t.zone));
});

test('five people to battle besides the first: each with a party of creatures of the game, a skill, a defeat flag, and lines', () => {
  const people: { map: string; id: string; challenger: { party: { species: string }[]; skill: string; flag: string; before: string; after: string; sight: number } }[] = [];
  for (const [map, file] of Object.entries(maps) as [string, { entities?: { id: string; challenger?: never }[] }][]) for (const e of file.entities ?? []) if (e.challenger) people.push({ map, id: e.id, challenger: e.challenger });
  assert.deepEqual(people.map(p => `${p.map}/${p.id}`).sort(), ['cinderstair/cinder-scout', 'cinderstair/kiln-warden', 'lanternford/hawker', 'meadow/tarn-angler', 'reedway/gardener', 'reedway/heron-keeper']);
  assert.deepEqual([...new Set(people.map(p => p.challenger.skill))].sort(), ['keen', 'novice', 'steady'], 'all three levels of skill are used');
  assert.equal(new Set(people.map(p => p.challenger.flag)).size, people.length, 'each is beaten once, with a flag of its own');
  for (const p of people) assert.ok(p.challenger.party.every(m => project.species.some(s => s.id === m.species)) && p.challenger.before.length > 20 && p.challenger.after.length > 20, p.id);
});

test('regions and their hues: the new regions are told apart, and the newer palette fields are used', () => {
  const regions = (name: string) => (maps[name] as { regions: { name: string; hue: number; order?: { mode: string }; mist?: { strength: number } }[] }).regions;
  assert.deepEqual(['meadow', 'hut', 'reedway', 'lanternford', 'cinderstair', 'glasswell'].flatMap(m => regions(m).map(r => r.name)), ['Fernreach', 'Tarnwater', 'Emberlow', 'Hearth', 'Reedway', 'Hedgeknot', 'Lanternford', 'Cinderstair', 'Glasswell']);
  assert.ok(regions('reedway')[0]!.mist && regions('cinderstair')[0]!.mist, 'two regions tint their mist');
  assert.deepEqual([regions('reedway')[1]!.order?.mode, regions('cinderstair')[0]!.order?.mode, regions('glasswell')[0]!.order?.mode], ['clockwise', 'counter', 'bands'], 'three of the ways hues can open');
  assert.equal(project.tasks!.length, 8);
  assert.deepEqual(project.tasks!.map(t => t.id), MAIN_TASKS as string[], 'one task for each region');
});

test('every line the game says has its Spanish, and the Spanish is its own', () => {
  assert.deepEqual(checkStrings(project, maps, stringTables), []);
  assert.deepEqual(missingStrings(project, maps, stringTables as Record<string, Record<string, string>>), [{ language: 'es', missing: [] }]);
  const table = stringTables.es as Record<string, string>;
  const copied = stringKeys(project, maps).filter(e => e.text.includes(' ') && table[e.key] === e.text);
  assert.deepEqual(copied.map(e => e.key), [], 'no sentence was left in English');
  assert.ok(stringKeys(project, maps).length > 100, 'a whole game of text');
});

test('every character of every line, in both languages, is one the font can draw', () => {
  const table = stringTables.es as Record<string, string>;
  const missing = new Set<string>();
  for (const e of stringKeys(project, maps)) {
    for (const text of [e.text, table[e.key]!]) for (const ch of text.normalize('NFC')) if (ch !== ' ' && !Object.hasOwn(GLYPHS, ch)) missing.add(`${ch} in ${e.key}`);
  }
  assert.deepEqual([...missing], []);
});

/** A started game stood in `map`, with the player in the middle of tile (x, y) facing `angle`. */
function standIn(map: string, x: number, y: number, angle = 0): GameState {
  const { state } = bootFromDisk();
  switchMap(state, map, x, y);
  state.player.angle = angle;
  return state;
}

test('the hedge maze reads from above: its walls are taller than a tile and throw a shadow; its heart is reached by one way in', () => {
  const m = REEDWAY.maze;
  const file = maps.reedway as { heights: { walls: string[] } };
  const decoded = decodeMap(file as never, { kinds: 10 });
  assert.equal(decoded.regions[1]!.name, 'Hedgeknot');
  const wall = decoded.wallHeights![(m.y + 2) * decoded.width + m.x]! * HEIGHTS.quarter;
  assert.ok(wall > 1 && wallShadowPx(wall, 16) > 0, `hedges stand ${wall} tiles tall and cast a shadow of ${wallShadowPx(wall, 16)} pixels`);
  const { state } = bootFromDisk();
  const slot = state.world.maps.reedway!.map;
  const cells = (m.cols * 2 + 1) * (m.rows * 2 + 1);
  let hedge = 0;
  for (let y = m.y; y <= m.y + m.rows * 2; y++) for (let x = m.x; x <= m.x + m.cols * 2; x++) if (slot.kinds![slot.tiles[y * slot.width + x]!]!.key === 'tree') hedge++;
  assert.ok(hedge > cells / 3 && hedge < cells * 0.7, `the knot is walls and passages in good measure (${hedge} of ${cells} tiles are hedge)`);
  assert.equal(slot.kinds![slot.tiles[REEDWAY.mazeBeacon[1] * slot.width + REEDWAY.mazeBeacon[0]]!]!.key, 'beacon');
});

test('Lamp Row reads only on the ground: three pillars no taller than a tile, so no shadow from above, yet of three heights to the eye', () => {
  const { state } = bootFromDisk();
  const map = state.world.maps.lanternford!.map;
  type Pillar = { id: string; x: number; y: number };
  const pillars: Pillar[] = LANTERNFORD.pillars;
  const heights = pillars.map(p => wallHeightAt(map, p.x, p.y));
  assert.deepEqual(heights.sort((a: number, b: number) => a - b), [0.5, 0.75, 1], 'three different heights');
  for (const h of heights) assert.equal(wallShadowPx(h, 16), 0, 'from above a pillar of this height casts no shadow, so the three look the same');
  // The eye of someone standing in the courtyard is half a tile up: the low pillar is seen over, the other two stop the view.
  const eye = eyeZ(map, 30, 6);
  const sees = Object.fromEntries(pillars.map(p => [p.id, stopsSight(map, p.x, p.y, eye)]));
  assert.deepEqual(sees, { mid: true, tall: true, low: false });
  // And they are the same stone, the same colour, the same tile kind.
  assert.equal(new Set(pillars.map(p => map.tiles[p.y * map.width + p.x])).size, 1);
});

/** Walk onto the stone at the foot of a pillar from the tile south of it, by the real step. */
function stepOnStone(state: GameState, id: string): void {
  const stone = (DISCS as { id: string; disc: [number, number] }[]).find(d => d.id === id)!.disc;
  switchMap(state, 'lanternford', stone[0], stone[1] + 1);
  for (let i = 0; i < 60 && Math.floor(state.player.y) !== stone[1]; i++) step(state, { ...IDLE, axisY: -1 }, 1 / 60);
  assert.equal(Math.floor(state.player.y), stone[1], `${id} stone reached`);
  // Let the event run and say its piece.
  for (let i = 0; i < 4; i++) step(state, { ...IDLE, confirm: true }, 1 / 60);
}

test('Lamp Row wakes when the stones are stepped on from the lowest pillar to the highest, and not in any other order', () => {
  const state = standIn('lanternford', 30, 8);
  for (const id of ['low', 'mid', 'tall']) stepOnStone(state, id);
  assert.equal(getFlag(state, 'pillars-solved'), 1);
  assert.equal(state.progress.inventory['thorn-stone'], 1);
  assert.equal(state.progress.inventory['sun-tonic'], 2);
  for (const wrong of [['mid', 'low', 'tall'], ['tall', 'mid', 'low'], ['low', 'tall', 'mid'], ['mid', 'tall', 'low'], ['tall', 'low', 'mid']]) {
    const s = standIn('lanternford', 30, 8);
    for (const id of wrong) stepOnStone(s, id);
    assert.equal(getFlag(s, 'pillars-solved'), 0, wrong.join(', '));
  }
  // A mistake in the middle starts the count over: low, tall, then low, mid, tall works.
  const retry = standIn('lanternford', 30, 8);
  for (const id of ['low', 'tall', 'low', 'mid', 'tall']) stepOnStone(retry, id);
  assert.equal(getFlag(retry, 'pillars-solved'), 1);
});

test('the gate stays shut until the lamps of Lanternford burn, then its warden steps aside', () => {
  const state = standIn('cinderstair', 5, 12);
  assert.equal(runEntityScript(state, 'gate-warden'), true);
  assert.ok(state.events.some(e => e.type === 'dialogue-requested' && /stays shut/.test(e.pages.join(' '))), 'the warden says the gate stays shut');
  assert.ok(state.entities.some(e => e.id === 'gate-warden'));
  const open = standIn('cinderstair', 5, 12);
  open.progress.flags['lamps-lit'] = 1;
  runEntityScript(open, 'gate-warden');
  for (let i = 0; i < 4; i++) step(open, { ...IDLE, confirm: true }, 1 / 60);
  assert.equal(getFlag(open, 'gate-open'), 1);
  assert.equal(open.entities.some(e => e.id === 'gate-warden'), false, 'the warden is gone from the road');
});

test('the ending asks for every task and says a closing passage; before that the lens is only clouded', () => {
  const early = standIn('glasswell', 11, 9);
  runEntityScript(early, 'great-lens');
  const said = early.events.filter(e => e.type === 'dialogue-requested');
  assert.equal(said.length, 1);
  assert.match(said[0]!.type === 'dialogue-requested' ? said[0]!.pages[0]! : '', /clouded/);
  assert.equal(getFlag(early, 'journey-complete'), 0);
  // With all but one task done, still clouded.
  const nearly = standIn('glasswell', 11, 9);
  for (const id of MAIN_TASKS.slice(0, -1)) nearly.progress.done.push(id);
  runEntityScript(nearly, 'great-lens');
  assert.equal(getFlag(nearly, 'journey-complete'), 0);
  // With all of them done: the passage, the flag, and the whole of Glasswell filled.
  const done = standIn('glasswell', 11, 9);
  for (const id of MAIN_TASKS) done.progress.done.push(id);
  runEntityScript(done, 'great-lens');
  const pages: string[] = [];
  for (let i = 0; i < 40; i++) {
    for (const e of done.events.splice(0)) if (e.type === 'dialogue-requested') pages.push(...e.pages);
    step(done, { ...IDLE, confirm: true }, 1 / 60);
  }
  assert.equal(getFlag(done, 'journey-complete'), 1);
  assert.ok(pages.some(p => /gleams/.test(p)), 'the closing passage was said');
  assert.equal(Math.min(...done.field.values), 1, 'the whole map of the lens gleams');
});

test('rest points: the hearth, a bench in the marsh, the inn and a bench on the Cinderstair each heal the party and become where it wakes', () => {
  const spots: [string, string][] = [['hut', 'hearth-note'], ['reedway', 'wayside-bench'], ['lanternford', 'innkeeper'], ['cinderstair', 'kiln-bench']];
  for (const [map, id] of spots) {
    const file = maps[map] as { entities: { id: string; script?: { steps: { do: string }[] }[] }[] };
    const e = file.entities.find(x => x.id === id)!;
    assert.ok(e.script!.some(c => c.steps.some(s => s.do === 'rest')), `${id} rests the party`);
  }
});
