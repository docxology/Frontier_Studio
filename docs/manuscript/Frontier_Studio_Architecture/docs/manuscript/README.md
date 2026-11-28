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
| `preamble.md` | the LaTeX packages |
| `AGENTS.md` | the rules for editing the manuscript |
| `MANUSCRIPT_STATUS.md` | where the manuscript stands |

The template does not render `README.md`, `AGENTS.md` or `MANUSCRIPT_STATUS.md`.

## The sections

| File | Covers |
|------|--------|
| `00_abstract.md` | the claim, the design, the evidence and its limits |
| `01_introduction.md` | the problem, the three promises, the contributions, related work, the terms |
| `02_goals.md` | design goals and constraints, with the mechanism that holds each and its cost |
| `03_architecture.md` | the path of a frame (a figure), the layers and import rules (a table and a figure), the three seams, the project format, games and skeletons |
| `04_reveal.md` | exploration, sight, deeds, the stages, the reveal function and its curves, colour, detail, mist, metallic, smoothing, region palettes, things, moments, access, sound, invariants |
| `05_simulation.md` | state, intents, the fixed step, maps, story, creatures, battles and capture, growth in play, saves |
| `06_views.md` | the three views, how they are switched and share one simulation, and the parity guarantee |
| `07_studio.md` | workshops, the store and command stack, validation, the playtest, agents as authors |
| `08_verification.md` | determinism, digests, recordings (including a whole-game recording of every game in each of the three views), golden frames, the reference renderer, the gate |
| `09_performance.md` | the frame budget and the measured frame times |
| `10_export.md` | export, the exported player, provenance and credits, the desktop folder, the public static site and its address |
| `11_limitations.md` | what the evidence does not cover, what is unfinished and future work, taken from the open backlog entries |
| `12_availability.md` | version, licence, the public site's address, how to check the claims |

## Where the numbers come from

Every number is a token. The ones only this paper needs are computed by
[`tools/manuscripts/facts-architecture.mjs`](../../../../../tools/manuscripts/facts-architecture.mjs), called from
`computeFacts()`. The frame times are read from
[`tools/manuscripts/measurements.json`](../../../../../tools/manuscripts/measurements.json), which
`node tools/manuscripts/measure.mjs` rewrites by timing the repository's benchmark three times and a gradient scene
the benchmark lacks; run it to refresh them, then render again.

Build and check with the commands in [`../../../README.md`](../../../README.md); the machinery is
described in [`../../../../tools/manuscripts/`](../../../../../tools/manuscripts/).
