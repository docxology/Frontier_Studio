// The Rules and Look workshop's model: the tunable `rules` of a project, its `difficulties` presets and its `presentation` (frame sizes,
// palette, starting view), every edit as one command on the shared stack. Headless on purpose (no browser globals), so tests drive it in
// Node. A refused edit throws one sentence and changes nothing: each edit is made on a copy of the project and checked with the project's
// own validator (`validateProject`), and an edit that makes any problem the project did not already have is refused with that problem's
// sentence, so the project in the store is never made worse by this workshop. Whatever only warns (a palette that is hard to read) is
// let through and listed, as the validation panel lists it. A reset removes the key, so a project that never leaves the default carries
// no `rules` at all.

import { contrastRatio, contrastWarnings, ACCENT_CONTRAST, INK_CONTRAST, FRAME_LIMITS,                                   } from '../../content/presentation.js';
                                                        
import { validateProject } from '../../content/project.js';
import { DEFAULT_RULES, MAX_DIFFICULTIES, RULE_RANGES, resolveRules, rulesFor,                           } from '../../rules/ruleset.js';
import { VIEW_ORDER, viewInfo } from '../../sim/view.js';
import { DEFAULT_LOOK, lookOf,           } from '../../ui/look.js';
import { generatorNames } from '../../world/generators/index.js';
import { commandsFor } from '../commands.js';
import { keyCommand } from '../reveal/model.js';
                                                

const isRecord = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);

// ---- the fields ----

/** One tunable number: where it lives in a `rules` block, how it is shown, its validated range and whether a difficulty preset may change it. */
                            
                                                                               
                                   
                                                                                             
                       
                         
                                                                                           
                       
                       
                            
                        
                                                                             
                           
                        
 

const field = (path          , label        , range                           , integer         , preset         , unit        , step = integer ? 1 : 0.5)            =>
  ({ path, key: path.join('.'), label, min: range[0], max: range[1], integer, step, preset, unit });

/** Every number of `rules` but the three capture weights (which must sum to 1 and so are set together, see `WEIGHT_KEYS`), in the order the page shows them. */
export const RULE_FIELDS                       = [
  field(['sightRadius'], 'Sight radius', RULE_RANGES.sightRadius, false, true, 'tiles'),
  field(['beaconRadius'], 'Beacon radius', RULE_RANGES.beaconRadius, false, true, 'tiles'),
  field(['capture', 'floor'], 'Capture floor', RULE_RANGES.captureFloor, false, true, 'chance', 0.01),
  field(['capture', 'ceiling'], 'Capture ceiling', RULE_RANGES.captureCeiling, false, true, 'chance', 0.01),
  field(['foeDamage'], 'Foe damage', RULE_RANGES.foeDamage, true, true, '%'),
  field(['experienceGain'], 'Experience gained', RULE_RANGES.experienceGain, true, true, '%'),
  field(['levelCap'], 'Level cap', RULE_RANGES.levelCap, true, false, 'level'),
  field(['partySize'], 'Party size', RULE_RANGES.partySize, true, false, 'creatures'),
  field(['experience', 'quadratic'], 'Experience curve, quadratic term', RULE_RANGES.quadratic, true, false, ''),
  field(['experience', 'linear'], 'Experience curve, linear term', RULE_RANGES.linear, true, false, ''),
];

export const WEIGHT_KEYS = ['weakness', 'accord', 'familiarity']         ;
                                                         
export const WEIGHT_RANGE = RULE_RANGES.weight;

/** The number a rules value holds at a field's path, or undefined when the block does not set it. */
export function valueAt(block         , path                   )                     {
  let at          = block;
  for (const key of path) at = isRecord(at) ? at[key] : undefined;
  return typeof at === 'number' ? at : undefined;
}

/** The number the engine uses for a field in a set of rules (all of them resolved). */
export function resolvedAt(rules       , path                   )         {
  let at          = rules;
  for (const key of path) at = isRecord(at) ? at[key] : undefined;
  if (typeof at !== 'number') throw new Error(`The rules have no number at ${path.join('.')}.`);
  return at;
}

// ---- reading ----

/** Which set of rules an edit is for: the game's own (`null`) or the difficulty preset with this id. */
                                  

                            
                         
                      
                        
                                          
 

/** The project's `rules` block as stored (not resolved); an absent or broken one is empty. */
export function readRulesBlock(value         )                          {
  return isRecord(value) && isRecord(value.rules) ? value.rules : {};
}

/** The difficulty presets as stored. Rows that are not objects are left out (the validator names them). */
export function readPresets(value         )              {
  const list = isRecord(value) && Array.isArray(value.difficulties) ? value.difficulties : [];
  return list.flatMap((d, index) => (isRecord(d) ? [{ index, id: typeof d.id === 'string' ? d.id : '', name: typeof d.name === 'string' ? d.name : '', rules: isRecord(d.rules) ? d.rules : {} }] : []));
}

/** The rules block an edit for `scope` changes, and the path of that block in the project. */
function blockOf(value         , scope       )                                                   {
  if (scope === null) return { block: readRulesBlock(value), path: 'rules' };
  const row = readPresets(value).find(p => p.id === scope);
  if (!row) throw new Error(`There is no difficulty preset '${scope}'.`);
  return { block: row.rules, path: `difficulties[${row.index}].rules` };
}

/** The rules in force for a scope: the engine's values under the project's `rules`, then the preset's changes. Reads the project as stored, so a broken block is read as far as it goes. */
export function effectiveRules(value         , scope       )        {
  const project = isRecord(value) ? value : {};
  const base = resolveRules(isRecord(project.rules) ? (project.rules            ) : undefined);
  if (scope === null) return base;
  const row = readPresets(value).find(p => p.id === scope);
  return row ? rulesFor({ base, presets: [{ id: row.id, rules: row.rules          }] }, scope) : base;
}

/** The rules a scope inherits: the engine's for the game itself, the game's own for a preset. What a reset returns to. */
export const inheritedRules = (value         , scope       )        => (scope === null ? DEFAULT_RULES : effectiveRules(value, null));

// ---- checking an edit with the project's own validator ----

const show = (p         )         => `${p.path}: ${p.message}`;

/** The problems of a project value, as the validator finds them (with the generators the engine has and the map files the store holds). */
function problemsOf(store              , value         )            {
  return validateProject(value, generatorNames(), store.maps);
}

/** The problems `next` has that the project in the store did not: what an edit would break. */
export function newProblems(store              , next         )            {
  const had = new Set(problemsOf(store, store.value).map(show));
  return problemsOf(store, next).filter(p => !had.has(show(p)));
}

const withKey = (value         , key        , next         )                          => {
  const out                          = { ...(isRecord(value) ? value : {}) };
  if (next === undefined) delete out[key];
  else out[key] = next;
  return out;
};

/** Make an edit to one top-level key as one command, refused with the validator's sentence when it would add a problem or `extra` finds one. */
function commit(store              , label        , key                                           , next         , extra                                   = () => [])       {
  const candidate = withKey(store.value, key, next);
  const problems = [...newProblems(store, candidate).map(show), ...extra(candidate)];
  if (problems.length > 0) throw new Error(`${problems[0]}.`);
  commandsFor(store).run(keyCommand(label, [key], next));
}

// ---- edits to rules ----

const clone =     (v   )    => structuredClone(v);

/** Set the leaf at `path` in a block (copied), or remove it and every parent it leaves empty. */
function withLeaf(block                         , path                   , leaf         )                          {
  const out = clone(block);
  const chain                            = [out];
  for (const key of path.slice(0, -1)) {
    const child = chain[chain.length - 1] [key];
    if (isRecord(child)) chain.push(child);
    else if (leaf === undefined) return out;
    else {
      const made                          = {};
      chain[chain.length - 1] [key] = made;
      chain.push(made);
    }
  }
  const last = path[path.length - 1] ;
  if (leaf !== undefined) chain[chain.length - 1] [last] = leaf;
  else {
    delete chain[chain.length - 1] [last];
    for (let i = chain.length - 1; i > 0; i--) if (Object.keys(chain[i] ).length === 0) delete chain[i - 1] [path[i - 1] ];
  }
  return out;
}

/** The project value with a scope's rules block replaced; an empty `rules` is dropped altogether, an empty preset keeps its row. */
function withBlock(store              , scope       , block                         )                                                   {
  if (scope === null) return { key: 'rules', next: Object.keys(block).length === 0 ? undefined : block };
  const list = (isRecord(store.value) && Array.isArray(store.value.difficulties) ? store.value.difficulties : []).map(d => (isRecord(d) && d.id === scope ? { ...d, rules: block } : d));
  return { key: 'difficulties', next: list };
}

const scopeName = (scope       )         => (scope === null ? 'the game' : `the '${scope}' difficulty`);

function checkNumber(f           , n        )       {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`${f.label}: enter a number from ${f.min} to ${f.max}.`);
  if (f.integer && !Number.isInteger(n)) throw new Error(`${f.label}: an integer from ${f.min} to ${f.max} is required.`);
  if (n < f.min || n > f.max) throw new Error(`${f.label}: a number from ${f.min} to ${f.max} is required.`);
}

/** Set one rule for the game or a preset, or (`undefined`) reset it so it is inherited again. A number outside its range, or one that breaks a rule between numbers (the capture floor above the ceiling, a level cap under a starting creature), is refused. */
export function setRule(store              , scope       , path                   , n                    )       {
  const f = RULE_FIELDS.find(r => r.key === path.join('.'));
  if (!f) throw new Error(`'${path.join('.')}' is not a rule the workshop edits.`);
  if (scope !== null && !f.preset) throw new Error(`${f.label} cannot change in a difficulty preset: it would change a party that is already saved.`);
  if (n !== undefined) checkNumber(f, n);
  const { block } = blockOf(store.value, scope);
  const { key, next } = withBlock(store, scope, withLeaf(block, f.path, n));
  const verb = n === undefined ? `Reset ${f.label.toLowerCase()}` : `Set ${f.label.toLowerCase()} to ${n}`;
  commit(store, `${verb} for ${scopeName(scope)}`, key, next);
}

/** Set the three capture weights together (they must add up to 1), or reset them. */
export function setCaptureWeights(store              , scope       , weights                            )       {
  if (weights !== undefined) {
    for (const k of WEIGHT_KEYS) {
      const w = weights[k];
      if (typeof w !== 'number' || !Number.isFinite(w) || w < WEIGHT_RANGE[0] || w > WEIGHT_RANGE[1]) throw new Error(`The ${k} weight: a number from ${WEIGHT_RANGE[0]} to ${WEIGHT_RANGE[1]} is required.`);
    }
  }
  const { block } = blockOf(store.value, scope);
  const { key, next } = withBlock(store, scope, withLeaf(block, ['capture', 'weights'], weights === undefined ? undefined : { weakness: weights.weakness, accord: weights.accord, familiarity: weights.familiarity }));
  commit(store, `${weights === undefined ? 'Reset the capture weights' : 'Set the capture weights'} for ${scopeName(scope)}`, key, next);
}

/** Take every rule of a scope back to what it inherits. */
export function resetRules(store              , scope       )       {
  const { key, next } = withBlock(store, scope, {});
  commit(store, `Reset every rule of ${scopeName(scope)}`, key, next);
}

/** The keys of a block that are set, as dotted paths, for "reset" buttons and counts. */
export function setPaths(block         , prefix                    = [])           {
  if (!isRecord(block)) return [];
  return Object.entries(block).flatMap(([k, v]) => (isRecord(v) ? setPaths(v, [...prefix, k]) : [[...prefix, k].join('.')]));
}

// ---- difficulty presets ----

const ID = /^[a-z][a-z0-9-]*$/;

/** The id a new preset takes: `easy`, `hard`, then numbered, whichever is free first. */
export function suggestPresetId(value         )         {
  const taken = new Set(readPresets(value).map(p => p.id));
  for (const id of ['easy', 'hard']) if (!taken.has(id)) return id;
  for (let n = 1; ; n++) if (!taken.has(`preset-${n}`)) return `preset-${n}`;
}

/** Add a difficulty preset (no changes yet) at the end of the list. */
export function addPreset(store              , id        , name        )       {
  if (!ID.test(id)) throw new Error('A preset’s id is lowercase letters, digits and hyphens, starting with a letter.');
  if (name.trim() === '') throw new Error('A preset needs a name to show in Settings.');
  const list = readPresets(store.value);
  if (list.length >= MAX_DIFFICULTIES) throw new Error(`A project lists at most ${MAX_DIFFICULTIES} difficulty presets.`);
  if (list.some(p => p.id === id)) throw new Error(`A preset '${id}' exists already.`);
  const all = isRecord(store.value) && Array.isArray(store.value.difficulties) ? store.value.difficulties : [];
  commit(store, `Add the difficulty '${id}'`, 'difficulties', [...all, { id, name: name.trim(), rules: {} }]);
}

/** Remove a preset. A game that lists none shows no Difficulty row, so the key goes with the last one. */
export function removePreset(store              , id        )       {
  blockOf(store.value, id);
  const rest = (readPresets(store.value)                        ).filter(p => p.id !== id);
  const all = (isRecord(store.value) && Array.isArray(store.value.difficulties) ? store.value.difficulties : []).filter(d => !(isRecord(d) && d.id === id));
  commit(store, `Remove the difficulty '${id}'`, 'difficulties', rest.length === 0 ? undefined : all);
}

/** Change a preset's name or its id. */
export function setPresetField(store              , id        , field               , text        )       {
  blockOf(store.value, id);
  if (field === 'id') {
    if (!ID.test(text)) throw new Error('A preset’s id is lowercase letters, digits and hyphens, starting with a letter.');
    if (text !== id && readPresets(store.value).some(p => p.id === text)) throw new Error(`A preset '${text}' exists already.`);
  } else if (text.trim() === '') throw new Error('A preset needs a name to show in Settings.');
  const all = (isRecord(store.value) && Array.isArray(store.value.difficulties) ? store.value.difficulties : []).map(d => (isRecord(d) && d.id === id ? { ...d, [field]: field === 'name' ? text.trim() : text } : d));
  commit(store, `Change the ${field} of the difficulty '${id}'`, 'difficulties', all);
}

// ---- presentation ----

/** The presentation block as stored; an absent or broken one is empty. */
export function readPresentation(value         )                  {
  return isRecord(value) && isRecord(value.presentation) ? (value.presentation                   ) : {};
}

/** The look a presentation gives: the engine's own when it has no palette. */
export const lookOfPresentation = (p                             )       => lookOf(p?.palette);

/** The palette a game starts from when it first sets a colour: the engine's own panel, writing and accent (its title colour). */
export const STARTING_PALETTE                                          = { panel: DEFAULT_LOOK.panel, ink: DEFAULT_LOOK.ink, accent: DEFAULT_LOOK.title };

export const PALETTE_KEYS = ['panel', 'ink', 'accent']         ;
                                                       

/** The names of the registered views, with the frame each draws at before a project changes it. */
export const viewRows = ()                                                                             => VIEW_ORDER.map(name => ({ name, label: viewInfo(name).label, size: { ...viewInfo(name).size } }));

/** A view name the registry does not know is the boot's problem, not the shape validator's; the workshop refuses it up front. */
function viewNames(candidate         )           {
  const p = isRecord(candidate) && isRecord(candidate.presentation) ? candidate.presentation : {};
  const frames = isRecord(p.frames) ? Object.keys(p.frames) : [];
  const start = typeof p.startView === 'string' ? [p.startView] : [];
  const known = `the views are ${VIEW_ORDER.join(', ')}`;
  return [...frames.map(n => ['presentation.frames.' + n, n]         ), ...start.map(n => ['presentation.startView', n]         )]
    .filter(([, name]) => !VIEW_ORDER.includes(name))
    .map(([path, name]) => `${path}: no view is named '${name}'; ${known}`);
}

function commitPresentation(store              , label        , next                 )       {
  commit(store, label, 'presentation', Object.keys(next).length === 0 ? undefined : next, viewNames);
}

/** Set the frame a view draws at, or (`undefined`) let it draw at its own size. Both sides are checked against FRAME_LIMITS by the validator. */
export function setFrame(store              , view        , size                                               )       {
  const p = readPresentation(store.value);
  const frames                                                    = { ...(p.frames ?? {}) };
  if (size === undefined) delete frames[view];
  else frames[view] = { width: size.width, height: size.height };
  const { frames: _was, ...rest } = p;
  commitPresentation(store, size === undefined ? `Reset the frame of the ${view} view` : `Set the ${view} frame to ${size.width} by ${size.height}`, Object.keys(frames).length === 0 ? rest : { ...rest, frames });
}

/** Set one colour of the palette (a game with no palette starts from the engine's own look), or (`undefined`) take the whole palette away. */
export function setPaletteColour(store              , key            , colour                    )       {
  const p = readPresentation(store.value);
  const { palette: was, ...rest } = p;
  if (colour === undefined) return commitPresentation(store, 'Reset the palette', rest);
  const palette = { ...(was ?? STARTING_PALETTE), [key]: [colour[0], colour[1], colour[2]]          };
  commitPresentation(store, `Set the ${key} colour`, { ...rest, palette: palette                                            });
}

/** Choose the view a new game starts in, or (`undefined`) leave it to the engine's first view. */
export function setStartView(store              , view                    )       {
  const p = readPresentation(store.value);
  const { startView: _was, ...rest } = p;
  commitPresentation(store, view === undefined ? 'Reset the starting view' : `Start in the ${view} view`, view === undefined ? rest : { ...rest, startView: view });
}

/** The warnings about a palette that is legal but hard to read, from the validator's own check, with the ratios and the limits they are held to. */
export function paletteWarnings(value         )                                      {
  return contrastWarnings(readPresentation(value));
}

                           
                       
                          
                            
                               
 

/** The contrast the palette (or the engine's own look) gives: the writing against the panel, and the edge and title colour against the panel. */
export function paletteContrast(value         )           {
  const p = readPresentation(value).palette ?? STARTING_PALETTE;
  return { ink: contrastRatio(p.ink, p.panel), accent: contrastRatio(p.accent, p.panel), inkLimit: INK_CONTRAST, accentLimit: ACCENT_CONTRAST };
}

export { FRAME_LIMITS, MAX_DIFFICULTIES, RULE_RANGES };

/** `#rrggbb` of a colour of three numbers from 0 to 1, and back. */
export function rgbToHex(c                                   )         {
  return `#${c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
}
export function hexToRgb(hex        )                           {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`'${hex}' is not a colour like #aabbcc.`);
  return [parseInt(m[1] , 16) / 255, parseInt(m[2] , 16) / 255, parseInt(m[3] , 16) / 255];
}

/** The focus a validation path gives: which scope to show and which field to bring into view. */
export function parseFocus(path                    )                                                 {
  if (path === undefined) return null;
  const preset = /^difficulties\[(\d+)\]/.exec(path);
  if (preset) return { preset: Number(preset[1]), path };
  if (/^(rules|presentation)(\.|$)/.test(path) || path === 'difficulties') return { preset: null, path };
  return null;
}
