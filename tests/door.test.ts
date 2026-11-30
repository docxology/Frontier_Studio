// P-03: doors that open. A door is an entity of the map (`opens: true`): interacting opens it and again shuts it, open it
// blocks neither walking nor sight, and the views show it swinging. A door that does not say `opens` is as it was.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateMap } from '../src/content/map.ts';
import { boardTexel } from '../src/render/billboard.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { promptText } from '../src/render/prompt.ts';
import { OLDEST_FORMAT, RECORDING_FORMAT, digest } from '../src/sim/replay.ts';
import { loadGame, saveGame } from '../src/sim/save.ts';
import { target, toggleDoor } from '../src/sim/interact.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { DOOR_SECONDS, createGame, step } from '../src/sim/step.ts';
import { type EntityDef, blockedByEntity, isInteractable } from '../src/world/entities.ts';
import { fixtureState } from './support/project.ts';

const DT = 1 / 60;
const DOOR: EntityDef = { id: 'gate', kind: 'door', x: 9, y: 8, facing: 'west', opens: true };
const LAMP: EntityDef = { id: 'lamp', kind: 'door', x: 9, y: 6, blocks: false, interact: { text: 'A lamp.' } };

/** The plain fixture world with a door at (9, 8) and a lamp of the old kind, the player west of the door looking east. */
function withDoor(): GameState {
  const state = createGame({ ...fixtureState('plain').map, entities: [DOOR, LAMP] });
  Object.assign(state.player, { x: 8.2, y: 8.5, angle: 0 });
  state.view = 'firstperson';
  state.field.values.fill(1);
  return state;
}
const hold = (state: GameState, intent: Partial<typeof IDLE>, steps: number): void => {
  for (let i = 0; i < steps; i++) step(state, { ...IDLE, ...intent }, DT);
};
const gate = (state: GameState) => state.entities.find(e => e.id === 'gate')!;

test('a shut door blocks the way and can be faced; pressing interact opens it, and an open door lets the player through', () => {
  const state = withDoor();
  assert.equal(gate(state).opens, true);
  assert.equal(isInteractable(gate(state)), true, 'it can be interacted with although it has no text and no script');
  assert.equal(target(state)?.entity?.id, 'gate');
  assert.equal(promptText(target(state)), 'F  Open');
  hold(state, { axisY: -1 }, 120);
  assert.ok(state.player.x < 9, `the shut door stops the walk (${state.player.x})`);
  hold(state, { interact: true }, 1);
  assert.equal(gate(state).open, true);
  assert.equal(state.events.filter(e => e.type === 'entity-interacted').length, 1);
  assert.equal(promptText(target(state)), 'F  Close', 'the same key shuts it again');
  hold(state, { axisY: -1 }, 120);
  assert.ok(state.player.x > 10, `the open door lets the player walk through (${state.player.x})`);
});

test('a door is not shut on someone standing in its doorway, and shuts from outside', () => {
  const state = withDoor();
  hold(state, { interact: true }, 1);
  Object.assign(state.player, { x: 9.5, y: 8.5 });
  assert.equal(toggleDoor(state, gate(state)), true, 'the press that would shut it on the player does nothing');
  Object.assign(state.player, { x: 8.2, y: 8.5 });
  assert.equal(toggleDoor(state, gate(state)), false);
  assert.equal(blockedByEntity(state.entities, 9, 8), true);
  assert.throws(() => toggleDoor(state, state.entities.find(e => e.id === 'lamp')!), /not a door that opens/);
});

test('a door of the old kind, with no opens, is as it was: it does not toggle, does not swing and does not block when it says not to', () => {
  const state = withDoor();
  const lamp = state.entities.find(e => e.id === 'lamp')!;
  assert.equal(lamp.opens, undefined);
  Object.assign(state.player, { x: 8.2, y: 6.5, angle: 0 });
  hold(state, { interact: true }, 1);
  assert.equal(lamp.open, undefined);
  assert.equal(lamp.swing, undefined);
  assert.equal(promptText(target(state)), 'F  Open', 'its prompt names its kind as before');
});

test('the swing eases toward open and back in the time it takes, and is view state only', () => {
  const state = withDoor();
  assert.equal(gate(state).swing ?? 0, 0, 'absent means shut');
  hold(state, { interact: true }, 1);
  hold(state, {}, Math.round(DOOR_SECONDS / DT / 2));
  const half = gate(state).swing!;
  assert.ok(half > 0.3 && half < 0.8, `half way through the swing (${half})`);
  hold(state, {}, 60);
  assert.equal(gate(state).swing, 1);
  Object.assign(state.player, { x: 8.2, y: 8.5 });
  toggleDoor(state, gate(state));
  hold(state, {}, 60);
  assert.equal(gate(state).swing, 0);
});

test('first person draws the shut door across its doorway and the open door as a sliver, so the doorway is clear; top-down shows a frame', () => {
  const state = withDoor();
  const frame = createFrame(160, 100);
  const columns = (): number => {
    drawFirstPerson(state, frame);
    let n = 0;
    for (let x = 0; x < frame.width; x++) {
      const o = (50 * frame.width + x) * 4;
      const [r, g, b] = [frame.data[o]!, frame.data[o + 1]!, frame.data[o + 2]!];
      if ((r === 110 && g === 77 && b === 48) || (r === 89 && g === 63 && b === 39)) n++; // the two planks of the door leaf, as the explored ground shows them
    }
    return n;
  };
  const shut = columns();
  assert.ok(shut > 10, `a shut door covers columns across the middle (${shut})`);
  hold(state, { interact: true }, 1);
  hold(state, {}, 30);
  assert.ok(columns() < shut / 3, 'open, it leaves most of the doorway clear');
  // The board is the whole leaf while shut and a sliver at its hinge when open.
  const shown = (swing: number, u: number): boolean => {
    gate(state).swing = swing;
    return boardTexel(state, gate(state), u, 0.5) !== null;
  };
  assert.equal(shown(0, 0.9), true);
  assert.equal(shown(1, 0.9), false);
  assert.equal(shown(1, 0.05), true);
  // From above only the marker of the door changes: a shut door fills it, an open one leaves its frame.
  const above = createFrame(240, 160);
  const topDown = (): Uint8ClampedArray => {
    drawTopDown({ ...state, view: 'topdown' }, above);
    return above.data.slice();
  };
  const shutAbove = (): Uint8ClampedArray => {
    gate(state).open = false;
    return topDown();
  };
  const openAbove = (): Uint8ClampedArray => {
    gate(state).open = true;
    return topDown();
  };
  const [closed, opened] = [shutAbove(), openAbove()];
  let changed = 0;
  for (let i = 0; i < closed.length; i += 4) if (closed[i] !== opened[i] || closed[i + 1] !== opened[i + 1] || closed[i + 2] !== opened[i + 2]) changed++;
  assert.ok(changed > 0 && changed < 200, `only the door's own marker differs (${changed} pixels)`);
});

test('a door left open is saved and comes back open', () => {
  const state = withDoor();
  hold(state, { interact: true }, 1);
  const wire = JSON.parse(JSON.stringify(saveGame(state, { id: 'x' })));
  assert.deepEqual(wire.entities.find((e: { id: string }) => e.id === 'gate').open, true);
  assert.equal('open' in wire.entities.find((e: { id: string }) => e.id === 'lamp'), false, 'a thing that is not an open door adds nothing to the save');
  const back = loadGame(wire, { id: 'x' }, state.map);
  assert.equal(gate(back).open, true);
  assert.equal(gate(back).swing, 1);
  assert.equal(blockedByEntity(back.entities, 9, 8), false);
  // A save with the door shut says nothing about it.
  const shut = withDoor();
  assert.equal(JSON.stringify(saveGame(shut, { id: 'x' })).includes('"open"'), false);
});

test('a map file may say a door opens, and nothing else about it is guessed', () => {
  const file = { format: 1, name: 'm', width: 4, height: 4, tileset: 't', layers: { ground: ['4x0', '4x0', '4x0', '4x0'] }, entities: [{ id: 'gate', kind: 'door', x: 1, y: 1, opens: 'yes' }] };
  assert.ok(validateMap(file, { kinds: 4 }).some(p => p.path === 'entities[0].opens' && /true or false/.test(p.message)));
  assert.ok(!validateMap({ ...file, entities: [{ ...file.entities[0]!, opens: true }] }, { kinds: 4 }).some(p => p.path.startsWith('entities')));
});

test('F-20: a door standing open moves the digest from format 4 on, and no older format sees it', () => {
  assert.equal(RECORDING_FORMAT, 4);
  const shut = withDoor();
  const open = withDoor();
  hold(open, { interact: true }, 1);
  Object.assign(open, { time: shut.time });
  Object.assign(open.player, shut.player);
  open.field.values.set(shut.field.values);
  open.events.length = 0;
  shut.events.length = 0;
  assert.equal(gate(open).open, true);
  assert.notEqual(digest(open, 4), digest(shut, 4), 'format 4 tells the open door from the shut one');
  for (let format = OLDEST_FORMAT; format < 4; format++) assert.equal(digest(open, format), digest(shut, format), `format ${format} leaves the door out`);
  assert.equal(digest(shut, 4), digest(shut, 3), 'a map with every door shut digests in format 4 as it does in format 3');
});
