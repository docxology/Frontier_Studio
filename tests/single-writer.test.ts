// F-14: only the simulation writes the game state. Every view, overlay, menu and heads-up display of every shipped game
// is drawn here from a state that refuses all writes (tests/support/freeze.ts), in each of the three views, in the
// ordinary states a game is in: just begun, explored and played for a while, and in a battle. Anything a view needs to
// remember lives in presentation state the view owns (a frame, a pulse list, a menu stack), never on the game state.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Project } from '../src/content/project.ts';
import { createRng } from '../src/core/rng.ts';
import { drawBattle, battleLayout } from '../src/render/battle.ts';
import { drawStagedBattle } from '../src/render/battle3d.ts';
import { drawChase } from '../src/render/chase.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame, type View } from '../src/render/frame.ts';
import { drawChaseHud, drawHud } from '../src/render/hud.ts';
import { createMomentsOverlay } from '../src/render/moments.ts';
import { drawPrompt } from '../src/render/prompt.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { drawTransition, retarget } from '../src/render/transition.ts';
import { drawWorldMap, drawWorldMapScreen } from '../src/render/worldmap.ts';
import { createCreature } from '../src/rules/creature.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { decodeBattleAction } from '../src/sim/battles.ts';
import { REPLAY_DT, type Recording, newGame } from '../src/sim/replay.ts';
import { IDLE, VIEW_ORDER, type GameState, type ViewMode } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { battleScene, openBattleScreen, stepBattleScreen } from '../src/ui/battle.ts';
import { createBattleSession } from '../src/ui/battle-session.ts';
import { drawDialogue, openDialogue } from '../src/ui/dialogue.ts';
import { drawMenu, NO_MENU_INPUT, openMenu, stepMenu, type MenuStack } from '../src/ui/menu.ts';
import { createPauseMenu, PAUSE_DESTINATIONS } from '../src/ui/screens/pause.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { drawOverlays, OVERLAY_NAMES } from '../src/studio/playtest/overlays.ts';
import { drawBoth, stateAtExploration } from '../src/studio/reveal/model.ts';
import { gameIds } from '../tools/games.mjs';
import { FrozenWriteError, frozen } from './support/freeze.ts';
import { gameFile, readProject } from './support/project.ts';

const VIEWS: Readonly<Partial<Record<ViewMode, { draw: View; width: number; height: number }>>> = {
  topdown: { draw: drawTopDown, width: 128, height: 80 },
  chase: { draw: drawChase, width: 160, height: 100 },
  firstperson: { draw: drawFirstPerson, width: 160, height: 100 },
};

/** A state of a game: how it came to be, and the state. */
interface Case {
  readonly name: string;
  readonly state: GameState;
}

/** The states a game is drawn in: begun, partly explored and played for a while, and in a battle. */
function casesOf(id: string, project: Project, maps: ReturnType<typeof readProject>['maps']): Case[] {
  const state = newGame(project, maps as never);
  const kit = state.battleData!;
  const species = Object.keys(kit.species);
  const begun: Case = { name: 'just begun', state };

  // Played: the first stretch of the game's own whole-game session, so the party, the story, entities and exploration have all moved.
  const played = newGame(project, maps as never);
  const recording: Recording = JSON.parse(readFileSync(gameFile('recordings/playthrough.json', id), 'utf8'));
  let n = 0;
  walk: for (const run of recording.runs) {
    const battle = decodeBattleAction(run[9] ?? 0);
    for (let k = 0; k < run[0]; k++) {
      step(played, { ...IDLE, axisX: run[1], axisY: run[2], turn: run[3], toggleView: run[4] === 1, look: run[5] ?? 0, sprint: run[6] === 1, interact: run[7] === 1, confirm: run[8] === 1, ...(battle === undefined ? {} : { battle }) }, REPLAY_DT);
      if (++n >= 1500) break walk;
    }
  }
  // Every stage of the reveal is on the screen somewhere: scatter the exploration a little where the session did not reach.
  const rnd = createRng(14);
  played.field.values.forEach((v, i) => { if (v === 0 && rnd() < 0.2) played.field.values[i] = rnd(); });

  // A game with no species has no battle to draw: there is no creature to put in the party or to meet.
  if (species.length === 0) return [begun, { name: 'played for a while', state: played }];

  // In a battle: two creatures of the game's own, a wild opponent, the whole field seen so the boards are drawn.
  const fighting = newGame(project, maps as never);
  fighting.party = [createCreature(kit.species[species[0]!]!, 6, 3, kit.moves)];
  fighting.field.values.fill(0.7);
  assert.ok(beginBattle(fighting, { species: species[species.length - 1]!, level: 6 }, 'wild'), `${id}: a battle can begin`);
  fighting.events.length = 0;

  return [begun, { name: 'played for a while', state: played }, { name: 'in a battle', state: fighting }];
}

/** Draw everything that is drawn from a game state, in the view the state is in, from a state that refuses every write. */
function drawEverything(state: GameState, project: Project): string[] {
  const drawn: string[] = [];
  const mark = (what: string): void => { drawn.push(what); };
  const view = state.view;
  const spec = VIEWS[view];
  if (!spec) throw new Error(`The test has no frame for the view '${view}'.`);
  const { draw, width, height } = spec;
  const options = [{}, { reducedMotion: true, fixedHorizon: true, plane: 0.5, horizonShift: 2 }];

  for (const opts of options) {
    const frame = createFrame(width, height);
    if (view !== 'topdown') (opts as { wallDepth?: Float32Array }).wallDepth = new Float32Array(width);
    draw(state, frame, opts);
    mark(`${view} view`);
    const reducedMotion = opts !== options[0];
    // The prompt and playtest overlays read the same state and geometry in both variants.
    if (!reducedMotion) {
      drawPrompt(frame, state, { key: 'F' });
      mark('prompt');
      drawOverlays(frame, state, new Set(OVERLAY_NAMES));
      mark('overlays');
      for (const name of OVERLAY_NAMES) drawOverlays(createFrame(width, height), state, new Set([name]));
    }
    if (view === 'firstperson') drawHud(frame, state, { regionName: () => 'Region', reducedMotion });
    if (view === 'chase') drawChaseHud(frame, state, { regionName: () => 'Region', reducedMotion });
    mark('heads-up display');
    // A pulse overlay with a few moments alive, in this view.
    const pulses = createMomentsOverlay();
    pulses.moments.pulses.length = 0;
    pulses.draw(state, frame, opts);
    mark('moments');
  }

  // The battle, flat and staged, and the battle screen's own steps.
  if (state.battle !== null) {
    const session = createBattleSession(() => state);
    const frame = createFrame(width, height);
    session.draw(frame);
    session.draw(frame, { reducedMotion: true, fixedHorizon: true });
    const screen = openBattleScreen(state);
    for (let i = 0; i < 12; i++) stepBattleScreen(screen, state, { ...NO_MENU_INPUT, down: i % 3 === 0, confirm: i % 4 === 1 }, 0.05);
    const scene = battleScene(screen, state, width, height);
    drawBattle(createFrame(width, height), scene, battleLayout(width, height));
    drawStagedBattle(createFrame(width, height), scene, state);
    mark('battle');
  }

  return drawn;
}

/**
 * What is drawn from a game state whatever view it is in: the moves between the views, the world map, the pause menu and
 * its screens, a dialogue box and the studio's pictures of all three views. None of it reads `state.view` (the draws above are the ones that do), so
 * it is drawn once for each state, in the first view's test, and not again in the others: it is the same read of the same
 * frozen state, and a view-keyed repeat only multiplied the time.
 */
function drawViewFree(state: GameState, project: Project): string[] {
  const drawn: string[] = [];
  const mark = (what: string): void => { drawn.push(what); };
  const { width, height } = VIEWS[state.view]!;

  // The move between each two views. A move draws both of its ends from the state whatever view the state is in, and at its
  // middle (t = 0.5) it is the same picture in either direction, so each pair is drawn once. The cross-fade (reduced motion)
  // reads the state through the very same two ends and only blends the two frames, so one pair stands for all three.
  VIEW_ORDER.forEach((from, i) => {
    for (const to of VIEW_ORDER.slice(i + 1)) drawTransition(state, createFrame(width, height), { ...retarget(null, to, false, from)!, t: 0.5 });
  });
  drawTransition(state, createFrame(width, height), { ...retarget(null, VIEW_ORDER[1]!, true, VIEW_ORDER[0])!, t: 0.5 });
  mark('transitions');

  // The world map, as a picture and as a screen.
  drawWorldMap(createFrame(width, height), state);
  drawWorldMapScreen(createFrame(width, height), state);
  mark('world map');

  // The pause menu and each of its screens, with its changes turned away: the menu's own changes go through
  // src/sim/menu-actions.ts, which is the simulation's, and are not drawn.
  const refused = { ok: false as const, message: 'refused in this test' };
  const env = pauseEnv(project, () => state, () => refused);
  const press = (stack: MenuStack, button: 'up' | 'down' | 'confirm' | 'cancel'): void => {
    stepMenu(stack, { ...NO_MENU_INPUT, [button]: true }, 0.02);
    stepMenu(stack, NO_MENU_INPUT, 0.02);
  };
  const frame = createFrame(width, height);
  for (let i = 0; i < PAUSE_DESTINATIONS.length; i++) {
    const stack: MenuStack = openMenu(createPauseMenu(env));
    drawMenu(frame, stack);
    for (let k = 0; k < i; k++) press(stack, 'down');
    press(stack, 'confirm'); // open the screen under the cursor
    for (let row = 0; row < 3; row++) {
      drawMenu(frame, stack);
      const depth = stack.screens.length;
      press(stack, 'confirm'); // an entry of that screen: a creature, an item, a species
      drawMenu(frame, stack);
      for (let k = 0; k < 3; k++) { press(stack, 'confirm'); drawMenu(frame, stack); } // its actions
      while (stack.screens.length > depth) press(stack, 'cancel');
      press(stack, 'down');
    }
    drawMenu(frame, stack);
  }
  mark('menu');

  const box = openDialogue(['Something is said.', 'And then more.'], width);
  drawDialogue(createFrame(width, height), box);
  mark('dialogue');

  // The studio's own pictures of a state: all three views at a chosen exploration.
  drawBoth(state, 0.5);
  mark('reveal workshop');
  return drawn;
}

/** The cases of each game, built once and shared by the three views' tests: the played case replays a stretch of the game's own session, which is the dearest part of building them. */
const casesCache = new Map<string, Case[]>();
const casesFor = (id: string, project: Project, maps: ReturnType<typeof readProject>['maps']): Case[] => {
  let cases = casesCache.get(id);
  if (!cases) casesCache.set(id, (cases = casesOf(id, project, maps)));
  return cases;
};

for (const id of gameIds() as string[]) {
  const { stored, maps } = readProject(id);
  const project = stored as Project;
  for (const view of VIEW_ORDER) {
    test(`${id}: every view, overlay, menu and heads-up display draws from a frozen state, in the ${view} view`, () => {
      for (const { name, state } of casesFor(id, project, maps)) {
        state.view = view;
        const guarded = frozen(state);
        const drawn = drawEverything(guarded, project);
        if (view === VIEW_ORDER[0]) drawn.push(...drawViewFree(guarded, project));
        const need = view === VIEW_ORDER[0] ? ['transitions', 'menu', 'world map', 'dialogue', 'reveal workshop'] : [];
        assert.ok([`${view} view`, 'prompt', 'overlays', 'heads-up display', 'moments', ...(state.battle === null ? [] : ['battle']), ...need].every(what => drawn.includes(what)), `${id} ${view} ${name}: drew ${drawn.join(', ')}`);
      }
    });
  }
}

// ---- The helper itself, and a view that writes -------------------------------------------

test('a frozen state refuses a write at any depth: a field, an element, a typed array, a Set, an array and a delete', () => {
  const { state } = { state: newGame(readProject().stored as Project, readProject().maps as never) };
  const s = frozen(state);
  assert.throws(() => { s.player.x = 1; }, FrozenWriteError);
  assert.throws(() => { s.view = 'chase'; }, FrozenWriteError);
  assert.throws(() => { s.time = 3; }, FrozenWriteError);
  assert.throws(() => { s.field.values[0] = 1; }, FrozenWriteError);
  assert.throws(() => s.field.values.fill(1), FrozenWriteError);
  assert.throws(() => s.field.values.set([1]), FrozenWriteError);
  assert.throws(() => s.litBeacons.add(1), FrozenWriteError);
  assert.throws(() => s.deeds.push({} as never), FrozenWriteError);
  assert.throws(() => { (s.knowledge as Record<string, unknown>).x = { level: 'seen', value: 1 }; }, FrozenWriteError);
  assert.throws(() => { delete (s.player as { walk?: number }).walk; }, FrozenWriteError);
  assert.throws(() => Object.assign(s.player, { x: 2 }), FrozenWriteError);
  assert.equal(state.player.x, newGame(readProject().stored as Project, readProject().maps as never).player.x, 'and the real state is untouched');
});

test('a frozen state reads like the real one: the same values, the same objects every time, working typed arrays and sets', () => {
  const state = newGame(readProject().stored as Project, readProject().maps as never);
  const s = frozen(state);
  assert.equal(s.player.x, state.player.x);
  assert.equal(s.map.width, state.map.width);
  assert.equal(s.player, s.player, 'the same proxy each time');
  assert.equal(s.field.values.length, state.field.values.length);
  assert.equal(s.field.values.subarray(0, 4).length, 4);
  assert.deepEqual([...s.field.values.slice(0, 4)], [...state.field.values.slice(0, 4)]);
  assert.equal(s.litBeacons.has(5), false);
  assert.deepEqual(JSON.parse(JSON.stringify(s.player)), JSON.parse(JSON.stringify(state.player)));
  assert.ok(Array.isArray(s.party) && s.party.map(c => c.species).length === state.party.length);
});

test('a view that writes the state makes the check fail, whichever way it writes', () => {
  const state = frozen(newGame(readProject().stored as Project, readProject().maps as never));
  const frame: Frame = createFrame(8, 8);
  const writers: Record<string, View> = {
    'assigns a field': s => { (s.player as { x: number }).x += 1; },
    'remembers something on the state': s => { (s as unknown as { cache?: number }).cache = 1; },
    'edits the exploration': s => { s.field.values[3] = 0.5; },
    'lights a beacon': s => { s.litBeacons.add(7); },
    'adds an event': s => { s.events.push({ type: 'view-changed', view: 'chase' }); },
    'sets a cache on the field': s => { (s.field as { sightCache: unknown }).sightCache = null; },
  };
  for (const [what, write] of Object.entries(writers)) assert.throws(() => write(state, frame), FrozenWriteError, `a view that ${what} must throw`);
  // And one that only reads does not.
  assert.doesNotThrow(() => drawTopDown(state, frame));
  // The studio's picture of a state at some exploration makes its own copy and leaves the state alone.
  assert.doesNotThrow(() => stateAtExploration(state, 0.5));
});
