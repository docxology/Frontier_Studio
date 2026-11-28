# Manuscript status

- **State:** drafted in full and revised as a systems paper: an abstract that states the claim, the design, the evidence and
  its limits; an introduction with five contributions and a related-work subsection; thirteen sections and the references,
  with tables, six figures and twelve numbered equations.
- **Covers:** the problem (a workshop for creature-collecting games whose unexplored ground is coarse, misty and gray and
  whose exploration brings detail, clear air, one colour, the spectrum and a metallic sheen); design goals and constraints,
  with what each choice costs; the path of a frame, the layers (including the settings and engine layers), their import rules
  and the three seams; the project format, games as folders, the three games that ship and the coverage command; the reveal
  in full, with the equations the code computes; the simulation, rules, battles and capture, growth in play and map-scoped
  tasks; the three views, how they are switched and how they share one simulation, and their parity guarantee; the studio;
  determinism and verification, including a whole-game recording of every game in each of the three views and the gate's
  checks; performance, with its method and its limits; export, the exported player (its load-failure message and pointer
  handling) and the public static site, whose address is given; limitations and future work taken from the open backlog
  entries in `TODO.md`; availability.
- **Numbers:** every number is a token. Those the paper alone needs are in `tools/manuscripts/facts-architecture.mjs`, among
  them the count of open backlog entries read from `TODO.md`; the frame times are read from
  `tools/manuscripts/measurements.json`, written by `node tools/manuscripts/measure.mjs`. A guard in the facts file stops the
  paper from building if a game lacks a whole-game recording in one of the three views, because the text says each has one.
  An address written as an autolink is not a typed number.
- **Figures:** the path of a frame and the layers (architecture), stages and curves (the reveal), hues (the rules) and the
  three views side by side (`fig_triple.png`, the views). The stages figure shows the top-down and first-person views, and
  fills every tile with one exploration value, which the text says.
- **Bibliography:** eleven entries, each cited. Four carry a DOI that was resolved through doi.org and matches the record
  (Parnas, Smith, Blinn, Machado et al.); the others, the Hunicke et al. workshop paper, the Bayer, Amanatides and Woo
  and Williams papers, the Krasner and Pope article, the Nystrom book and the Fiedler article, have no DOI and are given by
  venue or publisher and year.
- **Honest limits:** the measured gradient frame times are this paper's own and are not in the repository's gate; the figures
  are byte-reproducible only on one Node version and platform; the figures and the `STARTER_*` and `GAME_*` tokens follow
  the games on disk, so the PDF reads as stale until it is rendered again. The paper does not evaluate whether players prefer
  the reveal; it describes a mechanism and what can be checked about it.
- **Availability:** the public site is at `https://docxology.github.io/Frontier_Studio/` and the paper gives it. The source
  repository is private, so the paper says the source is available from the author and gives no source link. The whole
  repository is under the Apache License 2.0 (`LICENSE`, `NOTICE`); `config.yaml` carries the SPDX identifier and the
  availability section names the licence by token. `config.yaml` still lists the repository address in its publication
  block, which the title page does not print.
- **Layout:** `config.yaml` turns off the page break after each section; tables name tests and files in short forms.
- **Render:** not rendered after this revision; run `python3 tools/manuscripts/build.py architecture` outside the sandbox. The
  recorded PDF is older than these sources.
- **Release:** `release_status` is unreleased.
