#!/usr/bin/env python3
"""Hydration hook the docxology/template runs before a render (scripts/z_generate_manuscript_variables.py).

The work is shared by both manuscripts and lives in tools/manuscripts/hydrate.py; this file only
points it at this project. Run with the template's interpreter and TEMPLATE_REPO_ROOT set.
"""

from __future__ import annotations

import runpy
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
HYDRATE = PROJECT.parents[1] / "tools" / "manuscripts" / "hydrate.py"

if __name__ == "__main__":
    sys.argv = [str(HYDRATE), str(PROJECT)]
    runpy.run_path(str(HYDRATE), run_name="__main__")
