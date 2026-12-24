# The command line

This page covers every program under `tools/`, every npm script, the gate (`tools/check.mjs`), local CI (`tools/ci.mjs`), the pre-push hook and receipts. It says what each takes and what it writes. A game is named to every tool as a folder or an id; what a game folder holds is in [games/README.md](../games/README.md).

It does not cover how the tests are organised or what the golden frames and recordings are ([TESTING.md](TESTING.md)), what an exported game or a desktop folder holds ([EXPORT.md](EXPORT.md)), the layers the gate enforces ([ARCHITECTURE.md](ARCHITECTURE.md)), the project format ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)) or the frame budget the bench measures ([PERFORMANCE.md](PERFORMANCE.md)).

## Conventions

- Every tool needs Node at the version in `.node-version` or newer, and checks it first. With an older Node it prints one sentence naming the requirement and exits 1 before doing anything else. Tools resolve the repository from their own location, so they can be run from any folder.
- Node runs the TypeScript source by stripping types. `npm ci` installs the locked TypeScript compiler, Node type declarations and [PNG encoding tools](TESTING.md#golden-frames). `npm run ci` runs the local gate.
- A tool that finds a problem prints it and exits 1. A tool that succeeds exits 0. The one other code is 2, from `tools/ci.mjs` (see "Local CI") and from the manuscript tools (see "The manuscripts").
- No Node tool has a `--help` option. (`tools/manuscripts/build.py` is Python and has one.) A tool that needs arguments prints its usage line or names the missing option when run without them; one that needs none (`check.mjs`, `golden.mjs`, `build.mjs`, `rerecord.mjs` and others) simply runs, so read its section below before running it bare. Tools that take `--flag value` pairs refuse anything else, naming it.
- A game is a folder under `games/`, and every tool that takes one accepts its id (`starter` means `games/starter`) or the path of any folder that holds a `project.json`. A tool that needs a game and is given none says so and lists the games there are. The only default is `defaultGame` in `studio.json` at the repository root, used by the few tools that act on a game without being told which (`access-check.mjs`, `bake-map.mjs`, `paint-encounters.mjs`, `bench.mjs`) and by the studio page when its address names none.
- Tools that write files name every path they write below. A tool that empties a folder before writing says so; never point one at a folder that holds anything else.

## The npm scripts

| Script | Runs | What it does |
|--------|------|--------------|
| `npm run dev` | `node tools/serve.mjs` | The development server. |
| `npm run build` | `node tools/build.mjs` | The static build of the studio into `dist/`. |
| `npm run export -- <game> <outDir>` | `node tools/export.mjs` | Exports a game as a standalone game. |
| `npm test` | `node --test "tests/*.test.ts"` | Runs every test and nothing else. |
| `npm run typecheck` | `tsc --noEmit` | Type-checks `src/` and `tests/` (the project's `tsconfig.json`). The `tools/` programs are plain JavaScript and are not type-checked. |
| `npm run check` | `node tools/check.mjs` | The gate, on the working copy. |
| `npm run ci` | `node tools/ci.mjs` | The gate on a clean export of a commit. |
| `npm run bench` | `node tools/bench.mjs` | Frame timings. |
| `npm run new -- <template> <id>` | `node tools/new-game.mjs` | Makes a game from a skeleton, or with `--from <game>` as a fork. |
| `npm run frontier -- <command> ...` | `node tools/frontier.mjs` | Operates any game folder without a browser. |
| `npm run backlog` | `node tools/issues.mjs --check` | Parses and checks the backlog. |

## Every tool

| Tool | Purpose | Writes |
|------|---------|--------|
| `frontier.mjs` | Operate a game folder: validate, info, warnings, doctor, test, play, film, playthrough, render, serve, studio, export, package, press, site, engine, build, new, fork, list, coverage. | A PNG with `render`, recordings with `playthrough`, a game with `new`, an export, a package, a pressed game or a site. |
| `film.mjs` | Film a recording: replay it and draw it as it goes into an animated PNG and a strip of stills (`frontier film`), and the cards of the public site. | The files named with `--out` (default `out/film/`). |
| `coverage.mjs` | Report which features of the format a game uses (`frontier coverage`). | Nothing. |
| `new-game.mjs` | Make a game from a skeleton, or fork one. | `games/<id>/`. |
| `games.mjs` | Where games live, the default game, the games kept in repositories of their own (read from `.gitmodules`), the index of games the studio lists. | Nothing. |
| `playthrough/` | The scripted player that plays a whole game from a plan the game supplies. | The game's recordings, with `frontier playthrough`. |
| `export.mjs` | Export a game as a standalone game. | The output folder (emptied first; refused unless it is empty or an earlier export, see [EXPORT.md](EXPORT.md), "What is written"). |
| `package/package.mjs` | Turn an export into a desktop folder. | The output folder (emptied first; refused unless it is empty or an earlier desktop folder). |
| `press.mjs` | Press a game out: everything a game kept in a repository of its own needs to be played without the studio (`frontier press`). | The output folder: only what an earlier press wrote is replaced. |
| `engine-bundle.mjs` | The engine as one ES module and one `.d.ts` (`frontier engine`), and the check of its surface and its stability. | `dist/engine/`, or the folder named. |
| `api-docs.mjs` | Write `docs/API.md` from `src/engine/index.ts`, or with `--check` say whether it is current. | `docs/API.md`. |
| `site.mjs` | The public site: every game, the studio, the licence. | `dist/site/` (emptied first), or the folder named. |
| `build.mjs` | Static build of the studio. | `dist/` (emptied first; refused unless it is empty or an earlier build). |
| `serve.mjs` | The studio's development server, and the server for an exported game. | Nothing; through `studio-api.mjs` the studio writes `out/<id>`, `out/<id>-desktop`, `out/<id>-site` and `games/<id>/` when asked. |
| `studio-api.mjs` | The studio's local routes: the Export workshop and the new-game wizard. | Not run directly; see the server's section. |
| `check.mjs` | The gate: every check, the slow ones in worker processes, with the time of each. `--list` names the checks, `--only <id>...` runs some. | Nothing in the repository. |
| `ci.mjs` | The gate on a clean copy of one commit. | Optionally a receipt, outside the checkout. |
| `golden.mjs` | Compare or re-record the golden frames. | With `--record`: `tests/golden/`. |
| `reveal-golden.mjs` | Compare or re-record the reveal table. | With `--record`: `tests/reveal.golden.json`. |
| `rerecord.mjs` | Re-stamp the digest of every committed recording. | `games/*/recordings/*.json`. |
| `bench.mjs` | Time the three views. | Nothing. |
| `access-check.mjs` | Check that the stages and regions stay distinguishable without colour. | Nothing. |
| `bake-map.mjs` | Run a world generator and write the result as a map file. | One map file. |
| `paint-encounters.mjs` | Paint encounter zones onto a map. | The map file, in place. |
| `schema.mjs` | Write the JSON Schema of the project format. | `docs/project.schema.json`. |
| `issues.mjs` | Check the backlog; create and update GitHub issues from it. | With `--map`: a table file. |
| `doc-links.mjs` | Check that every relative link in the Markdown resolves. | Nothing. |
| `manuscripts/build.py` | Render a manuscript to a PDF through docxology/template, or with `--check` say whether the recorded PDF is current. | The manuscript's `output/` folder. |
| `manuscripts/facts.mjs` | The numbers the manuscripts state, and the check that they state no other; binds a PDF to its sources. | With `--hydrate`, `--stamp`: the folder or record named. |
| `manuscripts/figures.mjs` | Draw the manuscripts' figures with the repository's own code. | The manuscript's `output/figures/`, or `--out`. |
| `manuscripts/measure.mjs` | Time the benchmark and a partly explored scene, and record the result for the manuscripts. | `tools/manuscripts/measurements.json`. |

The modules the tools share are not programs: `imports.mjs` (the tokenizer that reads imports, shared by the layer gate and the export walk), `lib.mjs` (the repository root, `walk`, the Node version check, the toolchain check and the loopback `refusal` of a local server), `outdir.mjs` (the guard that refuses an output folder a tool should not empty, and the markers that say a tool built a folder), `project.mjs` (reading a game folder from disk), `game-test.mjs` (the checks `frontier test` runs), `png.mjs` (PNG reading and writing, one implementation shared with the tests, and the animated PNG a film is written as: `encodeApng`, `decodeApng`), `provenance.mjs` (the provenance record check), `boundaries.mjs` (the layer rules), and the declaration files `project.d.mts`, `games.d.mts` and `png.d.mts`, which let TypeScript tests import them. `tools/package/` also holds `bundle.mjs`, `launchers.mjs` and `serve.template.mjs`, described in [EXPORT.md](EXPORT.md).

## frontier

`tools/frontier.mjs` operates any game folder without a browser, so an agent can author, check and ship a game from a shell: `node tools/frontier.mjs <command> <game> ...` or `npm run frontier -- <command> <game> ...`. `<game>` is an id (`starter`) or a folder. With no command, or only options such as `--help`, it prints `error: usage: frontier <validate|info|warnings|doctor|test|play|film|playthrough|render|list|export|package|site|build|new|fork|serve|studio|coverage> <game> ... [--json]` on stderr (as a JSON problem with `--json`) and exits 1.

Every command takes `--json`: stdout is then one JSON object and nothing else, whose first key is `command` (a failure that stops the command is `{ "ok": false, "problems": [{ "path", "message" }] }`, with no `command` key, and lists all problems found, not just the first). Every problem exits 1. Without `--json` each problem goes to stderr as `error: <path>: <message>`. A problem of the project itself (what `validate`, `warnings` and every command that boots a game report) also carries a `code`, a one-sentence `remedy` and a `doc` (the document and heading that describe the thing), and the text form prints them on the line under it: `    [species/range] Bring the number inside the range the message names. See docs/PROJECT_FORMAT.md#species.` The codes are listed in [PROJECT_FORMAT.md](PROJECT_FORMAT.md), "Problem codes". An option other than the ones named below is an error (`unknown option`), as is an option with no value. The switches that take no value are `--json`, `--check` and `--verbose`.

| Command | What it does |
|---------|--------------|
| `validate <game>` | Reads `project.json`, the map files and string tables it names and the atlas images its tilesets name; migrates it; validates it against the registered generators and the maps; checks the string tables against the project (the interface keys a table holds are checked by `test`, which also checks their `{values}`); runs the reveal tuning check; and binds the art, exactly as booting does. It does not report the studio's warnings. Prints `<game> is a valid project (<id>).`; with `--json` the object also holds `project` (the id), `name`, `format` (the version after migration) and `game` (the id again). |
| `info <game>` | Boots the game, then prints its name, id, format, whether the world is authored or generated, each map with its size, each region with its hue (regions of every listed map, in order), the number of species and moves, and the recordings in the folder. |
| `warnings <game>` | Prints the studio's warnings for the game (a species no one can meet, a region no tile belongs to, the text and interface words a declared language has no translation for), one per line as `<path>: <message>` with its code and remedy under it, or `no warnings`. Exits 0: a warning is not a failure. |
| `doctor <game>` | Whether the game can be finished, found without playing ([the story doctor](#doctor)). Prints an order that lights every beacon and finishes every task, or each task, event, beacon and map that can never be reached and why. Exits 1 when something can never happen. |
| `test <game>` | Runs every check on the folder and exits 1 when one fails (below). |
| `play <game> <recording>` | Replays a recording with `src/sim/replay.ts`; `<recording>` is a file, or a name in the game's `recordings/` (`walk` and `walk.json` both work). Prints the final digest, the stored one, whether they match, and the checkpoint digests. Exits 1 on a mismatch, and on a recording that does not fit the game (another project, another start map or seed, a bad format), listing why. See [TESTING.md](TESTING.md). |
| `film <game> <recording> [--view topdown\|chase\|firstperson] [--from STEP] [--to STEP] [--every STEPS] [--size WxH] [--stills N] [--out file.png]` | Replays a recording and draws the game as it goes: an animated PNG of it and a strip of stills beside it ([film](#film)). |
| `playthrough <game> [--view topdown\|chase\|firstperson] [--check] [--verbose]` | Plays the game's plan, `games/<id>/playthrough.mjs`, with the scripted player of `tools/playthrough/` and writes the recordings the plan lists (or only the one `--view` names). With `--check` it writes nothing and exits 1 when a fresh playthrough differs from the stored file. A game with no plan is refused. One line per recording: steps, game time, battles, the digest, and whether the file is identical to the stored one. |
| `render <game> --view <view> --out file.png` | Boots the game and writes one frame as a PNG (`<view>` is `topdown`, `chase` or `firstperson`), creating the output folder if needed. Options: `--map NAME` (draw that map of the game instead of the start map, with the player on the tile the first warp into it arrives on, else on its spawn tile; an unknown name is refused and the maps are listed), `--x --y --angle` (the player's place, which must lie on the map drawn, and the angle in radians; default the start of the map drawn), `--explore 0..1` (fill the whole exploration field with that value; default 0) or `--explore sight` with `--steps N` (default 600: run that many idle steps, so sight explores around the player), `--time HOURS` (the clock), `--size WxH` (default 240x160 top-down, 160x100 chase and first person, and a registered view's own size for any other). It draws the view alone, with no menu, dialogue, battle, stage marks or overlays. The JSON object holds `view`, `map` (the map drawn), `out` (absolute), `width`, `height`, `bytes`, `player` (`x`, `y`, `angle`) and `explore` (`{ "mode": "fill", "level" }` or `{ "mode": "sight", "steps" }`). |
| `serve <game> [--port N]` | Exports the game into a temporary folder and serves that export on `127.0.0.1` (default port 5174; `0` picks a free one): the page an exported game runs, with nothing of the studio in it. Prints the address and keeps running until stopped, then removes the temporary folder. A port in use is a problem naming it. |
| `studio <game> [--port N]` | Serves the studio, as `serve.mjs` does (default port 5173), and prints the address that opens it on the game: `http://127.0.0.1:<port>/?game=<id>`. It refuses a game that is not a folder directly under `games/`, which the studio could not list; `serve` plays any folder. |
| `export <game> [outDir]` | Exports the game as a standalone game ([EXPORT.md](EXPORT.md)); `outDir` defaults to `out/<id>`, which git ignores. |
| `package <game> [outDir]` | Exports the game into a temporary folder and packages that as a desktop folder; `outDir` defaults to `out/<id>-desktop`. |
| `press <game> <outDir> [--url <address>] [--studio-commit <sha>]` | Everything a game's own repository needs to be played without the studio ([EXPORT.md](EXPORT.md), "A game in its own repository"): the standalone export made installable and playable offline as the site makes each game (worker, manifest, icons, share picture, credits page), laid out to be served from the root of a branch; the desktop folder under `desktop/`; and `press.json`, the index with the game's version (its `VERSION` file) and the studio commit (`--studio-commit`, else read from the studio checkout, else null). `--url` is the address the folder will be served at, with a closing slash, which the page's address and share picture are then named by. `outDir` must be empty, or hold a `press.json` (a folder an earlier press wrote: its files are replaced and anything else, such as `.git`, stays); a folder that overlaps the game or the studio is refused. The same bytes come out every time. Prints the file count, the bytes, the version and the commit. |
| `site [outDir] [--check] [--branch-tree <dir>] [--repo <url>\|none] [--url <address>] [--incubated]` | The public static site ([EXPORT.md](EXPORT.md), "A public site"): builds every game under `games/`, the studio, a landing page and the licence into `outDir` (default `dist/site`, emptied first; refused when it is not empty and not an earlier site build, or overlaps a tracked folder of the repository). `--check` builds twice into temporary folders and verifies the site; `--branch-tree <dir>` builds into `<dir>` as the root of a `gh-pages` branch and prints the commands that publish it. `--repo` is the address the site links to as its source (default the repository's own; `none` leaves the link out). `--url` is the address the site will be served at, with or without the closing slash, which the share tags of each game page name their picture by (default the project page of a GitHub `--repo`, `https://<owner>.github.io/<repository>/`; with neither, the tags name the picture by a relative path). Never contacts GitHub. With `--incubated` the site also carries the incubated games whose files are present ([EXPORT.md](EXPORT.md), "A game in its own repository"); without it, only the games tracked here, which is what the gate checks. |
| `engine [outDir]` | Writes the engine as one file for programs outside the repository: `frontier-engine.js`, an ES module with no dependencies, and `frontier-engine.d.ts`, its types, into `outDir` (default `dist/engine`). The modules reachable from `src/engine/index.ts` are type-stripped and joined, deterministically: two builds are the same bytes. It refuses a source it cannot join (an import cycle, a default export, a dynamic import). Which names are stable is in [COMPOSING.md](COMPOSING.md), and [API.md](API.md) lists them all. |
| `build <game> [--check]` | Runs the game's own build, `games/<id>/build/build.mjs`, when it has one; with `--check` it writes nothing and exits 1 when the files on disk differ from a fresh build. A game without a build is refused. |
| `new <template> <id>`, `new --from <game> <id>`, `fork <game> <id>` | Make `games/<id>/` from a skeleton under `templates/`, or as a fork of a game (below). `--name "Name"` sets the name (default the id), `--languages es,fr` the other languages the game offers, `--hue <degrees>` its signature hue and `--out <folder>` the folder to make it in (default `games/`). `fork` is `new --from`. |
| `list` | One line per game folder under `games/` that holds a `project.json`: id, name, whether it validates, its maps, species and recordings, and a note when it has no README. A game kept in a repository of its own (a git submodule named in `.gitmodules`) says so on its line; one whose folder is empty because the submodule is not fetched is not a game, and a line under the list says how to fetch it. |
| `coverage [game]` | Which features of the format a game uses, or with no game a table of every game against every feature ([coverage](#coverage)). |

### test

`node tools/frontier.mjs test <game>` is the check to run on a game before committing it, and the gate runs it on every game tracked in this repository (a game kept in a repository of its own is not part of the gate: [EXPORT.md](EXPORT.md), "A game in its own repository"). Each check prints `ok` or `FAIL` with its problems below it, then `<id>: N checks, all ok`; the JSON object holds `checks` as a list of `{ name, ok, problems }`. The checks, in order:

| Check | Fails when |
|-------|-----------|
| `project` | `project.json`, a map file or an atlas image cannot be read, or the project does not validate against its maps. |
| `strings` | A listed language has no table, or a table holds a key that matches nothing ([PROJECT_FORMAT.md](PROJECT_FORMAT.md)). |
| `art` | A file under `art/` has no complete record in `art/PROVENANCE.json`, or a record has no file ([ORIGINALITY.md](ORIGINALITY.md)). |
| `recording` | One check per file in `recordings/`: it does not replay, or replays to a digest other than its stored one. A game with no recording says `recordings: none to replay`. |
| `playthrough` | Only for a game with a `playthrough.mjs`: playing the plan again does not give the stored recordings byte for byte. |
| `declared` | One check per entry of the game's own `checks.mjs`, which exports `checks`, a list of `{ name, run() }` where `run` returns a sentence per problem (or a promise of them). |

### film

`node tools/frontier.mjs film <game> <recording>` turns a recording, which replays only in the engine, into pictures a person can watch anywhere (`tools/film.mjs`). It plays the whole recording with the game's own step and the recording's own intents (`src/sim/step.ts`, as `play` does) and draws the game after every `--every`th step: an animated PNG, which a browser, a phone or a chat window shows moving, and a strip of still pictures evenly spaced along it, written beside it as `<name>-strip.png`. `<recording>` is a file, or a name in the game's `recordings/` as for `play`. The frames are the view alone, as `render` draws it (no menu, dialogue or battle screen), with the art the game's tilesets name.

| Option | Meaning |
|--------|---------|
| `--view topdown\|chase\|firstperson` | Draw this view for every frame, whatever view the recording is in. The game is still replayed in its own views; only the drawing changes. Default: the view the game is in at each frame. |
| `--from STEP`, `--to STEP` | Film only these steps of the recording (a step is a sixtieth of a second of game time; default all). The whole recording is still played, so that the film can be refused when it does not end in its stored digest. |
| `--every STEPS` | Steps between frames. Default: enough to make at most 120 frames, and never more often than every 6 steps, which at ten frames a second is real time. |
| `--size WxH` | The size of every frame. Default that of the view the film begins in: 240x160 from above, 160x100 in the chase and first-person views. |
| `--stills N` | How many stills the strip holds (default 6; 0 writes no strip). |
| `--out file.png` | The animated PNG (default `out/film/<game>-<recording>.png`; the folder is made). |

The film plays at ten frames a second. Each frame after the first is stored as the box of pixels that changed since the one before, so still scenes are small; the first frame is an ordinary PNG, which a viewer that cannot animate shows. Nothing is random and nothing reads the clock, so the same game and recording give the same bytes. A recording that does not replay to its stored digest is refused and nothing is written, so a film is only ever of what the recording does. It prints `wrote <file> (<n> frames of <w>x<h>, steps <from> to <to> of <total>, one frame every <n>, <bytes> bytes)` and the strip; with `--json` the object holds `out`, `strip` (null with `--stills 0`), `frames`, `width`, `height`, `bytes`, `every`, `from`, `to`, `total` and `digest`. The public site draws the card of each game from the first 1440 steps of its playthrough this way ([EXPORT.md](EXPORT.md), "A public site").

### doctor

`node tools/frontier.mjs doctor <game>` answers, without playing, whether the game can be finished. It reads the project and its maps (`src/studio/doctor.ts`) and grows what a player could ever reach to a fixed point: the tiles walkable from the start (walls, water, one-way drops and blocking people and doors included), the warps and `warp` steps that carry the player to other maps, the scripts that can run, the flags, counters and items they change, the tasks that can be done and the beacons that can be lit. A blocking entity keeps its tile shut until a reachable `hide` or `move` step takes it away; a challenger sets its flag when it can be walked up to. When every beacon can be lit and every task done it prints `a full order exists` and the order, each line following only from the lines above it; otherwise it names each task, event, beacon and map that can never happen and the missing thing: `The task 'open-the-gate' can never be done: the item 'lock-key' is given only by 'keeper' on 'yard', which can never run: ...`. The doctor reads the player generously, so a thing it reports cannot happen in any play, while a thing it accepts may still need a fight or a puzzle it does not judge: a recording is the proof that a game was won. The same findings are warnings in the studio's validation panel and in `warnings`; the Story workshop marks them in its graph. With `--json` the object holds `ok`, `checked` (false for a generated world), `totals` (beacons, tasks and events, and how many of each can happen), `order` (`{ round, kind, id, label }`), `findings` (`{ kind, id, path, message }`) and `stuck` (the names the story uses for what cannot happen).

### new and fork

`new` copies a skeleton or a game to `<out>/<id>`, which defaults to `games/<id>`. A skeleton is a folder under `templates/`; `--from` takes a game's id or folder. The id is lowercase letters, digits and hyphens. The copy gets the new `id` and `name`, is validated with its map files and string tables, and is written only when it is valid. What belongs to the source game alone is not copied: `recordings/` (a recording's digest is of the game it was made in), `build/`, `playthrough.mjs`, `checks.mjs` and its `README.md`; the copy gets a README written for its own id, stating the commands that operate it. It refuses an existing target, an unknown skeleton (naming the skeletons there are), an unknown game and an invalid id, lists every problem and exits 1. On success it prints `created <dir>`. `node tools/new-game.mjs` takes the same arguments directly, and `frontier new` and `fork` take the same options: `--languages es,fr` lists the other languages the game offers (each gets a string table, copied from the source when it has one and empty otherwise, and a table of a language no longer listed is not copied; an empty list drops the languages) and `--hue <degrees>` sets the signature hue, the hue of the first region of the start map. The studio's new-game wizard asks for the same through the server, so what it makes is what this tool makes. [PROJECT_FORMAT.md](PROJECT_FORMAT.md), "Skeletons and new games", says what the skeletons are for.

### coverage

`node tools/frontier.mjs coverage <game>` reads a game folder and lists every feature of the format, as `used` or `unused`, with how many times the game uses it, what it is, and where the first use is (a file and a place in it, such as `maps/<name>.json#entities[3]` or `project.json#events[2].steps[1]`). The last line says how many of the features the game uses and names the ones it does not. With `--json` the object holds `game`, `total`, `used` (a number), `unused` (the ids) and `features`, a list of `{ id, group, label, count, where }` in the order of the catalog, with `where` at most three places. A game that cannot be read is a problem naming the file, and exit 1; a game that uses few features is not a failure.

`node tools/frontier.mjs coverage` with no game prints a table: a row for every feature, a column for every game under `games/` with the number of times the game uses it (a dot for none), and a last row with how many features each game uses. With `--json` it holds `games`, `total`, `used` (by game), `features` (`id`, `group`, `label`) and `table` (by game, then by feature id, a count).

A feature is named `<group>.<name>`. The list is derived, so it follows the format and cannot go stale: the groups `step`, `trigger` and `condition` take their names from the definitions of the story in `src/content/script.ts` (one feature for every step type, trigger kind and comparison), `item`, `move`, `species` and `reveal` take the kinds, categories, effects, stats, targets, attunement stages and detail modes from the patterns of `src/content/schema.ts`, `challenger` takes the skills of `src/content/challenger.ts`, `region` the order modes of `src/core/palette.ts`, `collision` the modes of `src/content/map.ts` and `deed` the kinds of `DEED_KINDS` in `src/world/deeds.ts`, and `entity` the kinds of `ENTITY_KINDS` in `src/world/entities.ts`, both runtime constants the types are made from. The features that are not an enumeration (heights, warps, a region with a sky or a mist, art with edges and sprites, a growth line of three forms, a language besides the default, and the files a game folder may hold) are listed once in `catalog()` of `tools/coverage.mjs`, each with the check that finds it. Besides the entity kinds there is one more feature, "an entity of a kind of the game's own" (any kind not in the list). `tests/coverage.test.ts` holds that a step type added to the definitions becomes a feature without a change to the tool.

### A session

Commands and the shape of their output, for the starter game; the values come from the games there are.

```text
$ node tools/frontier.mjs validate starter
starter is a valid project (starter).
(exit 0)

$ node tools/frontier.mjs list
<id>  <name>: valid, <n> maps, <n> species, <n> recordings
...one line for every folder under games/
(exit 0)

$ node tools/frontier.mjs info starter
Starter Frontier (starter), format 2, authored world
map <name>: <width>x<height>
region <name>: hue <hue>
<n> species, <n> moves
recordings: playthrough-chase.json, playthrough-firstperson.json, playthrough.json, walk.json
(exit 0)

$ node tools/frontier.mjs test starter
ok project: project.json, its maps and its atlas images read and validate
ok strings: every listed language has a table and no table holds a key that matches nothing
ok art: every file under art/ has a provenance record
ok recording: recordings/walk.json replays to its stored digest
...
starter: 9 checks, all ok
(exit 0)

$ node tools/frontier.mjs render starter --view topdown --explore 1 --out renders/topdown-1.png
wrote renders/topdown-1.png (topdown, 240x160, player at <x>, <y>, angle <a>, explore 1)
(exit 0)

$ node tools/frontier.mjs render starter --view topdown --explore sight --steps 300 --json --out renders/sight.png
{"command":"render","ok":true,"view":"topdown","map":"<the map drawn>","out":"<absolute path>","width":240,"height":160,"bytes":<n>,"player":{"x":<x>,"y":<y>,"angle":<a>},"explore":{"mode":"sight","steps":300}}
(exit 0)

$ node tools/frontier.mjs play starter walk
replay matches: final digest <digest>, stored <digest>, <n> steps
checkpoints: <digest> <digest> ...
(exit 0)

$ node tools/frontier.mjs playthrough starter --check --view firstperson
firstperson: checked recordings/playthrough-firstperson.json: <n> steps, <s> s of game time, <n> battles (<n> won, <n> lost, <n> fled), digest <digest>, identical to the stored file
(exit 0)

$ node tools/frontier.mjs export starter out/starter
exported <n> files into <absolute path>
(exit 0)

$ node tools/frontier.mjs studio starter
the studio, open on starter, at http://127.0.0.1:5173/?game=starter  (Ctrl-C to stop)

$ node tools/frontier.mjs validate starter --json
{"command":"validate","ok":true,"project":"starter","name":"Starter Frontier","format":2,"game":"starter"}
(exit 0)

$ node tools/frontier.mjs validate nowhere --json
{"ok":false,"problems":[{"path":"","message":"'nowhere' is not a game folder or a game id. The games are: <the ids under games/>."}]}
(exit 1)
```

`games/starter/recordings/` also holds three whole games, `playthrough.json` (played from above), `playthrough-chase.json` (from behind) and `playthrough-firstperson.json` (in first person), each from the start to the ending; `play` replays any of them. They are made by `node tools/frontier.mjs playthrough starter` (see [the starter game](handbook/starter-game.md)).

Exploration level 0 is the veiled world and 1 is the world at full colour and sharpness ([REVEAL.md](REVEAL.md)). A render made with the place, exploration and clock of one of the golden scenes is byte for byte that scene's PNG; [TESTING.md](TESTING.md) says which.

## export, package and site

`node tools/export.mjs <game> <outDir>` and `node tools/package/package.mjs <exportDir> <outDir>` are documented in [EXPORT.md](EXPORT.md): what they read, write and refuse. Both empty the output folder first, and print one line on success (`exported N files into <dir>`, `packaged N files into <dir> (open game.html)`). `frontier export` and `frontier package` take a game and make the export themselves. `node tools/frontier.mjs site` is `node tools/site.mjs`: it takes no game, because the site holds all of them. It prints one line, `built N files (X MB) into <dir>: N games`, or with `--check` one line that says what was verified; any problem is a sentence on stderr and exit 1.

## build

`node tools/build.mjs [outDir]` (default `dist/`, which git ignores) empties the folder and writes the studio as plain files any web server can host: every module of `src/` with its types stripped and its `.ts` imports rewritten to `.js`, `index.html` pointing at `src/app/main.js`, a copy of the `games/` folder without the games' own `build/` folders and without any game kept in a repository of its own, and `games/index.json`, the index of games the page lists (written by `tools/games.mjs`, so it names every game tracked in the repository and the default game of `studio.json`). It bundles nothing and prints `built N modules into <dir>`. The gate builds into a temporary folder to check this works.

## serve

`node tools/serve.mjs [port]` serves the repository for development: the studio at `http://127.0.0.1:<port>/`. The port is the argument, else the `PORT` environment variable, else 5173. It listens on 127.0.0.1 only, serves every file under the repository root with `cache-control: no-store`, strips the types of `.ts` files on the way out, answers 404 for a missing file and 403 for a path outside the repository. A request is answered only when its `Host` is a loopback name (`127.0.0.1`, `localhost` or `[::1]`, with the port), and one whose `Origin` is another site is refused, so a page on another site cannot read the checkout through a name that resolves to 127.0.0.1; dot-directories (`.git` and the like) and `node_modules/` are never served (403). It also answers `games/index.json`, which is not a file on disk, with the index of games that `tools/games.mjs` makes from the folders at that moment, so the development server and the static build agree, except that the development server also lists a game kept in a repository of its own when its files are present (marked `incubated` in the index), so the picker can open it. The page opens the game named by `?game=<id>`, or the index's default.

It also answers a few routes under `/_studio/`, which the Export workshop and the new-game wizard call and which are `tools/studio-api.mjs` (the routes, what they accept and what they refuse are in [EXPORT.md](EXPORT.md), "The studio's Export workshop"): `GET /_studio/status`, `GET /_studio/export/check?game=<id>`, `POST /_studio/export/write`, `GET /_studio/new-game/options` and `POST /_studio/new-game`. They name a game by its id under `games/` only, write only into `out/` (exports) and `games/<id>` (a new game), answer only a request from this machine and refuse a write that is not JSON or comes from another site. A new game is made by `new-game.mjs`, so it is the game `frontier new` makes.

The same module serves an exported game for `frontier serve` and the studio for `frontier studio`. It serves the repository, not an export folder, when run directly; to try an export, use `frontier serve <game>`, point any static server at the export folder, or package it ([EXPORT.md](EXPORT.md)).

## The gate

`npm run check` (`node tools/check.mjs`) prints one line per check, `ok <name>`, `FAIL <name>` (with the problems below it, indented) or `skip <name>`, and exits 1 on any `FAIL`. A `skip` is never a pass: the one check that can skip is `types`, when the compiler is not installed (`npm ci`). A change is not done until the gate prints neither `FAIL` nor `skip`. The checks are listed below in the order their lines come out; they do not run in that order.

The checks that do not depend on each other run at the same time: each slow one (`games`, `tests`, `build`, `export`, `types`, `api`) in a worker process of its own, started first, and the quick ones in the main process while they run. The lines still come out in the fixed order below, whichever check finishes first. After the lines the gate prints `time <seconds> <id>` for each check and a `total` line, the wall-clock time of the whole run, which it compares with the budget in [TESTING.md](TESTING.md) (`OVER BUDGET` is a report, not a failure: timing depends on the machine). `node tools/check.mjs --list` prints the id of each check, one per line; `--only <id>...` runs only those, with the same output, for working on one; an unknown id exits 2 and names the checks. `ci.mjs` reads only the `ok`, `FAIL` and `skip` lines, so the timings do not reach a receipt.

| Check | Fails when |
|-------|-----------|
| `toolchain` | `.node-version`, `engines.node` in `package.json` (which must be `>=` the pinned version) and the root entry of `package-lock.json` (its `engines` and its `devDependencies`) disagree. |
| `test index` | A top-level test file has no row in `tests/README.md`, or a row names a test file that is missing. |
| `layers` | A file under `src/` imports from a layer its own layer may not use (the table is `LAYERS` in `tools/boundaries.mjs`, explained in [ARCHITECTURE.md](ARCHITECTURE.md)), imports a package, names a file without the `.ts` ending, has a dynamic `import()` that names no literal file, sits in a folder that is not a layer, or, in a headless layer, mentions a browser global (`document`, `window`, `navigator`, `localStorage`, `requestAnimationFrame` or an `HTML...Element`) outside comments. An import or re-export may be split over lines: the gate and the export walk read imports with one tokenizer, `tools/imports.mjs`, and `tests/layers.test.ts` holds it to what the TypeScript compiler finds in every file and fails a forbidden import split over lines. |
| `assets` | `assets/PROVENANCE.json` is missing, unreadable or has no `files` object, a file under `assets/` has no complete entry in `assets/PROVENANCE.json`, an entry is missing `origin`, `author` or `terms` or leaves one empty, or an entry names a file that is not there. |
| `game art` | The same, for the `art/` folder of every game and skeleton. [ORIGINALITY.md](ORIGINALITY.md) explains the rule. |
| `backlog` | `docs/BACKLOG.md` does not parse or is inconsistent (see `issues.mjs` below). |
| `schema` | `docs/project.schema.json` differs from what `tools/schema.mjs` would write. |
| `strings` | A game or a skeleton that has a `strings/` folder is not a valid project, lists a language with no table, or has a table with a key that matches nothing. |
| `manuscripts` | A manuscript states a number as a typed digit instead of a token, uses a token or a figure that does not exist, leaves a bibliography entry uncited or cites one it lacks, has a bad `config.yaml`, or names an existing commercial game (`facts.mjs --check`, below). |
| `docs` | A relative link in the repository's Markdown points at a file that does not exist (`doc-links.mjs` below). |
| `api` | `docs/API.md` differs from what `tools/api-docs.mjs` writes from `src/engine/index.ts`, an export of the engine is not marked stable or experimental in [COMPOSING.md](COMPOSING.md) (or a name the document lists is no longer exported: a stable export disappeared), the engine bundle (`frontier engine`) does not export exactly the engine's names, its `.d.ts` lacks one, or two builds of it differ. |
| `templates` | A skeleton under `templates/` is not a valid project. |
| `games` | `studio.json` names a default game that is not a folder under `games/`, a game has no `README.md`, or `frontier test` on a game fails (it is run as a child process on each game; the problems are listed under the game's id). |
| `tests` | The test suite (`node --test` on `tests/*.test.ts`) fails, or runs no test. The line reports the counts: `tests: N passed, 0 failed`. [TESTING.md](TESTING.md) says what the tests hold. |
| `build` | The static build lacks `index.html`, `src/app/main.js`, `games/index.json` or the `project.json` of a game, writes an index that differs from what `tools/games.mjs` makes, writes a module that still imports a `.ts` file, or builds no module. |
| `export` | Two exports of a game or skeleton differ, one holds studio or app code, or one has an import that does not resolve; every game under `games/` and every skeleton is checked ([EXPORT.md](EXPORT.md), "The gate"). |
| `types` | `tsc --noEmit` reports an error. |

The gate does not run the bench, the accessibility check or the other tools below that are not named in it; tests cover the golden frames, the reveal table, the tile drawing and the accessibility check.

## Local CI and the pre-push hook

Nothing in this repository runs on hosted runners, and no GitHub Actions workflow is to be added. `npm run ci` (`node tools/ci.mjs`) is the whole gate run on a clean copy of one commit:

```text
node tools/ci.mjs                          check HEAD
node tools/ci.mjs --rev <sha>              check another commit (any revision git can resolve to a commit)
node tools/ci.mjs --receipt-dir <folder>   also write <commit>.json there
```

The clean export uses the exact Node version in that commit's
[`.node-version`](../.node-version). Run CI with that Node, or point
`FRONTIER_NODE_FLOOR` to its executable when launching from a newer Node.
If the executable cannot run or reports a different version, the gate
reports `FAIL Node floor` and exits 1.

It exports the commit's tree with `git archive` into a temporary folder, links this checkout's `node_modules` into it, runs `tools/check.mjs` there, deletes the folder and prints the gate's output followed by one verdict line: `local CI: PASS for <12 hex> (tree <12 hex>): N ok, N failed, N skipped`. Only committed files are in the run, so it says `uncommitted changes were not part of this run` when the working copy holds any, untracked files included. The verdict is `pass` only when the gate exits 0, at least one check is `ok`, none `FAIL` and none `skip`, so a missing compiler fails here. It exits 0 on a pass and 1 otherwise.

With `--receipt-dir`, it also writes `<commit>.json` there and prints its path. The folder must be outside the checkout, so a receipt is never part of what it certifies; inside it, the run happens, the verdict prints, nothing is written and the exit code is 2. A receipt holds:

| Field | Holds |
|-------|-------|
| `repository` | `docxology/Frontier_Studio`. |
| `gate` | What was run: the gate on a clean export of the commit. |
| `commit`, `tree` | The commit and tree hashes. |
| `verdict` | `pass` or `fail`. |
| `exit_status` | The gate's exit code. |
| `checks` | Each check as `{ status, name }`. |
| `node`, `platform` | The verified Node version used for the export, or null if the version check failed, and `<os>-<arch>`. |
| `started`, `finished` | ISO times. |
| `working_tree_dirty_at_run` | Whether the working copy had uncommitted changes. |

`.githooks/pre-push` runs local CI before every push. Enable it once per clone with `git config core.hooksPath .githooks`. For each ref being pushed it runs `node tools/ci.mjs --rev <the ref's new tip>`, skips a ref being deleted, and stops the push with `pre-push: local CI failed for <sha>; push stopped.` when CI fails. It checks the tip commit of each ref, not the commits between.

## Golden frames, the reveal table and recordings

`node tools/golden.mjs` compares fresh renders of the golden scenes with the stored digests: it prints `ok golden frames match`, or one `FAIL <scene>: ...` line per scene that changed, no stored digest or a stored digest with no scene, and exits 1. `node tools/golden.mjs --record` re-renders every scene, replaces `tests/golden/digests.json` and the PNGs, removes a PNG that has no scene, and prints `recorded N golden frames in tests/golden/`.

`node tools/reveal-golden.mjs` compares the reveal curves and `applyReveal` with `tests/reveal.golden.json` (`the reveal table matches`, or one sentence per difference on stderr and exit 1). With `--record` it rewrites that file and prints `wrote tests/reveal.golden.json (N rows)`.

`node tools/rerecord.mjs` replays every `games/*/recordings/*.json` and rewrites each file with its new final digest, keeping its inputs, printing `same` or `changed` for each with the old and new digest. A recording that does not replay stops it with the error.

Run the recording tools only after a change you meant to make to the picture, the reveal or the simulation, and say so in the commit. What each protects, and the review before re-recording, is in [TESTING.md](TESTING.md).

## bench

`node tools/bench.mjs` draws the default game of `studio.json` at its spawn point with two exploration fields, one fully explored and one half explored with an irregular boundary. It pairs the scenes for each of the three views (top-down, first person and chase) at the shipped frame sizes and twice that in each direction. After warming up it reports the median and worst milliseconds per frame, and marks medians above the budget. It exits 1, printing `FAIL a frame exceeded the budget by half` on stderr, when a median is above 1.5 times its budget. The budget and method are in [PERFORMANCE.md](PERFORMANCE.md). The gate does not run these timings because they depend on the machine.

## access-check

`node tools/access-check.mjs [game]` (default the default game of `studio.json`) checks that the reveal does not depend on colour vision ([REVEAL.md](REVEAL.md), "Reveal without colour vision"). For each stage it draws the top-down view with the stage marks on, passes the frame through gray and each simulated deficiency (protan, deutan, tritan), and reads the stage back from the marks alone over a grid of tiles, printing how many were read right. It then lists every pair of touching regions in the project's maps with its least colour distance over normal and deficient vision, marking a pair below `MIN_HUE_DELTA_E` as `WARN`. It exits 1 when any stage is read right in fewer than nine tiles in ten under any way of seeing, or any pair is too close.

## draw-tiles

The starter's tile atlas is the starter's own art, so its drawing lives in the game folder: `node games/starter/build/draw-tiles.mjs` draws the tileset from rules and the colours in its `project.json`, writes `games/starter/art/frontier-tiles.png`, and prints the atlas block that `project.json` carries. `--check` writes nothing: it prints `ok the tileset matches its drawing`, or `FAIL ... differs from a fresh drawing` and exits 1; `frontier test starter` runs it as a declared check. A test requires the committed PNG to be byte for byte this drawing, so never commit a PNG saved from the studio's art workshop over it: the studio writes canvas-encoded PNGs, the same pixels in other bytes.

## bake-map

`node tools/bake-map.mjs` runs a world generator and writes the result as a map file, so a generated world can become an authored one. Every option is `--flag value`.

```text
node tools/bake-map.mjs --game <game> --name <map> --generator <name> --seed <n> --width <n> --height <n> --region <Name>:<hue> [--region ...]
node tools/bake-map.mjs --from <project.json> --name <map> [--out <file>]
```

`--from` takes the generator, seed, size and regions from a project whose world is generated (older formats are migrated first; a project whose world is authored is refused), and any flag given besides wins. `--tileset` names the tileset the map uses (default `frontier`, the built-in kinds). The map goes to `<game>/maps/<name>.json` (`--game` is an id or a folder, and defaults to the default game of `studio.json`) unless `--out` names a file. A missing or bad option stops it naming the option. It prints the path and the start tile, as the `world.start` entry the project should carry.

Everything an author adds by hand survives a bake. When the file being written exists, its entities, its warps, the objects placed on top of the generated ones (found by comparing the file with a fresh bake) and its encounter layer and heights (the wall heights and ground levels painted in the Maps workshop), both when the size is unchanged, are carried into the new file. The tool says what it kept; at another size it says the heights were dropped, since their cells no longer line up.

## paint-encounters

`node tools/paint-encounters.mjs --map <name> [--game <game>] [--kind <tile kind>]` (the game defaults to the default game of `studio.json`, the kind to `tallgrass`) rewrites `<game>/maps/<map>.json` in place: every tile whose ground is that kind and which holds no object gets the zone of its region (region 0 is zone 1, region 1 is zone 2, and so on); all other tiles get zone 0. It prints the tile count per zone. Running it again gives the same file, so run it after re-baking. A kind the map's tileset lacks is an error.

## schema

`node tools/schema.mjs` writes `docs/project.schema.json` from `src/content/schema.ts` and the registered generators. `--check` writes nothing and exits 1 with a sentence when the tracked file is missing or out of date. The gate runs the check.

## issues

`docs/BACKLOG.md` is the source of the GitHub issues. `node tools/issues.mjs` parses and checks it, printing `backlog: N issues, N milestones, N labels`; `npm run backlog` runs it. The checks: every issue has a unique key like `X-01`, a declared milestone, declared labels, a `parallel-safe` of `yes` or `no`, an `owns` line naming at least one path in backticks, and the parts **Why.**, **Do.** and **Done when.**; each `blocked-by` names an issue listed earlier; and the `ready` label is present exactly when nothing blocks the issue. An issue's "shares files with" list is computed from the `owns` paths.

```text
node tools/issues.mjs --apply [--repo OWNER/REPO]   create what GitHub lacks; bring titles and bodies up to date
node tools/issues.mjs --map docs/ISSUES.md          write the key-to-number table from GitHub
```

Both need the GitHub command line tool, authenticated, and `--repo` defaults to `docxology/Frontier_Studio`. Each issue body starts with a hidden marker naming its key, so applying twice never duplicates. Labels, milestones and open or closed state are set only at creation; change those on GitHub. `--map` refuses to write when GitHub lacks an issue for some key.

## doc-links

`node tools/doc-links.mjs` reads the Markdown files in the repository root, under `docs/` (the handbook and the manuscripts' sources included, but not the manuscripts' rendered output) and under `games/` (but not those of a game kept in a repository of its own) and prints one sentence per relative link whose file or folder does not exist, then a count, exiting 1 if there is any. It ignores web addresses and other schemes, links to a place in the same page (`#section`) and root-absolute paths, drops what follows `#` or `?` in a link, and reads neither fenced nor inline code. It prints `every relative link in the documents resolves` when all do.

## The manuscripts

Two manuscripts render to PDF through docxology/template, each as its own lane ([manuscript/README.md](manuscript/README.md) says what they are and where they live). The prose is written by hand; `tools/manuscripts/` keeps their numbers, figures and PDFs bound to the code. The names are `architecture` and `handbook`.

```text
node tools/manuscripts/facts.mjs --check [name|all]     the check the gate runs
node tools/manuscripts/facts.mjs --table                every token, with where its value comes from
node tools/manuscripts/figures.mjs [name|all] [--out DIR]
node tools/manuscripts/measure.mjs                      rewrite measurements.json (timing: run it on purpose)
python3 tools/manuscripts/build.py [name|all] [--template-root PATH]
python3 tools/manuscripts/build.py --check [name|all]
```

A number a manuscript prints is a token such as `{{STAGE_SPECTRUM}}`, computed from the code or data that owns the fact in `facts.mjs`; `--check` fails on a typed number, an unknown token or figure, an uncited or missing bibliography entry, a bad config, and any name the franchise digest list catches, naming every problem and exiting 1. `figures.mjs` draws the figures with the repository's own views and curves; the same inputs give the same bytes. `build.py` renders: the facts check, the figures, the lane in the template, hydration, the template's render stage, then a record of the PDF's digest beside the digest of every source (`facts.mjs --stamp`); `--check` renders nothing and exits 2 when the recorded PDF is missing or stale, so a gate can ask without LaTeX. The template checkout is `--template-root`, else `$TEMPLATE_ROOT`. `build.py` needs Python 3 and the template's LaTeX tools; the rest is Node. The other files in the folder are not programs: `paths.mjs` (where each manuscript lives), `figure-files.mjs` (the figures a manuscript may place), `facts-architecture.mjs` (the numbers only the architecture paper states) and `hydrate.py` (which `build.py` runs on the template's interpreter), described file by file in [../tools/README.md](../tools/README.md).
