# Getting started — Frontier_Studio

Node.js >= 24 (see `package.json`); run `npm ci` to install the pinned dev dependencies (TypeScript, pako, Node types).

## Repository layout

- `docs/` — documentation, guides, manuscript, API notes, release notes
- `tests/` — test suite
- `.github/workflows/` — continuous integration
- stack manifest: `pyproject.toml`, `package.json`

## First checks

```bash
npm test
python scripts/check_versioning.py --root .
python scripts/render_manuscript.py --root . --validate-only
```

See [../verification.md](../verification.md) for what each command proves and
[../repository-standard.md](../repository-standard.md) for the standard.
