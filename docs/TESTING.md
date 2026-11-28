# Testing

This page covers how the tests are organised, how to run them, the support code they share, and the four stored or reference artefacts that guard the picture and the simulation: the golden frames, the reveal table, the recordings, and the parity and render-fast references. It does not cover the gate that runs the tests with the other checks, local CI or the tools that re-record ([CLI.md](CLI.md)), the frame budget ([PERFORMANCE.md](PERFORMANCE.md)), or the rules each test holds in place, which each feature's own document owns ([REVEAL.md](REVEAL.md), [RULES.md](RULES.md), [SCRIPTS.md](SCRIPTS.md), [PROJECT_FORMAT.md](PROJECT_FORMAT.md)).

## Running the tests

```text
npm test                                  every test
node --test tests/walk.test.ts            one file
node --test --test-name-pattern="golden"  tests whose name matches
npm run typecheck                         types of src/ and tests/
```

The tests use only `node:test` and `node:assert/strict`; there is no test framework and no browser. They are TypeScript that Node runs by stripping types, so the same rules as `src/` apply: erasable syntax only, and imports name their file with the `.ts` ending. `tsconfig.json` includes `tests/`, so the type check covers them. The gate runs the suite as its `tests` check and requires at least one passing test and no failure ([CLI.md](CLI.md), "The gate").

## How the files are organised

A test file is named for the thing it tests, `tests/<area>.test.ts`, and holds every test of that area, headless: a test never opens a page. Code that needs a real browser is kept thin so the logic around it can be tested in Node: the page entry points (`src/app/main.ts`, `src/player/main.ts`), `src/web/atlasLoader.ts` and the folder pickers of `src/studio/folder.ts` have no test of their own. Anything that needs the outside is passed in, the way a save store takes a storage object, so a test hands it an in-memory one.

| Area | Files |
|------|-------|
| The reveal | `reveal`, `reveal-order`, `reveal-project`, `knowledge`, `detail`, `mist`, `metal`, `moments`, `regions`, `access`, `field`, `sight`, `deeds`, `world` |
| The views and what they draw | `views`, `parity`, `render-fast`, `golden`, `camera`, `transition`, `billboard`, `figures`, `atlas`, `heights`, `hud`, `worldmap`, `comfort`, `text`, `menu` |
| The simulation | `walk`, `interact`, `entities`, `events`, `script`, `script-maps`, `rest`, `warps`, `map`, `map-model`, `generators`, `replay`, `save`, `storage` |
| Creatures and battles | `creature`, `creatures`, `party`, `growth`, `growth-play`, `battle`, `battles`, `battle-items`, `battle-screen`, `battle3d`, `capture`, `opponent`, `challengers`, `encounters` |
| Input | `input`, `interface-input`, `touch`, `settings`, `player-settings` |
| Sound | `audio`, `audio.reveal` |
| Languages | `strings`, `completions` |
| The studio | `studio`, `app-games`, `commands`, `problems`, `meetable`, `map-workshop`, `map-view`, `creatures`, `moves-workshop`, `story-workshop`, `encounters-workshop`, `reveal-workshop`, `art`, `art-folder`, `project-folder`, `playtest-tools`, `playtest-story`, `diagnostics` |
| Projects and the format | `project`, `new-game`, `handbook` |
| Games and composing | `games`, `starter`, `playthrough`, `playthrough-views`, `playthrough-driver`, `coverage`, `composing` |
| Export and the command line | `export`, `package`, `player-page`, `site`, `cli`, `toolchain` |

Some pairs are worth telling apart. `creature` tests the project format's creature fields; `creatures` tests the creature workshop. `battle` tests the rules as pure functions, `battles` the battle inside the simulation, `battle-screen` and `battle3d` how it is shown. `map` tests the map file and its coding, `map-model` the map workshop's commands, `map-workshop` the workshop's page code.

### The workshops

Each workshop has a model, a pure module whose every edit is a command that undoes exactly, and a page. The tests drive the model (`map-model`, `moves-workshop`, `story-workshop`, `encounters-workshop`, `reveal-workshop`, `art`, `creatures`) and check that an edit reaches `bootProject`. Two workshops' page code (`map-workshop`, `reveal-workshop`) is also driven through `tests/support/fakedom.ts`.

### Tests that run a process or use a folder

`cli`, `new-game`, `package`, `site`, `composing` and `toolchain` start `node` as a child process on the tools. `cli` asks the studio's and the player's request handlers (`tools/serve.mjs`) for pages with stand-in requests, so no test opens a port. `cli`, `export`, `handbook`, `new-game`, `package`, `player-page`, `site`, `strings`, `games` and `toolchain` write into temporary folders (`mkdtemp` under the operating system's temporary folder) and remove them afterwards.

### Tests that read the documents

A few tests hold a document to the code, so a change to one needs the other: `audio.reveal` checks the Sound table of [REVEAL.md](REVEAL.md) against the constants; `project` checks that `docs/project.schema.json` is the file `tools/schema.mjs` would write; `strings` checks that [PROJECT_FORMAT.md](PROJECT_FORMAT.md) states the font's limits (non-Latin scripts, right-to-left text, combining marks); `studio` checks that every planned workshop names a backlog entry that exists; and `handbook` checks the handbook against the code and the files it describes (that the tutorial's project validates, boots, can be walked to its beacon and exports; that the numbers it shows are recomputed; that every `node tools/...` command it quotes names a tool and options that exist and, for `frontier`, a command listed in the first column of [CLI.md](CLI.md); and that every relative link in the documents resolves).

## Support code

`tests/support/` is shared by the tests and some tools.

| File | Holds |
|------|-------|
| `project.ts` | The one place the tests learn where games live: `FIXTURE_GAME` (`starter`, the game the studio's own tests use as their fixture, whatever `studio.json` names as the default); `projectDir(id)` and `gameFile(path, id)`, which give a game folder and a file in it; `readProject(id)`, which reads `project.json`, its maps, atlas images and string tables from `games/<id>/`; `bootFromDisk(id)`, which boots that game; and `generatedStarter()`, the starter with its authored world swapped for the generated world it was baked from (`STARTER_GENERATOR`). Headless code cannot read files, so every test that boots a project from disk goes through here. |
| `png.ts` | PNG decoding uses `node:zlib`. Encoding uses the locked Pako DEFLATE implementation so golden PNG bytes stay stable across supported Node builds. `tools/png.mjs` re-exports the shared helper. |
| `player-page.ts` | A page for the exported player: stand-ins for the browser calls it makes (a canvas that counts what it draws, `fetch` answering from a folder at a sub-path address and recording anything outside it, a window that takes events, a clock). `withPlayerPage` boots the player's own code in it, from the exported modules or from the desktop folder's single file. The package test, the player-page test, the site test and `frontier site --check` use it. |
| `fakedom.ts` | Just enough of a page for a workshop's mount function to run in Node: elements that keep their children, text and listeners, a canvas context that accepts every call, and the globals a workshop reads. It is not a browser. |
| `starter-v1.json` | A project in format version 1, for the tests of migration. |

Most tests boot the starter (`games/starter/`), so a change to the starter can break a test that assumed something about it. A test that replaces part of the starter (its world, its species) can break when the starter gains something that refers to that part; `generatedStarter()` and removing `tasks`, `events`, `encounters` and `start` are the usual fixes.

## Golden frames

Stored frames catch what property tests cannot: a wall in the wrong place, a changed texture, a moved reveal curve. `tests/golden/scenes.ts` defines 30 scenes, every combination of

- a view: top-down at 240x160 or first person at 160x100;
- an exploration level: 0, 0.3, 0.5, 0.7 or 1, filled over the whole map, so each reveal stage is on screen;
- one of three places in the starter's world, listed in the file, each looking a different way.

Every scene boots a fresh starter, sets the field, the clock (12.5 hours), the player and the view, and draws one frame. A scene is named `<view>-e<level as three digits>-<place>`, for example `topdown-e030-west`. A frame's digest is the SHA-256 of its size and every byte. `tests/golden/digests.json` holds the digest of each scene, and `tests/golden/<scene>.png` holds each frame for the eye.

`tests/golden.test.ts` renders each scene and compares it with the stored digest, then decodes the stored PNG and compares that too, so the picture and its digest cannot drift apart. It also requires that every stored digest belongs to a scene and that there are 30. The failure names the scene.

`node tools/golden.mjs` runs the same comparison outside the suite; `node tools/golden.mjs --record` re-renders and replaces every digest and PNG ([CLI.md](CLI.md)). Re-record only when you changed a view, a texture or the reveal on purpose, and look at the PNGs that changed before committing them. Never replace the starter's own art with a PNG saved from the studio ([CLI.md](CLI.md), `draw-tiles`).

The scenes use a uniform field and the default drawing options, so none shows how exploration is smoothed between tiles of different value or the stage marks, and the colour order, tinted mist and heights appear only if the starter has them. Tests of those features check them directly (`field`, `reveal-order`, `mist`, `heights`, `access`).

`tests/cli.test.ts` renders with `tools/frontier.mjs` the place, exploration and clock of some scenes and requires the PNG to equal the stored one byte for byte, so the command line and the tests draw the same pictures.

## The reveal table

[REVEAL.md](REVEAL.md) is a contract, and `tests/reveal.golden.json` pins it. It holds the sight cap; `reveal(e)` at 101 points, `e` from 0 to 1 in steps of 0.01, with its texels, mist, saturation, hue span, metallic and stage; and `applyReveal` on 256 fixed combinations of 8 colours, 8 levels, 2 hues and 2 settings of sheen and extra mist. `tests/golden/reveal-table.ts` computes the table from the code, and compares two tables allowing a difference of 1e-9.

`tests/reveal.test.ts` requires the code to match the stored table, and requires that nudging any one constant of the default tuning makes the table disagree, so no constant escapes it. `node tools/reveal-golden.mjs` compares outside the suite, and `--record` rewrites the file. After a change to the curves that you meant to make, re-record it and change REVEAL.md, the tests and the code together.

## Recordings

A recording is a play session as data, in the format of `src/sim/replay.ts`: the project's id, the start map or the world seed, the intents one stretch of equal steps at a time (`runs`), and the digest of the state after the last step. The simulation takes fixed steps and draws its randomness from a seed, so replaying the intents from the start of the project reproduces the digest exactly. A replay also reports a digest after every 100th step, so a mismatch can be placed. A recording carries movement, interaction, confirmation, view switches and battle choices; it does not carry menu input or anything done with the Playtest's tools. The digest covers the player, the view, the clock, the exploration field and the lit beacons, and, once they have moved off their start, the pending deeds, the encounter generator, the story, the other maps and a battle in progress.

A game keeps its recordings in `games/<id>/recordings/`. The studio's Playtest records one (**Record**, **Stop**, **Download recording**; [the handbook](handbook/playtest.md)); save the downloaded file into that folder. `node tools/frontier.mjs play <game> <recording>` replays one from the shell, and `node tools/frontier.mjs test <game>` replays every one against its stored digest ([CLI.md](CLI.md)). The export and `new` leave recordings behind, since they belong to the game they were made in. A game with a plan, `games/<id>/playthrough.mjs`, can also make whole-game recordings with `node tools/frontier.mjs playthrough <game>`; `test` plays the plan again and requires the stored files byte for byte.

`tests/replay.test.ts` replays the committed recording and requires its stored digest, requires that two replays and a hand-stepped live game give the same checkpoints, that recording a live game and replaying it agree, that the digest sees what play changes, and that a recording that does not fit the project or its own format is refused loudly. Other tests record their own sessions in memory, for example a battle with an item (`battle-items`), and replay them; `strings` requires the committed recording to digest the same in both languages it tests.

A change to how the simulation behaves, made on purpose, makes the committed recordings fail. Re-stamp their digests with `node tools/rerecord.mjs`, which keeps the inputs and moves only the digest, and say so in the commit. A recording that fails for a reason you did not intend is a regression, not something to re-stamp.

## Parity and the references

`tests/parity.test.ts` holds the project's first principle: the two views show one world. `src/render/visible.ts` says, without drawing, what each view should show for a state. Over seeded random states of the starter and of several generated worlds, with mixed exploration, the test requires that

- what first person shows lies in the sight set;
- what both views list has one reveal stage, and the real pixels of both frames agree with it;
- first person shows nothing the top-down frame, made large enough, leaves out;
- the same holds for collision, targeting (the same thing is pointed at in either view) and the digest, so switching view and back changes nothing but two view-changed events.

`tests/render-fast.test.ts` keeps the renderers honest while they are optimised. It holds copies of the slow, obvious code the fast paths replaced (the colour conversions, `applyReveal`, the procedural textures, `hueAt` and `steadyHue`, and a per-pixel loop for each view) and requires the real code to give exactly the same results on random inputs and the same bytes for whole frames at several sizes, angles and explorations. A deliberate change to what is drawn makes these tests fail until the reference changes with it, and then the golden frames and, if the simulation moved, the recordings need re-recording as above. [PERFORMANCE.md](PERFORMANCE.md) says why the fast paths exist.
