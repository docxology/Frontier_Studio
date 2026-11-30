# Rules for the handbook manuscript

These hold for every file in `docs/manuscript/Frontier_Studio_Handbook/docs/manuscript/` that the template renders.
The shared rules are in [`../../../README.md`](../../../README.md); this file states them for the
handbook.

- **The voice is a storybook's.** Write to the person holding the controls, warmly and plainly, in
  short scenes and small examples. Describe play, not construction: how a game is made belongs in
  `docs/handbook/`, not here.
- **No typed numbers.** A number the repository computes or pins is a token, `{{NAME}}`, from
  `node tools/manuscripts/facts.mjs --table`. Outside mathematics no digit may be typed at all;
  write a small design constant as a word (two views, three kinds of deed). Section titles, table
  cells and figure captions follow the same rule.
- **New numbers start in code.** Add one `fact(...)` line to `computeFacts()` in
  `tools/manuscripts/facts.mjs`.
- **Describe the game as it is.** A rule stated here must be true of the code at the version named in
  the Discussion of the architecture paper and in `config.yaml`. Do not name a region, creature or
  item of the starter project in prose; the starter is data and changes. Name what it is made of
  (a wheel, a party, a beacon).
- **Every citation resolves, every entry is cited.** Each `[@key]` needs an entry in
  `references.bib`, and each entry must be cited. Cite only works that exist.
- **Figures are drawn from the code** by `tools/manuscripts/figures.mjs`; place one with
  `../../output/figures/<name>.png` and a `{#fig:...}` label.
- **Section files** are named `NN_name.md`; `99_references.md` is last. Each starts with a level-one
  heading carrying a `{#sec:...}` label.
- **The look lives in `preamble.md`** and uses only packages the template already loads. Change a
  face by changing its two lines there, and render to see it.
- **`config.yaml`** carries the version as `{{VERSION}}`; `release_status` is `unreleased` until
  a release has a record, and `released` with that record's DOIs.
- **Everything is original.** No franchise or commercial game names anywhere, in any chapter, title
  or caption; say "creature-collecting adventure" and "first-person view".
- **Render after a change** with `python3 tools/manuscripts/build.py handbook`; the check
  `python3 tools/manuscripts/build.py --check handbook` fails on a PDF rendered from older sources.
