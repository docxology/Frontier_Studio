# The architecture manuscript project

A project-shaped directory the docxology/template renders as its own lane. The manuscript is in
[`docs/manuscript/`](docs/manuscript/README.md); the hydration hook the template runs is
[`scripts/z_generate_manuscript_variables.py`](scripts/z_generate_manuscript_variables.py), a thin
pointer at [`tools/manuscripts/hydrate.py`](../../../tools/manuscripts/hydrate.py).

The paper is a normal systems paper about the architecture: one simulation, three views, and the reveal contract. Build: `python3 tools/manuscripts/build.py architecture`. Check without rendering:
`node tools/manuscripts/facts.mjs --check architecture`, and for a stale PDF
`python3 tools/manuscripts/build.py --check architecture`.

The tracked [build output](output/) is generated from the manuscript sources. It contains
[hydrated sections](output/manuscript/), combined Markdown in the
[PDF](output/pdf/_combined_manuscript.md) and [web](output/web/_combined_manuscript.md) build folders,
the [review PDF](output/pdf/architecture.pdf), and its [fingerprint record](output/pdf/architecture.json).
The [shared manuscript guide](../README.md#pdf-fingerprint-gate) describes the tracked outputs,
fingerprint checks, and earlier review editions.
