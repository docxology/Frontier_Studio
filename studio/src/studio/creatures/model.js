// The creature workshop's model: reads the roster out of the project value, and builds the
// commands (for the command stack) that change it. Pure, so it is tested in Node. Every edit
// is checked first and either yields a command or a sentence saying why not; nothing here
// throws for a request a person could make. The project value may be broken (it is the
// creator's work in progress), so reads are defensive and never assume a shape.

import {                            DEFAULT_YIELD, MAX_LEVEL, STAT_NAMES, derivedStats, movesAtLevel } from '../../rules/creature.js';
import { effectiveness } from '../../rules/elements.js';
import {               insertItemCommand, removeItemCommand, setValueCommand } from '../commands.js';

/** The most learnset rows the project format allows. */
export const MAX_LEARNSET = 32;
export const MIN_LEARN_LEVEL = 2;
export const MAX_STAT = 255;

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v         , lo        , hi        )              => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** One species as the workshop shows it. `index` is its place in the project's `species` list. */
                              
                         
                      
                        
                              
                        
                                    
                                                                                  
                                                                              
                               
                             
                                                                                        
                                 
 

const statOf = (stats         , key          )         => (isObject(stats) && typeof stats[key] === 'number' ? (stats[key]          ) : 1);

/** Every species of the project, in order. A malformed entry still appears, with plain fallbacks; the validation panel reports it. */
export function readRoster(value         )                {
  const list = isObject(value) && Array.isArray(value.species) ? value.species : [];
  return list.map((raw, index) => {
    const s = isObject(raw) ? raw : {};
    const learnset = Array.isArray(s.learnset)
      ? s.learnset.filter(isObject).map(row => ({ level: typeof row.level === 'number' ? row.level : MIN_LEARN_LEVEL, move: typeof row.move === 'string' ? row.move : '' }))
      : [];
    return {
      index,
      id: typeof s.id === 'string' ? s.id : '',
      name: typeof s.name === 'string' ? s.name : '',
      hue: typeof s.hue === 'number' ? s.hue : null,
      stats: { vigor: statOf(s.stats, 'vigor'), force: statOf(s.stats, 'force'), guard: statOf(s.stats, 'guard'), pace: statOf(s.stats, 'pace') },
      moves: Array.isArray(s.moves) ? s.moves.filter((m)              => typeof m === 'string') : [],
      learnset,
      yieldWeight: typeof s.yield === 'number' ? s.yield : DEFAULT_YIELD,
      hasYield: typeof s.yield === 'number',
      sprite: typeof s.sprite === 'string' ? s.sprite : null,
    };
  });
}

/** The ids and names of the project's moves, for the pickers. */
export function readMoves(value         )                                                     {
  const list = isObject(value) && Array.isArray(value.moves) ? value.moves : [];
  return list.filter(isObject).filter(m => typeof m.id === 'string').map(m => ({ id: m.id          , name: typeof m.name === 'string' ? m.name : (m.id          ), hue: typeof m.hue === 'number' ? m.hue : null }));
}

/** A species id from a name: lowercase letters, digits and hyphens, starting with a letter, unused in `taken`. */
export function speciesIdFor(name        , taken                  )         {
  const used = new Set(taken);
  let slug = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (slug === '') slug = 'species';
  else if (!/^[a-z]/.test(slug)) slug = `species-${slug}`;
  if (!used.has(slug)) return slug;
  for (let n = 2; ; n++) if (!used.has(`${slug}-${n}`)) return `${slug}-${n}`;
}

/** What an edit produces: a command for the stack, or the reason it was refused. */
                  
                                                                                                                                       
                                                                                                

const refuse = (reason        , references                       )       => ({ ok: false, reason, ...(references ? { references } : {}) });
const accept = (command         , id         )       => ({ ok: true, command, ...(id !== undefined ? { id } : {}) });

const find = (value         , id        )                          => readRoster(value).find(s => s.id === id);

/** A place in the project that names a species. */
                            
                                                                          
                        
                               
 

/**
 * Everything that refers to the species `id`. Nothing in format version 2 does yet; encounter tables
 * will, as a top-level optional `encounters` list whose entries (at any depth) name a `species`.
 * The search is deliberately loose about the exact shape: any `species` key under `encounters`
 * that holds the id, or a list containing it, counts. `maps` are the project's map files by name:
 * the entities in them (a challenger's `party`) are searched too.
 */
export function findReferences(value         , id        , maps                                    = {})              {
  const out              = [];
  if (!isObject(value)) return out;
  const walk = (node         , path        )       => {
    if (Array.isArray(node)) node.forEach((item, i) => walk(item, `${path}[${i}]`));
    else if (isObject(node)) {
      for (const [key, child] of Object.entries(node)) {
        const at = `${path}.${key}`;
        if (key === 'species' && (child === id || (Array.isArray(child) && child.includes(id)))) out.push({ path: at, description: `${what} at ${at}` });
        else walk(child, at);
      }
    }
  };
  // Everywhere the format can name a species: encounter tables, the starting party, and battles in scripted events and tasks.
  let what = 'an encounter entry';
  if (value.encounters !== undefined) walk(value.encounters, 'encounters');
  what = 'a starting party member';
  if (value.start !== undefined) walk(value.start, 'start');
  what = 'a scripted battle';
  if (value.events !== undefined) walk(value.events, 'events');
  if (value.tasks !== undefined) walk(value.tasks, 'tasks');
  // Challengers' parties (and any other entity that names a species) live in the map files.
  for (const [name, map] of Object.entries(maps)) {
    if (!isObject(map) || !Array.isArray(map.entities)) continue;
    what = "a challenger's party member";
    walk(map.entities, `maps.${name}.entities`);
  }
  return out;
}

const speciesPath = (index        , ...rest                     ) => ['species', index, ...rest];

// ---- Species: create, duplicate, rename, delete -----------------------------------------

/** A new species with a unique id derived from `name`: achromatic, 40 in every stat, starting with the project's first move. */
export function createSpecies(value         , name        )       {
  const clean = name.trim();
  if (clean === '') return refuse('A species needs a name.');
  if (!isObject(value) || !Array.isArray(value.species)) return refuse('This project has no species list to add to.');
  const move = readMoves(value)[0];
  if (!move) return refuse('Every species starts with at least one move, and this project has none. Add a move in the Moves workshop first.');
  const id = speciesIdFor(clean, readRoster(value).map(s => s.id));
  const species = { id, name: clean, hue: null, stats: { vigor: 40, force: 40, guard: 40, pace: 40 }, moves: [move.id] };
  return accept(insertItemCommand(`Add species ${clean}`, ['species'], species), id);
}

/** A copy of species `id` placed after it, named "<name> copy" (numbered when that is taken), with its own unique id. */
export function duplicateSpecies(value         , id        )       {
  const source = find(value, id);
  if (!source) return refuse(`There is no species '${id}' to duplicate.`);
  const roster = readRoster(value);
  const names = new Set(roster.map(s => s.name));
  let name = `${source.name} copy`;
  for (let n = 2; names.has(name); n++) name = `${source.name} copy ${n}`;
  const raw = (value                          ).species[source.index];
  const copy = { ...(structuredClone(raw)                           ), id: speciesIdFor(name, roster.map(s => s.id)), name };
  return accept(insertItemCommand(`Duplicate species ${source.name}`, ['species'], copy, source.index + 1), copy.id          );
}

/** Change the name only. The id stays, because other parts of the project name the species by it. */
export function renameSpecies(value         , id        , name        )       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}'.`);
  const clean = name.trim();
  if (clean === '') return refuse('A species needs a name.');
  return accept(setValueCommand(`Rename species ${s.name} to ${clean}`, speciesPath(s.index, 'name'), clean), id);
}

/** Delete species `id`, unless something refers to it: then the refusal carries every reference. */
export function deleteSpecies(value         , id        , maps                                    = {})       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}' to delete.`);
  const references = findReferences(value, id, maps);
  if (references.length > 0) {
    return refuse(`${s.name} cannot be deleted: ${references.length === 1 ? 'something refers' : `${references.length} places refer`} to it (${references.map(r => r.path).join(', ')}). Change those first.`, references);
  }
  return accept(removeItemCommand(`Delete species ${s.name}`, ['species'], s.index), id);
}

// ---- Species: fields ------------------------------------------------------------------

/** Set the hue in degrees (0 up to but not including 360), or `null` for achromatic. */
export function setHue(value         , id        , hue               )       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}'.`);
  if (hue !== null && !(typeof hue === 'number' && Number.isFinite(hue) && hue >= 0 && hue < 360)) return refuse('A hue is a number of degrees from 0 up to, not including, 360, or achromatic.');
  return accept(setValueCommand(`Set ${s.name}'s hue to ${hue === null ? 'achromatic' : hue}`, speciesPath(s.index, 'hue'), hue), id);
}

export function setStat(value         , id        , stat          , amount        )       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}'.`);
  if (!STAT_NAMES.includes(stat)) return refuse(`'${stat}' is not a stat; the stats are ${STAT_NAMES.join(', ')}.`);
  if (!isInt(amount, 1, MAX_STAT)) return refuse(`${stat} is a whole number from 1 to ${MAX_STAT}.`);
  return accept(setValueCommand(`Set ${s.name}'s ${stat} to ${amount}`, speciesPath(s.index, 'stats', stat), amount), id);
}

export function setYield(value         , id        , amount        )       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}'.`);
  if (!isInt(amount, 1, MAX_STAT)) return refuse(`Yield is a whole number from 1 to ${MAX_STAT}.`);
  return accept(setValueCommand(`Set ${s.name}'s yield to ${amount}`, speciesPath(s.index, 'yield'), amount), id);
}

const knownMove = (value         , move        )          => readMoves(value).some(m => m.id === move);

/** Replace the starting moves wholesale: at least one, each an existing move, none twice. */
export function setStartingMoves(value         , id        , moves                   )       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}'.`);
  if (moves.length === 0) return refuse('A species starts with at least one move.');
  for (const m of moves) if (!knownMove(value, m)) return refuse(`There is no move '${m}' in this project.`);
  if (new Set(moves).size !== moves.length) return refuse('A starting move is listed twice.');
  return accept(setValueCommand(`Set ${s.name}'s starting moves`, speciesPath(s.index, 'moves'), [...moves]), id);
}

const checkRow = (value         , level        , move        )                => {
  if (!isInt(level, MIN_LEARN_LEVEL, MAX_LEVEL)) return `A learnset level is a whole number from ${MIN_LEARN_LEVEL} to ${MAX_LEVEL}.`;
  if (!knownMove(value, move)) return `There is no move '${move}' in this project.`;
  return null;
};

/** Add a learnset row. A species that has no `learnset` yet gets one. */
export function addLearnsetRow(value         , id        , level        , move        )       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}'.`);
  const bad = checkRow(value, level, move);
  if (bad) return refuse(bad);
  if (s.learnset.length >= MAX_LEARNSET) return refuse(`A learnset holds at most ${MAX_LEARNSET} rows.`);
  const row = { level, move };
  const label = `Teach ${s.name} ${move} at level ${level}`;
  const hasList = Array.isArray(((value                          ).species[s.index]                           ).learnset);
  return accept(hasList ? insertItemCommand(label, speciesPath(s.index, 'learnset'), row) : setValueCommand(label, speciesPath(s.index, 'learnset'), [row]), id);
}

export function setLearnsetRow(value         , id        , row        , level        , move        )       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}'.`);
  if (!Number.isInteger(row) || row < 0 || row >= s.learnset.length) return refuse(`${s.name} has no learnset row ${row + 1}.`);
  const bad = checkRow(value, level, move);
  if (bad) return refuse(bad);
  return accept(setValueCommand(`Change ${s.name}'s learnset row ${row + 1}`, speciesPath(s.index, 'learnset', row), { level, move }), id);
}

export function removeLearnsetRow(value         , id        , row        )       {
  const s = find(value, id);
  if (!s) return refuse(`There is no species '${id}'.`);
  if (!Number.isInteger(row) || row < 0 || row >= s.learnset.length) return refuse(`${s.name} has no learnset row ${row + 1}.`);
  return accept(removeItemCommand(`Remove ${s.name}'s learnset row ${row + 1}`, speciesPath(s.index, 'learnset'), row), id);
}

// ---- What the chart and the wheel show -------------------------------------------------

                          
                         
                        
 

const NO_QUIRK        = { vigor: 0, force: 0, guard: 0, pace: 0 };

/** The derived stats at each level from 1 to MAX_LEVEL for an individual with no variation. */
export function statTable(entry                            )            {
  return Array.from({ length: MAX_LEVEL }, (_, i) => ({ level: i + 1, stats: derivedStats(entry.stats, NO_QUIRK, i + 1) }));
}

/** The moves the species knows at a level, by the rules' own selection (the latest four). */
export function movesKnownAt(entry             , level        )           {
  return movesAtLevel({ id: entry.id, stats: entry.stats, moves: entry.moves, learnset: entry.learnset }, level);
}

                                                            
export const verdictOf = (multiplier        )          => (multiplier > 1.1 ? 'advantage' : multiplier < 0.9 ? 'disadvantage' : 'even');

                            
                      
                        
                              
                             
                                                                                                              
                                
                                                                                               
                                 
                            
 

/** Every species placed against the selected one: how well each does against it, and how well it does against each. */
export function wheelPlacements(roster                        , selectedId               )              {
  const chosen = roster.find(s => s.id === selectedId);
  return roster.map(s => {
    const isSelected = s.id === selectedId;
    const over = chosen && !isSelected ? effectiveness(s.hue, chosen.hue) : 1;
    const under = chosen && !isSelected ? effectiveness(chosen.hue, s.hue) : 1;
    return { id: s.id, name: s.name, hue: s.hue, selected: isSelected, overSelected: over, underSelected: under, verdict: verdictOf(over) };
  });
}

/** The nearest other coloured species on the wheel to `entry`, and the gap in degrees (0 to 180). Null when there is none. */
export function nearestHue(roster                        , entry             )                                                       {
  if (entry.hue === null) return null;
  let best                                     = null;
  for (const s of roster) {
    if (s.id === entry.id || s.hue === null) continue;
    const gap = Math.abs(((((s.hue - entry.hue) % 360) + 540) % 360) - 180);
    if (best === null || gap < best.gap) best = { id: s.id, gap };
  }
  return best;
}

/** A point on a hue wheel: 0 degrees at the top, increasing clockwise. */
export function wheelPoint(hue        , radius        , cx        , cy        )                           {
  const a = ((hue - 90) * Math.PI) / 180;
  return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
}

/** A validation path such as `species[2].stats.pace` split into the species position and the field path (empty for the whole species). */
export function parseFocus(path                    )                                                            {
  const m = path === undefined ? null : /^species\[(\d+)\](?:\.(.+))?$/.exec(path);
  return m ? { index: Number(m[1]), field: m[2] ?? '' } : null;
}
