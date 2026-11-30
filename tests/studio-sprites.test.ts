// C-11, the page part: the Art workshop's Sprites panel (give a species a sprite) and the whole Creatures workshop, mounted in the
// stand-in page of tests/support/fakedom.ts and driven through their own event handlers, on the starter project with its atlas open.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { art } from '../src/studio/art/index.ts';
import { commandsFor } from '../src/studio/commands.ts';
import { creatures } from '../src/studio/creatures/index.ts';
import { readRoster } from '../src/studio/creatures/model.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { FakeElement, installFakeDom } from './support/fakedom.ts';
import { projectDir, readProject } from './support/project.ts';

function mount(workshop: typeof art, focus?: string) {
  const dom = installFakeDom();
  const { stored, maps, atlases } = readProject();
  const store = createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
  store.setArt(structuredClone(atlases) as never, JSON.parse(readFileSync(`${projectDir()}/art/PROVENANCE.json`, 'utf8')).files);
  const kept = new Map<string, unknown>();
  const failures: unknown[] = [];
  const host = document.createElement('div') as unknown as FakeElement;
  const unmount = workshop.mount(host as unknown as HTMLElement, {
    store, settings: undefined as never, fail: e => void failures.push(e),
    keep: <T,>(k: string, c: () => T): T => { if (!kept.has(k)) kept.set(k, c()); return kept.get(k) as T; },
    ...(focus === undefined ? {} : { focus }),
  });
  return { store, host, failures, done: () => { unmount(); dom.restore(); } };
}

test('the stand-in page keeps data-* attributes and answers the selectors the workshops use', () => {
  const dom = installFakeDom();
  try {
    const root = document.createElement('div') as unknown as FakeElement;
    const a = document.createElement('button') as unknown as FakeElement;
    a.dataset.path = 'species[0].name';
    a.dataset.speciesId = 'x';
    a.className = 'one two';
    root.append(a, document.createElement('span') as unknown as FakeElement);
    assert.equal(a.attributes.get('data-path'), 'species[0].name');
    assert.equal(a.attributes.get('data-species-id'), 'x');
    assert.equal(a.dataset.speciesId, 'x');
    assert.deepEqual(root.querySelectorAll('[data-path]'), [a]);
    assert.deepEqual(root.querySelectorAll('button[data-species-id]'), [a]);
    assert.deepEqual(root.querySelectorAll('[data-path="species[0].name"]'), [a]);
    assert.deepEqual(root.querySelectorAll('[data-path="other"]'), []);
    assert.deepEqual(root.querySelectorAll('.two, span').length, 2);
    assert.equal(root.querySelector('button.one'), a);
    assert.equal(root.querySelector('i'), null);
    assert.throws(() => root.querySelectorAll('a > b'), /does not understand the selector/);
    a.focus();
    assert.equal(FakeElement.focused, a);
    assert.equal(a.isConnected, true);
    root.replaceChildren();
    assert.equal(a.isConnected, false);
  } finally {
    dom.restore();
  }
});

test('the Art workshop lists the sprites its atlas holds and gives a species one, as one undoable edit', () => {
  const t = mount(art);
  try {
    const panel = t.host.find(e => e.className === 'art-sprites')[0]!;
    assert.match(panel.textContent, /traveler/);
    assert.match(panel.textContent, /signpost/);
    assert.match(panel.textContent, /no species draws it/);
    // A refusal is told in the page and changes nothing.
    const before = JSON.stringify(t.store.value);
    panel.find(e => e.tag === 'button')[0]!.click();
    assert.match(t.host.find(e => e.className === 'art-error')[0]!.textContent, /Choose a species/);
    assert.equal(JSON.stringify(t.store.value), before);
    // Choose a species and give it the first sprite.
    const first = t.host.find(e => e.className === 'art-sprites')[0]!;
    const pick = first.find(e => e.tag === 'select')[0]!;
    pick.value = 'fernwick';
    first.find(e => e.tag === 'button')[0]!.click();
    assert.equal(readRoster(t.store.value).find(r => r.id === 'fernwick')!.sprite, 'traveler');
    assert.ok(t.store.valid, t.store.problems.map(p => `${p.path} ${p.message}`).join('; '));
    assert.match(t.host.find(e => e.className === 'art-sprites')[0]!.textContent, /drawn for Fernwick/);
    assert.match(t.host.textContent, /sprite traveler[^]*\(Fernwick\)/, 'the cell list names the species that wears the sprite');
    assert.ok(commandsFor(t.store).undo());
    assert.equal(readRoster(t.store.value).find(r => r.id === 'fernwick')!.sprite, null);
    assert.equal(JSON.stringify(t.store.value), before);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('the Creatures workshop: list, select, edit a field with focus kept, search, add, duplicate, delete, and the sprite section', () => {
  const t = mount(creatures as typeof art);
  try {
    const names = () => t.host.find(e => e.tag === 'button' && e.attributes.has('data-id')).map(b => b.attributes.get('data-id')!);
    const ids = readRoster(t.store.value).map(r => r.id);
    assert.deepEqual(names(), ids);
    // Select the second species; its form is shown with data-path fields.
    const second = t.host.find(e => e.tag === 'button' && e.attributes.get('data-id') === ids[1])[0]!;
    second.click();
    assert.equal(t.host.find(e => e.tag === 'button' && e.attributes.get('data-id') === ids[1])[0]!.attributes.get('aria-current'), 'true');
    const nameField = t.host.find(e => e.attributes.get('data-path') === 'species[1].name')[0]!;
    nameField.value = 'Fernwick Prime';
    nameField.dispatch('change');
    assert.equal(readRoster(t.store.value)[1]!.name, 'Fernwick Prime');
    assert.match(t.host.find(e => e.tag === 'button' && e.attributes.get('data-id') === ids[1])[0]!.textContent, /Fernwick Prime/, 'the list entry is updated in place');
    assert.ok(commandsFor(t.store).undo());
    assert.equal(readRoster(t.store.value)[1]!.name, 'Fernwick');
    // The sprite section: choose one, then the placeholder again.
    const pick = () => t.host.find(e => e.tag === 'select' && e.attributes.get('data-path') === 'species[1].sprite')[0]!;
    pick().value = 'traveler';
    pick().dispatch('change');
    assert.equal(readRoster(t.store.value)[1]!.sprite, 'traveler');
    assert.equal(t.host.find(e => e.className === 'cr-grid').length, 1, 'the editor shows the sprite\'s grid');
    pick().value = '';
    pick().dispatch('change');
    assert.equal(readRoster(t.store.value)[1]!.sprite, null);
    t.host.byText('Draw a sprite').click();
    assert.equal(readRoster(t.store.value)[1]!.sprite, 'fernwick');
    assert.ok(t.store.valid, t.store.problems.map(p => `${p.path} ${p.message}`).join('; '));
    // New, duplicate and delete.
    const count = readRoster(t.store.value).length;
    t.host.byText('New species').click();
    assert.equal(readRoster(t.store.value).length, count + 1);
    t.host.byText('Duplicate').click();
    assert.equal(readRoster(t.store.value).length, count + 2);
    t.host.byText('Delete').click();
    assert.equal(readRoster(t.store.value).length, count + 1);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});
