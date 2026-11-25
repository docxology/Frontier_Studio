# Limitations and future work {#sec:limitations}

The paper's claims are limited by what the repository does. These are the known gaps that bear on the architecture.

## What the evidence does not cover {#sec:evidence-gaps}

**Frame cost in partly explored ground.** Every view is over its budget on the gradient scene of [@sec:measured], which
the benchmark does not contain and the gate does not run. **Looks that nothing pins.** No golden frame shows smoothing, a region with its own order or mist, heights or the stage
marks ([@sec:golden]). **What recordings carry.** Recordings omit menu input and the playtest's tools.

**What has run in a browser.** Everything headless is exercised in Node, but the browser-facing work has only Node tests:
sound has not been heard, and pointer lock, the gamepad, touch, the file pickers,
comfort settings, stage marks, the metallic glint and the desktop folder have not been exercised in a real browser. The minimum Node version, {{NODE_MINIMUM}}, is tested only on a newer major version.

**Parity is tested, not proved** ([@sec:parity]), and **originality is an allow-list** whose records the gate cannot read
([@sec:provenance]). **The figures** fill a view with one exploration value for each stage, so they show stages and not the
ragged edge of a frontier. The paper's numbers move with the starter project, so a rendered paper goes stale until it is
rendered again.

## What is unfinished {#sec:unfinished}

**Heights are partial.** Walls draw at their height, low fences are seen over and sight, walking and drops use ground
levels, but the floor is still flat in first person and the player cannot look up or down. The map workshop and the playtest overlays do not know about heights, challenger sight ignores them, and the starter maps
have none. **The reveal does not reach everything.** A region's colour order and tinted mist apply to tiles
only; sprites, figures and the studio previews use the plain symmetric window, and they change detail in steps where tiles
blend. **Change of form is not wired.** A species may name a form it becomes once the player is attuned to a region of its
hue; the rules exist and are validated, but nothing in the simulation or interface calls them, so no creature changes form in
play. **Presentation gaps.** The pause menu's settings screen is a placeholder, so comfort settings and stage marks are reachable
only from the studio, and creatures have no art: a generated placeholder shape is drawn.

## Future work {#sec:future}

The next steps follow from the gaps: a benchmark scene with a ragged field, golden frames for the unpinned looks, a GPU
renderer that matches the reference within the stated tolerance, looking up and down to complete heights, wiring the change
of form to exploration, an export workshop and a chosen licence.
