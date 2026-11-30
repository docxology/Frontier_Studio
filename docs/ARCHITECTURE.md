# Architecture

This document owns the structure of the code: the layers of `src/`, the three seams between the big parts, what each layer holds, and how a frame and a step move through them. It does not define the numbers or formats those parts use. Those live in their own documents: [REVEAL.md](REVEAL.md) (exploration to appearance), [RULES.md](RULES.md) (creatures, moves, items, battles), [SCRIPTS.md](SCRIPTS.md) (flags, tasks, events), [PROJECT_FORMAT.md](PROJECT_FORMAT.md) (the project and map files), [CLI.md](CLI.md), [EXPORT.md](EXPORT.md), [COMPOSING.md](COMPOSING.md) and [PERFORMANCE.md](PERFORMANCE.md). Why the shape is what it is lives in [DECISIONS.md](DECISIONS.md); how to work in it lives in [../AGENTS.md](../AGENTS.md).

## The shape

```
            project (JSON)
                 │  validate, boot
                 ▼
 input ──► simulation ──► state ──► view: top-down    ──► frame ──► overlays ──► screen
 (intent)   (fixed step)    │   ├─► view: chase       ──► frame
                            │   └─► view: first person ──► frame
                            │              ▲
                            ├ exploration ─┘  through the reveal contract
                            └ events ──► interface, sound, pulses
```

The engine is generic: a game is a folder under `games/` ([games/README.md](../games/README.md)), and nothing in `src/` names one. The studio opens whichever game the page address names, and every tool takes the game on its command line. Using the engine from your own program, and where a new view, tile kind, step, generator or workshop is added, is [COMPOSING.md](COMPOSING.md).

A project is loaded into a game state. Input becomes an intent. The simulation advances the state in fixed steps of 1/60 second and queues events. A view (top-down, chase or first person, [TRIPLE_VIEW.md](TRIPLE_VIEW.md)) draws the state into a pixel frame, passing every colour through the reveal. Interface layers draw over the finished frame, and sound and pulses listen to the events. The studio wraps this loop with editors that change the project.

## The three seams

Each seam is a small typed interface with tests, and each is where new work plugs in.

| Seam | Where | Promise | Held by |
|---|---|---|---|
| Simulation and view | `GameState` in `src/sim/state.ts`, `View` in `src/render/frame.ts` | A view is a function from state to frame. It never changes the state. Switching views changes no fact of the world. | `tests/parity.test.ts`, `tests/views.test.ts`, `tests/single-writer.test.ts` |
| Exploration and appearance | `reveal()` and `applyReveal()` in `src/reveal/reveal.ts` | One number per tile decides resolution, mist, saturation, open hues and sheen, the same way in every view, sprite, menu and sound. | `tests/reveal.test.ts`, `tests/reveal.golden.json` |
| Project and runtime | `validateProject()` in `src/content/project.ts`, `bootProject()` in `src/runtime/boot.ts` | A project is plain data. It is fully validated before anything runs, and every problem is reported. | `tests/project.test.ts`, `tests/reveal-project.test.ts` |

## The single writer

Only the simulation (`step` and the functions it calls) writes the game state. A view, an overlay, a menu screen and the heads-up display read it and keep what they need to remember (a frame, a pulse list, a menu stack, a transition) in presentation state of their own. `tests/single-writer.test.ts` draws all of them from a state that throws on any write.

The named exceptions are the places a page or a tool changes the state on purpose, each outside the code that draws:

- **The pause menu's changes.** Using an item and rearranging the party are `MenuAction`s (`src/sim/menu-actions.ts`) that the page applies through `applyMenuAction`, or records as an intent when recording. The screens only name the action.
- **The Playtest's tools.** Teleporting, painting exploration, lighting beacons, setting a flag, starting a battle and the time controls change the state from outside the step (`src/studio/playtest/tools.ts`) and are refused while recording.
- **The start-view choice.** A new game begins in the view the settings name (`Settings.defaultView`), set on the state before the first step by the page that boots it.
- **A restart, a load and a boot.** These replace or reset the whole state (`restart`, `loadGame`, `bootProject`) and are not drawing.

## Layers

Each folder of `src/` is a layer. A layer may import only from the layers listed for it, with the `.ts` ending on every import, and nothing may import from outside `src/`. `tools/boundaries.mjs` holds this table as code (`LAYERS`, `HEADLESS`) and the gate enforces it: a folder that is not in the table fails, and a headless layer fails if its code names `document`, `window`, `navigator`, `localStorage`, `requestAnimationFrame` or an `HTML...Element` type. Change the table and this document together.

| Layer | Holds | May import | Headless |
|---|---|---|---|
| `core` | Maths, seeded randomness, colour conversion, region palette and music types, the grammar of text keys | nothing | yes |
| `reveal` | The exploration-to-appearance contract and its parts | core | yes |
| `world` | Tiles, maps, regions, exploration, sight, heights, entities, encounters, deeds, warps, generators | core, reveal | yes |
| `rules` | Creature, battle, capture, item and growth rules as pure functions | core | yes |
| `content` | The project and map formats and their validation | core, rules | yes |
| `sim` | Game state, intents, events, the fixed step, battles, scripts, saves, replay | core, reveal, world, rules, content | yes |
| `render` | Frames, textures, the views (three shipped, more by registration), overlays drawn into a frame, the battle pictures | core, reveal, world, sim | yes |
| `gl` | An opt-in WebGL2 drawing of the top-down ground, the reveal as a shader generated from the reference's own numbers, with the reference as its fallback and its measure ([GL.md](GL.md)) | core, reveal, world, sim, render | yes |
| `ui` | Interface drawn over a finished frame, the same in every view: dialogue, menus, the battle screen, interface text | core, reveal, sim, render, input | yes |
| `input` | Keyboard, pointer, gamepad and touch turned into intents and interface actions | sim | no |
| `settings` | The settings store: key bindings, reduced motion, contrast, stage marks, volume, language, the view a new game starts in and comfort, kept in storage the page passes in; one store for the studio page and for an exported game | core, content, sim, render, input | yes |
| `audio` | Sound and music as data, and an engine that plays them | core, reveal, world, sim | no |
| `runtime` | Booting a project into a game, the starting party, saved games in storage, the environments the pause menu's party, bag and index screens are handed | core, reveal, world, rules, content, sim | yes |
| `engine` | The supported surface for using the engine without the studio: one module that re-exports boot, step, draw, record and replay ([COMPOSING.md](COMPOSING.md)) | core, reveal, world, rules, content, sim, render, runtime | yes |
| `web` | Loading and codecs that only a browser can do | core, world, content, runtime | no |
| `player` | The page an exported game runs | core, reveal, world, rules, content, sim, render, gl, ui, input, settings, audio, runtime, web | no |
| `studio` | The workshops that edit a project | the same as `player` | no |
| `app` | The page that wires the studio together | core, reveal, world, rules, content, sim, render, gl, ui, input, settings, audio, runtime, web, studio | no |

Headless layers run in Node with no browser. That is what lets the tests draw all three views and compare them, and what lets the command line tools build, render and replay games.

### What each layer holds

Each layer folder has its own guide, indexed in [../src/README.md](../src/README.md).

| Layer | Modules |
|---|---|
| `core` | `color`, `math`, `music`, `trig` (sine, cosine, arctangent and length the same on every engine), `palette`, `rng`, `textkeys` |
| `reveal` | `reveal` (curves, stages, tuning, `applyReveal`), `order` (colour order per region), `mist` (drifting mist), `detail` (blending between levels of detail), `metal` (the sheen), `access` (stage marks, thinner mist, hue clash), `knowledge` (the number for a thing), `moments` (pulses where a place changes stage) |
| `world` | `map`, `tiles`, `regions` (soft borders), `exploration`, `sight`, `heights`, `entities`, `encounters`, `deeds`, `attunement`, `warps`, `art` (binding a drawn atlas to tile kinds), `authored` (a decoded map file to a `WorldMap`), `generate` (the `sample` world), `generators/` (the registry and the `cave`, `islands` and `town` generators) |
| `rules` | `creature`, `elements`, `battle`, `battle-items`, `capture`, `opponent`, `items`, `growth`, `party`, `ruleset` (the numbers a game tunes, and the difficulty presets over them) |
| `content` | `project`, `schema`, `map`, `script`, `strings`, `challenger`, `warps`, `warp-targets`, `migrate` |
| `sim` | `state`, `step`, `view`, `walk`, `events`, `interact`, `maps`, `load`, `start`, `battles`, `battle-bag`, `capture`, `challengers`, `challenge-scripts`, `encounters`, `deeds`, `flags`, `script`, `rest`, `growth`, `menu-actions` (the pause menu's changes to the party, the bag, storage, the moves to learn and the difficulty), `staging` (a script's fade and look-at), `save`, `worldsave`, `replay` |
| `render` | Views: `topdown`, `chase`, `firstperson`, `views` (the registry's drawing half: a view is one entry that names its facts in `sim/view.ts` and its drawing here), `frame`, `camera`, `eye` (where a ground view looks from), `staging` (a script's fade and look-at, as the views honour them). Tile pictures: `textures`, `atlas`, `sample`. First person parts: `atmosphere`, `billboard`, `lowwall`. Pictures of things: `sprite`, `figures`, `entities`. Top-down relief: `relief`. Overlays: `hud`, `prompt`, `moments`, `transition`, `worldmap`. Settings: `comfort`. Battle: `battle`, `battle3d`. Text: `text`, `font`. Checking: `visible` |
| `gl` | `shader` (the GLSL text, generated), `data` (what one frame hands the shader, and what it refuses), `topdown` (the view and its fallback), `webgl` (the WebGL2 calls), `compare` (the scenes and D-02's measure) |
| `ui` | `dialogue`, `speech`, `menu`, `screens/` (`pause`, `party`, `bag`, `index`, `journal`, `storage`, `settings`, `save`, `blob`), `battle`, `battle-session`, `growth`, `notices` (and the first minute's hints), `device` (which device was used last, and what to call its buttons), `announce` (the text a screen reader is given), `look` (the colours of dialogue, menus and hints), `strings` |
| `input` | `bindings`, `keyboard`, `gamepad`, `pointer`, `touch`, `merge`, `interface` |
| `settings` | `store` |
| `audio` | `score`, `mapping`, `reveal`, `engine`, `hookup`, `check` |
| `runtime` | `boot`, `start`, `storage`, `pause-env` |
| `engine` | `index` (re-exports only) |
| `web` | `atlasLoader`, `imageCodec` |
| `player` | `main`, `page`, `pause`, `settings-env`, `language`, `saves`, `keys-screen`, `device` |
| `studio` | `shell`, `store`, `workshop`, `workshops`, `commands`, `files`, `folder`, `projectFolder`, `problems`, `identity`, `local`, `planned`, and one folder for each workshop |
| `app` | `main`, `games`, `newGame`, `newGamePanel`, `settingsPanel`, `diagnostics` |

## The simulation

- **State** (`GameState`) is one plain object: the current map and its exploration field, the player, the active view, the clock, lit beacons, deeds waiting to be applied, the entities, the event queue, the reveal tuning, the encounter tables with their generator state, the party, storage and species knowledge, the story and its progress (flags, inventory, tasks, the running script), the world, the battle in progress or null, and the rest point once one is set. Everything the player changes is plain data, so it can be saved, digested and rebuilt.
- **World** (`state.world`, `src/sim/maps.ts`). A game is several maps joined by warps. Each map keeps its own exploration, lit beacons, entities, crossing bookkeeping and scripts in a slot. The state's `map`, `field`, `litBeacons`, `entities`, `watch` and `story` are those of the map being played, the same objects as in that map's slot, so a view or tool never needs to know there are others. `switchMap` re-points them. A warp is taken by walking onto its tile (`src/world/warps.ts`) or by a script's `warp` step, and raises `map-left` and `map-entered`.
- **Intent** is what the player wants this step: `axisX`, `axisY`, `turn`, `toggleView`, and optionally `setView` (a direct choice of view), `look` (mouse turn in radians), `sprint`, `interact`, `confirm` (a dialogue box or a finished battle was closed) and `battle` (the choice made in a battle). Keys, pads and touch all reduce to it. The simulation reads the active view only to interpret the axes: from above they are compass directions, on the ground (chase and first person) they are strafe and forward.
- **Step** is `step(state, intent, dt)` with a fixed `dt`. The same state and the same intents always give the same result. Randomness comes from seeded generators carried in the state (`createRng` in `src/core/rng.ts`). In order, a step:
  1. does only battle work while a battle is on (a view switch, the player's choice, the confirm that leaves a finished battle) and returns, so the world stands still;
  2. freezes movement while a script runs;
  3. switches the view if asked;
  4. moves the player: from above by tile steps (`src/sim/walk.ts`), on the ground freely with sliding along walls, refusing tiles that are solid, held by a blocking entity or a cliff, a rise of two or more levels (`canStepTo` in `src/world/heights.ts`);
  5. raises exploration over the tiles sight reaches, up to the sight cap (`observeSight` in `src/world/exploration.ts`);
  6. lights a beacon under the player and requests its deed;
  7. applies the requested deeds (`src/sim/deeds.ts`);
  8. queues crossing events (`trackCrossings` in `src/sim/events.ts`), rolls the encounter table of a zone entered (`src/sim/encounters.ts`), and, when a tile reached a new reveal stage, asks whether a creature is ready to change form (`applyGrowth`);
  9. on entering a tile, lets scripts react and takes a warp if one is there;
  10. interacts with what `target(state)` names, if asked;
  11. runs scripts, lets challengers notice the player, advances the clock;
  12. begins the battle an encounter or a script asked for.
- **Tile steps from above, free movement on the ground.** Positions are continuous in every view. `src/sim/walk.ts` turns top-down axes into a walk to the next tile centre, and a player left off a centre (after a ground view, a load or a teleport) first walks to the nearest open centre. All three views produce the same intents. See D-03 in [DECISIONS.md](DECISIONS.md).
- **Target** is `target(state)` in `src/sim/interact.ts`, the one definition of what the player is pointing at: the nearest interactable entity or interactable tile (a beacon, lit or not) along the facing, within `INTERACT_REACH` tiles of its middle and `INTERACT_WIDTH` tiles off the facing line (`src/world/entities.ts`), hidden by any wall or blocking entity in between; when nothing is pointed at, the interactable entity on the player's own tile (an item that does not block, stood on) is the target. The facing is the player's angle in every view and is not snapped, so all three views agree. `interact`, the reticle, the prompt (`src/render/prompt.ts`) and the entity markers all call it; none has its own lookup.
- **Sight** (`src/world/sight.ts`). `visibleTiles` is symmetric shadow casting from a tile: walls are seen but stop the view behind them, and a wall or ledge is measured against the eye's height (`src/world/heights.ts`), so a low fence is seen over and a cliff is not. `eyeVisibleTiles` is the eye-wide set: every tile an eye standing anywhere in the player's tile could see, a superset of `visibleTiles`. Exploration is raised over the eye-wide set, so first person never shows ground that sight has not reached. The chase camera may look at ground sight has not reached, and draws it as its exploration says, but shows an entity only inside the player's tile's set ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)).
- **Deeds** (`src/world/deeds.ts`, `src/sim/deeds.ts`) are the one way exploration rises past the sight cap: a lit beacon, the first capture of a species, a finished task. The radii and amounts are in [REVEAL.md](REVEAL.md).
- **Battles** (`src/sim/battles.ts`). The resolver in `src/rules/battle.ts` is pure and decides every number: a battle is plain data with its seeded generator inside, `choose` takes both sides' actions and returns the next battle and the events that happened. The simulation holds the battle in the state, feeds it the player's choice and the opponent's, and carries the result back to the party. Battles are `wild` or `trainer`. A turn's action is a move, a scramble (when no move has uses left), a switch, a run (wild only), a capture, which the interface calls Attune, or a bag item (`src/rules/battle-items.ts`, listed for the screen by `src/sim/battle-bag.ts`). The opponent's choice comes from `src/rules/opponent.ts` at one of three skills: novice, steady, keen. A captured creature joins the party, or storage when the party is full, and the first capture of a species is a deed (`src/sim/capture.ts`). A battle starts from an encounter in a zone or a script's battle step; its pictures are described under [The views](#the-views).
- **Challengers** (`src/sim/challengers.ts`, `src/sim/challenge-scripts.ts`) are people on a map who notice the player along their facing and battle on sight; their lines and defeat flag are compiled into scripts when the story is built.
- **Rest and recovery** (`src/sim/rest.ts`). The game remembers one rest point, at first the start. A script's `rest` step heals the party and sets the rest point to where the player stands. A lost battle returns the player to the rest point, heals the party and raises `party-recovered`; nothing else is taken away.
- **Story** (`src/sim/flags.ts`, `src/sim/script.ts`) holds flags, counters, the inventory, finished tasks, hidden entities and the running script. A `say` step raises `dialogue-requested` and waits for the intent's `confirm`, so a recording that carries intents carries the script too. The data is in [SCRIPTS.md](SCRIPTS.md).
- **Change of form** (`src/sim/growth.ts`). When a battle is left, when a step makes a tile reach a new reveal stage and when a one-shot deed has been applied, the simulation asks the rule in `src/rules/growth.ts` whether any creature held is ready to become its next form, and if so changes it and raises `creature-changed` ([RULES.md](RULES.md#change-of-form)).
- **Events** are facts the presentation may react to. The step appends them to `state.events`; once per frame the presentation drains them through the bus in `src/sim/events.ts` (`createEventBus`, `on`, `onAll`, `drain`). The types are `view-changed`, `beacon-lit`, `tile-entered`, `region-entered`, `stage-reached`, `encounter`, `entity-interacted`, `dialogue-requested`, `battle-requested`, `battle-started`, `battle-turn`, `battle-ended`, `deed-requested`, `task-completed`, `map-left`, `map-entered`, `party-recovered` and `creature-changed`. `EventHandlers` has one handler for each type, so adding a type breaks every place that handles events as a whole until it is handled. Sound, pulses, the dialogue box and the battle screen hang off events and never reach into the step.
- **Saves and recordings.** `src/sim/save.ts` turns a state into a versioned plain object and back (`SAVE_FORMAT`); `src/sim/worldsave.ts` adds the maps other than the current one. `src/sim/replay.ts` records the project id, the seed and one intent per step, and replays them to a digest, so a change in how the simulation behaves shows as a different digest. The project's `recordings/` hold such files, and `tools/rerecord.mjs` re-stamps them after an intended change.

## The views

A view is `(state, frame, options?) => void`, where a frame is a width, a height and RGBA bytes. There are three, drawn from the one state ([TRIPLE_VIEW.md](TRIPLE_VIEW.md) owns how they fit together and how the player switches). All three:

- sample tile art through `tileColor()` (`src/render/textures.ts`, which uses a drawn atlas through `src/render/atlas.ts` for a kind that has one and procedural textures otherwise), so they cannot disagree about what a tile looks like;
- read each tile's exploration, smoothed between tile centres by `src/render/sample.ts` so mist, saturation and hue fade across a tile edge instead of stepping, call `reveal()`, and colour through `applyReveal()`;
- blend between neighbouring levels of detail (`src/reveal/detail.ts`) instead of snapping, either mixed or, with the tuning's `detail` set to `dither`, by an ordered dither;
- apply the region's colour order and mist tint (`withPalette` in `src/reveal/order.ts`), soft hue borders (`hueAt` in `src/world/regions.ts`), drifting mist (`src/reveal/mist.ts`) and, from the Metallic stage, the view's own highlight (`src/reveal/metal.ts`);
- take presentation options and never change the state: `reducedMotion`, `access` (stage marks and thinner mist, `src/reveal/access.ts`), and on the ground the field of view, with head bob in first person only (`src/render/comfort.ts`);
- are plain CPU code. They are the reference: a faster renderer must produce the same picture within a stated tolerance (D-02). The opt-in WebGL2 drawing of the top-down ground is [GL.md](GL.md)'s.

**Top-down** (`src/render/topdown.ts`) draws sixteen pixels per tile. The camera (`src/render/camera.ts`) follows the player but stops at the map edges, centres a map smaller than the frame on that axis, and keeps its origin on a whole pixel so the world does not shimmer. A window shows the frame at the largest whole-number scale that fits (`fitFrame`). Figures for people and the player come from the atlas's sprites with a facing and a walk frame (`src/render/figures.ts`); maps with heights add a lip and shadow where the ground steps (`src/render/relief.ts`).

**First person** (`src/render/firstperson.ts`) is a grid raycaster, `drawFromEye`, given an `Eye` (`src/render/eye.ts`: a position, a facing and a height); first person gives it the player's own eye. One ray per column finds the wall, and each ground pixel is traced back to the tile it lands on. Walls stand at their height and every low fence on a ray is drawn as a strip over what lies beyond, the farthest first (`src/render/lowwall.ts`). Above the horizon a pixel is sky (the player's region's own, `src/render/atmosphere.ts`) or, over a tile whose kind is `roofed`, ceiling. Entities are boards stood on the ground, drawn far to near and clipped against the walls' per-column depth (`src/render/billboard.ts`); the one function `boardTexel` says what picture a board shows. The heads-up display (`src/render/hud.ts`) adds the held lantern-lens, a reticle, a compass, a corner map and the region's name with its attunement.

**Chase** (`src/render/chase.ts`) is the same raycaster with the eye behind and above the player and the player's own figure drawn in. The camera is a pure function of the player's position and facing (`chaseCamera`), so it has no state and a replay draws what a live game drew. A boom pulls it in toward the player when a wall, a blocking thing or the map's edge lies behind them, and as it comes in the picture becomes first person's.

**Overlays** are drawn onto a finished frame and read the state without changing it: stage-change pulses (`src/render/moments.ts`, with their timing in `src/reveal/moments.ts`), the interaction prompt from above (`src/render/prompt.ts`), the move between views (`src/render/transition.ts`, advanced with presentation time), and the world map (`src/render/worldmap.ts`).

**Parity.** `src/render/visible.ts` says, without drawing anything, what each view should show for a state: `visibleTopDown` lists the tiles whose area meets the frame and the entities on them, `visibleChase` is `visibleFirstPerson` from the chase eye with the entities cut to the sight set, and `visibleFirstPerson` casts the same rays (one per column, camera plane `PLANE`) and lists the wall tile each ends on, the floor tiles the ground pixels land on, and the entities whose board has a column nearer than the wall, each with its reveal stage. It shares no drawing code with the views, so `tests/parity.test.ts` holds the real frames, the sight set, collision, targeting and the digest to it over a thousand seeded random states: the views never disagree about the world.

**Battles** are drawn by the flat battle screen (`src/render/battle.ts`), whose layout is a function of the frame size alone. From above that screen covers the view. In first person the same battle is staged where the player stands (`src/render/battle3d.ts`): both creatures are boards on the ground in front of the camera, the world is drawn behind them, and the plates, message box and menu are the flat screen's own; in chase the camera is the chase camera. Staging reads the state and changes none of it; switching views during a battle changes only the staging (D-04).

## Presentation around the loop

- **Input** (`src/input`). `bindings` holds the key table for each control scheme (top-down, and chase with first person) and the pure lookup from held keys to axes; `keyboard`, `gamepad`, `pointer` (mouse look while the pointer is locked) and `touch` read their devices and `merge` combines them into one intent. `interface` defines seven interface actions (up, down, left, right, accept, back, menu) that every device can make, and `routeUi` sends them to whichever of the battle screen, the pause menu or the dialogue box is open.
- **Interface** (`src/ui`). `dialogue` and `speech` type text into a box, splitting a long page; `menu` is a stack of screens with a cursor, and `screens/` holds the pause menu, party, bag and index; `battle` is the battle screen as a presentation state machine that plays a `battle-turn` event's events back one at a time, and `battle-session` is the glue a page uses; `strings` holds the engine's own words in English and Spanish and looks up a project's translated text by key. Text is translated when it is about to be shown, never in the simulation, so recordings and digests are the same in every language ([PROJECT_FORMAT.md](PROJECT_FORMAT.md), "Text in more than one language").
- **Sound** (`src/audio`). `score` holds cues and music as data and expands them to scheduled notes; `mapping` says which event makes which cue; `reveal` maps the exploration under the player to filter cutoff, voice count and shimmer ([REVEAL.md](REVEAL.md), "Sound"); `engine` plays them on a Web Audio context passed in as a parameter; `hookup` creates the engine on the first key or pointer input, since browsers hold sound until a gesture; `check` renders a cue offline and measures it; `render` renders a tune to samples and a WAV file with no audio context, for checking music in Node and without speakers.
- **Saved games** (`src/runtime/storage.ts`). Four slots per project (`auto`, `1`, `2`, `3`) in browser storage, an autosave every `AUTOSAVE_SECONDS` of play and when the page is hidden, export and import of a slot as text. A save that cannot be read is never overwritten or removed on its own.
- **Settings** (`src/settings/store.ts`, a layer of its own so that the studio page and the exported player can both use it). One store of key bindings, reduced motion, high contrast, stage marks, volume, mute, language and the comfort values. They are presentation only: none enters the state, a save or the digest, except that the turn speed scales the turn in the intent before the step, so a recording made at another speed stores the scaled turns (`scaleTurn` in `src/render/comfort.ts`).

## The studio

The studio is a shell around one open project. `src/app/main.ts` picks the game (`?game=<id>` in the address, else the default of `games/index.json`; an id the index does not list is shown plainly in the main area with the games there are as links, `chooseGame` in `src/app/games.ts`), fills the game picker, creates the project store, loads that game's files, and mounts the shell. The `app` layer also holds the settings panel (the store is the `settings` layer) and the list of page errors with its panel (`diagnostics`).

- **Store** (`src/studio/store.ts`, headless in practice) holds the open project value, its map files and art, its validation problems, a dirty flag and subscribers. `replace(value)` opens a project and is clean; `update(fn)` takes the current value and returns the next, and revalidates. `serialiseProject` and `parseProject` are the file form, and they round-trip. A project that fails validation still opens; its problems are listed in the header, and the playtest shows a message instead of a game.
- **Commands** (`src/studio/commands.ts`). Every editor changes the project through a command, a label and a pair of pure functions `apply` and `revert` aimed at the project, one map file, one art image or one provenance record. The stack groups commands into one undo step, bounds its history and forgets it when another project opens. The shell's Undo and Redo buttons name what they would do.
- **Shell** (`src/studio/shell.ts`): the header (project name, dirty marker, validation count with the list of problems and warnings and their paths, Open, Open folder, Save, Settings, Undo, Redo), the rail, and the host a workshop mounts into. A problem links to the workshop that owns its path (`src/studio/problems.ts`). Open and Save use the File System Access API where the browser has it and a file input and a download link elsewhere (`src/studio/files.ts`); a project folder, with its maps, string tables and art, is read and written by `src/studio/folder.ts` and `src/studio/projectFolder.ts`. The accent colour and header rule come from the open project's region hues (`src/studio/identity.ts`) and are gray until a project names some.
- **Workshops**: each is a `Workshop` (`src/studio/workshop.ts`): `{ id, title, blurb, status, backlog?, mount(host, context) }`, where `mount` returns the function that takes it out again. The context gives a workshop the store, the settings, `fail(error)` for the banner, `keep(key, create)` for state that must outlive switching, and `open(id, focus)` to send the creator to another workshop. The registry is `src/studio/workshops.ts`. To add a workshop, write its file and add it to that list; a planned one is one line, `planned(id, title, blurb, backlogKey)`.

| Workshop | Id | Folder | Edits |
|---|---|---|---|
| Playtest | `playtest` | `src/studio/playtest/` | nothing: it runs the open project |
| Maps | `map` | `src/studio/map/` | map files: tiles, collision, regions, encounter zones, the start |
| Regions and reveal | `palette` | `src/studio/reveal/` | regions (name, hue, colour order, mist tint, sky) and the reveal tuning |
| Creatures | `creatures` | `src/studio/creatures/` | species, and the sprite each is drawn with (the atlas cells of its front and back) |
| Moves | `moves` | `src/studio/moves/` | moves and their effects |
| Dialogue and events | `story` | `src/studio/story/` | flags, tasks, events and entity scripts |
| Encounters | `encounters` | `src/studio/encounters/` | encounter tables |
| Art | `art` | `src/studio/art/` | tile art and its provenance records |
| Sound | `sound` | `src/studio/sound/` | the music of each region, in the project or in a map file |
| Export | `export` | `src/studio/export/` | nothing: it writes the open game's saved folder out through the studio's local server |

Every workshop with a model keeps its edits in a headless `model.ts` and its page in `index.ts`, so tests drive every edit in Node.

- **Playtest** owns the canvas, the loop, input, the reveal inspector, the pause menu, saves and sound, and the `window.__frontier` hooks. Its session is kept, so switching to another workshop detaches its page and leaves the game running (idle, ignoring the keyboard), and switching back shows the same game. When the store holds a new project value, the playtest boots a new game from it and carries the player's place across when it can (`bootCarrying` in `src/studio/playtest/tools.ts`). Its Tools panel (`panel.ts`, with the logic in `tools.ts` and `overlays.ts`) holds overlays, click tools, the time scale, a second view, recording, the Story tool (every flag and counter) and the Battle tool (a wild battle against any species at any level). Tools change the game in ways a recording could not repeat, so they are refused while one is recording. Their use is in [handbook/playtest.md](handbook/playtest.md).
- **Guide and doctor.** `src/studio/doctor.ts` finds, without playing, what a game's player could never reach (a task, an event, a beacon, a map), by growing what can be reached to a fixed point over the maps, the scripts and the flags; the validation panel shows its findings as warnings, the Story workshop draws them on its graph (`src/studio/story/graph.ts`) and `frontier doctor` prints them. `src/studio/guide/` follows the tutorial (all fifteen steps) in a card under the rail, each step with a check that is a plain function of the open project, the doctor and what the workshops have seen (`src/studio/seen.ts`), and an undoable button where no workshop can do the step.
- **Validation** (`src/studio/problems.ts`) lists the project's errors and also warnings that do not stop a game from booting: a move no species starts with or learns, a species with no move of its own hue, a species no one can meet (no encounter table, party, challenger or battle step names it and nothing grows into it), a map no warp reaches, a region no tile belongs to, a tileset no map uses, and touching regions whose hues are too close to tell apart under the common colour-vision deficiencies.
- **Settings.** The store is the `settings` layer, shared with the player. Its panel (`src/app/settingsPanel.ts`) stays in `src/app/` because `studio` may not import `app`; `main.ts` passes the store (as the `StudioSettings` shape in `src/studio/workshop.ts`) and a `mountSettings` function to the shell.

## The player

`src/player/main.ts` is the page an exported game runs. It fetches `./project.json`, the map files it lists, its string tables and its atlas images, boots the project with `bootProject`, and runs the fixed-step loop with the same views as the playtest. It wires keyboard, pointer look, gamepad and touch into one intent, the dialogue box, the battle screen, the view transition and the stage pulses, waits for a first tap or key before it plays and for another after its page was hidden (`src/player/page.ts`), and scales the canvas by whole device pixels to fit the stage. `V` and the number keys switch among the three views. Any failure is shown in the page. Tab or P (or the pad's Start, or the touch Menu button) opens a pause menu with Party, Bag, Index, Journal, Storage, Save, Settings and Resume (`src/player/pause.ts`; the three screens are wired to the rules by `src/runtime/pause-env.ts`, as the playtest's are); Settings holds the view a new game starts in, comfort (field of view, turn speed, head bob, fixed horizon, reduced motion), stage marks, high contrast, the prompt and the ground display, the hints, the key list, the language when the game has more than one, and volume and mute, kept for this game in the browser's storage (`src/settings/store.ts`, `src/ui/screens/settings.ts`, `src/player/settings-env.ts`, `src/player/keys-screen.ts`). The views read them as the playtest's do, and sound follows the first key or click (`src/audio/hookup.ts`). The game is autosaved under the player's own prefix, and the start card offers Continue and New game when a save exists (`src/player/saves.ts`); the first minute's hints are drawn over the picture (`src/ui/notices.ts`); and what the game shows is also said as text into the page's live region (`src/ui/announce.ts`). It carries none of the playtest's tools. Which language and view it starts in is `src/player/language.ts` ([PROJECT_FORMAT.md](PROJECT_FORMAT.md) gives the order). What an export writes is in [EXPORT.md](EXPORT.md).

## Tooling

No build step while working. Node runs `.ts` files by stripping types, so source is erasable TypeScript only (no `enum`, no `namespace`, no constructor parameter properties). The tools are plain Node in `tools/`, described file by file in [../tools/README.md](../tools/README.md), and the tests are organised in [TESTING.md](TESTING.md):

| Tool | Does |
|---|---|
| `serve.mjs` | Serves the repository on `127.0.0.1` (port 5173, or `PORT`, or an argument), strips types on the way out and answers the index of games; also serves an exported game. |
| `build.mjs` | Strips types file by file into `dist/`; nothing is bundled. |
| `check.mjs` | The gate, its independent checks run side by side. A check that cannot run prints `skip`, which is never a pass. Each check is in [CLI.md](CLI.md), "The gate". |
| `ci.mjs` | The gate on a clean export of one commit, refusing any skip. `.githooks/pre-push` runs it for each commit pushed. |
| `boundaries.mjs`, `imports.mjs`, `provenance.mjs`, `schema.mjs`, `doc-links.mjs`, `issues.mjs`, `api-docs.mjs` | The gate's own checks, usable alone: layer rules, provenance records, the generated `docs/project.schema.json`, relative links in the Markdown, the backlog and its GitHub issues. |
| `engine-bundle.mjs` | The engine as one ES module and one `.d.ts` for programs outside the repository ([COMPOSING.md](COMPOSING.md)). |
| `frontier.mjs` | One command line that operates any game folder without a browser ([CLI.md](CLI.md)). |
| `new-game.mjs`, `export.mjs`, `package/`, `press.mjs`, `site.mjs` | Make a game from a skeleton or fork one, write a standalone game, turn it into a desktop folder, press a game out for its own repository, build the public site ([EXPORT.md](EXPORT.md)). |
| `games.mjs`, `game-test.mjs`, `playthrough/` | Where games live and which is the default, the checks `frontier test` runs on a game folder, and the scripted player that plays a whole game from the plan the game supplies. |
| `coverage.mjs` | Which features of the format a game uses. |
| `bake-map.mjs`, `paint-encounters.mjs` | Turn a generated world into a map file, paint encounter zones onto a map. |
| `golden.mjs`, `reveal-golden.mjs`, `rerecord.mjs` | Compare or re-record the golden frames, the reveal table and the stored recording digests. |
| `bench.mjs`, `access-check.mjs` | Time the three views against their budget ([PERFORMANCE.md](PERFORMANCE.md)); check that the stages read without colour and that touching regions' hues differ. |
| `manuscripts/` | Keep the two manuscripts' numbers, figures and PDFs bound to the code ([manuscript/README.md](manuscript/README.md)). |
