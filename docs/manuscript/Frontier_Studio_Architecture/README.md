# The architecture manuscript project

A project-shaped directory the docxology/template renders as its own lane. The manuscript is in
[`docs/manuscript/`](docs/manuscript/README.md); the hydration hook the template runs is
[`scripts/z_generate_manuscript_variables.py`](scripts/z_generate_manuscript_variables.py), a thin
pointer at [`tools/manuscripts/hydrate.py`](../../../tools/manuscripts/hydrate.py).

The paper is a normal systems paper about the architecture: one simulation, three views, and the reveal contract. Build: `python3 tools/manuscripts/build.py architecture`. Check without rendering:
`node tools/manuscripts/facts.mjs --check architecture`, and for a stale PDF
`python3 tools/manuscripts/build.py --check architecture`. Everything under `output/` is generated;
only `output/pdf/architecture.pdf` and `output/pdf/architecture.json` are tracked. See
[`../README.md`](../README.md).
