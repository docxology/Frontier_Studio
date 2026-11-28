# Manuscript status

- **State:** drafted in full. A normal systems paper of about eight thousand words of prose, thirteen sections and the
  references, plus seven tables, five figures and twelve numbered equations.
- **Covers:** the problem (a workshop for creature-collecting games whose unexplored ground is coarse, misty and gray and
  whose exploration brings detail, clear air, one colour, the spectrum and a metallic sheen); design goals and constraints;
  the layers, their import rules and the three seams; the project format; the reveal in full, with the equations the code
  computes; the simulation, rules, battles and capture; the three views and their parity guarantee; the studio; determinism and
  verification; performance; export and packaging; limitations and future work; availability.
- **Numbers:** every number is a token. Those the paper alone needs are in `tools/manuscripts/facts-architecture.mjs`; the
  frame times are read from `tools/manuscripts/measurements.json`, written by `node tools/manuscripts/measure.mjs`.
- **Figures:** layers (architecture), stages and curves (the reveal), hues (the rules) and the three views side by side
  (`fig_triple.png`, the views). The stages figure shows the top-down and first-person views, and fills every tile with one
  exploration value, which the text says.
- **Bibliography:** six entries, each cited. Four carry a DOI that was resolved through doi.org and matches the record (Parnas,
  Smith, Blinn, Machado et al.); the Hunicke et al. workshop paper and the Bayer conference paper have no DOI, and the Bayer
  venue is given by name and year only.
- **Honest limits:** the measured gradient frame times are this paper's own and are not in the repository's gate; the figures
  are byte-reproducible only on one Node version and platform; the starter project is being rebuilt, so the `STARTER_*` tokens
  and the figures will change and the PDF will read as stale until it is rendered again.
- **Licence:** the repository has no chosen licence (an open decision), so `config.yaml` says all rights reserved and the
  availability section promises no public access.
- **Render:** not rendered after this revision; run `python3 tools/manuscripts/build.py architecture` outside the sandbox. The
  recorded PDF, if any, is older than these sources.
- **Release:** `release_status` is unreleased.
