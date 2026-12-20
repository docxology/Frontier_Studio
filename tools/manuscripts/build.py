#!/usr/bin/env python3
"""Render a Frontier Studio manuscript to a PDF through docxology/template.

    python3 tools/manuscripts/build.py [architecture|handbook|all] [--template-root PATH]
    python3 tools/manuscripts/build.py --check [architecture|handbook|all]

Each manuscript is a project-shaped directory, ``docs/manuscript/<name>/``, that the template renders as
its own lane. For each one named, in order:

0. print the environment (this interpreter, the template's, node, the template commit);
1. ``node tools/manuscripts/facts.mjs --check <name>``: no typed number, unknown token, uncited entry,
   missing entry, unknown figure, bad config or franchise name;
2. ``node tools/manuscripts/figures.mjs <name>``: the figures, drawn by the repository's own code;
3. make sure the lane exists: ``<template>/projects/working/<lane>`` must be a symlink to the
   manuscript directory; it is created, relative, when absent, and nothing else in the template is
   ever changed (the template ignores everything under ``projects/``);
4. ``tools/manuscripts/hydrate.py``, on the template's interpreter: tokens into ``output/manuscript/``
   with the template's own writer, then a parity check against ``facts.mjs --hydrate`` (the tested
   implementation) that fails if the two differ by a byte;
5. the template's ``scripts/pipeline/stage_03_render.py --skip-manuscript-hydration``;
6. fail if LaTeX's log reports a page taller than the page (its foot would be cut off); copy the combined PDF
   to ``output/pdf/<name>.pdf``. Check the template's working tree
   reads the same as before;
7. ``node tools/manuscripts/facts.mjs --stamp <name>``: record the PDF's digest beside the digest of
   every source it was rendered from.

``--check`` renders nothing: it compares the recorded digest with the sources as they are now and
exits 2 for a missing or stale PDF, so a gate can tell without LaTeX. The digest covers the rendered
files, the tokens they use, and the figures as drawn (their pixels), so it needs no earlier build.

The template checkout is ``--template-root``, else ``$TEMPLATE_ROOT``, else ``Public/template`` beside
``Private/`` in a split workspace. A step that fails stops the build with its own output and exit code 2;
nothing is swallowed.

Exit codes: 0 every step passed (or, with ``--check``, every PDF is current); 2 a step failed, a
PDF is stale or missing, or the setup is wrong.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]
TOOLS = REPOSITORY / "tools" / "manuscripts"
MANUSCRIPTS = {
    "architecture": "Frontier_Studio_Architecture",
    "handbook": "Frontier_Studio_Handbook",
}


class BuildError(Exception):
    """A step failed; the message says which and why."""


def template_root(explicit: str | None) -> Path:
    configured = explicit if explicit is not None else os.environ.get("TEMPLATE_ROOT")
    candidate = Path(configured).expanduser() if configured else REPOSITORY.parents[1] / "Public" / "template"
    python = candidate / ".venv" / "bin" / "python"
    stage = candidate / "scripts" / "pipeline" / "stage_03_render.py"
    if not python.is_file() or not stage.is_file():
        raise BuildError(
            f"no usable docxology/template checkout at {candidate}: it needs .venv/bin/python and "
            "scripts/pipeline/stage_03_render.py. Pass --template-root or set TEMPLATE_ROOT."
        )
    return candidate.resolve()


def run(step: str, command: list[str], *, cwd: Path, env: dict[str, str] | None = None) -> None:
    """Run one step with its output on this terminal; a nonzero exit stops the build."""
    print(f"== {step} ==", flush=True)
    completed = subprocess.run(command, cwd=cwd, env=env, check=False)
    if completed.returncode != 0:
        raise BuildError(f"step failed ({completed.returncode}): {step}\n  command: {' '.join(command)}")


def output(command: list[str], *, cwd: Path | None = None) -> str:
    completed = subprocess.run(command, cwd=cwd, capture_output=True, text=True, check=False)
    if completed.returncode != 0:
        raise BuildError(f"{' '.join(command)} failed ({completed.returncode}):\n{completed.stderr}")
    return completed.stdout


def git(template: Path, *args: str) -> str:
    return output(["git", "-C", str(template), *args])


def node() -> str:
    found = shutil.which("node")
    if found is None:
        raise BuildError("node is not on PATH; the manuscripts' numbers and figures come from tools/manuscripts/")
    return found


def ensure_lane(template: Path, name: str) -> Path:
    """The lane for `name`: a relative symlink in the template's projects/working/ to the manuscript directory."""
    project = (REPOSITORY / "docs" / "manuscript" / MANUSCRIPTS[name]).resolve()
    lane = template / "projects" / "working" / MANUSCRIPTS[name]
    if lane.is_symlink():
        if lane.resolve() != project:
            raise BuildError(f"{lane} is a symlink to {lane.resolve()}, not to {project}; fix or remove it by hand")
        return lane
    if lane.exists():
        raise BuildError(f"{lane} exists and is not a symlink; refusing to touch it")
    lane.parent.mkdir(parents=True, exist_ok=True)
    lane.symlink_to(os.path.relpath(project, lane.parent))
    print(f"created lane {lane} -> {os.readlink(lane)}")
    return lane


def pages(pdf: Path) -> int | None:
    tool = shutil.which("pdfinfo")
    if tool is None:
        return None
    match = re.search(r"^Pages:\s+(\d+)", output([tool, str(pdf)]), re.M)
    return int(match.group(1)) if match else None


def find_pdf(project: Path, name: str) -> Path:
    """The PDF the template wrote: <lane>_combined.pdf, else the only *_combined.pdf there."""
    folder = project / "output" / "pdf"
    expected = folder / f"{MANUSCRIPTS[name]}_combined.pdf"
    if expected.is_file():
        return expected
    found = sorted(folder.glob("*_combined.pdf"))
    if len(found) == 1:
        print(f"note: the template named its PDF {found[0].name}, not {expected.name}")
        return found[0]
    raise BuildError(f"the render reported success but {expected} does not exist" + (f" and {len(found)} other *_combined.pdf files do" if found else ""))


def page_overflows(log: Path) -> list[str]:
    """The log's 'Overfull \\vbox ... while \\output is active' lines: pages LaTeX could not break, whose foot is cut off."""
    if not log.exists():
        return []
    lines = log.read_text(encoding="utf-8", errors="replace").splitlines()
    return sorted({line.strip() for line in lines if line.startswith("Overfull \\vbox") and "output is active" in line})


def same_tree(expected: Path, actual: Path) -> list[str]:
    """Differences between two folders of hydrated text files, by name and by byte."""
    problems = []
    for path in sorted(expected.iterdir()):
        other = actual / path.name
        if not other.is_file():
            problems.append(f"{path.name}: missing from {actual}")
        elif path.read_bytes() != other.read_bytes():
            problems.append(f"{path.name}: differs between the two hydrators")
    return problems


def build(name: str, template: Path, env: dict[str, str], before: str, commit: str) -> Path:
    project = REPOSITORY / "docs" / "manuscript" / MANUSCRIPTS[name]
    tpython = str(template / ".venv" / "bin" / "python")
    run(f"1. facts check ({name})", [node(), str(TOOLS / "facts.mjs"), "--check", name], cwd=REPOSITORY)
    run(f"2. figures ({name})", [node(), str(TOOLS / "figures.mjs"), name], cwd=REPOSITORY)
    run(f"3. tokens and hydration ({name})", [tpython, str(TOOLS / "hydrate.py"), str(project)], cwd=template, env=env)
    check = project / "output" / ".hydration-parity"
    run(f"3b. hydration parity ({name})", [node(), str(TOOLS / "facts.mjs"), "--hydrate", str(project / "docs" / "manuscript"), str(check)], cwd=REPOSITORY)
    differences = [d for d in same_tree(check, project / "output" / "manuscript") if not d.startswith("preamble.md")]
    shutil.rmtree(check)
    if differences:
        raise BuildError("the template's hydration and tools/manuscripts/facts.mjs --hydrate disagree:\n  " + "\n  ".join(differences))
    run(
        f"4. the PDF ({name})",
        [tpython, "scripts/pipeline/stage_03_render.py", "--project", f"working/{MANUSCRIPTS[name]}", "--skip-manuscript-hydration"],
        cwd=template,
        env=env,
    )
    produced = find_pdf(project, name)
    after = git(template, "status", "--porcelain")
    if after != before:
        raise BuildError(f"the render changed the template's working tree:\nbefore:\n{before}\nafter:\n{after}")
    final = produced.with_name(f"{name}.pdf")
    overfull = page_overflows(produced.parent / "_combined_manuscript.log")
    if overfull:
        raise BuildError(f"{name}: LaTeX reports {len(overfull)} page(s) taller than the page, so text runs off the bottom: " + "; ".join(overfull[:3]) + ". A figure placed directly after a table is the usual cause; move it.")
    shutil.copyfile(produced, final)
    run(f"5. stamp ({name})", [node(), str(TOOLS / "facts.mjs"), "--stamp", name, commit], cwd=REPOSITORY)
    count = pages(final)
    record = project / "output" / "pdf" / f"{name}.json"
    data = json.loads(record.read_text(encoding="utf-8"))
    data["pages"] = count
    record.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    print(f"rendered: {final}" + (f" ({count} pages)" if count is not None else ""))
    return final


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("manuscript", nargs="?", default="all", choices=[*MANUSCRIPTS, "all"])
    parser.add_argument("--template-root", help="the docxology/template checkout")
    parser.add_argument("--check", action="store_true", help="compare the recorded digest with the sources; render nothing")
    args = parser.parse_args(argv)
    names = list(MANUSCRIPTS) if args.manuscript == "all" else [args.manuscript]
    try:
        if args.check:
            run("stale check", [node(), str(TOOLS / "facts.mjs"), "--stale", *([args.manuscript]), "--required"], cwd=REPOSITORY)
            return 0
        template = template_root(args.template_root)
        env = dict(os.environ, TEMPLATE_REPO_ROOT=str(template))
        env["MPLCONFIGDIR"] = str(REPOSITORY / "docs" / "manuscript" / ".cache" / "matplotlib")
        Path(env["MPLCONFIGDIR"]).mkdir(parents=True, exist_ok=True)
        print("== 0. environment ==")
        for name in names:
            ensure_lane(template, name)
        commit = git(template, "rev-parse", "HEAD").strip()
        before = git(template, "status", "--porcelain")
        tpython = str(template / ".venv" / "bin" / "python")
        print(f"python   {platform.python_version()}  {sys.executable}")
        print(f"template {template} at {commit[:12]}, python {output([tpython, '--version']).strip()}")
        print(f"node     {output([node(), '--version']).strip()}")
        for name in names:
            build(name, template, env, before, commit)
    except BuildError as error:
        print(error, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
