# Limitations and future work {#sec:limitations}

The paper's claims are limited by what the repository does. These are the known gaps that bear on the architecture.

## What the evidence does not cover {#sec:evidence-gaps}

**Frame cost in partly explored ground.** Every view is over its budget on the gradient scene of [@sec:measured], which
the benchmark does not contain and the gate does not run. **Looks that nothing pins.** No golden frame shows smoothing, a region with its own order or mist, heights or the stage
marks ([@sec:golden]). **What recordings carry.** Recordings omit menu input and the playtest's tools, and one made with a
turn speed other than the default stores the scaled turns. Of the {{GAME_COUNT}} games, {{GAMES_IN_THREE_VIEWS}} have a
whole-game recording in each of the three views ([@sec:recordings]); the others have none in the chase view.

**What has run in a browser.** Everything headless is exercised in Node, but the browser-facing work has only Node tests:
sound has not been heard, and pointer lock, the gamepad, touch, the file pickers,
comfort settings, stage marks, the metallic glint and the desktop folder have not been exercised in a real browser. The
exported player's start card, pause menu and touch layout, and the public site, have run only in Node against stand-ins
for the browser; a published site has not been tried. The staged first-person battle has not been looked at by eye, and at
the smallest frame the player's creature stands partly under the message box. The minimum Node version, {{NODE_MINIMUM}}, is tested only on a newer major version.

**Parity is tested, not proved** ([@sec:parity]), and **originality is an allow-list** whose records the gate cannot read
([@sec:provenance]). **The figures** fill a view with one exploration value for each stage, so they show stages and not the
ragged edge of a frontier. The paper's numbers move with the games, so a rendered paper goes stale until it is
rendered again.

## What is unfinished {#sec:unfinished}

**Heights are partial.** Walls draw at their height, low fences are seen over and sight, walking and drops use ground
levels, but the floor is still flat in first person and the player cannot look up or down. The map workshop and the playtest overlays do not know about heights, challenger sight ignores them, and a climb up a ledge is refused, so it can be made only with a warp. **The reveal does not reach everything.** A region's colour order and tinted mist apply to tiles
only; sprites, figures and the studio previews use the plain symmetric window, and they change detail in steps where tiles
blend. **Presentation gaps.** Creatures have no art: a generated placeholder shape is drawn in the index, the party screen,
the battle screen and the creature workshop. The battle menu shows {{MENU_ROWS}} rows, so the bag is reached by scrolling.
**The exported player is smaller than the playtest.** It has no saved games, party, bag or index screens and no
heads-up display, and the studio's Export workshop is a placeholder. **No GPU renderer exists**; the decision log
permits one, with the CPU views as the reference.

## Future work {#sec:future}

The next steps follow from the gaps: a benchmark scene with a ragged field, golden frames for the unpinned looks, a GPU
renderer that matches the reference within the stated tolerance, looking up and down to complete heights, creature art, an
export workshop, and a pass over the browser-facing work in real browsers, with sound, touch and a published site among it.
