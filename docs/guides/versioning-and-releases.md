# Versioning and releases — Frontier_Studio

Use calendar versions for new software development. The first build on
December 29, 2026 is `2026.12.29`. Use unpadded month and day numbers
to keep the version valid in both npm and Python. Keep `package.json`,
the root entries in `package-lock.json`, `pyproject.toml`, `codemeta.json`,
the software version in `CITATION.cff`, the repository companion in
`docs/manuscript/config.yaml` and the newest versioned changelog entry
in agreement. Cite development checkouts by their commit.

The [0.1.0 software release](https://github.com/docxology/Frontier_Studio/releases/tag/v0.1.0)
dates from November 30, 2026. The [December 26 standards update](../releases/v0.1.0.md)
retained that version. The paper and handbook have separate version DOIs.
Their shared edition is `manuscriptVersion` in `package.json`. Change it
only when preparing a [new edition of both books](../manuscript/README.md#book-editions).

## Check consistency

```bash
python scripts/check_versioning.py --root .
```

## Release checklist

1. Update the version in every manifest listed above and add a dated
   Keep-a-Changelog heading under `CHANGELOG.md` (keep `## [Unreleased]`).
2. Add release notes under `docs/releases/v<version>.md`.
3. Run the test suite and `python scripts/check_versioning.py --root .`.
4. Run `python scripts/render_manuscript.py --root . --validate-only` and, when API
   docs are generated, `python scripts/build_api_docs.py --check`.
5. Open a pull request with validation evidence. Never move or delete tags,
   never mint DOIs without maintainer authorization, and never bypass failing
   gates.
