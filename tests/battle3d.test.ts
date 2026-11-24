// A battle on the ground (D-04): the same battle in either presentation, the staged frame, and that
// drawing or switching views never touches the battle.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { battleLayout } from '../src/render/battle.ts';
import { drawStagedBattle, stageOf, stagedLayout } from '../src/render/battle3d.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { kindAt } from '../src/world/map.ts';
import { createCreature } from '../src/rules/creature.ts';
import { legalActions } from '../src/rules/battle.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { digest } from '../src/sim/replay.ts';
import { IDLE, type GameState, type SimEvent } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { battleScene, openBattleScreen } from '../src/ui/battle.ts';
import { createBattleSession } from '../src/ui/battle-session.ts';
import { bootFromDisk } from './support/project.ts';

const DT = 1 / 60;
const W = 240;
const H = 160;

const start = (view: GameState['view']): GameState => {
  const state = bootFromDisk().state;
  const kit = state.battleData!;
  state.party = [createCreature(kit.species['mistling']!, 6, 3, kit.moves)];
  state.view = view;
  // Ground the player has walked is seen; unexplored ground would hide the boards.
  state.field.values.fill(0.7);
  assert.ok(beginBattle(state, { species: 'cindrel', level: 7 }, 'wild'));
  state.events.length = 0;
  return state;
};

/** Play the battle out with the first usable move each turn, drawing the session's frame every step; `toggleAt` switches views on those steps. */
function play(view: GameState['view'], toggleAt: readonly number[] = []): { events: string; end: string; state: GameState } {
  const state = start(view);
  const session = createBattleSession(() => state);
  const frame = createFrame(W, H);
  const told: SimEvent[] = [];
  for (let i = 0; i < 400 && state.battle !== null && state.battle.phase !== 'ended'; i++) {
    const legal = legalActions(state.battle, 0);
    const action = legal.find(a => a.kind === 'move' || a.kind === 'scramble') ?? legal.find(a => a.kind === 'switch') ?? legal[0]!;
    const before = JSON.stringify(state.battle);
    session.draw(frame);
    assert.equal(JSON.stringify(state.battle), before, 'drawing leaves the battle as it was');
    step(state, { ...IDLE, toggleView: toggleAt.includes(i), battle: action }, DT);
    told.push(...state.events.splice(0, state.events.length).filter(e => e.type === 'battle-turn'));
  }
  assert.equal(state.battle?.phase, 'ended');
  // The view is not part of the battle: fix it so the digest compares only what play changed.
  state.view = 'topdown';
  return { events: JSON.stringify(told), end: digest(state), state };
}

test('the same battle replayed in each presentation gives the same events and digest', () => {
  const flat = play('topdown');
  const ground = play('firstperson');
  const switched = play('topdown', [1, 2, 4, 5]);
  assert.ok(flat.events.length > 200, 'a battle of several turns');
  assert.equal(ground.events, flat.events);
  assert.equal(switched.events, flat.events);
  assert.equal(ground.end, flat.end);
  assert.equal(switched.end, flat.end);
  assert.equal(JSON.stringify(ground.state.battle), JSON.stringify(flat.state.battle));
});

test('the staged frame differs from the flat one, shows both boards, and the hud sits over it', () => {
  const state = start('firstperson');
  const screen = openBattleScreen(state);
  const scene = battleScene(screen, state, W, H);
  const staged = createFrame(W, H);
  drawStagedBattle(staged, scene, state);
  const flat = createFrame(W, H);
  const session = createBattleSession(() => state);
  state.view = 'topdown';
  session.draw(flat);
  assert.notDeepEqual(staged.data, flat.data);

  // Both boards: the frame differs from the same staging with either creature removed.
  const without = (side: 'foe' | 'own'): Frame => {
    const f = createFrame(W, H);
    drawStagedBattle(f, { ...scene, [side]: scene[side] && { ...scene[side]!, vigor: 0 } }, state);
    return f;
  };
  const columns = (a: Frame, b: Frame): number[] => {
    const hit = new Set<number>();
    const plates = [stagedLayout(W, H).foe.plate, stagedLayout(W, H).own.plate];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (plates.some(r => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height)) continue;
      const i = (y * W + x) * 4;
      if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) hit.add(x);
    }
    return [...hit];
  };
  const foe = columns(staged, without('foe'));
  const own = columns(staged, without('own'));
  assert.ok(foe.length > 8 && own.length > 8, 'each board covers pixels of the world');
  assert.ok(Math.min(...own) < Math.min(...foe) || Math.max(...own) < Math.max(...foe), 'the player\'s creature stands to the left of the foe');

  const sl = stagedLayout(W, H);
  assert.ok(sl.own.plate.x >= sl.foe.plate.x + sl.foe.plate.width, 'the two plates sit side by side');

  // The message box and menu are drawn over the staging, as on the flat screen.
  const l = battleLayout(W, H);
  const px = (f: Frame, x: number, y: number): string => [...f.data.slice((y * W + x) * 4, (y * W + x) * 4 + 3)].join(',');
  assert.equal(px(staged, l.message.x + 1, l.message.y + 1), px(flat, l.message.x + 1, l.message.y + 1), 'the box edge is the same');
});

test('the boards stand above the message box and in front of the camera at the sizes the views use', () => {
  const state = start('firstperson');
  for (const [w, h] of [[240, 160], [320, 200], [160, 120]] as const) {
    const s = stageOf(state, w, h);
    assert.ok(s.foe.depth > s.own.depth && s.own.depth >= 1.2);
    if (h >= 160) assert.ok(h / 2 + h / (2 * s.own.depth) <= battleLayout(w, h).message.y, `the feet clear the box at ${w}x${h}`);
  }
});

test('a wall in front pulls the boards in rather than putting one inside it', () => {
  const state = start('firstperson');
  const { map, player } = state;
  let shortened = 0;
  for (let a = 0; a < 16; a++) {
    (player as { angle: number }).angle = (a * Math.PI) / 8;
    const s = stageOf(state, W, H);
    for (const b of [s.foe, s.own]) assert.equal(kindAt(map, Math.floor(b.x), Math.floor(b.y)).wall, false, `angle ${a}`);
    if (s.foe.depth < s.own.depth + 1.1 - 1e-9 || s.foe.depth < 4) shortened++;
  }
  assert.ok(shortened > 0, 'some direction has a wall near enough to matter');
});
