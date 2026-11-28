// One definition of what the player is pointing at: both views agree, walls and blockers stop it,
// reach is respected, interact acts on exactly it, and the reticle and prompt follow it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawHud } from '../src/render/hud.ts';
import { drawPrompt, promptText } from '../src/render/prompt.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { facedEntity, interact, target, TARGET_REACH, type Target } from '../src/sim/interact.ts';
import type { GameState } from '../src/sim/state.ts';
import { createEntity, INTERACT_WIDTH, isInteractable } from '../src/world/entities.ts';
import { solidAt } from '../src/world/map.ts';
import { TILE } from '../src/world/tiles.ts';
import { bootFromDisk } from './support/project.ts';

/** A 15 by 15 meadow of grass in the middle of the starter map: a beacon, a rock, two signs, a blocking person and a mute one. */
function scene(): { state: GameState; c: { x: number; y: number } } {
  const { state } = bootFromDisk();
  const { map } = state;
  const c = { x: Math.floor(map.width / 2), y: Math.floor(map.height / 2) };
  for (let y = c.y - 7; y <= c.y + 7; y++) for (let x = c.x - 7; x <= c.x + 7; x++) map.tiles[y * map.width + x] = TILE.grass!;
  map.collision?.fill(0);
  map.tiles[(c.y - 4) * map.width + c.x] = TILE.beacon!;
  map.tiles[c.y * map.width + c.x + 3] = TILE.rock!;
  state.litBeacons.clear();
  state.entities.length = 0;
  state.entities.push(
    createEntity({ id: 'south-sign', kind: 'sign', x: c.x, y: c.y + 3, interact: { text: 'south' } }),
    createEntity({ id: 'west-sign', kind: 'sign', x: c.x - 3, y: c.y, interact: { text: 'west' } }),
    createEntity({ id: 'guard', kind: 'person', x: c.x - 3, y: c.y - 3 }),
  );
  return { state, c };
}
const put = (state: GameState, x: number, y: number, angle: number) => Object.assign(state.player, { x, y, angle });
const same = (a: Target | null, b: Target | null) => (a === null ? b === null : b !== null && a.type === b.type && a.x === b.x && a.y === b.y && a.entity?.id === b.entity?.id);
const key = (t: Target | null) => (t ? `${t.type}:${t.entity?.id ?? `${t.x},${t.y}`}` : 'none');

test('the target names a sign, a beacon or nothing, with its reach stated', () => {
  const { state, c } = scene();
  put(state, c.x + 0.5, c.y + 2.2, Math.PI / 2);
  assert.equal(key(target(state)), 'entity:south-sign');
  put(state, c.x + 0.5, c.y - 2.2, -Math.PI / 2);
  const b = target(state);
  assert.ok(b && b.type === 'beacon' && b.x === c.x && b.y === c.y - 4 && !b.lit);
  state.litBeacons.add((c.y - 4) * state.map.width + c.x);
  assert.equal(target(state)?.lit, true, 'lit or unlit, a beacon is a tile target');
  put(state, c.x + 0.5, c.y + 0.5, 0);
  assert.equal(target(state), null);
  assert.equal(TARGET_REACH, 1.5);
});

test('reach is respected', () => {
  const { state, c } = scene();
  put(state, c.x + 0.5, c.y + 3.5 - 1.4, Math.PI / 2);
  assert.equal(key(target(state)), 'entity:south-sign');
  put(state, c.x + 0.5, c.y + 3.5 - 1.6, Math.PI / 2);
  assert.equal(target(state), null);
  assert.equal(key(target(state, 2)), 'entity:south-sign', 'a longer stated reach finds it');
  put(state, c.x + 0.5, c.y + 3.5 - 1.2, Math.PI / 2);
  assert.equal(target(state, 1), null);
});

test('a wall between stops the target, as does a blocking entity', () => {
  const { state, c } = scene();
  // A sign behind the rock, three tiles east of the middle.
  state.entities.push(createEntity({ id: 'behind-rock', kind: 'sign', x: c.x + 4, y: c.y, interact: { text: 'hidden' } }));
  put(state, c.x + 2.5, c.y + 0.5, 0);
  assert.equal(solidAt(state.map, c.x + 3, c.y), true);
  assert.equal(target(state, 4), null, 'the rock stands between');
  // A mute blocking person in front of the south sign hides it.
  state.entities.push(createEntity({ id: 'mute', kind: 'person', x: c.x + 5, y: c.y + 1 }), createEntity({ id: 'far', kind: 'sign', x: c.x + 5, y: c.y + 3, interact: { text: 'far' } }));
  put(state, c.x + 5.5, c.y + 0.0, Math.PI / 2);
  assert.equal(target(state, 4), null, 'a blocker that cannot be interacted with hides what is behind it');
  // A person who can be talked to is itself the target, not the sign behind.
  const talker = createEntity({ id: 'talker', kind: 'person', x: c.x + 5, y: c.y + 1, interact: { text: 'hi' } });
  state.entities.splice(state.entities.findIndex(e => e.id === 'mute'), 1, talker);
  assert.equal(key(target(state, 4)), 'entity:talker');
  // A walk-through item does not hide anything.
  state.entities.splice(state.entities.indexOf(talker), 1, createEntity({ id: 'coin', kind: 'item', x: c.x + 5, y: c.y + 1 }));
  assert.equal(key(target(state, 4)), 'entity:far');
});

test('both views agree on the target over a sweep of positions and facings', () => {
  const { state, c } = scene();
  let seen = 0;
  const kinds = new Set<string>();
  for (let y = c.y - 6; y <= c.y + 6; y += 0.5) {
    for (let x = c.x - 6; x <= c.x + 6; x += 0.5) {
      for (let a = 0; a < 16; a++) {
        const angle = (a * Math.PI) / 8;
        put(state, x + 0.25, y + 0.25, angle);
        state.view = 'topdown';
        const above = target(state);
        state.view = 'firstperson';
        const ground = target(state);
        assert.ok(same(above, ground), `views disagree at ${x},${y},${a}`);
        assert.equal(facedEntity(state)?.id, ground?.entity?.id);
        if (!ground) continue;
        seen++;
        kinds.add(ground.type);
        const dx = ground.x + 0.5 - state.player.x;
        const dy = ground.y + 0.5 - state.player.y;
        assert.ok(ground.distance <= TARGET_REACH && Math.abs(ground.distance - Math.hypot(dx, dy)) < 1e-9);
        assert.ok(dx * Math.cos(angle) + dy * Math.sin(angle) > 0, 'ahead');
        assert.ok(Math.abs(dx * Math.sin(angle) - dy * Math.cos(angle)) <= INTERACT_WIDTH + 1e-9, 'on the line');
        if (ground.entity) assert.ok(isInteractable(ground.entity));
      }
    }
  }
  assert.ok(seen > 50 && kinds.has('entity') && kinds.has('beacon'), `the sweep reached targets (${seen})`);
});

test('interact raises its event for exactly the entity the target names', () => {
  const { state, c } = scene();
  for (const [x, y, angle] of [[c.x + 0.5, c.y + 2.2, Math.PI / 2], [c.x - 1.6, c.y + 0.5, Math.PI], [c.x + 0.5, c.y - 2.2, -Math.PI / 2], [c.x + 0.5, c.y + 0.5, 0]] as const) {
    put(state, x, y, angle);
    state.events.length = 0;
    const t = target(state);
    const got = interact(state);
    const events = state.events.filter(e => e.type === 'entity-interacted');
    if (t?.entity) {
      assert.equal(got, t.entity);
      assert.equal(events.length, 1);
      assert.equal(events[0]!.type === 'entity-interacted' && events[0]!.id, t.entity.id);
    } else {
      assert.equal(got, null);
      assert.equal(events.length, 0, 'a tile target or nothing raises no entity event');
    }
  }
});

test('the reticle and the prompt agree with the target on real frames', () => {
  const { state, c } = scene();
  const rect = (f: ReturnType<typeof createFrame>) => Array.from(f.data);
  assert.equal(promptText(null), null);
  const cases: Array<[number, number, number, string | null]> = [
    [c.x + 0.5, c.y + 2.2, Math.PI / 2, 'F  Read'],
    [c.x + 0.5, c.y - 2.2, -Math.PI / 2, 'F  Look'],
    [c.x + 0.5, c.y + 0.5, 0, null],
  ];
  const idle = createFrame(160, 100);
  put(state, c.x + 0.5, c.y + 0.5, 0);
  drawFirstPerson(state, idle);
  const quiet = createFrame(160, 100);
  drawFirstPerson(state, quiet);
  assert.equal(drawHud(idle, state).reticle.target, null);
  for (const [x, y, angle, text] of cases) {
    put(state, x, y, angle);
    const t = target(state);
    assert.equal(promptText(t), text);
    const ground = createFrame(160, 100);
    drawFirstPerson(state, ground);
    const before = rect(ground);
    const layout = drawHud(ground, state);
    assert.equal(key(layout.reticle.target), key(t), 'the reticle rests on the target');
    const above = createFrame(240, 160);
    drawTopDown(state, above);
    const topBefore = rect(above);
    assert.equal(drawPrompt(above, state), text);
    assert.equal(rect(above).some((v, i) => v !== topBefore[i]), text !== null, 'the prompt draws only when there is a target');
    assert.notEqual(before.length, 0);
  }
  assert.equal(drawPrompt(createFrame(240, 160), state, { key: 'Enter' }), null);
  put(state, c.x + 0.5, c.y + 2.2, Math.PI / 2);
  assert.equal(drawPrompt(createFrame(240, 160), state, { key: 'E' }), 'E  Read');
});

test('in unknown ground the prompt is exactly gray', () => {
  const { state, c } = scene();
  state.field.values.fill(0);
  put(state, c.x + 0.5, c.y + 2.2, Math.PI / 2);
  const f = createFrame(240, 160);
  f.data.fill(128);
  for (let i = 3; i < f.data.length; i += 4) f.data[i] = 255;
  assert.equal(drawPrompt(f, state), 'F  Read');
  for (let i = 0; i < f.data.length; i += 4) assert.ok(f.data[i] === f.data[i + 1] && f.data[i + 1] === f.data[i + 2]);
});

test('an item the player stands on can be interacted with, whatever way they face, and what they face comes first', () => {
  const { state, c } = scene();
  state.entities.push(createEntity({ id: 'lamp-oil', kind: 'item', x: c.x - 4, y: c.y - 2, interact: { text: 'a flask of oil' } }));
  const oil = state.entities.find(e => e.id === 'lamp-oil')!;
  assert.equal(oil.blocks, false, 'an item can be walked over');
  assert.equal(isInteractable(oil), true);
  let seen = 0;
  for (let a = 0; a < 16; a++) {
    for (const [ox, oy] of [[0.5, 0.5], [0.1, 0.1], [0.9, 0.9], [0.1, 0.9], [0.9, 0.1]] as const) {
      put(state, c.x - 4 + ox, c.y - 2 + oy, (a * Math.PI) / 8);
      assert.equal(key(target(state)), 'entity:lamp-oil', `facing ${a}, ${ox},${oy}`);
      assert.equal(facedEntity(state)?.id, 'lamp-oil');
      seen++;
    }
  }
  assert.equal(seen, 80);
  state.events.length = 0;
  put(state, c.x - 4 + 0.3, c.y - 2 + 0.3, 2.5);
  assert.equal(interact(state)?.id, 'lamp-oil', 'the press reaches it');
  assert.deepEqual(state.events.map(e => e.type), ['entity-interacted']);
  assert.match(promptText(target(state)) ?? '', /./, 'the prompt names a verb for it');
  // A sign the player faces wins over the item underfoot.
  state.entities.push(createEntity({ id: 'near-sign', kind: 'sign', x: c.x - 3, y: c.y - 2, interact: { text: 'near' } }));
  put(state, c.x - 4 + 0.5, c.y - 2 + 0.5, 0);
  assert.equal(key(target(state)), 'entity:near-sign');
  // Stepping off, the item is no longer the target.
  put(state, c.x - 4 + 0.5, c.y - 2 + 3.5, Math.PI);
  assert.notEqual(key(target(state)), 'entity:lamp-oil');
  // A blocking entity is not underfoot: a blocking sign whose tile is the player's is only reached by facing it.
  state.entities.length = 0;
  state.entities.push(createEntity({ id: 'stone', kind: 'sign', x: c.x, y: c.y, interact: { text: 'stone' } }));
  put(state, c.x + 0.2, c.y + 0.2, Math.PI);
  assert.equal(target(state), null);
});
