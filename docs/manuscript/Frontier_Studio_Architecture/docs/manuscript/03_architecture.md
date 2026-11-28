# Architecture {#sec:architecture}

## The shape of a frame and a step {#sec:shape}

A project is loaded into a game state. Input becomes an intent. The simulation advances the state in fixed steps
and appends events to a queue. A view draws the state into a pixel frame, passing every colour through the reveal.
Interface layers draw over the finished frame, and sound and the stage-change pulses listen to the events. The
studio wraps this loop with editors that change the project, and the loop reboots from the new project value.
Three properties carry the paper: everything a player changes is plain data, so it can be saved, digested and rebuilt; a
view is a function from that state to a frame, so it cannot reach into the step; and exploration is written only by the
simulation.

## Layers and their import rules {#sec:layers}

The source under `src/` is {{SRC_FILES}} files, about {{SRC_LINES}} lines, in {{LAYER_COUNT}} layers, one for each
folder. A table in `tools/boundaries.mjs` lists the layers each may import, {{ALLOWED_IMPORTS}} imports in all, and the gate
fails on any other. Every import names its file with the `.ts`
ending, no import names a package, and a folder that is not in the table fails. Of the layers,
{{HEADLESS_LAYER_COUNT}} are headless: the gate fails if their code names `document`, `window`, `navigator`,
`localStorage`, `requestAnimationFrame` or an `HTML...Element` type. The other {{BROWSER_LAYER_COUNT}} may touch the
page ([@tbl:layers]; [@fig:layers]).

| Layer | Files | May import | Headless | Holds |
|----------|------|------------------------------------|---------|---------------------------------------|
| `core` | {{LAYER_FILES_CORE}} | nothing | yes | maths, seeded randomness, colour, text keys |
| `reveal` | {{LAYER_FILES_REVEAL}} | `core` | yes | the exploration-to-appearance contract |
| `world` | {{LAYER_FILES_WORLD}} | `core`, `reveal` | yes | tiles, maps, regions, exploration, sight, deeds, warps |
| `rules` | {{LAYER_FILES_RULES}} | `core` | yes | creature, battle, capture and item rules |
| `content` | {{LAYER_FILES_CONTENT}} | `core`, `rules` | yes | the project and map formats, validation |
| `sim` | {{LAYER_FILES_SIM}} | `core`, `reveal`, `world`, `rules`, `content` | yes | state, intents, events, the step, scripts, saves, replay |
| `render` | {{LAYER_FILES_RENDER}} | `core`, `reveal`, `world`, `sim` | yes | frames, textures, the three views, overlays |
| `ui` | {{LAYER_FILES_UI}} | `core`, `reveal`, `sim`, `render` | yes | dialogue, menus, the battle screen |
| `input` | {{LAYER_FILES_INPUT}} | `sim` | no | devices turned into intents |
| `audio` | {{LAYER_FILES_AUDIO}} | `core`, `reveal`, `world`, `sim` | no | sound as data, and an engine |
| `runtime` | {{LAYER_FILES_RUNTIME}} | `core`, `reveal`, `world`, `rules`, `content`, `sim` | yes | booting a project, saved games |
| `web` | {{LAYER_FILES_WEB}} | `core`, `world`, `content`, `runtime` | no | loading and codecs only a browser can do |
| `player` | {{LAYER_FILES_PLAYER}} | every layer but `studio` and `app` | no | the page an exported game runs |
| `studio` | {{LAYER_FILES_STUDIO}} | every layer but `player` and `app` | no | the workshops that edit a project |
| `app` | {{LAYER_FILES_APP}} | every layer but `player` | no | the page that wires the studio together |

: The layers of `src/`, their size in files, the layers each may import, and whether each is headless. {#tbl:layers}

![The layers and the imports each may make, drawn from the rule the gate enforces. An arrow points from a layer to a layer it may import from, and an arrow that another path already implies is left out.](../../output/figures/fig_layers.png){#fig:layers width=100%}

The rule is a decision about what each layer may know, in the sense of Parnas [@parnas1972]. The reveal imports only the
base, so the contract that decides every picture cannot depend on a map or a view; the rules layer imports only the base, so
battles are pure functions that cannot read the world. The rule has a visible cost: the content layer may not import the
world, so the limits on wall height that a map file may state are written in both places and a test keeps them equal.
Because the headless layers run in Node, tests can draw all three views and compare pixels.

## The three seams {#sec:seams}

Each seam is a small typed interface with tests, where new work plugs in ([@tbl:seams]).

| Seam | Where | Promise | Held by |
|------------------|------------------------|--------------------------------------|--------------------|
| Simulation and view | `GameState`; `View` in `src/render/frame.ts` | A view maps state to frame and never changes the state. | `tests/parity.test.ts`, `tests/views.test.ts` |
| Exploration and appearance | `reveal()` and `applyReveal()` | One number per tile decides every look and sound, the same in every view. | `tests/reveal.test.ts`, the golden table |
| Project and runtime | `validateProject()`; `bootProject()` | A project is plain data, fully validated before anything runs. | `tests/project.test.ts` |

: The three seams. {#tbl:seams}

The first is developed in [@sec:views], the second in [@sec:reveal], and the third below. The runtime sees a project
value and nothing of the editor that made it.

## The project format {#sec:project}

A game is a project: plain JSON in a folder. It carries a format version, currently {{PROJECT_FORMAT}}, an identifier and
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
migrated as it is opened. A saved game and a recording each carry a version, currently {{SAVE_FORMAT}} and {{RECORDING_FORMAT}}. The starter project is {{STARTER_MAPS}} maps joined by warps, {{STARTER_REGIONS}} regions,
{{STARTER_SPECIES}} species and {{STARTER_MOVES}} moves.
