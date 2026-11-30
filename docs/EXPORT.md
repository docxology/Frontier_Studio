# Exporting a game

This page covers turning a project into a standalone game (`tools/export.mjs`), what the exported game contains and does, the provenance and credits it carries, turning an export into a desktop folder (`tools/package/`), and putting every game on a public static site (`tools/site.mjs`). It does not cover the format of a project ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)), the options of the other tools ([CLI.md](CLI.md)), the rule that every asset is original ([ORIGINALITY.md](ORIGINALITY.md)), or how the exporter is tested ([TESTING.md](TESTING.md)).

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

- `index.html`, from `player.html` at the repository root, with its script pointing at the exported player. Its title is `Game`, and it links to `CREDITS.md`. (The public site below sets the title to the game's name and links to a `credits.html` page instead.)
- Only the engine modules reachable from `src/player/main.ts`, found by following imports of the type-stripped code, written as `.js` under `src/` with their `.ts` imports rewritten. Nothing from `src/studio` or `src/app` can be reached, because the `player` layer may not import them (`tools/boundaries.mjs`). An import of a package, or of a file without the `.ts` ending, stops the export.
- `project.json`, copied byte for byte. The player migrates an older format when it boots.
- The folders of the project that the game needs, each with every file in it, including its `PROVENANCE.json`:
  - `maps/`;
  - `art/`, when a tileset names an atlas image;
  - `strings/`, when the project has a `languages` entry: one table per other language;
  - any other top-level folder of the project that `project.json` names in a string, for example `music/` for `"music/theme.ogg"`, when the folder exists.
- `CREDITS.md` and `credits.json` (see "Provenance and credits").
- `LICENSE` and `NOTICE`, copied byte for byte from the repository root. The engine modules the export carries are under the Apache License 2.0 (D-01 in [DECISIONS.md](DECISIONS.md)), which asks that the licence and the notice travel with what is passed on; an export is refused when either file is missing from the repository.

Recordings stay behind, as does any file of the project that nothing names. Nothing records a time and the walks are sorted, so two exports of the same project are byte for byte identical.

## What the exported game does

The player fetches `./project.json`, the maps it lists, the string tables of its other languages and the atlas images its tilesets name, boots the project with `bootProject` (so a project with a problem shows it in the page instead of running), and runs the fixed-step loop. All three views play as in the studio's Playtest ([the handbook](handbook/playtest.md)), with the same battles, dialogue, moments at a change of stage and move between views. Keyboard, pointer look, gamepad and touch are merged into one intent; `V` (or the pad's toggle button, or the Switch view button on touch) steps through the three views, top-down, chase and first person, and `1`, `2` and `3` choose one directly ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)). The browser's reduced-motion preference is honoured. Any failure is shown in the page.

The language the game starts in is chosen in the order [PROJECT_FORMAT.md](PROJECT_FORMAT.md), "Text in more than one language", gives (`?lang=<code>` in the address first; `chooseStart` in `src/player/language.ts`). The view a new game starts in is `?view=topdown|chase|firstperson` in the address, else the game's own Settings, else the studio's saved view when the page shares its origin, else from above.

The page is made to be played from a phone by link alone. It forbids zoom and page scrolling (`viewport` with `user-scalable=no`, `touch-action: none`, `overscroll-behavior: none`), so a drag is the game's and never the page's. The canvas is scaled by a whole number of device pixels per game pixel to fit the room below any strip the hosting page keeps (`--bar` in `player.html`), so a phone with three device pixels to the CSS pixel is filled as far as its screen allows and every game pixel stays square. On a touch screen the touch controls are there from the first frame ([the input layer](../src/input/README.md)): the whole stage is the touch surface, the left half is the walking stick, the right half is look on the ground, and the OK, Back, Menu and Switch view buttons are page elements over the canvas. A tap never asks for pointer lock; a mouse click on a ground view does.

The game waits for a first tap or key: a card over the first picture says "Tap or press any key to start" (in the game's language), and nothing moves until then, so the first gesture is never lost to a browser that wants one before it will lock the pointer. A page that was hidden (another tab, a locked phone) stands still the same way, with the card asking for a tap or a key to continue. The decisions are in `src/player/page.ts`, which runs in Node.

The player is smaller than the studio's Playtest. It has no heads-up display, no party, bag or index screens and no saved games or autosave: those belong to the Playtest. It does have settings.

Tab or P (or a pad's Start button, or the touch Menu button) opens a pause menu with **Settings** and **Resume**. Settings holds the **view at start**, **comfort** (field of view, turn speed, head bob, fixed horizon, reduced motion), **stage marks**, the **language** (when the project has more than one) and **volume** and **mute**. A row changes with left and right, or confirm; the change shows at once and is kept in the browser's storage under a key of its own for each game (`playerSettingsKey` in `src/settings/store.ts`), so two games on one origin do not share them and the studio's settings are not touched. Sound is made on the first key or click and follows the volume and mute. If the browser will not keep settings, the screen says so and the choices last until the page is closed.

## Provenance and credits

Every folder of assets a game ships, other than `maps/`, needs its own `PROVENANCE.json`: `{ "files": { "<file>": { "origin", "author", "terms" } } }`. A folder counts as assets when it holds a file that is not JSON (`art/` with its PNG; a `music/` folder with a sound), and then every file in it needs a record. The engine's own `assets/` folder is held to the same rule.

When a record is missing or unreadable, a file has no record, a record has no `origin`, `author` or `terms` or leaves one empty, or a record names a file that is not there, the export exits 1, prints one problem per line on stderr and writes nothing, leaving the output folder as it was. See [ORIGINALITY.md](ORIGINALITY.md).

`CREDITS.md` and `credits.json` are written from those records and nothing else: the game's name, each shipped asset folder with every file's origin, author and terms, a section for the engine's bundled assets (the font), and the licence: `credits.json` holds `licence` (`name`, `identifier` and the `files` that carry its text and notice), and `CREDITS.md` ends with a Licence section that names it and says which files are covered. The name is `LICENCE` in `tools/export.mjs`. Both are sorted and hold no time. The terms of the game's own assets are the ones its records state; a record in this repository whose terms are the repository's names the licence (`Apache License 2.0`) rather than "the repository", so it reads the same once the game is copied elsewhere.

## The gate

`node tools/check.mjs` exports every game under `games/` and every skeleton under `templates/` twice into temporary folders and fails when:

- a file from `src/studio` or `src/app` is present;
- an emitted module imports a `.ts` file, or a module that was not emitted;
- the export has no `CREDITS.md` or `credits.json`, `credits.json` leaves out a shipped asset, or it leaves out the engine font;
- the export has no `LICENSE` or `NOTICE`, either differs from the repository's, or `credits.json` or `CREDITS.md` does not name the licence;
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
- `CREDITS.md`, `credits.json`, `LICENSE` and `NOTICE`, copied from the export (an export made before the licence travelled with it has no `LICENSE` or `NOTICE`, and the repository's are written then; with neither, the folder is refused before anything is written). The page's Credits link points at the credits, so keep all four beside it; the licence text is not inside `game.html`.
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
4. Ship `CREDITS.md`, `credits.json`, `LICENSE` and `NOTICE` beside the page, and carry the engine's and the project's provenance terms into your own licence notice. The shell's own licence terms are yours to read and follow.
5. Let the shell's tooling do the signing and the installer for each system; this repository does neither.

## A public site

```text
node tools/frontier.mjs site [outDir]                   default dist/site
node tools/frontier.mjs site --check
node tools/frontier.mjs site --branch-tree <dir>
```

`node tools/site.mjs` is the same command. It builds the whole workshop as plain static files that any web host serves, so that people can play from a link with nothing to install:

- `index.html`: a landing page. It says what Frontier Studio is, lists every game under `games/` with its name, a paragraph (the first paragraph of the game's `README.md`, without the sentences that point elsewhere in it), a picture, a Play button and what it shows (its maps, regions, creatures, languages and how many features of the project format it uses, all read from the game's own folder), and says how to play: the keys are read from the engine's own tables, and touch and gamepad are described. It links to the studio, to the source repository (`--repo <url>`, default the `repository` field of `package.json`, else the `origin` remote with any credentials removed, else no link; `--repo none` omits it) and to the two manuscripts' PDFs when they have been rendered. It is plain HTML with inline CSS, no script, no font and no outside request, in light and dark, on a phone, with the reveal as its motif: the pictures run from the gray, coarse unexplored view to the explored one in colour.
- `games/<id>/`: each game's export ([above](#exporting)), with its `LICENSE`, `NOTICE`, `CREDITS.md`, `credits.json` and a `credits.html` that shows the same credits in a browser. A strip above the game, outside the area the game is fitted to, links back to all games.
- `engine/`: `frontier-engine.js` and `frontier-engine.d.ts`, the engine as one ES module and its types, beside the studio, for a program that imports it ([COMPOSING.md](COMPOSING.md), "One file for programs outside the repository"). Only with the studio.
- `studio/`: the static build of the studio ([CLI.md](CLI.md), "build"), with its own copy of `games/` (without a game's own `checks.mjs` and `playthrough.mjs`, which are tools and belong on no site), so the game picker works from the site and the studio opens on the default game of `studio.json`.
- `pictures/`, `about.html` (the licence in a paragraph: Apache 2.0, forks including proprietary ones welcome), `LICENSE`, `NOTICE`, `manuscripts/` when the PDFs exist, `.nojekyll`, and `.frontier-site.json`, the marker that says a folder is a site this tool built.

Every link and every address the pages fetch is relative, so the site works from the root of a host and from a sub-path such as `https://<user>.github.io/<repository>/`. Two builds are byte for byte the same. The picture of each game is the real top-down view, drawn from the start with every place explored and with none.

The tool empties its output folder first, so it refuses a folder that is not empty and is not a previous site build (it has no marker), and a folder that is, holds or lies inside the repository or any of its tracked folders (found with `git ls-files`, or without git as every top-level folder but `dist` and `out`); nothing is touched when it refuses.

`--check` builds the site twice into temporary folders and fails (exit 1, one sentence per problem) when the two differ, when a link, an import or a literal `fetch` in any HTML or JavaScript file does not resolve inside the folder or is absolute or external, when a stylesheet loads anything, when a script reaches for the network (`XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`), when the studio's index of games names a game it does not hold, or when a game's entry page does not boot. Booting runs the player's own code in Node against stand-ins for the browser at a sub-path address (`tests/support/player-page.ts`, the approach `tests/package.test.ts` takes with the desktop folder): every address it fetches is recorded and must stay inside the folder, it must draw a first frame behind the "tap to start" card, and it must draw again after the start. On success it prints the number of files and the total size. The studio's own page code is not run, only its data checked, and no real browser is involved. `tests/site.test.ts` builds one game and checks the same properties, and that the landing page lists every game; the gate runs it with the other tests, and nothing slow is added to the gate.

### Publishing

This tool never contacts GitHub and publishes nothing. `--branch-tree <dir>` builds the site into `<dir>` as it should appear at the root of a `gh-pages` branch and prints the commands a person would run from a new temporary clone: clone with `--no-checkout`, switch to `gh-pages` (made as an orphan branch the first time), remove what the branch held, copy the folder in, `git add --all`, one commit, and an ordinary push of that branch. Each publish is one more commit on the branch, so nothing is forced; your working copy is never touched. Then, in the repository's Settings, Pages, set Build and deployment to "Deploy from a branch", with the branch `gh-pages` and the folder `/ (root)`. The site is at `https://<user>.github.io/<repository>/` a minute later.

**The site is public even when the repository is private.** A Pages site is readable by anyone who has its address, whatever the visibility of the repository that publishes it, unless the owner's plan offers access control for Pages. Whether a private repository can publish Pages at all depends on the owner's plan. The pages carry the game files, the credits and the licence, so check them before you publish, and note that the manuscripts' PDFs and a source link (a private repository answers "not found" to visitors) are part of what goes out. This repository's own site is published this way, at <https://docxology.github.io/Frontier_Studio/>. A browser that opens a page while a publish is still spreading may miss a file; the player says so and a reload cures it.
