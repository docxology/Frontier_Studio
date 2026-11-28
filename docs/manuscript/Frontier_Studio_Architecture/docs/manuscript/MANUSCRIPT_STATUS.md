# Manuscript status

- **State:** drafted in full. A normal systems paper of about nine thousand words of prose, thirteen sections and the
  references, with tables, five figures and twelve numbered equations.
- **Covers:** the problem (a workshop for creature-collecting games whose unexplored ground is coarse, misty and gray and
  whose exploration brings detail, clear air, one colour, the spectrum and a metallic sheen); design goals and constraints;
  the layers (including the settings and engine layers), their import rules and the three seams; the project format, games as
  folders, the three games that ship and the coverage command; the reveal in full, with the equations the code
  computes; the simulation, rules, battles and capture, growth in play and map-scoped tasks; the three views, how they are switched and
  how they share one simulation, and their parity guarantee; the studio; determinism and verification, including whole-game
  recordings and the gate's checks; performance; export, the exported player and the public static site; limitations and future
  work; availability.
- **Numbers:** every number is a token. Those the paper alone needs are in `tools/manuscripts/facts-architecture.mjs`; the
  frame times are read from `tools/manuscripts/measurements.json`, written by `node tools/manuscripts/measure.mjs`.
- **Figures:** layers (architecture), stages and curves (the reveal), hues (the rules) and the three views side by side
  (`fig_triple.png`, the views). The stages figure shows the top-down and first-person views, and fills every tile with one
  exploration value, which the text says.
- **Bibliography:** six entries, each cited. Four carry a DOI that was resolved through doi.org and matches the record (Parnas,
  Smith, Blinn, Machado et al.); the Hunicke et al. workshop paper and the Bayer conference paper have no DOI, and the Bayer
  venue is given by name and year only.
- **Honest limits:** the measured gradient frame times are this paper's own and are not in the repository's gate; the figures
  are byte-reproducible only on one Node version and platform; the figures and the `STARTER_*` and `GAME_*` tokens follow the games on disk, so the PDF reads as stale until it is
  rendered again. Not every game has a whole-game recording in the chase view; the paper says how many do, from a token.
- **Licence:** the whole repository is under the Apache License 2.0 (`LICENSE`, `NOTICE`); `config.yaml` carries the SPDX
  identifier and the availability section names the licence by token. No published site address is recorded, so none is given.
- **Render:** not rendered after this revision; run `python3 tools/manuscripts/build.py architecture` outside the sandbox. The
  recorded PDF, if any, is older than these sources.
- **Release:** `release_status` is unreleased.
