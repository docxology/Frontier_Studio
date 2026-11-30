// Flags, tasks and scripted events as data. Nothing here runs: it holds the types of the
// data (docs/SCRIPTS.md describes it in prose), the check that every script is well formed,
// and the JSON Schema of the fields the project and a map entity may carry.
//
// A script is checked in two parts. The shape (a step has the fields its kind needs) is
// checked wherever the script is read: in a map file by `validateMap`, in the project by
// `validateProject`. The references (the flag, entity, task, species and map a script names
// exist) need the whole project and its map files, so only `validateProject` makes them.
// The content layer cannot import the world or the sim, so both parts work on plain values.

import { checkChallengerRefs } from './challenger.js';

                                          
                                                            
                                                             

/** A declared name with a value: a flag is true or false, a counter is a whole number. */
                          
                      
                          
                                                         
                                      
 

                       
                                          
                                          
                               
                                                                                                            
                                                                                        

                     
                              
                                                          
                                                                      
                                                               
                                                                                     

                    
                                                                                
                            
 

                  
                                                                                                     
                                                                                                 
                                                                                       
                                                                                                 
                                                                                                         
                                                                                                         
                                                                          
                                                                                                                                     
                                        
                                                                                                                                            
                                                                                                                                         
                                                                                                                                                                                                    
                                                                  
                                                                                                                                                                                                                                                                                                                 
                                                                                                                                     
                                                                                                  
                                                                                                               
                                        

/** One branch of an entity's script: the first branch whose `when` holds runs when the player interacts. */
                             
                            
                                  
 

/** An event listed in the project, run when its trigger happens and its `when` holds. */
                           
                      
                                                                                          
                        
                            
                            
                                  
 

/** A named goal over flags. When `when` first holds the task is done and `done` runs. */
                          
                      
                        
                                                          
                                 
     
                                                                                                                                
                                                                                                                                              
     
                        
                                                                                                                                                              
                         
                           
                                  
 

// ---- Built-in names -----------------------------------------------------------

/**
 * Names the game provides, read-only: `beacon:<x>,<y>` (1 once that beacon is lit, on the map the name is read for) and
 * `beacon:<x>,<y>@<map>` (the same, on that map), `task:<id>` (1 once done), `item:<id>` (the count held).
 */
export const BUILTIN_FLAG = /^(?:beacon:\d+,\d+(?:@[a-z][a-z0-9-]*)?|task:[a-z][a-z0-9-]*|item:[a-z][a-z0-9-]*)$/;

/** The parts of a beacon name: its tile and the map it names, or null for a bare name. Null when `name` is not a beacon name. */
export function parseBeacon(name        )                                                                                 {
  const m = /^beacon:(\d+),(\d+)(?:@([a-z][a-z0-9-]*))?$/.exec(name);
  return m ? { x: Number(m[1]), y: Number(m[2]), map: m[3] ?? null } : null;
}

export const isBuiltinFlag = (name        )          => BUILTIN_FLAG.test(name);

export const ID = /^[a-z][a-z0-9-]*$/;
const FACINGS = ['north', 'east', 'south', 'west'];
const COMPARES = ['==', '!=', '<', '<=', '>', '>='];

// ---- Checking -----------------------------------------------------------------

/** What references may point at. Absent from a check means only the shape is checked. */
                             
                                                
                                      
                                        
                                                                              
                                          
                                                                
                               
                                                                                                                  
                                                                     
                                                                                           
                                                                                                                
                                              
 

                                                      

/** Where a check's problems go: `shape` for a malformed script, `ref` for one that names something that is not there. */
                       
                         
                       
 

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v         , min = -Infinity, max = Infinity)              => Number.isInteger(v) && (v          ) >= min && (v          ) <= max;
const isNum = (v         , min        , max        )              => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isText = (v         )              => typeof v === 'string' && v !== '';

const MAX_DEPTH = 8;
const MAX_STEPS = 64;

/** Fields a step of each kind may carry, besides `do` and `when`. */
const STEP_FIELDS                                              = {
  say: ['pages', 'speaker'], set: ['flag', 'value'], add: ['flag', 'amount'], give: ['item', 'count'], take: ['item', 'count'],
  move: ['entity', 'x', 'y'], face: ['entity', 'facing'], show: ['entity'], hide: ['entity'], warp: ['x', 'y', 'map', 'facing'], rest: [],
  battle: ['opponent', 'wait'], deed: ['kind', 'place', 'radius', 'amount', 'map'], wait: ['seconds'], 'walk-to': ['entity', 'x', 'y', 'speed'], fade: ['to', 'seconds'], 'look-at': ['entity', 'x', 'y'], end: [],
};

/** How fast a `walk-to` step walks when it does not say, in tiles a second, and the range it may name. */
export const WALK_SPEED = { default: 2.5, min: 0.25, max: 12 }         ;
/** The longest a `fade` step may take, in seconds. */
export const FADE_MAX_SECONDS = 20;

export function createChecker(sink      , refs             ) {
  const { shape } = sink;
  const ref         = (path, message) => {
    if (refs) sink.ref(path, message);
  };

  const onlyFields = (v                         , allowed                   , path        , what        )       => {
    for (const key of Object.keys(v)) if (!allowed.includes(key)) shape(`${path}.${key}`, `not a field of ${what}`);
  };

  const flagName = (v         , path        , write                           )       => {
    if (!isText(v)) return shape(path, 'the name of a flag or counter is required');
    if (isBuiltinFlag(v)) {
      if (write !== 'read') return shape(path, `'${v}' is provided by the game and can only be read`);
      const beacon = parseBeacon(v);
      if (beacon?.map && refs) {
        if (refs.maps === null) ref(path, `'${v}' names a map, but a generated world has none`);
        else if (!refs.maps.includes(beacon.map)) ref(path, `no map named '${beacon.map}' is listed in world.maps`);
        else {
          const size = refs.sizes.get(beacon.map);
          if (size && (beacon.x >= size.width || beacon.y >= size.height)) ref(path, `the tile (${beacon.x}, ${beacon.y}) is outside map '${beacon.map}', which is ${size.width} by ${size.height}`);
        }
      }
      if (v.startsWith('task:') && refs && !refs.tasks.has(v.slice(5))) ref(path, `no task has the id '${v.slice(5)}'`);
      if (v.startsWith('item:') && refs?.items && !refs.items.has(v.slice(5))) ref(path, `no item has the id '${v.slice(5)}'`);
      return;
    }
    if (!refs) {
      if (!ID.test(v)) shape(path, 'a flag name is lowercase letters, digits and hyphens');
      return;
    }
    const kind = refs.flags.get(v);
    if (!kind) return ref(path, `no flag or counter named '${v}' is declared in the project's flags`);
    if (write === 'flag' && kind !== 'flag') ref(path, `'${v}' is a counter; a flag was expected`);
    if (write === 'counter' && kind !== 'counter') ref(path, `'${v}' is a flag; a counter was expected`);
  };

  /** The kind a name has, for checking the value compared with it; null when unknown. */
  const kindOf = (name         )                  => {
    if (!isText(name)) return null;
    if (isBuiltinFlag(name)) return name.startsWith('item:') ? 'counter' : 'flag';
    return refs?.flags.get(name) ?? null;
  };

  const flagValue = (v         , name         , path        , onlyEquality                     )       => {
    const kind = kindOf(name);
    if (typeof v === 'boolean') {
      if (kind === 'counter') ref(path, 'a counter is compared with a whole number');
    } else if (isInt(v, -1_000_000, 1_000_000)) {
      if (kind === 'flag') ref(path, 'a flag is compared with true or false');
    } else return shape(path, 'true, false or a whole number is required');
    if (kind === 'flag' && onlyEquality !== undefined && onlyEquality !== '==' && onlyEquality !== '!=') ref(path, "a flag can only be compared with '==' or '!='");
  };

  const condition = (v         , path        , depth = 0)       => {
    if (!isObject(v)) return shape(path, 'a condition is an object with all, any, not or flag');
    if (depth > MAX_DEPTH) return shape(path, `conditions nest at most ${MAX_DEPTH} deep`);
    const keys = ['all', 'any', 'not', 'flag'].filter(k => Object.hasOwn(v, k));
    if (keys.length !== 1) return shape(path, "a condition has exactly one of 'all', 'any', 'not' and 'flag'");
    const key = keys[0] ;
    if (key === 'all' || key === 'any') {
      onlyFields(v, [key], path, 'a condition');
      const list = v[key];
      if (!Array.isArray(list) || list.length === 0) return shape(`${path}.${key}`, 'a non-empty list of conditions is required');
      list.forEach((c, i) => condition(c, `${path}.${key}[${i}]`, depth + 1));
    } else if (key === 'not') {
      onlyFields(v, ['not'], path, 'a condition');
      condition(v.not, `${path}.not`, depth + 1);
    } else {
      onlyFields(v, ['flag', 'op', 'value'], path, 'a condition');
      flagName(v.flag, `${path}.flag`, 'read');
      if (v.op !== undefined && !COMPARES.includes(v.op          )) shape(`${path}.op`, `one of ${COMPARES.join(' ')}`);
      if (v.value !== undefined) flagValue(v.value, v.flag, `${path}.value`, COMPARES.includes(v.op          ) ? (v.op           ) : undefined);
    }
  };

  const entityRef = (v         , path        )       => {
    if (!isText(v) || !ID.test(v)) return shape(path, 'the id of an entity is required');
    if (!refs || refs.entities === null) return;
    if (refs.here === null) return ref(path, `a generated world has no entities, so '${v}' cannot be found`);
    const set = refs.entities.get(refs.here);
    if (!set?.has(v)) ref(path, `map '${refs.here}' has no entity with the id '${v}'`);
  };

  const mapRef = (v         , path        , mustBeHere         )       => {
    if (!isText(v)) return shape(path, 'the name of a map is required');
    if (!refs) return;
    if (refs.maps === null) return ref(path, 'a generated world has no maps');
    if (!refs.maps.includes(v)) return ref(path, `no map named '${v}' is listed in world.maps`);
    if (mustBeHere && v !== refs.here) ref(path, `a warp reaches only the map the script is in ('${refs.here ?? ''}') for now; '${v}' is another map`);
  };

  const tile = (v                         , path        , onMap                            = refs?.here)       => {
    const size = onMap ? refs?.sizes.get(onMap) : undefined;
    if (!isInt(v.x, 0, 254)) shape(`${path}.x`, 'a tile column from 0 to 254 is required');
    else if (size && v.x >= size.width) ref(`${path}.x`, `column ${v.x} is outside map '${onMap}', which is ${size.width} wide`);
    if (!isInt(v.y, 0, 254)) shape(`${path}.y`, 'a tile row from 0 to 254 is required');
    else if (size && v.y >= size.height) ref(`${path}.y`, `row ${v.y} is outside map '${onMap}', which is ${size.height} high`);
  };

  const step = (v         , path        )       => {
    if (!isObject(v)) return shape(path, 'a step is an object with a "do" field');
    const kind = v.do;
    if (typeof kind !== 'string' || !Object.hasOwn(STEP_FIELDS, kind)) return shape(`${path}.do`, `one of ${Object.keys(STEP_FIELDS).join(', ')}`);
    onlyFields(v, ['do', 'when', ...STEP_FIELDS[kind] ], path, `a '${kind}' step`);
    if (v.when !== undefined) condition(v.when, `${path}.when`);
    switch (kind) {
      case 'say':
        if (!Array.isArray(v.pages) || v.pages.length < 1 || v.pages.length > 32 || !v.pages.every(isText)) shape(`${path}.pages`, 'between 1 and 32 non-empty pages of text are required');
        if (v.speaker !== undefined && !isText(v.speaker)) shape(`${path}.speaker`, 'a non-empty name');
        return;
      case 'set': {
        flagName(v.flag, `${path}.flag`, 'any');
        if (v.value !== undefined) flagValue(v.value, v.flag, `${path}.value`, undefined);
        return;
      }
      case 'add':
        flagName(v.flag, `${path}.flag`, 'counter');
        if (!isInt(v.amount, -1_000_000, 1_000_000) || v.amount === 0) shape(`${path}.amount`, 'a whole number other than 0 is required');
        return;
      case 'give':
      case 'take':
        if (!isText(v.item) || !ID.test(v.item)) shape(`${path}.item`, 'a lowercase item id is required');
        else if (refs?.items && !refs.items.has(v.item)) ref(`${path}.item`, `no item has the id '${v.item}'`);
        if (v.count !== undefined && !isInt(v.count, 1, 999)) shape(`${path}.count`, 'a whole number from 1 to 999');
        return;
      case 'move':
        entityRef(v.entity, `${path}.entity`);
        return tile(v, path);
      case 'face':
        entityRef(v.entity, `${path}.entity`);
        if (v.facing !== 'player' && !FACINGS.includes(v.facing          )) shape(`${path}.facing`, `one of ${FACINGS.join(', ')} or player`);
        return;
      case 'show':
      case 'hide':
        return entityRef(v.entity, `${path}.entity`);
      case 'warp':
        // The tile is a tile of the map warped to, which is this one unless `map` says another.
        tile(v, path, isText(v.map) ? v.map : refs?.here);
        if (v.map !== undefined) mapRef(v.map, `${path}.map`, false);
        if (v.facing !== undefined && !FACINGS.includes(v.facing          )) shape(`${path}.facing`, `one of ${FACINGS.join(', ')}`);
        return;
      case 'rest':
        return;
      case 'battle': {
        const o = v.opponent;
        if (!isObject(o)) return shape(`${path}.opponent`, 'expected { "species": a species id, "level": 1 to 100 }');
        onlyFields(o, ['species', 'level'], `${path}.opponent`, 'an opponent');
        if (!isText(o.species)) shape(`${path}.opponent.species`, 'the id of a species is required');
        else if (refs && !refs.species.has(o.species)) ref(`${path}.opponent.species`, `no species has the id '${o.species}'`);
        if (!isInt(o.level, 1, 100)) shape(`${path}.opponent.level`, 'a level from 1 to 100 is required');
        if (v.wait !== undefined && typeof v.wait !== 'boolean') shape(`${path}.wait`, 'true or false');
        return;
      }
      case 'deed': {
        if (!isText(v.kind) || !ID.test(v.kind)) shape(`${path}.kind`, 'a lowercase deed kind is required');
        if (v.map !== undefined) mapRef(v.map, `${path}.map`, false);
        if (!isObject(v.place)) shape(`${path}.place`, 'expected { "x": a tile column, "y": a tile row }');
        else {
          onlyFields(v.place, ['x', 'y'], `${path}.place`, 'a place');
          tile(v.place, `${path}.place`, isText(v.map) ? v.map : refs?.here);
        }
        if (!isNum(v.radius, 0.5, 64)) shape(`${path}.radius`, 'a radius in tiles from 0.5 to 64 is required');
        if (!isNum(v.amount, 0, 1)) shape(`${path}.amount`, 'an amount from 0 to 1 is required');
        return;
      }
      case 'wait':
        if (!isNum(v.seconds, 0, 60)) shape(`${path}.seconds`, 'a number of seconds from 0 to 60 is required');
        return;
      case 'walk-to':
        entityRef(v.entity, `${path}.entity`);
        if (v.speed !== undefined && !isNum(v.speed, WALK_SPEED.min, WALK_SPEED.max)) shape(`${path}.speed`, `a speed in tiles a second from ${WALK_SPEED.min} to ${WALK_SPEED.max} is required`);
        return tile(v, path);
      case 'fade':
        if (v.to !== 'black' && v.to !== 'clear') shape(`${path}.to`, "'black' or 'clear' is required");
        if (!isNum(v.seconds, 0, FADE_MAX_SECONDS)) shape(`${path}.seconds`, `a number of seconds from 0 to ${FADE_MAX_SECONDS} is required`);
        return;
      case 'look-at':
        if (v.entity !== undefined) {
          entityRef(v.entity, `${path}.entity`);
          if (v.x !== undefined || v.y !== undefined) shape(`${path}.${v.x !== undefined ? 'x' : 'y'}`, 'a look-at step needs an entity or a tile, not both');
        } else if (v.x !== undefined || v.y !== undefined) tile(v, path);
        return;
      case 'end':
        return;
    }
  };

  const steps = (v         , path        , min = 1)       => {
    if (!Array.isArray(v) || v.length < min || v.length > MAX_STEPS) return shape(path, `between ${min} and ${MAX_STEPS} steps are required`);
    v.forEach((s, i) => step(s, `${path}[${i}]`));
  };

  const trigger = (v         , path        )       => {
    if (!isObject(v)) return shape(path, 'a trigger is an object with a "kind"');
    switch (v.kind) {
      case 'start':
        return onlyFields(v, ['kind'], path, 'a start trigger');
      case 'interact':
        onlyFields(v, ['kind', 'entity'], path, 'an interact trigger');
        return entityRef(v.entity, `${path}.entity`);
      case 'enter':
        onlyFields(v, ['kind', 'x', 'y'], path, 'an enter trigger');
        return tile(v, path);
      case 'flag':
        onlyFields(v, ['kind', 'flag', 'is'], path, 'a flag trigger');
        flagName(v.flag, `${path}.flag`, 'read');
        if (v.is !== undefined) flagValue(v.is, v.flag, `${path}.is`, undefined);
        return;
      default:
        shape(`${path}.kind`, 'one of start, interact, enter, flag');
    }
  };

  return {
    condition,
    steps,
    /** The `script` of a map entity: a list of cases. */
    cases(v         , path        )       {
      if (!Array.isArray(v) || v.length < 1 || v.length > 32) return shape(path, 'a script is a list of between 1 and 32 cases');
      v.forEach((c, i) => {
        const at = `${path}[${i}]`;
        if (!isObject(c)) return shape(at, 'a case is an object with steps and an optional when');
        onlyFields(c, ['when', 'steps'], at, 'a case');
        if (c.when !== undefined) condition(c.when, `${at}.when`);
        steps(c.steps, `${at}.steps`);
      });
    },
    event(v         , path        )       {
      if (!isObject(v)) return shape(path, 'an event is an object');
      onlyFields(v, ['id', 'map', 'trigger', 'when', 'steps'], path, 'an event');
      if (!isText(v.id) || !ID.test(v.id)) shape(`${path}.id`, 'a lowercase id is required');
      if (v.map !== undefined) mapRef(v.map, `${path}.map`, false);
      trigger(v.trigger, `${path}.trigger`);
      // An event runs only while its own map is played, and a beacon is lit while its map is: a trigger on another map's beacon never fires.
      const watched = isObject(v.trigger) && v.trigger.kind === 'flag' && isText(v.trigger.flag) ? parseBeacon(v.trigger.flag) : null;
      if (watched?.map && refs && watched.map !== refs.here) ref(`${path}.trigger.flag`, `the event runs only on map '${refs.here ?? ''}', so it cannot be set off by a beacon of map '${watched.map}'; read that beacon in its "when" instead`);
      if (v.when !== undefined) condition(v.when, `${path}.when`);
      steps(v.steps, `${path}.steps`);
    },
    task(v         , path        , regions                            )       {
      if (!isObject(v)) return shape(path, 'a task is an object');
      onlyFields(v, ['id', 'name', 'region', 'map', 'hint', 'when', 'done'], path, 'a task');
      if (v.map !== undefined) mapRef(v.map, `${path}.map`, false);
      if (!isText(v.id) || !ID.test(v.id)) shape(`${path}.id`, 'a lowercase id is required');
      if (!isText(v.name)) shape(`${path}.name`, 'a non-empty name is required');
      if (v.hint !== undefined && !isText(v.hint)) shape(`${path}.hint`, 'a non-empty hint is required');
      if (v.region !== null && !isText(v.region)) shape(`${path}.region`, 'the name of a region, or null');
      else if (typeof v.region === 'string' && regions && !regions.has(v.region)) ref(`${path}.region`, `no region is named '${v.region}'`);
      if (v.when === undefined) shape(`${path}.when`, 'a condition is required');
      else condition(v.when, `${path}.when`);
      if (v.done !== undefined) steps(v.done, `${path}.done`);
    },
    flag(v         , path        )       {
      if (!isObject(v)) return shape(path, 'a flag is an object');
      onlyFields(v, ['id', 'kind', 'initial'], path, 'a flag');
      if (!isText(v.id) || !ID.test(v.id)) shape(`${path}.id`, 'a lowercase id is required');
      if (v.kind !== 'flag' && v.kind !== 'counter') shape(`${path}.kind`, "'flag' or 'counter' is required");
      if (v.initial !== undefined) {
        if (v.kind === 'flag' && typeof v.initial !== 'boolean') shape(`${path}.initial`, 'true or false is required for a flag');
        else if (v.kind === 'counter' && !isInt(v.initial, -1_000_000, 1_000_000)) shape(`${path}.initial`, 'a whole number is required for a counter');
      }
    },
  };
}

/** Problems in the shape of a script on a map entity. Used by `validateMap`. */
export function checkEntityScript(value         , path        , bad        )       {
  createChecker({ shape: bad, ref: () => undefined }).cases(value, path);
}

// ---- The whole project ----------------------------------------------------------

/**
 * Check the flags, tasks and events of a project and every script on a map entity: the shape
 * of the project-level fields, and the references of all of them. A script on a map entity has
 * its shape reported by `validateMap`, so only its references are reported here.
 */
export function checkStory(project                         , maps                                               , bad        )       {
  const list = (v         )            => (Array.isArray(v) ? v : []);
  const world = isObject(project.world) ? project.world : {};
  const mapNames = Array.isArray(world.maps) ? world.maps.filter(isText) : null;
  const start = isObject(world.start) && isText(world.start.map) ? world.start.map : null;

  const flags = new Map                  ();
  for (const f of list(project.flags)) if (isObject(f) && isText(f.id) && (f.kind === 'flag' || f.kind === 'counter') && !flags.has(f.id)) flags.set(f.id, f.kind);
  const named = (v         )              => new Set(list(v).flatMap(x => (isObject(x) && isText(x.id) ? [x.id] : [])));

  const entities = new Map                     ();
  const sizes = new Map                                           ();
  const regions = new Set        ();
  const files = new Map                                 ();
  if (mapNames && maps) {
    for (const name of mapNames) {
      const file = Object.hasOwn(maps, name) ? maps[name] : undefined;
      if (!isObject(file)) continue;
      files.set(name, file);
      entities.set(name, new Set(list(file.entities).flatMap(e => (isObject(e) && isText(e.id) ? [e.id] : []))));
      if (isInt(file.width, 1, 255) && isInt(file.height, 1, 255)) sizes.set(name, { width: file.width, height: file.height });
      for (const r of list(file.regions)) if (isObject(r) && isText(r.name)) regions.add(r.name);
    }
  } else if (!mapNames) for (const r of list(world.regions)) if (isObject(r) && isText(r.name)) regions.add(r.name);
  // Region names are only checked when the world or the map files gave some.
  const regionNames = regions.size > 0 ? regions : null;

  const base                           = {
    flags, tasks: named(project.tasks), species: named(project.species), maps: mapNames,
    entities: maps ? entities : null, sizes,
    items: Array.isArray(project.items) && project.items.length > 0 ? named(project.items) : null,
  };
  const both       = { shape: bad, ref: bad };

  if (project.flags !== undefined) {
    const check = createChecker(both, { ...base, here: null });
    if (!Array.isArray(project.flags)) bad('flags', 'a list of flags is required when the field is present');
    else {
      const seen = new Set        ();
      project.flags.forEach((f, i) => {
        check.flag(f, `flags[${i}]`);
        if (isObject(f) && isText(f.id)) {
          if (seen.has(f.id)) bad(`flags[${i}].id`, `'${f.id}' is used twice`);
          seen.add(f.id);
        }
      });
    }
  }
  if (project.tasks !== undefined) {
    if (!Array.isArray(project.tasks)) bad('tasks', 'a list of tasks is required when the field is present');
    else {
      const seen = new Set        ();
      project.tasks.forEach((t, i) => {
        // A task speaks of its own map; one that names none is checked against the start map.
        createChecker(both, { ...base, here: isObject(t) && isText(t.map) ? t.map : start }).task(t, `tasks[${i}]`, regionNames);
        if (isObject(t) && isText(t.id)) {
          if (seen.has(t.id)) bad(`tasks[${i}].id`, `'${t.id}' is used twice`);
          seen.add(t.id);
        }
      });
    }
  }
  if (project.events !== undefined) {
    if (!Array.isArray(project.events)) bad('events', 'a list of events is required when the field is present');
    else {
      const seen = new Set        ();
      project.events.forEach((e, i) => {
        const here = isObject(e) && isText(e.map) ? e.map : start;
        createChecker(both, { ...base, here }).event(e, `events[${i}]`);
        if (isObject(e) && isText(e.id)) {
          if (seen.has(e.id)) bad(`events[${i}].id`, `'${e.id}' is used twice`);
          seen.add(e.id);
        }
      });
    }
  }
  // Scripts on map entities: the map file's own check has reported their shape.
  for (const [name, file] of files) {
    const check = createChecker({ shape: () => undefined, ref: bad }, { ...base, here: name });
    list(file.entities).forEach((e, i) => {
      if (isObject(e) && e.script !== undefined) check.cases(e.script, `maps/${name}.json#entities[${i}].script`);
      if (isObject(e) && e.challenger !== undefined) checkChallengerRefs(e.challenger, `maps/${name}.json#entities[${i}].challenger`, base.species, flags, bad);
    });
  }
}

// ---- JSON Schema -----------------------------------------------------------------

                                    
const obj = (properties      , required          , extra       = {})       => ({ type: 'object', properties, required, additionalProperties: false, ...extra });
const ref = (name        )       => ({ $ref: `#/$defs/${name}` });
const id       = { type: 'string', pattern: '^[a-z][a-z0-9-]*$' };
const nat       = { type: 'integer', minimum: 0, maximum: 254 };
const value       = { oneOf: [{ type: 'boolean' }, { type: 'integer' }] };
const facing       = { enum: FACINGS };
const stepOf = (name        , properties      , required          )       =>
  obj({ do: { const: name }, when: ref('condition'), ...properties }, ['do', ...required]);

/** The shared definitions the project's story fields refer to; added to the root of the JSON Schema. */
export const STORY_DEFS       = {
  condition: {
    description: 'all/any/not over comparisons of a flag, counter or built-in name (beacon:<x>,<y>, beacon:<x>,<y>@<map>, task:<id>, item:<id>) with a value',
    oneOf: [
      obj({ all: { type: 'array', minItems: 1, items: ref('condition') } }, ['all']),
      obj({ any: { type: 'array', minItems: 1, items: ref('condition') } }, ['any']),
      obj({ not: ref('condition') }, ['not']),
      obj({ flag: { type: 'string', minLength: 1 }, op: { enum: COMPARES }, value }, ['flag']),
    ],
  },
  step: {
    description: 'one step of a script; "do" names what it does; a "when" skips it when the condition does not hold',
    oneOf: [
      stepOf('say', { pages: { type: 'array', minItems: 1, maxItems: 32, items: { type: 'string', minLength: 1 } }, speaker: { type: 'string', minLength: 1 } }, ['pages']),
      stepOf('set', { flag: { type: 'string' }, value }, ['flag']),
      stepOf('add', { flag: { type: 'string' }, amount: { type: 'integer' } }, ['flag', 'amount']),
      stepOf('give', { item: id, count: { type: 'integer', minimum: 1, maximum: 999 } }, ['item']),
      stepOf('take', { item: id, count: { type: 'integer', minimum: 1, maximum: 999 } }, ['item']),
      stepOf('move', { entity: id, x: nat, y: nat }, ['entity', 'x', 'y']),
      stepOf('face', { entity: id, facing: { enum: [...FACINGS, 'player'] } }, ['entity', 'facing']),
      stepOf('show', { entity: id }, ['entity']),
      stepOf('hide', { entity: id }, ['entity']),
      stepOf('warp', { x: nat, y: nat, map: id, facing }, ['x', 'y']),
      stepOf('rest', {}, []),
      stepOf('battle', { opponent: obj({ species: id, level: { type: 'integer', minimum: 1, maximum: 100 } }, ['species', 'level']), wait: { type: 'boolean' } }, ['opponent']),
      stepOf('deed', { kind: id, place: obj({ x: nat, y: nat }, ['x', 'y']), radius: { type: 'number', minimum: 0.5, maximum: 64 }, amount: { type: 'number', minimum: 0, maximum: 1 }, map: id }, ['kind', 'place', 'radius', 'amount']),
      stepOf('wait', { seconds: { type: 'number', minimum: 0, maximum: 60 } }, ['seconds']),
      stepOf('walk-to', { entity: id, x: nat, y: nat, speed: { type: 'number', minimum: WALK_SPEED.min, maximum: WALK_SPEED.max } }, ['entity', 'x', 'y']),
      stepOf('fade', { to: { enum: ['black', 'clear'] }, seconds: { type: 'number', minimum: 0, maximum: FADE_MAX_SECONDS } }, ['to', 'seconds']),
      stepOf('look-at', { entity: id, x: nat, y: nat }, []),
      stepOf('end', {}, []),
    ],
  },
  steps: { type: 'array', minItems: 1, maxItems: MAX_STEPS, items: ref('step') },
  trigger: {
    oneOf: [
      obj({ kind: { const: 'start' } }, ['kind']),
      obj({ kind: { const: 'interact' }, entity: id }, ['kind', 'entity']),
      obj({ kind: { const: 'enter' }, x: nat, y: nat }, ['kind', 'x', 'y']),
      obj({ kind: { const: 'flag' }, flag: { type: 'string' }, is: value }, ['kind', 'flag']),
    ],
  },
  scriptCase: obj({ when: ref('condition'), steps: ref('steps') }, ['steps'], { description: 'one branch of an entity\'s script; the first whose "when" holds runs on interaction' }),
};

/** The JSON Schema of the project's optional `flags`, `tasks` and `events`. */
export const STORY_FIELDS                                                       = {
  flags: {
    type: 'array',
    description: "declared flags (true or false) and counters (whole numbers); 'id' is unique",
    items: obj({ id, kind: { enum: ['flag', 'counter'] }, initial: value }, ['id', 'kind']),
  },
  tasks: {
    type: 'array',
    description: "named goals over flags; 'id' is unique; when its condition first holds the task is done and 'done' runs; 'map' is the map it acts on, wherever the player is when it completes (default: the map being played)",
    items: obj({ id, name: { type: 'string', minLength: 1 }, region: { oneOf: [{ type: 'string', minLength: 1 }, { type: 'null' }] }, map: id, hint: { type: 'string', minLength: 1 }, when: ref('condition'), done: ref('steps') }, ['id', 'name', 'region', 'when']),
  },
  events: {
    type: 'array',
    description: "scripts run by a trigger; 'id' is unique; 'map' is the map the event speaks of (default the start map)",
    items: obj({ id, map: id, trigger: ref('trigger'), when: ref('condition'), steps: ref('steps') }, ['id', 'trigger', 'steps']),
  },
};
