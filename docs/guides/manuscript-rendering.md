# Manuscript rendering — Frontier_Studio

The manuscript sections are plain Markdown listed in `docs/manuscript/config.yaml`; `python scripts/render_manuscript.py --root . --formats md,html` renders them offline with a digest manifest. The richer architecture paper lives under `docs/manuscript/Frontier_Studio_Architecture/`.

## Commands

```bash
python scripts/render_manuscript.py --root . --validate-only
python scripts/render_manuscript.py --root . --formats md,html
python scripts/render_manuscript.py --root . --check
```

- `--validate-only` checks `config.yaml` metadata, the non-empty ordered
  `files` list, and that every listed section exists inside
  `docs/manuscript/` with no `{{token}}` or `<<TOKEN>>` placeholders.
- Rendering writes `output/manuscript/_combined_manuscript.md`,
  `output/manuscript/manuscript.html`, and a deterministic
  `output/manuscript/render_manifest.json` with SHA-256 digests. The output
  directory is regenerable and normally ignored by git.
- `--check` fails when sources or rendered outputs differ from the manifest.
