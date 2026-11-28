// The moves workshop's model: every edit to a project's moves, as commands on the shared
// stack, and the arithmetic behind the hue chart. Headless on purpose (no browser globals),
// so tests drive it in Node. A refused edit throws a sentence; a refused delete returns
// the species that still use the move.

import { effectiveness } from '../../rules/elements.js';
import {                          commandsFor, getAt, insertItemCommand, removeItemCommand, setValueCommand, updateAt } from '../commands.js';
                                                

                                                          
export const CATEGORIES                          = ['strike', 'surge', 'support'];
export const EFFECT_KINDS = ['raise', 'lower', 'mend', 'recoil']         ;
                                                       
export const EFFECT_STATS = ['force', 'guard', 'pace']         ;
export const EFFECT_TARGETS = ['self', 'foe']         ;
/** The most effects a move may carry (the project format's limit). */
export const MAX_EFFECTS = 4;

                             
                        
                         
                          
                           
 

/** A move as the editor reads it. The project may be invalid, so nothing here is promised beyond its shape. */
                          
                      
                        
                              
                         
                             
                             
                         
                                          
 

const isRecord = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v         )            => (Array.isArray(v) ? v : []);

/** The moves of a project value, tolerating a project that is not valid. */
export function readMoves(value         )            {
  if (!isRecord(value)) return [];
  return list(value.moves).filter(isRecord).map((m) => ({
    id: String(m.id ?? ''),
    name: String(m.name ?? ''),
    hue: typeof m.hue === 'number' ? m.hue : null,
    power: typeof m.power === 'number' ? m.power : 0,
    ...(typeof m.accuracy === 'number' ? { accuracy: m.accuracy } : {}),
    ...(typeof m.category === 'string' ? { category: m.category } : {}),
    ...(typeof m.uses === 'number' ? { uses: m.uses } : {}),
    effects: list(m.effects).filter(isRecord)                           ,
  }));
}

export function moveIndex(value         , id        )         {
  const at = readMoves(value).findIndex((m) => m.id === id);
  if (at < 0) throw new Error(`There is no move '${id}'.`);
  return at;
}

/** A lowercase id that fits the format, built from a name and not already in `taken`. */
export function uniqueId(name        , taken                   )         {
  let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (slug === '' || !/^[a-z]/.test(slug)) slug = `move-${slug}`.replace(/-+$/, '');
  if (!taken.includes(slug)) return slug;
  for (let n = 2; ; n++) if (!taken.includes(`${slug}-${n}`)) return `${slug}-${n}`;
}

const takenIds = (value         ) => readMoves(value).map((m) => m.id);

export function createMove(store              , name = 'New move')         {
  const trimmed = name.trim();
  if (trimmed === '') throw new Error('A move needs a name.');
  const id = uniqueId(trimmed, takenIds(store.value));
  commandsFor(store).run(insertItemCommand(`Add move ${trimmed}`, ['moves'], { id, name: trimmed, hue: null, power: 40 }));
  return id;
}

export function duplicateMove(store              , id        )         {
  const at = moveIndex(store.value, id);
  const source = (store.value                                        ).moves[at] ;
  const name = `${String(source.name)} copy`;
  const copy = { ...structuredClone(source), id: uniqueId(name, takenIds(store.value)), name };
  commandsFor(store).run(insertItemCommand(`Duplicate move ${String(source.name)}`, ['moves'], copy, at + 1));
  return copy.id;
}

export function renameMove(store              , id        , name        )       {
  const trimmed = name.trim();
  if (trimmed === '') throw new Error('A move needs a name.');
  const at = moveIndex(store.value, id);
  commandsFor(store).run(setValueCommand(`Rename move to ${trimmed}`, ['moves', at, 'name'], trimmed));
}

                           
                      
                        
                                   
 

/** The species that know a move from the start or learn it later. */
export function usersOf(value         , id        )             {
  if (!isRecord(value)) return [];
  const users             = [];
  for (const s of list(value.species).filter(isRecord)) {
    const base = { id: String(s.id ?? ''), name: String(s.name ?? s.id ?? '') };
    if (list(s.moves).includes(id)) users.push({ ...base, how: 'knows' });
    else if (list(s.learnset).filter(isRecord).some((l) => l.move === id)) users.push({ ...base, how: 'learns' });
  }
  return users;
}

                                                                                                                                         

/** Delete a move, unless a species knows or learns it: then nothing changes and the species are named. */
export function deleteMove(store              , id        )               {
  const at = moveIndex(store.value, id);
  const users = usersOf(store.value, id);
  if (users.length > 0) {
    return { ok: false, users, message: `Move '${id}' is still used by ${users.map((u) => `${u.name} (${u.how})`).join(', ')}. Take it off those species first.` };
  }
  commandsFor(store).run(removeItemCommand(`Delete move ${id}`, ['moves'], at));
  return { ok: true };
}

/** Remove the key at `path`; undo puts the parent back as it was, so the key keeps its place. */
function clearCommand(label        , path      )          {
  const parentPath = path.slice(0, -1);
  let parent         ;
  let had = false;
  return {
    label,
    apply(current) {
      parent = getAt(current, parentPath);
      had = isRecord(parent) && Object.hasOwn(parent, path[path.length - 1] );
      return had ? updateAt(current, path, undefined, true) : current;
    },
    revert(current) {
      return had ? updateAt(current, parentPath, parent) : current;
    },
  };
}

                                                                                    
const OPTIONAL                       = ['accuracy', 'category', 'uses'];

/**
 * Set one field of a move. `null` for `hue` makes the move achromatic; `undefined` for an
 * optional field removes it, so the format's default applies again. Numbers must be finite;
 * the format's ranges are the validator's to report, not this function's to clamp.
 */
export function setMoveField(store              , id        , field           , value                                    )       {
  const at = moveIndex(store.value, id);
  const path       = ['moves', at, field];
  const commands = commandsFor(store);
  if (field === 'name') return renameMove(store, id, String(value ?? ''));
  if (value === undefined) {
    if (!OPTIONAL.includes(field)) throw new Error(`A move's ${field} cannot be left out.`);
    commands.run(clearCommand(`Reset ${field} of ${id}`, path));
    return;
  }
  if (field === 'category') {
    if (!CATEGORIES.includes(value                )) throw new Error(`A category is one of ${CATEGORIES.join(', ')}, not '${String(value)}'.`);
  } else if (field === 'hue' && value === null) {
    // achromatic
  } else if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`The ${field} of a move must be a number.`);
  }
  commands.run(setValueCommand(`Set ${field} of ${id}`, path, value));
}

export const DEFAULT_EFFECT             = { kind: 'lower', stat: 'guard', amount: 1 };

export function addEffect(store              , id        , effect             = DEFAULT_EFFECT)       {
  const at = moveIndex(store.value, id);
  const have = readMoves(store.value)[at] .effects.length;
  if (have >= MAX_EFFECTS) throw new Error(`A move carries at most ${MAX_EFFECTS} effects.`);
  const commands = commandsFor(store);
  const path       = ['moves', at, 'effects'];
  const hasList = Array.isArray(((store.value                                        ).moves[at] ).effects);
  commands.run(hasList ? insertItemCommand(`Add effect to ${id}`, path, effect) : setValueCommand(`Add effect to ${id}`, path, [effect]));
}

export function removeEffect(store              , id        , index        )       {
  const at = moveIndex(store.value, id);
  commandsFor(store).run(removeItemCommand(`Remove effect ${index + 1} of ${id}`, ['moves', at, 'effects'], index));
}

                                                                

/**
 * Edit one field of an effect. Changing the kind keeps the effect coherent as one undo
 * step: raise and lower gain a stat if they have none, mend and recoil drop theirs.
 * `undefined` removes `stat` or `target`.
 */
export function setEffectField(store              , id        , index        , field             , value                             )       {
  const at = moveIndex(store.value, id);
  const effect = readMoves(store.value)[at] .effects[index];
  if (!effect) throw new Error(`Move '${id}' has no effect ${index + 1}.`);
  const path       = ['moves', at, 'effects', index];
  const commands = commandsFor(store);
  commands.group(`Edit effect ${index + 1} of ${id}`, () => {
    if (value === undefined) {
      if (field === 'kind' || field === 'amount') throw new Error(`An effect's ${field} cannot be left out.`);
      commands.run(clearCommand(`Clear ${field}`, [...path, field]));
      return;
    }
    if (field === 'amount') {
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('The amount of an effect must be a number.');
    } else if (typeof value !== 'string') {
      throw new Error(`The ${field} of an effect must be a word.`);
    } else if (field === 'kind' && !EFFECT_KINDS.includes(value              )) {
      throw new Error(`An effect kind is one of ${EFFECT_KINDS.join(', ')}, not '${value}'.`);
    } else if (field === 'stat' && !EFFECT_STATS.includes(value                                 )) {
      throw new Error(`An effect stat is one of ${EFFECT_STATS.join(', ')}, not '${value}'.`);
    } else if (field === 'target' && !EFFECT_TARGETS.includes(value                                   )) {
      throw new Error(`An effect target is one of ${EFFECT_TARGETS.join(', ')}, not '${value}'.`);
    }
    commands.run(setValueCommand(`Set effect ${field}`, [...path, field], value));
    if (field === 'kind') {
      const needsStat = value === 'raise' || value === 'lower';
      if (needsStat && effect.stat === undefined) commands.run(setValueCommand('Give the effect a stat', [...path, 'stat'], 'force'));
      if (!needsStat && effect.stat !== undefined) commands.run(clearCommand('Drop the effect stat', [...path, 'stat']));
    }
  });
}

// The hue chart --------------------------------------------------------------------------

                            
                       
                              
                                                          
                                                                
                        
                      
 

export const WHEEL_STEP = 10;

export function verdictOf(multiplier        )                       {
  const m = Math.round(multiplier * 100) / 100;
  return m > 1 ? 'advantage' : m < 1 ? 'disadvantage' : 'even';
}

/** For an attack hue (`null`: achromatic), the multiplier against each defender hue around the wheel, `step` degrees apart. */
export function hueChart(attackHue               , step = WHEEL_STEP)              {
  if (!(step > 0) || 360 % step !== 0) throw new Error(`The wheel step must divide 360 evenly, not ${String(step)}.`);
  const cells              = [];
  for (let hue = 0; hue < 360; hue += step) {
    const multiplier = effectiveness(attackHue, hue);
    cells.push({ hue, multiplier, verdict: verdictOf(multiplier), from: ((hue - step / 2) * Math.PI) / 180, to: ((hue + step / 2) * Math.PI) / 180 });
  }
  return cells;
}

                              
                      
                        
                              
                                                               
                              
 

/** The roster's species with what the attack hue does to each. */
export function speciesMarks(value         , attackHue               )                {
  if (!isRecord(value)) return [];
  return list(value.species).filter(isRecord).map((s) => {
    const hue = typeof s.hue === 'number' ? s.hue : null;
    return { id: String(s.id ?? ''), name: String(s.name ?? s.id ?? ''), hue, multiplier: effectiveness(attackHue, hue) };
  });
}

/** The hue under a point of the wheel (clockwise from the top, in [0, 360)), or null at the centre. */
export function hueAtPoint(x        , y        , cx        , cy        , deadRadius = 1)                {
  const dx = x - cx;
  const dy = y - cy;
  if (Math.hypot(dx, dy) < deadRadius) return null;
  const degrees = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return ((degrees % 360) + 360) % 360;
}

/** Where a hue sits on a circle of radius `r` about (cx, cy): clockwise from the top. */
export function pointOnWheel(hue        , r        , cx        , cy        )                           {
  const a = (hue * Math.PI) / 180;
  return { x: cx + Math.sin(a) * r, y: cy - Math.cos(a) * r };
}

/** Parse a validation path into a move index and the rest: `moves[1].effects[0].amount` gives `{ index: 1, rest: 'effects[0].amount' }`. */
export function parseFocus(focus                    )                                         {
  const m = focus === undefined ? null : /^moves\[(\d+)\](?:\.(.+))?$/.exec(focus);
  return m ? { index: Number(m[1]), rest: m[2] ?? '' } : null;
}
