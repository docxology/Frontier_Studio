// The validation panel's logic: where each problem path belongs, what is only a warning, and grouping.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readProject } from './support/project.ts';
import { validateProject, type Project } from '../src/content/project.ts';
import { classify, group, rows, warnings } from '../src/studio/problems.ts';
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
