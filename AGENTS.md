# Working on Frontier Studio

This file owns how to work in the repository: the rules every change follows, the gate, how to test in a browser, and how the backlog is kept. It does not explain the design. [README.md](README.md) is the front door and [docs/README.md](docs/README.md) indexes every document and says which one owns which fact.

## Start here

A person new to the repository starts with [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md), which takes a clone to a green gate and a first change in a few steps; this file stays the owner of the rules it points back to.

1. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/REVEAL.md](docs/REVEAL.md). They are short and everything depends on them.
2. Pick work from [TODO.md](TODO.md), which names the next issues in order. Each issue is self-contained: it says what it owns, what blocks it, and how to tell it is done.
3. Run `npm ci` once, then `npm run check` before and after your change. It must print no `FAIL` and no `skip` line.

## Rules that hold everywhere

- **One simulation, three views.** `src/sim` advances the game; `src/render` draws it. A view reads the state and never changes it. Never add game behaviour that exists in only one view. If top-down, chase and first person would disagree about a fact of the world, the fact belongs in `src/sim`. `tests/parity.test.ts` checks this.
- **The reveal is one contract.** Anything drawn (tiles, creatures, menus, the heads-up display, and sound) reads the exploration value and goes through `reveal()` and `applyReveal()` in `src/reveal/reveal.ts`. Do not write a second ramp. To change how the reveal looks, change that file, its tests and `docs/REVEAL.md` together.
- **The studio names no game.** A game is a folder under `games/`; nothing under `src/` names a game, a map, a species or a region of one, and nothing in `tools/` defaults to one. A tool takes the game on the command line (an id or a folder, `resolveGame` in `tools/games.mjs`); the one default is `defaultGame` in `studio.json`. `tests/games.test.ts` holds both. How to use the engine without the studio, and where a new view, tile kind, step, generator or workshop goes, is [docs/COMPOSING.md](docs/COMPOSING.md).
- **Layers.** `tools/boundaries.mjs` lists which folder of `src/` may import which. The gate enforces it. Layers marked headless must not touch `document`, `window` or any other browser global, so they can be tested in Node. A new folder under `src/` must be added to that table, and to [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), in the same change.
- **No outside dependencies in `src/`.** The engine ships as plain files. Development tools may be added as `devDependencies` when an issue calls for it; the ones there are listed in `package.json` and the reason for each in [docs/DECISIONS.md](docs/DECISIONS.md), "TypeScript with no build step".
- **Types Node can strip.** Source runs through Node's own type stripping, so use only erasable TypeScript: no `enum`, no `namespace`, no constructor parameter properties. Imports name their file with the `.ts` ending.
- **The same maths on every engine.** Under `src/sim`, `src/world` and `src/rules` use `sin`, `cos`, `atan2` and `length` from `src/core/trig.ts`, never `Math.sin`, `Math.cos`, `Math.atan2`, `Math.hypot` or another transcendental `Math` function or a fractional power; `tests/determinism.test.ts` fails on one ([docs/DECISIONS.md](docs/DECISIONS.md), "The step's own maths"). Views may use the built-ins.
- **Seeded randomness.** Game outcomes use `createRng` from `src/core/rng.ts`. `hash` is for textures and noise only. Never call `Math.random` in `src/`.
- **Presentation is not state.** Comfort, access and language choices change what is drawn or shown, never the state, a save or a replay digest. The one exception is turn speed, which scales the turn in the intent before the step (`scaleTurn` in `src/render/comfort.ts`), so a recording made at another speed stores the scaled turns. Text is translated when it is shown, not in the simulation.
- **Everything is original.** No names, characters, art, music, maps or text from any existing game. Every file under `assets/` needs a record in `assets/PROVENANCE.json`, and every file under a game's `art/` a record in that folder's own `PROVENANCE.json`, or the gate fails. See [docs/ORIGINALITY.md](docs/ORIGINALITY.md).
- **Studio-saved art is not the starter's art.** Saving from the studio writes canvas-encoded PNGs (same pixels, different bytes), which is right for a user's project but must never be committed over `games/starter/art/frontier-tiles.png`: `tests/atlas.test.ts` requires that file to be byte-identical to the output of `games/starter/build/draw-tiles.mjs`.
- **Fail loudly.** No empty `catch`, no silent fallback. `validateProject` reports every problem; the studio shows failures in the page.

## Documents

- Each fact lives in one document. Others link to it instead of repeating it. [docs/README.md](docs/README.md) says what each document owns; look there before adding a statement, and change the owner when a fact changes.
- Documents are Markdown only, in the present tense, with no history of how the code got there. Each opens by saying what it covers and what it does not, with links.
- Do not copy numbers that live in code into a document; name the file and constant. A number shown as a worked example says so.
- The two manuscripts under `docs/manuscript/` ([docs/manuscript/README.md](docs/manuscript/README.md)) state every number the code computes as a token from `tools/manuscripts/facts.mjs`, never as a typed digit; the gate's `manuscripts` check fails otherwise. `docs/manuscript/historical-review-pdfs/` is an archive and is never edited.
- `node tools/doc-links.mjs` fails on any relative link that does not resolve; the gate runs it. `docs/project.schema.json` is generated from `src/content/schema.ts` by `node tools/schema.mjs`.

## The gate

- `npm run check` runs `tools/check.mjs` on your working copy. Each check and what makes it fail is in [docs/CLI.md](docs/CLI.md), "The gate".
- `npm run ci` runs the same gate on a clean export of the last commit and refuses any skipped check. `.githooks/pre-push` runs it before every push; enable it once per clone with `git config core.hooksPath .githooks`.
- A change that alters how the simulation behaves on purpose makes the committed recordings fail. Re-stamp them with `node tools/rerecord.mjs` and say so in the commit.
- How the tests are organised, and what the golden frames, the reveal table and the recordings guard, is in [docs/TESTING.md](docs/TESTING.md).
- The golden frames guard the three views (the count is derived from `tests/golden/scenes.ts`) and `tests/reveal.golden.json` guards the reveal curves ([docs/TESTING.md](docs/TESTING.md)). After a change to a view, texture or the reveal that you intend, re-record the frames with `node tools/golden.mjs --record` and commit the new PNGs. After a change to the reveal curves that you intend, re-record the table with `node tools/reveal-golden.mjs --record` (without `--record` each tool only compares).
- `npm run bench` times the three views against their budget. It is not part of the gate, because timing depends on the machine.
- The starter's maps, creatures, tasks, events and Spanish are written by `node games/starter/build/build.mjs` from the description beside it in `games/starter/build/`; change those files and run it (`node tools/frontier.mjs build starter`), which `tests/starter.test.ts` holds to the files on disk. `tests/support/project.ts` is the one place tests learn where games live; tests that need a small known project use `coreStarter()` there.
- A game's whole-game recordings (one for each of the three views: `playthrough.json`, `playthrough-chase.json` and `playthrough-firstperson.json`) are not re-stamped: after a change to the rules or the game, regenerate them with `node tools/frontier.mjs playthrough <game>`, because the recorded choices may no longer win. A game supplies only the plan of that playthrough, `games/<id>/playthrough.mjs`; the player is studio tooling in `tools/playthrough/`.
- Do not add a GitHub Actions workflow. Nothing here depends on hosted runners.

## Testing in a browser

Start `node tools/frontier.mjs studio <game>` (or `node tools/serve.mjs`) and open the page; `?game=<id>` picks the game. The console has hooks for driving the game without touching the keyboard:

- `__frontier.step(seconds, intent)` advances the simulation and redraws. An intent is `{ axisX, axisY, turn, toggleView, setView? }`.
- `__frontier.toggle()` steps through the views (top-down, chase, first person); `__frontier.setView('chase')` chooses one by name.
- `__frontier.teleport(x, y, angle)` moves the player.
- `__frontier.info()` returns the view, the player, the exploration under them and the number of beacons lit.
- `__frontier.state` is the live game state. The Playtest workshop installs these hooks; they throw a sentence when the open project has problems and so no game is running.

The rest of the hooks (saves, recording, menus, battles, language, sound checks) are listed in [docs/handbook/playtest.md](docs/handbook/playtest.md).

A hidden tab stops `requestAnimationFrame`, so drive time with `step()` and read `info()` instead of trusting a screenshot of a hidden page.

Without a browser, `node tools/frontier.mjs` validates, tests, renders (any of the three views), replays, plays through, describes, exports and packages any game folder, and builds the public site of every game (`site`) ([docs/CLI.md](docs/CLI.md)).

## The backlog and the issues

[docs/BACKLOG.md](docs/BACKLOG.md) is the source of the GitHub issues. To add work, add an entry there and run `node tools/issues.mjs --apply`, which creates what GitHub does not have yet and brings existing titles and bodies up to date, then `node tools/issues.mjs --map docs/ISSUES.md`. `npm run backlog` parses and checks the file without touching GitHub. Labels, milestones and open or closed state are set only at creation; change those on GitHub.

Each issue lists the issues it shares files with, worked out from the `owns` lines. Never work on two such issues at the same time.

When you finish an issue, close it, add the `ready` label to any issue it was the last blocker of, and move [TODO.md](TODO.md) forward so it still names the next piece of work.
