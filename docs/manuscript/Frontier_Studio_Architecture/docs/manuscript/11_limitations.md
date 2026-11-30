# Limitations and future work {#sec:limitations}

This section states what the evidence does not show and what is unfinished, as the repository records it now. The
next-actions list in `TODO.md` and the backlog in `docs/BACKLOG.md` hold the open work, each entry with what it owns and how to tell it
is done; the gaps below are what is still true, grouped by what they limit.

## What the evidence does not cover {#sec:evidence-gaps}

**Frame cost in partly explored ground.** Every view is over its budget on the gradient scene of [@sec:measured], which the
benchmark does not contain and the gate does not run. **Looks that nothing pins.** Golden frames show a ragged edge, a region with its
own order and mist, heights and the stage marks, but no golden frame shows the heads-up display, a battle, a view tipped up or
down, a door standing open or a script's fade ([@sec:golden]). **What recordings carry.** Recordings carry the changes the pause menu
makes, and omit the playtest's tools and the camera's pitch, which is view state (\corref{cor:replay} holds of what they contain), and one made with a turn speed other than the default stores the scaled turns. **Balance.** The
whole-game recordings show that a scripted player reaches each game's ending and replays exactly ([@sec:recordings]), not that
the game is well balanced: the starter's scripted playthrough loses many battles because its party begins at a low level.

**What has run in a browser.** Everything headless is exercised in Node, but the browser-facing work has only Node tests.
Sound has not been heard, and pointer lock, the gamepad, touch on a phone, the file pickers, comfort settings, stage marks,
the metallic glint and the desktop folder have not been exercised in a real browser. The exported player's start card, saved
games, pause menu, hints, touch layout and text channel for a screen reader, and the public site with its manifests and workers,
have been checked in Node against stand-ins for the browser; the site is published ([@sec:site]), but no written look at the
player or the studio in real browsers exists, no screen reader has read the player's page, and no phone has installed a game or
played one with the network off. The staged battles are held by tests that measure where the creatures stand against the message
box, and have not been looked at by eye.

**The toolchain.** The minimum Node version, {{NODE_MINIMUM}}, is the version that the clean-export run of the gate requires, exactly, and that run stops with a sentence under any other; day-to-day runs use a newer major version, and no other version of Node is tried.

**Method.** Parity is tested, not proved (\propertyref{ppt:parity}), and originality is an allow-list whose records the gate cannot read
([@sec:provenance]). The figures fill a view with one exploration value for each stage, so they show stages and not the
ragged edge of a frontier. The paper's numbers move with the games, so a rendered paper goes stale until it is rendered
again, and the frame times of [@sec:measured] are those of the version on the date they were taken.

### What the statements leave open {#sec:open}

Each statement of the paper carries its own "not shown" clause. Gathered, they say five things. **Determinism is argued for every engine and run on one.** The step uses no
function that the language leaves to the engine, a test of the source holds that, and every whole-game recording replays with the engine's own functions made wrong; but
every recording was made and replayed on one Node version, so an engine that rounds a fixed operation differently would not be noticed, and the frame digests of the golden
scenes, whose views keep the built-in functions, are not claimed for another engine (\propref{prop:determinism}). **The gate decides the import rule for the imports its reader
finds.** The reader is a tokenizer held to TypeScript's own on every file, and a file read at run time by a computed path is outside it (\propref{prop:gate}). **The simulation is the only writer of the state in play, not in every function.**
The pause menu's changes, the studio's playtest tools, the load and restart paths and the exported player's choice of a starting view are writers outside the step, named and
bounded, and the property is held by structure and by a test that draws every view and screen from a state that throws on a write, in three situations
(\propertyref{ppt:single-writer}, \propref{prop:field-rises}). **The reveal's ordering is sampled.** The proved part is the shape of the ramps; the order of the
ramps relative to one another is checked on a grid with a hair either side of every edge, and a tuning whose overlap is narrower than that hair would pass
(\invref{inv:ramp-order}). **The validator is not shown to be total.** It returns a list and the tests exercise malformed projects, but nothing fuzzes it
(\propref{prop:boot}).

## What is unfinished {#sec:unfinished}

**Heights are partial.** Walls draw at their height, low fences are seen over and cover the feet of what stands behind them, the
player looks up and down in first person, sight, walking and drops use ground levels, and the map workshop paints heights. But a step up to a higher
level is refused, so a climb, stairs or a ledge, can be made only with a warp; the playtest overlays do not know about heights; and challenger sight ignores them.

**The reveal does not reach everything.** A region's color order and tinted mist reach tiles, sprites and figures; the studio previews use the plain symmetric window and
the plain mist.

**Authoring gaps.** The engine's own words are built in for English and Spanish only: a game that offers a third language brings those words in its own table, as one game
does for French, and without one it shows English menus. The pause menu's world map is a note.

**Balance.** The starter's party begins at a low level, so its recorded playthrough loses many battles on the way, and the other games' balance is no better established.

**No GPU renderer exists.** The decision log permits one, with the CPU views as the reference, and it needs a real browser to verify.

## Future work {#sec:future}

The next-actions list orders the open entries by how much each improves a game someone forks. They fall in three groups.
**Making a game one's own:** balance in the starter's first hours.
**Completing the world:** stepping up one ground level, so that stairs and ledges need no warp.
**Strengthening the evidence:** a written look at the player and the studio in real browsers and on real devices, with sound, touch,
a screen reader, installing a game and playing it with no connection among it. After
these, a GPU renderer that matches the reference within the stated tolerance is the one change that needs a real browser to verify.
