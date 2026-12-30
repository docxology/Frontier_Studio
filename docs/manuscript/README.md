# The manuscripts

Two manuscripts about Frontier Studio render to PDF through the
[docxology/template](https://github.com/docxology/template) pipeline, each as its own lane:

| Manuscript | Lane in the template | What it is | PDF |
|---|---|---|---|
| [`Frontier_Studio_Architecture/`](Frontier_Studio_Architecture/README.md) | `Frontier_Studio_Architecture` | the technical paper: one simulation and three views, the reveal contract, layers, rules as data, the studio, verification | `Frontier_Studio_Architecture/output/pdf/architecture.pdf` |
| [`Frontier_Studio_Handbook/`](Frontier_Studio_Handbook/README.md) | `Frontier_Studio_Handbook` | a storybook player's guide to the paradigm and its games, warm serif type and wide margins | `Frontier_Studio_Handbook/output/pdf/handbook.pdf` |

The prose of both is written by the authors. What lives here is the machinery that keeps their numbers, figures and PDFs
bound to the code.

## Repository companion

[Frontier Studio: One Simulation, Three Views](01_project_to_player.md) follows the Starter project from the studio to a CPU drawing and shows how to reproduce the figure. [Config](config.yaml) declares the PDF and HTML editions. The accompanying [verification notes](03_verification.md) link the headless evidence to the current testing guide.

Use a separate [Template checkout](https://github.com/docxology/template/tree/87704feae0a4490ef7dad9c931d268e8c30273c2), at commit `87704feae0a4490ef7dad9c931d268e8c30273c2`. Install Template's declared Python version and rendering tools, including Pandoc with pandoc-crossref and XeLaTeX. Run this from your Frontier Studio checkout with the companion files committed and replace the example Template path with its location.

```sh
template=/absolute/path/to/template
git -C "$template" checkout --detach 87704feae0a4490ef7dad9c931d268e8c30273c2
(cd "$template" && uv sync --locked --no-dev)
mkdir -p "$template/projects/working"
lane="$template/projects/working/frontier-studio"
git worktree add --detach --no-checkout "$lane" HEAD
git -C "$lane" sparse-checkout set --no-cone '/docs/manuscript/*.md' '/docs/manuscript/config.yaml' '/output/figures/*'
git -C "$lane" checkout --detach HEAD
(
  cd "$template"
  .venv/bin/python scripts/pipeline/stage_03_render.py --project working/frontier-studio
  .venv/bin/python scripts/pipeline/stage_04_validate.py --project working/frontier-studio
)
```

The sparse worktree includes the committed companion inputs and its figure registry. It keeps the two published books in their own build lanes. Read `output/pdf/frontier-studio_combined.pdf`, `output/web/index.html` and `output/reports/validation_report.json` inside that worktree. The two books use the lane-specific build below.

## Layout

```
docs/manuscript/
  README.md                         this file
  .gitignore                        admits the combined PDF to Template validation
  <lane>/                           a project-shaped directory whose name matches its Template lane
    README.md, AGENTS.md
    scripts/z_generate_manuscript_variables.py   the template's hydration hook (a pointer at tools/manuscripts/hydrate.py)
    docs/manuscript/                the manuscript the template renders
      config.yaml                   title page, author, keywords; the version is the token {{VERSION}}
      preamble.md                   the LaTeX preamble (the handbook's storybook look lives here)
      references.bib                every cited source
      NN_name.md                    the sections, in file-name order; 99_references.md is last
      README.md, AGENTS.md, MANUSCRIPT_STATUS.md     guidance; the template never renders these
    output/                         what the build writes, tracked: figures, hydrated sections, data, reports, the PDFs (LaTeX's own log and auxiliary files are not)
tools/manuscripts/
  facts.mjs                         the single source of every number, and the check
  facts-architecture.mjs            the numbers only the architecture paper states
  measure.mjs, measurements.json    the frame times the architecture paper states, measured on demand and recorded
  figures.mjs, figure-files.mjs     the figures and the list of what each shows
  build.py                          renders through the template (standard library only)
  hydrate.py                        hydrates tokens with the template's own writer
  paths.mjs                         where each manuscript lives
  franchise.sha256                  digests the franchise-name check looks up
tests/manuscripts.test.ts           the tests for all of it
```

Why `docs/manuscript/`: the template resolves a project's manuscript from `manuscript/` or from `docs/manuscript/`, and a
section placed two folders below the project root names a figure as `../../output/figures/<name>.png` both in the source
and in the hydrated copy under `output/manuscript/`, which sits one level deeper. The pattern is the one Cascadian
Synergetics uses.

## Commands

Run all of them from the repository root.

| Command | What it does |
|---|---|
| `node tools/manuscripts/facts.mjs --check [name\|all]` | the text checks (below); also run by `npm run check` as the check named "manuscripts" |
| `node tools/manuscripts/facts.mjs --tokens` | the token map, as JSON |
| `node tools/manuscripts/facts.mjs --table` | the tokens as a Markdown table with the source each is read from |
| `node tools/manuscripts/facts.mjs --hydrate <manuscript dir> <out dir>` | the sections with every token replaced |
| `node tools/manuscripts/figures.mjs [name\|all] [--out DIR]` | draw the figures into `<lane>/output/figures/` (or `DIR/<name>/`) |
| `python3 tools/manuscripts/build.py [architecture\|handbook\|all]` | check, draw, hydrate, render, copy, stamp |
| `python3 tools/manuscripts/build.py --check [name\|all]` | render nothing; fail when a PDF is missing or was rendered from older sources |
| `node tools/manuscripts/facts.mjs --stale [name\|all] [--required]` | the same comparison, from Node |

`build.py` needs a docxology/template checkout with its own `.venv` (`--template-root PATH`, else `$TEMPLATE_ROOT`, else
`Public/template` beside `Private/` in the vault), Node, XeLaTeX with BibTeX, Pandoc with pandoc-crossref, and poppler's
`pdfinfo` for the page count. **The render must run outside the Bash sandbox**: the template reads files the sandbox
denies. The build creates the lane, a relative symlink `<template>/projects/working/<lane>` to `docs/manuscript/<lane>`
(the template ignores everything under `projects/`), and changes nothing else in the template; it fails if the
template's working tree reads differently after the render.

The steps of one build are: the facts check; the figures; the template's hydration of the tokens into
`output/manuscript/`; a parity check of that against `facts.mjs --hydrate` (the tested implementation), byte for byte;
the template's `stage_03_render.py --skip-manuscript-hydration`; the lane-named combined PDF; and
the copy to `<name>.pdf` with its stamp. The figure generator writes `output/figures/figure_registry.json` for Template validation. Every step's own output and exit status reach the terminal; a failing step stops the build with exit code
two and names the command.

## The numbers

A number a manuscript prints that the repository computes or pins is a token such as `{{STAGE_SPECTRUM}}`, computed by
`computeFacts()` in `tools/manuscripts/facts.mjs` from the source that owns it: the reveal tuning, the layer table in
`tools/boundaries.mjs`, the rule constants under `src/rules/`, `package.json`, the test folder, the golden files, the
benchmark's budget, the workshop list, the story-step schema and the starter project's data.
`node tools/manuscripts/facts.mjs --table` lists every token with its value and source. The tests count declared tests
statically (`it(` and `test(` calls), so `TEST_CASES` is lower than the runner's count where one declaration runs many
cases.

To add a token, add one line to `computeFacts()`:

```js
fact('maxLevel', s(MAX_LEVEL), 'MAX_LEVEL in src/rules/creature.ts');
```

The camelCase key becomes the UPPER_SNAKE token. Read the value from the module or file that owns it, never repeat a
constant. A test in `tests/manuscripts.test.ts` should compare it with its source independently.

### What the check forbids

`node tools/manuscripts/facts.mjs --check` fails on:

- **a typed number.** Outside mathematics no digit may appear in prose, in headings, in table cells or in figure
  captions; write a design constant as a word (two views, three seams). Inside mathematics a single digit is notation
  and a number of two or more digits, or a decimal, must be a token. Not counted: code spans and fenced code, comments,
  tokens, link and image targets, labels, citations, addresses, a table's rule line, a typed section number at the start
  of a heading, and an ordered-list marker;
- **an unknown token**, in a section;
- **a bibliography entry that is never cited**, **a citation with no entry**, a **label** that is cited but not declared
  or declared twice, and a DOI that is not shaped like one;
- **a figure that is not drawn**: an image must live under `../../output/figures/` and be listed in `figure-files.mjs`;
- **an unlabelled display equation**, a section that does not start with a level-one heading, and a section file whose
  name is not `NN_name.md`;
- **a config that disagrees with the repository**: the version fields must be `{{VERSION}}` (or equal
  `package.json`'s `manuscriptVersion`), `release_status` must be `unreleased` with empty publication fields, or `released` with the published version, both DOIs and the record's address, the author must be Daniel Ari Friedman, a title must exist,
  and no other token may appear;
- **a name the franchise patterns catch** in any text file of a manuscript. The repository names no one else's game, so
  the committed list, `tools/manuscripts/franchise.sha256`, holds only SHA-256 digests of plain one-to-three word
  phrases; every phrase of every line is hashed and looked up, and a hit prints its file and line. A person can add
  regular expressions, one to a line, in a file outside the repository named by `FRONTIER_FRANCHISE_PATTERNS`. The list is
  a net, not a proof: it catches what it lists. Ordinary English words are left out on purpose. Add a digest with
  `node -e "import('./tools/manuscripts/facts.mjs').then(m => console.log(m.patternDigest(process.argv[1])))" "a phrase"`.

### PDF fingerprint gate

From the repository root, use `python3 tools/manuscripts/build.py --check all` to check both PDFs. The
[build script](../../tools/manuscripts/build.py) compares each PDF and the current manuscript-input fingerprint with the
record beside the PDF. The fingerprint covers the manuscript sources, their hydrated token values, and the figure pixels.
This gate renders nothing and fails for a missing or stale PDF. The manuscript test in `npm run check` checks source text.
`npm run ci` runs that source gate in a clean export. Run the PDF fingerprint gate separately.

The current review PDFs and records live in each lane's `output/pdf/`, and the rest of what the build wrote for them is tracked beside them in `output/`: the figures as drawn, the sections with their tokens filled in (`output/manuscript/`), the token values (`output/data/`), the combined Markdown and LaTeX, and the combined PDF. A render rewrites all of it, so commit `output/` whole after one. Only LaTeX's log and auxiliary files stay out, because they name folders of the machine that rendered and differ on every run. Earlier review PDFs and their paired records are in the [historical archive](historical-review-pdfs/README.md).

## The figures

The shared and lane-specific figures are drawn by `tools/manuscripts/figures.mjs` and encoded by the [shared PNG helper](../TESTING.md). The inventory and lane assignments live in [`figure-files.mjs`](../../tools/manuscripts/figure-files.mjs). The table below describes the shared figures. The real views draw the pictures of the game from the starter project; the chart is computed from
`reveal()`; the layer diagram is read from `tools/boundaries.mjs`; the wheel is read from the starter project's data. The
same code gives the same figure bytes (`tests/manuscripts.test.ts` runs it twice and compares).

| File | Shows |
|---|---|
| `fig_stages.png` | the five reveal stages, left to right, in the top-down view (upper row) and the first-person view (lower row) at the same place |
| `fig_views.png` | the same scene in the top-down and first-person views, from the same game state |
| `fig_triple.png` | the same scene in the top-down, chase and first-person views, from the same game state |
| `fig_curves.png` | texel count, mist, saturation, hue span and metallic strength against exploration, from `reveal()`, with the stage starts marked |
| `fig_layers.png` | the layers of `src/` and the imports each may make, redundant arrows removed, headless layers marked |
| `fig_frame.png` | the path of a frame and a step: input to intent, the step as the only writer of the state, a view reading the state into a frame |
| `fig_hues.png` | the hue wheel with the starter's species placed on it, region signature hues on ticks, achromatic species in the centre |

To add one, draw it in `figures.mjs`, add its line to `figure-files.mjs`, and place it in a section with a path from
`../../output/figures/` and a `{#fig:...}` label.

## Citations

Each manuscript has its own `references.bib`; cite as `[@key]`. Every entry must be cited and every citation must have an
entry. Cite only works that exist, give a DOI only when it has been resolved through doi.org, and take the fields from the
record it returns. The keys available:

| Manuscript | Keys |
|---|---|
| architecture | `parnas1972`, `smith1978hsl`, `hunicke2004mda`, `blinn1977`, `machado2009`, `bayer1973`, `krasner1988`, `nystrom2014`, `fiedler2004`, `amanatides1987`, `williams1983` |
| handbook | `hunicke2004mda` |

## Book editions

`package.json` records the shared paper and handbook edition in
`manuscriptVersion`. Their `{{VERSION}}` token and PDF receipts read
this field. Software development and the repository companion use
`version`. Updating the software leaves both book identities intact.

For an authorized new edition, preserve the previous PDFs, records and tag.
Update `manuscriptVersion` and both publication configurations together.
Each released book needs a matching `last_published_version`, its own
version DOI and record URL, and its concept DOI. Update the corresponding
citations. Verify the records with the maintainer before publishing.
An unreleased draft must leave the publication fields empty.

Run `node tools/manuscripts/facts.mjs --check all`, then rebuild both books
with `python3 tools/manuscripts/build.py all` from the documented environment.
Stamping checks both publication configurations and rejects assigning a new
edition to the previous PDF bytes. Verify the regenerated files with
`node tools/manuscripts/facts.mjs --stale all --required` before review.

## The template contract

- **Config.** The template reads `config.yaml` literally and rejects a surviving token, so the build resolves the one
  token it allows, `{{VERSION}}`, in the copy the renderer reads (`output/manuscript/config.yaml`). The template keeps a
  resolved copy whose source still carries a token. See [Book editions](#book-editions).
- **Preamble.** `preamble.md` holds a fenced `latex` block. It declares the theorem environments and `listings` the template
  looks for, and only packages the template already loads. The handbook sets TeX Gyre Pagella and TeX Gyre Bonum through
  `fontspec` (which `unicode-math` loads under XeLaTeX), restyles headings with the kernel's `\@startsection`, and widens
  the margins; the face names are the files shipped in a standard TeX Live.
- **Sections.** Pandoc with pandoc-crossref: `{#sec:...}`, `{#fig:...}`, `{#tbl:...}` and `{#eq:...}` labels, referenced as
  `[@sec:...]`. Never open a sentence with a reference. A level-one heading starts each file;
  `{.unnumbered}` suits the abstract and the preface.
- **Guidance files.** `README.md`, `AGENTS.md` and `MANUSCRIPT_STATUS.md` in `docs/manuscript/` are never rendered or
  hydrated.

## Not covered

- A render needs LaTeX and the template; `npm run check` and the tests do not render.
- The figures are byte-reproducible for one Node version on one platform; the stale check hashes pixels, so it does not
  depend on PNG compression.
- The manuscript facts and figures read starter data from `games/starter/`. Changes to those inputs can affect the counts and figure fingerprints.

## Repository-standard render path

`docs/manuscript/config.yaml` lists the canonical ordered section `files` for the docxology public-repository standard. Validate and render an offline Markdown/HTML edition with `python scripts/render_manuscript.py --root . --validate-only` and `python scripts/render_manuscript.py --root . --formats md,html`; rendered output and `render_manifest.json` go to `output/manuscript/` and are regenerable.
The manuscript sections are plain Markdown listed in `docs/manuscript/config.yaml`; `python scripts/render_manuscript.py --root . --formats md,html` renders them offline with a digest manifest. The richer architecture paper lives under `docs/manuscript/Frontier_Studio_Architecture/`.

