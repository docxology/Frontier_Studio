// A challenger on a map entity: a person who battles on sight (docs/PROJECT_FORMAT.md). This
// module checks the shape of the `challenger` block (used by `validateMap`) and, with a
// project's species and flags in hand, what it refers to (used by `checkStory`).

                                                      

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v         , min        , max        )              => Number.isInteger(v) && (v          ) >= min && (v          ) <= max;
const isText = (v         )              => typeof v === 'string' && v !== '';

/** A challenger block as the map file stores it. The world layer's `ChallengerDef` has the same shape. */
                                  
                         
                                                                                  
                                               
                          
                         
                        
 

export const CHALLENGER_FIELDS = ['sight', 'party', 'skill', 'before', 'after', 'flag']         ;
export const CHALLENGER_SKILLS = ['novice', 'steady', 'keen']         ;
export const MAX_SIGHT = 12;
export const MAX_CHALLENGER_PARTY = 6;
/** The levels a creature can have; see MAX_LEVEL in src/rules/creature.ts, which a project may not exceed. */
export const MAX_CHALLENGER_LEVEL = 50;

/** Problems in the shape of a `challenger` block. */
export function checkChallenger(value         , path        , bad        )       {
  if (!isObject(value)) return bad(path, 'expected { "sight", "party", "skill", "before", "after", "flag" }');
  for (const key of Object.keys(value)) if (!(CHALLENGER_FIELDS                     ).includes(key)) bad(`${path}.${key}`, `not a field of a challenger; the fields are ${CHALLENGER_FIELDS.join(', ')}`);
  if (!isInt(value.sight, 1, MAX_SIGHT)) bad(`${path}.sight`, `a number of tiles from 1 to ${MAX_SIGHT} is required`);
  if (!Array.isArray(value.party) || value.party.length < 1 || value.party.length > MAX_CHALLENGER_PARTY) bad(`${path}.party`, `a list of 1 to ${MAX_CHALLENGER_PARTY} creatures is required`);
  else value.party.forEach((c, i) => {
    const at = `${path}.party[${i}]`;
    if (!isObject(c)) return bad(at, 'expected { "species": an id, "level": a number }');
    for (const key of Object.keys(c)) if (key !== 'species' && key !== 'level') bad(`${at}.${key}`, 'not a field of a party member; a member has species and level');
    if (!isText(c.species)) bad(`${at}.species`, 'a species id is required');
    if (!isInt(c.level, 1, MAX_CHALLENGER_LEVEL)) bad(`${at}.level`, `a level from 1 to ${MAX_CHALLENGER_LEVEL} is required`);
  });
  if (!(CHALLENGER_SKILLS                      ).includes(value.skill)) bad(`${path}.skill`, `one of ${CHALLENGER_SKILLS.join(', ')}`);
  for (const key of ['before', 'after']) if (!isText(value[key])) bad(`${path}.${key}`, 'the words said, a non-empty text, are required');
  if (typeof value.flag !== 'string' || !/^[a-z][a-z0-9-]*$/.test(value.flag)) bad(`${path}.flag`, 'the id of a flag that records the defeat is required');
}

/** What a challenger names: its species must exist and its flag must be a declared flag (not a counter). Shape problems are not repeated here. */
export function checkChallengerRefs(value         , path        , species                     , flags                                         , bad        )       {
  if (!isObject(value)) return;
  if (Array.isArray(value.party)) {
    value.party.forEach((c, i) => {
      if (isObject(c) && isText(c.species) && !species.has(c.species)) bad(`${path}.party[${i}].species`, `the project has no species with the id '${c.species}'`);
    });
  }
  if (isText(value.flag)) {
    const kind = flags.get(value.flag);
    if (kind === undefined) bad(`${path}.flag`, `the project declares no flag '${value.flag}'; declare it in "flags" so the defeat can be recorded`);
    else if (kind !== 'flag') bad(`${path}.flag`, `'${value.flag}' is a counter; a defeat is recorded by a flag`);
  }
}
