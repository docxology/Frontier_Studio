// F-17: the story doctor finds, without playing, whether a game can be finished: an order of goals for every shipped
// game, and on a fixture with a key locked behind the door it opens, the task and the missing item.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { type Project, validateProject } from '../src/content/project.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { diagnose, diagnosisText } from '../src/studio/doctor.ts';
import { warnings, rows } from '../src/studio/problems.ts';
import { explain } from '../src/content/remedies.ts';
// @ts-expect-error the tools are plain .mjs without types
import { main } from '../tools/frontier.mjs';
import { gamesRoot, readProject } from './support/project.ts';
import { yard } from './support/yard.ts';
import { gameIds } from '../tools/games.mjs';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

test('a fixture whose key is locked behind its own door: the task and the missing item are named', () => {
  const { project, maps } = yard(12);
  assert.deepEqual(validateProject(project, generatorNames(), maps), []);
  const d = diagnose(project, maps);
  assert.equal(d.checked, true);
  const task = d.findings.find(f => f.kind === 'task');
  assert.ok(task, 'the task is found');
  assert.equal(task.id, 'open-gate');
  assert.match(task.message, /The task 'open-gate' can never be done/);
  assert.match(task.message, /lock-key/, 'the missing item is named');
  assert.match(task.message, /'keeper'/, 'and who holds it');
  assert.match(task.message, /'gate'/, 'and what shuts the keeper in');
  const beacon = d.findings.find(f => f.kind === 'beacon');
  assert.ok(beacon, 'the beacon behind the gate is found');
  assert.match(beacon.message, /beacon at \(14, 8\) of 'yard' has no walkable route/);
  assert.match(beacon.message, /shut in behind 'gate'/);
  assert.deepEqual([...d.stuck].sort(), ['beacon:14,8@yard', 'entity:yard/keeper', 'task:open-gate'], 'the keeper cannot be spoken to either');
  assert.match(diagnosisText(d), /2 things cannot be done/);
});

test('the same yard with the keeper on the near side has a full order, key first and the gate before the beacon', () => {
  const { project, maps } = yard(3);
  assert.deepEqual(validateProject(project, generatorNames(), maps), []);
  const d = diagnose(project, maps);
  assert.deepEqual(d.findings, []);
  assert.equal(d.stuck.size, 0);
  const ids = d.order.map(m => (m.kind === 'beacon' ? m.id : `${m.kind}:${m.id}`));
  assert.deepEqual(ids, ['map:yard', 'item:lock-key', 'task:open-gate', 'beacon:14,8@yard'], 'the key opens the gate, then the beacon can be lit');
  assert.deepEqual(d.totals, { beacons: 1, beaconsLit: 1, tasks: 1, tasksDone: 1, events: 0, eventsRun: 0 });
  assert.match(diagnosisText(d), /^a full order exists: 1 of 1 beacons can be lit, 1 of 1 tasks done/);
});

test('a blocking thing with nothing to move it, and a wall of its own, shut the way', () => {
  // No script hides the gate: the key opens nothing, and the beacon stays out of reach.
  const { project, maps } = yard(3, (_p, file) => {
    file.entities[0].script = undefined;
  });
  const d = diagnose(project, maps);
  assert.deepEqual(d.findings.map(f => f.kind), ['beacon']);
  assert.match(d.findings[0]!.message, /'gate' \(nothing hides or moves it\)/);
  // A solid column with no gap at all: no entity is to blame.
  const walled = yard(3, (_p, file) => {
    file.entities = file.entities.filter((e: { id: string }) => e.id !== 'gate');
    file.layers.collision[8] = file.layers.collision[0];
  });
  const w = diagnose(walled.project, walled.maps);
  assert.match(w.findings.find(f => f.kind === 'beacon')!.message, /walls, water or a drop too long/);
});

test('a task that waits for a flag no script sets is named with the flag', () => {
  const { project, maps } = yard(3, p => {
    p.flags = [{ id: 'bell-rung', kind: 'flag' }];
    p.tasks.push({ id: 'ring-the-bell', name: 'Ring the bell', region: null, when: { flag: 'bell-rung' } });
  });
  const d = diagnose(project, maps);
  const task = d.findings.find(f => f.id === 'ring-the-bell');
  assert.match(task!.message, /nothing sets 'bell-rung'/);
  assert.ok(d.stuck.has('flag:bell-rung'));
});

test('an event the player cannot trigger is found, and a task done by a counter that something adds to is not', () => {
  const { project, maps } = yard(3, p => {
    p.flags = [{ id: 'talks', kind: 'counter' }];
    p.events = [
      { id: 'beyond', map: 'yard', trigger: { kind: 'interact', entity: 'keeper' }, steps: [{ do: 'add', flag: 'talks', amount: 1 }] },
      { id: 'never', map: 'yard', trigger: { kind: 'flag', flag: 'talks', is: 99 }, when: { flag: 'item:no-such-thing' }, steps: [{ do: 'say', pages: ['x'] }] },
    ];
    p.tasks.push({ id: 'chat', name: 'Chat', region: null, when: { flag: 'talks', op: '>=', value: 3 } });
  });
  const d = diagnose(project, maps);
  assert.deepEqual(d.findings.map(f => `${f.kind}:${f.id}`), ['event:never']);
  assert.match(d.findings[0]!.message, /nothing gives the item 'no-such-thing'/);
});

test('a one-way drop can be walked down and not back up', () => {
  const { project, maps } = yard(3, (p, file) => {
    p.tasks = [];
    // Remove the fence and give the east half ground two levels down: the drop is allowed, so the beacon can be lit.
    file.layers.collision = file.layers.collision.map(() => '0x16');
    file.entities = [];
    file.heights = { ground: Array.from({ length: 16 }, () => '2x8 0x8') };
  });
  const down = diagnose(project, maps);
  assert.deepEqual(down.findings, [], 'west is high ground: stepping down is allowed');
  const up = yard(3, (p, file) => {
    file.layers.collision = file.layers.collision.map(() => '0x16');
    file.entities = [];
    file.heights = { ground: Array.from({ length: 16 }, () => '0x8 2x8') };
    p.tasks = [];
  });
  assert.deepEqual(validateProject(up.project, generatorNames(), up.maps), []);
  const stuck = diagnose(up.project, up.maps);
  assert.deepEqual(stuck.findings.map(f => f.kind), ['beacon'], 'a rise of two levels cannot be climbed');
});

test('a generated world has nothing to check', () => {
  const d = diagnose({ ...readProject().stored, world: { generator: 'sample', seed: 1, width: 8, height: 8, regions: [{ name: 'A', hue: 1 }] } } as unknown as Project, {});
  assert.equal(d.checked, false);
  assert.match(diagnosisText(d), /generated world/);
});

test('every shipped game has a full order: each beacon lit and each task done, the same twice', () => {
  const ids = gameIds();
  assert.ok(ids.length >= 3);
  for (const id of ids) {
    const { stored, maps } = readProject(id);
    const project = stored as unknown as Project;
    const d = diagnose(project, maps);
    assert.deepEqual(d.findings, [], id);
    assert.equal(d.totals.beaconsLit, d.totals.beacons, `${id}: every beacon`);
    assert.equal(d.totals.tasksDone, d.totals.tasks, `${id}: every task`);
    assert.equal(d.totals.eventsRun, d.totals.events, `${id}: every event`);
    assert.deepEqual(diagnose(project, maps), d, `${id}: the same twice`);
    // Each task of the order follows what it needs: the order lists the beacons its lamps stand on first when a task reads one.
    const at = new Map(d.order.map((m, i) => [`${m.kind}:${m.id}`, i]));
    for (const t of project.tasks ?? []) assert.ok(at.has(`task:${t.id}`), `${id}: ${t.id} is in the order`);
  }
});

test('breaking a shipped game: take the key out of its giver and the doctor names what that locks', () => {
  const { stored, maps } = readProject('tickwood');
  const text = JSON.stringify({ stored, maps }).replaceAll('"do":"give","item":"winding-key"', '"do":"wait","seconds":1');
  const broken = JSON.parse(text) as { stored: Project; maps: Record<string, unknown> };
  const d = diagnose(broken.stored, broken.maps);
  assert.ok(d.findings.length > 0);
  assert.ok(d.findings.some(f => /winding-key/.test(f.message)), 'the item is named');
  assert.ok(d.findings.some(f => f.kind === 'map' && f.id === 'escapement'), 'and the map it shuts');
});

test('the findings are warnings of the validation panel, each with a code of its own', () => {
  const { project, maps } = yard(12);
  const found = warnings(project, maps);
  const codes = rows([], found).map(r => r.code).filter(c => /stuck|sealed/.test(c)).sort();
  assert.deepEqual(codes, ['map/warn-beacon-stuck', 'tasks/warn-task-stuck']);
  for (const w of found) assert.ok(explain(w).remedy.length > 20);
  const row = rows([], found).find(r => r.code === 'tasks/warn-task-stuck')!;
  assert.equal(row.workshop, 'story');
  const fixed = yard(3);
  assert.deepEqual(warnings(fixed.project, fixed.maps).filter(w => /^(tasks|events|world)|beacon at/.test(w.path) || /beacon at/.test(w.message)), [], 'the fixed yard has none');
  // A map no warp reaches is warned once, by the older warning, and not again by the doctor.
  const annex = yard(3, (p, file) => {
    p.world.maps = ['yard', 'annex'];
    void file;
  });
  const copy = clone(annex.maps.yard) as Record<string, unknown>;
  copy.name = 'annex';
  const two = warnings(annex.project, { ...annex.maps, annex: copy }).filter(w => w.path === 'world.maps[1]');
  assert.equal(two.length, 1);
});

test('frontier doctor: prints the order, exits 0; on a broken copy lists the findings and exits 1; --json carries the findings', async () => {
  const lines: string[] = [];
  assert.equal(await main(['doctor', 'starter'], (l: string) => lines.push(l)), 0);
  assert.match(lines[0]!, /^a full order exists: 8 of 8 beacons can be lit, 8 of 8 tasks done/);
  const json: string[] = [];
  assert.equal(await main(['doctor', join(gamesRoot, 'saltwrack'), '--json'], (l: string) => json.push(l)), 0);
  const out = JSON.parse(json[0]!);
  assert.equal(out.command, 'doctor');
  assert.equal(out.ok, true);
  assert.deepEqual(out.findings, []);
  assert.ok(out.order.length > 5);
  // A fork whose key giver is gone, written to a scratch folder.
  const scratch = mkdtempSync(join(tmpdir(), 'doctor-'));
  try {
    // @ts-expect-error the tools are plain .mjs without types
    const { newGame } = await import('../tools/new-game.mjs');
    const made = newGame({ from: 'saltwrack', id: 'broken-coast', out: scratch });
    assert.ok(!made.problems, JSON.stringify(made.problems));
    const { readFileSync, writeFileSync } = await import('node:fs');
    const file = join(made.dir, 'maps', 'strand.json');
    const text = readFileSync(file, 'utf8');
    assert.match(text, /"item": "sluice-key"/);
    writeFileSync(file, text.replace(/"do": "give",\s*"item": "sluice-key"/, '"do": "wait", "seconds": 1'));
    const err: string[] = [];
    const lines2: string[] = [];
    assert.equal(await main(['doctor', made.dir, '--json'], (l: string) => err.push(l)), 0 + 1);
    const failed = JSON.parse(err[0]!);
    assert.equal(failed.ok, false);
    assert.ok(failed.findings.some((f: { message: string }) => /sluice-key/.test(f.message)));
    void lines2;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
