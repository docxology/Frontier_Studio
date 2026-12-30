# Verification — Frontier_Studio

These commands run from a clean checkout and prove the repository-standard and
repository-specific surfaces without network access (install the stack
dependencies first as described in the README or `docs/guides/getting-started.md`).

## Commands and what they prove

```bash
npm test
python scripts/check_versioning.py --root .
python scripts/render_manuscript.py --root . --validate-only
# API docs are curated in docs/api/index.md
python -m pytest --noconftest tests/test_repository_standard.py -q
```

| Surface | Verified by |
| --- | --- |
| Repository tests | `npm test` |
| npm run typecheck | Additional repository gate (see `docs/guides/testing.md`) |
| npm run check | Additional repository gate (see `docs/guides/testing.md`) |
| Versioning | `python scripts/check_versioning.py --root .` — version matches `pyproject.toml`, `CITATION.cff`, `CHANGELOG.md`, manuscript `paper.version`, and package/workspace manifests where present |
| Manuscript sources | `python scripts/render_manuscript.py --root . --validate-only` — listed sections exist, are non-empty, and contain no unresolved `{{token}}`/`<<TOKEN>>` placeholders |
| Rendered manuscript check (optional offline render) | `python scripts/render_manuscript.py --root . --formats md,html` then `python scripts/render_manuscript.py --root . --check` — outputs match `output/manuscript/render_manifest.json` digests |
| API docs | `docs/api/README.md` and `docs/api/index.md` describe the interfaces and link real sources |
| Repository-standard tests | `python -m pytest --noconftest tests/test_repository_standard.py -q` — required files, docs layout, README surfaces, manuscript contract, version alignment, and CI workflow presence |
| External compliance audit | `python scripts/check_compliance.py --root <repo>` from `docxology/template_docxology_public` — all required checks of the docxology public-repository standard |

`npm test` runs `node --test "tests/*.test.ts"`; `npm run typecheck` runs `tsc --noEmit`; `npm run check` runs the project checker. The compliance job runs the Python standard checks and `tests/test_repository_standard.py`.

CI runs the commands above in `.github/workflows/`.

## Expected results

The software manifests, root lockfile entries, software citation, repository
companion and newest versioned changelog entry agree on the
[development version](guides/versioning-and-releases.md). The architecture
paper and handbook retain the declared `manuscriptVersion` and their own DOIs.
Verify book fingerprints separately with
`node tools/manuscripts/facts.mjs --stale all --required`.
The repository-standard tests and software checks must pass. Do not hand-edit generated artifacts such as
`docs/api/index.md` or `output/manuscript/render_manifest.json`.
