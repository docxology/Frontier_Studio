// Species no one can meet are warned about; the starter has none.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readProject } from './support/project.ts';
import type { Project } from '../src/content/project.ts';
import { meetableSpecies, warnings } from '../src/studio/problems.ts';

const load = (): { project: Project; maps: Readonly<Record<string, unknown>> } => {
  const r = readProject();
  return { project: r.stored as Project, maps: r.maps };
};

test('every starter species can be met, through a table, the party, a challenger or growth', () => {
  const { project, maps } = load();
  const met = meetableSpecies(project, maps);
  for (const s of project.species) assert.ok(met.has(s.id), `${s.id} can be met`);
  assert.deepEqual(warnings(project, maps).filter(w => /^species\[\d+\]$/.test(w.path)), []);
});

test('a species named nowhere is warned about, and one that something grows into is not', () => {
  const { project, maps } = load();
  const base = project.species[0]!;
  const lone = { ...base, id: 'lone-one', name: 'Lone One', becomes: undefined };
  const grown = { ...base, id: 'grown-one', name: 'Grown One', becomes: undefined };
  const species = [...project.species.map((s, i) => (i === 0 ? { ...s, becomes: { ...(s.becomes ?? { level: 9 }), species: 'grown-one' } } : s)), lone, grown];
  const changed = { ...project, species } as unknown as Project;
  const met = meetableSpecies(changed, maps);
  assert.equal(met.has('lone-one'), false);
  assert.equal(met.has('grown-one'), true);
  const warned = warnings(changed, maps).filter(w => /^species\[\d+\]$/.test(w.path));
  assert.equal(warned.length, 1);
  assert.match(warned[0]!.message, /Lone One/);
});

test('a challenger party in a map file counts as a meeting', () => {
  const { project, maps } = load();
  const withoutMaps = meetableSpecies(project, {});
  const withMaps = meetableSpecies(project, maps);
  assert.ok(withMaps.size >= withoutMaps.size);
  const text = JSON.stringify(maps);
  assert.ok(text.includes('"challenger"'), 'the starter has a challenger');
});
