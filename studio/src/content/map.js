// The map file: one authored map as plain JSON, games/<id>/maps/<name>.json.
// docs/PROJECT_FORMAT.md describes it. This module holds its types, its validation
// (every problem, with a path into the file) and the run-length coding of its rows.
// Turning a decoded map into a runnable world is src/world/authored.ts.

import {                       checkChallenger } from './challenger.js';
import { checkEntityScript } from './script.js';
import {               checkWarpShapes } from './warps.js';
import {                   regionMusicProblems } from '../core/music.js';
import {                                    regionPaletteProblems } from '../core/palette.js';

export const MAP_FORMAT = 1;

/** The layers every map file carries, in file order. */
export const LAYER_NAMES = ['ground', 'objects', 'collision', 'regions', 'encounters']         ;
                                                     

/** An objects-layer value meaning no object stands on the cell. */
export const NO_OBJECT = 255;

/** A collision-layer value: the tile kind decides, or the cell is forced blocked or open. */
export const COLLISION = { byTile: 0, blocked: 1, open: 2 }         ;

/** The most a map file may give: a wall height in quarter tiles and a ground level. The world layer's `HEIGHTS` (src/world/heights.ts) holds the same numbers; tests/heights.test.ts keeps them equal, since content may not import world. */
export const HEIGHT_LIMITS = { maxWall: 40, maxLevel: 8 }         ;

/** The optional heights of a map: run-length rows like a layer. `walls` is wall height in quarter tiles (0 follows the tile kind); `ground` is the ground level in steps of half a tile. Either may be left out. */
                             
                                     
                                      
 

                            
                        
                                            
                       
                                                                                                                                                                     
                                                                                          
                                                                        
                               
                                                         
                             
                                                                                                                  
                               
 

/** A thing standing on the map. Optional parts are described in docs/PROJECT_FORMAT.md. */
                            
                                                                      
                      
                                                                                              
                        
                               
                     
                     
                                                        
                            
                           
                                                
                                                                                                                     
                           
                                                                                                                                                                                                                                         
                            
                                                                                                                                                                           
                                        
 

/** The stored form. Each layer is one run-length string per row, top row first. */
                          
                          
                                                              
                        
                         
                          
                                            
                           
                                                                                   
                                                                             
                                                 
                                         
                                                                  
                                                                                           
                                           
                                                                                                                           
                                      
                                                                                                                                                                
                                
 

/** A map file decoded to one byte per cell, row-major. */
                             
                        
                         
                          
                           
                                                                             
                                         
                              
                               
                                 
                                 
                                  
                                         
                                           
                                         
                                      
                                                                                
                                    
                                                                
                                     
 

                             
                        
                           
 

export class MapError extends Error {
           problems                       ;
  constructor(problems                       ) {
    super(`The map file has ${problems.length} problem(s):\n` + problems.map(p => `  ${p.path || '(root)'}: ${p.message}`).join('\n'));
    this.name = 'MapError';
    this.problems = problems;
  }
}

// ---- Rows -------------------------------------------------------------------

/** One row as runs: `7` is one cell of value 7, `7x12` is twelve. Runs are separated by spaces. */
export function encodeRow(values                   )         {
  const runs           = [];
  for (let i = 0; i < values.length; ) {
    let j = i + 1;
    while (j < values.length && values[j] === values[i]) j++;
    runs.push(j - i === 1 ? String(values[i]) : `${values[i]}x${j - i}`);
    i = j;
  }
  return runs.join(' ');
}

const RUN = /^(\d+)(?:x(\d+))?$/;

/** The values a row holds, or a sentence saying what is wrong with it. `width` caps the work done on a bad row. */
export function parseRow(row         , width        )                    {
  if (typeof row !== 'string') return 'a row is a string of runs such as "0x12 4 0x3"';
  const out           = [];
  const runs = row.trim() === '' ? [] : row.trim().split(/\s+/);
  for (const [n, run] of runs.entries()) {
    const m = RUN.exec(run);
    if (!m) return `run ${n + 1} ('${run}') is not a value or a value x count`;
    const value = Number(m[1]);
    const count = m[2] === undefined ? 1 : Number(m[2]);
    if (value > 255) return `run ${n + 1} ('${run}') has the value ${value}; values are 0 to 255`;
    if (count < 1) return `run ${n + 1} ('${run}') has a count of 0`;
    if (out.length + count > width) return `the row covers more than ${width} cells`;
    for (let k = 0; k < count; k++) out.push(value);
  }
  return out.length === width ? out : `the row covers ${out.length} cells, expected ${width}`;
}

// ---- Validation -------------------------------------------------------------

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v         , min        , max        )          => Number.isInteger(v) && (v          ) >= min && (v          ) <= max;

                                  
                                                                                                                                             
                          
 

/** Every problem in a parsed map file, never just the first. An empty list means it decodes. */
export function validateMap(value         , options                  = {})               {
  const problems               = [];
  const bad = (path        , message        )       => void problems.push({ path, message });
  if (!isObject(value)) return [{ path: '', message: 'a map file is a JSON object' }];

  if (value.format !== MAP_FORMAT) bad('format', `expected ${MAP_FORMAT}`);
  if (typeof value.name !== 'string' || !/^[a-z][a-z0-9-]*$/.test(value.name)) bad('name', 'a lowercase name is required');
  const sized = (key                    )         => {
    const v = value[key];
    if (isInt(v, 16, 255)) return v          ;
    bad(key, 'an integer from 16 to 255 is required');
    return -1;
  };
  const width = sized('width');
  const height = sized('height');
  if (typeof value.tileset !== 'string' || value.tileset === '') bad('tileset', 'the id of a tileset is required');
  if (value.generated !== undefined) {
    const g = value.generated;
    if (!isObject(g) || typeof g.generator !== 'string' || g.generator === '' || !Number.isInteger(g.seed)) bad('generated', 'expected { "generator": a name, "seed": an integer }');
  }

  let regionCount = -1;
  if (!Array.isArray(value.regions) || value.regions.length < 1 || value.regions.length > 255) bad('regions', 'between 1 and 255 regions are required');
  else {
    regionCount = value.regions.length;
    value.regions.forEach((r, i) => {
      if (!isObject(r)) return bad(`regions[${i}]`, 'an object is required');
      if (typeof r.name !== 'string' || r.name === '') bad(`regions[${i}].name`, 'a non-empty string is required');
      if (typeof r.hue !== 'number' || !(r.hue >= 0 && r.hue < 360)) bad(`regions[${i}].hue`, 'a hue in [0, 360) is required');
      if (r.sky !== undefined) checkSky(r.sky, `regions[${i}].sky`, bad);
      for (const p of [...regionPaletteProblems(r, `regions[${i}]`), ...regionMusicProblems(r, `regions[${i}]`)]) bad(p.path, p.message);
    });
  }

  if (!isObject(value.layers)) {
    bad('layers', `an object with the layers ${LAYER_NAMES.join(', ')} is required`);
    return problems;
  }
  const limits                                                                   = {
    ground: { max: (options.kinds ?? 255) - 1, what: options.kinds === undefined ? 'a tile kind id' : `a tile kind id from 0 to ${options.kinds - 1}` },
    objects: { max: (options.kinds ?? 255) - 1, allow: NO_OBJECT, what: options.kinds === undefined ? `a tile kind id or ${NO_OBJECT} for none` : `a tile kind id from 0 to ${options.kinds - 1}, or ${NO_OBJECT} for none` },
    collision: { max: 2, what: '0 (the tile decides), 1 (blocked) or 2 (open)' },
    regions: { max: regionCount > 0 ? regionCount - 1 : 255, what: regionCount > 0 ? `a region id from 0 to ${regionCount - 1}` : 'a region id' },
    encounters: { max: 255, what: 'an encounter zone id from 0 to 255' },
  };
  for (const name of Object.keys(value.layers)) if (!(LAYER_NAMES                     ).includes(name)) bad(`layers.${name}`, `not a layer; the layers are ${LAYER_NAMES.join(', ')}`);
  for (const layer of LAYER_NAMES) {
    const rows = value.layers[layer];
    const path = `layers.${layer}`;
    if (!Array.isArray(rows)) {
      bad(path, 'a list of rows is required');
      continue;
    }
    if (height >= 0 && rows.length !== height) bad(path, `${rows.length} rows, expected ${height}`);
    if (width < 0) continue;
    const { max, allow, what } = limits[layer];
    rows.forEach((row, y) => {
      const cells = parseRow(row, width);
      if (typeof cells === 'string') return bad(`${path}[${y}]`, cells);
      const x = cells.findIndex(v => v > max && v !== allow);
      if (x >= 0) bad(`${path}[${y}]`, `cell ${x} holds ${cells[x]}; expected ${what}`);
    });
  }
  if (value.entities !== undefined) checkEntities(value.entities, width, height, bad);
  if (value.warps !== undefined) checkWarpShapes(value.warps, width, height, bad);
  if (value.heights !== undefined) checkHeights(value.heights, width, height, bad);
  return problems;
}

function checkHeights(heights         , width        , height        , bad                                         )       {
  if (!isObject(heights)) return bad('heights', 'expected { "walls": rows, "ground": rows }, each part optional');
  const parts = { walls: { max: HEIGHT_LIMITS.maxWall, what: `a wall height in quarter tiles from 0 to ${HEIGHT_LIMITS.maxWall}` }, ground: { max: HEIGHT_LIMITS.maxLevel, what: `a ground level from 0 to ${HEIGHT_LIMITS.maxLevel}` } };
  for (const key of Object.keys(heights)) if (!Object.hasOwn(parts, key)) bad(`heights.${key}`, 'not a part of the heights; the parts are walls and ground');
  for (const key of ['walls', 'ground']         ) {
    const rows = heights[key];
    if (rows === undefined) continue;
    const path = `heights.${key}`;
    if (!Array.isArray(rows)) {
      bad(path, 'a list of rows is required');
      continue;
    }
    if (height >= 0 && rows.length !== height) bad(path, `${rows.length} rows, expected ${height}`);
    if (width < 0) continue;
    rows.forEach((row, y) => {
      const cells = parseRow(row, width);
      if (typeof cells === 'string') return bad(`${path}[${y}]`, cells);
      const x = cells.findIndex(v => v > parts[key].max);
      if (x >= 0) bad(`${path}[${y}]`, `cell ${x} holds ${cells[x]}; expected ${parts[key].what}`);
    });
  }
}

const isColour = (v         )          => Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && n >= 0 && n <= 1);

function checkSky(sky         , at        , bad                                         )       {
  if (!isObject(sky)) return bad(at, 'expected { "top": a colour, "horizon": a colour }');
  for (const key of Object.keys(sky)) if (key !== 'top' && key !== 'horizon') bad(`${at}.${key}`, 'not a part of a sky; a sky has top and horizon');
  for (const key of ['top', 'horizon']) if (!isColour(sky[key])) bad(`${at}.${key}`, 'three numbers from 0 to 1 (red, green, blue) are required');
}

/** A region as stored, with its optional sky copied. */
const copyRegion = (r           )            => ({ name: r.name, hue: r.hue, ...(r.sky ? { sky: { top: [...r.sky.top], horizon: [...r.sky.horizon] } } : {}) });

const FACING_WORDS = ['north', 'east', 'south', 'west'];

function checkEntities(list         , width        , height        , bad                                         )       {
  if (!Array.isArray(list)) return bad('entities', 'a list of entities is required when the field is present');
  const seen = new Set        ();
  list.forEach((e, i) => {
    const at = `entities[${i}]`;
    if (!isObject(e)) return bad(at, 'an object is required');
    for (const key of Object.keys(e)) if (!['id', 'kind', 'x', 'y', 'facing', 'blocks', 'sprite', 'interact', 'opens', 'script', 'challenger'].includes(key)) bad(`${at}.${key}`, 'not a field of an entity');
    if (typeof e.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(e.id)) bad(`${at}.id`, 'a lowercase id is required');
    else if (seen.has(e.id)) bad(`${at}.id`, `'${e.id}' is used by another entity; ids are unique`);
    else seen.add(e.id);
    if (typeof e.kind !== 'string' || !/^[a-z][a-z0-9-]*$/.test(e.kind)) bad(`${at}.kind`, 'a lowercase kind such as sign, person, item, creature or door is required');
    if (width >= 0 && !isInt(e.x, 0, width - 1)) bad(`${at}.x`, `a tile column from 0 to ${width - 1} is required`);
    if (height >= 0 && !isInt(e.y, 0, height - 1)) bad(`${at}.y`, `a tile row from 0 to ${height - 1} is required`);
    if (e.facing !== undefined && !FACING_WORDS.includes(e.facing          )) bad(`${at}.facing`, `one of ${FACING_WORDS.join(', ')}`);
    if (e.blocks !== undefined && typeof e.blocks !== 'boolean') bad(`${at}.blocks`, 'true or false');
    if (e.sprite !== undefined && (typeof e.sprite !== 'string' || e.sprite === '')) bad(`${at}.sprite`, 'a non-empty sprite name');
    if (e.interact !== undefined) {
      if (!isObject(e.interact) || typeof e.interact.text !== 'string' || e.interact.text === '') bad(`${at}.interact`, 'expected { "text": what is said }');
      else for (const key of Object.keys(e.interact)) if (key !== 'text') bad(`${at}.interact.${key}`, 'not a field of an interaction');
    }
    if (e.opens !== undefined && typeof e.opens !== 'boolean') bad(`${at}.opens`, 'true or false');
    if (e.script !== undefined) checkEntityScript(e.script, `${at}.script`, bad);
    if (e.challenger !== undefined) checkChallenger(e.challenger, `${at}.challenger`, bad);
  });
}

// ---- Decoding and encoding --------------------------------------------------

function rowsToCells(rows                   , width        , height        )             {
  const out = new Uint8Array(width * height);
  rows.forEach((row, y) => out.set(parseRow(row, width)            , y * width));
  return out;
}

/** A map file as arrays. Throws a `MapError` listing every problem when the file is not valid. */
export function decodeMap(value         , options                  = {})             {
  const problems = validateMap(value, options);
  if (problems.length > 0) throw new MapError(problems);
  const file = value           ;
  const layer = (name           )             => {
    const out = new Uint8Array(file.width * file.height);
    file.layers[name].forEach((row, y) => out.set(parseRow(row, file.width)            , y * file.width));
    return out;
  };
  return {
    name: file.name,
    width: file.width,
    height: file.height,
    tileset: file.tileset,
    ...(file.generated ? { generated: { ...file.generated } } : {}),
    regions: file.regions.map(r => structuredClone(r)),
    ground: layer('ground'),
    objects: layer('objects'),
    collision: layer('collision'),
    regionIds: layer('regions'),
    encounters: layer('encounters'),
    ...(file.heights?.walls ? { wallHeights: rowsToCells(file.heights.walls, file.width, file.height) } : {}),
    ...(file.heights?.ground ? { groundLevels: rowsToCells(file.heights.ground, file.width, file.height) } : {}),
    ...(file.entities ? { entities: file.entities.map(e => structuredClone(e)) } : {}),
    ...(file.warps ? { warps: file.warps.map(w => structuredClone(w)) } : {}),
  };
}

/** The stored form of a decoded map. */
export function encodeMap(map            )          {
  const rows = (cells            )           => Array.from({ length: map.height }, (_, y) => encodeRow(cells.subarray(y * map.width, (y + 1) * map.width)));
  return {
    format: MAP_FORMAT,
    name: map.name,
    width: map.width,
    height: map.height,
    tileset: map.tileset,
    ...(map.generated ? { generated: { ...map.generated } } : {}),
    regions: map.regions.map(r => structuredClone(r)),
    layers: { ground: rows(map.ground), objects: rows(map.objects), collision: rows(map.collision), regions: rows(map.regionIds), encounters: rows(map.encounters) },
    ...(map.entities && map.entities.length > 0 ? { entities: map.entities.map(e => structuredClone(e)) } : {}),
    ...(map.warps && map.warps.length > 0 ? { warps: map.warps.map(w => structuredClone(w)) } : {}),
    ...(map.wallHeights || map.groundLevels ? { heights: { ...(map.wallHeights ? { walls: rows(map.wallHeights) } : {}), ...(map.groundLevels ? { ground: rows(map.groundLevels) } : {}) } } : {}),
  };
}

/** The text of a map file: one row per line, so a changed tile is a changed line. */
export const formatMap = (file         )         => JSON.stringify(file, null, 2) + '\n';
