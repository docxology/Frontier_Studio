# The architecture manuscript

*Frontier Studio: Architecture*, the technical paper about this repository, rendered to
[`../../output/pdf/architecture.pdf`](../../output/pdf/architecture.pdf) by the
[docxology/template](https://github.com/docxology/template) pipeline.

| File | What it holds |
|------|---------------|
| `00_abstract.md` ... `12_availability.md` | the sections, rendered in file-name order; see below |
| `99_references.md` | the References heading; BibTeX fills it from `references.bib` |
| `references.bib` | every cited source |
| `config.yaml` | title page, author, keywords and render toggles, read by the template |
| `preamble.md` | the LaTeX packages, the theorem-like environments and the reference macros |
| `AGENTS.md` | the rules for editing the manuscript |
| `MANUSCRIPT_STATUS.md` | where the manuscript stands |

The template does not render `README.md`, `AGENTS.md` or `MANUSCRIPT_STATUS.md`.

## The sections

Each section opens with what it establishes. The statements are numbered by the typesetter, in one run for each section; the
labels are the stable names. Figures are the paper's own diagrams, `fig_ar_*.png`, unless named otherwise.

| File | Covers | Statements (labels) | Diagrams |
|------|--------|---------------------|----------|
| `00_abstract.md` | the claim, the design, the evidence and its limits | none | none |
| `01_introduction.md` | the problem, the three promises, six contributions, related work, the terms, the notation table and the kinds of statement | none | none |
| `02_goals.md` | design goals and constraints, with the mechanism, the test and the statement that holds each | none | none |
| `03_architecture.md` | the path of a frame, the layers as a partial order and the gate, the three seams, the project and booting, games and skeletons | `def:layers`, `prop:layer-order`, `inv:headless`, `prop:gate`, `def:project`, `prop:boot` | `fig_frame`, `fig_layers`, `project` |
| `04_reveal.md` | the field and its rise, sight, deeds, the stage partition, the reveal map and its ramps, the colour function, an algorithm for one pixel, the invariants | `def:field`, `prop:field-rises`, `def:sight`, `def:deed`, `def:stages`, `lem:ramp`, `def:reveal`, `prop:reveal-monotone`, `def:colour`, `prop:gray`, `alg:pixel`, `inv:ends`, `inv:wellformed`, `inv:monotone`, `inv:ramp-order`, `inv:gray`, `inv:sight-cap`, `ppt:no-colour`, `ppt:one-colour` | `fig_stages`, `fig_curves`, `bands`, `colour` |
| `05_simulation.md` | state, intent, the step and its algorithm, maps and story, the rules, the battle as a state machine, capture, growth, saves | `def:state`, `def:intent`, `def:step`, `alg:step`, `def:story`, `lem:effectiveness`, `def:battle`, `prop:battle-machine`, `prop:capture` | `fig_hues`, `state`, `step`, `story`, `battle` |
| `06_views.md` | the view as a function, the single-writer property, the three views, the chase camera, parity | `def:view`, `ppt:single-writer`, `def:chase`, `prop:chase`, `ppt:parity` | `fig_triple`, `raycast`, `cameras` |
| `07_studio.md` | workshops, the store and the command stack, validation, the playtest, agents as authors | `def:command`, `ppt:undo` | none |
| `08_verification.md` | determinism with its proof sketch and what breaks it, digests, recordings and their replay, golden frames, the reference renderer, the gate | `prop:determinism`, `def:digest`, `def:recording`, `alg:replay`, `cor:replay` | `evidence`, `replay` |
| `09_performance.md` | the frame budget and the measured frame times | `def:budget` | none |
| `10_export.md` | export, the exported player, provenance and credits, the desktop folder, the public static site and its address | `def:export`, `prop:export` | `export` |
| `11_limitations.md` | what the evidence does not cover, what the statements leave open, what is unfinished and future work | none | none |
| `12_availability.md` | version, licence, the public site's address, how to check the claims | none | none |

## Where the numbers come from

Every number is a token. The ones only this paper needs are computed by
[`tools/manuscripts/facts-architecture.mjs`](../../../../../tools/manuscripts/facts-architecture.mjs), called from
`computeFacts()`. The frame times are read from
[`tools/manuscripts/measurements.json`](../../../../../tools/manuscripts/measurements.json), which
`node tools/manuscripts/measure.mjs` rewrites by timing the repository's benchmark three times and a gradient scene
the benchmark lacks; run it to refresh them, then render again.

The statement count and the diagram count of the abstract are tokens too, computed by the same file from the sections and from
`tools/manuscripts/figure-files.mjs`, as are the layer ranks, the import statements of the tree and the ones the gate's pattern
does not match.

## Where the diagrams come from

The paper's own diagrams are drawn by `tools/manuscripts/art-architecture-diagrams.mjs`, which merges the modules
`art-architecture-diagrams-reveal.mjs`, `-sim.mjs`, `-world.mjs` and `-tree.mjs`, all over `art-architecture-diagrams-kit.mjs`. The
step diagram checks the order of the calls in `src/sim/step.ts`, the state diagram reads the fields of `GameState`, the battle diagram
the phases and outcomes of `src/rules/battle.ts`, the camera diagram calls `chaseCamera`, and the tree diagrams read the game folder,
the layer table and the test counts from disk; each stops with a sentence when the source no longer says what it draws.

Build and check with the commands in [`../../../README.md`](../../../README.md); the machinery is
described in [`../../../../tools/manuscripts/`](../../../../../tools/manuscripts/).
