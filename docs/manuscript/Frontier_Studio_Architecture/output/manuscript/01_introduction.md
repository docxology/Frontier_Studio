# Introduction {#sec:introduction}

A creature-collecting adventure is a game about going out and finding things, yet it is usually drawn the same way whether
a place has been found or not, and a separate log records what was seen. Frontier Studio makes a different choice: the
record of where you have been is the look of the world. A player starts on a small patch of known ground; past it is
blocky, pale, colourless shape under mist. Walking toward a shape resolves it, staying gives it one colour, the colour of
its region, doing something that matters opens the rest of the spectrum, and mastering the place makes it gleam.

Two further requirements make the engineering problem hard. First, the game can be played from above, in the small-sprite,
tile-by-tile style of handheld games of the nineteen-nineties; from behind the player, through a chase camera that keeps the
player's figure in the picture; and from the ground, through a first-person camera that turns but does not tilt. A player
can switch at any moment, so three renderers must show one world. Second, the software is a studio, not one game: a creator
edits maps, creatures, story and art as plain data in a game folder, watches a live playtest update, and exports a
standalone game or puts every game on a public site that plays from a link. What a creator makes must behave identically
for a person, a test and an agent, in a browser and in Node.

Three promises follow, and a creator can break none of them by editing data. **The views agree**: a tree to the north from
above is the wall ahead on the ground. **The reveal is one ramp**: every picture and sound agrees about how known a place
is. **A project is reproducible**: the same project, seed and intents give the same game anywhere. The claim of this paper
is that these promises can be held by structure and not by habit, and that the structure can be inspected as running
code and tested against descriptions it does not share.

## Contributions {#sec:contributions}

The paper makes five contributions, each delivered in the section named.

1. **A single-writer architecture for three views.** The simulation is the only code that writes the state, and the views
   are functions from state to pixels ([@sec:architecture]; [@sec:views]). A chase view is the first-person renderer drawn
   from another eye, so adding it added a camera and no second renderer.
2. **A reveal contract.** One pure function maps exploration to five appearance parameters, and one colour function applies
   them in every view, sprite, menu and sound. We give both as the equations the code computes, with the shipped constants
   ([@sec:reveal]).
3. **Layers enforced as data.** A table lists which folder of `src/` may import which, a gate fails on any other import,
   and the layers that must run without a browser are checked for browser globals ([@sec:layers]).
4. **A game as a folder.** Rules, story, maps and reveal tuning are validated plain data, and the studio, the command line,
   the export and a public site all act on the same folder ([@sec:project]; [@sec:studio]; [@sec:export]).
5. **Verification bound to the code.** Determinism, digests, whole-game recordings in each view, golden frames, a parity
   test and a reference renderer back the claims, and a frame-time benchmark records what they cost and where they miss
   ([@sec:verification]; [@sec:performance]; [@sec:limitations]).

The paper follows the data. The layers and seams come first ([@sec:architecture]), then the reveal ([@sec:reveal]), the
simulation and its rules ([@sec:simulation]) and the views and their parity ([@sec:views]). The studio and what leaves it
follow ([@sec:studio]; [@sec:export]), then the evidence ([@sec:verification]; [@sec:performance]) and what it does not yet
show ([@sec:limitations]).

## Related work {#sec:related}

The paper builds on established ideas and claims no new algorithm; its contribution is how they are combined and checked.

**Modular decomposition.** The layer table applies Parnas's criterion that a module boundary should hide a decision likely
to change [@parnas1972]. Here the decisions hidden are the reveal's tuning, the rules of battle and the drawing of a view.
**Separating state from presentation.** Separating a model from the views that show it is the central move of the
model-view-controller paradigm [@krasner1988], and game-programming practice describes the same split between a stepped
simulation and its rendering [@nystrom2014]. The difference here is the guarantee: the views read the state and nothing
else, and a separate module that draws nothing describes what each should show ([@sec:parity]).
**Fixed steps and replay.** A simulation that advances in fixed increments is reproducible and can be replayed from its
inputs [@fiedler2004]; recordings and digests ([@sec:recordings]) rest on it.
**Rendering.** The ground views are grid raycasters that walk a ray cell by cell, in the manner of the grid traversal of
Amanatides and Woo [@amanatides1987]. Mixing the two nearest levels of detail ([@sec:detail]) is the idea of filtering
between mip levels [@williams1983]. Colour is handled in hue, saturation and lightness [@smith1978hsl]; the metallic
highlight uses a Blinn-style specular term [@blinn1977]; the alternative detail mode uses an ordered dither
[@bayer1973]. Shadow casting for sight, golden-image tests and a layered import rule are standard techniques that we use
and do not cite individually.
**Game design vocabulary.** In the terms of Hunicke, LeBlanc and Zubek [@hunicke2004mda] the reveal is one mechanic whose
dynamic is the pacing of exploration and whose aesthetic is discovery. A second channel for reading the reveal without colour
uses a simulation of colour-vision deficiency [@machado2009].

Many games hide unexplored ground behind darkness or a map overlay. This paper does not compare that treatment with a
reveal that changes detail, mist, saturation, hue and sheen together, and it makes no claim about whether players prefer
one: it describes a mechanism and what can be checked about it.

## Terms {#sec:terms}

**Exploration** is the number from zero to one stored for each tile that says how well it is known; it only rises. **Sight**
raises it to a cap just short of the Spectrum stage, and a **deed** raises it past the cap. A **stage** names where
exploration sits: Unseen, Sketch, Mono, Spectrum or Metallic. An **intent** is what the player wants in one step. A
**seam** is a small typed interface, with tests, where two large parts meet. A layer is **headless** when it never touches
a browser global and so runs in Node. A **game** is a folder under `games/` that holds a project and what the project
names; a **skeleton** is a folder under `templates/` that is only ever copied. The **view** is one of top-down, chase and
first person, named `topdown`, `chase` and `firstperson` in code.
