# Exporting a game

This page covers turning a project into a standalone game (`tools/export.mjs`), what the exported game contains and does, the provenance and credits it carries, turning an export into a desktop folder (`tools/package/`), and putting every game on a public static site (`tools/site.mjs`). It does not cover the format of a project ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)), the options of the other tools ([CLI.md](CLI.md)), the rule that every asset is original ([ORIGINALITY.md](ORIGINALITY.md)), or how the exporter is tested ([TESTING.md](TESTING.md)).

The studio's Export workshop does the same from the page: it checks the saved game, shows what an export holds and weighs and the credits it will write, and writes a standalone game, a desktop folder or a site, by calling the commands below through the studio's local server ("The studio's Export workshop", below). Exporting is also done from the command line.

## Exporting

```text
node tools/export.mjs <game> <outDir>
npm run export -- <game> <outDir>
node tools/frontier.mjs export <game> [outDir]
```

The output is plain files any web server can host, with no studio. The tool empties `<outDir>` before it writes, so never name a folder that holds anything else. On success it prints `exported N files into <outDir>`. With a missing argument it prints its usage line and exits 1; with a name that is neither a game id nor a folder holding a `project.json` it exits 1 with an error that says so and lists the games there are. `<game>` is an id (`starter` means `games/starter`) or a folder; `frontier export` without `outDir` writes `out/<id>`.

To play an export, point a static server at the output folder and open its address. `node tools/serve.mjs` serves the repository (the studio), not an export folder; `node tools/frontier.mjs serve <game>` exports the game into a temporary folder and serves that on a local port. To open an export without a server, package it (below).

## The studio's Export workshop

The workshop ([handbook/export.md](handbook/export.md)) asks the studio's local server for three things, and the server answers with the tools on this page, not with copies of them (`tools/studio-api.mjs`):

- **Check.** `GET /_studio/export/check?game=<id>` validates the game's folder as `frontier validate` does (and holds its string tables to the check the gate runs on every game) and, when it validates and every shipped asset has its record, exports it into a temporary folder and answers with every file and its size, the total and the text of `CREDITS.md` (`creditsMarkdown` of `credits`), so what the creator reads is what is written. A game that does not validate gets the validator's own sentences, the same ones the command line prints, and no export.
- **Write.** `POST /_studio/export/write` with `{ "game": "<id>", "kind": "standalone" | "desktop" | "site" }` writes into the repository's `out/` folder, which is the command line's default: `out/<id>` (`exportGame`, as `frontier export`), `out/<id>-desktop` (`exportGame` into a temporary folder, then `packageGame`, as `frontier package`) and `out/<id>-site` (`buildSite` for this game alone, without the studio, the manuscripts or a link to the source). The folder is emptied first, as the command line empties it. The page names no folder; the server picks it. `tests/studio-api.test.ts` holds that the standalone export and the desktop folder are byte for byte the command line's.
- **Where it listens.** The routes belong to the studio server (`node tools/serve.mjs`, `frontier studio`), which listens on 127.0.0.1 only. A game is named by its id and must be a folder directly under `games/`; a path, a name with a slash or `..`, and a folder elsewhere are refused with the list of games there are. A request from another address, one whose `Host` is not 127.0.0.1 or localhost — a route under `/_studio/` or any static file — one whose `Origin` is another site, and a write that is not JSON are refused. A static copy of the studio (the site build) has no such server, and the workshop says so in the page.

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
- `.frontier-export.json`, the marker that says an earlier export wrote the folder. The tools that empty their output folder before writing — `export.mjs` (`EXPORT_MARKER`), `package/package.mjs` (`PACKAGE_MARKER`), `build.mjs` (`BUILD_MARKER`) and `site.mjs` (`MARKER`, "A public site") — share one guard (`tools/outdir.mjs`): before anything is removed, a folder is refused that is the repository or a folder that holds it, overlaps a tracked folder of the repository, is a file, or is not empty and carries no marker of that tool. A mistyped output folder such as `.` or `..` is refused, prints the reasons and deletes nothing; only an empty folder or one the same tool built is emptied.

Recordings stay behind, as does any file of the project that nothing names. Nothing records a time and the walks are sorted, so two exports of the same project are byte for byte identical.

## What the exported game does

The player fetches `./project.json`, the maps it lists, the string tables of its other languages and the atlas images its tilesets name, boots the project with `bootProject` (so a project with a problem shows it in the page instead of running), and runs the fixed-step loop. All three views play as in the studio's Playtest ([the handbook](handbook/playtest.md)), with the same battles, dialogue, moments at a change of stage and move between views. Keyboard, pointer look, gamepad and touch are merged into one intent; `V` (or the pad's Y button, or the Switch view button on touch) steps through the three views, top-down, chase and first person, and each can be chosen in one gesture on each device ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)): `1`, `2` and `3` on a keyboard; on a pad, Y held with the left bumper (top-down), the right bumper (chase) or the right trigger (first person), the tables being `PAD_VIEW_CHOICE` in `src/input/gamepad.ts`; on touch, a press of Switch view held for `LONG_PRESS_SECONDS` (`src/input/touch.ts`) opens one button for each view, and a finger that slides onto one and lifts, or a tap on one, goes there. Y alone steps once, when it is let go. The browser's reduced-motion preference is honoured. Any failure is shown in the page.

The language the game starts in is chosen in the order [PROJECT_FORMAT.md](PROJECT_FORMAT.md), "Text in more than one language", gives (`?lang=<code>` in the address first; `chooseStart` in `src/player/language.ts`). The view a new game starts in is `?view=topdown|chase|firstperson` in the address, else the game's own Settings, else the studio's saved view when the page shares its origin, else from above.

The page is made to be played from a phone by link alone. It forbids zoom and page scrolling (`viewport` with `user-scalable=no`, `touch-action: none`, `overscroll-behavior: none`), so a drag is the game's and never the page's. The canvas is scaled by a whole number of device pixels per game pixel to fit the room below any strip the hosting page keeps (`--bar` in `player.html`), so a phone with three device pixels to the CSS pixel is filled as far as its screen allows and every game pixel stays square. On a touch screen the touch controls are there from the first frame ([the input layer](../src/input/README.md)): the whole stage is the touch surface, the left half is the walking stick, the right half is look on the ground, and the OK, Back, Menu and Switch view buttons are page elements over the canvas. A tap never asks for pointer lock; a mouse click on a ground view does.

The game waits for a first tap or key: a card over the first picture says "Tap or press any key to start" (in the game's language), and nothing moves until then, so the first gesture is never lost to a browser that wants one before it will lock the pointer. A page that was hidden (another tab, a locked phone) stands still the same way, with the card asking for a tap or a key to continue. The decisions are in `src/player/page.ts`, which runs in Node.

The player carries the Playtest's interface and none of its tools: the same prompt, heads-up display, dialogue, battles, Party, Bag and Index screens (`src/runtime/pause-env.ts` builds the environments both pages hand them), and saved games, but no inspector, overlays or recording.

Tab or P (or a pad's Start button, or the touch Menu button) opens a pause menu with **Party**, **Bag**, **Index**, **Save**, **Settings** and **Resume**; the destinations that have no screen yet (the world map) are left out. The party screen reorders, stores and releases creatures; the bag lists what is held and uses a tonic on a party member outside a battle; the index shows what is known of each species. Each opens with keys, a pad and touch.

**Settings** holds the **view at start**, **comfort** (field of view, turn speed, head bob, fixed horizon, reduced motion), **stage marks**, **high contrast** (thinner mist, and a stronger look for the page's own buttons), **prompt** and **ground display** (the interaction prompt, and the compass, corner map and region name of the chase and first-person views), **GPU ground** (draw the top-down ground with WebGL2; off unless turned on, and the row says why when the CPU view draws it instead, [GL.md](GL.md)), the **hints**, the **keys**, the **language** (when the project has more than one) and **volume** and **mute**. A row changes with left and right, or confirm; the change shows at once and is kept in the browser's storage under a key of its own for each game (`playerSettingsKey` in `src/settings/store.ts`), so two games on one origin do not share them and the studio's settings are not touched. Sound is made on the first key or click and follows the volume and mute. If the browser will not keep settings, the screen says so and the choices last until the page is closed. Which key a prompt or a hint names comes from the device used last: a letter on a keyboard (the first key bound to interact), A on a pad, OK on touch (`src/ui/device.ts`).

**Keys.** The Keys row opens a list of every action with its keys, for walking from above and for walking on the ground. Confirm a row, press the new key, and the game uses it from then on (Escape lets the row go); a reserved key (`RESERVED_KEYS` in `src/input/bindings.ts`) or a key that is another action's only one is refused with a sentence, and Reset puts the usual keys back. The list is changed with a keyboard; a pad's and touch's buttons are fixed.

### Saved games

The game is autosaved to the browser's storage every `AUTOSAVE_SECONDS` of play and when the page is hidden or closed, in the save format of `SAVE_FORMAT` in `src/sim/save.ts` and the slots of `src/runtime/storage.ts`, the same ones the Playtest uses. The player keeps one save, the `auto` slot, under the prefix `SAVE_PREFIX` (`src/player/saves.ts`) and the game's own id, so two games on one origin keep two saves, and the studio's saves of the same game, served from the same origin on a public site, are neither read nor replaced. Nothing is written before the player has chosen on the start card, so a page opened and closed again never replaces a save with a fresh game, and a game with no time played is not saved.

When the browser holds a save of the game, the start card says "Tap or press any key to continue your game" and a **New game** button sits below it. A tap, any key, a pad's A: continue. **New game** (or the N key, or a pad's B) asks once more, saying that it erases the saved game, and erases it only when asked a second time; tapping the card then still continues. A save that cannot be used (a newer format than the page reads, damaged text, a species or move the game no longer has, or a game that has since changed its map) is not a failure of the page: the card says why in a sentence, the save is kept, and a tap on the card asks the New game question. Storage the browser blocks is said once, as a notice, and the game plays on.

The pause menu's **Save** screen has **Save now**, which writes the game at once and says so, and **Clear saved game**, which asks twice, erases the save and leaves autosave off until the next **Save now**, so clearing is not undone thirty seconds later.

### The first minute

At most four hints are shown, each once, when its moment comes (`src/ui/notices.ts`): how to walk (and that standing still wakes the ground), how to switch the view, what to do in front of something that can be used, and the pause menu. A hint is a panel drawn over the picture while play goes on, never a box, so it never stops the menu from opening. It ends when the player does what it says, after at least a moment, or after a limit, and is then remembered in the game's settings (`hintsSeen`); it says what to press in the terms of the device used last, from the keys the player has bound and the buttons the pad and touch controls have. A returning player sees none, and the Settings row **Hints** shows them again.

### For a screen reader

Everything the game says as pixels is also said as text into a live region of the page (`#live` in `player.html`, `role="log"`, `aria-live="polite"`): a script's page, the title, the row under the cursor with its place in the list and its detail for every menu and every battle choice, each line a battle tells, the interaction prompt when something is in front of the player, the hints and the notices. A line is said when it changes, and a menu's own text when it opens, not at every row; the region keeps the last twelve lines. The page's `lang` follows the game's language. The words come from the same strings as the picture (`src/ui/announce.ts`), so they are in English and Spanish with it.

What was checked, and how, in `tests/player-access.test.ts`, which never looks at the canvas: with the picture hidden, the live region alone lets a player read a sign (the prompt, then each page of the sign), choose a battle action (the battle's lines, then the choice and the moves with their numbers, then what the choice did) and change a setting (the row read with its value, changed, read again, and kept); a pad and touch reach the same words; High contrast and the key list work from the Settings screen. What was not checked: no real screen reader, no real browser, and no judgment of how the speech sounds were tried; the live region is a plain element the page writes into, and a person using NVDA, VoiceOver or TalkBack should try it before the game ships. The picture itself has only the stage marks and high contrast for those who cannot tell colors apart ([REVEAL.md](REVEAL.md)).

### How big the player is

The player ships every module reachable from `src/player/main.ts`, so what it carries is counted by exporting. Measured on the starter with `node tools/export.mjs starter <dir>` and adding up the `.js` files under `<dir>/src` (an example, not a limit; the files are type-stripped source, not minified):

| | Before this change | After |
|---|---|---|
| Modules | 126 | 136 |
| Bytes of JavaScript | 803,013 | 916,831 |
| Each file gzipped alone, summed | 253,370 | 286,638 |
| Every file of the export, in bytes | 905,202 | 1,020,359 |

The ten new modules are the heads-up display (`render/hud.js`, 18,745 bytes, already part of the Playtest), saved games (`runtime/storage.js`, `sim/save.js`, `sim/worldsave.js`, `player/saves.js`, about 45,000 bytes together), the pause menu's environments, key list, device words, live text and Save screen (together about 16,500 bytes), and the rest of the growth is in the player's own wiring, the interface words in two languages, and the touch and pad choices. The page `index.html` grows by the live region's and the New game button's markup and styles.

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
node tools/frontier.mjs site [outDir] --url <address>   the address the site will be served at
```

`node tools/site.mjs` is the same command. It builds the whole workshop as plain static files that any web host serves, so that people can play from a link with nothing to install:

- `index.html`: a landing page. It says what Frontier Studio is, lists every game under `games/` with its name, a paragraph (the first paragraph of the game's `README.md`, without the sentences that point elsewhere in it), a picture that moves, a Play button and what it shows (its maps, regions, creatures, languages and how many features of the project format it uses, all read from the game's own folder), and says how to play: the keys are read from the engine's own tables, and touch and gamepad are described. It links to the studio, to the source repository (`--repo <url>`, default the `repository` field of `package.json`, else the `origin` remote with any credentials removed, else no link; `--repo none` omits it) and to the two manuscripts' PDFs when they have been rendered. It is plain HTML with inline CSS, no script, no font and no outside request, in light and dark, on a phone, with the reveal as its motif: the pictures run from the gray, coarse unexplored view to the explored one in colour.
- `games/<id>/`: each game's export ([above](#exporting)), with its `LICENSE`, `NOTICE`, `CREDITS.md`, `credits.json` and a `credits.html` that shows the same credits in a browser. A strip above the game, outside the area the game is fitted to, links back to all games. The folder also holds what lets the game be kept and installed ([below](#installing-and-playing-offline)): `manifest.webmanifest`, `icons/icon-192.png` and `icons/icon-512.png`, and `sw.js`.
- `engine/`: `frontier-engine.js` and `frontier-engine.d.ts`, the engine as one ES module and its types, beside the studio, for a program that imports it ([COMPOSING.md](COMPOSING.md), "One file for programs outside the repository"). Only with the studio.
- `studio/`: the static build of the studio ([CLI.md](CLI.md), "build"), with its own copy of `games/` (without a game's own `checks.mjs` and `playthrough.mjs`, which are tools and belong on no site), so the game picker works from the site and the studio opens on the default game of `studio.json`.
- `pictures/`: for each game its two still pictures, its share picture (600 by 315) and its film, `<id>-film.png`, an animated PNG of the first 1440 steps of the game's own playthrough, drawn from above by `frontier film` ([CLI.md](CLI.md), "film") at 144 by 96 pixels, one frame every 30 steps (about a megabyte). A game with no recording has no film and its card keeps its two stills. The card shows the film in an `img` inside a `picture` whose first `source` is the still picture for `prefers-reduced-motion: reduce`, so a person who asked for less motion sees a picture that does not move.
- `about.html` (the licence in a paragraph: Apache 2.0, forks including proprietary ones welcome), `LICENSE`, `NOTICE`, `manuscripts/` when the PDFs exist, `.nojekyll`, and `.frontier-site.json`, the marker that says a folder is a site this tool built.

Every link and every address the pages fetch is relative, so the site works from the root of a host and from a sub-path such as `https://<user>.github.io/<repository>/`. Two builds are byte for byte the same. The picture of each game is the real top-down view, drawn from the start with every place explored and with none.

The tool empties its output folder first, so it refuses a folder that is not empty and is not a previous site build (it has no marker), and a folder that is, holds or lies inside the repository or any of its tracked folders (found with `git ls-files`, or without git as every top-level folder but `dist` and `out`); nothing is touched when it refuses.

`--check` builds the site twice into temporary folders and fails (exit 1, one sentence per problem) when the two differ, when a game's worker, manifest, icons, share tags or offline list are wrong ("Installing and playing offline"), when a link, an import or a literal `fetch` in any HTML or JavaScript file does not resolve inside the folder or is absolute or external, when a stylesheet loads anything, when a script reaches for the network (`XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`), when the studio's index of games names a game it does not hold, or when a game's entry page does not boot. Booting runs the player's own code in Node against stand-ins for the browser at a sub-path address (`tests/support/player-page.ts`, the approach `tests/package.test.ts` takes with the desktop folder): every address it fetches is recorded and must stay inside the folder, it must draw a first frame behind the "tap to start" card, and it must draw again after the start. On success it prints the number of files and the total size. The studio's own page code is not run, only its data checked, and no real browser is involved. `tests/site.test.ts` builds one game and checks the same properties, and that the landing page lists every game; the gate runs it with the other tests, and nothing slow is added to the gate.

### Installing and playing offline

Each game on the site can be put on a phone's home screen and, after one visit, started with no connection. All of it lives in the game's own folder, so a game is independent of the others and of the landing page.

- **`sw.js`**, a service worker, written last because it lists the other files. It keeps exactly the files the build wrote to the folder (the list is in the file, as `FILES`, with the folder's own address `./` first, which is what the browser asks for when the game is opened) in a cache named `frontier:<id>:<version>`. The version is a digest of those files' names and bytes, so a new build with any file changed is a new version. At install it fetches each file afresh (`cache: 'reload'`) and refuses to keep one that lies outside its folder; a file that does not arrive fails the whole install, and the old version keeps serving. On activating it deletes the caches that begin `frontier:<id>:` and are not its own, and nothing else: another game's caches, and any other site's, are left alone. For a GET inside its folder it answers from its cache (a `?lang=` or `?view=` on the address is ignored when matching) and otherwise asks the network and keeps nothing; anything else (another host, another folder of the site, a request that is not a GET) it does not answer at all. It never writes to the cache except the files it lists, once, at install. It takes over at once (`skipWaiting`, `clients.claim`), so a page opened after an update plays the new version; a page that was already open keeps the code it loaded.
- **`manifest.webmanifest`**: the game's name, a short name, `start_url` `./index.html` and `scope` `./`, `display` `fullscreen` (falling back to `standalone`), black background and theme (as the page's own `theme-color`), and two icons, drawn from the game's own explored picture. **`icons/`** holds them (192 and 512 pixels square).
- **The page** links the manifest and the icon, and registers `./sw.js` with scope `./` once it has loaded, where the browser has service workers (a secure address; on `http://` or `file://` the game plays as before). A failure to register is said in the console and changes nothing else.
- **The tags that show the game when its link is pasted** (`description`, and the Open Graph tags `og:type`, `og:title`, `og:description`, `og:image` with its size and description, and `og:url`, plus `twitter:card`). The picture is `pictures/<id>-share.png`, the top-down view from the start with every place explored, 600 by 315. Link previews fetch `og:image` and `og:url` by absolute address, so those two are absolute when the site's address is known: `--url`, else the project page of a GitHub `--repo` (`https://<owner>.github.io/<repository>/`). With neither the picture is named by a relative path, which a browser accepts and many previewers do not. These tags are never fetched by the page.

`site --check` holds all of it: the file list of each `sw.js` equals the files of the game's folder (so nothing built is missing from the cache and nothing is cached that was not built), its version is the digest of those files, its cache name is the game's own, it contains no address and no `importScripts`; the manifest starts the game inside its folder and its icons exist and are the size they say; the page links and registers them; the share picture exists and every absolute address in the page's tags is under the address the site is built for; and every address the booted game fetches is in the worker's list, which is the Node proof that the game's start needs nothing the worker does not keep. The two builds of the check must still be byte for byte the same. `tests/site-offline.test.ts` runs the worker itself in Node against stand-ins for the Cache API and the network (`tests/support/service-worker.ts`): it keeps exactly the built files, serves each of them with the network off, answers nothing outside the folder, and when a new build is installed beside the old one it replaces the old cache and only the old cache, and keeps the old one when the new one cannot be fetched in full.

What Node cannot show, and a person must check in a real browser on the published address (Chrome's Application panel lists the worker, its cache and the manifest): that Chrome accepts the worker and the manifest and offers to install the game; that, after one visit and with the network turned off (the Network panel's Offline box, or aeroplane mode), the game opens at its address and starts; and the update path: publish a changed build, reload twice, and see in the Application panel that the new worker is activated and the cache named for the old version is gone. Whether a phone's launcher shows the icon as intended, and whether a link previewer shows the share picture, are likewise seen only there.

### Publishing

This tool never contacts GitHub and publishes nothing. `--branch-tree <dir>` builds the site into `<dir>` as it should appear at the root of a `gh-pages` branch and prints the commands a person would run from a new temporary clone: clone with `--no-checkout`, switch to `gh-pages` (made as an orphan branch the first time), remove what the branch held, copy the folder in, `git add --all`, one commit, and an ordinary push of that branch. Each publish is one more commit on the branch, so nothing is forced; your working copy is never touched. Then, in the repository's Settings, Pages, set Build and deployment to "Deploy from a branch", with the branch `gh-pages` and the folder `/ (root)`. The site is at `https://<user>.github.io/<repository>/` a minute later.

**The site is public even when the repository is private.** A Pages site is readable by anyone who has its address, whatever the visibility of the repository that publishes it, unless the owner's plan offers access control for Pages. Whether a private repository can publish Pages at all depends on the owner's plan. The pages carry the game files, the credits and the licence, so check them before you publish, and note that the manuscripts' PDFs and a source link (a private repository answers "not found" to visitors) are part of what goes out. This repository's own site is published this way, at <https://docxology.github.io/Frontier_Studio/>. A browser that opens a page while a publish is still spreading may miss a file; the player says so and a reload cures it.

## A game in its own repository

A game may live in a git repository of its own and be incubated in the studio: the folder `games/<id>/` is then a git submodule. The studio uses it to make and test the game, and the game's own repository (its source, its recordings, its pages) is what a person who only wants to play it, or to fork it without the studio, sees. `frontier press` is how that repository gets something playable. The first game to live this way is `goldilocks`; nothing in the studio is written for it.

### The submodule

Git records the folder in `.gitmodules`, one `path = games/<id>` line for each such game, and not in the studio's tree. A checkout made without the submodule fetched, and the `git archive` that `npm run ci` exports, have an empty `games/<id>/` folder. The studio reads `.gitmodules` itself (`incubatedGameIds` in `tools/games.mjs`; it parses the file and never runs git), so adding the entry is the only change that makes a game incubated, and a folder with no `project.json` is not a game. A game is in one of three states, and the studio treats the first two as tracked or not and the third as absent:

| State | `gameIds()` (the games the gate, the manuscripts, the golden frames, the recordings checks, the static build and the site count) | `presentGameIds()` (the studio's picker, every command) |
|---|---|---|
| No `.gitmodules` entry, files present: an ordinary game | lists it | lists it |
| Entry, files present: the submodule fetched | does not | lists it, marked `incubated` in the index of games the development server answers |
| Entry, empty folder: not fetched | does not | does not; `frontier list` and a command that names it say `git submodule update --init games/<id>` |

So the gate gives the same result with the game fetched and without it: the studio does not test the game, does not count it in the manuscripts' numbers and does not publish it on its site. The game's own checks are `frontier test <id>`, run in the studio with the submodule fetched. Every command (`validate`, `test`, `render`, `serve`, `studio`, `export`, `package`, `press`, `new --from`) works on an incubated game whose files are present. The studio's documents do not link into the folder, and `doc-links.mjs` does not read its Markdown, so the folder's own links are the game's to keep.

### Working on it

Work in the submodule as in any repository: its own branches, commits and pushes. The game's `build/` imports the studio's sources by relative path, so the build, the checks and the playthrough plan run only inside a studio checkout that has the game mounted; after a change that alters how the game plays, regenerate its recordings (`frontier playthrough <id>`) and run `frontier test <id>` before committing in the game's repository. A change to the studio that alters a game's recordings is the studio's to report to the game's owner: the studio's gate does not run it. A new commit of the game is recorded in the studio only when the studio commits the submodule's new pointer.

### Pressing it out

```text
node tools/frontier.mjs press <game> <outDir> [--url <address>] [--studio-commit <sha>]
```

`press` writes what the game's own repository needs to be played without the studio, in one folder laid out to be served from the root of a branch:

- the standalone export (what `frontier export` writes: `index.html`, the engine modules, `project.json`, `maps/`, `art/`, `strings/`, `CREDITS.md`, `credits.json`, `LICENSE` and `NOTICE`), dressed the way the site dresses each game: a worker `sw.js` that keeps the game for offline play, `manifest.webmanifest` and `icons/`, the tags that show the game when its link is pasted, a `share.png`, a `credits.html` (the credits page, with the game's own `CREDITS.md`, if it has one, shown below the asset credits) and `.nojekyll`. There is no strip that links to a site above it. See "Installing and playing offline" above for what each file does; the worker keeps the game's files and leaves out `desktop/` and `press.json`;
- `desktop/`, the folder that opens by double click (what `frontier package` writes);
- `press.json`, the index: the game's id, name and version, the studio commit, the address when `--url` was given, and every other file with its size and its SHA-256 digest.

The version is the line of the game's `VERSION` file (`0.1.0`), or null when it has none; a line that is not a version is refused. The studio commit is `--studio-commit`, else the commit of the studio checkout (`git rev-parse HEAD`), else null (a clean export of a commit has no `.git`). `--url` is the address the folder will be served at, with a closing slash: the page's address and its share picture are then absolute, as link previews need; without it the picture is named by a relative path. Nothing records a time and the walks are sorted, so the same game, version and studio commit press to the same bytes.

The output folder must be empty, or hold a `press.json` (a folder an earlier press wrote): a press replaces the files that index lists and leaves everything else, so a worktree of the pages branch keeps its `.git` and a `CNAME`. A folder that is not empty and holds no `press.json`, one that overlaps the game's folder, the studio or any of its tracked folders, a game with an asset that has no provenance record, and a bad `--url`, `--studio-commit` or version are refused with a sentence and nothing written. Nothing is written until the whole press has succeeded.

### Publishing the pressed folder, and tagging a version

The press never contacts GitHub and publishes nothing. To publish a game's pages, from a checkout of the game's own repository:

1. Make a worktree of its pages branch, **outside the studio tree**: a folder under `games/` is the studio's, and `press` refuses it (and a pressed folder there, holding a `project.json`, would be taken for a game). From the game's folder, with a path beside the studio checkout (`<pages>` below, for example `../goldilocks-pages`; a relative path is read from the folder the command runs in), `git worktree add --orphan -b gh-pages <pages>` (or the equivalent for your git: an orphan branch the first time, `git worktree add <pages> gh-pages` after), or simply an empty folder.
2. Press into that same folder, from the studio checkout that has the game mounted: `node tools/frontier.mjs press <id> <pages> --url https://<owner>.github.io/<repository>/` (use an absolute path for `<pages>` if the two commands run in different folders).
3. In `<pages>`, `git add --all`, one commit, and an ordinary push of the branch. In the repository's Settings, Pages, set Build and deployment to "Deploy from a branch", branch `gh-pages`, folder `/ (root)`. The game plays from `https://<owner>.github.io/<repository>/`, installs on a phone and starts offline after one visit; `desktop/game.html` opens from a downloaded copy with no server.

To release a version: change `VERSION` in the game's repository, commit, tag that commit (`v0.1.0`), press again, and commit the pressed folder on the pages branch. `press.json` then names the version and the studio commit it was made with, so a published page can be matched to both. As for the site, a Pages site is public even when its repository is private; check what the pressed folder holds before publishing it.

`tests/press.test.ts` presses a game into temporary folders and checks the layout, the index, two presses being the same bytes, the pressed root passing the site's link, offline and boot checks (the folder is put at `games/<id>/` of a stand-in site for those checks, without `desktop/` and the index), the desktop folder being `package`'s byte for byte, and each refusal; `tests/games.test.ts` holds the three states of an incubated game with fixture roots (a temporary folder with a fake `.gitmodules`), never real git state.
