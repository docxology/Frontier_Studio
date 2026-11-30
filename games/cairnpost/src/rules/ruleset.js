// The numbers of the game that a project may tune without code: how far the player sees, how far a beacon
// reaches, the odds of an attunement, the level cap, the party size and the experience curve. `DEFAULT_RULES`
// holds today's values, each the constant of the file that owns it; a project's `rules` block overrides some of
// them, and a difficulty preset overrides the few that are safe to change in the middle of a game. Pure data and
// pure functions; the reasons for the defaults are in docs/RULES.md and the shape in docs/PROJECT_FORMAT.md.

import { CAPTURE_CEILING, CAPTURE_FLOOR, ACCORD_WEIGHT, FAMILIARITY_WEIGHT, WEAKNESS_WEIGHT,                    } from './capture.js';
import { DEFAULT_EXPERIENCE_CURVE, MAX_LEVEL,                      } from './creature.js';
import { PARTY_SIZE } from './party.js';

/** The rules in force for a game. Every field has a default, so a game that sets none plays as it always did. */
                        
                                                                         
                               
                                                          
                                
                                                                                                                              
                                  
                                                                               
                            
                                                                
                             
                                                                                                 
                                       
                                                                                       
                             
                                                                            
                                  
 

export const DEFAULT_RULES        = {
  sightRadius: 4.5,
  beaconRadius: 8,
  capture: { floor: CAPTURE_FLOOR, ceiling: CAPTURE_CEILING, weights: { weakness: WEAKNESS_WEIGHT, accord: ACCORD_WEIGHT, familiarity: FAMILIARITY_WEIGHT } },
  levelCap: MAX_LEVEL,
  partySize: PARTY_SIZE,
  experience: DEFAULT_EXPERIENCE_CURVE,
  foeDamage: 100,
  experienceGain: 100,
};

                                                                                     

/** What a project writes in `rules`: any field of `Rules`, and inside a nested one any part of it. */
                                   

/** What a difficulty preset may change: the rules that bear on play, not those that shape a saved party (the level cap, the party size and the curve). */
                                                                                        

/** The ranges the validator and the JSON Schema share; `[min, max]` is inclusive. */
export const RULE_RANGES = {
  sightRadius: [1, 12],
  beaconRadius: [1, 16],
  captureFloor: [0, 0.5],
  captureCeiling: [0.5, 1],
  weight: [0, 1],
  levelCap: [2, MAX_LEVEL],
  partySize: [1, PARTY_SIZE],
  quadratic: [0, 50],
  linear: [0, 50],
  foeDamage: [25, 300],
  experienceGain: [25, 400],
}         ;

/** The most difficulty presets a project lists. */
export const MAX_DIFFICULTIES = 6;

/** How far apart the three capture weights may be from summing to 1. */
export const WEIGHT_SUM_TOLERANCE = 1e-6;

const merge =                   (base   , over                     )    => {
  if (over === undefined) return base;
  const out                          = { ...(base                           ) };
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined) continue;
    const was = out[key];
    out[key] = typeof value === 'object' && value !== null && typeof was === 'object' && was !== null ? merge(was, value                ) : value;
  }
  return out     ;
};

/** The rules a project's `rules` block makes: the defaults with its values over them. */
export const resolveRules = (rules           )        => merge(DEFAULT_RULES, rules);

/** What a project declares about its rules: the base block and the named presets. */
                           
                                         
                       
                                                                                           
                                                                                       
 

export const DEFAULT_RULEBOOK           = { base: DEFAULT_RULES, presets: [] };

/** The rulebook of a project's `rules` and `difficulties` values (as `Project` holds them). */
export const rulebookOf = (project                                                                                                                           )           =>
  ({ base: resolveRules(project.rules), presets: (project.difficulties ?? []).map(d => ({ id: d.id, rules: d.rules })) });

/** The rules for a difficulty id: the base rules with the preset's changes over them. An absent or unknown id means the standard, the base rules. */
export function rulesFor(book          , difficulty         )        {
  const preset = difficulty === undefined ? undefined : book.presets.find(p => p.id === difficulty);
  return preset === undefined ? book.base : merge(book.base, preset.rules            );
}

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);

/** What the schema cannot say about a `rules` block (or a preset's): the capture weights sum to 1, the floor is below the ceiling and the curve asks for something. Path-and-message pairs; none when the block is sound. */
export function rulesProblems(rules         , path        )                                      {
  const problems                                      = [];
  if (!isObject(rules)) return problems;
  const capture = isObject(rules.capture) ? rules.capture : undefined;
  if (capture !== undefined) {
    const w = isObject(capture.weights) ? capture.weights : undefined;
    if (w !== undefined) {
      const parts = (['weakness', 'accord', 'familiarity']         ).map(k => w[k]);
      if (parts.every(p => typeof p === 'number') && Math.abs((parts            ).reduce((a, b) => a + b, 0) - 1) > WEIGHT_SUM_TOLERANCE) {
        problems.push({ path: `${path}.capture.weights`, message: 'the three capture weights must add up to 1' });
      }
    }
    const floor = typeof capture.floor === 'number' ? capture.floor : DEFAULT_RULES.capture.floor;
    const ceiling = typeof capture.ceiling === 'number' ? capture.ceiling : DEFAULT_RULES.capture.ceiling;
    if ((capture.floor !== undefined || capture.ceiling !== undefined) && floor >= ceiling) {
      problems.push({ path: `${path}.capture`, message: `the capture floor (${floor}) must be below the ceiling (${ceiling})` });
    }
  }
  const curve = isObject(rules.experience) ? rules.experience : undefined;
  if (curve !== undefined) {
    const q = typeof curve.quadratic === 'number' ? curve.quadratic : DEFAULT_RULES.experience.quadratic;
    const l = typeof curve.linear === 'number' ? curve.linear : DEFAULT_RULES.experience.linear;
    if (q + l < 1) problems.push({ path: `${path}.experience`, message: 'the experience curve must ask for something: quadratic and linear cannot both be 0' });
  }
  return problems;
}
