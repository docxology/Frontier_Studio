# src/studio

The workshops that edit a project, and what they share: the store that holds the open project, the undo stack, project files and folders, the validation panel and the shell. Eight workshops are live (Playtest, Maps, Regions and reveal, Creatures, Moves, Dialogue and events, Encounters, Art); Export is a planned one-line entry. How to use each is in the [handbook](../../docs/handbook/README.md); the design is in [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md). Layer map: [src/README.md](../README.md).

**Imports:** every layer except `app`. Not headless as a whole; each workshop keeps its logic in a headless `model.ts` and its page code in `index.ts`.

| File | What it holds |
|------|---------------|
| `workshop.ts`, `workshops.ts` | The `Workshop` and `WorkshopContext` types (`store`, `settings`, `fail`, `keep`, `focus`, `open`) and the `WORKSHOPS` list. |
| `planned.ts` | `planned(id, title, blurb, backlogKey)`: the mount every planned workshop shares. |
| `store.ts` | The open project: value, validation problems, dirty flag, map files, string tables, art and provenance, subscribers; `serialiseProject`, `parseProject`. |
| `commands.ts` | Undo and redo: every edit is a command with pure `apply` and `revert`; the stack groups steps, bounds history and clears on opening another project. |
| `shell.ts` | The header (project, dirty marker, validation, Open, Save, Settings), the rail of workshops and the host a workshop mounts into. |
| `problems.ts` | The validation panel: `classify` sends a problem path to its workshop, `warnings` finds what is legal but doubtful (species no one can meet, touching regions whose hues clash, text and interface words a declared language lacks), `renderProblems`, which shows under each row its code and how to fix it ([PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md), "Problem codes") and makes the row a button that opens the workshop at the field the path names. |
| `identity.ts` | The studio's accent colours, taken from the open project's region hues; gray until it has some. |
| `files.ts` | Opening and saving a single `project.json`, with the File System Access API where there is one and a file input and download elsewhere. |
| `folder.ts` | Opening and saving a project as a folder (project, maps, art, string tables); reads and writes only. |
| `projectFolder.ts` | Which files a project folder needs, assembling a project from their texts, and which files a Save writes. Headless. |
| `art/model.ts`, `art/files.ts` | Pixel operations limited to one cell, palettes, atlases and the reveal preview; which art files changed and may be saved. |
| `art/index.ts` | The Art workshop page: draw a 16-pixel cell, assign cells to tile kinds, import or start an atlas, fill in its provenance. |
| `creatures/model.ts`, `creatures/placeholder.ts` | Reading and editing the roster as commands; the placeholder picture grown from a species id. |
| `creatures/index.ts` | The Creatures workshop page: species list, form, derived stats across levels, the hue wheel. |
| `moves/model.ts`, `moves/index.ts` | Move edits as commands and the hue chart's arithmetic; the Moves workshop page. |
| `encounters/model.ts`, `encounters/index.ts` | Table edits as commands, zone coverage, warnings and a seeded walk with the game's own roll; the Encounters workshop page. |
| `map/model.ts`, `map/view.ts` | What each tool does to a map file as commands (and `generateTerrain`, which replaces a map's terrain from a generator as one undo step); zoom, pan and pointer-to-tile arithmetic. |
| `map/draw.ts`, `map/index.ts` | Drawing a map for the editor through the reveal; the Maps workshop page (paint tiles, collision, regions and encounter zones; create, resize and delete maps; fill a map from a seeded generator, with a seed field and a redo; set the start; preview the reveal; playtest at a tile). |
| `reveal/model.ts`, `reveal/index.ts` | Region and tuning edits as commands, the plotted curves, neighbouring-hue warnings; the Regions and reveal workshop page with its scrubber. |
| `story/model.ts`, `story/index.ts` | Flags, tasks, events and entity scripts as commands, the cross-reference index and warnings, the form of every step kind; the Dialogue and events workshop page. |
| `playtest/index.ts` | The Playtest workshop: the canvas, the loop, input, saves and autosave, sound, the reveal inspector and the `window.__frontier` hooks; its session outlives switching workshops. |
| `playtest/panel.ts` | The Tools panel: overlays, click tools, time scale, second view, recording, Story (flags) and Battle. |
| `playtest/tools.ts` | The tools as pure functions: carry a game across an edit, teleport, paint exploration, light beacons, set a flag, start a test battle, check a recording. |
| `playtest/overlays.ts` | Overlays drawn over a finished top-down frame (collision, regions, exploration, sight, entities, encounters); never part of the game. |
| `playtest/pause-env.ts` | Gives the pause menu's party, bag and index screens the rules and the open project: binds the words to `runtime/pause-env.ts`, which the exported player uses too. Every change they make is a `MenuAction` handed to the page, which records it while recording. |
| `playtest/fit.ts`, `playtest/guard.ts` | Whole-pixel canvas size for the stage; one tick of the loop that stops it once on an error instead of every frame. |

## Before you change it

- Every edit is a command on the shared stack (`commands.ts`), so undo covers it; a refused edit yields a sentence saying why, never a throw for a request a person could make. The project value is replaced, never edited in place.
- To add a workshop, write one file exporting a `Workshop` and add it to `workshops.ts`. State that must survive switching goes through `context.keep`.
- When the store holds a new project the playtest boots a new game from it (`bootCarrying`), carrying the running game across when it can.
- Saving from the studio writes canvas-encoded PNGs, which must never be committed over art that a game's own build draws ([AGENTS.md](../../AGENTS.md) names the case).
