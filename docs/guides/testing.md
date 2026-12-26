# Testing — Frontier_Studio

## Main test command

```bash
npm test
```

`npm test` runs `node --test "tests/*.test.ts"`; `npm run typecheck` runs `tsc --noEmit`; `npm run check` runs the project checker. The compliance job runs the Python standard checks and `tests/test_repository_standard.py`.

## Additional repository gates

```bash
npm run typecheck
```

```bash
npm run check
```


## Repository-standard test

`tests/test_repository_standard.py` reads real tracked files and verifies the
required standard surfaces, manuscript section contract (no unresolved
placeholders), version consistency across manifests/citation/changelog, and
README/CI/docs presence. Run it with:

```bash
python -m pytest --noconftest tests/test_repository_standard.py -q
```

CI in `.github/workflows/` invokes this test in a `compliance` job alongside
version, manuscript, and API-doc checks.
