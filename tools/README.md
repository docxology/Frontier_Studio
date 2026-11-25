# tools

The command-line tools: the gate, local CI, the build, export and packaging, the `frontier` command for agents, generators for maps and art, golden-frame and recording upkeep, and the backlog sync. All are plain Node `.mjs` with no dependencies, except the two Python scripts under `manuscripts/`; some import `src/` directly because Node strips types. Each command, option and exit status is documented in [docs/CLI.md](../docs/CLI.md), and the gate and its checks in [docs/TESTING.md](../docs/TESTING.md); this guide only says what each file is. Every command starts by checking the Node version (`requireNode`, from `lib.mjs`) so a wrong Node fails with a sentence.

| File | What it is |
|------|------------|
| `check.mjs` | The gate (`npm run check`): toolchain pin, layer rules, asset and art provenance, backlog, schema, string tables, document links, templates, tests, build, export, types. Prints `ok`, `FAIL` or `skip`; exits non-zero on a `FAIL`. |
| `ci.mjs` | Local CI (`npm run ci`): runs the gate on a clean export of one commit and refuses any skipped check; `--rev` picks the commit, `--receipt-dir` writes a receipt. `.githooks/pre-push` calls it for every commit pushed. |
| `boundaries.mjs` | The layer table (`LAYERS`, `HEADLESS`) and `checkBoundaries`, which the gate runs on every `.ts` file in `src/`. |
| `doc-links.mjs` | Checks that every relative link in the root's Markdown files and under `docs/` resolves; prints each broken link. |
| `provenance.mjs` | The provenance record check, shared by the gate (`assets/`, `projects/*/art/`) and the exporter. |
| `schema.mjs` | Writes `docs/project.schema.json` from `src/content/schema.ts`; `--check` fails when the tracked file is stale. |
| `build.mjs` | The static build (`npm run build`): strips types file by file into `dist/`, nothing bundled. |
| `serve.mjs` | The development server (`npm run dev`): serves the repository and strips types as it sends `.ts` files; port 5173, `PORT` or an argument. |
| `export.mjs` | Exports a project as a standalone game: only the modules reachable from `src/player/main.ts`, the project folders it names, credits; deterministic. See [docs/EXPORT.md](../docs/EXPORT.md). |
| `package/package.mjs` | Packages an export as a desktop folder: one HTML file that opens from `file://`, launcher scripts and a Node-only server. |
| `package/bundle.mjs` | Turns the export's ES modules and data files into one classic script; anything outside its small fixed import shape is an error. |
| `package/launchers.mjs` | The fixed text of the launcher scripts and the folder's `README.txt`. |
| `package/serve.template.mjs` | The tiny static server copied into the desktop folder as `serve.mjs`; listens on 127.0.0.1 only. |
| `frontier.mjs` | The studio without a browser, for agents: `validate`, `render`, `play`, `info`, and `new`, `export` and `package` delegating to their tools. |
| `new-project.mjs` | Makes a project from a template under `templates/` or from `starter`, validated before it is written. |
| `project.mjs`, `project.d.mts` | Reading a project folder from disk for the tools and tests, with its type declarations. |
| `png.mjs`, `png.d.mts` | PNG reading and writing, re-exported from `tests/support/png.ts`, with declarations. |
| `lib.mjs` | Shared by the tools: `ROOT`, `walk`, `isMain`, and the Node and toolchain pin checks. |
| `bake-map.mjs` | Runs a world generator and writes the result as a map file, keeping hand-authored entities, warps, zones and stamps from an existing file. |
| `paint-encounters.mjs` | Paints encounter zones onto a map's encounter layer from the ground kind and region. |
| `draw-tiles.mjs` | Draws the starter's tileset as data into `projects/starter/art/frontier-tiles.png`; `--check` compares the file with a fresh drawing. |
| `golden.mjs` | Golden frames: compares fresh renders of fixed scenes with `tests/golden/`; `--record` re-records on purpose. |
| `reveal-golden.mjs` | Compares the reveal contract with `tests/reveal.golden.json`; `--record` rewrites it. |
| `rerecord.mjs` | Re-stamps the stored digest of every committed recording after a deliberate change of behaviour. |
| `access-check.mjs` | Shows that the stages stay distinguishable without colour and lists touching regions whose hues are too close under common colour-vision deficiencies; exits 1 on a failure. |
| `bench.mjs` | Times both views over a fixed scene and fails when a frame exceeds its budget by half. See [docs/PERFORMANCE.md](../docs/PERFORMANCE.md). |
| `manuscripts/build.py` | Renders a manuscript to a PDF through docxology/template (`architecture`, `handbook` or `all`): runs the facts check, draws the figures, links the manuscript in as a template lane, hydrates and renders, then stamps the PDF; `--check` renders nothing and exits 1 when the recorded PDF is missing or stale. |
| `manuscripts/facts.mjs` | The one source of every number the manuscripts print, as `{{TOKEN}}`s computed from the code and data; `--check` fails on a typed number, an unknown token or figure, or an uncited reference; `--hydrate` writes the sections with tokens replaced; `--digest`, `--stamp` and `--stale` bind a rendered PDF to its sources. |
| `manuscripts/figures.mjs`, `manuscripts/figure-files.mjs` | Draws the manuscripts' figures with the repository's own views and curves; `figure-files.mjs` lists the figures a manuscript may place. |
| `manuscripts/hydrate.py` | Replaces the tokens in a manuscript's sections, run on the template's interpreter. |
| `manuscripts/franchise.sha256` | The digest list that `facts.mjs --check` uses to refuse names of existing commercial games. |
| `issues.mjs` | Reads `docs/BACKLOG.md`, checks it, and with `--apply` creates or updates the GitHub issues; `--map` writes `docs/ISSUES.md`. |

## Before you change it

- A new check goes in `check.mjs` as one `run(name, fn)` line whose function returns a sentence per problem; `ci.mjs` then covers it too.
- `boundaries.mjs` and `docs/ARCHITECTURE.md` change together.
- Markdown files under `src/`, `tools/` and `tests/` are not read by `doc-links.mjs`, so check their links by hand.
