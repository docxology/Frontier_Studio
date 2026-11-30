// The studio's guide (Q-20): the first-route tutorial (docs/handbook/tutorial.md, part one, steps 1 to 7) as steps the studio can
// follow with the person. Each step names the workshop and the control to use, and has a check that reads the open project (and, for
// the walk, what the Playtest has seen) and says whether the step is done or what is still missing. Pure and headless: the checks
// are plain functions of a `GuideContext`, tested in Node; the page that shows them is index.ts.
//
// The words of each step are also in the handbook page, word for word (a test holds the two together), so the tutorial a person
// reads beside the studio and the guide in it say the same.

import { decodeMap, validateMap, NO_OBJECT, type DecodedMap } from '../../content/map.ts';
import type { Project } from '../../content/project.ts';
import { commandsFor, setValueCommand } from '../commands.ts';
import { diagnose } from '../doctor.ts';
import type { ProjectStore } from '../store.ts';

/** What the Playtest knows: how many beacons are lit on the maps of the running game, and which tasks are done. Null when no game is running. */
export interface Played {
  readonly lit: number;
  readonly tasks: readonly string[];
}

/** Everything a check reads. */
export interface GuideContext {
  /** The open project as held, valid or not. */
  readonly value: unknown;
  /** The open project when it is valid. */
  readonly project: Project | null;
  readonly maps: Readonly<Record<string, unknown>>;
  readonly valid: boolean;
  /** Unsaved changes. */
  readonly dirty: boolean;
  readonly played: Played | null;
}

/** The answer of a check: done, or what is still missing, as sentences a person can act on. */
export interface GuideResult {
  readonly done: boolean;
  readonly missing: readonly string[];
}

/** A button the guide offers where no workshop can do the thing. It changes the project as one undoable command. */
export interface GuideAction {
  readonly label: string;
  /** Why this button, in one sentence. */
  readonly why: string;
  run(store: ProjectStore): void;
  /** Whether it is worth offering now. */
  available(context: GuideContext): boolean;
}

export interface GuideStep {
  readonly id: string;
  /** The step's number in the tutorial. */
  readonly number: number;
  /** The title the tutorial's heading gives the step: `### Step 2: lay out a route`. */
  readonly title: string;
  /** What to do, in the words the tutorial also has. */
  readonly text: string;
  /** The workshop to open (`WORKSHOPS` id) and the control to use in it. */
  readonly workshop: string;
  readonly control: string;
  check(context: GuideContext): GuideResult;
  readonly action?: GuideAction;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const result = (missing: readonly string[]): GuideResult => ({ done: missing.length === 0, missing });

/** The start map decoded, with the index of the tile kind each key names; null when the project has no readable start map. */
function startMap(c: GuideContext): { readonly map: DecodedMap; readonly kind: (key: string) => number; readonly start: { x: number; y: number } } | null {
  const v = c.value;
  if (!isRecord(v) || !isRecord(v.world) || !isRecord(v.world.start) || typeof v.world.start.map !== 'string') return null;
  const file = c.maps[v.world.start.map];
  const tileset = list(v.tilesets).find(t => isRecord(t) && isRecord(file) && t.id === file.tileset);
  if (!isRecord(tileset) || !Array.isArray(tileset.kinds)) return null;
  if (validateMap(file, { kinds: tileset.kinds.length }).length > 0) return null;
  const map = decodeMap(file, { kinds: tileset.kinds.length });
  const keys = tileset.kinds.map(k => (isRecord(k) ? k.key : undefined));
  return { map, kind: key => keys.indexOf(key), start: { x: Number(v.world.start.x), y: Number(v.world.start.y) } };
}

/** The kind at a tile: what stands on it, else the ground. */
const kindAt = (m: DecodedMap, x: number, y: number): number => (m.objects[y * m.width + x] !== NO_OBJECT ? m.objects[y * m.width + x]! : m.ground[y * m.width + x]!);

const tiles = (m: DecodedMap, kind: number): { x: number; y: number }[] => {
  const out: { x: number; y: number }[] = [];
  if (kind < 0) return out;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (kindAt(m, x, y) === kind) out.push({ x, y });
  return out;
};

/** Whether the route has a bend: path on more than one row, and some path tile with path directly above or below it. */
export function routeTurns(c: GuideContext): boolean {
  const at = startMap(c);
  if (!at) return false;
  const path = tiles(at.map, at.kind('path'));
  const rows = new Set(path.map(p => p.y));
  const here = new Set(path.map(p => `${p.x},${p.y}`));
  return rows.size > 1 && path.some(p => here.has(`${p.x},${p.y + 1}`));
}

const countOf = (v: unknown, key: string): number => (isRecord(v) ? list(v[key]).length : 0);

/** The zone numbers painted over tall grass in the start map. */
function grassZones(c: GuideContext): number[] {
  const at = startMap(c);
  if (!at) return [];
  const grass = at.kind('tallgrass');
  const zones = new Set<number>();
  for (let i = 0; i < at.map.width * at.map.height; i++) if (grass >= 0 && at.map.ground[i] === grass && at.map.encounters[i]! > 0) zones.add(at.map.encounters[i]!);
  return [...zones].sort((a, b) => a - b);
}

/** The creature the guide gives the player to begin with: the first species of the game. */
const firstSpecies = (v: unknown): string | null => {
  const species = isRecord(v) ? list(v.species).filter(isRecord) : [];
  const id = species[0]?.id;
  return typeof id === 'string' ? id : null;
};

const partyOf = (v: unknown): unknown[] => (isRecord(v) && isRecord(v.start) ? list(v.start.party) : []);

export const FIRST_ROUTE_STEPS: readonly GuideStep[] = [
  {
    id: 'blank-project',
    number: 1,
    title: 'a blank project',
    text: 'Start from a blank project. Open the Game list in the header, choose New game…, name your game and start it from the blank skeleton. The guide goes on when the studio holds a valid game of your own.',
    workshop: 'playtest',
    control: 'The Game list in the header, then New game…',
    check: c => result(c.valid && isRecord(c.value) && c.value.id !== 'blank' ? [] : [c.valid ? 'This project is the blank skeleton itself. Make a game of your own with New game….' : 'The open project has problems; open the validation list (Valid, in the header) and fix them first.']),
  },
  {
    id: 'lay-out-a-route',
    number: 2,
    title: 'lay out a route',
    text: 'Bend the path. In Maps, choose the layer Ground and the value 1 path, and paint with the Brush: east along the middle row, north up a short climb, then east again. The guide goes on when the route turns.',
    workshop: 'map',
    control: 'Layer Ground, value 1 path, the Brush or Rectangle tool',
    check: c => result(routeTurns(c) ? [] : ['The path runs straight along one row. Paint path tiles on another row, joined by a short climb, so the route turns.']),
  },
  {
    id: 'put-the-beacon-at-the-end',
    number: 3,
    title: 'put the beacon at the end of it',
    text: 'Move the beacon to the end of the route. In Maps choose the layer Objects, choose None and click the beacon where it stands, then choose 7 beacon and click the tile at the end of the path, past the bend. The guide goes on when the story doctor finds the beacon can be reached.',
    workshop: 'map',
    control: 'Layer Objects: None to take it away, 7 beacon to put it back',
    check: c => {
      const at = startMap(c);
      if (!at || !c.project) return result(['The project has problems; fix them first.']);
      const path = new Set(tiles(at.map, at.kind('path')).map(p => `${p.x},${p.y}`));
      const beacons = tiles(at.map, at.kind('beacon'));
      if (beacons.length === 0) return result(['The map has no beacon. Choose the layer Objects and the value 7 beacon, and click the end of the path.']);
      const near = (p: { x: number; y: number }): boolean => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => path.has(`${p.x + dx!},${p.y + dy!}`));
      const missing: string[] = [];
      if (!beacons.some(near)) missing.push('No beacon stands on or beside the path. Move one to the end of the route.');
      else if (!beacons.some(p => near(p) && p.y !== at.start.y)) missing.push('The beacon is still on the first straight, in the row you start in. Move it past the bend, to the end of the route.');
      const d = diagnose(c.project, c.maps);
      if (d.findings.length > 0) missing.push(`The story doctor finds a problem: ${d.findings[0]!.message}`);
      return result(missing);
    },
  },
  {
    id: 'three-creatures',
    number: 4,
    title: 'three creatures',
    text: 'Make three creatures. In Moves press Add a move until the game has three moves, and in Creatures press New species until it has three species, giving each a move of its own hue. The guide goes on when there are three of each.',
    workshop: 'creatures',
    control: 'Add a move (Moves), New species (Creatures)',
    check: c => {
      const species = countOf(c.value, 'species');
      const moves = countOf(c.value, 'moves');
      return result([...(moves >= 3 ? [] : [`The game has ${moves} ${moves === 1 ? 'move' : 'moves'}; it needs three. Open Moves and press Add a move.`]), ...(species >= 3 ? [] : [`The game has ${species} species; it needs three. Open Creatures and press New species.`])]);
    },
  },
  {
    id: 'let-the-player-meet-them',
    number: 5,
    title: 'let the player meet them',
    text: 'Let the player meet them. In Maps paint a patch of tall grass, then give the same tiles a zone number on the layer Encounters. In Encounters make a table for that zone with the creatures that live there. The guide has a button that gives the player a creature to begin with, because no workshop does. The guide goes on when all four are done.',
    workshop: 'encounters',
    control: 'Maps: layer Ground 2 tallgrass, then layer Encounters zone 1; Encounters: a table for zone 1',
    check: c => {
      const missing: string[] = [];
      const at = startMap(c);
      const grass = at === null ? 0 : tiles(at.map, at.kind('tallgrass')).length;
      if (grass === 0) missing.push('No tile of the map is tall grass. In Maps choose the layer Ground and the value 2 tallgrass and paint a patch.');
      const zones = grassZones(c);
      if (grass > 0 && zones.length === 0) missing.push('The tall grass has no encounter zone. In Maps choose the layer Encounters and paint the same tiles with zone 1.');
      const tables = isRecord(c.value) ? list(c.value.encounters).filter(isRecord) : [];
      if (zones.length > 0 && !zones.some(z => tables.some(t => t.zone === z && list(t.entries).length > 0))) missing.push(`Zone ${zones[0]} has no encounter table with a creature in it. Open Encounters and make one.`);
      const known = new Set(isRecord(c.value) ? list(c.value.species).filter(isRecord).map(s => s.id) : []);
      if (!partyOf(c.value).some(m => isRecord(m) && known.has(m.species))) missing.push("The player begins with no creature. Press the guide's button to give them one.");
      return result(missing);
    },
    action: {
      label: 'Give the player a first creature',
      why: 'No workshop edits what the player carries at the start, so the guide does it: the first creature of your game at level 5, one step you can undo.',
      available: c => c.valid && firstSpecies(c.value) !== null && partyOf(c.value).length === 0,
      run(store) {
        const species = firstSpecies(store.value);
        if (species === null) throw new Error('The game has no creature to give. Make one first (step 4).');
        commandsFor(store).run(setValueCommand('Give the player a first creature', ['start'], { party: [{ species, level: 5 }] }));
      },
    },
  },
  {
    id: 'walk-it',
    number: 6,
    title: 'walk it',
    text: 'Walk it. Open the Playtest, follow the path to the beacon and stand on it. The guide goes on when the Playtest has lit a beacon.',
    workshop: 'playtest',
    control: 'W A S D or the arrow keys; the inspector shows Beacons lit',
    check: c => result(c.played !== null && c.played.lit > 0 ? [] : [c.played === null ? 'The Playtest is not running. Open it from the rail on the left.' : 'No beacon is lit yet. Walk the path to the beacon and stand on it.']),
  },
  {
    id: 'export-the-game',
    number: 7,
    title: 'export the game',
    text: 'Export the game. Save the project, then open Export and press Check. The guide goes on when the project is saved, valid and the story doctor finds nothing that can never happen.',
    workshop: 'export',
    control: 'Save in the header, then Check in Export',
    check: c => {
      if (!c.valid || !c.project) return result(['The project has problems; open the validation list and fix them.']);
      const unfinished = FIRST_ROUTE_STEPS.slice(0, 5).filter(s => !s.check(c).done);
      if (unfinished.length > 0) return result([`Finish step ${unfinished[0]!.number} first (${unfinished[0]!.title}); the game is not ready to export.`]);
      const missing: string[] = [];
      if (c.dirty) missing.push('The project has unsaved changes. Press Save (Open folder first, if the studio has not been given a folder).');
      const d = diagnose(c.project, c.maps);
      if (d.findings.length > 0) missing.push(`The story doctor finds a problem: ${d.findings[0]!.message}`);
      return result(missing);
    },
  },
];

/** A context from the open store and what the Playtest says. */
export const contextOf = (store: ProjectStore, played: Played | null): GuideContext => ({ value: store.value, project: store.project(), maps: store.maps, valid: store.valid, dirty: store.dirty, played });

/** The state of every step: its check, and which one the person is on (the first not done; null when all are). */
export function progress(steps: readonly GuideStep[], c: GuideContext): { readonly results: readonly GuideResult[]; readonly current: number | null } {
  const results = steps.map(s => s.check(c));
  const at = results.findIndex(r => !r.done);
  return { results, current: at < 0 ? null : at };
}
