// Which features of the format a game uses: `node tools/frontier.mjs coverage [game] [--json]`.
//
// The list of features is not written out here. Every feature that is an enumeration comes from the
// definitions the validator itself uses, so it cannot go stale: the step types and trigger kinds from `STORY_DEFS`
// (src/content/script.ts), the condition operators from the same place, item kinds, move categories, effect
// kinds, stats and targets, attunement stages and the reveal's `detail` from the patterns of the project schema
// (src/content/schema.ts), the challenger skills (src/content/challenger.ts), the region order modes
// (src/core/palette.ts), the collision modes (src/content/map.ts) and the deed kinds (the `DeedKind` type of
// src/world/deeds.ts, read from its text, so a change to it is noticed or fails loudly). What is not an
// enumeration (heights, warps, regions with a mist or a sky, art with edges and sprites, a growth line, a party of
// several, a language besides the default and so on) is a structural feature, listed once below, each with the
// test that says where the game uses it.
//
//   frontier coverage <game>     every feature, used or not, with how many times and where it is first used
//   frontier coverage            every game against every feature, as a table
//
// Both take --json. Nothing here names a game: a game is a folder, named on the command line.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CHALLENGER_SKILLS } from '../src/content/challenger.ts';
import { COLLISION, LAYER_NAMES, decodeMap } from '../src/content/map.ts';
import { migrate } from '../src/content/migrate.ts';
import { PROJECT_FORMAT } from '../src/content/project.ts';
import { jsonSchema } from '../src/content/schema.ts';
import { BUILTIN_FLAG, STORY_DEFS } from '../src/content/script.ts';
import { ORDER_MODES } from '../src/core/palette.ts';
import { HEIGHTS } from '../src/world/heights.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { ROOT } from './lib.mjs';
import { gameIds, recordingFiles, resolveGame } from './games.mjs';
import { readProjectFolder } from './project.mjs';

// ---- Reading the definitions ----------------------------------------------------------------------

const SCHEMA = jsonSchema(PROJECT_FORMAT, generatorNames());

/** The value at a dotted path of the JSON Schema; throws a sentence when the schema no longer has it, so the list cannot go quietly wrong. */
function schemaAt(path) {
  let v = SCHEMA;
  for (const key of path.split('.')) {
    v = v?.[key];
    if (v === undefined) throw new Error(`coverage: the project schema has no '${path}'; tools/coverage.mjs reads its feature list from it and needs updating`);
  }
  return v;
}

/** The words of a pattern of the form ^(a|b|c)$. */
function alternatives(pattern, what) {
  const m = /^\^\(([^()]+)\)\$$/.exec(pattern);
  if (!m) throw new Error(`coverage: the pattern of ${what} is no longer ^(a|b|c)$: ${pattern}`);
  return m[1].split('|');
}

const words = path => alternatives(schemaAt(path), path);

/** The deed kinds the simulation knows, from the `DeedKind` type; any other id a `deed` step names is a deed of its own. */
function deedKinds() {
  const text = readFileSync(join(ROOT, 'src', 'world', 'deeds.ts'), 'utf8');
  const m = /export type DeedKind = ([^;]+);/.exec(text);
  if (!m) throw new Error("coverage: src/world/deeds.ts no longer exports `type DeedKind = 'a' | 'b'`");
  return [...m[1].matchAll(/'([a-z-]+)'/g)].map(x => x[1]);
}

/** The prefixes of the names the game provides for conditions (beacon:, task:, item:), from the BUILTIN_FLAG pattern. */
function builtinPrefixes() {
  const m = /^\^\(\?:(.+)\)\$$/.exec(BUILTIN_FLAG.source);
  if (!m) throw new Error('coverage: BUILTIN_FLAG is no longer ^(?:a:..|b:..)$');
  return m[1].split('|').map(alt => alt.split(':')[0]);
}

const stepKinds = () => STORY_DEFS.step.oneOf.map(s => s.properties.do.const);
const triggerKinds = () => STORY_DEFS.trigger.oneOf.map(t => t.properties.kind.const);
const compareOps = () => STORY_DEFS.condition.oneOf.find(c => c.properties.op).properties.op.enum;
const conditionForms = () => STORY_DEFS.condition.oneOf.map(c => Object.keys(c.properties).find(k => k !== 'op' && k !== 'value'));

/** The kinds of thing that stand on a map, as docs/PROJECT_FORMAT.md lists them; any other lowercase name is an entity kind of the game's own. */
const ENTITY_KINDS = ['sign', 'person', 'item', 'creature', 'door'];
const FACINGS = STORY_DEFS.step.oneOf.find(s => s.properties.do.const === 'face').properties.facing.enum.filter(f => f !== 'player');

// ---- Reading a game --------------------------------------------------------------------------------

/** Everything the detectors look at, read once: the project, the decoded maps, and the folder. */
export function readGame(dir) {
  const folder = readProjectFolder(dir);
  if (folder.stored === null) throw new Error(folder.problems.map(p => `${p.path}: ${p.message}`).join('\n'));
  const project = migrate(folder.stored);
  const maps = {};
  for (const [name, file] of Object.entries(folder.maps)) {
    // Each map is read with the kinds of its own tileset.
    const kinds = (project.tilesets ?? []).find(t => t.id === file.tileset)?.kinds ?? [];
    maps[name] = { file, kinds, decoded: decodeMap(file, { kinds: kinds.length }) };
  }
  return { dir, project, maps, entries: existsSync(dir) ? readdirSync(dir) : [] };
}

/** Every script a game has, as { path, steps, when }: events, task completions and the cases of entity scripts. */
function scripts({ project, maps }) {
  const out = [];
  (project.events ?? []).forEach((e, i) => out.push({ path: `project.json#events[${i}]`, steps: e.steps ?? [], when: e.when }));
  (project.tasks ?? []).forEach((t, i) => out.push({ path: `project.json#tasks[${i}].done`, steps: t.done ?? [], when: undefined }));
  for (const [name, { file }] of Object.entries(maps)) {
    (file.entities ?? []).forEach((e, i) => (Array.isArray(e.script) ? e.script : []).forEach((c, k) => out.push({ path: `maps/${name}.json#entities[${i}].script[${k}]`, steps: c.steps ?? [], when: c.when })));
  }
  return out;
}

/** Each step of each script: { step, path }. */
function* steps(game) {
  for (const s of scripts(game)) for (const [n, step] of s.steps.entries()) yield { step, path: `${s.path}.steps[${n}]` };
}

/** Each condition of the game (task, event and case conditions and the `when` of steps) with its path. */
function* conditions(game) {
  const { project } = game;
  const roots = [];
  (project.tasks ?? []).forEach((t, i) => roots.push([t.when, `project.json#tasks[${i}].when`]));
  for (const s of scripts(game)) {
    if (s.when) roots.push([s.when, `${s.path}.when`]);
    s.steps.forEach((st, n) => st.when && roots.push([st.when, `${s.path}.steps[${n}].when`]));
  }
  const walk = function* (c, path) {
    yield { c, path };
    if (c.all) for (const x of c.all) yield* walk(x, path);
    if (c.any) for (const x of c.any) yield* walk(x, path);
    if (c.not) yield* walk(c.not, path);
  };
  for (const [c, path] of roots) if (c && typeof c === 'object') yield* walk(c, path);
}

/** Each cell of each map where `test(decoded, index, kinds)` holds, `kinds` being the kinds of the map's tileset: a list of 'maps/<name>.json (x, y)'. */
function cells(game, test) {
  const out = [];
  for (const [name, { decoded: m, kinds }] of Object.entries(game.maps)) for (let i = 0; i < m.width * m.height; i++) if (test(m, i, kinds)) out.push(`maps/${name}.json (${i % m.width}, ${Math.floor(i / m.width)})`);
  return out;
}

/** The cells of a map that hold a beacon (a ground or object of the kind keyed 'beacon'). */
const beaconCells = g => cells(g, (m, i, kinds) => kinds[m.objects[i]]?.key === 'beacon' || kinds[m.ground[i]]?.key === 'beacon');

const entities = game => Object.entries(game.maps).flatMap(([name, { file }]) => (file.entities ?? []).map((e, i) => ({ e, path: `maps/${name}.json#entities[${i}]` })));
const regions = game => Object.entries(game.maps).flatMap(([name, { file }]) => (file.regions ?? []).map((r, i) => ({ r, path: `maps/${name}.json#regions[${i}]` })));
const challengers = game => entities(game).filter(({ e }) => e.challenger);
const speciesList = game => (game.project.species ?? []).map((s, i) => ({ s, path: `project.json#species[${i}]` }));
const movesList = game => (game.project.moves ?? []).map((m, i) => ({ m, path: `project.json#moves[${i}]` }));
const kindDefs = game => (game.project.tilesets ?? []).flatMap((t, ti) => t.kinds.map((k, ki) => ({ k, path: `project.json#tilesets[${ti}].kinds[${ki}]` })));
const atlases = game => (game.project.tilesets ?? []).flatMap((t, ti) => (t.atlas ? [{ a: t.atlas, path: `project.json#tilesets[${ti}].atlas` }] : []));
const where = (list, test) => list.filter(test).map(x => x.path);

// ---- The catalog ----------------------------------------------------------------------------------------

/**
 * Every feature, in order: { id, group, label, find(game) }, where `find` returns the places the game uses it (a list of
 * strings; empty when it does not).
 */
export function catalog() {
  const list = [];
  const deeds = deedKinds();
  const add = (group, id, label, find) => list.push({ group, id: `${group}.${id}`, label, find });

  // Story: what the scripts are made of.
  for (const kind of stepKinds()) add('step', kind, `a '${kind}' step`, g => [...steps(g)].filter(x => x.step.do === kind).map(x => x.path));
  add('step', 'when', 'a step with a "when"', g => [...steps(g)].filter(x => x.step.when).map(x => x.path));
  add('step', 'speaker', 'a "say" step with a speaker', g => [...steps(g)].filter(x => x.step.do === 'say' && x.step.speaker).map(x => x.path));
  add('step', 'say-pages', 'a "say" step of several pages', g => [...steps(g)].filter(x => x.step.do === 'say' && x.step.pages.length > 1).map(x => x.path));
  add('step', 'battle-wait', 'a "battle" step the script waits for', g => [...steps(g)].filter(x => x.step.do === 'battle' && x.step.wait).map(x => x.path));
  add('step', 'warp-map', 'a "warp" step to another map', g => [...steps(g)].filter(x => x.step.do === 'warp' && x.step.map).map(x => x.path));
  add('step', 'give-count', 'a "give" or "take" of several', g => [...steps(g)].filter(x => (x.step.do === 'give' || x.step.do === 'take') && (x.step.count ?? 1) > 1).map(x => x.path));
  add('step', 'face-player', 'a "face" toward the player', g => [...steps(g)].filter(x => x.step.do === 'face' && x.step.facing === 'player').map(x => x.path));
  for (const kind of deeds) add('deed', kind, `a '${kind}' deed`, g => (kind === 'beacon' ? beaconCells(g) : [...steps(g)].filter(x => x.step.do === 'deed' && x.step.kind === kind).map(x => x.path)));
  add('deed', 'custom', "a deed of the game's own kind (any other id)", g => [...steps(g)].filter(x => x.step.do === 'deed' && !deeds.includes(x.step.kind)).map(x => x.path));
  for (const kind of triggerKinds()) add('trigger', kind, `an event on a '${kind}' trigger`, g => (g.project.events ?? []).flatMap((e, i) => (e.trigger.kind === kind ? [`project.json#events[${i}]`] : [])));
  add('trigger', 'event-map', 'an event that speaks of a map other than the start map', g => (g.project.events ?? []).flatMap((e, i) => (e.map && e.map !== g.project.world.start?.map ? [`project.json#events[${i}]`] : [])));
  add('trigger', 'event-when', 'an event with a "when"', g => (g.project.events ?? []).flatMap((e, i) => (e.when ? [`project.json#events[${i}]`] : [])));
  for (const form of conditionForms()) add('condition', form, `a condition made with '${form}'`, g => [...conditions(g)].filter(x => form in x.c).map(x => x.path));
  for (const op of compareOps()) add('condition', `op-${op}`, `a comparison with '${op}'`, g => [...conditions(g)].filter(x => 'flag' in x.c && (x.c.op ?? '==') === op).map(x => x.path));
  for (const prefix of builtinPrefixes()) add('condition', prefix, `a condition on a built-in '${prefix}:' name`, g => [...conditions(g)].filter(x => typeof x.c.flag === 'string' && x.c.flag.startsWith(`${prefix}:`)).map(x => x.path));
  for (const kind of ['flag', 'counter']) add('flag', kind, `a declared ${kind}`, g => (g.project.flags ?? []).flatMap((f, i) => (f.kind === kind ? [`project.json#flags[${i}]`] : [])));
  add('flag', 'initial', 'a flag or counter with an initial value', g => (g.project.flags ?? []).flatMap((f, i) => (f.initial !== undefined && f.initial !== false && f.initial !== 0 ? [`project.json#flags[${i}]`] : [])));
  add('task', 'task', 'a task', g => (g.project.tasks ?? []).map((_, i) => `project.json#tasks[${i}]`));
  add('task', 'done', 'a task with steps to run when it is done', g => (g.project.tasks ?? []).flatMap((t, i) => (t.done?.length ? [`project.json#tasks[${i}]`] : [])));
  add('task', 'unplaced', 'a task that belongs to no region', g => (g.project.tasks ?? []).flatMap((t, i) => (t.region === null ? [`project.json#tasks[${i}]`] : [])));

  // The world.
  add('world', 'authored', 'an authored world (map files)', g => (Array.isArray(g.project.world.maps) ? ['project.json#world.maps'] : []));
  add('world', 'generated', 'a generated world', g => (g.project.world.generator ? ['project.json#world.generator'] : []));
  add('world', 'several-maps', 'more than one map', g => (Array.isArray(g.project.world.maps) && g.project.world.maps.length > 1 ? ['project.json#world.maps'] : []));
  add('world', 'warp', 'a warp', g => Object.entries(g.maps).flatMap(([n, { file }]) => (file.warps ?? []).map((_, i) => `maps/${n}.json#warps[${i}]`)));
  add('world', 'warp-facing', 'a warp that sets the facing on arrival', g => Object.entries(g.maps).flatMap(([n, { file }]) => (file.warps ?? []).flatMap((w, i) => (w.to.facing ? [`maps/${n}.json#warps[${i}]`] : []))));
  add('world', 'warp-same-map', 'a warp to another tile of its own map', g => Object.entries(g.maps).flatMap(([n, { file }]) => (file.warps ?? []).flatMap((w, i) => (w.to.map === n ? [`maps/${n}.json#warps[${i}]`] : []))));
  add('world', 'start-party', 'a starting party', g => (g.project.start?.party?.length ? ['project.json#start.party'] : []));
  for (const layer of LAYER_NAMES) add('layer', layer, `the '${layer}' layer, with more than one value in it`, g => Object.entries(g.maps).flatMap(([n, { decoded: m }]) => {
    const cellsOf = { ground: m.ground, objects: m.objects, collision: m.collision, regions: m.regionIds, encounters: m.encounters }[layer];
    return new Set(cellsOf).size > 1 ? [`maps/${n}.json#layers.${layer}`] : [];
  }));
  for (const [mode, value] of Object.entries(COLLISION)) if (value !== COLLISION.byTile) add('collision', mode, `a cell forced ${mode} in the collision layer`, g => cells(g, (m, i) => m.collision[i] === value));
  for (const kind of ENTITY_KINDS) add('entity', kind, `a '${kind}' entity`, g => entities(g).filter(x => x.e.kind === kind).map(x => x.path));
  add('entity', 'custom-kind', 'an entity of a kind of the game\'s own', g => entities(g).filter(x => !ENTITY_KINDS.includes(x.e.kind)).map(x => x.path));
  for (const facing of FACINGS) add('entity', `facing-${facing}`, `an entity facing ${facing}`, g => entities(g).filter(x => x.e.facing === facing).map(x => x.path));
  add('entity', 'interact', 'an entity with interact text', g => entities(g).filter(x => x.e.interact).map(x => x.path));
  add('entity', 'script', 'an entity with a script', g => entities(g).filter(x => x.e.script).map(x => x.path));
  add('entity', 'script-cases', 'an entity script of several cases', g => entities(g).filter(x => Array.isArray(x.e.script) && x.e.script.length > 1).map(x => x.path));
  add('entity', 'blocks', 'an entity with "blocks" set', g => entities(g).filter(x => x.e.blocks !== undefined).map(x => x.path));
  add('entity', 'sprite', 'an entity with a sprite of its own', g => entities(g).filter(x => x.e.sprite).map(x => x.path));
  add('world', 'encounter-zone', 'an encounter zone painted on a map', g => cells(g, (m, i) => m.encounters[i] > 0).slice(0, 1));

  // Heights.
  const q = HEIGHTS.quarter;
  const wallAt = (m, i) => (m.wallHeights ? m.wallHeights[i] * q : 0);
  add('heights', 'walls', 'wall heights on a map', g => Object.entries(g.maps).flatMap(([n, { file }]) => (file.heights?.walls ? [`maps/${n}.json#heights.walls`] : [])));
  add('heights', 'ground', 'ground levels on a map', g => Object.entries(g.maps).flatMap(([n, { file }]) => (file.heights?.ground ? [`maps/${n}.json#heights.ground`] : [])));
  add('heights', 'low-wall', 'a low wall the eye sees over', g => cells(g, (m, i) => wallAt(m, i) > 0 && wallAt(m, i) <= HEIGHTS.eye));
  add('heights', 'wall-over-eye', 'a wall above the eye and no taller than a tile', g => cells(g, (m, i) => wallAt(m, i) > HEIGHTS.eye && wallAt(m, i) <= 1));
  add('heights', 'tall-wall', 'a wall taller than a tile', g => cells(g, (m, i) => wallAt(m, i) > 1));
  const drops = (m, test) => {
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= m.width || ny >= m.height || !m.groundLevels) continue;
      if (test(Math.abs(m.groundLevels[y * m.width + x] - m.groundLevels[ny * m.width + nx]))) return true;
    }
    return false;
  };
  add('heights', 'ledge', 'a ledge: ground that steps down by up to the most a walker can drop', g => Object.entries(g.maps).flatMap(([n, { decoded: m }]) => (drops(m, d => d >= 1 && d <= HEIGHTS.maxDrop) ? [`maps/${n}.json#heights.ground`] : [])));
  add('heights', 'cliff', 'a cliff: a step down too long to walk', g => Object.entries(g.maps).flatMap(([n, { decoded: m }]) => (drops(m, d => d > HEIGHTS.maxDrop) ? [`maps/${n}.json#heights.ground`] : [])));
  add('heights', 'way-up', 'a warp that leads up onto higher ground of its own map', g => Object.entries(g.maps).flatMap(([n, { file, decoded: m }]) => (file.warps ?? []).flatMap((w, i) => {
    const level = (x, y) => m.groundLevels?.[y * m.width + x] ?? 0;
    return w.to.map === n && level(w.to.x, w.to.y) > level(w.x, w.y) ? [`maps/${n}.json#warps[${i}]`] : [];
  })));

  // Regions and the reveal.
  add('region', 'several', 'more than one region in a map', g => Object.entries(g.maps).flatMap(([n, { file }]) => ((file.regions ?? []).length > 1 ? [`maps/${n}.json#regions`] : [])));
  for (const mode of ORDER_MODES) add('region', `order-${mode}`, `a region that opens its hues '${mode}'`, g => where(regions(g), x => x.r.order?.mode === mode));
  add('region', 'mist', 'a region with a tinted mist', g => where(regions(g), x => x.r.mist));
  add('region', 'sky', 'a region with a sky of its own', g => where(regions(g), x => x.r.sky));
  for (const field of Object.keys(schemaAt('properties.reveal.properties')).filter(f => f !== 'detail')) add('reveal', field, `a reveal tuning with its own '${field}'`, g => (g.project.reveal?.[field] !== undefined ? [`project.json#reveal.${field}`] : []));
  for (const mode of words('properties.reveal.properties.detail.pattern')) add('reveal', `detail-${mode}`, `reveal detail '${mode}'`, g => (g.project.reveal?.detail === mode ? ['project.json#reveal.detail'] : []));

  // Tiles and art.
  add('tile', 'solid-open', 'a solid kind that is not a wall (liquid, pit)', g => where(kindDefs(g), x => x.k.solid && !x.k.wall));
  add('tile', 'wall', 'a wall kind', g => where(kindDefs(g), x => x.k.wall));
  add('tile', 'roofed', 'a roofed kind (an interior with a ceiling)', g => where(kindDefs(g), x => x.k.roofed));
  add('tile', 'tall', 'a tall kind (taller than its tile from above)', g => where(kindDefs(g), x => x.k.tall));
  add('tile', 'beacon', 'a beacon tile placed on a map', g => beaconCells(g).slice(0, 1));
  add('art', 'atlas', 'a tileset drawn in an atlas', g => atlases(g).map(x => x.path));
  add('art', 'edges', 'a kind drawn with edge variants', g => atlases(g).flatMap(x => x.a.kinds.filter(k => k.edges).map(k => `${x.path}.kinds[${k.key}]`)));
  add('art', 'face', 'a wall kind with its own face cell', g => atlases(g).flatMap(x => x.a.kinds.filter(k => k.face).map(k => `${x.path}.kinds[${k.key}]`)));
  add('art', 'shared-top', 'two kinds that share one top cell and differ in their face', g => atlases(g).flatMap(x => {
    const byCell = new Map();
    for (const k of x.a.kinds) if (k.face) byCell.set(k.cell, new Set([...(byCell.get(k.cell) ?? []), k.face]));
    return [...byCell].filter(([, faces]) => faces.size > 1).map(([cell]) => `${x.path}.kinds[cell ${cell}]`);
  }));
  add('art', 'sprites', 'a sprite (a figure)', g => atlases(g).flatMap(x => (x.a.sprites ?? []).map(s => `${x.path}.sprites[${s.id}]`)));
  add('art', 'mirror-west', 'a sprite that mirrors its east cells for west', g => atlases(g).flatMap(x => (x.a.sprites ?? []).filter(s => s.mirrorWest).map(s => `${x.path}.sprites[${s.id}]`)));
  add('art', 'west-own', 'a sprite with its own west cells', g => atlases(g).flatMap(x => (x.a.sprites ?? []).filter(s => s.west).map(s => `${x.path}.sprites[${s.id}]`)));
  add('art', 'walk-frames', 'a sprite with several walk frames', g => atlases(g).flatMap(x => (x.a.sprites ?? []).filter(s => s.south.length > 1).map(s => `${x.path}.sprites[${s.id}]`)));
  add('art', 'player-sprite', 'a sprite for the player', g => (g.project.player?.sprite ? ['project.json#player.sprite'] : []));
  add('art', 'provenance', 'a provenance record for its art', g => (g.entries.includes('art') && existsSync(join(g.dir, 'art', 'PROVENANCE.json')) ? ['art/PROVENANCE.json'] : []));

  // Creatures, moves, items.
  for (const category of words('properties.moves.items.properties.category.pattern')) add('move', category, `a '${category}' move`, g => where(movesList(g), x => (x.m.category ?? 'strike') === category));
  for (const kind of words('properties.moves.items.properties.effects.items.properties.kind.pattern')) add('move', `effect-${kind}`, `a move with a '${kind}' effect`, g => where(movesList(g), x => (x.m.effects ?? []).some(e => e.kind === kind)));
  for (const stat of words('properties.moves.items.properties.effects.items.properties.stat.pattern')) add('move', `effect-${stat}`, `an effect on ${stat}`, g => where(movesList(g), x => (x.m.effects ?? []).some(e => e.stat === stat)));
  for (const target of words('properties.moves.items.properties.effects.items.properties.target.pattern')) add('move', `target-${target}`, `an effect with the target '${target}' written out`, g => where(movesList(g), x => (x.m.effects ?? []).some(e => e.target === target)));
  add('move', 'several-effects', 'a move with several effects', g => where(movesList(g), x => (x.m.effects ?? []).length > 1));
  add('move', 'accuracy', 'a move that can miss', g => where(movesList(g), x => (x.m.accuracy ?? 100) < 100));
  add('move', 'uses', 'a move with its own number of uses', g => where(movesList(g), x => x.m.uses !== undefined));
  add('move', 'achromatic', 'a move of no hue', g => where(movesList(g), x => x.m.hue === null));
  add('move', 'hued', 'a move with a hue', g => where(movesList(g), x => x.m.hue !== null));
  add('species', 'achromatic', 'an achromatic species', g => where(speciesList(g), x => x.s.hue === null));
  add('species', 'hued', 'a species with a hue', g => where(speciesList(g), x => x.s.hue !== null));
  add('species', 'learnset', 'a species with a learnset', g => where(speciesList(g), x => x.s.learnset?.length));
  add('species', 'yield', 'a species with its own yield', g => where(speciesList(g), x => x.s.yield !== undefined));
  add('species', 'becomes', 'a species that grows into another', g => where(speciesList(g), x => x.s.becomes));
  add('species', 'becomes-level', 'a growth that asks for a level', g => where(speciesList(g), x => x.s.becomes?.level !== undefined));
  add('species', 'growth-two-step', 'a growth line of three forms', g => where(speciesList(g), x => x.s.becomes && g.project.species.find(o => o.id === x.s.becomes.species)?.becomes));
  for (const stage of words('properties.species.items.properties.becomes.properties.attunement.properties.stage.pattern')) add('species', `attunement-${stage}`, `a growth that asks for the '${stage}' stage`, g => where(speciesList(g), x => x.s.becomes?.attunement?.stage === stage));
  for (const kind of words('properties.items.items.properties.kind.pattern')) add('item', kind, `an item of kind '${kind}'`, g => (g.project.items ?? []).flatMap((it, i) => (it.kind === kind ? [`project.json#items[${i}]`] : [])));
  add('item', 'description', 'an item with a description', g => (g.project.items ?? []).flatMap((it, i) => (it.description ? [`project.json#items[${i}]`] : [])));
  add('encounter', 'table', 'an encounter table', g => (g.project.encounters ?? []).map((_, i) => `project.json#encounters[${i}]`));
  add('encounter', 'weights', 'a table whose entries have different weights', g => (g.project.encounters ?? []).flatMap((t, i) => (new Set(t.entries.map(e => e.weight)).size > 1 ? [`project.json#encounters[${i}]`] : [])));
  add('encounter', 'level-range', 'an entry with a range of levels', g => (g.project.encounters ?? []).flatMap((t, i) => (t.entries.some(e => e.level.min < e.level.max) ? [`project.json#encounters[${i}]`] : [])));
  for (const skill of CHALLENGER_SKILLS) add('challenger', skill, `a '${skill}' challenger`, g => challengers(g).filter(x => x.e.challenger.skill === skill).map(x => x.path));
  add('challenger', 'party', 'a challenger with several creatures', g => challengers(g).filter(x => x.e.challenger.party.length > 1).map(x => x.path));
  add('challenger', 'sight', 'challengers with different sight', g => (new Set(challengers(g).map(x => x.e.challenger.sight)).size > 1 ? challengers(g).map(x => x.path).slice(0, 1) : []));

  // Language and the folder.
  add('language', 'other', 'a second language with a string table', g => (g.project.languages?.others?.length ? ['project.json#languages.others'] : []));
  add('language', 'third', 'a third language (the language list has two entries besides the default)', g => ((g.project.languages?.others?.length ?? 0) > 1 ? ['project.json#languages.others'] : []));
  add('folder', 'build', 'its own build (build/build.mjs)', g => (existsSync(join(g.dir, 'build', 'build.mjs')) ? ['build/build.mjs'] : []));
  add('folder', 'playthrough', 'a playthrough plan (playthrough.mjs)', g => (g.entries.includes('playthrough.mjs') ? ['playthrough.mjs'] : []));
  add('folder', 'checks', 'its own checks (checks.mjs)', g => (g.entries.includes('checks.mjs') ? ['checks.mjs'] : []));
  add('folder', 'recordings', 'recordings', g => recordingFiles(g.dir).map(f => `recordings/${f}`));
  add('folder', 'readme', 'a README', g => (g.entries.includes('README.md') ? ['README.md'] : []));
  return list;
}

/** One game against the catalog: [{ id, group, label, count, where }], in catalog order. `where` is at most three places. */
export function coverageOf(dir, features = catalog()) {
  const game = readGame(dir);
  return features.map(({ id, group, label, find }) => {
    const found = find(game);
    return { id, group, label, count: found.length, where: found.slice(0, 3) };
  });
}

// ---- The command -----------------------------------------------------------------------------------------

const pad = (text, n) => String(text).padEnd(n);

/** `frontier coverage [game]`: the result object the command line prints (see tools/frontier.mjs, which registers it). */
export function coverageCommand({ positional }, { CliError }) {
  const features = catalog();
  const seen = new Set();
  for (const f of features) {
    if (seen.has(f.id)) throw new Error(`coverage: two features are called ${f.id}`);
    seen.add(f.id);
  }
  const read = dir => {
    try {
      return coverageOf(dir, features);
    } catch (error) {
      throw new CliError(String(error.message).split('\n').filter(Boolean));
    }
  };
  if (positional.length === 0) {
    const ids = gameIds();
    const results = Object.fromEntries(ids.map(id => [id, read(join(ROOT, 'games', id))]));
    const used = Object.fromEntries(ids.map(id => [id, results[id].filter(r => r.count > 0).length]));
    const table = Object.fromEntries(ids.map(id => [id, Object.fromEntries(results[id].map(r => [r.id, r.count]))]));
    const width = Math.max(...features.map(f => f.id.length));
    const columns = ids.map(id => Math.max(id.length, 4));
    const rows = features.map(f => `${pad(f.id, width)}  ${ids.map((id, i) => pad(table[id][f.id] || '.', columns[i])).join('  ')}`);
    const text = [
      `${pad('feature', width)}  ${ids.map((id, i) => pad(id, columns[i])).join('  ')}`,
      ...rows,
      `${pad(`used (of ${features.length})`, width)}  ${ids.map((id, i) => pad(used[id], columns[i])).join('  ')}`,
    ].join('\n');
    return { ok: true, games: ids, total: features.length, used, features: features.map(({ id, group, label }) => ({ id, group, label })), table, text };
  }
  if (positional.length > 1) throw new CliError('usage: coverage [game]');
  let resolved;
  try {
    resolved = resolveGame(positional[0]);
  } catch (error) {
    throw new CliError(error.message);
  }
  const results = read(resolved.dir);
  const used = results.filter(r => r.count > 0);
  const unused = results.filter(r => r.count === 0);
  const width = Math.max(...results.map(r => r.id.length));
  const text = [
    ...results.map(r => `${r.count > 0 ? 'used  ' : 'unused'}  ${pad(r.id, width)}  ${pad(r.count, 4)}  ${r.label}${r.where.length ? `  (${r.where[0]})` : ''}`),
    `${resolved.id}: ${used.length} of ${results.length} features used${unused.length ? `; unused: ${unused.map(r => r.id).join(', ')}` : ''}`,
  ].join('\n');
  return { ok: true, game: resolved.id, total: results.length, used: used.length, unused: unused.map(r => r.id), features: results, text };
}
