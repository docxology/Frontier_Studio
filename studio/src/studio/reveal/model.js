// The regions and reveal workshop's model: every edit to a region (name, hue, opening order,
// mist tint, sky) and to the reveal tuning as commands on the shared stack, the curves the
// plot draws, the neighbouring-region hue warnings, and the game state the scrubber draws.
// Headless on purpose (no browser globals), so tests drive it in Node. A refused edit throws
// one sentence and changes nothing.

import {          } from '../../core/color.js';
import {                                    MAX_BANDS, MAX_MIST_TINT, ORDER_MODES, regionPaletteProblems } from '../../core/palette.js';
import { createFrame,            } from '../../render/frame.js';
import { drawChase } from '../../render/chase.js';
import { drawFirstPerson } from '../../render/firstperson.js';
import { drawTopDown } from '../../render/topdown.js';
import { DEFAULT_TUNING, REVEAL_STAGES,                    checkTuning, reveal } from '../../reveal/reveal.js';
                                                    
import {                                              commandsFor, getAt, setValueCommand, updateAt } from '../commands.js';
                                                

const isRecord = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);

// ---- regions ----

/** Where a region is stored: a generated world's own list, or one map file's list. */
                       
                                                      
                                                                           

                            
                    
                        
 

/** A region as the editor reads it. The project may be invalid, so only the shape is promised. */
                            
                          
                                                                                                                 
                       
                                                                     
                          
                        
                       
                               
                             
                           
                                                  
                               
 

export const regionKey = (ref           )         => (ref.kind === 'world' ? `world.regions[${ref.index}]` : `maps/${ref.map}.json#regions[${ref.index}]`);

const rgbOf = (v         )                  =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number') ? [v[0]          , v[1]          , v[2]          ] : undefined;

function rowOf(ref           , source        , r         )                   {
  if (!isRecord(r)) return null;
  const top = isRecord(r.sky) ? rgbOf(r.sky.top) : undefined;
  const horizon = isRecord(r.sky) ? rgbOf(r.sky.horizon) : undefined;
  return {
    ref,
    key: regionKey(ref),
    source,
    name: typeof r.name === 'string' ? r.name : '',
    hue: typeof r.hue === 'number' ? r.hue : 0,
    ...(isRecord(r.order) ? { order: r.order                           } : {}),
    ...(isRecord(r.mist) ? { mist: r.mist                          } : {}),
    ...(top && horizon ? { sky: { top, horizon } } : {}),
    skyAllowed: ref.kind === 'map',
  };
}

/** Every region of the project: a generated world's list, or each listed map file's list in the world's order. */
export function readRegions(value         , maps                                   )              {
  if (!isRecord(value) || !isRecord(value.world)) return [];
  const world = value.world;
  const out              = [];
  if (Array.isArray(world.regions)) {
    world.regions.forEach((r, index) => {
      const row = rowOf({ kind: 'world', index }, 'world', r);
      if (row) out.push(row);
    });
  } else if (Array.isArray(world.maps)) {
    for (const map of world.maps) {
      const file = typeof map === 'string' ? maps[map] : undefined;
      if (typeof map !== 'string' || !isRecord(file) || !Array.isArray(file.regions)) continue;
      file.regions.forEach((r, index) => {
        const row = rowOf({ kind: 'map', map, index }, map, r);
        if (row) out.push(row);
      });
    }
  }
  return out;
}

/** True when the project's regions live in map files (so adding or removing one would break the region layer). */
export const regionsAreAuthored = (value         )          => isRecord(value) && isRecord(value.world) && Array.isArray(value.world.maps);

export const REGION_COUNT_NOTE = 'Regions cannot be added or removed here: the map\'s region layer refers to them by position. Rename and recolour them, or add one in the Map workshop.';

/** The path of the region list a ref lives in, and what command target holds it. */
function place(ref           )                                                    {
  return ref.kind === 'world'
    ? { target: undefined, path: ['world', 'regions', ref.index] }
    : { target: { map: ref.map }, path: ['regions', ref.index] };
}

function existing(store              , ref           )            {
  const row = readRegions(store.value, store.maps).find((r) => r.key === regionKey(ref));
  if (!row) throw new Error(`There is no region at ${regionKey(ref)}.`);
  return row;
}

/**
 * Set or clear one key. Unlike `setValueCommand`, a cleared key is removed, not left as undefined,
 * and undo puts back exactly what was there (the key, or its absence).
 */
export function keyCommand(label        , path      , next         , target                )          {
  if (next !== undefined) return setValueCommand(label, path, next, target);
  const parent = path.slice(0, -1);
  const key = String(path[path.length - 1]);
  let before                                               = { had: false, value: undefined, at: -1 };
  return {
    label,
    ...(target ? { target } : {}),
    apply(current) {
      let had = false;
      let value         ;
      let at = -1;
      try {
        value = getAt(current, path);
        had = true;
        at = Object.keys(getAt(current, parent)          ).indexOf(key);
      } catch {
        // A key that is not there is already cleared; undo will leave it absent.
        had = false;
      }
      before = { had, value, at };
      return had ? updateAt(current, path, undefined, true) : current;
    },
    revert(current) {
      if (!before.had) return current;
      // Put the key back where it was, so the file reads the same as before.
      const entries = Object.entries(getAt(current, parent)                           );
      entries.splice(before.at, 0, [key, before.value]);
      return updateAt(current, parent, Object.fromEntries(entries));
    },
  };
}

const run = (store              , command         )       => commandsFor(store).run(command);

/**
 * Rename a region. Tasks name their region by its name, so the tasks that named the old one follow it
 * (unless another region still carries the old name), all as one undo step.
 */
export function setRegionName(store              , ref           , name        )       {
  const row = existing(store, ref);
  const trimmed = name.trim();
  if (trimmed === '') throw new Error('A region needs a name.');
  if (trimmed === row.name) return;
  const at = place(ref);
  const followers           = [];
  const stillNamed = readRegions(store.value, store.maps).some((r) => r.key !== row.key && r.name === row.name);
  if (!stillNamed && isRecord(store.value) && Array.isArray(store.value.tasks)) {
    store.value.tasks.forEach((t, i) => { if (isRecord(t) && t.region === row.name) followers.push(i); });
  }
  commandsFor(store).group(`Rename region ${row.name} to ${trimmed}`, () => {
    run(store, setValueCommand(`Rename region ${row.name} to ${trimmed}`, [...at.path, 'name'], trimmed, at.target));
    for (const i of followers) run(store, setValueCommand(`Follow the rename in task ${i + 1}`, ['tasks', i, 'region'], trimmed));
  });
}

export function setRegionHue(store              , ref           , hue        )       {
  const row = existing(store, ref);
  if (typeof hue !== 'number' || !Number.isFinite(hue) || hue < 0 || hue >= 360) throw new Error('A hue is a number of degrees from 0 up to, but not including, 360.');
  const at = place(ref);
  run(store, setValueCommand(`Set the hue of ${row.name} to ${Math.round(hue)}`, [...at.path, 'hue'], hue, at.target));
}

function refuse(problems                                              )       {
  const first = problems[0];
  if (first) throw new Error(`${first.path}: ${first.message}.`);
}

/** Set the order in which other hues open around the signature, or clear it (`undefined`) for both ways. */
export function setRegionOrder(store              , ref           , order                         )       {
  const row = existing(store, ref);
  if (order !== undefined) {
    if (!isRecord(order) || !ORDER_MODES.includes(order.mode)) throw new Error(`The order mode is one of ${ORDER_MODES.join(', ')}.`);
    refuse(regionPaletteProblems({ order }, 'order'));
  }
  const at = place(ref);
  run(store, keyCommand(`Set the opening order of ${row.name}`, [...at.path, 'order'], order, at.target));
}

/** Set the mist tint of a region, or clear it. */
export function setRegionMist(store              , ref           , mist                        )       {
  const row = existing(store, ref);
  if (mist !== undefined) refuse(regionPaletteProblems({ mist }, 'mist'));
  const at = place(ref);
  run(store, keyCommand(`Set the mist tint of ${row.name}`, [...at.path, 'mist'], mist, at.target));
}

/** Set the first-person sky of a region in a map file, or clear it for the default gradient. */
export function setRegionSky(store              , ref           , sky                       )       {
  const row = existing(store, ref);
  if (ref.kind !== 'map') throw new Error('Only a region of a map file has a sky; a generated world uses the default gradient.');
  if (sky !== undefined) {
    for (const key of ['top', 'horizon']         ) {
      const c = sky[key];
      if (!Array.isArray(c) || c.length !== 3 || !c.every((n) => typeof n === 'number' && n >= 0 && n <= 1)) {
        throw new Error(`The sky ${key} is three numbers from 0 to 1 (red, green, blue).`);
      }
    }
  }
  const at = place(ref);
  run(store, keyCommand(`Set the sky of ${row.name}`, [...at.path, 'sky'], sky && { top: [...sky.top], horizon: [...sky.horizon] }, at.target));
}

/** `#rrggbb` for a colour of three numbers in [0, 1]. */
export function rgbToHex(c     )         {
  return `#${c.map((n) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** The colour of `#rrggbb`. Throws a sentence for any other text. */
export function hexToRgb(hex        )      {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`'${hex}' is not a colour like #3a7f54.`);
  return [parseInt(m[1] , 16) / 255, parseInt(m[2] , 16) / 255, parseInt(m[3] , 16) / 255];
}

export { MAX_BANDS, MAX_MIST_TINT, ORDER_MODES };

// ---- neighbouring hues ----

/** Regions whose hues are closer than this (degrees) and that touch are flagged: they read as one place. */
export const MIN_HUE_SEPARATION = 30;

                             
                     
                     
                                     
                          
                                                                  
                           
                          
 

export const hueSeparation = (a        , b        )         => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};

/**
 * Which regions touch (sharing a tile edge) and how far apart their signature hues are.
 * `ids` is the region id per cell, row-major; `hues` the signature hue of each id. Closest first.
 */
export function neighbourSeparation(width        , height        , ids                   , hues                   )               {
  const shared = new Map                ();
  const note = (p        , q        ) => {
    if (p === q) return;
    const key = p < q ? `${p},${q}` : `${q},${p}`;
    shared.set(key, (shared.get(key) ?? 0) + 1);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const here = ids[y * width + x] ;
      if (x + 1 < width) note(here, ids[y * width + x + 1] );
      if (y + 1 < height) note(here, ids[(y + 1) * width + x] );
    }
  }
  const out               = [];
  for (const [key, count] of shared) {
    const [a, b] = key.split(',').map(Number)                    ;
    if (hues[a] === undefined || hues[b] === undefined) continue;
    const degrees = hueSeparation(hues[a] , hues[b] );
    out.push({ a, b, shared: count, degrees, close: degrees < MIN_HUE_SEPARATION });
  }
  return out.sort((p, q) => p.degrees - q.degrees || p.a - q.a || p.b - q.b);
}

/** One sentence per pair of touching regions whose hues are too close. */
export function neighbourWarnings(neighbours                       , names                   )           {
  return neighbours.filter((n) => n.close).map((n) =>
    `${names[n.a] ?? `Region ${n.a}`} and ${names[n.b] ?? `Region ${n.b}`} touch along ${n.shared} tile edge${n.shared === 1 ? '' : 's'} and their hues are only ${Math.round(n.degrees)} degrees apart (under ${MIN_HUE_SEPARATION}); the border will be hard to see.`);
}

// ---- the tuning ----

/** The numbers of a tuning, as a dotted key: `stages.sketch`, `texels.from`, `sightCapOffset`. */
export const TUNING_KEYS = [
  'stages.sketch', 'stages.mono', 'stages.spectrum', 'stages.metallic',
  'texels.from', 'texels.to', 'mist.from', 'mist.to', 'saturation.from', 'saturation.to', 'hue.from', 'hue.to', 'metallic.from', 'metallic.to',
  'sightCapOffset',
]         ;
                                                     

export const TUNING_LABELS                                      = {
  'stages.sketch': 'Sketch starts at', 'stages.mono': 'Mono starts at', 'stages.spectrum': 'Spectrum starts at', 'stages.metallic': 'Metallic starts at',
  'texels.from': 'Detail begins', 'texels.to': 'Detail is full', 'mist.from': 'Air begins to clear', 'mist.to': 'Air is clear',
  'saturation.from': 'Colour begins', 'saturation.to': 'Colour is full', 'hue.from': 'Hues begin to open', 'hue.to': 'Whole wheel open',
  'metallic.from': 'Sheen begins', 'metallic.to': 'Sheen is full', sightCapOffset: 'Sight cap below Spectrum',
};

export const isTuningKey = (s        )                 => (TUNING_KEYS                     ).includes(s);

/** The tuning a project plays with: its own `reveal`, or the defaults when it has none or the object is not a tuning. */
export function readTuning(value         )               {
  if (isRecord(value) && isRecord(value.reveal)) return structuredClone(value.reveal)                           ;
  return structuredClone(DEFAULT_TUNING);
}

export const hasOwnTuning = (value         )          => isRecord(value) && value.reveal !== undefined;

export function tuningNumber(tuning              , key           )         {
  const [group, field] = key.split('.')                                ;
  const v = field === undefined ? (tuning                                      )[group] : ((tuning                                                      )[group])?.[field];
  return typeof v === 'number' ? v : NaN;
}

/** A copy of `tuning` with `changes` applied. */
export function withTuning(tuning              , changes                                    )               {
  const next = structuredClone(tuning)                                  ;
  for (const [key, n] of Object.entries(changes)                         ) {
    const [group, field] = key.split('.')                                ;
    if (field === undefined) next[group] = n;
    else next[group][field] = n;
  }
  return next                           ;
}

/** The sentences a tuning breaks, one per invariant; empty when it is safe to save. */
export function tuningProblems(tuning              )           {
  const out = checkTuning(tuning);
  if (out.length === 0 && !(tuning.sightCapOffset <= 1)) out.push('Invariant "sight stops at or below the Spectrum start": the sight cap offset is a number from 0 to 1.');
  return out;
}

/** What a draft edit would do, without saving it: the tuning it makes and the invariants it breaks. */
export function previewTuning(value         , changes                                    )                                               {
  for (const [key, n] of Object.entries(changes)) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return { tuning: readTuning(value), problems: [`${TUNING_LABELS[key             ] ?? key} needs a number.`] };
  }
  const tuning = withTuning(readTuning(value), changes);
  return { tuning, problems: tuningProblems(tuning) };
}

/**
 * Set tuning numbers as one undo step. The first edit writes the whole tuning into the project; one that
 * would break an invariant is refused with the sentence naming it, and nothing changes.
 */
export function setTuningNumbers(store              , changes                                    )       {
  if (!isRecord(store.value)) throw new Error('The open project is not an object, so it has no reveal to tune.');
  const { tuning, problems } = previewTuning(store.value, changes);
  if (problems.length > 0) throw new Error(problems.join(' '));
  const before = readTuning(store.value);
  if (hasOwnTuning(store.value) && JSON.stringify(before) === JSON.stringify(tuning)) return;
  const names = Object.keys(changes).map((k) => TUNING_LABELS[k             ] ?? k);
  run(store, setValueCommand(`Tune the reveal: ${names.join(', ')}`, ['reveal'], tuning));
}

export function setTuningNumber(store              , key           , n        )       {
  if (!isTuningKey(key)) throw new Error(`'${String(key)}' is not a number of the reveal tuning.`);
  setTuningNumbers(store, { [key]: n });
}

/** Remove the project's own tuning so it plays with the defaults. Undo puts the tuning back. */
export function resetTuning(store              )       {
  if (!hasOwnTuning(store.value)) throw new Error('This project already uses the default reveal.');
  run(store, keyCommand('Reset the reveal to defaults', ['reveal'], undefined));
}

// ---- the plot ----

                         
                                           
                                
                                     
                                   
                                         
                                      
                                       
                                                                   
                                                                                                    
 

export const CURVE_SAMPLES = 101;
export const CURVE_NAMES = ['texels', 'mist', 'saturation', 'hueSpan', 'metallic']         ;
                                                     

/** The five parameters of `reveal(e, tuning)` against e, each scaled to 0..1 (texels on their log scale, 2 to 16), and the stage bands. */
export function revealCurves(tuning              )         {
  const e           = [];
  const out                              = { texels: [], mist: [], saturation: [], hueSpan: [], metallic: [] };
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const x = i / (CURVE_SAMPLES - 1);
    const p = reveal(x, tuning);
    e.push(x);
    out.texels.push((Math.log2(p.texels) - 1) / 3);
    out.mist.push(p.mist);
    out.saturation.push(p.saturation);
    out.hueSpan.push(p.hueSpan / 360);
    out.metallic.push(p.metallic);
  }
  const starts = REVEAL_STAGES.map((s) => (s.name === 'unseen' ? 0 : tuning.stages[s.name]));
  const stages = REVEAL_STAGES.map((s, i) => ({ name: s.name          , from: starts[i] , to: i + 1 < starts.length ? starts[i + 1]  : 1 }));
  return { e, ...out, stages };
}

// ---- the scrubber ----

/** A throwaway copy of a game whose every tile is explored to `e`. The original is not touched. */
export function stateAtExploration(state           , e        )            {
  if (typeof e !== 'number' || !Number.isFinite(e) || e < 0 || e > 1) throw new Error('Exploration is a number from 0 to 1.');
  const values = new Float32Array(state.field.values.length).fill(e);
  return { ...state, field: { ...state.field, values, sightCache: null } };
}

export const TOPDOWN_SIZE = { width: 240, height: 160 }         ;
export const CHASE_SIZE = { width: 320, height: 200 }         ;
export const FIRSTPERSON_SIZE = { width: 320, height: 200 }         ;

/** All three views (Triple View, docs/TRIPLE_VIEW.md) of `state` with every tile explored to `e`, drawn into fresh frames. */
export function drawBoth(state           , e        )                                                       {
  const at = stateAtExploration(state, e);
  const topdown = createFrame(TOPDOWN_SIZE.width, TOPDOWN_SIZE.height);
  const chase = createFrame(CHASE_SIZE.width, CHASE_SIZE.height);
  const firstperson = createFrame(FIRSTPERSON_SIZE.width, FIRSTPERSON_SIZE.height);
  drawTopDown(at, topdown);
  drawChase(at, chase);
  drawFirstPerson(at, firstperson);
  return { topdown, chase, firstperson };
}

/** The largest difference between colour channels over a frame's pixels: 0 means every pixel is gray. */
export function frameChroma(frame       )         {
  let max = 0;
  for (let i = 0; i < frame.data.length; i += 4) {
    const r = frame.data[i] , g = frame.data[i + 1] , b = frame.data[i + 2] ;
    max = Math.max(max, Math.max(r, g, b) - Math.min(r, g, b));
  }
  return max;
}

// ---- focus ----

                   
                                                        
                                                                                  

/**
 * What a validation path points at: `reveal` or `reveal.stages.sketch` (the tuning),
 * `world.regions[1].hue` (a generated world's region), `maps/<name>.json#regions[0].hue` (a map file's region).
 */
export function parseFocus(focus                    )               {
  if (focus === undefined) return null;
  const tuning = /^reveal(?:\.(.+))?$/.exec(focus);
  if (tuning) return { target: 'reveal', rest: tuning[1] ?? '' };
  const world = /^world\.regions\[(\d+)\](?:\.(.+))?$/.exec(focus);
  if (world) return { target: 'region', ref: { kind: 'world', index: Number(world[1]) }, rest: world[2] ?? '' };
  const map = /^maps\/([^#]+)\.json#regions\[(\d+)\](?:\.(.+))?$/.exec(focus);
  if (map) return { target: 'region', ref: { kind: 'map', map: map[1] , index: Number(map[2]) }, rest: map[3] ?? '' };
  return null;
}
