# The handbook manuscript

*The Frontier Handbook: A Storybook for Playing the Reveal*, a player's guide to the Frontier Studio
paradigm and its games, written as a storybook and rendered to
[`../../output/pdf/handbook.pdf`](../../output/pdf/handbook.pdf) by the
[docxology/template](https://github.com/docxology/template) pipeline.

| File | What it holds |
|------|---------------|
| `00_preface.md` | what the book is, the address of the published games, a first five minutes, how a chapter works, where a game is played (from a link, or in the studio's Playtest window) and the three games to begin with |
| `01_the_fog.md` ... `12_your_own_frontier.md` | the chapters, in order: the fog; three ways of seeing (above, the chase view and first person); how places wake; creatures of the hue wheel; a battle; people on the road; things you carry and tasks; reading the screen; controls; playing comfortably; saving and returning; making your own frontier from a fork |
| `13_glossary.md` | the terms, in alphabetical order, unnumbered |
| `99_references.md` | the References heading; BibTeX fills it from `references.bib` |
| `references.bib` | every cited source |
| `config.yaml` | title page, author, keywords and render toggles, read by the template |
| `preamble.md` | the LaTeX packages and the storybook look: TeX Gyre Pagella and Bonum, wide margins, loose leading |
| `AGENTS.md` | the rules for editing the manuscript |
| `MANUSCRIPT_STATUS.md` | where the manuscript stands |

Each chapter opens with a scene in the Lowlight, an invented country, and ends by pointing to the next. Chapters begin on a new page.

Each chapter, and the preface and glossary, also opens with a wide picture of its scene, and the chapters hold plates that show the real games or explain a system (a lantern's reach, a battle, the controls, what is kept). Every picture is drawn by code, from the games on disk and a small cast of original pixel art, in `tools/manuscripts/art-handbook-chapters*.mjs`; the rules for placing one are in `AGENTS.md`.

The template does not render `README.md`, `AGENTS.md` or `MANUSCRIPT_STATUS.md`.

Build and check with the commands in [`../../../README.md`](../../../README.md).
