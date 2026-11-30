// S-21: the story as a graph. The model (src/studio/story/graph.ts) holds every flag, task and event once with an edge for each
// place one is set or read; what the doctor finds can never happen is marked; the drawing (graphView.ts) is driven through the
// stand-in page, and choosing a box hands back what opens its editor.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameIds } from '../tools/games.mjs';
import { diagnose } from '../src/studio/doctor.ts';
import { NODE_SIZE, graphCounts, storyGraph } from '../src/studio/story/graph.ts';
import { graphLegend, nodeDescription, renderGraph, shortLabel } from '../src/studio/story/graphView.ts';
import { readEvents, readFlags, readTasks, scan } from '../src/studio/story/model.ts';
import { type FakeElement, installFakeDom } from './support/fakedom.ts';
import { readProject } from './support/project.ts';
import { yard } from './support/yard.ts';

test('every flag, task and event of each shipped game appears once, and each place one is set or read is an edge', () => {
  for (const id of gameIds()) {
    const { stored, maps } = readProject(id);
    const graph = storyGraph(stored, maps);
    const ids = graph.nodes.map(n => n.id);
    assert.equal(new Set(ids).size, ids.length, `${id}: no node twice`);
    for (const f of readFlags(stored)) assert.equal(ids.filter(n => n === `flag:${f.id}`).length, 1, `${id}: flag ${f.id}`);
    for (const t of readTasks(stored)) assert.equal(ids.filter(n => n === `task:${t.id}`).length, 1, `${id}: task ${t.id}`);
    for (const e of readEvents(stored)) assert.equal(ids.filter(n => n === `event:${e.id}`).length, 1, `${id}: event ${e.id}`);
    // Every setting and reading in the scripts is an edge between two nodes of the graph (a task naming its own `task:` is one node).
    const edges = new Set(graph.edges.map(e => `${e.from}>${e.to}`));
    const flagIds = new Set(readFlags(stored).map(f => f.id));
    for (const o of scan(stored, maps)) {
      const name = flagIds.has(o.name) ? `flag:${o.name}` : o.name.startsWith('task:') ? o.name : o.name;
      const touches = graph.edges.some(e => (o.how === 'set' ? e.to === name && e.how === 'sets' : e.from === name && e.how === 'reads'));
      const own = o.how === 'set' && o.name.startsWith('task:') && o.loc.path[0] === 'tasks';
      assert.ok(touches || own, `${id}: ${o.label} (${o.name}, ${o.how}) is an edge`);
    }
    assert.ok(edges.size > 0);
    for (const e of graph.edges) assert.ok(ids.includes(e.from) && ids.includes(e.to), `${id}: an edge joins nodes that exist`);
    assert.deepEqual(graph.nodes.filter(n => n.stuck), [], `${id}: nothing is marked in a game that can be finished`);
    assert.deepEqual(storyGraph(stored, maps), graph, `${id}: the same project draws the same`);
  }
});

test('nodes sit in columns with causes to the left, and never overlap', () => {
  const { stored, maps } = readProject('starter');
  const graph = storyGraph(stored, maps);
  const at = new Set(graph.nodes.map(n => `${n.x},${n.y}`));
  assert.equal(at.size, graph.nodes.length, 'one node to a place');
  for (const n of graph.nodes) {
    assert.equal(n.x, n.rank * (NODE_SIZE.width + NODE_SIZE.gapX));
    assert.ok(n.x + NODE_SIZE.width <= graph.width && n.y + NODE_SIZE.height <= graph.height);
  }
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const forward = graph.edges.filter(e => byId.get(e.to)!.rank > byId.get(e.from)!.rank).length;
  assert.ok(forward >= graph.edges.length * 0.7, 'most edges run left to right; the ones that run back are scripts that read a flag they also set');
  const counts = graphCounts(graph);
  assert.equal(counts.task, readTasks(stored).length);
  assert.equal(counts.event, readEvents(stored).length);
  assert.equal(counts.flag + counts.counter, readFlags(stored).length);
});

test('what the doctor found cannot happen is marked: the task, the beacon and the person who cannot be reached', () => {
  const { project, maps } = yard(12);
  const graph = storyGraph(project, maps);
  const marked = graph.nodes.filter(n => n.stuck).map(n => n.id).sort();
  assert.ok(marked.includes('task:open-gate'));
  assert.ok(marked.includes('entity:yard/keeper'));
  assert.deepEqual([...diagnose(project, maps).stuck].filter(s => s.startsWith('task:')), ['task:open-gate']);
  // The gate and the keeper share the key: the keeper gives it, the gate and the task read it.
  const item = graph.nodes.find(n => n.id === 'item:lock-key')!;
  assert.equal(item.kind, 'item');
  assert.equal(item.select, null, 'an item has no editor of its own');
  assert.ok(item.focus !== null, 'but it names the first place it is used');
  const sets = graph.edges.find(e => e.to === 'item:lock-key' && e.how === 'sets');
  assert.equal(sets?.from, 'entity:yard/keeper');
  const fixed = yard(3);
  assert.deepEqual(storyGraph(fixed.project, fixed.maps).nodes.filter(n => n.stuck), []);
});

test('a node chosen opens its editor: flags, tasks, events and entities have selections', () => {
  const { stored, maps } = readProject('starter');
  const graph = storyGraph(stored, maps);
  const kinds = new Set(graph.nodes.filter(n => n.select !== null).map(n => n.select!.kind));
  assert.deepEqual([...kinds].sort(), ['entity', 'event', 'flag', 'task']);
  const task = graph.nodes.find(n => n.id === 'task:tend-hearth')!;
  assert.deepEqual(task.select, { kind: 'task', id: 'tend-hearth' });
  const entity = graph.nodes.find(n => n.kind === 'entity')!;
  assert.equal(entity.select?.kind, 'entity');
});

test('drawn: one box for each node, one arrow for each edge, the marked ones dashed and flagged in words, each box a button', () => {
  const dom = installFakeDom();
  try {
    const { project, maps } = yard(12);
    const graph = storyGraph(project, maps);
    const host = document.createElement('div') as unknown as FakeElement;
    const chosen: string[] = [];
    renderGraph(host as unknown as HTMLElement, graph, { select: n => chosen.push(n.id) });
    const nodes = host.find(e => e.attributes.get('role') === 'button');
    assert.equal(nodes.length, graph.nodes.length);
    const edges = host.find(e => (e.attributes.get('class') ?? '').startsWith('story-edge '));
    assert.equal(edges.length, graph.edges.length);
    const stuck = nodes.filter(n => n.attributes.get('data-stuck') === 'true');
    assert.deepEqual(stuck.map(n => n.attributes.get('data-node')).sort(), graph.nodes.filter(n => n.stuck).map(n => n.id).sort());
    for (const n of stuck) {
      assert.match(n.attributes.get('aria-label')!, /can never happen/);
      assert.match(n.attributes.get('class')!, /story-stuck/);
      assert.ok(n.find(e => e.tag === 'text')[0]!.textContent.startsWith('! '), 'marked in words as well as by its outline');
    }
    for (const n of nodes) assert.equal(n.attributes.get('tabindex'), '0', 'every box takes focus');
    nodes[0]!.dispatch('click');
    assert.deepEqual(chosen, [nodes[0]!.attributes.get('data-node')]);
    nodes[1]!.dispatch('keydown', { key: 'Enter' });
    nodes[2]!.dispatch('keydown', { key: ' ' });
    nodes[3]!.dispatch('keydown', { key: 'a' });
    assert.equal(chosen.length, 3, 'Enter and Space choose, other keys do not');
    renderGraph(host as unknown as HTMLElement, graph, { select: () => undefined, current: graph.nodes[0]!.id });
    assert.equal(host.find(e => (e.attributes.get('class') ?? '').includes('story-chosen')).length, 1);
  } finally {
    dom.restore();
  }
});

test('labels shorten and read aloud, and the key names every kind of box', () => {
  assert.equal(shortLabel('short'), 'short');
  assert.equal(shortLabel('a-very-long-flag-name-indeed-yes', 10), 'a-very-lo…');
  const { project, maps } = yard(12);
  const task = storyGraph(project, maps).nodes.find(n => n.id === 'task:open-gate')!;
  assert.equal(nodeDescription(task), 'task open-gate, can never happen');
  const key = graphLegend().map(k => k.kind);
  assert.deepEqual(key, ['event', 'entity', 'flag', 'task', 'item', 'beacon', 'stuck']);
});
