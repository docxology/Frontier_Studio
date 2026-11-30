# Introduction {#sec:introduction}

A creature-collecting adventure is a game about going out and finding things, yet it is usually drawn the same way whether
a place has been found or not, and a separate log records what was seen. Frontier Studio makes a different choice: the
record of where you have been is the look of the world. A player starts on a small patch of known ground; past it is
blocky, pale, colourless shape under mist. Walking toward a shape resolves it, staying gives it one colour, the colour of
its region, doing something that matters opens the rest of the spectrum, and mastering the place makes it gleam.

Two further requirements make the engineering problem hard. First, the game can be played from above, in the small-sprite,
tile-by-tile style of handheld games of the nineteen-nineties; from behind the player, through a chase camera that keeps the
player's figure in the picture; and from the ground, through a first-person camera that turns and looks up and down. A player
can switch at any moment, so three renderers must show one world. Second, the software is a studio, not one game: a creator
edits maps, creatures, story and art as plain data in a game folder, watches a live playtest update, and exports a
standalone game or puts every game on a public site that plays from a link. What a creator makes must behave identically
for a person, a test and an agent, in a browser and in Node.

Three promises follow, and a creator can break none of them by editing data. **The views agree**: a tree to the north from
above is the wall ahead on the ground. **The reveal is one ramp**: every picture and sound agrees about how known a place
is. **A project is reproducible**: the same project, seed and intents give the same game, step for step, and the step uses no
arithmetic that two JavaScript engines may round differently ([@sec:determinism] says exactly what that covers). The claim of this paper is that these promises can be held by
structure and not by habit, and that the structure can be inspected as running code and tested against descriptions it does
not share.

## Contributions {#sec:contributions}

The paper makes six contributions, each delivered in the section named.

1. **A single-writer architecture for three views.** The simulation is the only code that writes the state, and the views
   are functions from state to pixels ([@sec:architecture]; [@sec:views]). A chase view is the first-person renderer drawn
   from another eye, so adding it added a camera and no second renderer.
2. **A reveal contract.** One pure function maps exploration to five appearance parameters, and one colour function applies
   them in every view, sprite, menu and sound. We give both as definitions with the shipped constants, state the invariants
   that every accepted tuning keeps, and say which are proved and which are sampled ([@sec:reveal]).
3. **Layers enforced as data.** A table lists which folder of `src/` may import which, a gate fails on any other import,
   and the layers that must run without a browser are checked for browser globals. We state what the gate decides and what
   it cannot ([@sec:layers]).
4. **A game as a folder.** Rules, story, maps and reveal tuning are validated plain data, and the studio, the command line,
   the export and a public site all act on the same folder ([@sec:project]; [@sec:studio]; [@sec:export]).
5. **Verification bound to the code.** Determinism is a proposition with a proof sketch and a list of what would break it;
   digests, whole-game recordings in each view, golden frames, a parity test and a reference renderer back it, and a
   frame-time benchmark records what they cost and where they miss ([@sec:verification]; [@sec:performance];
   [@sec:limitations]).
6. **A formal reading of the whole.** Each claim is a numbered statement of a stated kind, with its notation in one table
   ([@sec:notation]) and its diagram beside it, so that a reader can check a claim against the file and the test it names.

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

**Exploration** is the number from zero to one stored for each tile that says how well it is known; within a play it only
rises. **Sight** raises it to a cap just short of the Spectrum stage, and a **deed** raises it past the cap. A **stage** names
where exploration sits: Unseen, Sketch, Mono, Spectrum or Metallic. An **intent** is what the player wants in one step. A
**seam** is a small typed interface, with tests, where two large parts meet. A layer is **headless** when its code never names
a browser global and so runs in Node. A **game** is a folder under `games/` that holds a project and what the project
names; a **skeleton** is a folder under `templates/` that is only ever copied. The **view** is one of top-down, chase and
first person, named `topdown`, `chase` and `firstperson` in code; they are the three entries of a registry, and a fourth is one more
entry.

## Notation and the statements {#sec:notation}

The claims of the paper are numbered statements, set in the text in one run of numbers for each section. A
**definition** fixes a term or a function the code computes. A **lemma** or **proposition** is a mathematical consequence of
definitions, with a proof or a proof sketch. An **invariant** is a condition that the code checks about every value it
accepts. A **property** is a claim that tests check on many states but that nothing proves. An **algorithm** is an ordered
procedure the code follows. A statement is followed by one paragraph that names the file that holds it, the test or gate that
checks it, and what that check does not show; where the code does less than a clean statement would say, the statement says
exactly what holds. The notation is in [@tbl:notation].

| Symbol | Meaning | Statement |
|-------------------------|--------------------------------------------------------------|-----------------------|
| $G$, $G'$ | a game state and the state after a step | \ref{def:state} |
| $a$, $\Delta t$ | an intent and the time one step advances | \ref{def:intent} |
| $\operatorname{step}$ | the transition from $(G, a, \Delta t)$ to the next state | \ref{def:step} |
| $V$, $F$ | a view, a function from state to frame, and a frame | \ref{def:view} |
| $T$, $E$, $e$ | the tiles of a map, the exploration field and one value of it | \ref{def:field} |
| $R$, $\rho$, $e_{\mathrm{cap}}$ | sight radius, sight rate and the sight cap | \ref{def:sight} |
| $\psi(e; \underline{e}, \overline{e})$ | the smoothstep ramp between two exploration values | \ref{lem:ramp} |
| $\theta_{0}, \dots, \theta_{4}$ | the starts of the five stages | \ref{def:stages} |
| $\tau, \mu, \sigma, \eta, M$ | texels, mist, saturation, hue span, metallic strength | \ref{def:reveal} |
| $h$, $s$, $l$, $h_{s}$ | hue, saturation, lightness and a region's signature hue | \ref{def:colour} |
| $\preceq$ | the import order on layers | \ref{def:layers} |
| $D$ | a state digest | \ref{def:digest} |
| $m$, $P$ | the hue multiplier of a hit and the odds of a capture | \ref{def:battle} |

: The notation, with the statement that defines each symbol. {#tbl:notation}

A reference to a statement names its kind and its number, and its number is set by the typesetter, so a statement can be added
without renumbering by hand. The numbers of tuning constants, counts and sizes are tokens computed from the repository, like
every number of the paper.
