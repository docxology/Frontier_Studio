# Introduction {#sec:introduction}

A creature-collecting adventure is a game about going out and finding things, yet it is usually drawn the same
way whether a place has been found or not; a separate log records what was seen. Frontier Studio makes a
different choice. The map of where you have been is the look of the world itself. A player starts on a small
patch of known ground; past it is blocky, pale, colourless shape under mist. Walking toward a shape resolves it,
staying gives it one colour, the colour of its region, doing something that matters opens the rest of the
spectrum, and mastering the place makes it gleam.

Two further choices make the problem harder. The game can be played from above, in the small-sprite, tile-by-tile style of
handheld games of the nineteen-nineties; from behind the player, through a chase camera that keeps the player's figure in
the picture; and from the ground, through a first-person camera that turns but does not tilt. A player can switch at any
moment. And the software is a studio, not one game: a creator edits maps, creatures, story
and art as plain data in a game folder, watches a live playtest update, and exports a standalone game or puts every game on
a public site that plays from a link. Three promises must hold whatever a
creator does: the views agree about the world; every picture and sound agrees about how known a place is, through one
ramp; and a project behaves identically for a person, a test and an agent, in a browser and in Node.

The paper's claim is that these promises can be held by structure and not by habit, and that the structure can be
inspected as running code. The simulation is the only place a fact of the world lives, and the views only read it
([@sec:views]). Everything drawn passes through one function ([@sec:reveal]). The source is cut into layers that may import
only the layers beneath them, which a gate enforces ([@sec:architecture]). A suite of {{TEST_FILES}} test files, stored
frames and recordings, and a frame-time budget keep the claims checkable ([@sec:verification; @sec:performance]). The studio
itself names no game, so the same machinery runs on any folder of data ([@sec:project]), and what leaves it is a static
folder or site ([@sec:export]). The module
boundary as a decision about what to hide follows Parnas [@parnas1972]; in the vocabulary of Hunicke, LeBlanc and Zubek
[@hunicke2004mda] the reveal is one mechanic whose dynamic is the pacing of exploration and whose aesthetic is discovery.

## Terms {#sec:terms}

**Exploration** is the number from zero to one stored for each tile that says how well it is known; it only rises. **Sight**
raises it to a cap just short of the Spectrum stage, and a **deed** raises it past the cap. A **stage** names where
exploration sits: Unseen, Sketch, Mono, Spectrum or Metallic. An **intent** is what the player wants in one step. A
**seam** is a small typed interface, with tests, where two large parts meet. A layer is **headless** when it never touches
a browser global and so runs in Node. A **game** is a folder under `games/` that holds a project and what the project
names; a **skeleton** is a folder under `templates/` that is only ever copied. The **view** is one of top-down, chase and
first person, named `topdown`, `chase` and `firstperson` in code.
