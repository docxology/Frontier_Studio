# Testing

This page covers how the tests are organised, how to run them, the support code they share, and the stored or reference artefacts that guard the picture and the simulation: the golden frames, the reveal table, the recordings, and the parity and render-fast references. It does not cover the gate that runs the tests with the other checks, local CI or the tools that re-record ([CLI.md](CLI.md)), the frame budget ([PERFORMANCE.md](PERFORMANCE.md)), or the rules each test holds in place, which each feature's own document owns ([REVEAL.md](REVEAL.md), [RULES.md](RULES.md), [SCRIPTS.md](SCRIPTS.md), [PROJECT_FORMAT.md](PROJECT_FORMAT.md)).

## Running the tests

```text
npm test                                  every test
node --test tests/walk.test.ts            one file
node --test --test-name-pattern="golden"  tests whose name matches
npm run typecheck                         types of src/ and tests/
```

The tests use only `node:test` and `node:assert/strict`; there is no test framework and no browser. They are TypeScript that Node runs by stripping types, so the same rules as `src/` apply: erasable syntax only, and imports name their file with the `.ts` ending. `tsconfig.json` includes `tests/`, so the type check covers them. The gate runs the suite as its `tests` check and requires at least one passing test and no failure ([CLI.md](CLI.md), "The gate").

Gate budget: 60 seconds.

The gate prints the time of each check and its total; the budget above is what that total should stay under on a development machine, and the gate says `OVER BUDGET` when a run goes past it. The checks run side by side, so the total is close to the slowest single check (the test suite), not the sum of them; the figures of the manuscripts are drawn once per process and shared by every digest and test in it (`drawFigures` in `tools/manuscripts/figures.mjs`; `fresh` asks for a second, independent drawing and encoding), and a digest hashes the drawn pixels without encoding a PNG to read it back. A test that takes more than a few seconds says why. The single-writer test builds each game's three states once and draws what does not depend on the view (the moves between views, the world map, the pause menu, the dialogue, the studio's pictures) once per state; the frozen-state proxy answers a plain value without looking up its property descriptor. The gate schedules the slowest test files first through the programmatic `node:test` runner (`SLOW_TEST_FILES` in `tools/check.mjs`), `tools/export.mjs` caches stripped player modules per process, `tests/manuscripts.test.ts` runs its independent `fresh` figure pass in a worker thread, and `tests/cli.test.ts` runs independent CLI subcommands concurrently.

The clean-export gate passes on Node `v24.0.0`, the version verified against
[`.node-version`](../.node-version), with no failed or skipped checks.
The CLI test recognises the floor runtime's type-stripping warning and
checks the command's own diagnostics separately.
See [Local CI](CLI.md#local-ci-and-the-pre-push-hook) for the command and receipt.

## How the files are organised

A test file is named for the thing it tests, `tests/<area>.test.ts`, and holds every test of that area, headless: a test never opens a page. Code that needs a real browser is kept thin so the logic around it can be tested in Node: the page entry points (`src/app/main.ts`, `src/player/main.ts`), `src/web/atlasLoader.ts` and the folder pickers of `src/studio/folder.ts` have no test of their own. Anything that needs the outside is passed in, the way a save store takes a storage object, so a test hands it an in-memory one.

Add or remove the matching row in the [test index](../tests/README.md) when
adding or removing a top-level test file. The gate names missing and stale
entries.

| Area | Files |
|------|-------|
| The reveal | `reveal`, `reveal-order`, `reveal-project`, `knowledge`, `detail`, `mist`, `metal`, `moments`, `regions`, `access`, `field`, `sight`, `deeds`, `world` |
| The views and what they draw | `views`, `parity`, `render-fast`, `golden`, `bench`, `camera`, `chase`, `triple-view`, `view-registry`, `pitch`, `door`, `presentation`, `transition`, `billboard`, `figures`, `atlas`, `heights`, `hud`, `worldmap`, `comfort`, `text`, `menu`, `single-writer` |
| The simulation | `walk`, `interact`, `entities`, `events`, `script`, `script-maps`, `staging`, `rest`, `warps`, `map`, `map-model`, `generators`, `replay`, `recording-state`, `determinism`, `save`, `storage` |
| Creatures and battles | `creature`, `creature-art`, `creature-sprites`, `party`, `growth`, `growth-play`, `battle`, `battles`, `battle-items`, `battle-screen`, `battle3d`, `capture`, `rules`, `moves-and-storage`, `opponent`, `challengers`, `encounters` |
| The GPU renderer | `gl`, `gl-compare`, `gl-switch`, `glsl` |
| Input | `input`, `interface-input`, `touch`, `settings`, `player-settings` |
| The exported player | `player-page`, `player-saves`, `player-screens`, `journal`, `player-hints`, `player-access` |
| Sound | `audio`, `audio.reveal`, `audio-render`, `region-music`, `sound-workshop` |
| Languages | `strings`, `interface-strings`, `completions` |
| The studio | `studio`, `app-games`, `commands`, `problems`, `meetable`, `map-workshop`, `map-view`, `creatures`, `moves-workshop`, `story-workshop`, `encounters-workshop`, `reveal-workshop`, `art`, `art-folder`, `project-folder`, `playtest-tools`, `playtest-story`, `playtest-display`, `diagnostics`, `export-workshop`, `studio-api`, `new-game-wizard`, `doctor`, `story-graph`, `guide`, `rules-workshop`, `studio-sprites` |
| Projects and the format | `project`, `new-game`, `handbook`, `manuscripts` |
| Games and composing | `games`, `starter`, `playthrough`, `playthrough-views`, `playthrough-driver`, `coverage`, `composing`, `engine` |
| Export and the command line | `export`, `package`, `press`, `site`, `site-offline`, `film`, `cli`, `toolchain`, `layers`, `gate` |

Some pairs are worth telling apart. `chase` tests the chase camera and its picture; `triple-view` tests everything around the three views that is not a picture: the switch, the keys, recordings, saves and settings. `creature` tests the project format's creature fields; `creatures` tests the creature workshop. `battle` tests the rules as pure functions, `battles` the battle inside the simulation, `battle-screen` and `battle3d` how it is shown. `map` tests the map file and its coding, `map-model` the map workshop's commands, `map-workshop` the workshop's page code. `generators` runs a thousand seeds of each generator that promises a connected world (a start on open ground, one beacon in each region, every beacon reachable). `strings` tests the text keys and the interface tables, and `interface-strings` a project's own interface words, which it checks against Tickwood's French.

### The workshops

Each workshop has a model, a pure module whose every edit is a command that undoes exactly, and a page. The tests drive the model (`map-model`, `moves-workshop`, `story-workshop`, `encounters-workshop`, `reveal-workshop`, `art`, `creatures`) and check that an edit reaches `bootProject`. The page code of several workshops (`map-workshop`, `reveal-workshop`, `sound-workshop`, `rules-workshop`, and the Art and Creatures workshops in `studio-sprites`) is also driven through `tests/support/fakedom.ts`.

### Tests that run a process or use a folder

`cli`, `composing`, `engine`, `gate`, `manuscripts`, `map`, `new-game`, `package`, `press`, `problems`, `site`, `studio-api` and `toolchain` start `node` as a child process on the tools. `cli` asks the studio's and the player's request handlers (`tools/serve.mjs`) for pages with stand-in requests, so no test opens a port. `cli`, `coverage`, `engine`, `export`, `export-workshop`, `games`, `handbook`, `manuscripts`, `map`, `new-game`, `new-game-wizard`, `package`, `player-page`, `player-saves`, `player-screens`, `player-hints`, `player-access`, `playthrough-views`, `site`, `strings`, `studio-api` and `toolchain` write into temporary folders (`mkdtemp` under the operating system's temporary folder) and remove them afterwards.

### Tests that read the documents

A few tests hold a document to the code, so a change to one needs the other: `audio.reveal` checks the Sound table of [REVEAL.md](REVEAL.md) against the constants; `composing` runs the examples of [COMPOSING.md](COMPOSING.md) and requires every export of the engine to be listed there; `engine` requires each to be marked stable or experimental there and [API.md](API.md) to be what the source says; `problems` requires the tables of "Problem codes" in [PROJECT_FORMAT.md](PROJECT_FORMAT.md) to be what `src/content/remedies.ts` has; `gate` requires [CONTRIBUTING.md](CONTRIBUTING.md) to name real commands, links and the Node floor; `project` checks that `docs/project.schema.json` is the file `tools/schema.mjs` would write; `strings` checks that [PROJECT_FORMAT.md](PROJECT_FORMAT.md) states the font's limits (non-Latin scripts, right-to-left text, combining marks); `studio` checks that every planned workshop names a backlog entry that exists; and `handbook` checks the handbook against the code and the files it describes (that the tutorial's project validates, boots, can be walked to its beacon and exports; that the numbers it shows are recomputed; that every `node tools/...` command it quotes names a tool and options that exist and, for `frontier`, a command listed in the first column of [CLI.md](CLI.md); and that every relative link in the documents resolves).

## Support code

`tests/support/` is shared by the tests and some tools.

| File | Holds |
|------|-------|
| `project.ts` | The one place the tests learn where games live: `FIXTURE_GAME` (`starter`, the game the studio's own tests use as their fixture, whatever `studio.json` names as the default); `projectDir(id)` and `gameFile(path, id)`, which give a game folder and a file in it; `readProject(id)`, which reads `project.json`, its maps, atlas images and string tables from `games/<id>/`; `bootFromDisk(id)`, which boots that game; and `generatedStarter()`, the starter with its authored world swapped for the generated world it was baked from (`STARTER_GENERATOR`). Headless code cannot read files, so every test that boots a project from disk goes through here. |
| `png.ts` | PNG decoding uses `node:zlib`. Encoding uses the locked Pako DEFLATE implementation so golden PNG bytes stay stable across supported Node builds. `tools/png.mjs` re-exports the shared helper. |
| `player-page.ts` | A page for the exported player: stand-ins for the browser calls it makes (a canvas that counts what it draws, `fetch` answering from a folder at a sub-path address and recording anything outside it, a window that takes events, a clock, storage a second page can reopen, pads, the live text region). `withPlayerPage` boots the player's own code in it, from the exported modules or from the desktop folder's single file. The package test, the player tests, the site test and `frontier site --check` use it. |
| `player-drive.ts` | The player tests' hands: one export of the fixture game for a file of tests, and the gestures of a keyboard, a pad and touch (a key, a pad button, an on-screen button, a lean of the stick), with the words the page said. |
| `seed-save.ts` | Makes a game state in Node and writes it, through the real save store under the player's prefix, into the storage a stand-in page will open: the way a test gives the player a page closed and opened again, or a game standing at a sign or in a battle. |
| `fakedom.ts` | Just enough of a page for a workshop's mount function to run in Node: elements that keep their children, text and listeners, a canvas context that accepts every call, and the globals a workshop reads. `data-*` attributes (`dataset`) are kept as attributes; `querySelector` and `querySelectorAll` understand a tag, a class and `[attr]` or `[attr="value"]` joined together (anything else throws, so a test never passes by matching nothing); `focus()` is noted in `FakeElement.focused`. It is not a browser. |
| `freeze.ts` | `frozen(value)`: a read-only view of a game state through proxies, so a write at any depth (a field, a typed array element, `fill`, a Set, an array push, a delete) throws a `FrozenWriteError`. `tests/single-writer.test.ts` draws every view from it. |
| `starter-v1.json` | A project in format version 1, for the tests of migration. |

Most tests boot the starter (`games/starter/`), so a change to the starter can break a test that assumed something about it. A test that replaces part of the starter (its world, its species) can break when the starter gains something that refers to that part; `generatedStarter()` and removing `tasks`, `events`, `encounters` and `start` are the usual fixes.

## Golden frames

Stored frames catch what property tests cannot: a wall in the wrong place, a changed texture, a moved reveal curve. `tests/golden/scenes.ts` defines the scenes, and their number is `sceneCount()`, derived from the file and never typed. The grid is every combination of

- a view: `VIEWS` in the file lists top-down, first person and chase with the frame size each is drawn at;
- an exploration level from `LEVELS`, spread across the stages and filled over the whole map, so each reveal stage is on screen;
- one of the places in `PLACES`, on the starter's road, each looking a different way;

`EXTRA_CHASE` adds scenes of the chase view alone, each with its own place, level and options and a `why` that says what it would catch (a wall behind pulling the boom in, a person ahead and to the left, a held horizon), and `FIXTURE_SCENES` adds four scenes drawn in all three views from the small fixed worlds of `fixtureState` in `tests/support/project.ts` (24 by 16, a ring of trees, stripes of ground three tiles wide; none belongs to a game, so a game can change without moving them), each with a `why`:

| Scene (`fixture-<name>-<view>`) | World | What it would catch |
|---|---|---|
| `edge` | one region | a ragged edge between known and unknown ground with partly known tiles either side: the mist, saturation and hue must fade across the tile edge (`sampleField`), not step |
| `order` | two regions by rows, the lower with a colour order and a tinted mist, a person in each | the ground, the figures and the boards opening the same hues in the same order, and the tint showing on the veil, on a field that rises across every stage |
| `relief` | wall heights and ground levels, a person behind a half-tile fence and one in front | the fence covering the lower rows of the person behind it and not their head, a two-tile wall, the steps of ground |
| `marks` | one region, stage marks on | dots, bars, diagonals and crosshatch each on their own stage, on tiles, walls and ground |

Every scene boots a fresh starter, sets the field, the clock, the player and the view, and draws one frame. A grid scene is named `<view>-e<level as three digits>-<place>`, for example `topdown-e030-west`. A frame's digest is the SHA-256 of its size and every byte. `tests/golden/digests.json` holds the digest of each scene, and `tests/golden/<scene>.png` holds each frame for the eye.

`tests/golden.test.ts` renders each scene and compares it with the stored digest, then decodes the stored PNG and compares that too, so the picture and its digest cannot drift apart. It also requires that every stored digest belongs to a scene and that there are `sceneCount()` of them. The failure names the scene. It reads the chase PNGs back and measures them (the figure's outline in the lower middle, plain sky on top and lighter toward the horizon, the ground at the bottom another colour, gray from top to bottom at exploration 0).

`node tools/golden.mjs` runs the same comparison outside the suite; `node tools/golden.mjs --record` re-renders and replaces every digest and PNG ([CLI.md](CLI.md)). Re-record only when you changed a view, a texture or the reveal on purpose, and look at the PNGs that changed before committing them. Never replace the starter's own art with a PNG saved from the studio ([CLI.md](CLI.md), `draw-tiles`).

The grid and the chase extras use a uniform field and, apart from the chase scene that holds the horizon fixed, the default drawing options, which is why `FIXTURE_SCENES` exist: they show the smoothed edge, the order and tint, heights and the stage marks that those cannot. Tests of those features also check them directly (`field`, `reveal-order`, `mist`, `heights`, `access`).

`tests/cli.test.ts` renders with `tools/frontier.mjs` the place, exploration and clock of some scenes and requires the PNG to equal the stored one byte for byte, so the command line and the tests draw the same pictures.

## The reveal table

[REVEAL.md](REVEAL.md) is a contract, and `tests/reveal.golden.json` pins it. It holds the sight cap; `reveal(e)` at 101 points, `e` from 0 to 1 in steps of 0.01, with its texels, mist, saturation, hue span, metallic and stage; and `applyReveal` on 256 fixed combinations of 8 colours, 8 levels, 2 hues and 2 settings of sheen and extra mist. `tests/golden/reveal-table.ts` computes the table from the code, and compares two tables allowing a difference of 1e-9.

`tests/reveal.test.ts` requires the code to match the stored table, and requires that nudging any one constant of the default tuning makes the table disagree, so no constant escapes it. `node tools/reveal-golden.mjs` compares outside the suite, and `--record` rewrites the file. After a change to the curves that you meant to make, re-record it and change REVEAL.md, the tests and the code together.

## Recordings

A recording is a play session as data, in the format of `src/sim/replay.ts`: the project's id, the start map or the world seed, the intents one stretch of equal steps at a time (`runs`), and the digest of the state after the last step. The simulation takes fixed steps and draws its randomness from a seed, so replaying the intents from the start of the project reproduces the digest exactly. A replay also reports a digest after every 100th step, so a mismatch can be placed. The format number is `RECORDING_FORMAT`; formats back to `OLDEST_FORMAT` still replay.

A recording carries movement, interaction, confirmation, view switches, battle choices and the pause menu's changes to the game: using an item on a creature, rearranging the party, bringing a stored creature back, settling a move to learn and choosing a difficulty (`Intent.menu`, `src/sim/menu-actions.ts`, one twelfth entry of a run). It does not carry presentation (opening a screen, moving a cursor, a language or comfort setting) or anything done with the Playtest's tools, which are off while recording because a replay cannot repeat them. The pause menu opens while recording; a change it makes is one recorded step, so a session that used the bag replays to its digest, and a change the rules refuse is neither made nor recorded. A difficulty chosen before the recording began is carried by its first step (a step of nothing else comes first when that step has a menu change of its own), because a replay starts on the project's standard rules.

The digest (`digest` in `src/sim/replay.ts`) covers the player, the view, the clock, the exploration field and the lit beacons; the pending deeds, the encounter generator, the story, the other maps and a battle in progress, once they have moved off their start; and, from format 3, the party, the storage, what is known of each species and the rest point, always, and a difficulty once one is chosen (the standard rules add nothing); and, from format 4, the doors of the current map that stand open (nothing is added while every door is shut, and the other maps' open doors have always been in the digest with their maps). A change to a creature's level, a stored creature, a knowledge value, the rest point or whether a door stands open moves it (`tests/door.test.ts` holds the last). An older format keeps the digest it was made with (`digest(state, format)`), so its stored recordings still reach theirs: `starter/recordings/walk.json` is format 1 and is kept as the stored proof of that. Formats 1 and 2 were made before the simulation had its own maths (`src/core/trig.ts`, [DECISIONS.md](DECISIONS.md)) and replay with the engine's `Math.sin`, `Math.cos`, `Math.atan2` and `Math.hypot` as they were (`withBuiltinMath`), so they reach their digests on the engine that made them and no promise is made for another. A toggle in format 1 is read as the old flip between two views ([TRIPLE_VIEW.md](TRIPLE_VIEW.md#saves-recordings-digests)). Formats 3 and later are the same on every engine: `tests/determinism.test.ts` replays every game's whole-game recordings with the built-in maths swapped for slightly wrong versions and requires the stored digests, and holds a gate check that no file under `src/sim`, `src/world` or `src/rules` (nor `src/core`, but for `trig.ts`) calls a transcendental `Math` function or raises to a power that is not a whole-number literal.

A game keeps its recordings in `games/<id>/recordings/`. The studio's Playtest records one (**Record**, **Stop**, **Download recording**; [the handbook](handbook/playtest.md)); save the downloaded file into that folder. `node tools/frontier.mjs play <game> <recording>` replays one from the shell, and `node tools/frontier.mjs test <game>` replays every one against its stored digest ([CLI.md](CLI.md)). The export and `new` leave recordings behind, since they belong to the game they were made in. A game with a plan, `games/<id>/playthrough.mjs`, can also make whole-game recordings with `node tools/frontier.mjs playthrough <game>`; `test` plays the plan again and requires the stored files byte for byte. A plan may record a playthrough in each of the three views (`playthrough.json` from above, `playthrough-firstperson.json`, `playthrough-chase.json`), and `--view` regenerates one.

`tests/recording-state.test.ts` records a session that uses a tonic from the bag (and one that rearranges the party) and replays it to its digest, checks the menu codes and what each format may carry, and checks that the digest moves with the party, the storage, a knowledge value and the rest point. `tests/replay.test.ts` replays the committed recording and requires its stored digest, requires that two replays and a hand-stepped live game give the same checkpoints, that recording a live game and replaying it agree, that the digest sees what play changes, and that a recording that does not fit the project or its own format is refused loudly. Other tests record their own sessions in memory, for example a battle with an item (`battle-items`), and replay them; `strings` requires the committed recording to digest the same in both languages it tests.

A change to how the simulation behaves, made on purpose, makes the committed recordings fail. Re-stamp their digests with `node tools/rerecord.mjs`, which keeps the inputs and moves only the digest, and say so in the commit. A recording that fails for a reason you did not intend is a regression, not something to re-stamp.

## The single writer

`tests/single-writer.test.ts` holds the rule that only the simulation writes the game state ([ARCHITECTURE.md](ARCHITECTURE.md#the-single-writer)). For each shipped game, in each of the three views, in three states (just begun, played for a while and scattered with exploration, and in a battle), it draws everything drawn from a state (the view, the prompt, every overlay, the heads-up display, the pulses, the moves between views, the world map, the battle flat and staged, the pause menu and each of its screens opened and walked, the dialogue box, the reveal workshop's pictures) from `frozen(state)` in `tests/support/freeze.ts`, which throws on any write at any depth. A fixture view that writes in each of six ways makes the helper throw. A view that needs to remember something keeps it in presentation state of its own, never on the state.

## Parity and the references

`tests/parity.test.ts` holds the project's first principle: the views show one world. `src/render/visible.ts` says, without drawing, what each view should show for a state. Over seeded random states of the starter and of several generated worlds, with mixed exploration, the test requires that

- what first person shows lies in the sight set;
- what the views list has one reveal stage, and the real pixels of their frames agree with it;
- first person shows nothing the top-down frame, made large enough, leaves out, and the chase view lists an entity only inside the player's tile's sight set;
- the same holds for collision, targeting (the same thing is pointed at in every view) and the digest, so switching through the views and back round to the first changes nothing but the view-changed events.

`tests/render-fast.test.ts` keeps the renderers honest while they are optimised. It holds copies of the slow, obvious code the fast paths replaced (the colour conversions, `applyReveal`, the procedural textures, `hueAt` and `steadyHue`, and a per-pixel loop for each view) and requires the real code to give exactly the same results on random inputs and the same bytes for whole frames at several sizes, angles and explorations. A deliberate change to what is drawn makes these tests fail until the reference changes with it, and then the golden frames and, if the simulation moved, the recordings need re-recording as above. [PERFORMANCE.md](PERFORMANCE.md) says why the fast paths exist.

## In a real browser

Every test above runs in Node. This checklist is what a person (or an agent driving a browser) works through in a real one; each line says whether it has been seen, where, and how. A defect found here becomes an entry in [BACKLOG.md](BACKLOG.md).

Seen in Chrome 156 on macOS (desktop, a mouse and keyboard; the studio from `node tools/frontier.mjs studio starter`, the site from `node tools/frontier.mjs site` served on `127.0.0.1`), for commit `8d7392e`:

| What | Seen | How |
|---|---|---|
| The studio opens on a game, the Playtest draws and walks, V switches to the chase view | yes | by eye |
| Every workshop and every step of the guide opens with no page error | yes | each opened in turn; no error or failure banner |
| The Rules and Look, Sound, Export and Story graph pages lay out and read | yes | by eye |
| The Export workshop reads the saved game through the local server | yes | "Ready" with the file table and credits |
| The site's game page registers its worker and caches exactly the game's files | yes | worker active, one cache named for the game and its digest |
| The game opens and starts with the server stopped | yes | start card, first hint, walking |
| A changed build replaces the old one: after a page load the new worker is active and the old cache is gone, in both directions | yes | two builds with different digests swapped at one address |
| The start card, the first minute's hint and the pause menu's eight entries | yes | read through the live text region |
| Save now writes the game under the player's own key; a reload offers Continue and New game | yes | storage keys and the start card |
| The Settings screen's rows | yes | the live text region read every row |
| A game with no species shows "(no species)" in its Index | yes | the live text region |
| Sound, region music and the cross-fade | no | needs speakers and a listener |
| A gamepad (stepping and choosing views, looking up and down) | no | needs a pad |
| A phone: touch controls, holding Switch view, looking up and down by dragging, scaling, installing to the home screen | no | needs a phone |
| VoiceOver, NVDA or TalkBack on the live text region | no | the region's text was read; a screen reader has not spoken it |
| The WebGL2 ground on a GPU (`tools/gl-compare.html`, [GL.md](GL.md)) | no | the browser used could not be driven for it in this pass |
| The built-in browser of the Claude desktop app does not register service workers | noted | an embedded-browser limit, not a defect of the site |

Defects found and fixed in this pass: the landing page called every game a creature-collecting adventure, and it and the about page used British spelling.

### Linux Chromium, December 2, 2026

The starter export and studio at `e5c0a48` ran on loopback in headless Chromium
156.0.8078.79 at 1280 × 800. A browser-driven mouse click dismissed the start
card. Pressing P opened the pause menu and the live region announced “Paused.
Party, 1 of 8. Opens party.” After returning to play and switching views, a
mouse click acquired pointer lock on the game canvas. Chromium reported that
canvas as `document.pointerLockElement`, then cleared it on release.

A separate run exercised the studio fallback for browsers without the File
System Access pickers. The test disabled the three native picker methods in
that browser context. Open selected Cairnpost's `project.json` in the browser
file chooser. Save downloaded `project.json` with the same complete parsed
content. Open folder selected the Saltwrack directory and the studio displayed
“Saltwrack” as the active project. The native operating-system picker still
needs a desktop walkthrough. The hardware checks in the table remain open.

### Linux Chromium, December 3, 2026

Chromium 156.0.8078.79 on Debian 13 runs the Starter Frontier Player and
the bundled Studio from the `node tools/frontier.mjs site` build of commit
`9dec247` on loopback. Desktop automation uses a 1280 × 800 viewport.

| What | Observed |
|---|---|
| Player start, pause and settings | The start card dismisses on click. P opens the pause menu and its live region announces all eight entries. Settings exposes all 17 rows. A field-of-view change writes the player's settings key. |
| Player and Studio pointer lock | A mouse click on the first-person picture locks the canvas in both pages. P releases it in the Player. |
| Sound after the start click | An analyser connected to the Player's output reports a running Web Audio context and nonzero samples after the click. There is no context before the click. A listening check and the region cross-fade still need a listener. |
| Staged battle | Start a wild battle from Studio Playtest, then press 1, 2 and 3. Three distinct canvas frames draw the same battle on the same turn. |
| Starter maps | Walk west onto the Meadow warp after the Playtest teleport tool puts the player next to it. The player arrives in Reedway. Loading the checked-in `playthrough.json` in the Studio replays to Glasswell and reports a matching digest. The loaded project contains all six maps. |
| Studio fallback Open, Open folder and Save | With the native picker methods disabled, Open loads Cairnpost's tracked `project.json` through the file input. Save downloads parsed content equal to that file. Open folder loads the tracked Saltwrack directory and reports a valid project. |
| Studio native file pickers | A headed run reaches the native Open API from a trusted click. Managed Chromium blocks file-system reads and writes and returns `NotAllowedError` without presenting a dialog. Open, Open folder and Save need a desktop browser that permits those APIs. |
| Emulated touch and scaling | At 390 × 844 with device pixel ratio 3, tapping Menu opens pause and tapping Back leaves it. Holding Switch view shows all three views. Dragging to First person changes the canvas size, and a later vertical drag changes the frame without locking the pointer. The frame fits the stage in portrait and after resizing to 844 × 390. |

The physical phone, home-screen installation, gamepad, and audible playback
check remain open.
