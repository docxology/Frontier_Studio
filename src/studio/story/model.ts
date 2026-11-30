// The story workshop's model: every edit to a project's flags, tasks and events, and to the
// scripts on map entities, as commands on the shared stack; the cross-reference index (where
// each name is set and read) and the warnings drawn from it; and the table that describes the
// form of every step kind. Headless on purpose (no browser globals), so tests drive it in
// Node. A refused edit throws a sentence; a refused delete returns the places that still use
// the thing.
//
// A place in the project is a `Loc`: an optional map file name and a path into the project
// value (or into that map file). Its text form is the validation path the panel hands a
// workshop: `events[0].steps[1]`, or `maps/<name>.json#entities[1].script[0].steps[2]`.

import type { Condition, FlagKind, Step, Trigger } from '../../content/script.ts';
import { ID, isBuiltinFlag, parseBeacon } from '../../content/script.ts';
import { type Command, type CommandTarget, type Path, commandsFor, getAt, insertItemCommand, removeItemCommand, setValueCommand, updateAt } from '../commands.ts';
import type { ProjectStore } from '../store.ts';
import type { Problem } from '../../content/project.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

// ---- Places -----------------------------------------------------------------------

/** A place in the project (no `map`) or in one map file (`map` names it). */
export interface Loc {
  readonly map?: string;
  readonly path: Path;
}

const targetOf = (loc: Loc): CommandTarget | undefined => (loc.map === undefined ? undefined : { map: loc.map });
const rootOf = (store: ProjectStore, loc: Loc): unknown => {
  if (loc.map === undefined) return store.value;
  if (!Object.hasOwn(store.maps, loc.map)) throw new Error(`The map file '${loc.map}' is not open.`);
  return store.maps[loc.map];
};
const readLoc = (store: ProjectStore, loc: Loc): unknown => getAt(rootOf(store, loc), loc.path);
const under = (loc: Loc, ...more: (string | number)[]): Loc => (loc.map === undefined ? { path: [...loc.path, ...more] } : { map: loc.map, path: [...loc.path, ...more] });

/** The text of a path, the way validation paths read: `events[0].steps[1]`. */
export function pathText(loc: Loc): string {
  let out = '';
  loc.path.forEach((token, i) => {
    out += typeof token === 'number' ? `[${token}]` : i === 0 ? token : `.${token}`;
  });
  return loc.map === undefined ? out : `maps/${loc.map}.json#${out}`;
}

/** The place a validation path or focus names, or null when it is not a path of this kind. */
export function parseLoc(focus: string | undefined): Loc | null {
  if (focus === undefined || focus === '') return null;
  const file = /^maps\/([^#]+)\.json#(.*)$/.exec(focus);
  const body = file ? file[2]! : focus;
  const path: (string | number)[] = [];
  const token = /([^.[\]]+)|\[(\d+)\]/g;
  let m: RegExpExecArray | null;
  while ((m = token.exec(body)) !== null) path.push(m[1] !== undefined ? m[1] : Number(m[2]));
  if (path.length === 0 || typeof path[0] !== 'string') return null;
  return file ? { map: file[1]!, path } : { path };
}

const runCommand = (store: ProjectStore, command: Command): void => commandsFor(store).run(command);
const setAt = (store: ProjectStore, label: string, loc: Loc, value: unknown): void => runCommand(store, setValueCommand(label, loc.path, value, targetOf(loc)));

/** Remove the key at `path`; undo puts the parent back as it was, so the key keeps its place. */
function clearCommand(label: string, path: Path, target?: CommandTarget): Command {
  const parentPath = path.slice(0, -1);
  let parent: unknown;
  let had = false;
  return {
    label,
    ...(target ? { target } : {}),
    apply(current) {
      parent = getAt(current, parentPath);
      had = isRecord(parent) && Object.hasOwn(parent, path[path.length - 1]!);
      return had ? updateAt(current, path, undefined, true) : current;
    },
    revert(current) {
      return had ? updateAt(current, parentPath, parent) : current;
    },
  };
}
const clearAt = (store: ProjectStore, label: string, loc: Loc): void => runCommand(store, clearCommand(label, loc.path, targetOf(loc)));

/** Add `item` to the list at `loc`, making the list when the field is absent. */
function pushItem(store: ProjectStore, label: string, loc: Loc, item: unknown, index?: number): void {
  const parent = readLoc(store, loc.map === undefined ? { path: loc.path.slice(0, -1) } : { map: loc.map, path: loc.path.slice(0, -1) });
  if (isRecord(parent) && !Object.hasOwn(parent, lastKey(loc))) setAt(store, label, loc, [item]);
  else runCommand(store, insertItemCommand(label, loc.path, item, index, targetOf(loc)));
}

/** A lowercase id that fits the format, built from a name and not already in `taken`. */
export function uniqueId(name: string, taken: readonly string[], prefix = 'item'): string {
  let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (slug === '' || !/^[a-z]/.test(slug)) slug = `${prefix}-${slug}`.replace(/-+$/, '');
  if (!taken.includes(slug)) return slug;
  for (let n = 2; ; n++) if (!taken.includes(`${slug}-${n}`)) return `${slug}-${n}`;
}

// ---- Reading ------------------------------------------------------------------------

export interface FlagRow {
  readonly id: string;
  readonly kind: string;
  readonly initial?: boolean | number;
  readonly index: number;
}
export interface TaskRow {
  readonly id: string;
  readonly name: string;
  readonly region: string | null;
  /** The map the task speaks of (`map` of the task); null when it acts on the map being played. */
  readonly map: string | null;
  /** The journal's hint line for the task; null when it has none. */
  readonly hint: string | null;
  readonly index: number;
  /** How many steps `done` has. */
  readonly steps: number;
}
export interface EventRow {
  readonly id: string;
  readonly index: number;
  readonly map: string | null;
  readonly trigger: Readonly<Record<string, unknown>>;
  readonly steps: number;
}
export interface EntityRow {
  readonly map: string;
  readonly id: string;
  readonly index: number;
  readonly kind: string;
  /** The cases of its script; 0 when it has none. */
  readonly cases: number;
}

export function readFlags(value: unknown): FlagRow[] {
  if (!isRecord(value)) return [];
  return list(value.flags).flatMap((f, index) => (isRecord(f)
    ? [{ id: text(f.id), kind: text(f.kind), ...(typeof f.initial === 'boolean' || typeof f.initial === 'number' ? { initial: f.initial } : {}), index }]
    : []));
}

export function readTasks(value: unknown): TaskRow[] {
  if (!isRecord(value)) return [];
  return list(value.tasks).flatMap((t, index) => (isRecord(t)
    ? [{ id: text(t.id), name: text(t.name), region: typeof t.region === 'string' ? t.region : null, map: typeof t.map === 'string' ? t.map : null, hint: typeof t.hint === 'string' ? t.hint : null, index, steps: list(t.done).length }]
    : []));
}

export function readEvents(value: unknown): EventRow[] {
  if (!isRecord(value)) return [];
  return list(value.events).flatMap((e, index) => (isRecord(e)
    ? [{ id: text(e.id), index, map: typeof e.map === 'string' ? e.map : null, trigger: isRecord(e.trigger) ? e.trigger : {}, steps: list(e.steps).length }]
    : []));
}

/** The map the project starts on, or its first map; null for a generated world. */
export function startMapOf(value: unknown): string | null {
  const world = isRecord(value) && isRecord(value.world) ? value.world : null;
  if (!world) return null;
  if (isRecord(world.start) && typeof world.start.map === 'string') return world.start.map;
  const maps = list(world.maps).filter((m): m is string => typeof m === 'string');
  return maps[0] ?? null;
}

/** The names of the world's maps, in its order, then any other open map files. */
export function mapNames(value: unknown, maps: Readonly<Record<string, unknown>>): string[] {
  const world = isRecord(value) && isRecord(value.world) ? value.world : null;
  const listed = world ? list(world.maps).filter((m): m is string => typeof m === 'string') : [];
  return [...listed, ...Object.keys(maps).filter(k => !listed.includes(k))].filter(k => Object.hasOwn(maps, k));
}

/** Every entity of every open map, with how many cases its script has. */
export function readEntities(value: unknown, maps: Readonly<Record<string, unknown>>): EntityRow[] {
  const out: EntityRow[] = [];
  for (const map of mapNames(value, maps)) {
    const file = maps[map];
    if (!isRecord(file)) continue;
    list(file.entities).forEach((e, index) => {
      if (isRecord(e)) out.push({ map, id: text(e.id), index, kind: text(e.kind), cases: list(e.script).length });
    });
  }
  return out;
}

const entityIndex = (maps: Readonly<Record<string, unknown>>, map: string, id: string): number => {
  const file = maps[map];
  const at = isRecord(file) ? list(file.entities).findIndex(e => isRecord(e) && e.id === id) : -1;
  if (at < 0) throw new Error(`Map '${map}' has no entity '${id}'.`);
  return at;
};

/** Where an entity's script (the list of cases) lives. */
export const scriptLoc = (store: ProjectStore, map: string, entity: string): Loc => ({ map, path: ['entities', entityIndex(store.maps, map, entity), 'script'] });

// ---- Conditions ---------------------------------------------------------------------

/** What a condition leaf reads: `{ flag, op?, value? }`. */
export type Leaf = Extract<Condition, { readonly flag: string }>;

export const isLeaf = (c: unknown): c is Leaf => isRecord(c) && typeof c.flag === 'string';
export const COMPARES = ['==', '!=', '<', '<=', '>', '>='] as const;

// ---- What a form needs to know ------------------------------------------------------

/** The names a script can refer to, for the choices in a form. */
export interface StoryContext {
  readonly flags: readonly { readonly id: string; readonly kind: string }[];
  readonly tasks: readonly string[];
  readonly items: readonly string[];
  /** The ids of the entities on the map the script speaks of. */
  readonly entities: readonly string[];
  readonly species: readonly string[];
  readonly maps: readonly string[];
  /** The entity whose script this is, when it is one. */
  readonly self: string | null;
}

export function storyContext(value: unknown, maps: Readonly<Record<string, unknown>>, loc?: Loc): StoryContext {
  let map: string | null = loc?.map ?? null;
  if (map === null && loc && loc.path[0] === 'events' && typeof loc.path[1] === 'number' && isRecord(value)) {
    const e = list(value.events)[loc.path[1]];
    if (isRecord(e) && typeof e.map === 'string') map = e.map;
  }
  map ??= startMapOf(value);
  const file = map !== null && Object.hasOwn(maps, map) ? maps[map] : undefined;
  const entities = isRecord(file) ? list(file.entities).flatMap(e => (isRecord(e) && typeof e.id === 'string' ? [e.id] : [])) : [];
  let self: string | null = null;
  if (loc?.map !== undefined && loc.path[0] === 'entities' && typeof loc.path[1] === 'number' && isRecord(file)) {
    const e = list(file.entities)[loc.path[1]];
    if (isRecord(e) && typeof e.id === 'string') self = e.id;
  }
  const items = new Set<string>();
  for (const o of scan(value, maps)) if (o.name.startsWith('item:')) items.add(o.name.slice(5));
  return {
    flags: readFlags(value).map(f => ({ id: f.id, kind: f.kind })),
    tasks: readTasks(value).map(t => t.id),
    items: [...items],
    entities,
    species: isRecord(value) ? list(value.species).flatMap(s => (isRecord(s) && typeof s.id === 'string' ? [s.id] : [])) : [],
    maps: mapNames(value, maps),
    self,
  };
}

const ctxOf = (store: ProjectStore, loc?: Loc): StoryContext => storyContext(store.value, store.maps, loc);

// ---- The form of each step kind -----------------------------------------------------

export type StepName = Step['do'];
export type FieldType = 'text' | 'pages' | 'integer' | 'number' | 'boolean' | 'choice' | 'value' | 'flag' | 'counter' | 'item' | 'entity' | 'species' | 'map';

/** One field of a step (or trigger). `key` is a dotted path: `opponent.species`. */
export interface FieldSpec {
  readonly key: string;
  readonly label: string;
  readonly type: FieldType;
  readonly optional?: boolean;
  readonly choices?: readonly string[];
  readonly hint?: string;
}

export interface StepKindSpec {
  readonly kind: StepName;
  readonly label: string;
  readonly blurb: string;
  readonly fields: readonly FieldSpec[];
}

export const FACING_CHOICES = ['north', 'east', 'south', 'west'] as const;
const tile = (prefix: string): FieldSpec[] => [
  { key: `${prefix}x`, label: 'Column', type: 'integer', hint: 'tile column, 0 to 254' },
  { key: `${prefix}y`, label: 'Row', type: 'integer', hint: 'tile row, 0 to 254' },
];

/**
 * How each step kind is edited: add a step kind to the content format and the build fails
 * here until this table describes it; the test checks the table against the format's own
 * list. The view builds a form from these rows and from nothing else.
 */
export const STEP_KINDS: Readonly<Record<StepName, StepKindSpec>> = {
  say: { kind: 'say', label: 'Say', blurb: 'Show text in the dialogue box and wait for it to be closed.', fields: [
    { key: 'pages', label: 'Pages', type: 'pages', hint: 'one to 32 pages of text' },
    { key: 'speaker', label: 'Speaker', type: 'text', optional: true },
  ] },
  set: { kind: 'set', label: 'Set a flag', blurb: 'Make a flag true or false, or give a counter a value.', fields: [
    { key: 'flag', label: 'Flag', type: 'flag' },
    { key: 'value', label: 'Value', type: 'value', optional: true, hint: 'true when blank' },
  ] },
  add: { kind: 'add', label: 'Add to a counter', blurb: 'Add a whole number (negative to subtract) to a counter.', fields: [
    { key: 'flag', label: 'Counter', type: 'counter' },
    { key: 'amount', label: 'Amount', type: 'integer', hint: 'not 0' },
  ] },
  give: { kind: 'give', label: 'Give an item', blurb: 'Put items in the inventory.', fields: [
    { key: 'item', label: 'Item', type: 'item' },
    { key: 'count', label: 'How many', type: 'integer', optional: true, hint: '1 when blank' },
  ] },
  take: { kind: 'take', label: 'Take an item', blurb: 'Remove items from the inventory (never below none).', fields: [
    { key: 'item', label: 'Item', type: 'item' },
    { key: 'count', label: 'How many', type: 'integer', optional: true, hint: '1 when blank' },
  ] },
  move: { kind: 'move', label: 'Move an entity', blurb: 'Put an entity on a tile.', fields: [{ key: 'entity', label: 'Entity', type: 'entity' }, ...tile('')] },
  face: { kind: 'face', label: 'Turn an entity', blurb: 'Make an entity face a direction, or the player.', fields: [
    { key: 'entity', label: 'Entity', type: 'entity' },
    { key: 'facing', label: 'Facing', type: 'choice', choices: [...FACING_CHOICES, 'player'] },
  ] },
  show: { kind: 'show', label: 'Show an entity', blurb: 'Put a hidden entity back on the map.', fields: [{ key: 'entity', label: 'Entity', type: 'entity' }] },
  hide: { kind: 'hide', label: 'Hide an entity', blurb: 'Take an entity off the map.', fields: [{ key: 'entity', label: 'Entity', type: 'entity' }] },
  warp: { kind: 'warp', label: 'Move the player', blurb: 'Put the player on a tile of this map.', fields: [
    ...tile(''),
    { key: 'facing', label: 'Facing', type: 'choice', choices: FACING_CHOICES, optional: true },
    { key: 'map', label: 'Map', type: 'map', optional: true, hint: 'the current map only, for now' },
  ] },
  rest: { kind: 'rest', label: 'Rest here', blurb: 'Heal the whole party and make this tile the place the player comes back to after a lost battle.', fields: [] },
  battle: { kind: 'battle', label: 'Start a battle', blurb: 'Ask for a battle against a creature.', fields: [
    { key: 'opponent.species', label: 'Species', type: 'species' },
    { key: 'opponent.level', label: 'Level', type: 'integer', hint: '1 to 100' },
    { key: 'wait', label: 'Wait for it', type: 'boolean', optional: true, hint: 'pause the script until the battle ends' },
  ] },
  deed: { kind: 'deed', label: 'Do a deed', blurb: 'A deed opens colour round a place; a task deed fills the region.', fields: [
    { key: 'kind', label: 'Kind', type: 'text', hint: 'task, capture or your own' },
    ...tile('place.'),
    { key: 'radius', label: 'Radius', type: 'number', hint: '0.5 to 64 tiles' },
    { key: 'amount', label: 'Amount', type: 'number', hint: '0 to 1' },
    { key: 'map', label: 'Map', type: 'map', optional: true, hint: 'the map the place is on and the deed opens, even when the player is elsewhere; absent means the map the script acts on' },
  ] },
  wait: { kind: 'wait', label: 'Wait', blurb: 'Pause the script for some seconds.', fields: [{ key: 'seconds', label: 'Seconds', type: 'number', hint: '0 to 60' }] },
  'walk-to': { kind: 'walk-to', label: 'Walk an entity', blurb: 'Walk an entity in a straight line to a tile and wait until it arrives; nothing in the way stops it.', fields: [
    { key: 'entity', label: 'Entity', type: 'entity' },
    ...tile(''),
    { key: 'speed', label: 'Speed', type: 'number', optional: true, hint: 'tiles a second, 0.25 to 12; 2.5 when blank' },
  ] },
  fade: { kind: 'fade', label: 'Fade the picture', blurb: 'Darken the picture to black, or bring it back, over some seconds, and wait for it.', fields: [
    { key: 'to', label: 'To', type: 'choice', choices: ['black', 'clear'] },
    { key: 'seconds', label: 'Seconds', type: 'number', hint: '0 to 20; 0 is at once' },
  ] },
  'look-at': { kind: 'look-at', label: 'Point the camera', blurb: 'Point the views at an entity or a tile; with neither, back at the player. A hint the views honour; nothing waits.', fields: [
    { key: 'entity', label: 'Entity', type: 'entity', optional: true, hint: 'or give a tile below' },
    { key: 'x', label: 'Column', type: 'integer', optional: true, hint: 'tile column, 0 to 254' },
    { key: 'y', label: 'Row', type: 'integer', optional: true, hint: 'tile row, 0 to 254' },
  ] },
  end: { kind: 'end', label: 'End', blurb: 'Stop the script here (with a condition, an early exit).', fields: [] },
};

/** The order kinds are offered in. */
export const STEP_ORDER: readonly StepName[] = ['say', 'set', 'add', 'give', 'take', 'move', 'face', 'show', 'hide', 'warp', 'rest', 'battle', 'deed', 'wait', 'walk-to', 'fade', 'look-at', 'end'];

export type TriggerName = Trigger['kind'];
export interface TriggerKindSpec {
  readonly kind: TriggerName;
  readonly label: string;
  readonly fields: readonly FieldSpec[];
}
export const TRIGGER_KINDS: Readonly<Record<TriggerName, TriggerKindSpec>> = {
  start: { kind: 'start', label: 'When the game begins', fields: [] },
  interact: { kind: 'interact', label: 'When the player talks to', fields: [{ key: 'entity', label: 'Entity', type: 'entity' }] },
  enter: { kind: 'enter', label: 'When the player steps on', fields: tile('') },
  flag: { kind: 'flag', label: 'When a flag changes', fields: [
    { key: 'flag', label: 'Flag', type: 'text', hint: 'a declared name, or beacon:x,y, task:id, item:id' },
    { key: 'is', label: 'Becomes', type: 'value', optional: true, hint: 'true when blank' },
  ] },
};
export const TRIGGER_ORDER: readonly TriggerName[] = ['start', 'interact', 'enter', 'flag'];

/** The names a field of this type offers. */
export function optionsFor(type: FieldType, ctx: StoryContext): readonly string[] {
  switch (type) {
    case 'flag': return ctx.flags.map(f => f.id);
    case 'counter': return ctx.flags.filter(f => f.kind === 'counter').map(f => f.id);
    case 'item': return ctx.items;
    case 'entity': return ctx.entities;
    case 'species': return ctx.species;
    case 'map': return ctx.maps;
    default: return [];
  }
}

/** The step a new one of this kind starts as. It is valid when the project has what it names; otherwise the name is left empty. */
export function defaultStep(kind: StepName, ctx: StoryContext): Step {
  const flag = ctx.flags.find(f => f.kind === 'flag')?.id ?? ctx.flags[0]?.id ?? '';
  const counter = ctx.flags.find(f => f.kind === 'counter')?.id ?? '';
  const entity = ctx.self ?? ctx.entities[0] ?? '';
  const item = ctx.items[0] ?? 'new-item';
  switch (kind) {
    case 'say': return { do: 'say', pages: ['New line of dialogue.'] };
    case 'set': return { do: 'set', flag };
    case 'add': return { do: 'add', flag: counter, amount: 1 };
    case 'give': return { do: 'give', item };
    case 'take': return { do: 'take', item };
    case 'move': return { do: 'move', entity, x: 0, y: 0 };
    case 'face': return { do: 'face', entity, facing: 'player' };
    case 'show': return { do: 'show', entity };
    case 'hide': return { do: 'hide', entity };
    case 'warp': return { do: 'warp', x: 0, y: 0 };
    case 'rest': return { do: 'rest' };
    case 'battle': return { do: 'battle', opponent: { species: ctx.species[0] ?? '', level: 5 } };
    case 'deed': return { do: 'deed', kind: 'task', place: { x: 0, y: 0 }, radius: 8, amount: 0.5 };
    case 'wait': return { do: 'wait', seconds: 1 };
    case 'walk-to': return { do: 'walk-to', entity, x: 0, y: 0 };
    case 'fade': return { do: 'fade', to: 'black', seconds: 1 };
    case 'look-at': return { do: 'look-at', ...(entity === '' ? {} : { entity }) };
    case 'end': return { do: 'end' };
  }
}

export function defaultTrigger(kind: TriggerName, ctx: StoryContext): Trigger {
  switch (kind) {
    case 'start': return { kind: 'start' };
    case 'interact': return { kind: 'interact', entity: ctx.entities[0] ?? '' };
    case 'enter': return { kind: 'enter', x: 0, y: 0 };
    case 'flag': return { kind: 'flag', flag: ctx.flags[0]?.id ?? '' };
  }
}

/** A leaf for a new condition: the first declared name. */
export const defaultLeaf = (ctx: StoryContext): Leaf => ({ flag: ctx.flags[0]?.id ?? '' });

/**
 * Turn what a form gave into the value to store; `undefined` means "leave the field out".
 * A refusal is a sentence. Ranges are the validator's to report, not this function's to clamp.
 */
export function coerceField(spec: FieldSpec, raw: unknown): unknown {
  const what = spec.label.toLowerCase();
  const blank = raw === undefined || raw === null || raw === '';
  switch (spec.type) {
    case 'pages':
      if (!Array.isArray(raw) || !raw.every(p => typeof p === 'string')) throw new Error('The pages of a say step are a list of texts.');
      return raw;
    case 'integer':
    case 'number': {
      if (blank) {
        if (spec.optional) return undefined;
        throw new Error(`The ${what} needs a number.`);
      }
      const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
      if (!Number.isFinite(n)) throw new Error(`The ${what} must be a number, not '${String(raw)}'.`);
      if (spec.type === 'integer' && !Number.isInteger(n)) throw new Error(`The ${what} must be a whole number.`);
      return n;
    }
    case 'boolean': {
      const b = typeof raw === 'boolean' ? raw : raw === 'true' ? true : raw === 'false' ? false : null;
      if (b === null) throw new Error(`The ${what} is true or false.`);
      return spec.optional && !b ? undefined : b;
    }
    case 'choice':
      if (blank) {
        if (spec.optional) return undefined;
        throw new Error(`The ${what} needs one of ${(spec.choices ?? []).join(', ')}.`);
      }
      if (!(spec.choices ?? []).includes(String(raw))) throw new Error(`The ${what} is one of ${(spec.choices ?? []).join(', ')}, not '${String(raw)}'.`);
      return String(raw);
    case 'value': {
      if (blank) return undefined;
      if (typeof raw === 'boolean' || typeof raw === 'number') return raw;
      const s = String(raw).trim();
      if (s === 'true') return true;
      if (s === 'false') return false;
      if (s !== '' && Number.isFinite(Number(s))) return Number(s);
      throw new Error(`The ${what} is true, false or a number, not '${s}'.`);
    }
    default: {
      const s = raw === undefined || raw === null ? '' : String(raw).trim();
      return s === '' && spec.optional ? undefined : s;
    }
  }
}

const fieldOf = (fields: readonly FieldSpec[], key: string, owner: string): FieldSpec => {
  const spec = fields.find(f => f.key === key);
  if (!spec) throw new Error(`A ${owner} has no field '${key}'.`);
  return spec;
};

// ---- Step lists ---------------------------------------------------------------------

const stepsAt = (store: ProjectStore, loc: Loc): unknown[] => {
  const steps = readLoc(store, loc);
  if (!Array.isArray(steps)) throw new Error(`'${pathText(loc)}' is not a list of steps.`);
  return steps;
};

const lastKey = (loc: Loc): string | number => loc.path[loc.path.length - 1]!;

/** Add a step of `kind` before position `at` (default: the end) of the list at `loc`. A task's `done` list is made when it is absent. Returns the new step's index. */
export function addStep(store: ProjectStore, loc: Loc, kind: StepName, at?: number): number {
  if (!Object.hasOwn(STEP_KINDS, kind)) throw new Error(`There is no step kind '${String(kind)}'.`);
  const existing = (() => {
    try {
      return stepsAt(store, loc);
    } catch (error) {
      if (lastKey(loc) === 'done') return [];
      throw error;
    }
  })();
  const index = at ?? existing.length;
  pushItem(store, `Add a ${STEP_KINDS[kind].label.toLowerCase()} step`, loc, defaultStep(kind, ctxOf(store, loc)), index);
  return index;
}

/** Remove step `index`. The last step of a task's `done` removes the list itself (an empty list is not allowed there). */
export function removeStep(store: ProjectStore, loc: Loc, index: number): void {
  const steps = stepsAt(store, loc);
  if (!Number.isInteger(index) || index < 0 || index >= steps.length) throw new Error(`There is no step ${index + 1}.`);
  if (steps.length === 1 && lastKey(loc) === 'done') return clearAt(store, 'Remove the last step', loc);
  runCommand(store, removeItemCommand(`Remove step ${index + 1}`, loc.path, index, targetOf(loc)));
}

/** Move step `from` to position `to`, as one undo step. */
export function moveStep(store: ProjectStore, loc: Loc, from: number, to: number): void {
  const steps = stepsAt(store, loc);
  for (const n of [from, to]) if (!Number.isInteger(n) || n < 0 || n >= steps.length) throw new Error(`There is no position ${n + 1} among ${steps.length} steps.`);
  if (from === to) return;
  const item = steps[from];
  commandsFor(store).group(`Move step ${from + 1} to ${to + 1}`, () => {
    runCommand(store, removeItemCommand('Take the step out', loc.path, from, targetOf(loc)));
    runCommand(store, insertItemCommand('Put the step back', loc.path, item, to, targetOf(loc)));
  });
}

/** Change what kind a step is. It starts from the new kind's default and keeps its own condition. */
export function setStepKind(store: ProjectStore, loc: Loc, index: number, kind: StepName): void {
  const steps = stepsAt(store, loc);
  const old = steps[index];
  if (!isRecord(old)) throw new Error(`There is no step ${index + 1}.`);
  if (!Object.hasOwn(STEP_KINDS, kind)) throw new Error(`There is no step kind '${String(kind)}'.`);
  const next: Record<string, unknown> = { ...defaultStep(kind, ctxOf(store, loc)) };
  if (old.when !== undefined) next.when = old.when;
  setAt(store, `Make step ${index + 1} a ${STEP_KINDS[kind].label.toLowerCase()} step`, under(loc, index), next);
}

/** Edit one field of a step; an empty optional field is left out. */
export function setStepField(store: ProjectStore, loc: Loc, index: number, key: string, raw: unknown): void {
  const step = stepsAt(store, loc)[index];
  if (!isRecord(step) || typeof step.do !== 'string' || !Object.hasOwn(STEP_KINDS, step.do)) throw new Error(`There is no step ${index + 1}.`);
  const spec = fieldOf(STEP_KINDS[step.do as StepName].fields, key, `${step.do} step`);
  const value = coerceField(spec, raw);
  const target = under(loc, index, ...key.split('.'));
  const label = `Set ${spec.label.toLowerCase()} of step ${index + 1}`;
  if (value === undefined) clearAt(store, label, target);
  else setAt(store, label, target, value);
}

// ---- Condition trees ----------------------------------------------------------------

/** Set (or, with `undefined`, remove) the condition at `loc`, a `when` key or a node inside one. */
export function setCondition(store: ProjectStore, loc: Loc, condition: Condition | undefined): void {
  if (condition === undefined) return removeCondition(store, loc);
  setAt(store, 'Set the condition', loc, condition);
}

/** Wrap the condition at `loc` in all, any or not. */
export function wrapCondition(store: ProjectStore, loc: Loc, kind: 'all' | 'any' | 'not'): void {
  const node = readLoc(store, loc) as Condition;
  setAt(store, `Wrap the condition in ${kind}`, loc, kind === 'not' ? { not: node } : { [kind]: [node] });
}

/** Replace a group of one condition, or a `not`, by what it holds. */
export function unwrapCondition(store: ProjectStore, loc: Loc): void {
  const node = readLoc(store, loc);
  if (isRecord(node) && isRecord(node.not)) return setAt(store, 'Unwrap the condition', loc, node.not);
  for (const key of ['all', 'any'] as const) {
    const children = isRecord(node) ? node[key] : undefined;
    if (Array.isArray(children)) {
      if (children.length !== 1) throw new Error(`Only a group of one condition can be unwrapped; this ${key} holds ${children.length}.`);
      return setAt(store, 'Unwrap the condition', loc, children[0]);
    }
  }
  throw new Error('Only an all, any or not can be unwrapped.');
}

/** Add a condition to the group at `loc`. On a single comparison, make it a group of both; on a missing condition, set it. */
export function addCondition(store: ProjectStore, loc: Loc, leaf?: Leaf): void {
  const fresh = leaf ?? defaultLeaf(ctxOf(store, loc));
  let node: unknown;
  try {
    node = readLoc(store, loc);
  } catch {
    // The parent exists (the key is just absent): nothing to combine with.
    return setAt(store, 'Add a condition', loc, fresh);
  }
  if (isRecord(node) && Array.isArray(node.all)) runCommand(store, insertItemCommand('Add a condition', [...loc.path, 'all'], fresh, undefined, targetOf(loc)));
  else if (isRecord(node) && Array.isArray(node.any)) runCommand(store, insertItemCommand('Add a condition', [...loc.path, 'any'], fresh, undefined, targetOf(loc)));
  else if (isRecord(node) && node.not !== undefined) throw new Error('A not holds one condition; wrap it in an all or an any to add another.');
  else setAt(store, 'Add a condition', loc, { all: [node, fresh] });
}

/**
 * Remove the condition at `loc`. A group left empty goes too, and so does a `not` whose
 * condition went; at the top the `when` key is removed (a task's cannot be: it needs one).
 */
export function removeCondition(store: ProjectStore, loc: Loc): void {
  let path = loc.path;
  for (;;) {
    const last = path[path.length - 1];
    const here: Loc = loc.map === undefined ? { path } : { map: loc.map, path };
    if (typeof last === 'number') {
      const listPath = path.slice(0, -1);
      const children = readLoc(store, { ...here, path: listPath });
      if (Array.isArray(children) && children.length > 1) return runCommand(store, removeItemCommand('Remove the condition', listPath, last, targetOf(loc)));
      path = listPath.slice(0, -1);
    } else if (last === 'not') {
      path = path.slice(0, -1);
    } else if (last === 'when') {
      if (path[0] === 'tasks' && path.length === 3) throw new Error('A task needs a condition: change it instead of removing it.');
      return clearAt(store, 'Remove the condition', here);
    } else throw new Error(`'${pathText(loc)}' is not a condition that can be removed.`);
  }
}

/** Change one part of a comparison. `==` and a value of `true` are the defaults and are left out. */
export function setLeaf(store: ProjectStore, loc: Loc, patch: { flag?: string; op?: string; value?: unknown }): void {
  const old = readLoc(store, loc);
  if (!isLeaf(old)) throw new Error('That condition is not a comparison.');
  const next: Record<string, unknown> = { ...old };
  if (patch.flag !== undefined) next.flag = patch.flag.trim();
  if (patch.op !== undefined) {
    if (!(COMPARES as readonly string[]).includes(patch.op)) throw new Error(`A comparison is one of ${COMPARES.join(' ')}, not '${patch.op}'.`);
    next.op = patch.op;
  }
  if ('value' in patch) {
    const v = coerceField({ key: 'value', label: 'Value', type: 'value', optional: true }, patch.value);
    if (v === undefined) delete next.value;
    else next.value = v;
  }
  if (next.op === '==') delete next.op;
  if (next.value === true) delete next.value;
  setAt(store, 'Change the comparison', loc, next);
}

// ---- Beacon conditions ---------------------------------------------------------------

/** The tile and map of a beacon name (`beacon:3,4` or `beacon:3,4@cellar`), or null when the name is not one. */
export const beaconParts = (flag: string): { readonly x: number; readonly y: number; readonly map: string | null } | null => parseBeacon(flag);

/** The beacon name for a tile and, optionally, a map. */
export const beaconName = (x: number, y: number, map: string | null): string => `beacon:${x},${y}${map === null || map === '' ? '' : `@${map}`}`;

/**
 * Change one part of the beacon a comparison reads: its column, its row or its map (`null` or blank: the map being
 * played). The comparison's flag is rewritten as one name. A comparison that does not read a beacon is refused.
 */
export function setBeaconPart(store: ProjectStore, loc: Loc, patch: { x?: unknown; y?: unknown; map?: string | null }): void {
  const old = readLoc(store, loc);
  const parts = isLeaf(old) ? beaconParts(old.flag) : null;
  if (!parts) throw new Error('That condition does not read a beacon.');
  const whole = (value: unknown, what: string): number => {
    const n = typeof value === 'number' ? value : Number(String(value).trim());
    if (String(value).trim() === '' || !Number.isInteger(n) || n < 0) throw new Error(`The ${what} of a beacon is a whole number, 0 or more; '${String(value)}' is not.`);
    return n;
  };
  const x = 'x' in patch ? whole(patch.x, 'column') : parts.x;
  const y = 'y' in patch ? whole(patch.y, 'row') : parts.y;
  const map = 'map' in patch ? (patch.map === null || patch.map === undefined || patch.map.trim() === '' ? null : patch.map.trim()) : parts.map;
  setLeaf(store, loc, { flag: beaconName(x, y, map) });
}

/** A name for the first beacon of `map` (or the map being played, with `null`): a comparison for a new beacon condition. */
export const beaconLeaf = (map: string | null = null): Leaf => ({ flag: beaconName(0, 0, map) });

// ---- Cross-references ---------------------------------------------------------------

/** One place a name is set or read. `focus` is its path, for `context.focus`. */
export interface Ref {
  readonly how: 'set' | 'read';
  readonly focus: string;
  readonly label: string;
}

export interface Occurrence extends Ref {
  readonly name: string;
  readonly loc: Loc;
  /** The path of the name itself, for rewriting it. */
  readonly at: Path;
}

/** Every place the story sets or reads a name. */
export function scan(value: unknown, maps: Readonly<Record<string, unknown>>): Occurrence[] {
  const out: Occurrence[] = [];
  const note = (how: 'set' | 'read', name: string, loc: Loc, at: Path, label: string): void => {
    if (name !== '') out.push({ how, name, focus: pathText(loc), label, loc, at });
  };

  const condition = (c: unknown, loc: Loc, label: string): void => {
    if (!isRecord(c)) return;
    if (typeof c.flag === 'string') return note('read', c.flag, loc, [...loc.path, 'flag'], label);
    for (const key of ['all', 'any'] as const) list(c[key]).forEach((child, i) => condition(child, under(loc, key, i), label));
    if (c.not !== undefined) condition(c.not, under(loc, 'not'), label);
  };
  const steps = (v: unknown, loc: Loc, label: string): void => {
    list(v).forEach((s, i) => {
      if (!isRecord(s)) return;
      const at = under(loc, i);
      const name = `${label}, step ${i + 1}`;
      if (s.when !== undefined) condition(s.when, under(at, 'when'), `${name}, its condition`);
      if ((s.do === 'set' || s.do === 'add') && typeof s.flag === 'string') note('set', s.flag, at, [...at.path, 'flag'], name);
      if ((s.do === 'give' || s.do === 'take') && typeof s.item === 'string') note('set', `item:${s.item}`, at, [...at.path, 'item'], name);
    });
  };

  if (isRecord(value)) {
    list(value.tasks).forEach((t, i) => {
      if (!isRecord(t)) return;
      const loc: Loc = { path: ['tasks', i] };
      const label = `Task '${text(t.id)}'`;
      note('set', `task:${text(t.id)}`, loc, [...loc.path, 'id'], `${label}, done when its condition holds`);
      condition(t.when, under(loc, 'when'), `${label}, condition`);
      steps(t.done, under(loc, 'done'), label);
    });
    list(value.events).forEach((e, i) => {
      if (!isRecord(e)) return;
      const loc: Loc = { path: ['events', i] };
      const label = `Event '${text(e.id)}'`;
      if (isRecord(e.trigger) && e.trigger.kind === 'flag' && typeof e.trigger.flag === 'string') note('read', e.trigger.flag, under(loc, 'trigger'), [...loc.path, 'trigger', 'flag'], `${label}, trigger`);
      if (e.when !== undefined) condition(e.when, under(loc, 'when'), `${label}, condition`);
      steps(e.steps, under(loc, 'steps'), label);
    });
  }
  for (const map of Object.keys(maps)) {
    const file = maps[map];
    if (!isRecord(file)) continue;
    list(file.entities).forEach((e, ei) => {
      if (!isRecord(e)) return;
      list(e.script).forEach((c, ci) => {
        if (!isRecord(c)) return;
        const loc: Loc = { map, path: ['entities', ei, 'script', ci] };
        const label = `${text(e.id)} (${map}), case ${ci + 1}`;
        if (c.when !== undefined) condition(c.when, under(loc, 'when'), `${label}, condition`);
        steps(c.steps, under(loc, 'steps'), label);
      });
      // A challenger's flag is set when they are beaten and read whenever they decide whether to challenge.
      if (isRecord(e.challenger) && typeof e.challenger.flag === 'string') {
        const loc: Loc = { map, path: ['entities', ei, 'challenger'] };
        const label = `${text(e.id)} (${map}), challenger`;
        note('set', e.challenger.flag, loc, [...loc.path, 'flag'], `${label}, when beaten`);
        note('read', e.challenger.flag, loc, [...loc.path, 'flag'], `${label}, before challenging`);
      }
    });
  }
  return out;
}

export type Subject = 'flag' | 'counter' | 'task' | 'item' | 'beacon' | 'undeclared';

/** One name and where the story sets and reads it. */
export interface CrossRef {
  readonly name: string;
  readonly subject: Subject;
  readonly setBy: readonly Ref[];
  readonly readBy: readonly Ref[];
}

/**
 * For each declared flag and task, and each item and built-in name the scripts mention (and
 * each undeclared name they use), where it is set and where it is read. Declared flags and
 * tasks come first in project order, then the rest by name.
 */
export function crossReferences(value: unknown, maps: Readonly<Record<string, unknown>>): CrossRef[] {
  const flags = readFlags(value);
  const tasks = readTasks(value);
  const subjectOf = (name: string): Subject => {
    const flag = flags.find(f => f.id === name);
    if (flag) return flag.kind === 'counter' ? 'counter' : 'flag';
    if (name.startsWith('task:')) return tasks.some(t => `task:${t.id}` === name) ? 'task' : 'undeclared';
    if (name.startsWith('item:')) return 'item';
    if (name.startsWith('beacon:')) return 'beacon';
    return 'undeclared';
  };
  const found = new Map<string, { setBy: Ref[]; readBy: Ref[] }>();
  const entry = (name: string) => {
    let e = found.get(name);
    if (!e) found.set(name, (e = { setBy: [], readBy: [] }));
    return e;
  };
  for (const f of flags) entry(f.id);
  for (const t of tasks) entry(`task:${t.id}`);
  for (const o of scan(value, maps)) (o.how === 'set' ? entry(o.name).setBy : entry(o.name).readBy).push({ how: o.how, focus: o.focus, label: o.label });
  const declared = [...flags.map(f => f.id), ...tasks.map(t => `task:${t.id}`)];
  const rest = [...found.keys()].filter(n => !declared.includes(n)).sort();
  return [...new Set([...declared, ...rest])].map(name => ({ name, subject: subjectOf(name), setBy: found.get(name)!.setBy, readBy: found.get(name)!.readBy }));
}

export interface StoryWarning {
  /** Where to look: `flags[1]`, `tasks[0]`, `events[2]`. */
  readonly path: string;
  readonly message: string;
}

const compare = (left: number, op: string, right: number): boolean => {
  switch (op) {
    case '!=': return left !== right;
    case '<': return left < right;
    case '<=': return left <= right;
    case '>': return left > right;
    case '>=': return left >= right;
    default: return left === right;
  }
};

/** Whether a condition can come out `want`, taking every undeclared name as the constant 0 and every other name as free. */
function possible(c: unknown, want: boolean, known: (name: string) => boolean): boolean {
  if (!isRecord(c)) return true;
  if (Array.isArray(c.all)) return want ? c.all.every(x => possible(x, true, known)) : c.all.some(x => possible(x, false, known));
  if (Array.isArray(c.any)) return want ? c.any.some(x => possible(x, true, known)) : c.any.every(x => possible(x, false, known));
  if (c.not !== undefined) return possible(c.not, !want, known);
  if (typeof c.flag === 'string' && !known(c.flag)) {
    const right = typeof c.value === 'boolean' ? Number(c.value) : typeof c.value === 'number' ? c.value : 1;
    return compare(0, typeof c.op === 'string' ? c.op : '==', right) === want;
  }
  return true;
}

function readNames(c: unknown, into: Set<string>): void {
  if (!isRecord(c)) return;
  if (typeof c.flag === 'string') into.add(c.flag);
  for (const key of ['all', 'any'] as const) list(c[key]).forEach(x => readNames(x, into));
  if (c.not !== undefined) readNames(c.not, into);
}

/** Things that are legal but probably not meant: flags never set or never read, tasks that cannot be done, events with nothing to do. */
export function storyWarnings(value: unknown, maps: Readonly<Record<string, unknown>>): StoryWarning[] {
  const out: StoryWarning[] = [];
  const index = crossReferences(value, maps);
  for (const f of readFlags(value)) {
    const refs = index.find(r => r.name === f.id);
    if (!refs) continue;
    if (refs.setBy.length === 0) out.push({ path: `flags[${f.index}]`, message: `'${f.id}' is never set: no script sets it, so it keeps its starting value.` });
    if (refs.readBy.length === 0) out.push({ path: `flags[${f.index}]`, message: `'${f.id}' is never read: no condition or trigger looks at it.` });
  }
  const declared = new Set(readFlags(value).map(f => f.id));
  const taskIds = new Set(readTasks(value).map(t => t.id));
  const known = (name: string): boolean => (isBuiltinFlag(name) ? !name.startsWith('task:') || taskIds.has(name.slice(5)) : declared.has(name));
  if (isRecord(value)) {
    list(value.tasks).forEach((t, index) => {
      if (!isRecord(t) || possible(t.when, true, known)) return;
      const names = new Set<string>();
      readNames(t.when, names);
      const missing = [...names].filter(n => !known(n));
      out.push({ path: `tasks[${index}]`, message: `Task '${text(t.id)}' can never be done: its condition reads ${missing.map(n => `'${n}'`).join(', ')}, which ${missing.length === 1 ? 'is' : 'are'} not declared.` });
    });
    list(value.events).forEach((e, index) => {
      if (isRecord(e) && list(e.steps).length === 0) out.push({ path: `events[${index}]`, message: `Event '${text(e.id)}' has no steps.` });
    });
  }
  return [...out, ...mapWarnings(value, maps)];
}

/**
 * Every map the story names that the world does not list: a task's `map`, a deed's or warp's `map`, the map of a beacon a
 * condition or trigger reads (`beacon:3,4@cellar`) and an event's `map`. The validator reports these too; here they are
 * found by what names them, so the workshop can say which task, step or condition it is.
 */
export function mapWarnings(value: unknown, maps: Readonly<Record<string, unknown>>): StoryWarning[] {
  const world = isRecord(value) && isRecord(value.world) ? value.world : null;
  const listed = world ? list(world.maps).filter((m): m is string => typeof m === 'string') : null;
  const out: StoryWarning[] = [];
  const check = (map: unknown, path: string, what: string): void => {
    if (typeof map !== 'string' || map === '') return;
    if (listed === null) out.push({ path, message: `${what} names the map '${map}', but this project's world is generated and has no maps.` });
    else if (!listed.includes(map)) out.push({ path, message: `${what} names the map '${map}', which this project does not list in world.maps.` });
  };
  const steps = (v: unknown, loc: Loc, label: string): void => {
    list(v).forEach((st, i) => {
      if (!isRecord(st)) return;
      const at = under(loc, i);
      if (st.do === 'deed' || st.do === 'warp') check(st.map, `${pathText(at)}.map`, `${label}, step ${i + 1}`);
      if (isRecord(st.when)) condition(st.when, under(at, 'when'), `${label}, step ${i + 1}, its condition`);
    });
  };
  const condition = (c: unknown, loc: Loc, label: string): void => {
    if (!isRecord(c)) return;
    if (typeof c.flag === 'string') return check(parseBeacon(c.flag)?.map ?? undefined, `${pathText(under(loc, 'flag'))}`, `${label} reads a beacon and`);
    for (const key of ['all', 'any'] as const) list(c[key]).forEach((child, i) => condition(child, under(loc, key, i), label));
    if (c.not !== undefined) condition(c.not, under(loc, 'not'), label);
  };
  if (isRecord(value)) {
    list(value.tasks).forEach((t, i) => {
      if (!isRecord(t)) return;
      const loc: Loc = { path: ['tasks', i] };
      const label = `Task '${text(t.id)}'`;
      check(t.map, `tasks[${i}].map`, label);
      condition(t.when, under(loc, 'when'), label);
      steps(t.done, under(loc, 'done'), label);
    });
    list(value.events).forEach((e, i) => {
      if (!isRecord(e)) return;
      const loc: Loc = { path: ['events', i] };
      const label = `Event '${text(e.id)}'`;
      check(e.map, `events[${i}].map`, label);
      if (isRecord(e.trigger) && typeof e.trigger.flag === 'string') check(parseBeacon(e.trigger.flag)?.map ?? undefined, `events[${i}].trigger.flag`, `${label}, trigger reads a beacon and`);
      condition(e.when, under(loc, 'when'), label);
      steps(e.steps, under(loc, 'steps'), label);
    });
  }
  for (const map of Object.keys(maps)) {
    const file = maps[map];
    if (!isRecord(file)) continue;
    list(file.entities).forEach((e, ei) => {
      if (!isRecord(e)) return;
      list(e.script).forEach((c, ci) => {
        if (!isRecord(c)) return;
        const loc: Loc = { map, path: ['entities', ei, 'script', ci] };
        const label = `${text(e.id)} (${map}), case ${ci + 1}`;
        condition(c.when, under(loc, 'when'), label);
        steps(c.steps, under(loc, 'steps'), label);
      });
    });
  }
  return out;
}

// ---- Flags --------------------------------------------------------------------------

const flagAt = (value: unknown, id: string): FlagRow => {
  const row = readFlags(value).find(f => f.id === id);
  if (!row) throw new Error(`There is no flag '${id}'.`);
  return row;
};

const checkId = (id: string, what: string): string => {
  const trimmed = id.trim();
  if (!ID.test(trimmed)) throw new Error(`The id of a ${what} is lowercase letters, digits and hyphens, starting with a letter; '${trimmed}' is not.`);
  return trimmed;
};

/** Declare a flag or counter. `initial` is stored only when it is not the default (false, 0). */
export function createFlag(store: ProjectStore, id: string, kind: FlagKind = 'flag', initial?: boolean | number): string {
  const name = checkId(id, 'flag');
  if (readFlags(store.value).some(f => f.id === name)) throw new Error(`There is already a flag '${name}'.`);
  if (initial !== undefined && (kind === 'flag' ? typeof initial !== 'boolean' : !Number.isInteger(initial))) throw new Error(kind === 'flag' ? 'A flag starts true or false.' : 'A counter starts at a whole number.');
  const keep = initial !== undefined && initial !== false && initial !== 0;
  pushItem(store, `Declare ${kind} ${name}`, { path: ['flags'] }, { id: name, kind, ...(keep ? { initial } : {}) });
  return name;
}

/** Change what a flag starts as; `undefined` goes back to the default. */
export function setFlagInitial(store: ProjectStore, id: string, initial: boolean | number | undefined): void {
  const row = flagAt(store.value, id);
  const loc: Loc = { path: ['flags', row.index, 'initial'] };
  if (initial === undefined || initial === false || initial === 0) return row.initial === undefined ? undefined : clearAt(store, `Reset the start of ${id}`, loc);
  if (row.kind === 'flag' ? typeof initial !== 'boolean' : !Number.isInteger(initial)) throw new Error(row.kind === 'flag' ? 'A flag starts true or false.' : 'A counter starts at a whole number.');
  setAt(store, `Set the start of ${id}`, loc, initial);
}

/** Every place that sets or reads a declared name. */
export const usesOf = (value: unknown, maps: Readonly<Record<string, unknown>>, name: string): Ref[] =>
  scan(value, maps).filter(o => o.name === name).map(({ how, focus, label }) => ({ how, focus, label }));

const describeUses = (uses: readonly Ref[]): string => uses.map(u => `${u.label} (${u.how === 'set' ? 'sets it' : 'reads it'})`).join('; ');

export type DeleteResult = { readonly ok: true } | { readonly ok: false; readonly uses: readonly Ref[]; readonly message: string };

/** Delete a flag, unless a script sets or reads it: then nothing changes and every place is named. */
export function deleteFlag(store: ProjectStore, id: string): DeleteResult {
  const row = flagAt(store.value, id);
  const uses = usesOf(store.value, store.maps, id);
  if (uses.length > 0) return { ok: false, uses, message: `'${id}' is still used: ${describeUses(uses)}. Change those first.` };
  runCommand(store, removeItemCommand(`Delete flag ${id}`, ['flags'], row.index));
  return { ok: true };
}

/** Rename a flag everywhere it is set or read, as one undo step. */
export function renameFlag(store: ProjectStore, id: string, to: string): void {
  const row = flagAt(store.value, id);
  const name = checkId(to, 'flag');
  if (name === id) return;
  if (readFlags(store.value).some(f => f.id === name)) throw new Error(`There is already a flag '${name}'.`);
  commandsFor(store).group(`Rename flag ${id} to ${name}`, () => {
    setAt(store, 'Rename the declaration', { path: ['flags', row.index, 'id'] }, name);
    for (const o of scan(store.value, store.maps)) {
      if (o.name !== id) continue;
      setAt(store, `Rename a use in ${o.label}`, o.loc.map === undefined ? { path: o.at } : { map: o.loc.map, path: o.at }, name);
    }
  });
}

/** Change a flag into a counter or back. Refused while anything uses it, since their values would no longer fit. */
export function setFlagKind(store: ProjectStore, id: string, kind: FlagKind): void {
  const row = flagAt(store.value, id);
  if (row.kind === kind) return;
  const uses = usesOf(store.value, store.maps, id);
  if (uses.length > 0) throw new Error(`'${id}' is used (${describeUses(uses)}), so it cannot change kind.`);
  commandsFor(store).group(`Make ${id} a ${kind}`, () => {
    setAt(store, 'Set the kind', { path: ['flags', row.index, 'kind'] }, kind);
    if (row.initial !== undefined) clearAt(store, 'Reset the start', { path: ['flags', row.index, 'initial'] });
  });
}

// ---- Tasks --------------------------------------------------------------------------

const taskAt = (value: unknown, id: string): TaskRow => {
  const row = readTasks(value).find(t => t.id === id);
  if (!row) throw new Error(`There is no task '${id}'.`);
  return row;
};

/** Add a task. Its condition starts as the first declared flag being true; a project with no flags must declare one first. */
export function createTask(store: ProjectStore, name: string, options: { id?: string; region?: string | null } = {}): string {
  const title = name.trim();
  if (title === '') throw new Error('A task needs a name.');
  const taken = readTasks(store.value).map(t => t.id);
  const id = options.id === undefined ? uniqueId(title, taken, 'task') : checkId(options.id, 'task');
  if (taken.includes(id)) throw new Error(`There is already a task '${id}'.`);
  const first = readFlags(store.value)[0];
  if (!first) throw new Error('Declare a flag first: a task is done when a condition on flags holds.');
  pushItem(store, `Add task ${title}`, { path: ['tasks'] }, { id, name: title, region: options.region ?? null, when: { flag: first.id } });
  return id;
}

export function setTaskField(store: ProjectStore, id: string, field: 'name' | 'region' | 'map' | 'hint', value: string | null): void {
  const row = taskAt(store.value, id);
  const loc: Loc = { path: ['tasks', row.index, field] };
  if (field === 'hint') {
    const line = value === null ? '' : String(value).trim();
    return line === '' ? (row.hint === null ? undefined : clearAt(store, `Take the hint off ${id}`, loc)) : setAt(store, `Set the hint of ${id}`, loc, line);
  }
  if (field === 'map') {
    if (value === null || value.trim() === '') return row.map === null ? undefined : clearAt(store, `Let ${id} act on the map being played`, loc);
    return setAt(store, `Set the map of ${id}`, loc, value.trim());
  }
  if (field === 'name') {
    const title = String(value ?? '').trim();
    if (title === '') throw new Error('A task needs a name.');
    return setAt(store, `Rename task ${id}`, loc, title);
  }
  const region = value === null || String(value).trim() === '' ? null : String(value).trim();
  setAt(store, `Set the region of ${id}`, loc, region);
}

/** Where a task's condition and `done` steps live. */
export const taskLoc = (store: ProjectStore, id: string): Loc => ({ path: ['tasks', taskAt(store.value, id).index] });

/** Delete a task, unless something reads `task:<id>`: then nothing changes and the readers are named. */
export function deleteTask(store: ProjectStore, id: string): DeleteResult {
  const row = taskAt(store.value, id);
  const uses = usesOf(store.value, store.maps, `task:${id}`).filter(u => u.how === 'read');
  if (uses.length > 0) return { ok: false, uses, message: `Task '${id}' is still read: ${describeUses(uses)}. Change those first.` };
  runCommand(store, removeItemCommand(`Delete task ${id}`, ['tasks'], row.index));
  return { ok: true };
}

// ---- Events -------------------------------------------------------------------------

const eventAt = (value: unknown, id: string): EventRow => {
  const row = readEvents(value).find(e => e.id === id);
  if (!row) throw new Error(`There is no event '${id}'.`);
  return row;
};

export const eventLoc = (store: ProjectStore, id: string): Loc => ({ path: ['events', eventAt(store.value, id).index] });

/** Add an event that starts with the game and says one line. Edit its trigger and steps after. */
export function createEvent(store: ProjectStore, name: string, options: { id?: string; trigger?: Trigger } = {}): string {
  const title = name.trim();
  if (title === '') throw new Error('An event needs a name.');
  const taken = readEvents(store.value).map(e => e.id);
  const id = options.id === undefined ? uniqueId(title, taken, 'event') : checkId(options.id, 'event');
  if (taken.includes(id)) throw new Error(`There is already an event '${id}'.`);
  const next = readEvents(store.value).length;
  const loc: Loc = { path: ['events', next] };
  pushItem(store, `Add event ${title}`, { path: ['events'] }, { id, trigger: options.trigger ?? { kind: 'start' }, steps: [defaultStep('say', storyContext(store.value, store.maps, loc))] });
  return id;
}

export function renameEvent(store: ProjectStore, id: string, to: string): void {
  const row = eventAt(store.value, id);
  const name = checkId(to, 'event');
  if (name === id) return;
  if (readEvents(store.value).some(e => e.id === name)) throw new Error(`There is already an event '${name}'.`);
  setAt(store, `Rename event ${id} to ${name}`, { path: ['events', row.index, 'id'] }, name);
}

/** The map an event speaks of; blank or `undefined` means the start map. */
export function setEventMap(store: ProjectStore, id: string, map: string | undefined): void {
  const loc: Loc = { path: ['events', eventAt(store.value, id).index, 'map'] };
  if (map === undefined || map.trim() === '') return clearAt(store, `Use the start map for ${id}`, loc);
  setAt(store, `Set the map of ${id}`, loc, map.trim());
}

/** Change the kind of an event's trigger; the new trigger starts from that kind's default. */
export function setTriggerKind(store: ProjectStore, id: string, kind: TriggerName): void {
  if (!Object.hasOwn(TRIGGER_KINDS, kind)) throw new Error(`There is no trigger kind '${String(kind)}'.`);
  const loc = eventLoc(store, id);
  setAt(store, `Trigger ${id}: ${TRIGGER_KINDS[kind].label.toLowerCase()}`, under(loc, 'trigger'), defaultTrigger(kind, storyContext(store.value, store.maps, loc)));
}

export function setTriggerField(store: ProjectStore, id: string, key: string, raw: unknown): void {
  const row = eventAt(store.value, id);
  const kind = row.trigger.kind;
  if (typeof kind !== 'string' || !Object.hasOwn(TRIGGER_KINDS, kind)) throw new Error(`Event '${id}' has no trigger to edit.`);
  const spec = fieldOf(TRIGGER_KINDS[kind as TriggerName].fields, key, `${kind} trigger`);
  const value = coerceField(spec, raw);
  const loc: Loc = { path: ['events', row.index, 'trigger', key] };
  if (value === undefined) clearAt(store, `Clear ${spec.label.toLowerCase()} of the trigger`, loc);
  else setAt(store, `Set ${spec.label.toLowerCase()} of the trigger`, loc, value);
}

export function deleteEvent(store: ProjectStore, id: string): DeleteResult {
  runCommand(store, removeItemCommand(`Delete event ${id}`, ['events'], eventAt(store.value, id).index));
  return { ok: true };
}

// ---- Entity scripts -----------------------------------------------------------------

/** Give an entity a script of one case that says one line. */
export function createEntityScript(store: ProjectStore, map: string, entity: string): void {
  const at = entityIndex(store.maps, map, entity);
  const file = store.maps[map] as { entities: Record<string, unknown>[] };
  if (file.entities[at]!.script !== undefined) throw new Error(`'${entity}' already has a script.`);
  const loc: Loc = { map, path: ['entities', at, 'script'] };
  setAt(store, `Give ${entity} a script`, loc, [{ steps: [defaultStep('say', storyContext(store.value, store.maps, under(loc, 0)))] }]);
}

/** Take an entity's script away (its own `interact` text, if it has one, is what it says again). */
export function deleteEntityScript(store: ProjectStore, map: string, entity: string): void {
  const loc = scriptLoc(store, map, entity);
  clearAt(store, `Remove the script of ${entity}`, loc);
}

/** Add a case before position `at` (default: the end). The first case whose condition holds runs, so order matters. Returns the case's index. */
export function addCase(store: ProjectStore, map: string, entity: string, at?: number): number {
  const loc = scriptLoc(store, map, entity);
  const file = store.maps[map] as { entities: Record<string, unknown>[] };
  const cases = file.entities[loc.path[1] as number]!.script;
  if (!Array.isArray(cases)) throw new Error(`'${entity}' has no script yet; give it one first.`);
  const index = at ?? cases.length;
  runCommand(store, insertItemCommand(`Add a case to ${entity}`, loc.path, { steps: [defaultStep('say', storyContext(store.value, store.maps, under(loc, 0)))] }, index, targetOf(loc)));
  return index;
}

export function removeCase(store: ProjectStore, map: string, entity: string, index: number): void {
  const loc = scriptLoc(store, map, entity);
  const cases = readLoc(store, loc);
  if (!Array.isArray(cases) || index < 0 || index >= cases.length) throw new Error(`'${entity}' has no case ${index + 1}.`);
  if (cases.length === 1) return clearAt(store, `Remove the script of ${entity}`, loc);
  runCommand(store, removeItemCommand(`Remove case ${index + 1} of ${entity}`, loc.path, index, targetOf(loc)));
}

export function moveCase(store: ProjectStore, map: string, entity: string, from: number, to: number): void {
  const loc = scriptLoc(store, map, entity);
  const cases = readLoc(store, loc);
  if (!Array.isArray(cases)) throw new Error(`'${entity}' has no script.`);
  for (const n of [from, to]) if (!Number.isInteger(n) || n < 0 || n >= cases.length) throw new Error(`There is no position ${n + 1} among ${cases.length} cases.`);
  if (from === to) return;
  const item = cases[from];
  commandsFor(store).group(`Move case ${from + 1} of ${entity} to ${to + 1}`, () => {
    runCommand(store, removeItemCommand('Take the case out', loc.path, from, targetOf(loc)));
    runCommand(store, insertItemCommand('Put the case back', loc.path, item, to, targetOf(loc)));
  });
}

// ---- Selection, focus and problems ----------------------------------------------------

export type Selection =
  | { readonly kind: 'flag'; readonly id: string }
  | { readonly kind: 'task'; readonly id: string }
  | { readonly kind: 'event'; readonly id: string }
  | { readonly kind: 'entity'; readonly map: string; readonly id: string };

export const sameSelection = (a: Selection | null, b: Selection | null): boolean =>
  a !== null && b !== null && a.kind === b.kind && a.id === b.id && (a.kind !== 'entity' || (b.kind === 'entity' && a.map === b.map));

/** What a focus path points at: the item to select. Null for a path this workshop does not own. */
export function selectionFor(value: unknown, maps: Readonly<Record<string, unknown>>, focus: string | undefined): Selection | null {
  const loc = parseLoc(focus);
  if (!loc || typeof loc.path[1] !== 'number') return null;
  const index = loc.path[1];
  if (loc.map !== undefined) {
    const file = maps[loc.map];
    const e = isRecord(file) && loc.path[0] === 'entities' ? list(file.entities)[index] : undefined;
    return isRecord(e) && typeof e.id === 'string' ? { kind: 'entity', map: loc.map, id: e.id } : null;
  }
  if (!isRecord(value)) return null;
  const key = loc.path[0] === 'flags' ? 'flags' : loc.path[0] === 'tasks' ? 'tasks' : loc.path[0] === 'events' ? 'events' : null;
  if (key === null) return null;
  const item = list(value[key])[index];
  if (!isRecord(item) || typeof item.id !== 'string') return null;
  return { kind: key === 'flags' ? 'flag' : key === 'tasks' ? 'task' : 'event', id: item.id };
}

/** The path of the selected item, the prefix of every problem about it. */
export function baseOf(value: unknown, maps: Readonly<Record<string, unknown>>, selection: Selection): string | null {
  switch (selection.kind) {
    case 'flag': return `flags[${readFlags(value).find(f => f.id === selection.id)?.index ?? -1}]`;
    case 'task': return `tasks[${readTasks(value).find(t => t.id === selection.id)?.index ?? -1}]`;
    case 'event': return `events[${readEvents(value).find(e => e.id === selection.id)?.index ?? -1}]`;
    case 'entity': {
      const e = readEntities(value, maps).find(r => r.map === selection.map && r.id === selection.id);
      return e ? `maps/${e.map}.json#entities[${e.index}]` : null;
    }
  }
}

/** The problems whose path is `base` or inside it (`events[1]` takes `events[1].steps[0]`, not `events[10]`). */
export function problemsUnder<P extends { readonly path: string }>(problems: readonly P[], base: string): P[] {
  return problems.filter(p => p.path === base || p.path.startsWith(`${base}.`) || p.path.startsWith(`${base}[`));
}

export const problemLines = (problems: readonly Problem[], base: string): string[] => problemsUnder(problems, base).map(p => `${p.path.slice(base.length).replace(/^\./, '') || 'this'}: ${p.message}`);
