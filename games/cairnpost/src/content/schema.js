// The project format described once, as data. `validateProject` (project.ts) and
// docs/project.schema.json (tools/schema.mjs) are both derived from this, so they
// cannot disagree. Change the format here and nowhere else.

import { MAX_LEVEL } from '../rules/creature.js';
import { PARTY_SIZE } from '../rules/party.js';
import { MAX_DIFFICULTIES, RULE_RANGES as R } from '../rules/ruleset.js';
import { MUSIC_JSON } from '../core/music.js';
import { STORY_DEFS, STORY_FIELDS } from './script.js';
import { PRESENTATION_JSON } from './presentation.js';

                  
                                                                                                    
                                                                                                           
                                                                                    
                                                                                                        
                                                                                                     
                                                                         
                                                    
                                                          
                                                                                  
                                                                                  
                                                                          
                                                            
                                                                                   
                                                                           
                                                                              
                                                                              
                                                                                                          
                                                                                                                                                            
                                                                                                                                                                  
                                                                                                                                                                                      

const string = (message = 'a non-empty string is required')       => ({ kind: 'string', message });
const idString       = { kind: 'string', pattern: '^[a-z][a-z0-9-]*$', message: 'a lowercase id is required' };
const integer = (min        , max                    , message        )       => ({ kind: 'integer', min, ...(max === undefined ? {} : { max }), message });
const hue = (nullable         )       => ({ kind: 'hue', nullable, message: nullable ? 'a hue in [0, 360) or null is required' : 'a hue in [0, 360) is required' });
const object = (fields                      , message = 'an object is required')       => ({ kind: 'object', fields, message });

/** The optional palette of a region (src/core/palette.ts): how other hues open, and a mist tint. */
const regionOrder       = object({
  mode: { kind: 'string', pattern: '^(both|clockwise|counter|bands)$', message: "'both', 'clockwise', 'counter' or 'bands' is required" },
  bands: { kind: 'optional', of: { kind: 'array', min: 1, max: 12, message: 'between 1 and 12 hue bands are required', items: object({ from: hue(false), to: hue(false) }) } },
});
const regionMist       = object({ hue: hue(false), strength: { kind: 'number', min: 0, max: 0.3, message: 'a number from 0 to 0.3 is required' } });

/** The optional music of a region (src/core/music.ts): a loop of voices of notes, checked by `regionMusicProblems`, so the schema carries only its shape for the JSON Schema. */
const regionMusic       = { kind: 'custom', json: MUSIC_JSON, message: 'music is an object with a tempo, beats and voices' };

const unit       = { kind: 'number', min: 0, max: 1, message: 'a number from 0 to 1 is required' };
const ramp       = object({ from: unit, to: unit });
/** The reveal curves (src/reveal/reveal.ts `RevealTuning`); the reveal layer checks their invariants at boot. */
const revealTuning       = {
  kind: 'optional',
  of: object({
    stages: object({ sketch: unit, mono: unit, spectrum: unit, metallic: unit }),
    texels: ramp, mist: ramp, saturation: ramp, hue: ramp, metallic: ramp,
    sightCapOffset: unit,
    detail: { kind: 'optional', of: { kind: 'string', pattern: '^(blend|dither)$', message: 'blend or dither is required' } },
  }),
};
const number = (min        , max        , message        )       => ({ kind: 'number', min, max, message });
const boolean       = { kind: 'boolean', message: 'true or false is required' };
const rgb       = { kind: 'array', min: 3, max: 3, message: 'three numbers from 0 to 1 (red, green, blue) are required', items: number(0, 1, 'a number from 0 to 1 is required') };

const cellList       = { kind: 'array', min: 1, max: 8, message: 'one to eight cell names (the walk frames) are required', items: idString };

/** Drawn art for a tileset: an image under the project's art/ folder, its named cells, and which cell draws which kind. Optional; without it the procedural textures are used. */
const atlas       = {
  kind: 'optional',
  of: object({
    file: { kind: 'string', pattern: '^[a-z0-9][a-z0-9._-]*\\.png$', message: 'the name of a .png file under art/ is required' },
    size: integer(4, 256, 'the pixels per cell side, from 4 to 256, is required'),
    cells: {
      kind: 'array', min: 1, unique: 'name', message: 'at least one named cell is required',
      items: object({ name: idString, col: integer(0, undefined, 'a column from 0 is required'), row: integer(0, undefined, 'a row from 0 is required') }),
    },
    kinds: {
      kind: 'array', min: 1, unique: 'key', message: 'at least one tile kind is required',
      items: object({ key: idString, cell: idString, face: { kind: 'optional', of: idString }, edges: { kind: 'optional', of: boolean } }),
    },
    // Figures: a sprite has the cells of each facing, one per walk frame; `west` may be left out with `mirrorWest` true, which flips the east cells.
    sprites: {
      kind: 'optional',
      of: {
        kind: 'array', min: 1, unique: 'id', message: 'at least one sprite is required',
        items: object({ id: idString, south: cellList, north: cellList, east: cellList, west: { kind: 'optional', of: cellList }, mirrorWest: { kind: 'optional', of: boolean } }),
      },
    },
  }),
};

/** A number in an inclusive range, with the message every range of the rules block uses. */
const inRange = (range                           , what        )       => number(range[0], range[1], `${what}: a number from ${range[0]} to ${range[1]} is required`);
const whole = (range                           , what        )       => integer(range[0], range[1], `${what}: an integer from ${range[0]} to ${range[1]} is required`);

/** The rules every preset may change: those that bear on play and leave a saved party as it is (src/rules/ruleset.ts `PresetRulesDef`). All fields optional. */
const presetRuleFields = ()                       => ({
  sightRadius: { kind: 'optional', of: inRange(R.sightRadius, 'the sight radius, in tiles') },
  beaconRadius: { kind: 'optional', of: inRange(R.beaconRadius, 'the beacon radius, in tiles') },
  capture: {
    kind: 'optional',
    of: object({
      floor: { kind: 'optional', of: inRange(R.captureFloor, 'the capture floor') },
      ceiling: { kind: 'optional', of: inRange(R.captureCeiling, 'the capture ceiling') },
      weights: { kind: 'optional', of: object({ weakness: inRange(R.weight, 'the weakness weight'), accord: inRange(R.weight, 'the accord weight'), familiarity: inRange(R.weight, 'the familiarity weight') }) },
    }),
  },
  foeDamage: { kind: 'optional', of: whole(R.foeDamage, 'the percent of damage the opposing side deals') },
  experienceGain: { kind: 'optional', of: whole(R.experienceGain, 'the percent of experience a fight gives') },
});

/** The optional rules block (src/rules/ruleset.ts `RulesDef`): any of the numbers a game may tune, each defaulting to the engine's own value. */
const rulesBlock       = {
  kind: 'optional',
  of: object({
    ...presetRuleFields(),
    levelCap: { kind: 'optional', of: whole(R.levelCap, 'the level cap') },
    partySize: { kind: 'optional', of: whole(R.partySize, 'the party size') },
    experience: { kind: 'optional', of: object({ quadratic: { kind: 'optional', of: whole(R.quadratic, 'the quadratic experience term') }, linear: { kind: 'optional', of: whole(R.linear, 'the linear experience term') } }) },
  }),
};

/** Optional named difficulty presets: each overrides some of the rules that bear on play. */
const difficultiesBlock       = {
  kind: 'optional',
  of: {
    kind: 'array', min: 1, max: MAX_DIFFICULTIES, unique: 'id', message: `a list of one to ${MAX_DIFFICULTIES} difficulty presets is required`,
    items: object({ id: idString, name: string(), rules: object(presetRuleFields()) }),
  },
};

const stat = integer(1, 255, 'an integer from 1 to 255 is required');
const size = integer(16, 255, 'an integer from 16 to 255 is required');

/** The current format. `format` is its version; src/content/migrate.ts upgrades older ones. */
export function projectSchema(version        )       {
  return object({
    format: { kind: 'version', value: version, message: `expected ${version}` },
    id: string(),
    name: string(),
    // A world is generated (a generator, a seed and a size) or authored (map files and a start).
    world: {
      kind: 'choice', key: 'maps', forbid: ['generator', 'seed', 'width', 'height', 'regions'], message: 'a world is a JSON object',
      present: object({
        maps: { kind: 'array', min: 1, max: 255, uniqueItems: true, message: 'between 1 and 255 map names are required', items: idString },
        start: object({ map: { kind: 'listed', in: 'world.maps', message: 'a name listed in world.maps' }, x: integer(0, 254, 'a tile column from 0 to 254 is required'), y: integer(0, 254, 'a tile row from 0 to 254 is required') }),
      }),
      absent: object({
        generator: { kind: 'generator', message: 'expected one of' },
        seed: { kind: 'integer', message: 'an integer is required' },
        width: size,
        height: size,
        regions: {
          kind: 'array', min: 1, max: 255, message: 'between 1 and 255 regions are required',
          items: object({ name: string(), hue: hue(false), order: { kind: 'optional', of: regionOrder }, mist: { kind: 'optional', of: regionMist }, music: { kind: 'optional', of: regionMusic } }),
        },
      }),
    },
    tilesets: {
      kind: 'array', min: 0, unique: 'id', message: 'a list is required',
      items: object({
        id: idString,
        kinds: {
          kind: 'array', min: 1, max: 254, unique: 'key', message: 'between 1 and 254 tile kinds are required; a kind\'s id is its position',
          items: object({ key: idString, solid: boolean, wall: boolean, color: rgb, accent: rgb, roofed: { kind: 'optional', of: boolean }, tall: { kind: 'optional', of: boolean } }),
        },
        atlas: atlas,
      }),
    },
    // How the player is drawn: a sprite of the start tileset's atlas. Optional; absent means the dot.
    player: { kind: 'optional', of: object({ sprite: idString }) },
    moves: {
      kind: 'array', min: 0, unique: 'id', message: 'a list is required',
      items: object({
        id: idString, name: string(), hue: hue(true), power: integer(0, 250, 'an integer from 0 to 250 is required'),
        // Optional; absent means accuracy 100, category 'strike', 20 uses and no effects (docs/RULES.md).
        accuracy: { kind: 'optional', of: integer(1, 100, 'an integer from 1 to 100 is required') },
        category: { kind: 'optional', of: { kind: 'string', pattern: '^(strike|surge|support)$', message: "'strike', 'surge' or 'support' is required" } },
        uses: { kind: 'optional', of: integer(1, 99, 'an integer from 1 to 99 is required') },
        effects: {
          kind: 'optional',
          of: {
            kind: 'array', min: 0, max: 4, message: 'a list of up to four effects is required',
            items: object({
              kind: { kind: 'string', pattern: '^(raise|lower|mend|recoil)$', message: "'raise', 'lower', 'mend' or 'recoil' is required" },
              stat: { kind: 'optional', of: { kind: 'string', pattern: '^(force|guard|pace)$', message: "'force', 'guard' or 'pace' is required" } },
              amount: integer(1, 100, 'an integer from 1 to 100 is required'),
              target: { kind: 'optional', of: { kind: 'string', pattern: '^(self|foe)$', message: "'self' or 'foe' is required" } },
            }),
          },
        },
      }),
    },
    species: {
      kind: 'array', min: 0, unique: 'id', message: 'a list is required',
      items: object({
        id: idString,
        name: string(),
        hue: hue(true),
        stats: object({ vigor: stat, force: stat, guard: stat, pace: stat }),
        moves: { kind: 'array', min: 1, message: 'at least one move is required', items: { kind: 'ref', to: 'moves', message: 'a move id' } },
        // Optional; absent means no later moves and a yield of 40 (docs/RULES.md).
        learnset: {
          kind: 'optional',
          of: { kind: 'array', min: 0, max: 32, message: 'a list of up to 32 level and move pairs is required', items: object({ level: integer(2, 50, 'an integer from 2 to 50 is required'), move: { kind: 'ref', to: 'moves', message: 'a move id' } }) },
        },
        yield: { kind: 'optional', of: integer(1, 255, 'an integer from 1 to 255 is required') },
        // Optional; absent means the generated placeholder. The id of a sprite of a tileset's atlas: its south cells draw the species from the front, its north cells from the back (docs/PROJECT_FORMAT.md, Species).
        sprite: { kind: 'optional', of: idString },
        // Optional; absent means the species keeps its form. Changes when the player is attuned to a region of its hue (docs/RULES.md, Change of form).
        becomes: {
          kind: 'optional',
          of: object({
            species: { kind: 'ref', to: 'species', message: 'a species id' },
            level: { kind: 'optional', of: integer(2, 50, 'an integer from 2 to 50 is required') },
            attunement: object({
              stage: { kind: 'string', pattern: '^(sketch|mono|spectrum|metallic)$', message: "'sketch', 'mono', 'spectrum' or 'metallic' is required" },
              share: number(0.01, 1, 'a share of the region from 0.01 to 1 is required'),
            }),
          }),
        },
      }),
    },
    // Optional; absent means the game has no items beyond what scripts name (docs/RULES.md, Items).
    items: {
      kind: 'optional',
      of: {
        kind: 'array', min: 0, unique: 'id', message: 'a list of items is required',
        items: object({
          id: idString,
          name: string(),
          kind: { kind: 'string', pattern: '^(tonic|whetstone|key|lens-filter)$', message: "'tonic', 'whetstone', 'key' or 'lens-filter' is required" },
          description: { kind: 'optional', of: string() },
          amount: { kind: 'optional', of: integer(1, 999, 'an integer from 1 to 999 is required') },
          stat: { kind: 'optional', of: { kind: 'string', pattern: '^(force|guard|pace)$', message: "'force', 'guard' or 'pace' is required" } },
        }),
      },
    },
    // Optional; absent means nothing is met on the map. Each table belongs to a zone id painted on a map's encounter layer.
    encounters: {
      kind: 'optional',
      of: {
        kind: 'array', min: 0, message: 'a list of encounter tables is required',
        items: object({
          zone: integer(1, 255, 'a zone id from 1 to 255 is required'),
          chance: unit,
          entries: {
            kind: 'array', min: 1, message: 'at least one species is required',
            items: object({
              species: { kind: 'ref', to: 'species', message: 'a species id' },
              weight: integer(1, 1000, 'a weight from 1 to 1000 is required'),
              level: object({ min: integer(1, 50, 'a level from 1 to 50 is required'), max: integer(1, 50, 'a level from 1 to 50 is required') }),
            }),
          },
        }),
      },
    },
    reveal: revealTuning,
    // Optional frame sizes, interface palette and starting view; checked by `presentationProblems` in presentation.ts.
    presentation: { kind: 'optional', of: { kind: 'custom', json: PRESENTATION_JSON, message: 'a presentation is an object' } },
    // Optional; absent means every rule has the engine's own value (docs/RULES.md, "Rules a game can tune"). Cross-checked by `rulesProblems`.
    rules: rulesBlock,
    // Optional named presets over `rules`; a game that has any shows a Difficulty row in Settings.
    difficulties: difficultiesBlock,
    // Optional; absent means the player begins with no creatures (docs/RULES.md, Party).
    start: {
      kind: 'optional',
      of: object({
        party: {
          kind: 'array', min: 0, max: PARTY_SIZE, message: `a list of up to ${PARTY_SIZE} species and levels is required`,
          items: object({ species: { kind: 'ref', to: 'species', message: 'a species id' }, level: integer(1, MAX_LEVEL, `an integer from 1 to ${MAX_LEVEL} is required`) }),
        },
      }),
    },
    // Flags, tasks and scripted events (docs/SCRIPTS.md); checked by `checkStory` in script.ts.
    flags: { kind: 'optional', of: { kind: 'custom', json: STORY_FIELDS.flags, message: 'a list of flags is required' } },
    tasks: { kind: 'optional', of: { kind: 'custom', json: STORY_FIELDS.tasks, message: 'a list of tasks is required' } },
    events: { kind: 'optional', of: { kind: 'custom', json: STORY_FIELDS.events, message: 'a list of events is required' } },
    // Text in more than one language (docs/PROJECT_FORMAT.md): the language the project's own text is written in, and the others it has string tables for.
    languages: { kind: 'optional', of: object({ default: { kind: 'string', pattern: '^[a-z]{2,3}(-[a-z0-9]{2,8})?$', message: 'a language code such as en, es or pt-br is required' }, others: { kind: 'array', min: 0, max: 32, uniqueItems: true, message: 'a list of language codes is required', items: { kind: 'string', pattern: '^[a-z]{2,3}(-[a-z0-9]{2,8})?$', message: 'a language code such as en, es or pt-br is required' } } }) },
  }, 'a project is a JSON object');
}

// ---- Derivation: JSON Schema ------------------------------------------------

                                    

function toJson(node      , generators                   )       {
  switch (node.kind) {
    case 'custom': return { ...node.json };
    case 'string': return { type: 'string', ...(node.pattern ? { pattern: node.pattern } : { minLength: 1 }) };
    case 'integer': return { type: 'integer', ...(node.min === undefined ? {} : { minimum: node.min }), ...(node.max === undefined ? {} : { maximum: node.max }) };
    case 'number': return { type: 'number', minimum: node.min, maximum: node.max };
    case 'optional': return toJson(node.of, generators);
    case 'boolean': return { type: 'boolean' };
    case 'listed': return { type: 'string', description: `a name listed in '${node.in}'` };
    case 'choice': return {
      description: `generated when '${node.key}' is absent, authored when it is present`,
      oneOf: [
        { ...toJson(node.present, generators), description: `authored: has '${node.key}'; ${node.forbid.join(', ')} may not appear` },
        { ...toJson(node.absent, generators), description: 'generated' },
      ],
    };
    case 'hue': {
      const number = { type: 'number', minimum: 0, exclusiveMaximum: 360 };
      return node.nullable ? { oneOf: [number, { type: 'null' }] } : number;
    }
    case 'version': return { const: node.value };
    case 'generator': return { type: 'string', enum: [...generators] };
    case 'ref': return { type: 'string', description: `the id of an entry in '${node.to}'` };
    case 'object': return { type: 'object', properties: Object.fromEntries(Object.entries(node.fields).map(([k, v]) => [k, toJson(v, generators)])), required: Object.entries(node.fields).filter(([, v]) => v.kind !== 'optional').map(([k]) => k) };
    case 'array': return {
      type: 'array', minItems: node.min, ...(node.max === undefined ? {} : { maxItems: node.max }),
      ...(node.unique ? { description: `'${node.unique}' is unique within the list` } : {}),
      ...(node.uniqueItems ? { uniqueItems: true } : {}),
      items: toJson(node.items, generators),
    };
  }
}

/** The JSON Schema for a project, with the registered generator names as an enum. */
export function jsonSchema(version        , generators                   )       {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'Frontier Studio project',
    description: `project.json, format ${version}. Generated from src/content/schema.ts by tools/schema.mjs; do not edit.`,
    ...toJson(projectSchema(version), generators),
    $defs: STORY_DEFS,
  };
}
