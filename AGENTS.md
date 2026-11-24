# Working on Frontier Studio

## Start here

1. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/REVEAL.md](docs/REVEAL.md). They are short and everything depends on them.
2. Pick work from [TODO.md](TODO.md), which names the next issues in order. Each issue is self-contained: it says what it owns, what blocks it, and how to tell it is done.
3. Run `npm ci` once, then `npm run check` before and after your change. It must print no `FAIL` and no `skip` line.

## Rules that hold everywhere

- **One simulation, two views.** `src/sim` advances the game; `src/render` draws it. A view reads the state and never changes it. Never add game behaviour that exists in only one view. If top-down and first person would disagree about a fact of the world, the fact belongs in `src/sim`.
- **The reveal is one contract.** Anything drawn (tiles, creatures, menus, later sound) reads the exploration value and goes through `reveal()` and `applyReveal()` in `src/reveal/reveal.ts`. Do not write a second ramp. To change how the reveal looks, change that file, its tests and `docs/REVEAL.md` together.
- **Layers.** `tools/boundaries.mjs` lists which folder of `src/` may import which. The gate enforces it. Layers marked headless must not touch `document`, `window` or any other browser global, so they can be tested in Node.
- **No outside dependencies in `src/`.** The engine ships as plain files. Development tools may be added as `devDependencies` when an issue calls for it.
- **Types Node can strip.** Source runs through Node's own type stripping, so use only erasable TypeScript: no `enum`, no `namespace`, no constructor parameter properties. Imports name their file with the `.ts` ending.
- **Seeded randomness.** Game outcomes use `createRng` from `src/core/rng.ts`. `hash` is for textures and noise only. Never call `Math.random` in `src/`.
- **Everything is original.** No names, characters, art, music, maps or text from any existing game. Every file under `assets/` needs a record in `assets/PROVENANCE.json` or the gate fails. See [docs/ORIGINALITY.md](docs/ORIGINALITY.md).
- **Studio-saved art is not the starter's art.** Saving from the studio writes canvas-encoded PNGs (same pixels, different bytes), which is right for a user's project but must never be committed over `projects/starter/art/frontier-tiles.png`: a test requires that file to be byte-identical to the output of `tools/draw-tiles.mjs`.
- **Fail loudly.** No empty `catch`, no silent fallback. `validateProject` reports every problem; the studio shows failures in the page.

## The gate

- `npm run check` runs `tools/check.mjs` on your working copy.
- `npm run ci` runs the same gate on a clean export of the last commit and refuses any skipped check. `.githooks/pre-push` runs it before every push; enable it once per clone with `git config core.hooksPath .githooks`.
- A change that alters how the simulation behaves on purpose makes the committed recordings fail. Re-stamp them with `node tools/rerecord.mjs` and say so in the commit.
- `tests/golden.test.ts` compares 30 fixed frames of both views with the digests in `tests/golden/`, and names any scene that changed. After a change to a view, texture or the reveal that you intend, re-record with `node tools/golden.mjs --record` and commit the new PNGs.
- `tests/reveal.golden.json` holds `reveal(e)` at 101 points and `applyReveal` on a fixed colour set. After a change to the reveal curves that you intend, re-record it with `node tools/reveal-golden.mjs --record` (without `--record` it only compares).
- Do not add a GitHub Actions workflow. Nothing here depends on hosted runners.

## Testing in a browser

Start `node tools/serve.mjs` and open the page. The console has hooks for driving the game without touching the keyboard:

- `__frontier.step(seconds, intent)` advances the simulation and redraws. An intent is `{ axisX, axisY, turn, toggleView }`.
- `__frontier.toggle()` switches the view.
- `__frontier.teleport(x, y, angle)` moves the player.
- `__frontier.info()` returns the view, the player and the exploration under them.
- `__frontier.state` is the live game state. The Playtest workshop installs these hooks; they throw a sentence when the open project has problems and so no game is running.

A hidden tab stops `requestAnimationFrame`, so drive time with `step()` and read `info()` instead of trusting a screenshot of a hidden page.

## The backlog and the issues

[docs/BACKLOG.md](docs/BACKLOG.md) is the source of the GitHub issues. To add work, add an entry there and run `node tools/issues.mjs --apply`, which creates what GitHub does not have yet and brings existing titles and bodies up to date, then `node tools/issues.mjs --map docs/ISSUES.md`. Labels, milestones and open or closed state are set only at creation; change those on GitHub.

Each issue lists the issues it shares files with, worked out from the `owns` lines. Never work on two such issues at the same time.

When you finish an issue, close it, add the `ready` label to any issue it was the last blocker of, and move [TODO.md](TODO.md) forward so it still names the next piece of work.
