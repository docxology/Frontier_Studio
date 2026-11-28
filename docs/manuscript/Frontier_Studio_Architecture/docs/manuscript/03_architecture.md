# Architecture {#sec:architecture}

This section shows how the source is cut: the path a frame takes, the layers and the import rule that separate it, the
three seams where new work plugs in, the project format, and games as folders.

## The shape of a frame and a step {#sec:shape}

A project is loaded into a game state. Input becomes an intent. The simulation advances the state in fixed steps and
appends events to a queue. A view draws the state into a pixel frame, passing every colour through the reveal. Interface
layers draw over the finished frame, and sound and the stage-change pulses listen to the events. The studio wraps this loop
with editors that change the project, and the loop reboots from the new project value ([@fig:frame]).

Three properties carry the paper. Everything a player changes is plain data, so it can be saved, digested and rebuilt. A
view is a function from that state to a frame, so it cannot reach into the step. And exploration is written only by the
simulation.

![The path of a frame and a step. Each box on the left reads from the one above it; the one writer, the step, has the orange outline. The boxes on the right are what meets the path: a recording replaces input, events leave the step for sound and pulses, a project boots the state, the reveal supplies every colour, and a frame digest compares pictures.](../../output/figures/fig_frame.png){#fig:frame width=80%}

## Layers and their import rules {#sec:layers}

The source under `src/` is {{SRC_FILES}} files, about {{SRC_LINES}} lines, in {{LAYER_COUNT}} layers, one for each
folder. A table in `tools/boundaries.mjs` lists the layers each may import, {{ALLOWED_IMPORTS}} imports in all, and the gate
fails on any other. Every import names its file with the `.ts`
ending, no import names a package, and a folder that is not in the table fails. Of the layers,
{{HEADLESS_LAYER_COUNT}} are headless: the gate fails if their code names `document`, `window`, `navigator`,
`localStorage`, `requestAnimationFrame` or an `HTML...Element` type. The settings store is headless because the storage it
writes to is passed in. The other {{BROWSER_LAYER_COUNT}} layers may touch the page ([@tbl:layers]; [@fig:layers]).

| Layer | Files | May import | Headless | Holds |
|----------|------|------------------------------------|---------|---------------------------------------|
| `core` | {{LAYER_FILES_CORE}} | nothing | yes | maths, randomness, colour |
| `reveal` | {{LAYER_FILES_REVEAL}} | `core` | yes | the reveal contract |
| `world` | {{LAYER_FILES_WORLD}} | `core`, `reveal` | yes | tiles, maps, exploration, sight |
| `rules` | {{LAYER_FILES_RULES}} | `core` | yes | creature, battle and growth rules |
| `content` | {{LAYER_FILES_CONTENT}} | `core`, `rules` | yes | project and map formats |
| `sim` | {{LAYER_FILES_SIM}} | `core`, `reveal`, `world`, `rules`, `content` | yes | state, step, scripts, replay |
| `render` | {{LAYER_FILES_RENDER}} | `core`, `reveal`, `world`, `sim` | yes | frames, the three views |
| `ui` | {{LAYER_FILES_UI}} | `core`, `reveal`, `sim`, `render` | yes | menus, dialogue, battle screen |
| `input` | {{LAYER_FILES_INPUT}} | `sim` | no | devices into intents |
| `settings` | {{LAYER_FILES_SETTINGS}} | `core`, `content`, `sim`, `render`, `input` | yes | the shared settings store |
| `audio` | {{LAYER_FILES_AUDIO}} | `core`, `reveal`, `world`, `sim` | no | sound as data, an engine |
| `runtime` | {{LAYER_FILES_RUNTIME}} | `core`, `reveal`, `world`, `rules`, `content`, `sim` | yes | booting, saved games |
| `engine` | {{LAYER_FILES_ENGINE}} | `core`, `reveal`, `world`, `rules`, `content`, `sim`, `render`, `runtime` | yes | the surface for outside programs |
| `web` | {{LAYER_FILES_WEB}} | `core`, `world`, `content`, `runtime` | no | loading and codecs |
| `player` | {{LAYER_FILES_PLAYER}} | every layer but `studio` and `app` | no | the exported game's page |
| `studio` | {{LAYER_FILES_STUDIO}} | every layer but `player` and `app` | no | the workshops |
| `app` | {{LAYER_FILES_APP}} | every layer but `player` | no | the studio's page |

: The layers of `src/`, their size in files, the layers each may import, and whether each is headless. {#tbl:layers}

![The layers and the imports each may make, drawn from the rule the gate enforces. An arrow points from a layer to a layer it may import from, and an arrow that another path already implies is left out. Note that every path leads down to `core`, and that the orange layers, which may use the browser, lie on the outer right-hand side.](../../output/figures/fig_layers.png){#fig:layers width=100%}

The rule is a decision about what each layer may know, in the sense of Parnas [@parnas1972]. The reveal imports only the
base, so the contract that decides every picture cannot depend on a map or a view; the rules layer imports only the base, so
battles are pure functions that cannot read the world. The rule has a visible cost: the content layer may not import the
world, so the limits on wall height that a map file may state are written in both places and a test keeps them equal.
Because the headless layers run in Node, tests can draw all three views and compare pixels. Two layers exist for reuse.
The `engine` layer is one file of re-exports that nothing under `src/` imports: a program of its own boots a game, steps it,
draws it with any of the three views and replays it through that one module, and a test requires every export to be listed
in the composing guide and every example in it to run. The `settings` layer is the one store that the studio page and the exported player share;
settings are presentation only, so they never enter the state, a save or a digest, with the single exception of turn speed,
which scales the turn in the intent before the step.

## The three seams {#sec:seams}

Each seam is a small typed interface with tests, where new work plugs in ([@tbl:seams]).

| Seam | Where | Promise | Held by |
|--------------|------------------------------|------------------------------|-----------------|
| Simulation and view | `GameState`; `View` in `src/render/frame.ts` | A view maps state to frame and never changes the state. | the parity and views tests |
| Exploration and appearance | `reveal()` and `applyReveal()` | One number per tile decides every look and sound, the same in every view. | the reveal test and the golden table |
| Project and runtime | `validateProject()`; `bootProject()` | A project is plain data, fully validated before anything runs. | the project test |

: The three seams, where each lives, what it promises and which tests hold it. {#tbl:seams}

The first is developed in [@sec:views], the second in [@sec:reveal], and the third below. The runtime sees a project
value and nothing of the editor that made it.

## The project format {#sec:project}

A game is a project: plain JSON in a game folder ([@sec:games]). It carries a format version, currently {{PROJECT_FORMAT}}, an identifier and
a name; the identifier is stored in recordings and the seed of the project's encounter rolls is a hash of it. The other
fields are these.

- **World and maps.** Authored, a list of map names with a start tile, or generated, a named generator with a seed. A map
  file has its own version, currently {{MAP_FORMAT}}, with run-length coded layers named ground, objects, collision,
  regions and encounters, and entities, warps and optional heights.
- **Regions and tilesets.** A map file lists its regions, each a name and a signature hue in degrees with an optional colour
  order, mist tint and sky ([@sec:regions]). A tileset is tile kinds with flags for solid, wall, roofed and tall, optionally
  bound to a drawn atlas.
- **Rules, story and reveal.** Species, moves, items of {{ITEM_KIND_COUNT}} kinds, encounter tables and a starting party
  ([@sec:simulation]); flags, counters, tasks and events with scripts ([@sec:story]); an optional tuning
  ([@sec:tuning]); and the languages that have string tables.

Validation is a function that returns every problem with a path into the file. `bootProject` refuses a project with
any problem, reports all of them, checks the reveal tuning's invariants, and builds the game. An older format is
migrated as it is opened. A saved game and a recording each carry a version, currently {{SAVE_FORMAT}} and {{RECORDING_FORMAT}}. The starter project,
the one the figures draw, is {{STARTER_MAPS}} maps joined by warps, {{STARTER_REGIONS}} regions, {{STARTER_SPECIES}} species
and {{STARTER_MOVES}} moves.

## Games and skeletons {#sec:games}

A game is a folder, `games/<id>/`, that is complete and operates on its own: it holds the project, its maps, the art the
project binds with a provenance record for each file, a table of strings for each other language, recordings that
`frontier test` replays against their digests, and a README. A game that is generated from a description keeps its generator
in its own `build/` folder, and a game may declare checks of its own and the plan of a scripted playthrough; the studio never
reads those, and an export carries none of them. The studio opens whichever game the page address names, and the one default
is a setting at the repository root; every tool takes a game as an identifier or a folder, through one resolver. A test
requires that nothing under `src/` and no tool names a game.

Two skeletons under `templates/`, `blank` and `first-route`, are only ever copied: the command that makes a game from a
skeleton or forks another game writes the new folder only when its project validates. `frontier coverage` reads a game
folder and lists the {{COVERAGE_FEATURES}} features of the format as used or unused, with where the first use is; the list is
derived from the schema, the step definitions and the runtime enumerations of entity and deed kinds, so it follows the format
without a hand-kept table. The {{GAME_COUNT}} games that ship are chosen to demonstrate different things ([@tbl:games]).

| Game | Maps | Species | Tasks | Languages | Features |
|------------|--------|----------|--------|------------|-----------|
| `starter` | {{GAME_STARTER_MAPS}} | {{GAME_STARTER_SPECIES}} | {{GAME_STARTER_TASKS}} | {{GAME_STARTER_LANGUAGES}} | {{GAME_STARTER_FEATURES}} |
| `saltwrack` | {{GAME_SALTWRACK_MAPS}} | {{GAME_SALTWRACK_SPECIES}} | {{GAME_SALTWRACK_TASKS}} | {{GAME_SALTWRACK_LANGUAGES}} | {{GAME_SALTWRACK_FEATURES}} |
| `tickwood` | {{GAME_TICKWOOD_MAPS}} | {{GAME_TICKWOOD_SPECIES}} | {{GAME_TICKWOOD_TASKS}} | {{GAME_TICKWOOD_LANGUAGES}} | {{GAME_TICKWOOD_FEATURES}} |

: The games that ship, counted from their folders. Languages include the default; features are of the {{COVERAGE_FEATURES}} that the coverage command lists. {#tbl:games}

The starter is the long worked example, generated from a description kept beside it, and is the default game. Saltwrack is the
short game written by hand with no build step; it touches each core system once and is the one to fork first. Tickwood is the
feature showcase, with its own tileset art.

Tickwood is where the three views meet the content: each of its shrines keeps its answer where only one view can read
it, and the game's own checks hold that claim against the data, for instance that a first-person eye cannot see a rail that
the chase camera sees over. A skeleton or a game is complete when it passes the same tests, whichever it is.
