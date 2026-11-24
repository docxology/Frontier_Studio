# Exporting a game

`npm run export -- <projectDir> <outDir>` (or `node tools/export.mjs <projectDir> <outDir>`) writes a project as a standalone game: plain files any web server can host, with no studio.

```
node tools/export.mjs projects/starter out/starter
node tools/serve.mjs   # or any static server pointed at out/starter
```

## What is written

- `index.html`, from `player.html` at the repository root.
- Only the engine modules reachable from `src/player/main.ts`, found by following imports of the type-stripped code, written as `.js` under `src/`. Nothing from `src/studio` or `src/app` can be reached, because the `player` layer may not import them (`tools/boundaries.mjs`).
- The project's `project.json`, its `maps/`, and any other top-level project folder that `project.json` names in a string (for example `art/tiles.png`). Recordings stay behind.

The player fetches `./project.json` and the maps it lists, boots the project with `bootProject`, and runs the fixed-step loop. Keyboard, pointer look and gamepad are merged into one intent; `V` switches views; the canvas is scaled by whole numbers to fit the window. Any failure is shown in the page.

- `CREDITS.md` and `credits.json`: the game's name, each shipped asset with its origin, author and terms grouped by folder, and the engine's bundled assets. `index.html` links to `CREDITS.md`.

## Provenance is required

Every non-JSON file in an exported project folder other than `maps/` (today `art/`; a future `music/` or `fonts/` works the same) must have a complete record in that folder's own `PROVENANCE.json`: `{ "files": { "<file>": { "origin", "author", "terms" } } }`. When one does not (a file with no record, a record missing or with an empty `origin`, `author` or `terms`, or a record naming a file that is not there), the export exits non-zero, prints one problem per line on stderr and writes nothing, leaving the output folder as it was. See `docs/ORIGINALITY.md`.

## Deterministic

The walks are sorted and nothing records a time, so two exports of the same project are byte-identical.

## The gate

`node tools/check.mjs` exports the starter twice into temp folders and fails if a file from `src/studio` or `src/app` is present, if an emitted module imports a `.ts` file or a module that was not emitted, if the two exports differ, or if `credits.json` leaves out a shipped asset or the engine font. `tests/export.test.ts` also boots the exported project from the exported files.
