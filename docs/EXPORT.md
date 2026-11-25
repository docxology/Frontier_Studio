# Exporting a game

This page covers turning a project into a standalone game (`tools/export.mjs`), what the exported game contains and does, the provenance and credits it carries, and turning an export into a desktop folder (`tools/package/`). It does not cover the format of a project ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)), the options of the other tools ([CLI.md](CLI.md)), the rule that every asset is original ([ORIGINALITY.md](ORIGINALITY.md)), or how the exporter is tested ([TESTING.md](TESTING.md)).

The studio has an Export workshop, but it is a placeholder: it names the backlog entry that will build it and edits nothing. Exporting is done from the command line.

## Exporting

```text
node tools/export.mjs <game> <outDir>
npm run export -- <game> <outDir>
node tools/frontier.mjs export <game> [outDir]
```

The output is plain files any web server can host, with no studio. The tool empties `<outDir>` before it writes, so never name a folder that holds anything else. On success it prints `exported N files into <outDir>`. With a missing argument it prints its usage line and exits 1; with a name that is neither a game id nor a folder holding a `project.json` it exits 1 with an error that says so and lists the games there are. `<game>` is an id (`starter` means `games/starter`) or a folder; `frontier export` without `outDir` writes `out/<id>`.

To play an export, point a static server at the output folder and open its address. `node tools/serve.mjs` serves the repository (the studio), not an export folder; `node tools/frontier.mjs serve <game>` exports the game into a temporary folder and serves that on a local port. To open an export without a server, package it (below).

## What is written

- `index.html`, from `player.html` at the repository root, with its script pointing at the exported player. Its title is `Game`, and it links to `CREDITS.md`.
- Only the engine modules reachable from `src/player/main.ts`, found by following imports of the type-stripped code, written as `.js` under `src/` with their `.ts` imports rewritten. Nothing from `src/studio` or `src/app` can be reached, because the `player` layer may not import them (`tools/boundaries.mjs`). An import of a package, or of a file without the `.ts` ending, stops the export.
- `project.json`, copied byte for byte. The player migrates an older format when it boots.
- The folders of the project that the game needs, each with every file in it, including its `PROVENANCE.json`:
  - `maps/`;
  - `art/`, when a tileset names an atlas image;
  - `strings/`, when the project has a `languages` entry: one table per other language;
  - any other top-level folder of the project that `project.json` names in a string, for example `music/` for `"music/theme.ogg"`, when the folder exists.
- `CREDITS.md` and `credits.json` (see "Provenance and credits").

Recordings stay behind, as does any file of the project that nothing names. Nothing records a time and the walks are sorted, so two exports of the same project are byte for byte identical.

## What the exported game does

The player fetches `./project.json`, the maps it lists, the string tables of its other languages and the atlas images its tilesets name, boots the project with `bootProject` (so a project with a problem shows it in the page instead of running), and runs the fixed-step loop. Both views play as in the studio's Playtest ([the handbook](handbook/playtest.md)), with the same battles, dialogue, moments at a change of stage and move between views. Keyboard, pointer look and gamepad are merged into one intent; `V` switches views; the canvas is scaled by whole numbers to fit the window. The browser's reduced-motion preference is honoured. Any failure is shown in the page.

The language is chosen in this order, the first that the project offers: `?lang=<code>` in the page address (remembered for the next visit), a language remembered from an earlier visit (the player's own choice, else the `language` of the studio's saved settings when the page shares its origin), the browser's preferred languages in order (`es-MX` matches `es`), and the project's default. The rules are in [PROJECT_FORMAT.md](PROJECT_FORMAT.md), "Text in more than one language".

The player is smaller than the studio's Playtest. It has no sound, no touch controls, no settings, no comfort settings, no stage marks, no pause menu and no saved games or autosave: those belong to the Playtest.

## Provenance and credits

Every folder of assets a game ships, other than `maps/`, needs its own `PROVENANCE.json`: `{ "files": { "<file>": { "origin", "author", "terms" } } }`. A folder counts as assets when it holds a file that is not JSON (`art/` with its PNG; a `music/` folder with a sound), and then every file in it needs a record. The engine's own `assets/` folder is held to the same rule.

When a record is missing or unreadable, a file has no record, a record has no `origin`, `author` or `terms` or leaves one empty, or a record names a file that is not there, the export exits 1, prints one problem per line on stderr and writes nothing, leaving the output folder as it was. See [ORIGINALITY.md](ORIGINALITY.md).

`CREDITS.md` and `credits.json` are written from those records and nothing else: the game's name, each shipped asset folder with every file's origin, author and terms, and a section for the engine's bundled assets (the font). Both are sorted and hold no time.

## The gate

`node tools/check.mjs` exports every game under `games/` and every skeleton under `templates/` twice into temporary folders and fails when:

- a file from `src/studio` or `src/app` is present;
- an emitted module imports a `.ts` file, or a module that was not emitted;
- the export has no `CREDITS.md` or `credits.json`, `credits.json` leaves out a shipped asset, or it leaves out the engine font;
- the two exports differ in a file or in the list of files.

The tests in `tests/export.test.ts` also boot an exported project from the exported files. [TESTING.md](TESTING.md) lists them.

## A desktop folder

```text
node tools/export.mjs <id> out/<id>
node tools/package/package.mjs out/<id> out/<id>-desktop
```

`node tools/package/package.mjs <exportDir> <outDir>` turns an export into a folder a player can keep and double-click. Export first, then package; `node tools/frontier.mjs package <game> [outDir]` does both, exporting into a temporary folder. The export is read and never changed. The output folder is emptied, so it must be a different folder, and neither folder may lie inside the other. On success it prints `packaged N files into <outDir> (open game.html)`. Without both arguments it prints its usage line; with an export folder that is not a folder it says so; every other refusal is one or more sentences on stderr and exit 1, with nothing written.

The output folder holds:

- `game.html`: the whole game in one file. The engine modules, the project, the maps, the string tables and the art are inside it, so it opens from `file://` by double-click, offline. Browsers will not load module files or `fetch` from `file://`, so the packager joins the exported modules into one classic script and answers the player's requests for `project.json`, maps, strings and art from a table inside the page (anything else goes to the real `fetch`). The player's code is the exported code, unchanged. The page's title is the game's name.
- `CREDITS.md` and `credits.json`, copied from the export. The page's Credits link points at them, so keep them beside it.
- `play.command` (macOS), `play.sh` (Linux and other Unix) and `play.bat` (Windows): each looks for a browser already on the machine (`play.command` and `play.sh`: Chrome, Chromium, Edge or Brave; `play.bat`: Edge or Chrome) and opens `game.html` in that browser's app window, with no address bar, 960 by 640. With none found it opens the file in the default browser; `play.sh` with no browser and no `xdg-open` says so and exits 1.
- `serve.mjs`: a static server in plain Node, for people who have Node. `node serve.mjs [port]` serves the folder on `127.0.0.1` only (default port 8080; 0 picks a free one), serves only files beside it, answers only GET and HEAD, and prints the address. A page served from one address keeps the browser's stored data between runs; for a `file://` page that is up to the browser.
- `README.txt`: the same account for the player.

The same bytes come out every time (sorted, no times).

A game the bundler cannot handle is refused with a sentence naming the module: a module that imports itself in a circle, a default import or export, `import.meta`, dynamic `import()`, or an import or export in a form the bundler does not read. `tests/package.test.ts` packages the starter and runs the result.

### What this is not

It is not an installer, not a signed or notarised application, and has no browser engine inside: it uses the browser a player already has. The packager downloads and installs nothing, and adds no store listing, icon, auto-updater or native menu. The tests parse the launchers, check their line endings and permissions, and run the bundled game in Node against stand-ins for the browser calls, but the launchers and the app-window flags have not been run on a real Mac, Linux or Windows machine, and the packaged page has not been run in a real browser; try them before you ship. A browser may ask for permission the first time a `.command` or `.sh` file runs, and a downloaded one may need a right-click, Open on macOS.

### Wrapping it in an application yourself

A real application means a shell that carries a web view, and choosing one is the creator's decision (Electron, Tauri and similar tools exist; none is a dependency of this repository, and none is endorsed here). The same folder works with any of them, because it is plain web files with no server:

1. Export and package as above.
2. Point the shell's window at `game.html` (a file URL or its "load file" setting), or at the plain export folder's `index.html` if the shell serves its folder over a custom scheme, which also keeps the modules separate.
3. Give the window a size of at least 240 by 160 times a whole number; the page scales the canvas by whole numbers to fit and shows any failure in the page.
4. Ship `CREDITS.md` and `credits.json` beside the page, and carry the engine's and the project's provenance terms into your own licence notice. The shell's own licence terms are yours to read and follow.
5. Let the shell's tooling do the signing and the installer for each system; this repository does neither.
