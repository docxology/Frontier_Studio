// Part two of the tutorial in the guide (steps 8 to 13): a bigger game. Where a workshop does the step (a new map, a task, an event, the
// look of a region), the check only reads the project. Where none can (a warp, a sign, an item, a person, a trainer, the words of another
// language, the way detail is drawn), the step has a button that makes the change as one undoable step, and its text says so.

import type { MapFile } from '../../content/map.ts';
import { type Command, commandsFor, insertItemCommand, setValueCommand } from '../commands.ts';
import { blockedAt, tilesetOf } from '../map/model.ts';
import { hasOwnTuning, readRegions } from '../reveal/model.ts';
import type { ProjectStore } from '../store.ts';
import { createFlag } from '../story/model.ts';
import { declaredFlags, entitiesOf, everyEntity, firstSpecies, isRecord, kindAt, list, result, scriptSteps, startMap, tiles, warpsOf, worldMaps } from './read.ts';
import { type GuideContext, type GuideStep, contextOf } from './steps.ts';

type Spot = { readonly x: number; readonly y: number };
type Facing = 'north' | 'east' | 'south' | 'west';

/** A command that adds `item` to the list at `key` of the project or of one map file, starting the list when there is none. */
function addCommand(store: ProjectStore, label: string, key: string, item: unknown, map?: string): Command {
  const holder = map === undefined ? store.value : store.maps[map];
  const target = map === undefined ? undefined : { map };
  if (isRecord(holder) && Array.isArray(holder[key])) return insertItemCommand(label, [key], item, undefined, target);
  return setValueCommand(label, [key], [item], target);
}

const taken = (file: unknown): Set<string> => new Set([...entitiesOf(file), ...warpsOf(file)].map(e => `${String(e.x)},${String(e.y)}`));

/** The tiles of a map a player can stand on, as the tile kinds and the collision layer decide. */
function openSpots(store: ProjectStore, map: string): Spot[] {
  const file = store.maps[map] as MapFile | undefined;
  const kinds = file === undefined ? undefined : tilesetOf(store.value, file)?.kinds;
  if (file === undefined || kinds === undefined) throw new Error(`The map '${map}' is not open, or names a tileset the project does not have.`);
  const out: Spot[] = [];
  for (let y = 0; y < file.height; y++) for (let x = 0; x < file.width; x++) if (!blockedAt(file, kinds, x, y)) out.push({ x, y });
  return out;
}

const distance = (a: Spot, b: Spot): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const DIRECTIONS: readonly { readonly dx: number; readonly dy: number; readonly facing: Facing }[] = [
  { dx: 0, dy: -1, facing: 'north' }, { dx: 1, dy: 0, facing: 'east' }, { dx: 0, dy: 1, facing: 'south' }, { dx: -1, dy: 0, facing: 'west' },
];

/** Places on the start map beside the route, off it, each facing the path: nearest to where the player starts first. */
function besideRoute(store: ProjectStore, used: ReadonlySet<string>): (Spot & { readonly facing: Facing })[] {
  const c = contextOf(store, null);
  const at = startMap(c);
  const world = worldMaps(store.value);
  if (!at || !world) throw new Error('The project has no start map to place anything on. Fix its problems first.');
  const path = new Set(tiles(at.map, at.kind('path')).map(p => `${p.x},${p.y}`));
  const avoid = new Set([at.kind('path'), at.kind('beacon'), at.kind('tallgrass')].filter(k => k >= 0));
  const found: (Spot & { readonly facing: Facing })[] = [];
  for (const s of openSpots(store, world.start)) {
    if (used.has(`${s.x},${s.y}`) || avoid.has(kindAt(at.map, s.x, s.y)) || distance(s, at.start) < 2) continue;
    const toward = DIRECTIONS.find(d => path.has(`${s.x + d.dx},${s.y + d.dy}`));
    if (toward) found.push({ ...s, facing: toward.facing });
  }
  if (found.length === 0) throw new Error('No free tile beside the route is left to place a person on. Clear a tile next to the path in Maps and press the button again.');
  return found.sort((a, b) => distance(a, at.start) - distance(b, at.start));
}

// Step 8 ----------------------------------------------------------------------------------------

interface Joined {
  readonly other: string | null;
  readonly forward: boolean;
  readonly back: boolean;
  readonly rest: boolean;
}

function joined(c: GuideContext): Joined {
  const world = worldMaps(c.value);
  const others = world ? world.names.filter(n => n !== world.start) : [];
  if (!world || others.length === 0) return { other: null, forward: false, back: false, rest: false };
  const leadsTo = (file: unknown, maps: readonly string[]): boolean => warpsOf(file).some(w => isRecord(w.to) && typeof w.to.map === 'string' && maps.includes(w.to.map));
  return {
    other: others[0]!,
    forward: leadsTo(c.maps[world.start], others),
    back: others.some(n => leadsTo(c.maps[n], [world.start])),
    rest: others.some(n => entitiesOf(c.maps[n]).some(e => scriptSteps(e).some(s => s.do === 'rest'))),
  };
}

function joinTheMaps(store: ProjectStore): void {
  const c = contextOf(store, null);
  const world = worldMaps(store.value);
  const now = joined(c);
  if (!world || now.other === null) throw new Error('The game has one map. Press New map in Maps first (step 8).');
  const other = now.other;
  const stack = commandsFor(store);
  // The way out of the other map is a tile on its bottom edge near the middle; you arrive on the tile above it.
  const inside = openSpots(store, other);
  if (inside.length === 0) throw new Error(`The map '${other}' has no tile a player can stand on.`);
  const midX = Math.floor(inside.reduce((n, s) => Math.max(n, s.x), 0) / 2);
  const bottom = inside.reduce((n, s) => Math.max(n, s.y), 0);
  const door = inside.filter(s => s.y === bottom).sort((a, b) => Math.abs(a.x - midX) - Math.abs(b.x - midX))[0]!;
  const arrive = inside.find(s => s.x === door.x && s.y === door.y - 1) ?? door;
  // The way in is a tile of the start map off the route, nearest the start (the start map's own warps are kept).
  const at = startMap(c);
  const spot = (): Spot => {
    const used = taken(store.maps[world.start]);
    const open = openSpots(store, world.start).filter(s => !used.has(`${s.x},${s.y}`) && (at === null || (distance(s, at.start) > 0 && ![at.kind('path'), at.kind('beacon'), at.kind('tallgrass')].includes(kindAt(at.map, s.x, s.y)))));
    if (open.length === 0) throw new Error(`The map '${world.start}' has no free tile off the route for a doorway.`);
    return open.sort((a, b) => (at ? distance(a, at.start) - distance(b, at.start) : 0))[0]!;
  };
  const doorwayWarp = warpsOf(store.maps[world.start]).find(w => isRecord(w.to) && w.to.map === other);
  const doorway = doorwayWarp ? { x: Number(doorwayWarp.x), y: Number(doorwayWarp.y) } : spot();
  const label = 'Join the maps and make a place to rest';
  stack.group(label, () => {
    if (!now.forward) stack.run(addCommand(store, label, 'warps', { x: doorway.x, y: doorway.y, to: { map: other, x: arrive.x, y: arrive.y, facing: 'north' } }, world.start));
    if (!now.back) stack.run(addCommand(store, label, 'warps', { x: door.x, y: door.y, to: { map: world.start, x: doorway.x, y: doorway.y, facing: 'south' } }, other));
    if (!now.rest) {
      const used = taken(store.maps[other]);
      used.add(`${door.x},${door.y}`);
      used.add(`${arrive.x},${arrive.y}`);
      const sign = inside.filter(s => !used.has(`${s.x},${s.y}`) && distance(s, door) >= 2).sort((a, b) => distance(a, { x: door.x, y: door.y - 3 }) - distance(b, { x: door.x, y: door.y - 3 }))[0];
      if (sign === undefined) throw new Error(`The map '${other}' has no free tile for a sign.`);
      const ids = entitiesOf(store.maps[other]).map(e => e.id);
      const id = ids.includes('lamp-note') ? `lamp-note-${ids.length + 1}` : 'lamp-note';
      stack.run(addCommand(store, label, 'entities', {
        id, kind: 'sign', x: sign.x, y: sign.y, facing: 'south',
        script: [{ steps: [
          { do: 'say', pages: ['A note on a beam reads: trim the wick and the lamp burns all night.'] },
          { do: 'rest' },
          { do: 'say', pages: ['You sit by the lamp a while. Your party is whole again, and this is where you wake if a battle goes badly.'] },
        ] }],
      }, other));
    }
  });
}

// Step 9 ----------------------------------------------------------------------------------------

const CARETAKER_ITEM = 'dew-tonic';

/** The caretakers: people whose script gives an item the project declares. */
function givers(c: GuideContext): { readonly map: string; readonly entity: Record<string, unknown> }[] {
  const items = isRecord(c.value) ? list(c.value.items).filter(isRecord).map(i => i.id) : [];
  return everyEntity(c).filter(({ entity }) => entity.kind === 'person' && scriptSteps(entity).some(s => s.do === 'give' && items.includes(s.item)));
}

function addCaretaker(store: ProjectStore): void {
  const world = worldMaps(store.value);
  if (!world) throw new Error('The project has no start map to place the caretaker on. Fix its problems first.');
  const stack = commandsFor(store);
  const label = 'Add a caretaker who gives a tonic';
  stack.group(label, () => {
    const items = isRecord(store.value) ? list(store.value.items).filter(isRecord) : [];
    if (!items.some(i => i.id === CARETAKER_ITEM)) stack.run(addCommand(store, label, 'items', { id: CARETAKER_ITEM, name: 'Dew Tonic', kind: 'tonic', amount: 20, description: 'Cool water in a reed flask. Restores 20 vigor.' }));
    const flags = declaredFlags(store.value);
    if (!flags.includes('met-caretaker')) createFlag(store, 'met-caretaker', 'flag');
    if (!flags.includes('talks')) createFlag(store, 'talks', 'counter', 0);
    const given = (isRecord(store.value) ? list(store.value.items).filter(isRecord) : []).find(i => i.id === CARETAKER_ITEM) ? CARETAKER_ITEM : String((isRecord(store.value) ? list(store.value.items).filter(isRecord) : [])[0]?.id);
    const spot = besideRoute(store, taken(store.maps[world.start]))[0]!;
    const ids = everyEntity(contextOf(store, null)).map(e => e.entity.id);
    const id = ids.includes('caretaker') ? `caretaker-${ids.length + 1}` : 'caretaker';
    stack.run(addCommand(store, label, 'entities', {
      id, kind: 'person', x: spot.x, y: spot.y, facing: spot.facing,
      script: [
        { when: { flag: 'met-caretaker' }, steps: [
          { do: 'face', entity: id, facing: 'player' },
          { do: 'say', speaker: 'Caretaker', pages: ['Back already? The beacon is at the end of the path.'] },
          { do: 'add', flag: 'talks', amount: 1 },
        ] },
        { steps: [
          { do: 'face', entity: id, facing: 'player' },
          { do: 'say', speaker: 'Caretaker', pages: ['Follow the path to the beacon and stand on it.', 'Take this, for the grass.'] },
          { do: 'give', item: given, count: 2 },
          { do: 'set', flag: 'met-caretaker' },
          { do: 'add', flag: 'talks', amount: 1 },
        ] },
      ],
    }, world.start));
  });
}

// Step 10 ---------------------------------------------------------------------------------------

/** The tasks that open their region to full exploration: a `deed` step of kind `task` among those they run when done. */
const fillingTasks = (v: unknown): Record<string, unknown>[] =>
  (isRecord(v) ? list(v.tasks).filter(isRecord) : []).filter(t => list(t.done).some(s => isRecord(s) && s.do === 'deed' && s.kind === 'task'));

// Step 11 ---------------------------------------------------------------------------------------

const TRAINER_FLAG = 'trainer-beaten';

const trainers = (c: GuideContext): { readonly map: string; readonly entity: Record<string, unknown> }[] => everyEntity(c).filter(({ entity }) => isRecord(entity.challenger));

function addTrainer(store: ProjectStore): void {
  const world = worldMaps(store.value);
  const species = firstSpecies(store.value);
  if (!world) throw new Error('The project has no start map to place the trainer on. Fix its problems first.');
  if (species === null) throw new Error('The game has no creature for the trainer to battle with. Make one first (step 4).');
  const stack = commandsFor(store);
  const label = 'Add a trainer beside the route';
  stack.group(label, () => {
    if (!declaredFlags(store.value).includes(TRAINER_FLAG)) createFlag(store, TRAINER_FLAG, 'flag');
    const options = besideRoute(store, taken(store.maps[world.start]));
    const spot = options[Math.floor(options.length / 2)]!;
    const ids = everyEntity(contextOf(store, null)).map(e => e.entity.id);
    const id = ids.includes('angler') ? `angler-${ids.length + 1}` : 'angler';
    stack.run(addCommand(store, label, 'entities', {
      id, kind: 'person', x: spot.x, y: spot.y, facing: spot.facing,
      challenger: { sight: 2, party: [{ species, level: 3 }], skill: 'steady', before: 'Not so fast. Show me what you carry.', after: 'Well fought. The beacon is at the end of the path.', flag: TRAINER_FLAG },
    }, world.start));
  });
}

// Step 12 ---------------------------------------------------------------------------------------

/** The languages the project lists besides its default. */
const otherLanguages = (v: unknown): string[] => (isRecord(v) && isRecord(v.languages) ? list(v.languages.others).filter((l): l is string => typeof l === 'string') : []);

const hasLines = (table: unknown): boolean => isRecord(table) && Object.values(table).some(line => typeof line === 'string' && line !== '');

/** A command that puts one string table in the store, and takes it out again on undo. It leaves the project value alone. */
function tableCommand(store: ProjectStore, label: string, code: string, table: Record<string, string>): Command {
  let before: Readonly<Record<string, unknown>> = {};
  return {
    label,
    apply(current) { before = store.strings; store.updateStrings(s => ({ ...s, [code]: table })); return current; },
    revert(current) { const back = before; store.updateStrings(() => back); return current; },
  };
}

function addSecondLanguage(store: ProjectStore): void {
  const species = firstSpecies(store.value);
  const found = isRecord(store.value) ? list(store.value.species).filter(isRecord).find(s => s.id === species) : undefined;
  if (species === null || found === undefined) throw new Error('The game has no creature whose name could be translated. Make one first (step 4).');
  const stack = commandsFor(store);
  const label = 'Add a second language';
  const code = otherLanguages(store.value)[0] ?? 'es';
  stack.group(label, () => {
    const here = isRecord(store.value) && isRecord(store.value.languages) ? store.value.languages : null;
    if (!otherLanguages(store.value).includes(code)) stack.run(setValueCommand(label, ['languages'], { default: typeof here?.default === 'string' ? here.default : 'en', others: [...otherLanguages(store.value), code] }));
    if (!hasLines(store.strings[code])) stack.run(tableCommand(store, label, code, { ...(isRecord(store.strings[code]) ? store.strings[code] as Record<string, string> : {}), [`species.${species}.name`]: String(found.name) }));
  });
}

// Step 13 ---------------------------------------------------------------------------------------

const detailOf = (v: unknown): unknown => (isRecord(v) && isRecord(v.reveal) ? v.reveal.detail : undefined);

export const BIGGER_GAME_STEPS: readonly GuideStep[] = [
  {
    id: 'a-second-map',
    number: 8,
    title: 'a second map, a warp and a rest point',
    text: "Add a second map, join it to the first and make a place to rest. In Maps press New map and name a small map, then press the guide's button: no workshop places a warp or a sign, so the button writes a warp each way and a sign that rests the party, as one step you can undo. The guide goes on when the maps are joined and a sign rests the party.",
    workshop: 'map',
    control: 'New map (Maps), then the guide\'s button',
    check: c => {
      const j = joined(c);
      if (!c.valid) return result(['The project has problems; open the validation list and fix them first.']);
      if (j.other === null) return result(['The game has one map. Open Maps and press New map to make a second one, a small room.']);
      return result([
        ...(j.forward ? [] : [`No warp on the start map leads into '${j.other}'. Press the guide's button.`]),
        ...(j.back ? [] : [`No warp leads back from '${j.other}'. Press the guide's button.`]),
        ...(j.rest ? [] : ['No sign or person on the second map rests the party. Press the guide\'s button.']),
      ]);
    },
    action: {
      label: 'Join the maps and make a place to rest',
      why: 'No workshop places a warp or a sign, so the guide writes a warp each way between the start map and the second map, and a sign on the second map that rests the party: one step you can undo.',
      available: c => { const j = joined(c); return c.valid && j.other !== null && !(j.forward && j.back && j.rest); },
      run: joinTheMaps,
    },
  },
  {
    id: 'a-person-who-talks',
    number: 9,
    title: 'a person who talks, a flag and an item',
    text: "Add a person who talks and gives an item. No workshop adds an item or places a person, so the guide's button adds a Dew Tonic, two flags and a caretaker beside the route who gives two tonics the first time you talk to them, as one step you can undo. The guide goes on when a person gives an item the project declares and the project declares a flag.",
    workshop: 'story',
    control: 'The guide\'s button; Dialogue and events shows where each name is set and read',
    check: c => {
      if (!c.valid) return result(['The project has problems; open the validation list and fix them first.']);
      const items = isRecord(c.value) ? list(c.value.items).length : 0;
      const flags = declaredFlags(c.value).length;
      const gives = givers(c).length;
      return result([
        ...(items > 0 ? [] : ['The project declares no item. Press the guide\'s button.']),
        ...(flags > 0 ? [] : ['The project declares no flag. Press the guide\'s button.']),
        ...(gives > 0 ? [] : ['No person gives a declared item. Press the guide\'s button.']),
      ]);
    },
    action: {
      label: 'Add a caretaker who gives a tonic',
      why: 'No workshop adds an item or places a person, so the guide adds a Dew Tonic, the flags met-caretaker and talks, and a caretaker beside the route whose first words give two tonics: one step you can undo.',
      available: c => c.valid && givers(c).length === 0 && startMap(c) !== null,
      run: addCaretaker,
    },
  },
  {
    id: 'a-task-fills-the-region',
    number: 10,
    title: 'a task that fills the region with colour',
    text: 'Make a task that fills the region with colour. In Dialogue and events declare a flag, add a task whose condition is that the beacon is lit, give it the steps Set (your flag) and Deed (kind task), and add an event that starts when the flag is true. Then light the beacon in the Playtest. The guide goes on when the Playtest has done the task.',
    workshop: 'story',
    control: 'Tasks, then Events (Dialogue and events); walk to the beacon in the Playtest',
    check: c => {
      const tasks = fillingTasks(c.value);
      if (tasks.length === 0) return result(['No task has a Deed step of kind task. In Dialogue and events add a task and give its done steps a Deed.']);
      const sets = tasks.flatMap(t => list(t.done).filter(isRecord).filter(s => s.do === 'set').map(s => s.flag));
      const events = isRecord(c.value) ? list(c.value.events).filter(isRecord) : [];
      const missing: string[] = [];
      if (!events.some(e => isRecord(e.trigger) && e.trigger.kind === 'flag' && sets.includes(e.trigger.flag))) missing.push('No event starts when the task sets its flag. Add a task step Set, then an event whose trigger is that flag.');
      const done = c.played?.tasks ?? [];
      if (!tasks.some(t => done.includes(String(t.id)))) missing.push(c.played === null ? 'The Playtest is not running. Open it from the rail on the left and light the beacon.' : 'The task is not done in the Playtest. Walk to the beacon and stand on it.');
      return result(missing);
    },
  },
  {
    id: 'a-trainer',
    number: 11,
    title: 'a trainer',
    text: "Add a trainer beside the route. No workshop edits a challenger, so the guide's button places a person who battles on sight with your first creature, and declares the flag that records the win, as one step you can undo. The guide goes on when a person has a challenger with a party and a declared flag.",
    workshop: 'playtest',
    control: 'The guide\'s button; the Battle section of the Playtest Tools tries it',
    check: c => {
      if (!c.valid) return result(['The project has problems; open the validation list and fix them first.']);
      const flags = declaredFlags(c.value);
      const ok = trainers(c).some(({ entity }) => {
        const ch = entity.challenger as Record<string, unknown>;
        return list(ch.party).length > 0 && typeof ch.flag === 'string' && flags.includes(ch.flag);
      });
      return result(ok ? [] : ['No person battles on sight with a party and a declared flag. Press the guide\'s button.']);
    },
    action: {
      label: 'Add a trainer beside the route',
      why: 'No workshop edits a challenger, so the guide places a person beside the route who battles on sight with your first creature at level 3, and declares the flag trainer-beaten: one step you can undo.',
      available: c => c.valid && trainers(c).length === 0 && firstSpecies(c.value) !== null && startMap(c) !== null,
      run: addTrainer,
    },
  },
  {
    id: 'words-in-two-languages',
    number: 12,
    title: 'words in two languages',
    text: "Add a second language. No workshop edits the words of another language, so the guide's button lists Spanish and writes strings/es.json with one line for you to finish, as one step you can undo; Save writes the file. The guide goes on when the project lists another language and holds a table of words for it.",
    workshop: 'story',
    control: 'The guide\'s button, then Save in the header',
    check: c => {
      if (!c.valid) return result(['The project has problems; open the validation list and fix them first.']);
      const others = otherLanguages(c.value);
      if (others.length === 0) return result(['The project lists no language besides its own. Press the guide\'s button.']);
      const without = others.filter(code => !hasLines(c.strings[code]));
      return result(without.length === 0 ? [] : [`No words are held for ${without.join(', ')}. Press the guide's button.`]);
    },
    action: {
      label: 'Add a second language',
      why: 'No workshop edits the words of another language, so the guide lists Spanish in the project and writes a table with the name of your first creature, one line for you to finish: one step you can undo. Save writes strings/es.json.',
      available: c => c.valid && firstSpecies(c.value) !== null && (otherLanguages(c.value).length === 0 || otherLanguages(c.value).some(code => !hasLines(c.strings[code]))),
      run: addSecondLanguage,
    },
  },
  {
    id: 'set-the-look',
    number: 13,
    title: 'set the look',
    text: "Set the look. In Regions and reveal give a region a sky, an order or a mist, and change a tuning number so the project has curves of its own. No workshop chooses how detail is drawn between levels, so the guide's button chooses the dither, as one step you can undo. The guide goes on when a region has a look, the curves are the project's own and the detail is chosen.",
    workshop: 'palette',
    control: 'A region form and a tuning number (Regions and reveal), then the guide\'s button',
    check: c => {
      if (!c.valid) return result(['The project has problems; open the validation list and fix them first.']);
      const looked = readRegions(c.value, c.maps).some(r => r.sky !== undefined || r.order !== undefined || r.mist !== undefined);
      return result([
        ...(looked ? [] : ['No region has a sky, an order or a mist. In Regions and reveal give one of them a look.']),
        ...(hasOwnTuning(c.value) ? [] : ['The project uses the default curves. Change one tuning number in Regions and reveal so the curves are its own.']),
        ...(!hasOwnTuning(c.value) || detailOf(c.value) !== undefined ? [] : ['The way detail is drawn between levels is not chosen. Press the guide\'s button.']),
      ]);
    },
    action: {
      label: 'Draw detail with a dither',
      why: 'No workshop chooses how detail is drawn between levels, so the guide sets it to the ordered dither, a hard-pixel look: one step you can undo.',
      available: c => c.valid && hasOwnTuning(c.value) && detailOf(c.value) === undefined,
      run(store) {
        if (!hasOwnTuning(store.value)) throw new Error('Change a tuning number in Regions and reveal first, so the project has curves of its own (step 13).');
        commandsFor(store).run(setValueCommand('Draw detail with a dither', ['reveal', 'detail'], 'dither'));
      },
    },
  },
];
