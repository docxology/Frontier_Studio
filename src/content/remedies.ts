// What to do about a problem. The validator says what is wrong and where; this says what kind of problem it is, gives
// it a code, one sentence on how to fix it, and a link to where the format document describes the thing. The code is
// `<area>/<rule>`: the area is the part of a project the path points into, the rule is the kind of mistake the
// message describes. Both lists are closed, so `KINDS` enumerates every kind there is and a test holds each to a
// remedy and a link that resolves. docs/PROJECT_FORMAT.md, "Problem codes", lists them.

import type { Problem } from './project.ts';

/** The parts of a project a problem can point into. `doc` is the document and heading that describes the part. */
export const AREAS = {
  project: { title: 'The project itself', doc: 'PROJECT_FORMAT.md#top-level-fields' },
  languages: { title: 'Languages', doc: 'PROJECT_FORMAT.md#text-in-more-than-one-language' },
  strings: { title: 'String tables', doc: 'PROJECT_FORMAT.md#text-in-more-than-one-language' },
  world: { title: 'The world', doc: 'PROJECT_FORMAT.md#the-world' },
  regions: { title: 'Regions', doc: 'PROJECT_FORMAT.md#regions' },
  tilesets: { title: 'Tilesets', doc: 'PROJECT_FORMAT.md#tilesets' },
  moves: { title: 'Moves', doc: 'PROJECT_FORMAT.md#moves' },
  species: { title: 'Species', doc: 'PROJECT_FORMAT.md#species' },
  items: { title: 'Items', doc: 'PROJECT_FORMAT.md#items' },
  encounters: { title: 'Encounters', doc: 'PROJECT_FORMAT.md#encounters' },
  start: { title: 'The starting party', doc: 'PROJECT_FORMAT.md#starting-party' },
  reveal: { title: 'Reveal tuning', doc: 'PROJECT_FORMAT.md#reveal-tuning' },
  presentation: { title: 'Presentation', doc: 'PROJECT_FORMAT.md#presentation' },
  rules: { title: 'Rules', doc: 'PROJECT_FORMAT.md#rules' },
  difficulties: { title: 'Difficulty presets', doc: 'PROJECT_FORMAT.md#difficulty-presets' },
  flags: { title: 'Flags and counters', doc: 'SCRIPTS.md#flags-and-counters' },
  tasks: { title: 'Tasks', doc: 'SCRIPTS.md#tasks' },
  events: { title: 'Events and steps', doc: 'SCRIPTS.md#steps' },
  map: { title: 'A map file', doc: 'PROJECT_FORMAT.md#the-map-file' },
  'map-regions': { title: 'The regions of a map', doc: 'PROJECT_FORMAT.md#regions' },
  'map-entities': { title: 'The entities of a map', doc: 'PROJECT_FORMAT.md#entities' },
  'map-warps': { title: 'The warps of a map', doc: 'PROJECT_FORMAT.md#warps' },
} as const;
export type Area = keyof typeof AREAS;

/**
 * The kinds of mistake, with the sentence that says how to fix each, in the order a message is tried against them. A
 * message that matches none of them is `other`, which exists so that a test can fail on it: every message the
 * validators produce has a rule of its own above it.
 */
export const RULES = {
  file: { test: /^cannot read |is not valid JSON/, remedy: 'Check that the file exists, can be read and holds valid JSON (a trailing comma or a missing quote is the usual cause).' },
  format: { test: /^expected \d+$/, remedy: 'Set the format to the number the message gives, or open the project in the studio, which upgrades an older file.' },
  'unknown-field': { test: /^not a (field|part|layer)\b/, remedy: 'Delete the field, or correct its spelling; only the fields the format reference lists are read.' },
  'unknown-reference': { test: /^no .*(has the id|named|is named)|^no map named|^the project (has|declares) no |has no entity with the id|was not supplied/, remedy: 'Name something that exists: correct the spelling, or add the thing it names (a move, species, flag, item, map or tileset) where the project declares it.' },
  duplicate: { test: /(used|listed) twice|is used by another|has two tables|ids are unique/, remedy: 'Give each its own id or place; they are unique within their list.' },
  blocked: { test: /is blocked|is outside the \d+ by|could never step/, remedy: 'Move it to a tile the player can stand on, or change the tile so it is not solid.' },
  'world-kind': { test: /generated world has no maps|either generated or authored/, remedy: 'Keep to one kind of world: a generated world has a generator and no maps, an authored world has maps and no generator.' },
  'stale-translation': { test: /^stale translation/, remedy: 'Delete the key from the table, or restore the text that uses it; no text in the project has this key.' },
  'language-list': { test: /supplies no table|is the default language|is not a language the project lists/, remedy: 'Make `languages` and the `strings/` folder agree: add the missing table, or remove the language or the table that has no partner.' },
  mismatch: { test: /, the name the project lists$/, remedy: 'Make the name inside the file the name the project lists for it, or list the file under the name it has.' },
  'hue-less': { test: /has no region of its hue/, remedy: 'Give the species a hue that a region has, or take the change of form that needs one out.' },
  choice: { test: /^(one of|expected one of)\b|^('[^']*',? ?)+ or '[^']*' is required|exactly one of|all, any, not or flag|^a lowercase kind such as|^true, false or/, remedy: 'Use one of the values the message lists.' },
  range: { test: /\bfrom -?\d+(\.\d+)? to -?\d+|\bby -?\d+ to -?\d+|^a hue in|between \d+ and \d+|above the highest|\bfrom \d+ is required|^an integer is required|other than -?\d+ is required|must add up to|must be below|cannot both be/, remedy: 'Bring the number inside the range the message names.' },
  'beyond-rules': { test: /creatures start, but the party size|is above the level cap/, remedy: 'Bring the party, the level or the encounter inside the rules block: raise the cap or the party size, or lower what exceeds it.' },
  needs: { test: /^an? [\w ]+ needs |needs a kind|needs a stat|needs the /, remedy: 'Add the part the message says is needed; this kind of thing cannot work without it.' },
  'id-format': { test: /lowercase (name|id|item id|deed kind)|language code/, remedy: 'Write it in lowercase letters, digits and hyphens, starting with a letter (a language code is like en or pt-br).' },
  grid: { test: /rows, expected|^a row is a string of runs|^run \d+ |^a list of rows is required/, remedy: 'Give the layer one row for each row of the map, each a string of runs such as "3x7 4"; saving the map from the Maps workshop writes it correctly.' },
  shape: { test: /is required|are required|^an? (object|list|row|step|task|event|flag|trigger|world|project|case|condition|translation|table|voice|note)\b|^music is an object|^expected [{']|^true or false|a non-empty|is compared with|^the (id|name|words) of|^one to eight|^at least one|^a whole number|^a species id/, remedy: 'Replace the value with one of the shape the message describes (text, a number, true or false, a list or an object, as the format reference gives for this field).' },
  music: { test: /runs past the end|^an envelope is|^a voice has its notes/, remedy: 'Make the tune fit its own length: shorten the note or move it earlier, give each voice either notes or a sequence, and give an envelope its attack, decay, sustain and release.' },
  other: { test: /./, remedy: 'Read the message, then the part of the format reference this area links to, and correct the field it names.' },
} as const;
export type Rule = keyof typeof RULES;

/** Warnings are legal but probably not meant (`warnings()` in src/studio/problems.ts); each has its own kind, found by its message. */
export const WARNINGS = {
  'warn-unused': { area: 'moves', test: /^No species knows or learns/, remedy: 'Give a species the move (as one it starts with or learns), or delete the move if it is not wanted.' },
  'warn-own-hue': { area: 'species', test: /has no move of its own hue/, remedy: 'Add a move of the creature\'s own hue to its moves, or change its hue.' },
  'warn-unmeetable': { area: 'species', test: /^No one can meet /, remedy: 'Put the species in an encounter table, a starting party, a challenger\'s party or a battle step, or let an earlier form grow into it.' },
  'warn-unreachable': { area: 'world', test: /cannot be reached/, remedy: 'Add a warp, or a warp step in a script, that leads to the map from the start map, or remove the map from the world.' },
  'warn-tileset-unused': { area: 'tilesets', test: /^No map uses the tileset/, remedy: 'Use the tileset in a map, or delete it.' },
  'warn-region-empty': { area: 'map-regions', test: /^No tile of .* belongs to the region/, remedy: 'Paint tiles with the region, or delete the region from the map.' },
  'warn-task-stuck': { area: 'tasks', test: /^The task '[^']*' can never be done/, remedy: 'Give the player a way to meet the condition: the message names what is missing (an item nothing gives, a flag nothing sets, a place with no route); or change the condition.' },
  'warn-event-stuck': { area: 'events', test: /^The event '[^']*' can never run/, remedy: 'Make what the event waits for possible (the message says what is missing), or delete the event.' },
  'warn-beacon-stuck': { area: 'map', test: /^The beacon at \(\d+, \d+\) of '[^']*' has no walkable route/, remedy: 'Open a way to the beacon: move or unlock the thing the message names that shuts it in, or paint a path; or paint the beacon somewhere the player can walk.' },
  'warn-map-sealed': { area: 'world', test: /^The map '[^']*' has no walkable route in/, remedy: 'Open a way to the warp that leads to the map (see what the message says shuts it in), or add another warp or a warp step that does not depend on it.' },
  'warn-contrast': { area: 'presentation', test: /has a contrast of .* against the panel/, remedy: 'Make the ink lighter or darker than the panel, or move the accent further from it, until the ratio the message names is reached.' },
  'warn-hue-clash': { area: 'map-regions', test: /hard to tell apart/, remedy: 'Move one of the two hues further round the wheel, as the message suggests.' },
} as const;
export type WarningRule = keyof typeof WARNINGS;

/** One kind of problem: what it is called, how to fix it, and where the format document describes the thing. */
export interface Kind {
  readonly code: string;
  readonly area: Area;
  readonly rule: Rule | WarningRule;
  readonly remedy: string;
  readonly doc: string;
}

/** What `explain` says about one problem. */
export type Explained = Kind;

/** Every kind of problem there is: each rule in each area, and each warning. A test holds every one to a remedy and a link that resolves. */
export const KINDS: readonly Kind[] = [
  ...(Object.keys(AREAS) as Area[]).flatMap(area => (Object.keys(RULES) as Rule[]).map(rule => ({ code: `${area}/${rule}`, area, rule, remedy: RULES[rule].remedy, doc: AREAS[area].doc }))),
  ...(Object.keys(WARNINGS) as WarningRule[]).map(rule => ({ code: `${WARNINGS[rule].area}/${rule}`, area: WARNINGS[rule].area as Area, rule, remedy: WARNINGS[rule].remedy, doc: AREAS[WARNINGS[rule].area as Area].doc })),
];
const BY_CODE = new Map(KINDS.map(k => [k.code, k]));

const word = (token: string | undefined): string => token ?? '';

/** The part of a project a problem path points into. */
export function areaOf(path: string): Area {
  if (/^maps\/[^#]*\.json$/.test(path)) return 'map';
  const hash = path.indexOf('#');
  if (hash >= 0) {
    const file = path.slice(0, hash);
    const rest = path.slice(hash + 1);
    if (file.startsWith('strings/')) return 'strings';
    if (/^regions\b/.test(rest)) return 'map-regions';
    if (/^entities\b/.test(rest)) return 'map-entities';
    if (/^warps\b/.test(rest)) return 'map-warps';
    return 'map';
  }
  const root = word(path.split(/[.[]/)[0]);
  const second = word(path.split(/[.[\]]+/).filter(t => t !== '')[1]);
  switch (root) {
    case 'languages': return 'languages';
    case 'world': return second === 'regions' ? 'regions' : 'world';
    case 'tilesets': case 'moves': case 'species': case 'items': case 'encounters': case 'start': case 'reveal': case 'presentation': case 'rules': case 'difficulties': case 'flags': case 'tasks': case 'events': return root;
    default: return path.startsWith('strings/') ? 'strings' : 'project';
  }
}

/** The kind of a problem: its code, how to fix it and where the format document describes the thing. Every problem has one. */
export function explain(problem: Problem): Explained {
  const area = areaOf(problem.path);
  for (const [rule, w] of Object.entries(WARNINGS)) if (w.test.test(problem.message)) return BY_CODE.get(`${w.area}/${rule}`)!;
  for (const rule of Object.keys(RULES) as Rule[]) if (RULES[rule].test.test(problem.message)) return BY_CODE.get(`${area}/${rule}`)!;
  return BY_CODE.get(`${area}/other`)!; // unreachable: `other` matches any message
}

/** A problem as one block of text for a terminal: its place, what is wrong, the code and how to fix it. */
export function describe(problem: Problem): string {
  const k = explain(problem);
  return `${problem.path ? `${problem.path}: ` : ''}${problem.message}\n    [${k.code}] ${k.remedy} See docs/${k.doc}.`;
}

/** The markdown tables of docs/PROJECT_FORMAT.md, "Problem codes", written from the lists above; a test holds the document to them. */
export function problemCodesMarkdown(): string {
  const cell = (s: string): string => s.replace(/\|/g, '\\|');
  const link = (doc: string): string => `[${doc}](${doc})`;
  return [
    '| Area | Where it points | Described in |',
    '|---|---|---|',
    ...(Object.keys(AREAS) as Area[]).map(a => `| \`${a}\` | ${AREAS[a].title} | ${link(AREAS[a].doc)} |`),
    '',
    '| Rule | How to fix it |',
    '|---|---|',
    ...(Object.keys(RULES) as Rule[]).map(r => `| \`${r}\` | ${cell(RULES[r].remedy)} |`),
    '',
    '| Warning | Area | How to fix it |',
    '|---|---|---|',
    ...(Object.keys(WARNINGS) as WarningRule[]).map(r => `| \`${r}\` | \`${WARNINGS[r].area}\` | ${cell(WARNINGS[r].remedy)} |`),
  ].join('\n');
}
