# src/content

What a game made in the studio consists of, as plain data, and the checks that say whether it is sound: the project and map formats, scripts, tasks and flags as data, string tables, challengers, warps, and migration of older projects. Nothing here runs a game ([sim](../sim/README.md) does) and nothing reads a file. The formats in prose are [docs/PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md) and [docs/SCRIPTS.md](../../docs/SCRIPTS.md), which own them. Layer map: [src/README.md](../README.md).

**Imports:** `core`, `rules`. Headless.

| File | What it holds |
|------|---------------|
| `project.ts` | The `Project` type and `validateProject`, which reports every problem with a path; `PROJECT_FORMAT`, world, tileset, species, move, encounter and reveal definitions. The optional `rules` block and `difficulties` presets are checked here (`checkRules`), their ranges in `schema.ts`. |
| `schema.ts` | The project format described once as data; `validateProject` and `docs/project.schema.json` both derive from it. A generated world's region carries the optional `music` (shape only; `src/core/music.ts` checks it). |
| `map.ts` | The map file (its regions may carry `music`, checked by `regionMusicProblems`): types, `validateMap`, run-length rows (`encodeRow`, `parseRow`), `decodeMap`, `encodeMap`, `formatMap`, `MAP_FORMAT`. |
| `script.ts` | Flags, tasks and events as data and the check of every script: shape (`checkEntityScript`) and references across the project (`checkStory`), plus the schema fields of project and entity. Staged steps `walk-to`, `fade`, `look-at` and a task's optional `hint`. |
| `challenger.ts` | The `challenger` block of a map entity: its shape (`checkChallenger`) and what it refers to (`checkChallengerRefs`); skills `novice`, `steady`, `keen`. |
| `warps.ts` | The stored shape of a map's `warps` and its check (`checkWarpShapes`). |
| `warp-targets.ts` | The references of warps that need the whole project (`checkWarpTargets`), and `reachableMaps`. |
| `strings.ts` | Text in more than one language: every key a project holds (`stringKeys`), `translate`, `resolveLanguage`, and the checks for missing and stale keys in a table (a table may also hold the engine's interface words, which `checkStrings` lets through, exactly when given the interface key list). |
| `presentation.ts` | A project's optional `presentation`: the frame size of each view, the interface palette and the starting view. `presentationProblems` checks its shape and bounds, `contrastRatio` and `contrastWarnings` say when a palette is hard to read. The names of the views are checked at boot (`src/runtime/boot.ts`), since this layer does not know them. |
| `remedies.ts` | What to do about a problem: `explain` gives every problem and warning a code (`<area>/<rule>`), one sentence on how to fix it and the document heading that describes the thing; `KINDS` enumerates every kind, and `problemCodesMarkdown` writes the tables of [PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md), "Problem codes". |
| `migrate.ts` | Opening an older project: a chain of `STEPS`, one per format version, never changing the original value. |

## Before you change it

- The format changes in `schema.ts` first. Run `node tools/schema.mjs` to rewrite `docs/project.schema.json`; the gate fails when the tracked file is stale. A format change that old projects cannot satisfy needs a migration step and a new `PROJECT_FORMAT`.
- Validation reports every problem, each with a path into the file, so the studio can send the creator to the thing. Do not stop at the first.
- Shapes are checked where a script or block is read; references that need the whole project are checked only by `validateProject`.
- The text written in a project is its default language; other languages are tables that override by key. A new kind of player-visible text needs a key in `core/textkeys.ts` and a line in `stringKeys`.
