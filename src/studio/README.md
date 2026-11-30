# src/studio

The workshops that edit a project, and what they share: the store that holds the open project, the undo stack, project files and folders, the validation panel and the shell. Eleven workshops are live (and the guide, a card in the rail) (Playtest, Maps, Regions and reveal, Creatures, Moves, Dialogue and events, Encounters, Art, Sound, Rules and Look, Export). How to use each is in the [handbook](../../docs/handbook/README.md); the design is in [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md). Layer map: [src/README.md](../README.md).

**Imports:** every layer except `app`. Not headless as a whole; each workshop keeps its logic in a headless `model.ts` and its page code in `index.ts`.

| File | What it holds |
|------|---------------|
| `workshop.ts`, `workshops.ts` | The `Workshop` and `WorkshopContext` types (`store`, `settings`, `fail`, `keep`, `focus`, `open`) and the `WORKSHOPS` list. |
| `local.ts` | Asking the studio's local server (`tools/studio-api.mjs`) from a page: `callStudio`, which reads its answers and says in one sentence (`NO_SERVER`) when a studio has no such server behind it. Headless. |
| `planned.ts` | `planned(id, title, blurb, backlogKey)`: the mount every planned workshop shares. |
| `store.ts` | The open project: value, validation problems, dirty flag, map files, string tables, art and provenance, subscribers; `serialiseProject`, `parseProject`. |
| `commands.ts` | Undo and redo: every edit is a command with pure `apply` and `revert`; the stack groups steps, bounds history and clears on opening another project. |
| `shell.ts` | The header (project, dirty marker, validation, Open, Save, Settings), the rail of workshops and the host a workshop mounts into. |
| `doctor.ts` | The story doctor (F-17): whether a game can be finished, found without playing. It grows to a fixed point what a player could ever reach (walkable tiles, doors and drops, warps, scripts, flags, items, tasks, beacons) and returns an order that lights every beacon and finishes every task, or each task, event, beacon and map that can never happen with the missing item or door named, and a set of the names that cannot happen for the Story graph. `frontier doctor` prints it ([CLI.md](../../docs/CLI.md), "doctor"); `warnings()` adds the findings to the validation panel. Headless. |
| `problems.ts` | The validation panel: `classify` sends a problem path to its workshop, `warnings` finds what is legal but doubtful (species no one can meet, touching regions whose hues clash, text and interface words a declared language lacks), `renderProblems`, which shows under each row its code and how to fix it ([PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md), "Problem codes") and makes the row a button that opens the workshop at the field the path names. |
| `identity.ts` | The studio's accent colours, taken from the open project's region hues; gray until it has some. |
| `files.ts` | Opening and saving a single `project.json`, with the File System Access API where there is one and a file input and download elsewhere. |
| `folder.ts` | Opening and saving a project as a folder (project, maps, art, string tables); reads and writes only. |
| `projectFolder.ts` | Which files a project folder needs, assembling a project from their texts, and which files a Save writes. Headless. |
| `art/model.ts`, `art/files.ts` | Pixel operations limited to one cell, palettes, atlases and the reveal preview; which art files changed and may be saved. |
| `art/index.ts` | The Art workshop page: draw a 16-pixel cell, assign cells to tile kinds, import or start an atlas, fill in its provenance. |
| `creatures/model.ts`, `creatures/placeholder.ts` | Reading and editing the roster as commands; the placeholder picture grown from a species id. |
| `creatures/sprite.ts` | The species' sprite slot: the sprites the atlases hold, choosing one for a species, starting one (room, four cells, the sprite, its first pixels, the provenance note) as commands, and cutting its picture from the open images. |
| `creatures/sprite-editor.ts` | The sprite part of the Creatures page: the choice, a pixel editor for the front and back, two frames each, the four frames side by side and the image's provenance fields. |
| `creatures/index.ts` | The Creatures workshop page: species list, form, derived stats across levels, the hue wheel. |
| `moves/model.ts`, `moves/index.ts` | Move edits as commands and the hue chart's arithmetic; the Moves workshop page. |
| `sound/model.ts`, `sound/index.ts` | A region's music as data: reading it from the project or a map file, every edit as a command the music validator has accepted, notes as text, what the reveal lets a listener hear, the cues and a check without speakers; the Sound workshop page (listen at any exploration, piano roll, cues, WAV render). |
| `rules/model.ts`, `rules/index.ts` | The `rules`, `difficulties` and `presentation` blocks as data: every number with its validated range, every edit made on a copy and checked with the project's own validator before it is run as one command, a reset that removes the key, the contrast warning; the Rules and Look workshop page (sliders, presets, frames, palette with a sample, starting view). |
| `export/model.ts`, `export/index.ts` | What the Export workshop asks the local server and how it shows the answer (check, sizes, groups, credits, write); the Export workshop page. Nothing in it builds a byte of an export. |
| `encounters/model.ts`, `encounters/index.ts` | Table edits as commands, zone coverage, warnings and a seeded walk with the game's own roll; the Encounters workshop page. |
| `map/model.ts`, `map/view.ts` | What each tool does to a map file as commands (the five layers and the two height modes, and `generateTerrain`, which replaces a map's terrain from a generator as one undo step); zoom, pan and pointer-to-tile arithmetic. |
| `map/draw.ts`, `map/index.ts` | Drawing a map for the editor through the reveal; the Maps workshop page (paint tiles, collision, regions, encounter zones, wall heights and ground levels; create, resize and delete maps; fill a map from a seeded generator, with a seed field and a redo; set the start; preview the reveal; playtest at a tile). |
| `reveal/model.ts`, `reveal/index.ts` | Region and tuning edits as commands, the plotted curves, neighbouring-hue warnings; the Regions and reveal workshop page with its scrubber. |
| `story/model.ts`, `story/index.ts` | Flags, tasks, events and entity scripts as commands, the cross-reference index and warnings, the form of every step kind; the Dialogue and events workshop page, with its Editor and Graph views. |
| `story/graph.ts`, `story/graphView.ts` | The story as a graph (S-21): one node for every flag, counter, task and event, and for the items, beacons and entities that set or read them, an edge for each place a name is set or read, columns by distance from a cause, and what the doctor found marked; and the SVG that draws it, each box a button that opens its editor. |
| `guide/steps.ts`, `guide/bigger.ts`, `guide/ship.ts`, `guide/all.ts`, `guide/read.ts`, `guide/index.ts` | The guide (Q-20): the tutorial (steps 1 to 15: part one in `steps.ts`, part two in `bigger.ts`, part three in `ship.ts`, joined in `all.ts`) as steps with a workshop, a control and a check each (plain functions of the open project, its string tables, the doctor, what the Playtest has lit and done and what `seen.ts` holds), a button where no workshop can do the step (the first creature, the warps and the rest sign, a caretaker with an item, a trainer, a second language, the dithered detail), each one undo step, and the card in the rail that shows the step you are on, what is missing and a button to open the workshop. `read.ts` holds what the checks read of a project. The handbook's tutorial holds the same words, held equal by a test. |
| `seen.ts` | What the workshops have seen happen in this page, for the guide: the last recording replayed in the Playtest and the kinds of export written from the Export workshop, kept per store and forgotten when the project changes after an export. |
| `playtest/index.ts` | The Playtest workshop: the canvas, the loop, input, saves and autosave, sound, the reveal inspector and the `window.__frontier` hooks; its session outlives switching workshops. |
| `playtest/panel.ts` | The Tools panel: overlays, click tools, time scale, second view, recording, Story (flags) and Battle. |
| `playtest/tools.ts` | The tools as pure functions: carry a game across an edit, teleport, paint exploration, light beacons, set a flag, start a test battle, check a recording. |
| `playtest/overlays.ts` | Overlays drawn over a finished top-down frame (collision, regions, exploration, sight, entities, encounters; collision and sight also mark ground levels and wall heights); never part of the game. |
| `playtest/pause-env.ts` | Gives the pause menu's party, bag, index and settings screens the rules, the open project and the studio's settings store: binds the words to `runtime/pause-env.ts`, which the exported player uses too. Every change they make is a `MenuAction` handed to the page, which records it while recording; `rebuildPauseMenu` makes the open menu again after a language change. |
| `playtest/fit.ts`, `playtest/guard.ts` | Whole-pixel canvas size for the stage; one tick of the loop that stops it once on an error instead of every frame. |

## Before you change it

- Every edit is a command on the shared stack (`commands.ts`), so undo covers it; a refused edit yields a sentence saying why, never a throw for a request a person could make. The project value is replaced, never edited in place.
- To add a workshop, write one file exporting a `Workshop` and add it to `workshops.ts`. State that must survive switching goes through `context.keep`.
- When the store holds a new project the playtest boots a new game from it (`bootCarrying`), carrying the running game across when it can.
- Saving from the studio writes canvas-encoded PNGs, which must never be committed over art that a game's own build draws ([AGENTS.md](../../AGENTS.md) names the case).
