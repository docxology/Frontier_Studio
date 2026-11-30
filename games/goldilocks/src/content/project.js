// The project format: everything a game made in the studio consists of.
// A project is plain JSON; docs/PROJECT_FORMAT.md describes it in prose.

import {                   regionMusicProblems } from '../core/music.js';
import {                                    regionPaletteProblems } from '../core/palette.js';
import { decodeMap, validateMap, NO_OBJECT } from './map.js';
import {                                            checkStory } from './script.js';
import {            projectSchema } from './schema.js';
import { checkWarpTargets } from './warp-targets.js';
import {                       presentationProblems } from './presentation.js';
import { checkMoves } from '../rules/battle.js';
import { checkForms,              } from '../rules/growth.js';
import { checkItems,               } from '../rules/items.js';
import { DEFAULT_RULES,                                     resolveRules, rulesProblems } from '../rules/ruleset.js';

export const PROJECT_FORMAT = 2;

                            
                        
                                            
                       
                                                                        
                               
                                                         
                             
                                                                                              
                               
 

/** A world made by a generator: the same seed always gives the same world. */
                                    
                                                                     
                             
                        
                         
                          
                                         
 

/** A world of authored maps, each stored as a map file `maps/<name>.json` (see map.ts). */
                                   
                                   
                                                                    
                                                                                   
 

                                                            

export const isGenerated = (world          )                             => 'generator' in world;

                              
                                                                                           
                       
                        
                          
                                                              
                         
                                                                 
                                    
                                     
                                                                                                    
                            
                                                                                                                         
                          
 

/** Drawn art for a tileset; the same shape as `AtlasSpec` in src/world/art.ts. */
                           
                                                                 
                        
                              
                        
                                                                                                   
                                                                                                                                                        
                                                                                                                               
                                                                                                                                 
                                                                                                                                                                                                                                  
 

                             
                      
                                         
                                                                  
                            
 

                          
                      
                        
                              
                         
                                              
                             
                          
                                                     
                                                              
                         
                               
                                                         
                                               
                            
                                     
      
 

                             
                      
                        
                                          
                              
                                                                                                                    
                                    
                                                                  
                                                                                   
                                                                               
                          
                                                                                                                                                                             
                           
                                                                                                   
                             
 

/** What a zone of the map's encounter layer produces; the same shape as `EncounterTable` in src/world/encounters.ts. */
                                    
                                                  
                        
                                                           
                          
                                                                                                                                                     
 

/** A ramp of the reveal curves: 0 at or below `from`, 1 at or above `to`. */
                                
                        
                      
 

/** The reveal tuning a project may carry; same shape as `RevealTuning` in src/reveal/reveal.ts (a test holds the two together). */
                            
                                                                                                                            
                                 
                               
                                     
                              
                                   
                                  
                                       
 

/** A named set of rule changes a player may choose (Settings, Difficulty); only the rules that bear on play can change (src/rules/ruleset.ts). */
                                
                      
                        
                                 
 

                          
                          
                      
                        
                           
                                                           
                              
                                                                                                                                
                                          
                                                                                                               
                            
                                                                                                                
                                                   
                                           
                                                                 
                                                
                                     
                                          
                                                                                         
                                       
                                                                    
                                                     
                                               
                                                                                                       
                                                                          
                                      
                                                   
                                      
                                                                
                                        
                                                                                                                                                             
                                                                                        
 

                          
                        
                           
 

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isHue = (v         )          => typeof v === 'number' && v >= 0 && v < 360;
const isInt = (v         , min = -Infinity, max = Infinity)          => Number.isInteger(v) && (v          ) >= min && (v          ) <= max;

/**
 * Every problem found, never just the first. An empty list means the value is a Project.
 * `maps` holds the map files an authored world lists, by name; when it is given, each is
 * checked too, with paths such as `maps/<name>.json#layers.ground[3]`.
 */
export function validateProject(value         , generators                    = ['sample'], maps                                    )            {
  const problems            = [];
  const bad = (path        , message        )       => void problems.push({ path, message });
  const schema = projectSchema(PROJECT_FORMAT);
  // Ids a `ref` may name: the ids of the list at `to`, whatever else is wrong with them.
  const idsOf = (to        )              => {
    const list = isObject(value) ? value[to] : undefined;
    return new Set(Array.isArray(list) ? list.flatMap(item => (isObject(item) && typeof item.id === 'string' ? [item.id] : [])) : []);
  };

  const check = (node      , v         , path        )       => {
    switch (node.kind) {
      case 'string':
        if (typeof v !== 'string' || v === '' || (node.pattern !== undefined && !new RegExp(node.pattern).test(v))) bad(path, node.message);
        return;
      case 'integer':
        if (!isInt(v, node.min, node.max)) bad(path, node.message);
        return;
      case 'number':
        if (typeof v !== 'number' || !Number.isFinite(v) || v < node.min || v > node.max) bad(path, node.message);
        return;
      case 'optional':
        if (v !== undefined) check(node.of, v, path);
        return;
      case 'boolean':
        if (typeof v !== 'boolean') bad(path, node.message);
        return;
      case 'listed': {
        const list = node.in.split('.').reduce         ((at, key) => (isObject(at) ? at[key] : undefined), value);
        if (typeof v !== 'string' || !Array.isArray(list) || !list.includes(v)) bad(path, `no map named '${String(v)}' is listed in ${node.in}`);
        return;
      }
      case 'choice': {
        if (!isObject(v)) return bad(path, node.message);
        if (!Object.hasOwn(v, node.key)) return check(node.absent, v, path);
        for (const f of node.forbid) if (Object.hasOwn(v, f)) bad(`${path}.${f}`, `a world is either generated or authored; '${f}' cannot appear with '${node.key}'`);
        return check(node.present, v, path);
      }
      case 'custom':
        return; // checked by checkStory below, which needs the whole project
      case 'hue':
        if (!(node.nullable && v === null) && !isHue(v)) bad(path, node.message);
        return;
      case 'version':
        if (v !== node.value) bad(path, node.message);
        return;
      case 'generator':
        if (typeof v !== 'string' || !generators.includes(v)) bad(path, `expected one of: ${generators.join(', ')}`);
        return;
      case 'ref':
        if (typeof v !== 'string' || !idsOf(node.to).has(v)) bad(path, `no ${node.to === 'moves' ? 'move' : node.to} has the id '${String(v)}'`);
        return;
      case 'object': {
        if (!isObject(v)) return bad(path, node.message);
        for (const [key, child] of Object.entries(node.fields)) check(child, v[key], path ? `${path}.${key}` : key);
        return;
      }
      case 'array': {
        if (!Array.isArray(v)) return bad(path, node.message);
        if (v.length < node.min || (node.max !== undefined && v.length > node.max) || (node.min > 0 && v.length === 0)) return bad(path, node.message);
        const seen = new Set         ();
        v.forEach((item, i) => {
          check(node.items, item, `${path}[${i}]`);
          if (node.uniqueItems && typeof item === 'string') {
            if (seen.has(item)) bad(`${path}[${i}]`, `'${item}' is listed twice`);
            seen.add(item);
          }
          if (node.unique && isObject(item)) {
            const key = item[node.unique];
            if (typeof key === 'string' && seen.has(key)) bad(`${path}[${i}].${node.unique}`, `'${key}' is used twice`);
            seen.add(key);
          }
        });
        return;
      }
    }
  };

  check(schema, value, '');
  if (isObject(value) && Array.isArray(value.moves)) problems.push(...checkMoves(value.moves));
  if (isObject(value)) problems.push(...checkForms(value.species), ...checkItems(value.items), ...checkSpeciesSprites(value), ...presentationProblems(value.presentation));
  if (isObject(value)) {
    checkStory(value, maps, bad);
    const tilesets = Array.isArray(value.tilesets) ? value.tilesets : [];
    tilesets.forEach((t, i) => {
      if (isObject(t) && Array.isArray(t.kinds) && t.kinds.length > 0 && !t.kinds.some(k => isObject(k) && k.solid === true && k.wall === true)) {
        bad(`tilesets[${i}].kinds`, 'a tileset needs a kind that is both solid and a wall, for the edge of the world');
      }
    });
    checkEncounters(value.encounters, bad);
    checkRules(value, bad);
    if (isObject(value.world) && Array.isArray(value.world.regions)) {
      value.world.regions.forEach((r, i) => { for (const p of [...regionPaletteProblems(r, `world.regions[${i}]`, false), ...regionMusicProblems(r, `world.regions[${i}]`)]) bad(p.path, p.message); });
    }
    if (maps !== undefined && isObject(value.world) && Array.isArray(value.world.maps)) checkMapFiles(value, maps, bad);
  }
  return problems;
}

                                                   

/** A species' sprite must be one an atlas describes, in any tileset, so a drawing of it can be found wherever the player stands. */
function checkSpeciesSprites(project                         )            {
  if (!Array.isArray(project.species)) return [];
  const drawn = new Set        ();
  if (Array.isArray(project.tilesets)) for (const t of project.tilesets) {
    const sprites = isObject(t) && isObject(t.atlas) && Array.isArray(t.atlas.sprites) ? t.atlas.sprites : [];
    for (const s of sprites) if (isObject(s) && typeof s.id === 'string') drawn.add(s.id);
  }
  const out            = [];
  project.species.forEach((s, i) => {
    if (isObject(s) && typeof s.sprite === 'string' && /^[a-z][a-z0-9-]*$/.test(s.sprite) && !drawn.has(s.sprite)) out.push({ path: `species[${i}].sprite`, message: `no sprite has the id '${s.sprite}' in any tileset's atlas` });
  });
  return out;
}

/** What the schema cannot say about the rules: the sums and orders inside a block, and a game that begins or meets more than the rules allow. */
function checkRules(project                         , bad     )       {
  for (const p of rulesProblems(project.rules, 'rules')) bad(p.path, p.message);
  if (Array.isArray(project.difficulties)) {
    project.difficulties.forEach((d, i) => {
      if (!isObject(d)) return;
      for (const p of rulesProblems(d.rules, `difficulties[${i}].rules`)) bad(p.path, p.message);
      // What shapes a saved party cannot change in the middle of a game.
      if (isObject(d.rules)) for (const key of ['levelCap', 'partySize', 'experience']) if (Object.hasOwn(d.rules, key)) bad(`difficulties[${i}].rules.${key}`, 'not a field of a difficulty preset: it would change a party that is already saved');
    });
  }
  if (!isObject(project.rules)) return;
  const rules = resolveRules(project.rules            );
  const start = isObject(project.start) && Array.isArray(project.start.party) ? project.start.party : [];
  if (start.length > rules.partySize) bad('start.party', `${start.length} creatures start, but the party size is ${rules.partySize}`);
  start.forEach((c, i) => {
    if (isObject(c) && Number.isInteger(c.level) && (c.level          ) > rules.levelCap) bad(`start.party[${i}].level`, `level ${String(c.level)} is above the level cap, ${rules.levelCap}`);
  });
  if (rules.levelCap === DEFAULT_RULES.levelCap || !Array.isArray(project.encounters)) return;
  project.encounters.forEach((table, i) => {
    if (!isObject(table) || !Array.isArray(table.entries)) return;
    table.entries.forEach((entry, j) => {
      const level = isObject(entry) ? entry.level : undefined;
      if (isObject(level) && Number.isInteger(level.max) && (level.max          ) > rules.levelCap) bad(`encounters[${i}].entries[${j}].level`, `the highest level ${String(level.max)} is above the level cap, ${rules.levelCap}`);
    });
  });
}

/** What the schema cannot say: a zone has one table, and a level range runs upward. */
function checkEncounters(tables         , bad     )       {
  if (!Array.isArray(tables)) return;
  const zones = new Set         ();
  tables.forEach((table, i) => {
    if (!isObject(table)) return;
    if (Number.isInteger(table.zone)) {
      if (zones.has(table.zone)) bad(`encounters[${i}].zone`, `zone ${String(table.zone)} has two tables`);
      zones.add(table.zone);
    }
    if (!Array.isArray(table.entries)) return;
    table.entries.forEach((entry, j) => {
      const level = isObject(entry) ? entry.level : undefined;
      if (isObject(level) && Number.isInteger(level.min) && Number.isInteger(level.max) && (level.min          ) > (level.max          )) {
        bad(`encounters[${i}].entries[${j}].level`, `the lowest level ${String(level.min)} is above the highest, ${String(level.max)}`);
      }
    });
  });
}

/** The map files an authored world lists: each valid against its tileset, and the start a tile the player can stand on. */
function checkMapFiles(project                         , maps                                   , bad     )       {
  const world = project.world                           ;
  const tilesets = Array.isArray(project.tilesets) ? project.tilesets.filter(isObject) : [];
  (world.maps             ).forEach((name, i) => {
    if (typeof name !== 'string') return;
    const file = Object.hasOwn(maps, name) ? maps[name] : undefined;
    if (file === undefined) return bad(`world.maps[${i}]`, `the map file maps/${name}.json was not supplied`);
    const at = `maps/${name}.json#`;
    const tileset = isObject(file) && typeof file.tileset === 'string' ? tilesets.find(t => t.id === file.tileset) : undefined;
    const kinds = tileset && Array.isArray(tileset.kinds) ? tileset.kinds : undefined;
    const found = validateMap(file, kinds ? { kinds: kinds.length } : {});
    for (const p of found) bad(at + p.path, p.message);
    if (isObject(file)) {
      if (file.name !== name && !found.some(p => p.path === 'name')) bad(`${at}name`, `expected '${name}', the name the project lists`);
      if (typeof file.tileset === 'string' && !tileset) bad(`${at}tileset`, `the project has no tileset with the id '${file.tileset}'`);
    }
    const start = world.start;
    if (found.length === 0 && kinds && isObject(start) && start.map === name && Number.isInteger(start.x) && Number.isInteger(start.y)) {
      const map = decodeMap(file, { kinds: kinds.length });
      const x = start.x          ;
      const y = start.y          ;
      if (x >= map.width || y >= map.height) return bad('world.start', `(${x}, ${y}) is outside the ${map.width} by ${map.height} map '${name}'`);
      const cell = y * map.width + x;
      const kind = kinds[map.objects[cell] !== NO_OBJECT ? map.objects[cell]  : map.ground[cell] ];
      const solid = map.collision[cell] === 1 || (map.collision[cell] === 0 && isObject(kind) && kind.solid === true);
      if (solid) bad('world.start', `(${x}, ${y}) in map '${name}' is blocked; the player could not stand there`);
    }
  });
  checkWarpTargets(project, maps, bad);
}
