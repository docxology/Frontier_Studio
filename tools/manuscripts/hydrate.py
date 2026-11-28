#!/usr/bin/env python3
"""Hydrate one manuscript's tokens into its ``output/manuscript/`` tree, with the template's own writer.

    <template python> tools/manuscripts/hydrate.py docs/manuscript/<name>

The numbers come from ``node tools/manuscripts/facts.mjs --tokens``, the one place that computes them.
The substitution is the template's ``write_resolved_manuscript_tree``, which writes the resolved
sections where the render stage looks for them. The template only warns about a token that survives,
so this script fails on one: a mistyped token would otherwise ship verbatim into the PDF.

Run it with the docxology/template interpreter and ``TEMPLATE_REPO_ROOT`` set (``build.py`` does both,
and the template does both when it runs a project's ``scripts/z_generate_manuscript_variables.py``).

Exit codes: 0 tokens written and none left; 1 node failed, the template could not be imported, or a
token survived.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]
TOKEN_RE = re.compile(r"\{\{([A-Z][A-Z0-9_]*)\}\}")
CODE_SPAN_RE = re.compile(r"`[^`\n]*`")

_TEMPLATE_ROOT = os.environ.get("TEMPLATE_REPO_ROOT")
if _TEMPLATE_ROOT:
    sys.path.insert(0, _TEMPLATE_ROOT)


def node_tokens() -> dict[str, str]:
    node = shutil.which("node")
    if node is None:
        raise RuntimeError("node is not on PATH; the manuscripts' numbers come from tools/manuscripts/facts.mjs")
    completed = subprocess.run(
        [node, str(REPOSITORY / "tools" / "manuscripts" / "facts.mjs"), "--tokens"],
        capture_output=True,
        text=True,
        check=False,
    )
    if completed.returncode != 0:
        raise RuntimeError(f"facts.mjs --tokens failed ({completed.returncode}):\n{completed.stderr}")
    tokens = json.loads(completed.stdout)
    if not tokens or not all(isinstance(k, str) and isinstance(v, str) for k, v in tokens.items()):
        raise RuntimeError("facts.mjs --tokens did not return a map of strings")
    return tokens


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        print(__doc__, file=sys.stderr)
        return 1
    project = Path(argv[0]).resolve()
    if not (project / "docs" / "manuscript").is_dir():
        print(f"{project} has no docs/manuscript/", file=sys.stderr)
        return 1
    try:
        from infrastructure.rendering.manuscript_injection import write_resolved_manuscript_tree
    except ImportError as exc:
        print(
            "cannot import the template's rendering infrastructure; run this with the "
            f"docxology/template interpreter and TEMPLATE_REPO_ROOT set ({exc})",
            file=sys.stderr,
        )
        return 1
    try:
        tokens = node_tokens()
    except RuntimeError as exc:
        print(exc, file=sys.stderr)
        return 1

    data = project / "output" / "data" / "manuscript_variables.json"
    data.parent.mkdir(parents=True, exist_ok=True)
    data.write_text(json.dumps(tokens, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8")
    resolved = Path(write_resolved_manuscript_tree(project, tokens))
    print(data)
    print(resolved)

    # The template copies config.yaml as it is. The version is stated there by token, so resolve it in the
    # copy the render reads; the template keeps a resolved copy whose source still carries a token.
    config = resolved / "config.yaml"
    if config.is_file():
        config.write_text(TOKEN_RE.sub(lambda m: tokens.get(m.group(1), m.group(0)), config.read_text(encoding="utf-8")), encoding="utf-8")
        if TOKEN_RE.search(config.read_text(encoding="utf-8")):
            print("unresolved token in config.yaml", file=sys.stderr)
            return 1

    leftovers = False
    for section in sorted(resolved.glob("*.md")):
        found = sorted(set(TOKEN_RE.findall(CODE_SPAN_RE.sub("", section.read_text(encoding="utf-8")))))
        if found:
            leftovers = True
            print(f"unresolved token in {section.name}: {', '.join(found)}", file=sys.stderr)
    return 1 if leftovers else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
