// The party, the storage behind it and what the player knows of each species.
// Every function here is pure: it returns a new value and never changes its input.
// The reasons for the numbers are in docs/RULES.md.

                                              
import { MAX_LEVEL } from './creature.js';

/** The party holds at most this many creatures. */
export const PARTY_SIZE = 6;
/** Storage holds at most this many. */
export const STORAGE_SIZE = 60;
/** A captured species becomes mastered when a creature of it reaches this level. */
export const MASTERY_LEVEL = 20;

                         
                                      
                                        
 

export const EMPTY_ROSTER         = { party: [], storage: [] };

/** A change that was allowed, or the plain-language reason it was not. */
                                                                                                                      

const refuse = (reason        )         => ({ ok: false, reason });
const accept = (party                     , storage                     )         => ({ ok: true, roster: { party, storage } });

/** True when the creature can still act: it has not fainted. */
export const canAct = (creature          )          => creature.vigor > 0;
/** True when at least one creature in the list can act. */
export const anyCanAct = (creatures                     )          => creatures.some(canAct);

const without =    (list              , at        )      => list.filter((_, i) => i !== at);
const inRange = (list                    , at        )          => Number.isInteger(at) && at >= 0 && at < list.length;

                                                                                                                                                               

/** Adds a creature to the party, or to storage when the party is full, and says which. Refuses when both are full. `size` is the party's room (PARTY_SIZE unless the game's rules lower it). */
export function addCreature(roster        , creature          , size         = PARTY_SIZE)            {
  if (roster.party.length < size) return { ok: true, roster: { party: [...roster.party, creature], storage: roster.storage }, placed: 'party' };
  if (roster.storage.length < STORAGE_SIZE) return { ok: true, roster: { party: roster.party, storage: [...roster.storage, creature] }, placed: 'storage' };
  return { ok: false, reason: `the party (${size}) and storage (${STORAGE_SIZE}) are both full` };
}

/** Moves the party member at `from` to position `to`; the ones between shift by one. */
export function reorder(roster        , from        , to        )         {
  if (!inRange(roster.party, from)) return refuse(`there is no party member at position ${from}`);
  if (!inRange(roster.party, to)) return refuse(`there is no party position ${to}`);
  const party = without(roster.party, from);
  party.splice(to, 0, roster.party[from] );
  return accept(party, roster.storage);
}

/** Sends a party member to storage. Refuses when it is the last able creature in the party, or storage is full. */
export function moveToStorage(roster        , at        )         {
  if (!inRange(roster.party, at)) return refuse(`there is no party member at position ${at}`);
  if (roster.storage.length >= STORAGE_SIZE) return refuse(`storage is full (${STORAGE_SIZE})`);
  const party = without(roster.party, at);
  if (!anyCanAct(party)) return refuse('the party needs at least one creature able to act');
  return accept(party, [...roster.storage, roster.party[at] ]);
}

/** Brings a stored creature into the party. Refuses when the party is full. */
export function moveToParty(roster        , at        , size         = PARTY_SIZE)         {
  if (!inRange(roster.storage, at)) return refuse(`there is no stored creature at position ${at}`);
  if (roster.party.length >= size) return refuse(`the party is full (${size})`);
  return accept([...roster.party, roster.storage[at] ], without(roster.storage, at));
}

/**
 * Lets a creature go for good. From the party it refuses the last creature, and one whose going
 * would leave nobody able to act; from storage it always works.
 */
export function release(roster        , from                     , at        )         {
  if (from === 'storage') {
    if (!inRange(roster.storage, at)) return refuse(`there is no stored creature at position ${at}`);
    return accept(roster.party, without(roster.storage, at));
  }
  if (!inRange(roster.party, at)) return refuse(`there is no party member at position ${at}`);
  if (roster.party.length === 1) return refuse('the last creature cannot be released');
  const party = without(roster.party, at);
  if (!anyCanAct(party)) return refuse('the party needs at least one creature able to act');
  return accept(party, roster.storage);
}

/** What a display needs to know about a creature that the rules do not hold. */
                               
                        
                            
 

                             
                        
                           
                        
                         
                         
                            
                            
 

                                
                                        
                             
                          
                               
                             
 

/** One row per party member and the counts, for a screen to show. */
export function summarize(roster        , info                                      , size         = PARTY_SIZE)                {
  return {
    party: roster.party.map((c, slot) => {
      const i = info(c);
      return { slot, species: c.species, name: i.name, level: c.level, vigor: c.vigor, maxVigor: i.maxVigor, fainted: !canAct(c) };
    }),
    partyFree: size - roster.party.length,
    stored: roster.storage.length,
    storageFree: STORAGE_SIZE - roster.storage.length,
    ableToAct: roster.party.filter(canAct).length,
  };
}

// ---- Knowledge of species ----------------------------------------------------

                                                                        
export const KNOWLEDGE_LEVELS                            = ['unmet', 'seen', 'captured', 'mastered'];

/** What is known of one species. `value` is the number the reveal draws it with, from 0 to 1. */
                                   
                                 
                         
 

/** Knowledge by species id. A species that is absent is unmet. */
                                                                       

/** The lowest value of each level, and for seen the step a further sighting adds below the next level. */
export const SEEN_VALUE = 0.2;
export const SEEN_STEP = 0.05;
export const SEEN_CEILING = 0.45;
export const CAPTURED_VALUE = 0.5;
export const MASTERED_VALUE = 1;

export const UNMET                   = { level: 'unmet', value: 0 };

export const knowledgeOf = (book               , species        )                   => book[species] ?? UNMET;

const rank = (level                )         => KNOWLEDGE_LEVELS.indexOf(level);
const set = (book               , species        , k                  )                => ({ ...book, [species]: k });

/** The species was seen: unmet becomes seen, and each further sighting adds a little until the ceiling. Captured and mastered stay. */
export function recordSighting(book               , species        )                {
  const k = knowledgeOf(book, species);
  if (k.level === 'unmet') return set(book, species, { level: 'seen', value: SEEN_VALUE });
  if (k.level === 'seen') return set(book, species, { level: 'seen', value: Math.min(SEEN_CEILING, k.value + SEEN_STEP) });
  return book;
}

/** A creature of the species was captured: unmet or seen becomes captured. A mastered species stays mastered. */
export function recordCapture(book               , species        )                {
  const k = knowledgeOf(book, species);
  if (rank(k.level) >= rank('captured')) return book;
  return set(book, species, { level: 'captured', value: CAPTURED_VALUE });
}

/**
 * A creature of a captured species reached `creatureLevel`. Mastery means a captured creature of the
 * species at MASTERY_LEVEL or higher. Anything lower, or a species not yet captured, changes nothing.
 */
export function recordMastery(book               , species        , creatureLevel        )                {
  const k = knowledgeOf(book, species);
  if (k.level !== 'captured' || creatureLevel < MASTERY_LEVEL) return book;
  return set(book, species, { level: 'mastered', value: MASTERED_VALUE });
}

/** Updates knowledge from what is held: every creature's species is at least captured, and a high enough level masters it. */
export function noteHeld(book               , creatures                     )                {
  let out = book;
  for (const c of creatures) out = recordMastery(recordCapture(out, c.species), c.species, c.level);
  return out;
}

// ---- Checking a loaded roster ------------------------------------------------

const isObj = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v         )              => typeof v === 'number' && Number.isFinite(v);

/** Every reason `value` is not a creature; empty when it is one. */
export function creatureProblems(value         , path        )           {
  if (!isObj(value)) return [`${path} must be an object`];
  const why           = [];
  if (typeof value.species !== 'string' || value.species === '') why.push(`${path}.species must be a species id`);
  if (!Number.isInteger(value.level) || (value.level          ) < 1 || (value.level          ) > MAX_LEVEL) why.push(`${path}.level must be a whole number from 1 to ${MAX_LEVEL}`);
  if (!isNum(value.experience) || value.experience < 0) why.push(`${path}.experience must be zero or more`);
  if (!isNum(value.vigor) || value.vigor < 0) why.push(`${path}.vigor must be zero or more`);
  const moves = value.moves;
  if (!Array.isArray(moves) || moves.some(m => !isObj(m) || typeof m.id !== 'string' || !isNum(m.uses) || m.uses < 0)) why.push(`${path}.moves must list moves with an id and uses left`);
  if (value.pending !== undefined && (!Array.isArray(value.pending) || value.pending.length === 0 || value.pending.some(m => typeof m !== 'string' || m === ''))) why.push(`${path}.pending must list the ids of moves waiting to be learned`);
  const v = value.variation;
  if (!isObj(v) || (['vigor', 'force', 'guard', 'pace']         ).some(k => !isNum(v[k]))) why.push(`${path}.variation must give vigor, force, guard and pace`);
  return why;
}

/** Every reason a saved roster and knowledge book do not hold together; empty when they do. */
export function rosterProblems(data                                                                                        , size         = PARTY_SIZE)           {
  const why           = [];
  const list = (name                     , max        ) => {
    const v = data[name];
    if (v === undefined) return;
    if (!Array.isArray(v)) return void why.push(`${name} must be a list`);
    if (v.length > max) why.push(`${name} holds ${v.length} creatures, but at most ${max} fit`);
    v.forEach((c, i) => why.push(...creatureProblems(c, `${name}[${i}]`)));
  };
  list('party', size);
  list('storage', STORAGE_SIZE);
  const k = data.knowledge;
  if (k !== undefined) {
    if (!isObj(k)) why.push('knowledge must be an object');
    else {
      for (const [id, entry] of Object.entries(k)) {
        if (!isObj(entry) || !KNOWLEDGE_LEVELS.includes(entry.level                  ) || !isNum(entry.value) || entry.value < 0 || entry.value > 1) {
          why.push(`knowledge['${id}'] must have a level (${KNOWLEDGE_LEVELS.join(', ')}) and a value from 0 to 1`);
        }
      }
    }
  }
  return why;
}
