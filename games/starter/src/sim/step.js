// One simulation, advanced in fixed steps. It knows which view is active only
// to interpret the controls (tile steps from above, turn-and-walk in chase and first person);
// nothing about the world depends on the view.

import { DEFAULT_TUNING,                    sightCap } from '../reveal/reveal.js';
import { DEFAULT_RULEBOOK, DEFAULT_RULES,               } from '../rules/ruleset.js';
import { beaconDeed } from '../world/deeds.js';
import { entityBlocks, createEntities } from '../world/entities.js';
import { createField, observeSight } from '../world/exploration.js';
import { canStepTo } from '../world/heights.js';
import { kindAt, solidAt,               } from '../world/map.js';
import { startBattleFromEvents, stepBattle } from './battles.js';
import {                      rollEncounters } from './encounters.js';
import { createWatch, trackCrossings } from './events.js';
import { applyDeeds, requestDeed } from './deeds.js';
import { interact } from './interact.js';
import { applyMenuAction } from './menu-actions.js';
import { createWorld, walkIntoWarp } from './maps.js';
import { endWalk, walkTopdown } from './walk.js';
import { challengerStep } from './challengers.js';
import { applyGrowth } from './growth.js';
import { enteredTile, isBusy, noteFlag, runScripts, startScripts, storyOf } from './script.js';
import { createProgress } from './flags.js';
import { PITCH_LIMIT,                             } from './state.js';
import { startView, switchView, walksOnGround } from './view.js';
import * as trig from '../core/trig.js';

export const TUNING = {
  walkSpeed: 4.2,
  /** Walk speed is multiplied by this while sprinting. */
  sprintFactor: 1.6,
  turnSpeed: 2.6,
  bodyRadius: 0.3,
  sightRadius: DEFAULT_RULES.sightRadius,
  /** Exploration gained per second at the observer's own tile. */
  sightRate: 0.55,
  beaconRadius: DEFAULT_RULES.beaconRadius,
  beaconRate: 0.6,
}         ;

/** How long a door takes to swing open or shut, in seconds. */
export const DOOR_SECONDS = 0.35;

/** `swing` moved toward `goal` (0 or 1) by `dt` seconds of a swing that takes `DOOR_SECONDS`. */
const swingToward = (swing        , goal        , dt        )         => (goal > swing ? Math.min(goal, swing + dt / DOOR_SECONDS) : Math.max(goal, swing - dt / DOOR_SECONDS));

export function createGame(map          , tuning               = DEFAULT_TUNING, encounters                 = { tables: [], seed: 0 }, rulebook           = DEFAULT_RULEBOOK)            {
  const field = createField(map.width, map.height);
  const player = { x: map.spawn.x, y: map.spawn.y, angle: 0 };
  const story = storyOf(map);
  const entities = createEntities(map.entities);
  const watch = createWatch(map, player, undefined, tuning);
  const litBeacons = new Set        ();
  const state            = {
    map,
    field,
    player,
    view: startView(),
    time: 0,
    litBeacons,
    deeds: [],
    entities,
    events: [],
    watch,
    tuning,
    rules: rulebook.base,
    rulebook,
    encounters: { tables: encounters.tables, seed: encounters.seed, rng: encounters.seed },
    party: [],
    storage: [],
    knowledge: {},
    story,
    progress: createProgress(story.flags),
    world: createWorld(map, story, { field, entities, watch, litBeacons }, tuning),
    battle: null,
    battleData: null,
  };
  startScripts(state);
  return state;
}

const blocked = (map          , x        , y        , r        )          =>
  solidAt(map, Math.floor(x - r), Math.floor(y - r)) ||
  solidAt(map, Math.floor(x + r), Math.floor(y - r)) ||
  solidAt(map, Math.floor(x - r), Math.floor(y + r)) ||
  solidAt(map, Math.floor(x + r), Math.floor(y + r));

export function step(state           , intent        , dt        )       {
  // While a battle is on the world stands still: no walking, no scripts, no time (src/sim/battles.ts).
  if (state.battle !== null) return stepBattle(state, intent);
  // A change from the pause menu comes first; a refusal changes nothing, so a replay that meets one agrees with the live game.
  if (intent.menu) applyMenuAction(state, intent.menu);
  const startedAt = state.events.length;
  const { map, player, field } = state;
  // While a script runs the player stands still; the view may still be switched.
  if (isBusy(state)) intent = { ...intent, axisX: 0, axisY: 0, turn: 0, look: 0, pitch: 0, sprint: false, interact: false };
  switchView(state, intent);

  let dx = 0;
  let dy = 0;
  if (!walksOnGround(state.view)) {
    walkTopdown(state, intent, dt, TUNING.walkSpeed * (intent.sprint ? TUNING.sprintFactor : 1), TUNING.bodyRadius);
  } else {
    endWalk(player);
    player.angle += intent.turn * TUNING.turnSpeed * dt + (intent.look ?? 0);
    if (intent.pitch) player.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, (player.pitch ?? 0) + intent.pitch)); // view state: no recording holds it
    const forward = -intent.axisY;
    const cos = trig.cos(player.angle);
    const sin = trig.sin(player.angle);
    dx = cos * forward - sin * intent.axisX;
    dy = sin * forward + cos * intent.axisX;
  }
  const len = trig.length(dx, dy);
  if (len > 1) {
    dx /= len;
    dy /= len;
  }
  const speed = TUNING.walkSpeed * (intent.sprint ? TUNING.sprintFactor : 1);
  // Each axis is tried on its own, so the player slides along walls.
  const fromX = player.x;
  const fromY = player.y;
  const nx = player.x + dx * speed * dt;
  if (!blocked(map, nx, player.y, TUNING.bodyRadius) && !entityBlocks(state.entities, nx, player.y, TUNING.bodyRadius) && canStepTo(map, player.x, player.y, nx, player.y)) player.x = nx;
  const ny = player.y + dy * speed * dt;
  if (!blocked(map, player.x, ny, TUNING.bodyRadius) && !entityBlocks(state.entities, player.x, ny, TUNING.bodyRadius) && canStepTo(map, player.x, player.y, player.x, ny)) player.y = ny;

  // A door that opens swings toward where it is going: presentation only, nothing reads it but the views.
  for (const e of state.entities) if (e.opens === true) e.swing = swingToward(e.swing ?? 0, e.open === true ? 1 : 0, dt);

  // Distance walked drives the walk cycle. A player who has not moved keeps the field as it was (absent before the first step).
  const walked = trig.length(player.x - fromX, player.y - fromY);
  if (walked > 0) player.walk = (player.walk ?? 0) + walked;

  observeSight(field, map, player.x, player.y, state.rules.sightRadius, TUNING.sightRate * dt, sightCap(state.tuning));

  const cx = Math.floor(player.x);
  const cy = Math.floor(player.y);
  if (kindAt(map, cx, cy).key === 'beacon') {
    const cell = cy * map.width + cx;
    if (!state.litBeacons.has(cell)) {
      state.litBeacons.add(cell);
      state.events.push({ type: 'beacon-lit', x: cx, y: cy, region: map.regions[cell]  });
      noteFlag(state, `beacon:${cx},${cy}`);
      noteFlag(state, `beacon:${cx},${cy}@${state.world.current}`); // the name that says its map, for a trigger written that way
    }
    requestDeed(state, beaconDeed(cx + 0.5, cy + 0.5, state.rules.beaconRadius, TUNING.beaconRate));
  }
  applyDeeds(state, dt);
  const eventsBefore = state.events.length;
  const tileBefore = state.watch.tile;
  trackCrossings(state, Math.ceil(Math.max(state.rules.sightRadius, state.rules.beaconRadius)) + 1);
  rollEncounters(state, eventsBefore);
  // A region's attunement can only have risen if a tile reached a new stage (src/sim/growth.ts).
  if (state.events.slice(eventsBefore).some(e => e.type === 'stage-reached')) applyGrowth(state);
  if (state.watch.tile !== tileBefore) {
    enteredTile(state, Math.floor(player.x), Math.floor(player.y));
    // Walking onto a warp takes it; the player arrives on the other map's tile without setting off what lies there.
    walkIntoWarp(state, tileBefore);
  }
  if (intent.interact) interact(state);
  runScripts(state, intent, dt);
  challengerStep(state, tileBefore, eventsBefore);
  state.time += dt;
  // An encounter or a script's battle raised in this step begins its battle in the same step.
  startBattleFromEvents(state, startedAt);
}
