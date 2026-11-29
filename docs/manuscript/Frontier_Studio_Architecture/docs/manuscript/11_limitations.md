# Limitations and future work {#sec:limitations}

This section states what the evidence does not show and what is unfinished, as the repository records it now. The
next-actions list in `TODO.md` names {{OPEN_BACKLOG_ENTRIES}} open backlog entries; the gaps below are those entries grouped
by what they limit, and each entry says what it owns and how to tell it is done.

## What the evidence does not cover {#sec:evidence-gaps}

**Frame cost in partly explored ground.** Every view is over its budget on the gradient scene of [@sec:measured], which the
benchmark does not contain and the gate does not run. **Looks that nothing pins.** No golden frame shows smoothing, a region
with its own order or mist, heights or the stage marks ([@sec:golden]). **What recordings carry.** Recordings omit menu input
and the playtest's tools (\corref{cor:replay} holds of what they contain), and one made with a turn speed other than the default stores the scaled turns. **Balance.** The
whole-game recordings show that a scripted player reaches each game's ending and replays exactly ([@sec:recordings]), not that
the game is well balanced: the starter's scripted playthrough loses many battles because its party begins at a low level.

**What has run in a browser.** Everything headless is exercised in Node, but the browser-facing work has only Node tests.
Sound has not been heard, and pointer lock, the gamepad, touch on a phone, the file pickers, comfort settings, stage marks,
the metallic glint and the desktop folder have not been exercised in a real browser. The exported player's start card, pause
menu and touch layout, and the public site, have been checked in Node against stand-ins for the browser; the site is
published ([@sec:site]), but no written look at the player or the studio in real browsers exists. The staged first-person
battle has not been looked at by eye, and at the smallest frame the player's creature stands partly under the message box.

**The toolchain.** The minimum Node version, {{NODE_MINIMUM}}, is tested only on a newer major version, and nothing checks
that the test index lists every test file.

**Method.** Parity is tested, not proved (\propertyref{ppt:parity}), and originality is an allow-list whose records the gate cannot read
([@sec:provenance]). The figures fill a view with one exploration value for each stage, so they show stages and not the
ragged edge of a frontier. The paper's numbers move with the games, so a rendered paper goes stale until it is rendered
again.

### What the statements leave open {#sec:open}

Each statement of the paper carries its own "not shown" clause. Gathered, they say five things. **Determinism is for one engine.** The step uses
trigonometric functions that the language does not fix to the bit, and every recording was made and replayed on one Node version
(\propref{prop:determinism}). **The gate decides the import rule for the imports its pattern reads.** {{IMPORTS_UNSEEN_BY_GATE}} of the
{{IMPORT_STATEMENTS}} import statements of the tree spread over several lines and are not matched; none breaks the rule now
(\propref{prop:gate}). **The simulation is the only writer of the state in play, not in every function.** The studio's playtest tools, the load and restart paths and the
exported player's choice of a starting view are writers outside the step, and the property is held by structure and by tests of part of the state
(\propertyref{ppt:single-writer}, \propref{prop:field-rises}). **The reveal's ordering is sampled.** The proved part is the shape of the ramps; the order of the
ramps relative to one another is checked on a grid with a hair either side of every edge, and a tuning whose overlap is narrower than that hair would pass
(\invref{inv:ramp-order}). **The validator is not shown to be total.** It returns a list and the tests exercise malformed projects, but nothing fuzzes it
(\propref{prop:boot}).

## What is unfinished {#sec:unfinished}

**Heights are partial.** Walls draw at their height, low fences are seen over, and sight, walking and drops use ground
levels. But the floor is flat in first person and the player cannot look up or down; a step up to a higher level is refused,
so a climb can be made only with a warp; and boards behind a low fence are drawn over it in the ground views. The map
workshop cannot paint heights and the map baker drops them, the playtest overlays do not know about them, and challenger
sight ignores them.

**The reveal does not reach everything.** A region's colour order and tinted mist apply to tiles only. Sprites, figures and the
studio previews use the plain symmetric window and the plain mist, and they change detail in steps where tiles blend.

**Authoring gaps.** Creatures have no art, so a generated placeholder shape is drawn in the index, the party screen, the battle
screen and the creature workshop, and a game cannot supply its own. The engine's own words exist only in English and
Spanish, so a game with a third language shows English menus, and the built-in font lacks the oe and ae ligatures. A region has no music of its own in the project format. The Story workshop has no map field for a task, a deed
step or a beacon condition, so a task on another map is written by hand. The Export workshop is a placeholder.

**Smaller screens and menus.** The battle menu shows {{MENU_ROWS}} rows, so the bag is reached by scrolling. The playtest's pause
menu opens a placeholder for Settings. The exported player is smaller than the playtest ([@sec:player]).

**No GPU renderer exists.** The decision log permits one, with the CPU views as the reference.

## Future work {#sec:future}

The next-actions list orders the open entries by how much each improves a game someone forks. They fall in three groups.
**Making a game one's own:** interface text in more languages, a sprite slot for species, heights in the map workshop,
a map field for tasks, region music, a real Settings screen in the playtest's pause menu, and balance in the starter's
first hours. **Completing the world:** stepping up one level, boards behind a fence, looking up and down with doors that
open, and sprites that blend detail and take a region's order and tint as tiles do. **Strengthening the evidence:** golden
frames for the looks nothing pins, a benchmark scene with a ragged frontier, recordings that carry menu input, gate checks
for the Node floor and the test index, and a written look at the player and the studio in real browsers, with sound, touch and
the published site among it. After these, a GPU renderer that matches the reference within the stated tolerance is the one
change that needs a real browser to verify.
