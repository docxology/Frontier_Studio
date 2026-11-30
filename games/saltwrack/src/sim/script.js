// Scripts: the steps of an event, run across frames by the step. A `Story` is the static
// side, compiled once from the project and its start map (which scripts exist, what sets
// each off); the dynamic side is `state.progress` (flags.ts), plain data that is saved and
// digested. The running script is `progress.runner`: which script, which step, what it
// waits for. A `say` raises `dialogue-requested` and waits until the player's `confirm`
// arrives as an intent, so a recording that carries the intents carries the script too.
// The dialogue box is presentation; the script's progress is simulation.

import { stepKey } from '../core/textkeys.js';
import { WALK_SPEED,                                                                                       } from '../content/script.js';
import {                 FACING_ANGLE,              createEntity } from '../world/entities.js';
import { captureDeed, taskDeed } from '../world/deeds.js';
import { regionAt,               } from '../world/map.js';
import { compileChallengers } from './challenge-scripts.js';
import { requestDeed } from './deeds.js';
import {                                             changeItem, getFlag, holds, idleRunner, setFlag } from './flags.js';
import { switchMap } from './maps.js';
import { fadeOf, setFade, setLook } from './staging.js';
import { rest } from './rest.js';
                                                    
import * as trig from '../core/trig.js';

/** One script: steps, and the condition checked when a trigger would start it. */
                            
                            
                                  
 

/** A task as the game holds it: `done` names the script that runs on completion. */
                            
                      
                        
                                 
                                                                                                             
                              
                           
                               
 

/** Everything a game's scripts are made of, fixed when the world is loaded. */
                        
                                                                         
                              
                                                     
                                                        
                                                    
                                    
                                                                                              
                                                              
                                                                                               
                                                                   
                                                                                          
                                                  
                                                                                                   
                                                                                                      
                                       
                                                                                           
                                    
 

export const EMPTY_STORY        = { map: null, flags: {}, scripts: {}, start: [], cases: {}, onInteract: {}, sign: {}, onEnter: [], onFlag: [], tasks: [], order: [] };

// ---- Compiling ------------------------------------------------------------------

const num = (v                              , otherwise        )         => (v === undefined ? otherwise : typeof v === 'boolean' ? (v ? 1 : 0) : v);

/** The parts of a project a story is made of. */
                              
                                      
                                      
                                        
 

/**
 * Compile the story of a world: the project's flags, tasks and events, and the scripts of the
 * entities standing on its map. `map` names the map this story is for (null for a generated world);
 * events that speak of another map are left to that map's story. An event that names no map speaks of
 * `startMap`, which is `map` unless the game has other maps.
 */
export function compileStory(source             , world          , map               , startMap                = map)        {
  const scripts                            = {};
  const start           = [];
  const cases                           = {};
  const onInteract                           = {};
  const sign                         = {};
  const onEnter                                             = [];
  const onFlag                                                 = [];

  const flags                           = {};
  for (const f of source.flags ?? []) flags[f.id] = { kind: f.kind, initial: f.kind === 'flag' ? num(f.initial, 0) ? 1 : 0 : Math.trunc(num(f.initial, 0)) };

  const entities                       = world.entities ?? [];
  for (const e of entities) {
    const list = Array.isArray(e.script) ? (e.script                         ) : [];
    list.forEach((c, i) => {
      const id = `${e.id}#${i}`;
      scripts[id] = { ...(c.when ? { when: c.when } : {}), steps: c.steps };
      (cases[e.id] ??= []).push(id);
    });
    if (e.interact) {
      const id = `${e.id}#text`;
      scripts[id] = { steps: [{ do: 'say', pages: [e.interact.text] }] };
      sign[e.id] = id;
    }
  }

  compileChallengers(entities, scripts, cases);

  for (const ev of source.events ?? []) {
    if ((ev.map ?? startMap) !== map) continue;
    const id = `event:${ev.id}`;
    scripts[id] = { ...(ev.when ? { when: ev.when } : {}), steps: ev.steps };
    const t = ev.trigger;
    if (t.kind === 'start') start.push(id);
    else if (t.kind === 'interact') (onInteract[t.entity] ??= []).push(id);
    else if (t.kind === 'enter') onEnter.push({ x: t.x, y: t.y, script: id });
    else onFlag.push({ flag: t.flag, is: num(t.is, 1), script: id });
  }

  const tasks              = (source.tasks ?? []).map(t => {
    let done                = null;
    if (t.done && t.done.length > 0) {
      done = `task:${t.id}`;
      scripts[done] = { steps: t.done };
    }
    return { id: t.id, name: t.name, region: t.region, map: t.map ?? null, when: t.when, done };
  });

  return { map, flags, scripts, start, cases, onInteract, sign, onEnter, onFlag, tasks, order: entities.map(e => e.id) };
}

// A world carries its story without the world layer knowing what a story is.
const stories = new WeakMap                 ();

/** Give a world its story. Returns the world. */
export function attachStory(world          , story       )           {
  stories.set(world, story);
  return world;
}

/** The story a world was loaded with; a world made any other way has none. */
export const storyOf = (world          )        => stories.get(world) ?? EMPTY_STORY;

// ---- Running --------------------------------------------------------------------

/** The most scripts one step may start, so two events that set off each other end with a sentence rather than a hang. */
const MAX_STARTS = 64;

const note = (state           , kind        , ...rest           )        => {
  throw new Error(`Script '${state.progress.runner.script ?? '?'}': ${kind} ${rest.join(' ')}`.trim());
};

/** True while a script runs or waits to run. The player does not move meanwhile. */
export const isBusy = (state           )          => state.progress.runner.script !== null || state.progress.runner.queue.length > 0;

/** Queue a script to run, unless its condition fails. */
function enqueue(state           , id        )          {
  const def = state.story.scripts[id];
  if (!def) return note(state, 'there is no script', `'${id}'`);
  if (def.when && !holds(state, def.when)) return false;
  state.progress.runner.queue.push(id);
  return true;
}

/** A flag or built-in changed to its current value: queue the events that wait for it. */
export function noteFlag(state           , name        )       {
  const value = getFlag(state, name);
  for (const t of state.story.onFlag) if (t.flag === name && t.is === value) enqueue(state, t.script);
}

/** Set a declared flag and, when it changed, queue what waits for it. */
function assign(state           , name        , value                  )       {
  if (setFlag(state, name, value)) noteFlag(state, name);
}

/** The player's tile is `x`, `y` and was another a step ago. */
export function enteredTile(state           , x        , y        )       {
  for (const t of state.story.onEnter) if (t.x === x && t.y === y) enqueue(state, t.script);
}

/**
 * Queue what interacting with `entity` does: its first case whose condition holds, then every
 * project event triggered by it that holds, else the entity's own text. True when anything was queued.
 */
export function interactWith(state           , entity        )          {
  const { story } = state;
  let queued = false;
  for (const id of story.cases[entity.id] ?? []) {
    if (enqueue(state, id)) {
      queued = true;
      break;
    }
  }
  for (const id of story.onInteract[entity.id] ?? []) queued = enqueue(state, id) || queued;
  const text = story.sign[entity.id];
  if (!queued && text) queued = enqueue(state, text);
  return queued;
}

/**
 * Start a script by its id (`event:<id>`, `task:<id>` for a task's `done`, `<entity>#<n>` for a case) the way the
 * editor's "run this" does: its own condition is ignored, and it queues behind any script already running.
 * Throws a sentence when this game has no such script (an event that speaks of another map has none).
 */
export function startScript(state           , id        )       {
  if (!state.story.scripts[id]) throw new Error(`This game has no script '${id}'. An event that speaks of a map other than the one being played has none.`);
  state.progress.runner.queue.push(id);
  runScripts(state, undefined, 0);
}

/** Do what interacting with an entity does, without walking up to it: true when anything ran (no case holds, no text: false). */
export function runEntityScript(state           , entityId        )          {
  const entity = state.entities.find(e => e.id === entityId);
  if (!entity) throw new Error(`There is no entity '${entityId}' on the map being played${state.progress.hidden.some(e => e.id === entityId) ? ' (a script hid it)' : ''}.`);
  const queued = interactWith(state, entity);
  runScripts(state, undefined, 0);
  return queued;
}

/** The things a step acts on: the entities of one map, the ones a script hid there, the file order that puts one back, and the map itself. */
                 
                              
                            
                                    
                         
 

/**
 * The map the running script acts on, when it is not simply the one being played: a task that names a map acts there
 * (`StoryTask.map`), whichever map the player stands on. Every other script speaks of the map it was written for, which is
 * the one being played whenever it runs. Undefined means the map being played.
 */
function actingMap(state           )                     {
  const id = state.progress.runner.script;
  if (id === null || !id.startsWith('task:')) return undefined;
  return state.story.tasks.find(t => t.done === id)?.map ?? undefined;
}

/** The stage of the map the running script acts on. */
function stageOf(state           )        {
  const home = actingMap(state);
  if (home === undefined || home === state.world.current) return { entities: state.entities, hidden: state.progress.hidden, order: state.story.order, map: state.map };
  const slot = Object.hasOwn(state.world.maps, home) ? state.world.maps[home] : undefined;
  if (!slot) return note(state, 'there is no map', `'${home}'`);
  return { entities: slot.entities, hidden: slot.hidden, order: slot.story.order, map: slot.map };
}

const entityNamed = (state           , stage       , id        )         =>
  stage.entities.find(e => e.id === id) ?? stage.hidden.find(e => e.id === id) ?? (note(state, 'there is no entity', `'${id}'`)         );

function showEntity(stage       , id        )       {
  const at = stage.hidden.findIndex(e => e.id === id);
  if (at < 0) return;
  const [entity] = stage.hidden.splice(at, 1);
  const rank = (e        )         => stage.order.indexOf(e.id);
  let index = 0;
  while (index < stage.entities.length && rank(stage.entities[index] ) < rank(entity )) index++;
  stage.entities.splice(index, 0, entity );
}

function hideEntity(state           , stage       , id        )       {
  const at = stage.entities.findIndex(e => e.id === id);
  if (at >= 0) stage.hidden.push(...stage.entities.splice(at, 1));
  else entityNamed(state, stage, id);
}

const FACING = FACING_ANGLE;

/** Where the running step's text lives in the project, as the optional `key` of a dialogue event; the presentation translates by it. */
function keyOf(state           )                   {
  const { script, pc } = state.progress.runner;
  const key = script === null ? null : stepKey(script, pc, state.story.map);
  return key === null ? {} : { key };
}

/** Run one step. 'wait' means the script stops here until the thing waited for happens. */
function exec(state           , step      )                          {
  const runner = state.progress.runner;
  if (step.when && !holds(state, step.when, actingMap(state))) return 'next';
  switch (step.do) {
    case 'say':
      state.events.push({ type: 'dialogue-requested', speaker: step.speaker ?? null, pages: [...step.pages], ...keyOf(state) });
      runner.waiting = 'say';
      return 'wait';
    case 'set':
      assign(state, step.flag, step.value ?? true);
      return 'next';
    case 'add':
      assign(state, step.flag, (state.progress.flags[step.flag] ?? 0) + step.amount);
      return 'next';
    case 'give':
    case 'take':
      if (changeItem(state, step.item, (step.do === 'give' ? 1 : -1) * (step.count ?? 1))) noteFlag(state, `item:${step.item}`);
      return 'next';
    case 'move': {
      const e = entityNamed(state, stageOf(state), step.entity);
      e.x = step.x + 0.5;
      e.y = step.y + 0.5;
      return 'next';
    }
    case 'face': {
      const e = entityNamed(state, stageOf(state), step.entity);
      e.facing = step.facing === 'player' ? trig.atan2(state.player.y - e.y, state.player.x - e.x) : FACING[step.facing];
      return 'next';
    }
    case 'show':
      showEntity(stageOf(state), step.entity);
      return 'next';
    case 'hide':
      hideEntity(state, stageOf(state), step.entity);
      return 'next';
    case 'warp':
      // Another map is entered by `switchMap`; a tile of this one is only walked to.
      {
        const to = step.map ?? actingMap(state);
        if (to !== undefined && to !== state.world.current) {
          switchMap(state, to, step.x, step.y, step.facing);
          return 'next';
        }
      }
      state.player.x = step.x + 0.5;
      state.player.y = step.y + 0.5;
      if (step.facing) state.player.angle = FACING[step.facing];
      return 'next';
    case 'rest':
      rest(state);
      return 'next';
    case 'battle':
      state.events.push({ type: 'battle-requested', opponent: { species: step.opponent.species, level: step.opponent.level } });
      if (!step.wait) return 'next';
      runner.waiting = 'battle';
      return 'wait';
    case 'deed': {
      // The map the deed opens: the one the step names, else the one the script acts on, else the one being played.
      const on = step.map ?? actingMap(state);
      const slot = on === undefined || on === state.world.current ? undefined : state.world.maps[on];
      if (on !== undefined && on !== state.world.current && !slot) return note(state, 'there is no map', `'${on}'`);
      const map = slot?.map ?? state.map;
      const where = slot ? { map: on  } : {};
      state.events.push({ type: 'deed-requested', kind: step.kind, place: { x: step.place.x, y: step.place.y }, radius: step.radius, amount: step.amount, ...where });
      // The deed itself: a 'task' deed fills the region the place lies in; a 'capture' deed is the standard small
      // circle; any other kind opens the circle the step describes, once (src/world/deeds.ts, docs/REVEAL.md).
      requestDeed(state, {
        ...(step.kind === 'task'
          ? taskDeed(regionAt(map, step.place.x, step.place.y).id)
          : step.kind === 'capture'
            ? captureDeed(step.place.x + 0.5, step.place.y + 0.5)
            : { kind: 'capture', x: step.place.x + 0.5, y: step.place.y + 0.5, region: 0, radius: step.radius, amount: step.amount, rises: false, fill: false }         ),
        ...where,
      });
      return 'next';
    }
    case 'wait':
      if (step.seconds <= 0) return 'next';
      runner.waiting = 'time';
      runner.timer = step.seconds;
      return 'wait';
    case 'walk-to': {
      const e = entityNamed(state, stageOf(state), step.entity);
      if (trig.length(step.x + 0.5 - e.x, step.y + 0.5 - e.y) === 0) return 'next';
      runner.waiting = 'walk';
      return 'wait';
    }
    case 'fade':
      if (step.seconds <= 0) {
        setFade(state, step.to === 'black' ? 1 : 0);
        return 'next';
      }
      runner.waiting = 'fade';
      runner.timer = step.seconds;
      return 'wait';
    case 'look-at': {
      const at = step.entity !== undefined ? entityNamed(state, stageOf(state), step.entity) : step.x !== undefined && step.y !== undefined ? { x: step.x + 0.5, y: step.y + 0.5 } : null;
      setLook(state, at === null ? null : { x: at.x, y: at.y });
      return 'next';
    }
    case 'end':
      return 'end';
  }
}

/** The step the running script is on, when it is a `walk-to` or a `fade` it waits for. */
function waitedStep                              (state           , kind   )                           {
  const { script, pc } = state.progress.runner;
  const step = script === null ? undefined : state.story.scripts[script]?.steps[pc];
  if (step?.do !== kind) return note(state, `waits for a '${kind}' step but is on`, `'${step?.do ?? 'no step'}'`);
  return step                            ;
}

/** One step of a `walk-to`: the entity turns toward the tile and covers `speed * dt` of the way; arriving puts it exactly on the tile's middle. True when it has arrived. */
function walkOn(state           , dt        )          {
  const step = waitedStep(state, 'walk-to');
  const e = entityNamed(state, stageOf(state), step.entity);
  const dx = step.x + 0.5 - e.x;
  const dy = step.y + 0.5 - e.y;
  const left = trig.length(dx, dy);
  const reach = (step.speed ?? WALK_SPEED.default) * dt;
  if (left <= reach) {
    e.x = step.x + 0.5;
    e.y = step.y + 0.5;
    return true;
  }
  e.facing = trig.atan2(dy, dx);
  e.x += (dx / left) * reach;
  e.y += (dy / left) * reach;
  return false;
}

/** One step of a `fade`: the picture closes the share of the distance that `dt` is of the time left, so it is linear and lands exactly on its target. True when it is done. */
function fadeOn(state           , dt        )          {
  const step = waitedStep(state, 'fade');
  const target = step.to === 'black' ? 1 : 0;
  const runner = state.progress.runner;
  const left = runner.timer - dt;
  if (left <= 0) {
    setFade(state, target);
    return true;
  }
  const level = fadeOf(state);
  setFade(state, level + (target - level) * (dt / runner.timer));
  runner.timer = left;
  return false;
}

/** Run queued scripts and the steps of the running one until something waits or nothing is left. */
function drive(state           )       {
  const runner = state.progress.runner;
  let starts = 0;
  for (;;) {
    if (runner.script === null) {
      const next = runner.queue.shift();
      if (next === undefined) return;
      if (++starts > MAX_STARTS) note(state, `started more than ${MAX_STARTS} scripts in one step; two events are setting each other off, at`, `'${next}'`);
      Object.assign(runner, { script: next, pc: 0, waiting: null, timer: 0 });
    }
    const def = state.story.scripts[runner.script ];
    if (!def) return note(state, 'there is no script', `'${runner.script}'`);
    while (runner.waiting === null) {
      if (runner.pc >= def.steps.length) break;
      const outcome = exec(state, def.steps[runner.pc] );
      if (outcome === 'end') {
        runner.pc = def.steps.length;
        break;
      }
      if (outcome === 'next') runner.pc++;
    }
    if (runner.waiting !== null) return;
    Object.assign(runner, { script: null, pc: 0 });
  }
}

/** Mark every task whose condition now holds as done; true when any was. */
function completeTasks(state           )          {
  let any = false;
  for (const task of state.story.tasks) {
    if (state.progress.done.includes(task.id) || !holds(state, task.when, task.map ?? undefined)) continue;
    state.progress.done.push(task.id);
    state.events.push({ type: 'task-completed', id: task.id, name: task.name, region: task.region });
    if (task.done) state.progress.runner.queue.push(task.done);
    noteFlag(state, `task:${task.id}`);
    any = true;
  }
  return any;
}

/**
 * Advance the scripts by one step of `dt` seconds: a `confirm` ends a wait for the box or a
 * battle, time ends a `wait`, then queued scripts run until one waits. Tasks are checked after.
 */
export function runScripts(state           , intent                                     , dt        )       {
  const runner = state.progress.runner;
  if (runner.script !== null) {
    if ((runner.waiting === 'say' || runner.waiting === 'battle') && intent?.confirm) Object.assign(runner, { waiting: null, pc: runner.pc + 1 });
    else if (runner.waiting === 'time') {
      runner.timer -= dt;
      if (runner.timer <= 0) Object.assign(runner, { waiting: null, timer: 0, pc: runner.pc + 1 });
    } else if (runner.waiting === 'walk') {
      if (walkOn(state, dt)) Object.assign(runner, { waiting: null, pc: runner.pc + 1 });
    } else if (runner.waiting === 'fade') {
      if (fadeOn(state, dt)) Object.assign(runner, { waiting: null, timer: 0, pc: runner.pc + 1 });
    }
  }
  for (let round = 0; round < MAX_STARTS; round++) {
    drive(state);
    if (!completeTasks(state)) return;
  }
  note(state, `finished tasks for more than ${MAX_STARTS} rounds in one step`);
}

/** Queue the scripts that begin with the game and run them as far as they go. Called once, when a game is created. */
export function startScripts(state           )       {
  for (const id of state.story.start) enqueue(state, id);
  runScripts(state, undefined, 0);
}

/** After loading a game that was waiting, ask again for what it was waiting on, so the presentation can show it. */
export function reannounce(state           )       {
  const { runner } = state.progress;
  if (runner.script === null || runner.waiting === null || runner.waiting === 'time') return;
  const step = state.story.scripts[runner.script]?.steps[runner.pc];
  if (step?.do === 'say') state.events.push({ type: 'dialogue-requested', speaker: step.speaker ?? null, pages: [...step.pages], ...keyOf(state) });
  else if (step?.do === 'battle') state.events.push({ type: 'battle-requested', opponent: { species: step.opponent.species, level: step.opponent.level } });
}

// ---- Saving, loading, digesting ----------------------------------------------------

/** What a save keeps of the story. */
                             
                                                   
                                                       
                                   
                                                                                                                                                                        
 

export function saveStory(progress          )             {
  const { runner } = progress;
  return {
    flags: { ...progress.flags },
    inventory: { ...progress.inventory },
    done: [...progress.done],
    runner: { script: runner.script, pc: runner.pc, waiting: runner.waiting, timer: runner.timer, queue: [...runner.queue] },
  };
}

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v         )              => Number.isInteger(v);
const WAITING                     = ['say', 'battle', 'time', 'walk', 'fade', null];

/** Rebuild progress from a saved story, adding a reason to `why` for everything that does not fit this story. A save without one is a game that has not begun. */
export function loadStory(data         , story       , why          )           {
  const progress           = { flags: Object.fromEntries(Object.entries(story.flags).map(([n, f]) => [n, f.initial])), inventory: {}, done: [], hidden: [], runner: idleRunner() };
  if (data === undefined) return progress;
  if (!isObject(data)) {
    why.push('story must be an object');
    return progress;
  }
  if (isObject(data.flags)) {
    for (const [name, v] of Object.entries(data.flags)) {
      if (!Object.hasOwn(story.flags, name)) why.push(`story.flags names '${name}', which this project does not declare`);
      else if (!isInt(v) || (story.flags[name] .kind === 'flag' && v !== 0 && v !== 1)) why.push(`story.flags.${name} must be ${story.flags[name] .kind === 'flag' ? '0 or 1' : 'a whole number'}`);
      else progress.flags[name] = v;
    }
  } else why.push('story.flags must be an object');
  if (isObject(data.inventory)) {
    for (const [item, v] of Object.entries(data.inventory)) {
      if (!isInt(v) || v < 1) why.push(`story.inventory.${item} must be a whole number of at least 1`);
      else progress.inventory[item] = v;
    }
  } else why.push('story.inventory must be an object');
  if (Array.isArray(data.done)) {
    for (const id of data.done             ) {
      if (typeof id !== 'string' || !story.tasks.some(t => t.id === id)) why.push(`story.done names '${String(id)}', which is not a task of this project`);
      else if (!progress.done.includes(id)) progress.done.push(id);
    }
  } else why.push('story.done must be a list');
  const r = data.runner;
  if (!isObject(r)) why.push('story.runner must be an object');
  else {
    const known = (id         )               => typeof id === 'string' && Object.hasOwn(story.scripts, id);
    if (r.script !== null && !known(r.script)) why.push(`story.runner.script '${String(r.script)}' is not a script of this project`);
    else if (r.script !== null) {
      const steps = story.scripts[r.script          ] .steps.length;
      if (!isInt(r.pc) || (r.pc          ) < 0 || (r.pc          ) >= steps) why.push(`story.runner.pc must be a step of '${String(r.script)}', from 0 to ${steps - 1}`);
      else progress.runner.script = r.script          ;
      progress.runner.pc = isInt(r.pc) ? (r.pc          ) : 0;
    }
    if (!WAITING.includes(r.waiting)) why.push("story.runner.waiting must be 'say', 'battle', 'time', 'walk', 'fade' or null");
    else {
      progress.runner.waiting = r.waiting                  ;
      const staged = r.waiting === 'walk' ? 'walk-to' : r.waiting === 'fade' ? 'fade' : null;
      const there = typeof r.script === 'string' && isInt(r.pc) ? story.scripts[r.script]?.steps[r.pc          ]?.do : undefined;
      if (staged !== null && there !== staged) why.push(`story.runner waits on '${String(r.waiting)}' but is not on a '${staged}' step`);
    }
    if (typeof r.timer !== 'number' || !Number.isFinite(r.timer) || r.timer < 0) why.push('story.runner.timer must be a number of seconds, zero or more');
    else progress.runner.timer = r.timer;
    if (!Array.isArray(r.queue) || !r.queue.every(known)) why.push('story.runner.queue must list scripts of this project');
    else progress.runner.queue = [...(r.queue            )];
    if (progress.runner.script === null && progress.runner.waiting !== null) why.push('story.runner waits but runs no script');
  }
  return progress;
}

/**
 * A line that describes how the story differs from the start of the game, or '' when it does
 * not. The replay digest hashes it only when it is not empty, so a game whose story has not
 * begun digests as it did before stories existed.
 */
export function storyDigest(state           )         {
  const { progress, story } = state;
  const parts           = [];
  for (const name of Object.keys(progress.flags).sort()) if (progress.flags[name] !== (story.flags[name]?.initial ?? 0)) parts.push(`f:${name}=${progress.flags[name]}`);
  for (const item of Object.keys(progress.inventory).sort()) parts.push(`i:${item}=${progress.inventory[item]}`);
  for (const id of progress.done) parts.push(`t:${id}`);
  const pose = (e        )         => `${e.x},${e.y},${e.facing}`;
  for (const def of state.map.entities ?? []) {
    const live = state.entities.find(e => e.id === def.id);
    if (live && pose(live) !== pose(createEntity(def))) parts.push(`e:${def.id}=${pose(live)}`);
  }
  for (const e of progress.hidden) parts.push(`h:${e.id}=${pose(e)}`);
  const r = progress.runner;
  if (r.script !== null || r.queue.length > 0) parts.push(`r:${r.script}:${r.pc}:${r.waiting}:${r.timer}:${r.queue.join(',')}`);
  return parts.join(';');
}

