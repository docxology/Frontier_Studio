// Playtest tools as pure functions over the game state: carrying a game across an edit, teleporting,
// painting exploration, lighting beacons, the time scale, and checking a recording. The panel
// (panel.ts) only calls these; nothing here touches the page.
//
// These change the state in ways no intent can, so a game they have touched can no longer be
// replayed from its recording. `blockedWhileRecording` names the tools the playtest must refuse then.

                                                        
import { bootProject } from '../../runtime/boot.js';
import { cameraOrigin } from '../../render/camera.js';
import { TILE_PX } from '../../render/topdown.js';
import { REVEAL_STAGES, stageOf } from '../../reveal/reveal.js';
import { MAX_LEVEL } from '../../rules/creature.js';
import { beginBattle } from '../../sim/battles.js';
import { setFlag } from '../../sim/flags.js';
import { applyMenuAction, difficultyPosition } from '../../sim/menu-actions.js';
import { noteFlag } from '../../sim/script.js';
import {                 ReplayError, checkRecording, replay, stepCount } from '../../sim/replay.js';
import { TUNING } from '../../sim/step.js';
                                                    
import { createWatch } from '../../sim/events.js';
import { entityBlocks } from '../../world/entities.js';
import { inBounds, kindAt, solidAt } from '../../world/map.js';
                                                

/** A tool either did its work or says in a sentence why it did not. */
                                                                                                 
const OK             = { ok: true };
const no = (reason        )             => ({ ok: false, reason });

/** Unwrap a result for the console hooks, which throw. */
export function orThrow(result            )       {
  if (!result.ok) throw new Error(result.reason);
}

/** Bring the step's stage bookkeeping in line with the field, so a tool's edit is not announced as play. */
function resyncStages(state           )       {
  const { field, watch, tuning } = state;
  for (let i = 0; i < field.values.length; i++) watch.stages[i] = REVEAL_STAGES.findIndex(s => s.name === stageOf(field.values[i] , tuning));
}

const bodyBlocked = (state           , x        , y        )          => {
  const r = TUNING.bodyRadius;
  const solid = (a        , b        ) => solidAt(state.map, Math.floor(a), Math.floor(b));
  return solid(x - r, y - r) || solid(x + r, y - r) || solid(x - r, y + r) || solid(x + r, y + r) || entityBlocks(state.entities, x, y, r);
};

/**
 * Carry the game across an edit: put the player's position, facing, view and clock, the exploration
 * field and the lit beacons that are still beacons from `old` into `next`, a freshly booted game of the
 * edited project. Written into `next`; `old` is untouched. Returns false and changes nothing when it
 * cannot: the map changed size, or the tile under the player is now solid or held by an entity.
 * A player whose body would now overlap a new wall beside them is moved to the middle of their tile.
 */
export function carryOver(old           , next           )          {
  if (old.map.width !== next.map.width || old.map.height !== next.map.height) return false;
  const tx = Math.floor(old.player.x);
  const ty = Math.floor(old.player.y);
  if (!inBounds(next.map, tx, ty) || solidAt(next.map, tx, ty) || entityBlocks(next.entities, tx + 0.5, ty + 0.5, 0)) return false;
  const exact = !bodyBlocked(next, old.player.x, old.player.y);
  Object.assign(next.player, { x: exact ? old.player.x : tx + 0.5, y: exact ? old.player.y : ty + 0.5, angle: old.player.angle });
  next.view = old.view;
  next.time = old.time;
  next.field.values.set(old.field.values);
  next.litBeacons.clear();
  for (const cell of old.litBeacons) if (kindAt(next.map, cell % next.map.width, Math.floor(cell / next.map.width)).key === 'beacon') next.litBeacons.add(cell);
  const watch = createWatch(next.map, next.player, next.field, next.tuning);
  Object.assign(next.watch, { tile: watch.tile, region: watch.region });
  next.watch.stages.set(watch.stages);
  // The difficulty chosen carries over when the edited project still lists it.
  const difficulty = difficultyPosition(next, old.difficulty);
  if (difficulty > 0) applyMenuAction(next, { kind: 'difficulty', at: difficulty });
  return true;
}

                       
                            
                   
 

/** True when the running game was booted from something other than what the store holds now: the project value or its map files. */
export const needsReboot = (store                                      , booted         , bootedMaps         )          => store.value !== booted || store.maps !== bootedMaps;

/**
 * Boot the store's project. An edit of the project that was running (same id) carries the player and the
 * exploration over where it can, and starts at the spawn where it cannot; opening another project asks
 * `resume` for the state to start from (the autosave). Throws what `bootProject` throws.
 */
export function bootCarrying(store                                      , previous             , resume                           )       {
  const game = bootProject(store.value, { maps: store.maps });
  if (previous && previous.project.id === game.project.id) carryOver(previous.state, game.state);
  else game.state = resume(game);
  return game;
}

// ---- Where a click lands ----

/** The canvas pixel under the pointer, as a pixel of the frame. Null outside the canvas. */
export function clientToFrame(rect                                                              , frame                                   , clientX        , clientY        )                                  {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const fx = ((clientX - rect.left) / rect.width) * frame.width;
  const fy = ((clientY - rect.top) / rect.height) * frame.height;
  if (fx < 0 || fy < 0 || fx >= frame.width || fy >= frame.height) return null;
  return { x: Math.floor(fx), y: Math.floor(fy) };
}

/** The tile drawn at a pixel of the top-down frame (the view's own arithmetic). Null when it lies outside the map. */
export function framePixelToTile(state           , frame                                   , px        , py        , tilePx = TILE_PX)                                  {
  const cam = cameraOrigin(state, frame.width, frame.height, tilePx);
  const wx = cam.left + (px + 0.5) / tilePx;
  const wy = cam.top + (py + 0.5) / tilePx;
  const x = Math.floor(wx);
  const y = Math.floor(wy);
  return inBounds(state.map, x, y) ? { x, y } : null;
}

// ---- Tools ----

/** Move the player to the middle of a tile. Refused on a solid tile, a blocked one or outside the map. The facing and view are kept. */
export function teleportTo(state           , tx        , ty        )             {
  if (!inBounds(state.map, tx, ty)) return no(`(${tx}, ${ty}) is outside the map.`);
  if (solidAt(state.map, tx, ty)) return no(`(${tx}, ${ty}) is a solid tile; the player cannot stand there.`);
  if (entityBlocks(state.entities, tx + 0.5, ty + 0.5, 0)) return no(`(${tx}, ${ty}) holds an entity that blocks walking.`);
  state.player.x = tx + 0.5;
  state.player.y = ty + 0.5;
  const { watch, map } = state;
  watch.tile = ty * map.width + tx;
  watch.region = map.regions[watch.tile] ;
  return OK;
}

/** Tiles within `radius` of the middle of (tx, ty), by tile middles. Radius 0 is the one tile. */
export function brushTiles(state           , tx        , ty        , radius        )           {
  if (!Number.isFinite(radius) || radius < 0) throw new RangeError(`A brush radius is a number of tiles, zero or more, not ${radius}.`);
  const { width, height } = state.map;
  const cells           = [];
  const reach = Math.ceil(radius);
  for (let y = Math.max(0, ty - reach); y <= Math.min(height - 1, ty + reach); y++) {
    for (let x = Math.max(0, tx - reach); x <= Math.min(width - 1, tx + reach); x++) if (Math.hypot(x - tx, y - ty) <= radius) cells.push(y * width + x);
  }
  return cells;
}

/** Set exploration to `value` (0 to 1) on the brush's tiles. Returns how many tiles it set. Stage events are not announced for the edit. */
export function paintExploration(state           , tx        , ty        , radius        , value        )         {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new RangeError(`An exploration value is between 0 and 1, not ${value}.`);
  if (!inBounds(state.map, tx, ty)) return 0;
  const cells = brushTiles(state, tx, ty, radius);
  for (const i of cells) state.field.values[i] = value;
  resyncStages(state);
  return cells.length;
}

/** The tiles a dragged brush crosses from one sample to the next, ends included, so a fast drag leaves no gaps. */
export function lineTiles(x0        , y0        , x1        , y1        )                                  {
  const out                                  = [];
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let k = 0; k <= n; k++) {
    const t = n === 0 ? 0 : k / n;
    out.push({ x: Math.round(x0 + (x1 - x0) * t), y: Math.round(y0 + (y1 - y0) * t) });
  }
  return out;
}

/** Make every tile known (1) or unknown (0). */
export function fillExploration(state           , value       )       {
  state.field.values.fill(value);
  resyncStages(state);
}

/** Light or clear the beacon at a tile. Only a beacon tile can be lit. */
export function setBeacon(state           , tx        , ty        , lit         )             {
  if (!inBounds(state.map, tx, ty) || kindAt(state.map, tx, ty).key !== 'beacon') return no(`(${tx}, ${ty}) is not a beacon.`);
  const cell = ty * state.map.width + tx;
  if (lit) state.litBeacons.add(cell);
  else state.litBeacons.delete(cell);
  return OK;
}

/** Light or clear every beacon on the map. Returns how many beacons the map has. */
export function setAllBeacons(state           , lit         )         {
  const { map, litBeacons } = state;
  let n = 0;
  for (let i = 0; i < map.width * map.height; i++) {
    if (kindAt(map, i % map.width, Math.floor(i / map.width)).key !== 'beacon') continue;
    n++;
    if (lit) litBeacons.add(i);
    else litBeacons.delete(i);
  }
  return n;
}

// ---- Story and battles ----

/** The project's declared flags and counters with their values in the running game, in declaration order. */
export function flagRows(project         , state           )                                                                                            {
  return (project.flags ?? []).map(f => ({ id: f.id, kind: f.kind, value: state.progress.flags[f.id] ?? 0 }));
}

/**
 * Set a declared flag (0 or 1) or counter (a whole number from 0). Tasks, events and scripts that read
 * it see the new value at once, and events waiting for it are queued, exactly as a script's `set` step does.
 */
export function setFlagValue(project         , state           , id        , value        )             {
  const decl = (project.flags ?? []).find(f => f.id === id);
  if (!decl) return { ok: false, reason: `No flag or counter named '${id}' is declared in this project.` };
  if (!Number.isInteger(value) || value < 0 || (decl.kind === 'flag' && value > 1)) {
    return { ok: false, reason: decl.kind === 'flag' ? `'${id}' is a flag, so it is 0 or 1.` : `'${id}' is a counter, so it is a whole number from 0.` };
  }
  if (setFlag(state, id, value)) noteFlag(state, id);
  return { ok: true };
}

/** Begin a wild battle against one creature of `species` at `level`, as an encounter would. */
export function startTestBattle(state           , species        , level        )             {
  if (state.battle !== null) return { ok: false, reason: 'A battle is already on.' };
  const kit = state.battleData;
  if (!kit) return { ok: false, reason: 'This project has no creatures or moves, so there is nothing to battle.' };
  if (!kit.species[species]) return { ok: false, reason: `This project has no species '${species}'.` };
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) return { ok: false, reason: `A level is a whole number from 1 to ${MAX_LEVEL}.` };
  if (!state.party.some(c => c.vigor > 0)) return { ok: false, reason: 'No creature in the party can fight. Rest, or start a new game.' };
  return beginBattle(state, { species, level }) ? { ok: true } : { ok: false, reason: 'The battle could not begin.' };
}

// ---- Time ----

/** How fast the game runs: 0 is paused. */
export const TIME_SCALES = [0, 1, 2, 4]         ;
                                                     

export function checkTimeScale(n        )            {
  const found = TIME_SCALES.find(s => s === n);
  if (found === undefined) throw new RangeError(`The time scale is one of ${TIME_SCALES.join(', ')} (0 pauses), not ${n}.`);
  return found;
}

/**
 * Seconds of game time owed for `realSeconds` of wall clock at a scale, plus `singleSteps` whole fixed
 * steps asked for while paused. The loop feeds this into the time it owes and runs that many fixed steps,
 * so a scale changes how many steps run per frame and never the size of a step.
 */
export const scaledSeconds = (realSeconds        , scale           , singleSteps        , stepSeconds        )         => realSeconds * scale + singleSteps * stepSeconds;

// ---- Recording ----

export const TOOL_NAMES = ['teleport', 'brush', 'beacons', 'exploration', 'time', 'flags', 'battle']         ;
                                                   

/**
 * Every tool changes the game in a way a recording of intents cannot repeat, so each is refused while one is
 * being made, and the time scale is refused for anything but 1x. (The brief names teleport, the brush and the
 * time scale; the beacon and exploration fills, setting a flag and starting a battle break a replay the same way
 * and are held to the same rule.)
 * Returns the sentence to show, or null when the tool may be used.
 */
export function refusedWhileRecording(tool          , recording         , scale            = 1)                {
  if (!recording || (tool === 'time' && scale === 1)) return null;
  return tool === 'time' ? `A recording runs at 1x; ${scale === 0 ? 'pausing and single steps are' : `${scale}x is`} off until it stops.` : `This tool changes the game in a way a replay cannot repeat, so it is off while recording.`;
}

                              
                                                                           
                        
                                                                       
                            
                         
                            
                          
                                                                     
                                   
                           
 

const NOT_RUN = (message        )              => ({ ran: false, matched: false, steps: 0, expected: '', actual: '', state: null, message });

/** Parse a recording file's text and replay it in the project. Never throws for a bad file: it says what is wrong. */
export function checkRecordingText(project         , maps                                   , text        )              {
  let value         ;
  try {
    value = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return NOT_RUN(`The file is not valid JSON: ${error.message}`);
  }
  const problems = checkRecording(value);
  if (problems.length > 0) return NOT_RUN(`Not a recording: ${problems.join('; ')}.`);
  const recording = value             ;
  try {
    const result = replay(project, recording, maps);
    const matched = result.digest === recording.digest;
    const steps = stepCount(recording);
    return {
      ran: true,
      matched,
      steps,
      expected: recording.digest,
      actual: result.digest,
      state: result.state,
      message: matched ? `Replayed ${steps} steps; the digest matched (${result.digest}).` : `Replayed ${steps} steps; the digest did NOT match: the recording says ${recording.digest}, the replay ended at ${result.digest}.`,
    };
  } catch (error) {
    if (!(error instanceof ReplayError)) throw error;
    return NOT_RUN(error.message);
  }
}
