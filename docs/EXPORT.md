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

## A desktop folder (X-06)

`node tools/package/package.mjs <exportDir> <outDir>` (or `node tools/frontier.mjs package <exportDir> <outDir>`) turns an export into a folder a player can keep and double-click. Export first, then package; the export is read and never changed, and the output folder is emptied, so it must be a different folder.

```
node tools/export.mjs projects/starter out/starter
node tools/package/package.mjs out/starter out/starter-desktop
```

`out/starter-desktop/` holds:

- `game.html`: the whole game in one file. The engine modules, the project, the maps, the string tables and the art are inside it, so it opens from `file://` by double-click, offline. Browsers will not load module files or `fetch` from `file://`, so the packager joins the exported modules into one classic script and answers the player's requests for `project.json`, maps, strings and art from a table inside the page (anything else goes to the real `fetch`). The player's code is the exported code, unchanged.
- `CREDITS.md` and `credits.json`, copied from the export; the page's Credits link points at them, so keep them beside it.
- `play.command` (macOS), `play.sh` (Linux and other Unix), `play.bat` (Windows): each looks for Chrome, Edge, Brave or Chromium already on the machine and opens `game.html` in that browser's app window (no address bar, 960 by 640); with none, it opens the file in the default browser.
- `serve.mjs`: a static server in plain Node, for people who have Node. `node serve.mjs [port]` serves the folder on `127.0.0.1` only and prints the address. A page served from one address keeps the browser's stored data for the game between runs; for a `file://` page that is up to the browser.
- `README.txt`: the same account for the player.

The same bytes come out every time (sorted, no times); `tests/package.test.ts` packages the starter twice and compares, and runs the single file in Node against stand-ins for the browser calls, checking that it boots the starter and draws a frame without reaching for any other file.

### What this is not

It is not an installer, not a signed or notarised application, and has no browser engine inside: it uses the browser a player already has, and the launchers do nothing when none is installed beyond the default-browser fallback. The packager downloads and installs nothing. It does not add a store listing, an icon, an auto-updater or a native menu. The launchers and the app-window flags were written to each system's documented commands but not run on a real Mac, Linux or Windows machine or in a real browser by this change (the tests parse the shell scripts, check the line endings and permissions, and run the bundled game against fakes); try them before you ship. A browser may ask for permission the first time a `.command` or `.sh` file runs, and a downloaded one may need a right-click, Open on macOS. A game that does not fit the bundler's rules (a module that imports itself in a circle, `import.meta`, dynamic `import()`, a default export) is refused with a sentence naming the module, not packaged half-working.

### Wrapping it in an application yourself

A real application means a shell that carries a web view, and choosing one is the creator's decision (Electron, Tauri and similar tools exist; none is a dependency of this repository, and none is endorsed here). The same folder works with any of them, because it is plain web files with no server:

1. Export and package as above.
2. Point the shell's window at `game.html` (a file URL or its "load file" setting), or at the plain export folder's `index.html` if the shell serves its folder over a custom scheme, which also keeps the modules separate.
3. Give the window a size of at least 240 by 160 times a whole number; the page scales the canvas by whole numbers to fit and shows any failure in the page.
4. Ship `CREDITS.md` and `credits.json` beside the page, and carry the engine's and the project's provenance terms into your own licence notice. The shell's own licence terms are yours to read and follow.
5. Let the shell's tooling do the signing and the installer for each system; this repository does neither.
