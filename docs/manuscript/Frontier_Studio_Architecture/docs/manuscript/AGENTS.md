# Rules for the architecture manuscript

These hold for every file in `docs/manuscript/Frontier_Studio_Architecture/docs/manuscript/` that the template renders.
The shared rules are in [`../../../README.md`](../../../README.md); this file states them for the
architecture paper.

- **No typed numbers.** A number the repository computes or pins is a token, `{{NAME}}`, from
  `node tools/manuscripts/facts.mjs --table`. Outside mathematics no digit may be typed at all;
  write a design constant as a word (two views, three seams). Inside mathematics a single digit is
  notation; a number of two or more digits, or a decimal, is a result and must be a token. Section
  titles and figure captions follow the same rule.
- **New numbers start in code.** Add one `fact(...)` line, computed from the source that owns the number: to
  `tools/manuscripts/facts-architecture.mjs` when only this paper states it, otherwise to `computeFacts()` in
  `tools/manuscripts/facts.mjs`. An address in an autolink (`<https://...>`) is not a typed number.
- **Claims trace to the repository or a citation.** Describe what the code does, not what it might
  do. Cite only works that exist, with their DOI only when it is certain.
- **Every citation resolves, every entry is cited.** Each `[@key]` needs an entry in
  `references.bib`, and each entry must be cited.
- **Figures are drawn from the code** by `tools/manuscripts/figures.mjs`; place one with
  `../../output/figures/<name>.png` and a `{#fig:...}` label. The names are listed in
  `tools/manuscripts/figure-files.mjs`.
- **Section files** are named `NN_name.md`: two digits, then a lower-case name; `99_references.md`
  is last. Each starts with a level-one heading carrying a `{#sec:...}` label.
- **Every display equation is numbered**: follow each `$$ ... $$` with an `{#eq:name}` label.
  Never open a sentence with a reference to a section, figure or equation.
- **Pages.** `config.yaml` turns off a page break after each section; the paper runs on. Tables name tests and files in
  short forms and give wide columns to code, because a code span does not break at a hyphen.
- **`config.yaml`** carries the version as `{{VERSION}}`, hydrated from `package.json`;
  `release_status` stays `unreleased` until a release has a record.
- **Everything is original.** No franchise or commercial game names anywhere; say "creature-collecting
  adventure" and "first-person view". The check refuses names its digest list recognises.
- **Render after a change** with `python3 tools/manuscripts/build.py architecture`; the check
  `python3 tools/manuscripts/build.py --check architecture` fails on a PDF rendered from older sources.
