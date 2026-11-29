# Manuscript status

- **State:** drafted in full as a formal systems paper: an abstract that states the claim, the design, the evidence and its limits;
  an introduction with six contributions, related work, the terms, one notation table and the kinds of statement; thirteen
  sections and the references; numbered statements, tables, figures and equations.
- **Formal statements:** definitions, invariants, lemmas, propositions, corollaries, properties and algorithms, as raw LaTeX
  environments that share one counter within each section and are referred to by macros of their kind. Definitions fix the state,
  the intent, the step, the field, sight, deeds, the stage partition, the reveal map, the colour function, a view, the chase
  camera, the battle, the story, the project, the digest, the recording, the command stack, the budget and the export. Propositions
  and lemmas are the layer order, what the gate decides, the field's rise, the reveal's direction, zero saturation, capture odds,
  the battle machine, the chase camera, determinism, replay and the export. Seven invariants hold of every accepted tuning.
  Properties are the claims that tests check and nothing proves: the single writer, parity, the two drawn frames of the reveal
  and undo. Three algorithms give the step, one pixel through the reveal and the replay. Each statement is followed by what holds
  it, what checks it and what the check does not show.
- **Diagrams:** twelve, drawn by code from the source: the step, the game state and its writers, the stage partition with the
  ramps, the colour function, the three cameras, the raycaster's grid walk, the battle machine, the project folder and booting,
  the export and site trees, the verification pyramid, the replay loop and the model of scripts, tasks, deeds and beacons; beside
  them the earlier path of a frame, layers, stages, curves, hues and the three views.
- **Numbers:** every number is a token. Those the paper alone needs are in `tools/manuscripts/facts-architecture.mjs`, among them
  the count of open backlog entries read from `TODO.md`, the layer ranks, the import statements of the tree and the number the gate's
  pattern does not match, the statement and diagram counts, and the constants of `checkTuning`. The frame times are read from
  `tools/manuscripts/measurements.json`, written by `node tools/manuscripts/measure.mjs`. A guard in the facts file stops the paper
  from building if a game lacks a whole-game recording in one of the three views, and others stop it if the layer table gains a
  cycle, loses `core` as its least layer or a violation the gate's pattern cannot see. An address written as an autolink is not a
  typed number.
- **Bibliography:** eleven entries, each cited. Four carry a DOI that was resolved through doi.org and matches the record (Parnas,
  Smith, Blinn, Machado et al.); the others have no DOI and are given by venue or publisher and year.
- **Honest limits:** determinism is stated for one JavaScript engine; the gate decides the import rule only for imports its pattern
  reads, and the paper counts the ones it does not; the single-writer claim is held by structure and by tests of part of the state;
  the reveal's ordering is sampled, and the validator is not shown to be total; the measured gradient frame times are this paper's
  own and not in the repository's gate; the figures are byte-reproducible only on one Node version and platform; the figures and the
  `STARTER_*` and `GAME_*` tokens follow the games on disk, so the PDF reads as stale until it is rendered again. The paper does
  not evaluate whether players prefer the reveal.
- **Unverified at render:** the raw LaTeX environments, the reference macros and the longtable of notation compile only when the
  paper is rendered; the checks here read the sources and run the sections through pandoc to LaTeX, not through a LaTeX engine.
- **Availability:** the public site is at `https://docxology.github.io/Frontier_Studio/` and the paper gives it. The source repository
  is private, so the paper says the source is available from the author and gives no source link. The whole repository is under the
  Apache License 2.0 (`LICENSE`, `NOTICE`); `config.yaml` carries the SPDX identifier and the availability section names the licence
  by token.
- **Layout:** `config.yaml` turns off the page break after each section; tables name tests and files in short forms; a figure is
  never placed straight after a table.
- **Render:** not rendered after this revision; run `python3 tools/manuscripts/build.py architecture` outside the sandbox. The
  recorded PDF is older than these sources.
- **Release:** `release_status` is unreleased.
