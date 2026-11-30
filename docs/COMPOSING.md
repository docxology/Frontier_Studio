# Composing with the engine

This page covers using the engine without the studio, and where to add to it. It lists the supported surface (`src/engine/index.ts`), shows it in use with examples that `tests/composing.test.ts` runs, and names the real extension points by file. It does not explain the design ([ARCHITECTURE.md](ARCHITECTURE.md)), the project file ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)) or the command line ([CLI.md](CLI.md)); a game folder is described in [games/README.md](../games/README.md).

The studio is one program built on the engine, and so is the exported player and so is `tools/frontier.mjs`. A game is data in a folder under `games/`, and the studio opens whichever game it is told to. Neither the engine nor the studio names a game, so a new game, a new view or a new kind of step is added by composing a new part, never by editing a game.

## The supported surface

`src/engine/index.ts` re-exports, from the layers that own them, what a program needs to run a game. It adds no code of its own. The engine layer is headless (it names no browser global), so everything below runs in Node.

Each name is stable or experimental. A **stable** export keeps its name and meaning: it is not removed or renamed without a new major version of the repository, and the gate fails when one disappears. An **experimental** export may change its signature or go away in any change; it is listed so that a program can use it knowingly. [API.md](API.md) lists every export with its signature, its one-line comment and its stability, written from the source. Types are listed in the same table, after the functions and values of their row.

| Need | Stable | Experimental |
|---|---|---|
| Read and check a project | `validateProject`, `mapNames`, `atlasNames`, `Project` | `migrate`, `checkStrings` |
| Boot a game | `bootProject`, `newGame`, `ProjectError`, `ProjectFiles` | |
| Step it | `step`, `IDLE`, `REPLAY_DT`, `GameState`, `Intent`, `ViewMode` | |
| Draw it | `createFrame`, `drawTopDown`, `drawChase`, `drawFirstPerson`, `Frame`, `View`, `ViewOptions` | |
| Record and replay | `record`, `replay`, `digest`, `ReplayError`, `Recorder`, `Recording`, `ReplayResult` | `checkRecording`, `restart`, `stepCount` |
| The reveal | `reveal` | `stageOf`, `REVEAL_STAGES`, `DEFAULT_TUNING` |
| Worlds | | `generateWorld`, `generatorNames` |
| Seeded randomness | `createRng` | |

`bootProject` takes the stored project and its files and returns `{ project, state }`, or throws a `ProjectError` listing every problem; `newGame` makes a game that has not yet taken a step. `step(state, intent, dt)` advances the simulation; `REPLAY_DT` is the fixed step of 1/60 s. `state.view` names the view in use, one of the registered views (the shipped three are topdown, chase and firstperson; `VIEW_ORDER` in `src/sim/view.ts` lists them); each has its own draw function, called with the same `createFrame` and state ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)). The reveal is in [REVEAL.md](REVEAL.md).

Reading files is not part of the engine, because headless code cannot read files: `tools/project.mjs` (`readProjectFolder`) reads a game folder in Node, `tools/games.mjs` (`resolveGame`) turns an id or a folder into one, and a browser fetches the same files (`src/app/main.ts`). Exporting is a tool too: `tools/export.mjs`.

### One file for programs outside the repository

`node tools/frontier.mjs engine [outDir]` (default `dist/engine`) writes the engine as `frontier-engine.js`, one ES module with no dependencies, and `frontier-engine.d.ts`, its types. The modules reachable from `src/engine/index.ts` are type-stripped and joined; nothing is minified and nothing is dated, so two builds are byte for byte the same. The public site carries the same two files in `engine/`, beside the studio ([EXPORT.md](EXPORT.md), "A public site"). A program elsewhere imports the one file and reads its own game folder:

```js
import { IDLE, REPLAY_DT, bootProject, createFrame, drawTopDown, step } from './frontier-engine.js';
```

`tools/engine-bundle.mjs` makes it, and refuses a source it cannot join (an import cycle, a default export, a dynamic import). `tests/engine.test.ts` boots a game folder, steps it and draws a frame from the bundle alone, in a folder outside the repository.

## Examples

Each example below is run from the repository root by `tests/composing.test.ts`, so they stay true. They use `node --input-type=module` semantics: every import is a path from the root, and Node strips the types of the `.ts` files it imports.

### Boot a game folder headlessly

```js run
import assert from 'node:assert/strict';
import { bootProject } from './src/engine/index.ts';
import { resolveGame } from './tools/games.mjs';
import { readProjectFolder } from './tools/project.mjs';

const { dir } = resolveGame('starter'); // an id means games/<id>; a path to any game folder works too
const folder = readProjectFolder(dir);
assert.deepEqual(folder.problems, []);
const { project, state } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
assert.equal(project.id, 'starter');
assert.equal(state.world.current, project.world.start.map); // the game begins on the start map
assert.ok(state.map.width > 0 && state.map.height > 0);
assert.equal(state.view, 'topdown');
```

### Step it with intents

An intent is what the player asks for in one step. `IDLE` asks for nothing, so an intent is `IDLE` with the fields that differ. One step is `REPLAY_DT`.

```js run
import assert from 'node:assert/strict';
import { IDLE, REPLAY_DT, bootProject, step } from './src/engine/index.ts';
import { readProjectFolder } from './tools/project.mjs';

const folder = readProjectFolder('games/starter');
const { state } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
const startX = state.player.x;
for (let i = 0; i < 60; i++) step(state, { ...IDLE, axisX: 1 }, REPLAY_DT); // a second, walking east
assert.ok(state.player.x > startX);
assert.ok(state.time > 0.99 && state.time < 1.01);
```

### Draw a frame with a chosen view

A view is a function `(state, frame) => void` that reads the state and writes pixels. The state decides nothing about how it is drawn except where the player stands and what has been explored, so the same state can be drawn by every view; `state.field.values` is the exploration the reveal turns into colour.

```js run
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootProject, createFrame, drawChase, drawFirstPerson, drawTopDown } from './src/engine/index.ts';
import { encodePng } from './tools/png.mjs';
import { readProjectFolder } from './tools/project.mjs';

const folder = readProjectFolder('games/starter');
const { state } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
state.field.values.fill(1); // everything explored: full colour

const views = { topdown: [drawTopDown, createFrame(240, 160)], chase: [drawChase, createFrame(320, 200)], firstperson: [drawFirstPerson, createFrame(320, 200)] };
const out = mkdtempSync(join(tmpdir(), 'frontier-compose-'));
try {
  for (const [name, [draw, frame]] of Object.entries(views)) {
    state.view = name; // the simulation keeps the player where they stand; only the picture changes
    draw(state, frame);
    assert.ok(frame.data.some(byte => byte !== 0), `${name} drew something`);
    writeFileSync(join(out, `${name}.png`), encodePng(frame));
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}
```

### Record and replay

A recording is the intents of a session and the digest of where they end. It replays to the same digest on any machine, because the step is fixed and the randomness is seeded.

```js run
import assert from 'node:assert/strict';
import { IDLE, bootProject, newGame, record, replay } from './src/engine/index.ts';
import { readProjectFolder } from './tools/project.mjs';

const folder = readProjectFolder('games/starter');
const { project } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });

const recorder = record(project, newGame(project, folder.maps)); // a game that has not yet taken a step
for (let i = 0; i < 180; i++) recorder.step({ ...IDLE, axisX: i < 90 ? 1 : 0, axisY: i < 90 ? 0 : 1 });
const recording = recorder.stop();
assert.equal(recording.project, 'starter');

const again = replay(project, recording, folder.maps);
assert.equal(again.digest, recording.digest);
assert.ok(recording.runs.length < 180, 'equal steps are stored as one run');
```

### Export a game

An export is plain files any web server can host. It carries only the modules the player reaches, the folders the game names and its credits, and is the same bytes every time.

```js run
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportGame } from './tools/export.mjs';
import { resolveGame } from './tools/games.mjs';

const out = mkdtempSync(join(tmpdir(), 'frontier-compose-'));
try {
  const files = exportGame(resolveGame('starter').dir, out);
  for (const file of ['index.html', 'project.json', 'CREDITS.md', 'src/player/main.js']) assert.ok(files.includes(file), file);
  assert.ok(!files.some(file => file.startsWith('src/studio/')), 'no studio code ships');
} finally {
  rmSync(out, { recursive: true, force: true });
}
```

### Check a project, and run a world generator

```js run
import assert from 'node:assert/strict';
import { generateWorld, generatorNames, validateProject } from './src/engine/index.ts';
import { readProjectFolder } from './tools/project.mjs';

const folder = readProjectFolder('games/starter');
assert.deepEqual(validateProject(folder.stored, generatorNames(), folder.maps), []);

const world = generateWorld('sample', 7, { width: 24, height: 16, regions: [{ name: 'North', hue: 120 }, { name: 'South', hue: 30 }] });
assert.deepEqual([world.width, world.height], [24, 16]);
assert.deepEqual(generateWorld('sample', 7, { width: 24, height: 16, regions: [{ name: 'North', hue: 120 }, { name: 'South', hue: 30 }] }).tiles, world.tiles, 'the same seed gives the same world');
```

## Making and forking a game

A game is made by copying one: `node tools/frontier.mjs new blank my-game` starts from a skeleton under `templates/`, and `node tools/frontier.mjs new --from games/starter my-game` forks any game folder. Either way the copy gets the new id and name, is validated before anything is written, and lands in `games/my-game/` with a README stating the commands for it. A fork does not take the recordings (their digests belong to the original's id), `build/`, `playthrough.mjs` or `checks.mjs` (they rewrite or check the original's files). From there the game is edited in the studio (`node tools/frontier.mjs studio my-game`) or by hand, and `node tools/frontier.mjs test my-game` checks it. `new-game.mjs` is the one file that decides what a fork copies (`SKIPPED`).

A game generated from a description keeps its generator in `games/<id>/build/` and runs it with `node games/<id>/build/build.mjs`. The generator imports the studio's tools and sources by relative path (`../../../tools/...`, `../../../src/...`), which is why a game folder moved out of `games/` cannot run its own build. `games/starter/build/` is the worked example.

## Extension points

Each is a real place in the repository where one new thing is added by writing a file and listing it. The checks that keep each honest are named, because the gate runs them.

### A new view

A view is a `View` from `src/render/frame.ts`: `(state, frame, options?) => void`. It reads the state and never changes it, and everything it draws goes through `reveal()` and `applyReveal()` ([REVEAL.md](REVEAL.md)).

A view is one entry in a registry, not a change to a list in five places. Write the draw function in `src/render/<name>.ts` and register it once:

```ts
registerView(
  { name: 'side', label: 'Side-on', keys: 'A D to walk', size: { width: 200, height: 120 }, steer: 'tile', family: 'other', nearness: 0.5, code: 4, bit: 3 },
  { draw: drawSide },
);
```

`registerView` (`src/render/views.ts`) adds the facts to the simulation's registry (`defineView` in `src/sim/view.ts`, which is the one file that writes the names `topdown`, `chase` and `firstperson`) and the drawing to the render one. Nothing else changes: the view joins the cycle of the switch and `viewNamed`, gets the next number key and the picker's entry in the player and the Playtest, takes its frame from `createViewSet` (a game's `presentation.frames` may resize it), is chosen by `setView` and recorded, and is moved to and from by the transition (a cross-fade, unless its `family` is one the transition has a geometry for). `tests/support/side-view.ts` is exactly this, in a test.

- `name` is what recordings, saves, settings and the page address carry. `code` (1 to 255) is the number a recording's eleventh entry holds and `bit` the number the replay digest holds for it; both are written to files and never reused for another view, which `defineView` refuses.
- `steer` is `tile` (the player walks from tile to tile, as from above) or `free` (turn and walk). `family` says which shared treatment the view gets: `map` (the overlays, the pulse from above), `behind` (the chase camera's staging, field of view and fixed horizon), `eyes` (the first-person display, head bob and pitch) or `other`, which gets the plain treatment everywhere.
- `hud` in the drawing is the heads-up display or prompt drawn over the picture; `standsUp` says the view writes each column's wall depth for the entity pass.
- A fact about the world (what blocks, what can be interacted with) belongs in `src/sim`, never in the view; `tests/parity.test.ts` checks that views agree. Everything the view draws goes through `reveal()` and `applyReveal()`.
- Add the view to `tests/golden/scenes.ts` and record the frames ([TESTING.md](TESTING.md)) when it ships with the engine; export the function from `src/engine/index.ts`. `tests/view-registry.test.ts` holds the registry to all of this.

### A new tile kind

In a game, a tile kind is data: one entry of `tilesets[].kinds` in its `project.json` (key, colours, solid, wall and so on, [PROJECT_FORMAT.md](PROJECT_FORMAT.md)) and, when the tileset has art, a cell for it in the atlas and its `kinds[]` entry. A kind's number is its position in the list, so append rather than insert. The studio's art and map workshops edit this. The built-in kinds that generated worlds draw are `TILES` in `src/world/tiles.ts`; a new built-in kind is appended there and used by a generator.

### A new script step

A step is one `do` of a script ([SCRIPTS.md](SCRIPTS.md)). Add it in four places: its type and its fields (`STEP_FIELDS`) and checks in `src/content/script.ts`; what it does in the `switch` of `src/sim/script.ts`; its place in the story workshop's editor in `src/studio/story/model.ts`; and its row in [SCRIPTS.md](SCRIPTS.md). A step that needs text adds its keys in `src/content/strings.ts` so it can be translated.

### A new world generator

Write `src/world/generators/<name>.ts` exporting a `Generator` (`(seed, options) => WorldMap`, deterministic, from `types.ts`) and add it to `REGISTRY` in `src/world/generators/index.ts`. A project selects it with `world.generator`, the studio and `validateProject` pick up its name through `generatorNames()`, and `node tools/bake-map.mjs --generator <name>` turns its output into an authored map. `tests/generators.test.ts` covers the registry.

### A new workshop

A workshop is a `Workshop` from `src/studio/workshop.ts`: an id, a title, and `mount(host, context)` that fills a page and returns how to take it out. Write the headless model that edits the project through the store as commands (so undo works) in `src/studio/<name>/model.ts`, the page code in `src/studio/<name>/index.ts`, and add one line to `WORKSHOPS` in `src/studio/workshops.ts`. A workshop never names a game: it edits whichever project the store holds.

### A new generated game

Follow `games/starter/`: put the description in `games/<id>/build/`, a plan for the scripted playthrough in `games/<id>/playthrough.mjs` (its goals, and where to rest; the studio's goal builders are handed to it, [tools/README.md](../tools/README.md)), and any extra checks in `games/<id>/checks.mjs`. `node tools/frontier.mjs playthrough <id>` regenerates the recordings from the plan, `build` runs the generator, and `test` runs both again against what is stored.
