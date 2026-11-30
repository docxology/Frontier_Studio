# tools

The command-line tools: the gate, local CI, the build, export and packaging, the `frontier` command that operates any game folder, the scripted whole-game player, generators for maps, golden-frame and recording upkeep, and the backlog sync. A tool that takes a game takes its id or folder; none names a game, and the one default is `studio.json` at the root. The command-line tools are Node `.mjs` files and include the shared PNG helper from [tests/support](../tests/README.md). The manuscript tools additionally use Python. Some tools import `src/` directly because Node strips types. Each command, option and exit status is documented in [docs/CLI.md](../docs/CLI.md), and the gate and its checks in [docs/TESTING.md](../docs/TESTING.md); this guide only says what each file is. Every command starts by checking the Node version (`requireNode`, from `lib.mjs`) so a wrong Node fails with a sentence.

| File | What it is |
|------|------------|
| `check.mjs` | The gate (`npm run check`): toolchain pin, layer rules, asset and game-art provenance, backlog, schema, string tables, manuscripts, document links, the engine reference and its stability marks, skeletons, `frontier test` on every game, tests, build, export, types. The slow checks run in worker processes at the same time as the quick ones; it prints `ok`, `FAIL` or `skip` in a fixed order, then the time of each check and the total against the budget in `docs/TESTING.md`; exits non-zero on a `FAIL`. `--list` and `--only <id>...` name and choose checks. |
| `ci.mjs` | Local CI (`npm run ci`): runs the gate on a clean export of one commit and refuses any skipped check; `--rev` picks the commit, `--receipt-dir` writes a receipt. `.githooks/pre-push` calls it for every commit pushed. |
| `boundaries.mjs` | The layer table (`LAYERS`, `HEADLESS`) and `checkBoundaries`, which the gate runs on every `.ts` file in `src/`. |
| `imports.mjs` | `scanImports`: the one reader of imports and re-exports, a small tokenizer that sees a statement split over lines, shared by `boundaries.mjs` and `export.mjs`; and the tokenizer itself, which `engine-bundle.mjs` uses to join modules. |
| `engine-bundle.mjs` | The engine as one file (`frontier engine [outDir]`): the modules reachable from `src/engine/index.ts` joined into `frontier-engine.js`, an ES module, with `frontier-engine.d.ts`; deterministic. Also reads the engine's surface and the stable or experimental marks of `docs/COMPOSING.md`, and `checkEngine`, the gate's check of them. |
| `api-docs.mjs` | Writes `docs/API.md` from `src/engine/index.ts` through the TypeScript compiler (every export, its signature, its one-line comment, its stability); `--check` fails when the file is stale. |
| `doc-links.mjs` | Checks that every relative link in the root's Markdown files, under `docs/` (a manuscript's rendered output excepted) and in the guides under `games/` resolves; prints each broken link. |
| `provenance.mjs` | The provenance record check, shared by the gate (`assets/`, `games/*/art/`), `frontier test` and the exporter. |
| `schema.mjs` | Writes `docs/project.schema.json` from `src/content/schema.ts`; `--check` fails when the tracked file is stale. |
| `build.mjs` | The static build (`npm run build`): strips types file by file into `dist/`, copies the games (without their `build/` folders) and writes `games/index.json`; nothing bundled. |
| `studio-api.mjs` | The studio's local routes under `/_studio/` (the Export workshop's check and write, the new-game wizard's options and make), each a call to `export.mjs`, `package/`, `site.mjs` or `new-game.mjs`; loopback only, games named by id under `games/`. |
| `serve.mjs` | The development server (`npm run dev`): serves the repository, strips types as it sends `.ts` files, answers `games/index.json` from the folders and hands `/_studio/` to `studio-api.mjs`; the port is a default, `PORT` or an argument. Also exports `startStudioServer` and `startPlayerServer`, which `frontier studio` and `frontier serve` use. |
| `export.mjs` | Exports a game as a standalone game: only the modules reachable from `src/player/main.ts`, the project folders it names, credits, and the licence files (`LICENSE`, `NOTICE`); deterministic. See [docs/EXPORT.md](../docs/EXPORT.md). |
| `site.mjs` | The public site (`frontier site`): each game exported under `games/<id>/` with a link back, the studio's static build under `studio/`, a landing page with a picture of every game drawn by the real top-down view, the licence and, when rendered, the manuscripts' PDFs; `--check` verifies it, `--branch-tree` prepares a `gh-pages` root and prints how to publish it, and `--repo` names the source link (an address, or `none`). It contacts nothing and publishes nothing. Everything is relative, so it serves from a sub-path. See [docs/EXPORT.md](../docs/EXPORT.md), "A public site". |
| `package/package.mjs` | Packages an export as a desktop folder: one HTML file that opens from `file://`, launcher scripts and a Node-only server. |
| `package/bundle.mjs` | Turns the export's ES modules and data files into one classic script; anything outside its small fixed import shape is an error. |
| `package/launchers.mjs` | The fixed text of the launcher scripts and the folder's `README.txt`. |
| `package/serve.template.mjs` | The tiny static server copied into the desktop folder as `serve.mjs`; listens on 127.0.0.1 only. |
| `frontier.mjs` | One command line that operates any game folder, for agents and people: `validate`, `info`, `warnings`, `doctor`, `film`, `test`, `play`, `playthrough`, `render`, `serve`, `studio`, `export`, `package`, `site`, `build`, `new` (from a skeleton, or `--from <game>`), `fork`, `list` and `coverage`. |
| `games.mjs`, `games.d.mts` | Where games live (`games/<id>/`), `resolveGame` (an id or a folder to a game), the default game from `studio.json`, and the index of games the studio lists. |
| `coverage.mjs` | Which features of the format a game uses, derived from the schema and the story definitions so the list cannot go stale (a region with music of its own is one of the features); `frontier coverage [game]` prints one game's list or a table of every game, with `--json`. |
| `game-test.mjs` | The checks `frontier test` runs on a game folder: project, strings, art records, every recording replayed, the playthrough plan, and the game's own `checks.mjs`. |
| `playthrough/` | The scripted player that plays a whole game from a plan the game supplies (`games/<id>/playthrough.mjs`): `index.mjs` runs the plan and writes one recording per view the plan lists, `goals.mjs` holds the goal builders (walk, talk, challenge, train; a challenge or a training takes the encounter zone to train in), `driver.mjs` the path-finding (which follows a warp to a tile of the same map), interaction, dialogue, battle and rest policies and the recorder. |
| `new-game.mjs` | Makes a game under `games/` from a skeleton under `templates/` or as a fork of any game, validated before it is written, with a README for the new id. |
| `project.mjs`, `project.d.mts` | Reading a game folder from disk for the tools and tests, with its type declarations. |
| `png.mjs`, `png.d.mts` | PNG reading and writing, re-exported from `tests/support/png.ts`, and the animated PNG (`encodeApng`, `decodeApng`: a first frame, then the box that changed in each later one), with declarations. |
| `film.mjs` | Films a recording (`frontier film`, and the cards of the public site): replays it and draws it as it goes into an animated PNG and a strip of stills, deterministically, and refuses a recording that no longer ends in its digest. |
| `lib.mjs` | Shared by the tools: `ROOT`, `walk`, `isMain`, and the Node and toolchain pin checks. |
| `bake-map.mjs` | Runs a world generator and writes the result as a map file of a game, keeping hand-authored entities, warps, zones, stamps and heights from an existing file. |
| `paint-encounters.mjs` | Paints encounter zones onto a map's encounter layer from the ground kind and region. |
| `gl-compare.html`, `gl-compare.mjs` | The page that draws each scene of `src/gl/compare.ts` with the software view and with the WebGL2 view of a real browser, side by side with their difference and D-02's verdict (`/tools/gl-compare.html?game=<id>` on the studio server). See [docs/GL.md](../docs/GL.md). |
| `golden.mjs` | Golden frames: compares fresh renders of fixed scenes in the three views with `tests/golden/`; `--record` re-records on purpose. |
| `reveal-golden.mjs` | Compares the reveal contract with `tests/reveal.golden.json`; `--record` rewrites it. |
| `rerecord.mjs` | Re-stamps the stored digest of every recording of every game after a deliberate change of behaviour. |
| `access-check.mjs` | Shows that the stages stay distinguishable without colour and lists touching regions whose hues are too close under common colour-vision deficiencies; exits 1 on a failure. |
| `bench.mjs` | Times the three views over a fixed scene of the default game and fails when a frame exceeds its budget by half. See [docs/PERFORMANCE.md](../docs/PERFORMANCE.md). |
| `manuscripts/build.py` | Renders a manuscript to a PDF through docxology/template (`architecture`, `handbook` or `all`): runs the facts check, draws the figures, links the manuscript in as a template lane, hydrates and renders, then stamps the PDF; `--check` renders nothing and exits 1 when the recorded PDF is missing or stale. |
| `manuscripts/paths.mjs` | Where each manuscript lives (`docs/manuscript/Frontier_Studio_Architecture` and `docs/manuscript/Frontier_Studio_Handbook`), shared by the other manuscript tools and `doc-links.mjs`. |
| `manuscripts/facts.mjs` | The one source of every number the manuscripts print, as `{{TOKEN}}`s computed from the code and data; `--check` fails on a typed number, an unknown token or figure, or an uncited reference; `--hydrate` writes the sections with tokens replaced; `--digest`, `--stamp` and `--stale` bind a rendered PDF to its sources. |
| `manuscripts/facts-architecture.mjs` | The numbers only the architecture manuscript states, as facts for `facts.mjs`, each read from the code, data or test that owns it. |
| `manuscripts/measure.mjs`, `manuscripts/measurements.json` | Records the frame times the architecture manuscript states (on demand, because timing depends on the machine) and the committed record the manuscript's tokens read. |
| `manuscripts/figures.mjs`, `manuscripts/figure-files.mjs` | Draws the manuscripts' figures with the repository's own views and curves, once per process (the drawing is shared by every digest and test in it); `figure-files.mjs` lists the figures a manuscript may place. |
| `manuscripts/hydrate.py` | Replaces the tokens in a manuscript's sections, run on the template's interpreter. |
| `manuscripts/franchise.sha256` | The digest list that `facts.mjs --check` uses to refuse names of existing commercial games. |
| `issues.mjs` | Reads `docs/BACKLOG.md`, checks it, and with `--apply` creates or updates the GitHub issues; `--map` writes `docs/ISSUES.md`. |

## Before you change it

- A game's own build, art drawing, playthrough plan and checks live in its folder (`games/<id>/build/`, `playthrough.mjs`, `checks.mjs`), not here; the studio's tools stay game-neutral, and `tests/games.test.ts` fails a tool that names a game.

- A new check goes in `check.mjs` as one entry of `CHECKS` (an id, the line it prints, `slow: true` when it deserves a process of its own, and a `run` that returns a sentence per problem); `ci.mjs` then covers it too, and `docs/CLI.md` names it.
- `boundaries.mjs` and `docs/ARCHITECTURE.md` change together.
- Markdown files under `src/`, `tools/` and `tests/` are not read by `doc-links.mjs`, so check their links by hand.
