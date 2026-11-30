// Saving and loading a game as plain values. Where the bytes go (a file, local
// storage, a server) is somebody else's business: this module only turns a
// GameState into a versioned plain object and back again.

                                                     
import { DEFAULT_TUNING,                   } from '../reveal/reveal.js';
import { deedProblem,           } from '../world/deeds.js';
import { rosterProblems } from '../rules/party.js';
import { createEntities } from '../world/entities.js';
import {                        createField } from '../world/exploration.js';
                                                
import { battleKitOf, battleProblems } from './battles.js';
import { encounterSetup } from './encounters.js';
import { createWatch } from './events.js';
import { rulebookOf, rulesFor } from '../rules/ruleset.js';
import { createWorld, mapsOf } from './maps.js';
import { restOf, restProblems } from './rest.js';
import { loadStaging } from './staging.js';
import {                  loadStory, reannounce, saveStory, storyOf } from './script.js';
import { applyStart } from './start.js';
import { viewNamed,                                            } from './state.js';
import {                  adoptOtherMaps, currentMapOf, loadOtherMaps, mergedStory, saveWorld } from './worldsave.js';

export const SAVE_FORMAT = 1;

                                              
                          
                             
                         
                          
                                                                                                             
                                                                                                                                                                                                                                                                                         
                          
                        
                                         
                                                                                            
                                   
                                                                                                                   
                                                                                                                                                                           
                                                                                                                  
                                 
                                                                                                                                   
                                      
                                          
                                              
                                                                                                                               
                                        
                                                                                                                           
                                                                                                            
                                                                                                                                          
                               
                                                                                                                                                                  
                                                                                   
                                                                                                                                       
                              
                                                                                                                                                   
                         
 

/** A save that cannot be loaded, with every reason found. */
export class SaveError extends Error {
           reasons                   ;
  constructor(reasons                   ) {
    super(`This save cannot be loaded:\n` + reasons.map(r => `  ${r}`).join('\n'));
    this.name = 'SaveError';
    this.reasons = reasons;
  }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function toBase64(bytes            )         {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ;
    const b = i + 1 < bytes.length ? bytes[i + 1]  : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]  : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63]  + B64[(n >> 12) & 63] ;
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63]  : '=';
    out += i + 2 < bytes.length ? B64[n & 63]  : '=';
  }
  return out;
}

/** Returns null when the text is not well-formed base64. */
function fromBase64(text        )                    {
  if (text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    let n = 0;
    for (let j = 0; j < 4; j++) {
      const ch = text[i + j] ;
      n = (n << 6) | (ch === '=' ? 0 : B64.indexOf(ch));
    }
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** Pack the field to one byte per tile. Rounding keeps the error within 1/510. */
const packField = (field                  )             => {
  const bytes = new Uint8Array(field.values.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.min(1, Math.max(0, field.values[i] )) * 255 + 1e-6);
  return bytes;
};

export function saveGame(state           , project                     )           {
  const { map, player } = state;
  return {
    format: SAVE_FORMAT,
    projectId: project.id,
    width: map.width,
    height: map.height,
    player: { x: player.x, y: player.y, angle: player.angle, ...(player.walk === undefined ? {} : { walk: player.walk }), ...(player.stepTo ? { stepTo: { ...player.stepTo } } : {}), ...(player.walkCtl ? { walkCtl: { ...player.walkCtl } } : {}) },
    view: state.view,
    time: state.time,
    litBeacons: [...state.litBeacons].sort((a, b) => a - b),
    ...(state.deeds.length > 0 ? { deeds: state.deeds.map(d => ({ ...d })) } : {}),
    entities: [
      ...state.entities.map(e => ({ id: e.id, x: e.x, y: e.y, facing: e.facing, ...(e.open === true ? { open: true          } : {}) })),
      ...state.progress.hidden.map(e => ({ id: e.id, x: e.x, y: e.y, facing: e.facing, hidden: true })),
    ],
    ...(state.encounters.tables.length > 0 || state.encounters.rng !== state.encounters.seed ? { encounterRng: state.encounters.rng } : {}),
    ...(state.battle === null ? {} : { battle: structuredClone(state.battle) }),
    ...(state.staging === undefined ? {} : { staging: structuredClone(state.staging) }),
    ...(state.difficulty === undefined ? {} : { difficulty: state.difficulty }),
    ...(state.rest === undefined ? {} : { rest: restOf(state.rest) }),
    party: state.party,
    storage: state.storage,
    knowledge: state.knowledge,
    story: saveStory(state.progress),
    field: toBase64(packField(state.field)),
    ...saveWorld(state),
  };
}

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v         )              => typeof v === 'number' && Number.isFinite(v);

/**
 * Rebuild a game from a save. `map` is the world the project generates; the
 * save never carries the map, only what the player changed. Throws a SaveError
 * naming every reason the save does not fit.
 */
export function loadGame(data         , project                                                               , given          , tuning               = DEFAULT_TUNING)            {
  if (!isObject(data)) throw new SaveError(['the save is not an object']);
  const why           = [];
  // The save's own fields describe the map it was made on; `given` is any map of the game.
  const map = currentMapOf(data, given, why);
  if (data.format !== SAVE_FORMAT) why.push(`the save has format ${String(data.format)}, but this game reads format ${SAVE_FORMAT}`);
  if (data.projectId !== project.id) why.push(`the save was made for project '${String(data.projectId)}', but this is project '${project.id}'`);
  if (data.width !== map.width || data.height !== map.height) {
    why.push(`the save is for a world of ${String(data.width)} by ${String(data.height)} tiles, but this world is ${map.width} by ${map.height}`);
  }
  if (why.length > 0) throw new SaveError(why);

  const cells = map.width * map.height;
  const p = data.player;
  if (!isObject(p) || !isNum(p.x) || !isNum(p.y) || !isNum(p.angle)) why.push('player must have numeric x, y and angle');
  else if (p.x < 0 || p.y < 0 || p.x >= map.width || p.y >= map.height) why.push('the player is outside the world');
  if (viewNamed(data.view) === null) why.push(`view '${String(data.view)}' is not a known view`);
  if (!isNum(data.time) || data.time < 0) why.push('time must be a number of seconds, zero or more');
  const beacons = data.litBeacons;
  if (!Array.isArray(beacons) || beacons.some(b => !Number.isInteger(b) || (b          ) < 0 || (b          ) >= cells)) {
    why.push('litBeacons must list cell indices inside the world');
  }
  const deeds         = [];
  if (data.deeds !== undefined) {
    if (!Array.isArray(data.deeds)) why.push('deeds must be a list');
    else {
      const saved            = data.deeds;
      saved.forEach((d, i) => {
        const problem = deedProblem(d, map.regionTable.length, name => mapsOf(map).find(m => m.name === name)?.map.regionTable.length);
        if (problem) why.push(`deeds[${i}] ${problem}`);
        else deeds.push({ ...(d        ) });
      });
    }
  }
  const entities = createEntities(map.entities);
  const hiding           = [];
  if (data.entities !== undefined) {
    if (!Array.isArray(data.entities)) why.push('entities must be a list');
    else {
      const saved            = data.entities;
      saved.forEach((s, i) => {
        if (!isObject(s) || typeof s.id !== 'string' || !isNum(s.x) || !isNum(s.y) || !isNum(s.facing)) return void why.push(`entities[${i}] must have an id and numeric x, y and facing`);
        const live = entities.find(e => e.id === s.id);
        if (!live) return void why.push(`entities[${i}] names '${s.id}', which this world does not have`);
        if (s.x < 0 || s.y < 0 || s.x >= map.width || s.y >= map.height) return void why.push(`entities[${i}] is outside the world`);
        Object.assign(live, { x: s.x, y: s.y, facing: s.facing });
        if (s.open === true && live.opens === true) Object.assign(live, { open: true, swing: 1 }); // a door left open stands open
        if (s.hidden === true) hiding.push(s.id);
      });
    }
  }
  if (data.encounterRng !== undefined && !(isNum(data.encounterRng) && Number.isInteger(data.encounterRng) && data.encounterRng >= 0 && data.encounterRng < 2 ** 32)) why.push('encounterRng must be a whole number from 0 to 4294967295');
  const staging = loadStaging(data.staging, map.width, map.height, why);
  const rulebook = rulebookOf(project);
  let difficulty                    ;
  if (data.difficulty !== undefined) {
    if (typeof data.difficulty === 'string' && rulebook.presets.some(p => p.id === data.difficulty)) difficulty = data.difficulty;
    else why.push(`difficulty '${String(data.difficulty)}' is not one of this game's difficulties`);
  }
  const rules = rulesFor(rulebook, difficulty);
  why.push(...rosterProblems(data, rules.partySize));
  if (data.rest !== undefined) why.push(...restProblems(data.rest, Object.fromEntries(mapsOf(map).map(m => [m.name, m.map]))));
  const whole = project                    ;
  const kit = whole.species !== undefined && whole.moves !== undefined ? battleKitOf(whole           , rules) : null;
  if (data.battle !== undefined) why.push(...battleProblems(data.battle, kit));
  const story = mergedStory(map, storyOf(map));
  const progress = loadStory(data.story, story, why);
  const bytes = typeof data.field === 'string' ? fromBase64(data.field) : null;
  if (bytes === null) why.push('field is not valid base64');
  else if (bytes.length !== cells) why.push(`field holds ${bytes.length} tiles, but the world has ${cells}`);
  const others = loadOtherMaps(data, map, tuning, why);
  if (why.length > 0) throw new SaveError(why);

  const field = createField(map.width, map.height);
  for (let i = 0; i < cells; i++) field.values[i] = bytes [i]  / 255;
  const setup = encounterSetup(project);
  for (const id of hiding) progress.hidden.push(...entities.splice(entities.findIndex(e => e.id === id), 1));
  const pl = p                                                                                                ;
  const player         = { x: pl.x, y: pl.y, angle: pl.angle, ...(isNum(pl.walk) && pl.walk >= 0 ? { walk: pl.walk } : {}), ...walkMemory(pl.stepTo, pl.walkCtl) };
  const litBeacons = new Set(beacons            );
  const watch = createWatch(map, player, field, tuning);
  const state            = {
    map,
    field,
    player,
    view: data.view            ,
    time: data.time          ,
    litBeacons,
    deeds,
    entities,
    events: [],
    watch,
    tuning,
    rules,
    rulebook,
    ...(difficulty === undefined ? {} : { difficulty }),
    ...(staging === undefined ? {} : { staging }),
    encounters: { ...setup, rng: typeof data.encounterRng === 'number' ? data.encounterRng : setup.seed },
    party: (data.party ?? [])                      ,
    storage: (data.storage ?? [])                        ,
    knowledge: (data.knowledge ?? {})                          ,
    story,
    progress,
    world: createWorld(map, story, { field, entities, watch, litBeacons }, tuning),
    battle: data.battle === undefined ? null : (structuredClone(data.battle)                       ),
    battleData: kit,
    ...(data.rest === undefined ? {} : { rest: restOf(data.rest                                         ) }),
  };
  adoptOtherMaps(state, others);
  // A game saved while a script waited on the box asks for it again, so the presentation can show it.
  reannounce(state);
  // A save from before creatures were carried begins with what the project starts with.
  if ((data                       ).party === undefined && whole.species !== undefined && whole.moves !== undefined) applyStart(state, project           );
  return state;
}

/** The top-down walk's target and held keys, kept only when well formed; a missing or bad one means the player is at rest. */
function walkMemory(stepTo         , ctl         )                                     {
  const out                                     = {};
  if (isObject(stepTo) && isNum(stepTo.x) && isNum(stepTo.y)) out.stepTo = { x: stepTo.x, y: stepTo.y };
  if (isObject(ctl) && isNum(ctl.x) && isNum(ctl.y) && isNum(ctl.wait) && ctl.wait >= 0) out.walkCtl = { x: ctl.x, y: ctl.y, wait: ctl.wait, pick: isNum(ctl.pick) ? ctl.pick : 0 };
  return out;
}
