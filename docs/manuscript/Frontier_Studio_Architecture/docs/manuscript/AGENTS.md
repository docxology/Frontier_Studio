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
  `tools/manuscripts/figure-files.mjs`. The paper's own diagrams are `fig_ar_*.png`, drawn by the modules
  `tools/manuscripts/art-architecture-diagrams-*.mjs` over a shared kit; a diagram reads its content from the source where it can and
  stops, naming the file, when the code no longer says what it draws. Cite a figure in the text before it appears, and put a
  sentence between a table and a figure. A figure is about fifteen hundred pixels wide and no taller than about six tenths of
  its width, because the renderer shrinks a taller one; its text is at scale three or two of the engine's pixel font and uses
  printable ASCII only.
- **Formal statements are raw LaTeX environments** declared in `preamble.md`: `definition`, `invariant`, `proposition`, `lemma`,
  `corollary`, `property` and `procedure` (an algorithm, printed "Algorithm"), with `theorem`, `remark` and `example`. They share one counter,
  numbered within each section. Write `\begin{definition}[Name]\label{def:name} ... \end{definition}`; the label prefixes are `def:`,
  `inv:`, `prop:`, `lem:`, `cor:`, `ppt:` and `alg:`. Refer to one with the macro of its kind, `\defref{...}`, `\invref{...}`,
  `\propref{...}`, `\propertyref{...}`, `\lemref{...}`, `\corref{...}`, `\algref{...}`, and never with `[@def:...]`, which the
  template's formalism filter would claim. Inside a statement, mathematics is `$...$` (use `$\displaystyle ...$` for a display
  inside the environment, because a `$$` block needs an `{#eq:...}` label straight after it), code names are `\texttt{...}` with the
  underscore escaped, and every number is a token. Digits outside mathematics, even in `\texttt{}`, are typed numbers unless the span is a file
  path with a dot, so put a name that holds a digit in a Markdown paragraph after the statement, in backticks. After a statement,
  one paragraph says what holds it, what checks it and what the check does not show, in the form **Held in**, **Checked by**,
  **Not shown**. A statement that the code does not fully bear says exactly what holds. Every statement is referred to from the
  text; `node tools/manuscripts/facts.mjs --check architecture` does not count them, so check with a scratch script that every
  `\label` is unique and every reference resolves.
- **Notation is one.** The symbols are in the notation table of the introduction; a new symbol goes there with the statement that
  defines it, and no symbol means two things.
- **Section files** are named `NN_name.md`: two digits, then a lower-case name; `99_references.md`
  is last. Each starts with a level-one heading carrying a `{#sec:...}` label.
- **Every display equation is numbered**: follow each `$$ ... $$` with an `{#eq:name}` label.
  Never open a sentence with a reference to a section, figure or equation.
- **Pages.** `config.yaml` turns off a page break after each section; the paper runs on. Tables name tests and files in
  short forms and give wide columns to code, because a code span does not break at a hyphen.
- **`config.yaml`** carries the version as `{{VERSION}}`, hydrated from `package.json`;
  `release_status` is `unreleased` until a release has a record, and `released` with that record's DOIs.
- **Everything is original.** No franchise or commercial game names anywhere; say "creature-collecting
  adventure" and "first-person view". The check refuses names its digest list recognizes.
- **Render after a change** with `python3 tools/manuscripts/build.py architecture`; the check
  `python3 tools/manuscripts/build.py --check architecture` fails on a PDF rendered from older sources.
