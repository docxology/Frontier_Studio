# Architecture

## The shape

```
            project (JSON)
                 │  validate, boot
                 ▼
 input ──► simulation ──► state ──► view: top-down    ──► frame ──► screen
 (intent)   (fixed step)    │   └─► view: first person ──► frame
                            │              ▲
                            └ exploration ─┘  through the reveal contract
```

A project is loaded into a game state. Input becomes an intent. The simulation advances the state in fixed steps. A view draws the state into a pixel frame, passing every colour through the reveal. The studio wraps this loop with editors that change the project.

Three seams carry the design. Each is a small typed interface with tests, and each is where new work plugs in.

| Seam | Where | Promise |
|---|---|---|
| Simulation and view | `GameState` in `src/sim/state.ts`, `View` in `src/render/frame.ts` | A view is a function from state to frame. It never changes the state. Switching views changes no fact of the world. |
| Exploration and appearance | `reveal()` and `applyReveal()` in `src/reveal/reveal.ts` | One number per tile decides resolution, mist, saturation, open hues and sheen, the same way in every view. |
| Project and runtime | `validateProject()` in `src/content/project.ts`, `bootProject()` in `src/runtime/boot.ts` | A project is plain data. It is fully validated before anything runs, and every problem is reported. |

## Layers

Each folder of `src/` is a layer. A layer may import only from the layers listed for it. `tools/boundaries.mjs` holds this table as code and the gate enforces it.

| Layer | Holds | May import | Headless |
|---|---|---|---|
| `core` | Maths, seeded randomness, colour conversion | nothing | yes |
| `reveal` | The exploration-to-appearance contract | core | yes |
| `world` | Tiles, maps, regions, the exploration field, generators | core, reveal | yes |
| `rules` | Creature and battle rules as pure functions | core | yes |
| `content` | The project format and its validation | core, rules | yes |
| `sim` | Game state, intents, events, the fixed step | core, reveal, world, rules, content | yes |
| `render` | Frames, textures, the two views | core, reveal, world, sim | yes |
| `ui` | In-game interface drawn over a finished frame, the same in both views: the dialogue box | core, reveal, sim, render | yes |
| `input` | Keyboard, pointer, pad and touch to intents | sim | no |
| `audio` | Sound and music as data (`score`, `mapping`, pure) and a Web Audio engine that plays them from simulation events; the engine takes its context as a parameter | core, reveal, world, sim | no |
| `runtime` | Booting a project into a game; what an exported game ships | every headless layer except render | yes |
| `web` | Loading that only a browser can do, such as decoding atlas images; shared by the studio page and the player | core, world, content, runtime | no |
| `player` | The page an exported game runs: fetches a project, boots it, plays it | everything except studio and app | no |
| `studio` | The workshops that edit a project | everything except app | no |
| `app` | The page that wires it together | everything | no |

Headless layers run in Node with no browser. That is what lets the tests draw both views and compare them, and what will let agents build and check games from the command line.

## The simulation

- **State** is one plain object: the map, the exploration field, the player, the active view, the clock, and a queue of events.
- **Intent** is what the player wants this step: two axes, a turn, and a view switch. Keys, pads and touch all reduce to it. The simulation reads the active view only to interpret the axes (compass directions from above, forward and strafe on the ground).
- **Step** is `step(state, intent, dt)` with a fixed `dt`. The same state and the same intents always give the same result. Randomness comes from seeded generators carried in the state.
- **Events** are facts the presentation may react to (a view change, a beacon lit). The simulation appends them; the presentation drains them. Sound, effects and the interface hang off events and never reach into the step.
- **Target** is `target(state)` in `src/sim/interact.ts`, the one definition of what the player is pointing at: the nearest interactable entity or interactable tile (a beacon, lit or not) along the facing, within 1.5 tiles of its middle and half a tile off the facing line, hidden by any wall or blocking entity in between. The facing is the player's angle in either view and is not snapped, so both views agree. `interact`, the reticle, the prompt (`src/render/prompt.ts`) and the entity markers all call it; none has its own lookup.

## The views

A view is `(state, frame) => void`, where a frame is a width, a height and RGBA bytes. Both views:

- sample tile art through `tileColor()`, so they cannot disagree about what a tile looks like;
- look up each tile's exploration, call `reveal()`, quantize their texture coordinates to its `texels`, and colour through `applyReveal()`;
- are plain CPU code. They are the reference: a faster renderer must produce the same picture within a stated tolerance (decision D-02).

Top-down draws sixteen pixels per tile around the player. First person is a grid raycaster: one ray per column finds the wall, and each ground pixel is traced back to the tile it lands on. Above the horizon a pixel is sky (the player's region's own, `src/render/atmosphere.ts`) or, over a tile whose kind is `roofed`, ceiling. Entities are boards stood on the ground, drawn far to near and clipped against the walls' per-column depth (`src/render/billboard.ts`); the one function `boardTexel` says what picture a board shows.

`src/render/visible.ts` says, without drawing anything, what each view should show for a state: `visibleTopDown` lists the tiles whose area meets the frame and the entities on them, `visibleFirstPerson` casts the same rays (one per column, camera plane `PLANE`) and lists the wall tile each ends on, the floor tiles the ground pixels land on, and the entities whose board has a column nearer than the wall, each with its reveal stage. It shares no drawing code with the views, so `tests/parity.test.ts` can hold the real frames, the sight set, collision, targeting and the digest to it over a thousand seeded random states: the views never disagree about the world.

## The studio

The studio is a shell around one open project. `src/app/main.ts` creates the project store, loads the starter project and mounts the shell; nothing else lives there.

- **Store** (`src/studio/store.ts`, headless in practice): holds the open project value, its validation problems, a dirty flag (the value differs from what was last opened or saved) and subscribers. `replace(value)` opens a project and is clean; `update(fn)` takes the current value and returns the next, and revalidates. `serialiseProject` and `parseProject` are the file form, and they round-trip. A project that fails validation still opens; its problems are listed in the header, and the playtest shows a message instead of a game.
- **Shell** (`src/studio/shell.ts`): the header (project name, dirty marker, validation count with the list of problems and their paths, Open, Save, Settings), the rail, and the host a workshop mounts into. Open and Save use the File System Access API where the browser has it and a file input and a download link elsewhere (`src/studio/files.ts`). Settings is a drawer over the page. The accent colour and header rule come from the open project's region hues (`src/studio/identity.ts`) and are gray until a project names some.
- **Workshops**: each is a `Workshop` (`src/studio/workshop.ts`): `{ id, title, blurb, status, backlog?, mount(host, context) }`, where `mount` returns the function that takes it out again. The registry is `src/studio/workshops.ts`. To add a workshop, write its file and add it to that list; a planned one is one line, `planned(id, title, blurb, backlogKey)`. The context gives a workshop the store, the settings, `fail(error)` for the banner, and `keep(key, create)` for state that must outlive switching.
- **Playtest** (`src/studio/playtest/`): the one live workshop. It owns the canvas, the loop, input, the reveal inspector and the `window.__frontier` hooks. Its session is kept, so switching to another workshop detaches its page and leaves the game running (idle, ignoring the keyboard), and switching back shows the same game. When the store holds a new project value, the playtest boots a new game from it.
- **Settings**: the settings store and panel stay in `src/app/` because `studio` may not import `app`; `main.ts` passes the store (as the `StudioSettings` shape) and a `mountSettings` function to the shell.

Editors will change the project through commands that can be undone (S-11); the rest of the workshops are in the backlog.

## Tooling

- **No build step while working.** `tools/serve.mjs` serves the repository and strips types from `.ts` files as it sends them. Node runs the tests directly.
- **Static build.** `tools/build.mjs` strips types file by file into `dist/`. Nothing is bundled.
- **The gate.** `tools/check.mjs` runs layer rules, asset records, backlog consistency, tests, a build and the type checker. `tools/ci.mjs` runs it on a clean export of one commit.
- **The backlog.** `docs/BACKLOG.md` is the source of the GitHub issues; `tools/issues.mjs` keeps them in step.
