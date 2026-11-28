# Abstract {#sec:abstract .unnumbered}

Frontier Studio is a workshop and engine for creature-collecting adventure games in which how well a place is known is
how it looks: unexplored ground is coarse, misty and gray, and exploring it brings resolution, clear air, one colour, the
whole spectrum and last a metallic sheen. The same world can be played from above in a retro top-down view, from behind the
player in a chase view, and from the ground in a first-person view, and the player may switch at any moment. This paper
describes the architecture that keeps two promises checkable: the views never disagree about the world, and every picture
and sound agrees about how known a place is.

The design has three parts. One simulation advances the game in fixed steps and is the only writer of the state. Three
views only read that state. One function, the reveal, turns a single exploration number per tile into the appearance of
every drawn thing and the sound under the player. The source is 177 TypeScript files in 17 layers
whose imports a gate enforces; 11 of the layers run in Node without a browser, so tests draw all
three views and compare them. The studio names no game: a game is a folder, 3 ship with the repository and
2 skeletons start new ones, and an exported game or the public static site plays from a link, on a phone
too.

The evidence is stored beside the code: recordings replayed to state digests, 48 golden frames, a parity test
over at least 1000 random states, a slow reference renderer that the fast one must match byte for byte,
and a gate of 15 checks that runs on a clean export of a commit. We also report what the evidence does not
show. All three views meet their frame budget on a fully explored scene and exceed it on a partly explored one, and
parity is tested, not proved. Every number in the paper is computed from the repository.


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


# Design goals and constraints {#sec:goals}

This section states what the design must achieve, the mechanism that holds each goal, and what each choice costs
([@tbl:goals]). Later sections show the mechanisms; the tests named in the table are the ones that notice a break.

**One world, three views.** The game is simulated once and every view draws the same state; modes with their own movement
and rules would drift apart and multiply the cost of every feature. **One reveal.** One pure function maps exploration to
appearance for every view, sprite, menu and sound, so the look is tuned in one place. **Colour beyond one hue is earned.**
Walking brings a place to full detail and its signature colour and no further, so the rest of the spectrum stays meaningful
through a whole game. **Determinism.** Given a project, a seed and a list of intents, the game reaches the same state.
**No build step and no runtime dependency.** Source is TypeScript restricted to syntax that Node can strip, the engine
imports nothing from outside, and the minimum Node major version is 24. **Originality.** The genre is the
starting point and everything else is made here, enforced by an allow-list of provenance records and not a scan for names.
**The studio names no game.** A game is a folder; nothing under `src/` names a game, a map or a species, and no tool
defaults to one except through a single setting. **Agents are authors.** Everything the studio does to a project, a
command-line tool can do too. **Fail loudly.** No empty handler and no silent fallback; the validator reports every problem
with a path.

| Goal | Mechanism | What notices a break |
|----------------------|---------------------------------------------|-----------------------------------|
| One world, three views | `GameState`; a view is `(state, frame) => void` | the parity and views tests |
| One reveal | `reveal()` and `applyReveal()` | the reveal test and the golden table |
| Earned colour | the sight cap | `checkTuning` and the reveal test |
| Determinism | a fixed step and seeded generators | the replay test and the recordings |
| No build step | erasable TypeScript, `.ts` imports | the gate's layer and type checks |
| Originality | provenance records | the gate's provenance checks |
| The studio names no game | `resolveGame` and `studio.json` in `tools/games.mjs` | the games test |
| Agents as authors | commands and a command line over one project value | the command-line and commands tests |
| Fail loudly | the validator reports every problem | the project test |

: The goals, the mechanism that holds each, and the tests that notice a break; test names omit the `tests/` folder and the `.test.ts` ending. {#tbl:goals}

Three constraints shape the work, and each has a price. The CPU renderers are the reference, which keeps pictures testable
in Node and fixes their cost: frames stay small and a partly explored scene runs over its budget ([@sec:performance]). Export
is a static folder that plays offline, and a public site is a static folder too, so the exported player is smaller than the
playtest ([@sec:export]). Continuous integration is local, so no hosted runner is needed and the gate runs only where
someone runs it ([@sec:gate]).


# Architecture {#sec:architecture}

This section shows how the source is cut: the path a frame takes, the layers and the import rule that separate it, the
three seams where new work plugs in, the project format, and games as folders.

## The shape of a frame and a step {#sec:shape}

A project is loaded into a game state. Input becomes an intent. The simulation advances the state in fixed steps and
appends events to a queue. A view draws the state into a pixel frame, passing every colour through the reveal. Interface
layers draw over the finished frame, and sound and the stage-change pulses listen to the events. The studio wraps this loop
with editors that change the project, and the loop reboots from the new project value ([@fig:frame]).

Three properties carry the paper. Everything a player changes is plain data, so it can be saved, digested and rebuilt. A
view is a function from that state to a frame, so it cannot reach into the step. And exploration is written only by the
simulation.

![The path of a frame and a step. Each box on the left reads from the one above it; the one writer, the step, has the orange outline. The boxes on the right are what meets the path: a recording replaces input, events leave the step for sound and pulses, a project boots the state, the reveal supplies every colour, and a frame digest compares pictures.](../figures/fig_frame.png){#fig:frame width=80%}

## Layers and their import rules {#sec:layers}

The source under `src/` is 177 files, about 29330 lines, in 17 layers, one for each
folder. A table in `tools/boundaries.mjs` lists the layers each may import, 87 imports in all, and the gate
fails on any other. Every import names its file with the `.ts`
ending, no import names a package, and a folder that is not in the table fails. Of the layers,
11 are headless: the gate fails if their code names `document`, `window`, `navigator`,
`localStorage`, `requestAnimationFrame` or an `HTML...Element` type. The settings store is headless because the storage it
writes to is passed in. The other 6 layers may touch the page ([@tbl:layers]; [@fig:layers]).

| Layer | Files | May import | Headless | Holds |
|----------|------|------------------------------------|---------|---------------------------------------|
| `core` | 5 | nothing | yes | maths, randomness, colour |
| `reveal` | 8 | `core` | yes | the reveal contract |
| `world` | 17 | `core`, `reveal` | yes | tiles, maps, exploration, sight |
| `rules` | 9 | `core` | yes | creature, battle and growth rules |
| `content` | 9 | `core`, `rules` | yes | project and map formats |
| `sim` | 23 | `core`, `reveal`, `world`, `rules`, `content` | yes | state, step, scripts, replay |
| `render` | 27 | `core`, `reveal`, `world`, `sim` | yes | frames, the three views |
| `ui` | 14 | `core`, `reveal`, `sim`, `render` | yes | menus, dialogue, battle screen |
| `input` | 7 | `sim` | no | devices into intents |
| `settings` | 1 | `core`, `content`, `sim`, `render`, `input` | yes | the shared settings store |
| `audio` | 6 | `core`, `reveal`, `world`, `sim` | no | sound as data, an engine |
| `runtime` | 3 | `core`, `reveal`, `world`, `rules`, `content`, `sim` | yes | booting, saved games |
| `engine` | 1 | `core`, `reveal`, `world`, `rules`, `content`, `sim`, `render`, `runtime` | yes | the surface for outside programs |
| `web` | 2 | `core`, `world`, `content`, `runtime` | no | loading and codecs |
| `player` | 5 | every layer but `studio` and `app` | no | the exported game's page |
| `studio` | 36 | every layer but `player` and `app` | no | the workshops |
| `app` | 4 | every layer but `player` | no | the studio's page |

: The layers of `src/`, their size in files, the layers each may import, and whether each is headless. {#tbl:layers}

![The layers and the imports each may make, drawn from the rule the gate enforces. An arrow points from a layer to a layer it may import from, and an arrow that another path already implies is left out. Note that every path leads down to `core`, and that the orange layers, which may use the browser, lie on the outer right-hand side.](../figures/fig_layers.png){#fig:layers width=100%}

The rule is a decision about what each layer may know, in the sense of Parnas [@parnas1972]. The reveal imports only the
base, so the contract that decides every picture cannot depend on a map or a view; the rules layer imports only the base, so
battles are pure functions that cannot read the world. The rule has a visible cost: the content layer may not import the
world, so the limits on wall height that a map file may state are written in both places and a test keeps them equal.
Because the headless layers run in Node, tests can draw all three views and compare pixels. Two layers exist for reuse.
The `engine` layer is one file of re-exports that nothing under `src/` imports: a program of its own boots a game, steps it,
draws it with any of the three views and replays it through that one module, and a test requires every export to be listed
in the composing guide and every example in it to run. The `settings` layer is the one store that the studio page and the exported player share;
settings are presentation only, so they never enter the state, a save or a digest, with the single exception of turn speed,
which scales the turn in the intent before the step.

## The three seams {#sec:seams}

Each seam is a small typed interface with tests, where new work plugs in ([@tbl:seams]).

| Seam | Where | Promise | Held by |
|--------------|------------------------------|------------------------------|-----------------|
| Simulation and view | `GameState`; `View` in `src/render/frame.ts` | A view maps state to frame and never changes the state. | the parity and views tests |
| Exploration and appearance | `reveal()` and `applyReveal()` | One number per tile decides every look and sound, the same in every view. | the reveal test and the golden table |
| Project and runtime | `validateProject()`; `bootProject()` | A project is plain data, fully validated before anything runs. | the project test |

: The three seams, where each lives, what it promises and which tests hold it. {#tbl:seams}

The first is developed in [@sec:views], the second in [@sec:reveal], and the third below. The runtime sees a project
value and nothing of the editor that made it.

## The project format {#sec:project}

A game is a project: plain JSON in a game folder ([@sec:games]). It carries a format version, currently 2, an identifier and
a name; the identifier is stored in recordings and the seed of the project's encounter rolls is a hash of it. The other
fields are these.

- **World and maps.** Authored, a list of map names with a start tile, or generated, a named generator with a seed. A map
  file has its own version, currently 1, with run-length coded layers named ground, objects, collision,
  regions and encounters, and entities, warps and optional heights.
- **Regions and tilesets.** A map file lists its regions, each a name and a signature hue in degrees with an optional colour
  order, mist tint and sky ([@sec:regions]). A tileset is tile kinds with flags for solid, wall, roofed and tall, optionally
  bound to a drawn atlas.
- **Rules, story and reveal.** Species, moves, items of 4 kinds, encounter tables and a starting party
  ([@sec:simulation]); flags, counters, tasks and events with scripts ([@sec:story]); an optional tuning
  ([@sec:tuning]); and the languages that have string tables.

Validation is a function that returns every problem with a path into the file. `bootProject` refuses a project with
any problem, reports all of them, checks the reveal tuning's invariants, and builds the game. An older format is
migrated as it is opened. A saved game and a recording each carry a version, currently 1 and 2. The starter project,
the one the figures draw, is 6 maps joined by warps, 9 regions, 12 species
and 12 moves.

## Games and skeletons {#sec:games}

A game is a folder, `games/<id>/`, that is complete and operates on its own: it holds the project, its maps, the art the
project binds with a provenance record for each file, a table of strings for each other language, recordings that
`frontier test` replays against their digests, and a README. A game that is generated from a description keeps its generator
in its own `build/` folder, and a game may declare checks of its own and the plan of a scripted playthrough; the studio never
reads those, and an export carries none of them. The studio opens whichever game the page address names, and the one default
is a setting at the repository root; every tool takes a game as an identifier or a folder, through one resolver. A test
requires that nothing under `src/` and no tool names a game.

Two skeletons under `templates/`, `blank` and `first-route`, are only ever copied: the command that makes a game from a
skeleton or forks another game writes the new folder only when its project validates. `frontier coverage` reads a game
folder and lists the 168 features of the format as used or unused, with where the first use is; the list is
derived from the schema, the step definitions and the runtime enumerations of entity and deed kinds, so it follows the format
without a hand-kept table. The 3 games that ship are chosen to demonstrate different things ([@tbl:games]).

| Game | Maps | Species | Tasks | Languages | Features |
|------------|--------|----------|--------|------------|-----------|
| `starter` | 6 | 12 | 8 | 2 | 121 |
| `saltwrack` | 3 | 6 | 3 | 2 | 93 |
| `tickwood` | 5 | 12 | 7 | 3 | 166 |

: The games that ship, counted from their folders. Languages include the default; features are of the 168 that the coverage command lists. {#tbl:games}

The starter is the long worked example, generated from a description kept beside it, and is the default game. Saltwrack is the
short game written by hand with no build step; it touches each core system once and is the one to fork first. Tickwood is the
feature showcase, with its own tileset art.

Tickwood is where the three views meet the content: each of its shrines keeps its answer where only one view can read
it, and the game's own checks hold that claim against the data, for instance that a first-person eye cannot see a rail that
the chase camera sees over. A skeleton or a game is complete when it passes the same tests, whichever it is.


# The reveal contract {#sec:reveal}

This section shows how the reveal turns how well a place is known into how it looks and sounds. Every formula is the
arithmetic of the reveal layer and of the view-side sampling in `src/render/sample.ts`, in the order the code applies it,
with the shipped defaults. It starts with the quantity everything depends on, exploration, and how play raises it; then it
gives the function that maps exploration to appearance, the colour function that applies it, and what else reads the same
value.

## The exploration field {#sec:field}

Each tile carries one number, its exploration $e$, from zero (never seen) to one (mastered), in a flat array of
single-precision floats owned by the game state. A value only rises, and only the simulation writes it ([@sec:views]).
Sight raises a value up to a cap, and deeds past it.

## Sight {#sec:sight}

On every step the simulation raises the tiles around the player. A tile at distance $d$ from the player, measured
to its centre and inside the radius $R$, gains exploration at a rate that falls in a straight line from $\rho$ at the
player to nothing at the radius, and is never raised above the sight cap $e_{\mathrm{cap}}$ ([@eq:sight]):

$$ e' = \min\!\Big(e_{\mathrm{cap}},\; e + \rho\,\Delta t\,\big(1 - \tfrac{d}{R}\big)\Big) \quad (d < R,\; e < e_{\mathrm{cap}}) $$ {#eq:sight}

with $\rho$ equal to 0.55 per second, $R$ equal to 4.5 tiles and $\Delta t$ one step. The cap
lies just short of the Spectrum start $e_S$ (0.6),

$$ e_{\mathrm{cap}} = e_{S} - \frac{1}{D} $$ {#eq:cap}

with $D$ equal to 512, so $e_{\mathrm{cap}}$ is about 0.598. A tile lifted by sight alone is in
the Mono stage: sharp, clear and one colour.

Sight is taken from the player's tile and never from a camera, so the chase view may look at ground the player has not
seen; such ground draws as its own exploration says.

Which tiles are in sight is the **eye-wide sight set**: the tiles visible by symmetric shadow casting from the player's
tile, widened by rays from 9 eye positions across it because the first-person eye can stand anywhere in
the tile. Walls are in the set, because they are seen, but nothing behind them is. On a map with heights a tile stops
sight when its top is above the eye, which stands 0.5 tiles above the ground the player stands on, so a low
fence is seen over.

## Deeds and beacons {#sec:deeds}

A deed is plain data, and one function is the only code that writes the field for it. Deeds reach past the sight
cap up to one, never lower a tile, and, unlike sight, are not occluded by walls. There are three.

- **A beacon.** While the player stands on a beacon tile, a circle of radius 8 tiles gains
  exploration at 0.6 per second at its centre, falling in a straight line to nothing at the edge. The
  first time also lights the beacon and sets a flag that scripts can test.
- **A first capture.** The first capture of a species opens a circle of radius 3 tiles around
  the player by 0.25 at the centre, once.
- **A finished task.** A deed step in the task's script sets every tile of the region to one; completing a task
  fills nothing by itself.

A stage change is announced as an event for tiles within 9 tiles of the player.

## Stages and thresholds {#sec:stages}

The stage is a name for where $e$ sits. It labels interfaces, picks the stage marks and the number of music voices,
and does not drive the picture; the five parameters below do ([@tbl:stages]; [@fig:stages]). The names are those of
`REVEAL_STAGES` in `src/reveal/reveal.ts`, written with a capital in prose.

| Stage | Starts at | What is seen | How it is reached |
|----------|----------|---------------------------------------------|-----------------------------------|
| Unseen | 0 | coarse blocks, heavy mist, gray | the starting condition |
| Sketch | 0.15 | sharper and clearing, still gray until late | sight |
| Mono | 0.4 | full detail, nearly clear air, the region's one colour | sight, up to the cap |
| Spectrum | 0.6 | hues open outward from the signature | a deed |
| Metallic | 0.85 | full colour with a moving sheen | a deed, such as a finished task |

: The five stages, the exploration value at which each starts under the default tuning, and what the player sees. {#tbl:stages}

![The five stages, left to right, each drawn by the real top-down view (upper row) and the real first-person view (lower row) at the same place in the starter project. Each frame fills every tile with one exploration value: the middle of the stage, and for the last stage full exploration. Note that the second column is sharper but still gray, and that colour first appears in the third.](../figures/fig_stages.png){#fig:stages width=100%}

## The reveal function and its curves {#sec:curves}

The function `reveal(e)` returns the stage and five parameters, each following a smoothstep ([@eq:ramp]) between two
exploration values:

$$ \psi(e; a, b) = t^{2}(3 - 2t), \qquad t = \operatorname{clamp}\!\Big(\frac{e - a}{b - a},\, 0,\, 1\Big) $$ {#eq:ramp}

Writing $\psi_x$ for the ramp of parameter $x$ with its own ends, the parameters are

$$ \begin{aligned}
\tau(e) &= 2^{\operatorname{round}(1 + 3\, \psi_{\tau}(e))} &&\text{texels along a tile edge}\\
\mu(e) &= 1 - \psi_{\mu}(e) &&\text{mist}\\
\sigma(e) &= \psi_{\sigma}(e) &&\text{saturation}\\
\eta(e) &= 360\, \psi_{\eta}(e) &&\text{open hue span, in degrees}\\
M(e) &= \psi_{M}(e) &&\text{metallic strength}
\end{aligned} $$ {#eq:params}

with the ends in [@tbl:ramps]. The texel count takes the powers of two from 2 to 16,
stepping where $1 + 3 \psi_\tau$ crosses a half. The curves are drawn from `reveal()` itself ([@fig:curves]).

![The reveal curves, drawn from `reveal()` itself. Each parameter is scaled to run from zero to one and the stage starts are marked. The texel count steps because it is a power of two. Note that the other curves are smooth, and that hue span and metallic strength start only after saturation has finished rising.](../figures/fig_curves.png){#fig:curves width=85%}

| Parameter | Runs from | Ramp starts at | Ramp ends at |
|--------------------|-------------------------|---------------------------|----------------------------|
| detail | 2 texels | 0 | 0.4 |
| mist | full veil | 0 | 0.45 |
| saturation | gray | 0.3 | 0.55 |
| hue span | one hue | 0.6 | 0.85 |
| metallic | matte | 0.85 | 1 |

: The five ramps of the default tuning. A parameter is at its first value at and below the start and at its last value at and above the end. {#tbl:ramps}

The ramps are ordered on purpose, and the order is checked ([@sec:invariants]).

### Tuning {#sec:tuning}

The numbers that shape the curves are one plain value, `RevealTuning`, which a project may replace; the views, the sight
cap, the stage events and sound read it from the game state. `checkTuning` checks every invariant of [@sec:invariants] on
a grid of 2001 points and around every ramp end and stage start, and booting refuses a project whose
tuning breaks any.

## Drawing a colour {#sec:colour}

The function `applyReveal` takes the colour a thing would have when mastered, in hue $h$, saturation $s$ and
lightness $l$ [@smith1978hsl], and returns the colour to draw. Its inputs are the region's signature hue $h_s$, the open
span $\eta$, saturation $\sigma$, metallic strength $M$ and mist $\mu$ from [@eq:params], a highlight term $q$ between
zero and one, and the view's own extra veil $x$. The result is an RGB colour $\mathbf{u}'$ ([@eq:colour]), where
$\mathbf{u}$ is the colour that the first three lines give in hue, saturation and lightness:

$$ \begin{aligned}
h' &= h_s + \operatorname{clamp}\!\big(\Delta(h, h_s),\, -\tfrac{\eta}{2},\, \tfrac{\eta}{2}\big)\\
s' &= \max\!\big(s,\, f\big)\,\sigma, \qquad f = 0.3\Big(1 - \frac{\eta}{360}\Big)\\
l' &= \operatorname{clamp}\!\Big(\tfrac{1}{2} + \big(l - \tfrac{1}{2}\big)\big(1 + 0.35\,M\big) + 0.22\,M\,q^{2},\, 0,\, 1\Big)\\
\mathbf{u}' &= \mathbf{u} + (\mathbf{g} - \mathbf{u})\,\operatorname{clamp}\!\big(0.82\,\mu + x,\, 0,\, 1\big)
\end{aligned} $$ {#eq:colour}

where $\Delta$ is the signed short-way difference of two hues and $\mathbf{g}$ is the mist colour, a gray of 0.79
in each channel. The first line, for a region with the default order, pulls a
source hue toward the signature until it is within half the span: at span zero every colour is the signature hue, at
the maximum nothing moves. The floor $f$ tints grays with the signature hue while few hues are open, so the single colour
reads on stone as well as grass. The third line only adds light. A view snaps texture coordinates to the texel count,
$\operatorname{quantize}(u, \tau) = (\lfloor u\tau \rfloor + \tfrac{1}{2})/\tau$.

### Detail without popping {#sec:detail}

Left alone, the texel count changes picture in a single frame. A module of the reveal layer, `src/reveal/detail.ts`,
keeps the level $L(e) = 1 + 3\, \psi_{\tau}(e)$ continuous across its 4 whole levels and draws a tile
from the two neighbouring powers of two, weighted by the fractional part $w$ of $L$. By default the colours $\mathbf{u}_a$ and $\mathbf{u}_b$ of
the two quantized samples are mixed, $(1 - w)\,\mathbf{u}_a + w\,\mathbf{u}_b$; in the alternative mode an ordered dither [@bayer1973] takes the finer sample where
$w$ exceeds the threshold at that pixel.

### Mist that moves {#sec:mist}

The extra veil $x$ may carry drifting noise: 3 layers of value noise over world position and the
clock, the same in every view. With noise $n$ between zero and one ([@eq:mistnoise]),

$$ x = \mu\,\big(n - \tfrac{1}{2}\big)\,0.7\, \xi $$ {#eq:mistnoise}

where $\xi$ is a body factor that grows with distance and is neutral from above. The veil is proportional to the tile's
own mist $\mu$, so a clear tile gets exactly nothing, and it swings around its mean. First person adds a distance haze,
heavier on unknown ground.

### Metallic {#sec:metal}

Each view supplies a band $\beta$ for the highlight, which only adds light, and only from the Metallic stage. From above,
a glint sweeps diagonally across the ground, one sweep taking 8 seconds; on the ground, from the
first-person or chase eye, the band is a Blinn-style term [@blinn1977] that depends on the viewing direction. The
highlight $q$ that the colour function takes scales the band by what the ground takes ([@eq:highlight]),

$$ q = \gamma_k\,\big(B + (1 - B)\,\beta\big) $$ {#eq:highlight}

where $\beta$ is between zero and one, $B$ is a base of 0.15 and $\gamma_k$ is a gain for the tile kind: water, beacons and
rock take the most, the grasses the least, and a kind the table does not know takes 0.3.

### Smoothing between tiles {#sec:smoothing}

The simulation stores one value per tile. The views read it smoothly: the value at a point is the bilinear
interpolation of the four nearest tile centres, so mist, saturation and hue fade across a tile edge instead of
stepping, and at a tile centre it equals the stored value exactly. The texel count is not smoothed, so blocks stay aligned
to the grid, and the sampled value is rounded to one over 1024.

## Region palettes and soft borders {#sec:regions}

A region is a name and a signature hue with two optional fields. Its **order** says in what sequence the other hues
open once the signature shows: evenly both ways, one way round the wheel, or by named arcs. Its **mist tint** moves the mist colour from gray toward a chosen hue by at most 0.3 of
the way and in proportion to saturation, so a gray tile stays gray. A region's own hue shows exactly from 2
tiles away from any other region, and closer in it moves toward each neighbour's hue by a smoothstep of the distance,
halfway on the border.

## Things, moments, access and sound {#sec:things}

Four more consumers read the same exploration value and the same tuning: creatures and other things on the map, the pulse
that marks a stage change, a gray-only channel for players who cannot rely on colour, and the music.

**Things.** A creature has knowledge $k$ between zero and one, kept for each species, and goes through the same two
functions as a tile; there is no second ramp. A thing on the map is drawn with the lower of what is known of it and
how explored its tile is ([@eq:knowledge]),

$$ e^{*} = \min(k,\, e) $$ {#eq:knowledge}

so a mastered creature in unseen ground is still a gray shape, and an unmet one stays gray on mastered ground.

**Moments.** When a place changes stage, a short pulse spreads from it. It is a glow of white, so gray ground stays
gray, and it takes the region's hue only over tiles that are themselves in the Mono stage or later. A pulse lasts
1.2 seconds and reaches 3.5 tiles, or 9 for a beacon or task.

**Reveal without colour vision.** A second channel works in gray and is off by default. **Stage marks** lay a pattern
over each tile on a grid of 8 by 8 cells, a different one for each stage: Sketch marks
8 of 64 cells as dots, Mono 16 as bars, Spectrum 21 as
diagonals and Metallic 24 as a crosshatch, moving a pixel 0.92 of the way to ink or paper, so
they are carried by luminance and not hue. A **thinner mist** multiplies the veil by 0.45. The
studio warns when touching regions have hues closer than 25 in `CIE76` colour difference under simulated
colour-vision deficiency [@machado2009].

**Sound.** Sound follows the same value under the same tuning. The cutoff of a low-pass filter on the music runs from
600 hertz in unknown ground to 18000 hertz, geometrically in a smoothstep of exploration up to the
Mono start $e_M$ ([@eq:cutoff]),

$$ \nu(e) = \nu_{\text{fog}}\Big(\frac{\nu_{\text{open}}}{\nu_{\text{fog}}}\Big)^{\psi(e;\,0,\,e_{M})} $$ {#eq:cutoff}

so fog is muffled ($\nu_{\text{fog}}$ and $\nu_{\text{open}}$ are the two cutoffs). Music voices grow with the stage to 8 from Spectrum, and a shimmer joins at Metallic.

## Invariants {#sec:invariants}

These hold for every view and every tuning that boot accepts, each checked in `checkTuning` or on drawn frames by a test.

- **The ends are fixed.** Unseen exploration draws the coarsest, gray, fully misted look; full exploration draws the finest.
- **Stages come in order**, and **every parameter moves one way** as exploration grows.
- **The order is fixed:** detail before colour, saturation full before any second hue, clear air before more hues, no metal
  before the whole wheel.
- **Sight alone ends at one full colour.**
- **An unexplored world drawn in any view contains no coloured pixel.**


# The simulation {#sec:simulation}

This section shows what the simulation holds and does: the state and the step that advances it, maps and story, the rules
of creatures, battles and capture, growth, and saves. It is the one place where a fact of the world lives, and it knows
which view is active only to interpret the controls.

## State, intents and the fixed step {#sec:step}

The state, `GameState`, is one plain object: the current map and its exploration field, the player, the active view,
the clock, beacons, deeds, entities, the event queue, the reveal tuning, encounter generators, the party, the story, the
world of maps and the battle in progress.

An **intent** is what the player wants this step: two axes, a turn, a view toggle, and optionally a direct choice of view,
a mouse turn, a sprint, an interaction, a confirmation that a dialogue box or a finished battle was closed, and a battle
choice. The toggle steps through the views in a fixed order, top-down, chase, first person, and back to the start; the direct
choice names one. Both go through one function that the step and the battle step call, so a switch means the same during a
battle. From above the axes are compass directions; in the chase and first-person views they are strafe and forward, and
that is the only thing about the active view that the simulation reads.

The step is `step(state, intent, dt)`, and the time it advances is an argument. The fixed step is the convention of its
callers, the playtest, the player and the replay, which all advance by the same time, 60 steps per second.
In order, a step does only battle work while a battle is on; freezes movement while a script runs; switches the view if
asked; moves the player; raises exploration ([@sec:sight]); lights a beacon and applies deeds ([@sec:deeds]); queues
crossing events and rolls the encounter table of a zone entered; on entering a tile starts its scripts and takes a warp;
interacts with the target; runs the running script; lets challengers notice the player and advances the clock; and begins
a battle that was asked for, in the same step. When a tile reaches a new stage in a step, and when a battle is left or a
one-shot deed has been applied, the step also asks the growth rule, described below.

**Tile steps from above, free movement on the ground.** Positions are continuous in every view. From above, the rule
that turns a press into a walk to the next tile centre lives in the simulation, so a recording replays the same walk; a
press toward a direction the player is not facing only turns, until 0.12 seconds of holding it start the walk.
The player walks at 4.2 tiles per second, 1.6 times that when sprinting, with a body of radius
0.3 tiles; on the ground, in the chase and first-person views, the turn rate is 2.6 radians per second and each axis is tried on its own
so walls are slid along. A solid tile, a blocking entity or a climb is refused, and a step down of at most
2 levels is allowed.

**Target and events.** What the player points at is one function of the state, the nearest interactable thing along the
facing within 1.5 tiles, or, when nothing is faced, an item that does not block on the player's own tile, so the interaction, reticle and prompt cannot disagree. Events are facts the
presentation may react to, queued by the step and drained once a frame; the handler type has one handler for each event
type, so adding a type breaks every place that handles all of them.

## Maps, warps and story {#sec:story}

A game is several maps joined by warps, taken by walking onto a warp tile or by a script's warp step. Each map keeps its
own exploration, beacons, entities and scripts in a slot, and the state's current-map fields are the same objects as the
slot's, so a view never needs to know there are others.

**Story** is data. A project declares flags, which are true or false, and counters, which are whole numbers; the game
adds read-only names for a lit beacon, a finished task and an item count. A script is a list of at most 64
steps drawn from 15 kinds, among them saying text, setting flags, giving items, warping, resting,
starting a battle and opening a deed. Scripts live on entities, in events with a trigger, and in tasks, which finish once
when their condition first holds. A script speaks of one map at a time. A task and an event may name the map they speak of, a warp step and a deed step may
name the map they act on, and a condition on a beacon may name the map it asks about. A task with a map acts on that map
when it finishes, even while the player is elsewhere, and a deed step can open ground on another map; the rule is in the
scripts reference, and a test holds it to the validator and the step. One script runs at a time, and a line of dialogue waits for the confirmation intent, so
a recording that carries intents carries the script as well.

## Creatures and the rules of play {#sec:rules}

The rules are pure functions in a layer that imports only the base. Creatures carry a hue instead of a named element,
so the combat chart is the colour wheel itself ([@fig:hues]). An attack of hue $a$ against a defender of hue $d$, in
degrees, is scaled by a multiplier $m$ ([@eq:effectiveness]),

$$ m(a, d) = 1 + \tfrac{1}{2}\sin(a - d) $$ {#eq:effectiveness}

which ranges from 0.5 to 1.5. An attack is strongest against a hue a quarter of the
wheel behind its own and weakest against one a quarter ahead, and an achromatic creature or move is always even. The
chart a player learns is the wheel the world is painted with.

![The hue wheel with the starter project's species and region signature hues placed on it. Achromatic species sit in the centre. Note that the species are spread all the way round the wheel.](../figures/fig_hues.png){#fig:hues width=75%}

A creature is a species, a level up to 50, experience, vigor, at most 4 known moves and a
variation of 4 small flat bonuses; a party holds up to 6 creatures and storage 60. Knowledge of a species feeds the reveal for things ([@sec:things]): seen starts at
0.2 and rises to 0.45, captured is 0.5, and mastered, reached at a creature of level
20, is 1.

**Battles.** A battle is plain data with its seeded generator inside, and the resolver takes both sides' actions for a
turn and returns the next battle and the events that happened, without changing the battle it was given. A side is a
party of up to 6 creatures with one in play. An action is a move, a scramble when no move has uses
left, a switch, a run in a wild battle, a capture (attunement, in the interface), or a bag item. Actions that are
not moves come first; among equals the higher staged pace goes first, and a tie is one seeded draw. Stats take stages
from minus to plus 6. A hit does the damage given by [@eq:damage],

$$ b = \Big\lfloor \frac{p\,(\ell + 9)\,A}{G \cdot 36} \Big\rfloor, \qquad \text{damage} = \max\big(1,\ \lfloor b\, r\, m \rfloor\big) $$ {#eq:damage}

where $p$ is the move's power, $\ell$ the user's level, $A$ the user's staged force or pace, $G$ the target's staged
guard, $m$ the hue multiplier rounded to hundredths and $r$ a spread drawn once from 90 to 100
percent, written as a fraction; the damage never exceeds the target's remaining vigor. The scramble has power
30, no hue and a recoil of 25 percent of the damage dealt. A run gains 15
percentage points for each earlier failure.

**Capture.** Attuning the lens to a creature in a wild battle comes before moves, so a failed attempt costs the turn.
The odds $P$ are a plain function of what is known ([@eq:capture]):

$$ \theta = 0.5\,\omega + 0.3\,\alpha + 0.2\,\phi, \qquad P = \min\big(P_{\max},\ P_{\min} + (P_{\max} - P_{\min})\,\theta + \delta\big) $$ {#eq:capture}

where $\omega = 1 - v / v_{\max}$ is the share of vigor lost ($v$ is the target's current vigor and $v_{\max}$ its greatest), $\alpha = \tfrac{1}{2}(1 + \cos(\lambda - \kappa))$ is how near the
lens hue $\lambda$, the signature hue of the region the player stands in, is to the creature's hue $\kappa$
(0.5 when either is missing), $\phi$ is the species' knowledge, $\delta$ is the shift of a lens filter, at most
50 percentage points, $P_{\min}$ is 0.05 and $P_{\max}$ is 0.95: no attempt is
hopeless and none is certain.

**Opponents and rest.** A challenger is a map entity that battles with its whole party, at one of 3 skills,
with randomness that is a function of the battle, so a recorded session replays exactly. A script's rest step heals the
party and sets the one rest point a lost battle returns the player to.

## Growth in play {#sec:growth}

A species may name a form it becomes. A creature is **ready** to change when it has reached the level that form asks for, if
one is given, and the player is **attuned** to a region of the creature's own hue: at least a stated share of that region's
tiles are at a stated stage or later, where a region counts as of the creature's hue within 30 degrees. Growth is
therefore tied to exploration, the game's one subject, and a creature changes because the player has come to know the place
it belongs to.

The rule is a pure function in the rules layer, and the simulation asks it at the three moments something that feeds it can
have changed: when a battle is left, because a level may have been gained; in a step in which a tile reached a new stage,
because a region's attunement may have risen; and when a one-shot deed has been applied, because a finished task, a capture
or a script's deed can open a whole region, or another map, with no tile near the player reaching a stage. It reads every
region of every map of the game. A creature that is ready is replaced in its place, in the party first and then in storage,
and a creature-changed event is raised; a form that is itself ready changes again in the same pass. The change draws no
random number and lives in the party and storage, so it is the same in every view, in a recording and in a save. The
interface says it in the active language through the box a script's lines use, but never over one: the line waits in a queue
until no box is open, no script is running and no battle is on.

## Saves {#sec:saves}

A save turns a state into a versioned plain object and back. The storage layer keeps 4 slots for each project,
one of them the autosave, written every 30 seconds, and refuses to overwrite a save it cannot read.
Recordings, which store intents rather than state, are in [@sec:recordings].


# Three views and their parity {#sec:views}

This section shows how three renderers present one world and how the claim that they agree is tested. A view is a function
from a game state, a frame and optional presentation options to pixels. A frame is a width, a height and RGBA bytes in a
buffer shaped like the browser's image data. A view reads the state and never changes it. The consequence is the first
promise of the paper: a tree to the north from above is the wall ahead on the ground, and no fact of the world depends on
which view is showing ([@fig:triple]).

![One scene in the three views, drawn by the real renderers from the same game state at one exploration value. Each frame is drawn at its shipped size and all are enlarged by the same factor. Note that the road and the signpost appear in all three: only the camera differs.](../figures/fig_triple.png){#fig:triple width=100%}

The three are named `topdown`, `chase` and `firstperson`, and one list, `VIEW_ORDER`, orders them from far to near
(3 in all). Nothing in the simulation depends on which is showing except how the player is steered: from above
a press walks to the next tile, and in the other two the axes are strafe and forward and the turn is free. All three are
reached through the same intent, so no view has behaviour of its own ([@tbl:views]).

| | Top-down | Chase | First person |
|------------------|------------------------|--------------------------|--------------------------|
| Drawn by | `drawTopDown` | `drawChase` | `drawFirstPerson` |
| Camera | follows the player, whole-pixel origin | behind and above the player, a function of position and facing | the player's own eye |
| Shipped frame | 240 by 160 | 320 by 200 | 320 by 200 |
| Steered by | tile steps | turn and walk, strafe | turn and walk, strafe |
| The player | a sprite | one more board, thinned when near | not drawn |
| Battle | the flat screen | staged from the chase camera | staged from the player's eyes |

: What each view draws and how it is steered. {#tbl:views}

**Switching.** One step along the order moves one view closer in and wraps from first person to top-down; the key `V`, the
gamepad's toggle button and the touch Switch view button all do it. The keys one, two and three choose a view directly,
and the exported player starts in the view its address names. Choosing the view already showing does nothing and raises
no event. Those keys and `V` are reserved, so none can be bound to an action, and every switch raises one view-changed event
that carries the view it came from as well as the one it went to.

## What the views share {#sec:shared}

Every view takes the colour of a tile through one function, so none can disagree about what a tile looks like. Every view
reads exploration smoothly ([@sec:smoothing]), colour through `applyReveal()` ([@sec:colour]), blend between levels of detail
([@sec:detail]), apply region order, tint, borders and mist ([@sec:regions; @sec:mist]) and, from the Metallic stage, the
view's highlight ([@sec:metal]). All are plain CPU code and are the reference: the decision log allows a faster renderer only if it matches them within a
stated tolerance ([@sec:limitations]).

## The three views {#sec:topdown}

The top-down view draws 16 pixels to a tile; a shipped frame is 240 by 160
pixels. The camera follows the player but stops at the map's edges and keeps its origin on a whole pixel so the world does
not shimmer.

The first-person view is a grid raycaster. One ray for each screen column finds the wall after crossing at most
64 cells, and each ground pixel is traced back to the tile it lands on. The camera plane has a
half-length of 0.66, which comfort settings may widen or narrow between 50 and 100 degrees
of horizontal field of view. Walls stand at their height, every low fence a ray crosses is drawn as a strip, the farthest first, and above the horizon a pixel is
the region's sky or a ceiling over a roofed tile. Entities are boards stood on the ground, clipped against each column's
wall depth. A shipped frame is 320 by 200 pixels. The camera
turns but does not tilt, which keeps the geometry a grid.

The chase view is the same raycaster drawn from another eye. A function draws the world from an eye, a position, a facing and
a height above the ground; the first-person view is that function with the player's own eye, and the chase view is it with
the camera's eye and the player's figure added. At the player's own eye height every operand is the one first person always
used, so first person is the picture it always was, and its golden frames hold that.

The camera sits 2.2 tiles behind the player and 0.9 tiles above the ground, on a boom that a wall or
a blocking entity shortens, and tips the horizon down a little so the player stands in the lower middle of the picture. The
player is one more board, whole from 1.6 tiles out, thinned between 1 tile and that
distance, and not drawn closer. The camera is a pure function of the player's position and facing, with no state of its
own, so a replay and a live game draw the same picture. The boom is the clearance along the line behind the player, found
exactly over the grid and eased by a fan of neighbouring lines so that a wall swinging across it as the player turns is met
gradually. With the boom shortened to nothing the frame is first person's, except for the entities that the chase view cuts
to the player's sight set, and a test draws both and compares.

What belongs to the eye is the wall search, the ground and ceiling, the boards and the haze. What stays the player's, because
it is a fact about where the player stands, is the sky and everything about exploration and sight: an entity is drawn only
inside the player's sight set, out to 24 tiles. A shipped frame is the size of a first-person frame.

A battle is the same battle in every view; from the ground views it is staged where the player stands, reading the state
and changing none of it.

## Parity {#sec:parity}

The guarantee that the views never disagree about the world is held by a separate module that draws nothing. For a state it
says what each view should show. For the top-down view it lists the tiles whose area meets the frame and the entities on
them. For the first-person view it works from the same rays and lists, for each column, the wall tile it ends on, the floor
tiles the ground pixels land on, and the entities whose board has a column nearer than the wall, each with its reveal stage.
For the chase view it gives the same description from the chase eye, with the entities cut to the player's sight set. The
module does not read which view is active and shares no drawing code with the views, only the geometry, and a test keeps the
constants it mirrors equal to the views' own.

The parity test holds the real frames to that description. It runs over seeded random states of the starter project and of
generated worlds, 7 worlds with 150 states each, with mixed exploration, and
asserts a floor of 1000 states visited. For each state it requires that:

- what first person shows lies in the sight set;
- every entity the chase view shows lies in the same set, while the walls and floors it shows may lie outside it, because
  the camera looks at ground the player cannot see;
- whatever the views list has one reveal stage, which the real pixels of every frame agree with;
- first person and the chase view show nothing that a large enough top-down frame leaves out; and
- collision, targeting and the digest do not depend on the view.

Separately, for a player at rest in the top-down view, three presses of the switch go all the way round and change nothing
but three view-changed events. The test also asserts that the states produced floors, walls, entities and both gray and
coloured tiles in large numbers, so a pass cannot hide an empty run.

The guarantee is a property of the tested states and not a proof: the description and the views share the geometry they are
meant to check, and the golden frames, not the parity test, pin the look of a frame ([@sec:verification]).


# The studio {#sec:studio}

This section shows how the studio edits a project without owning one. The studio is a shell around one open project. It
names no game: the page address picks a game among the folders under `games/`, a picker in the header lists them, and the
default is the one setting at the repository root. A game is a project, and the studio is a set of workshops,
8 built and 1 planned of 9, around a live playtest that updates as the
project is edited.

## Workshops {#sec:workshops}

A workshop is a value with an identifier, a title, a status of live or planned, and a function that mounts it into a
page and returns the function that takes it out again. The registry is one list ([@tbl:workshops]).

| Workshop | Edits |
|----------------------------|------------------------------------------------------------------------|
| Playtest | nothing: it runs the open project |
| Maps | tiles, collision, regions, encounter zones and the start |
| Regions and reveal | regions (hue, colour order, mist tint, sky) and the reveal tuning |
| Creatures | species |
| Moves | moves and their effects |
| Dialogue and events | flags, tasks, events and entity scripts |
| Encounters | encounter tables |
| Art | tile art and its provenance records |
| Export | planned: a placeholder |

: The workshops. {#tbl:workshops}

Every workshop that edits keeps its edits in a headless model and its page in a separate file, so tests drive every edit in
Node.

## The store and the command stack {#sec:store}

The store holds the open project value, its map files, art and validation problems, and an unsaved-changes flag. An update
takes the current value and returns the next, and revalidates. A project that fails validation still opens, its problems
are listed in the header, and the playtest shows a message instead of a game.

Every editor changes the project through a command: a label and a pair of pure functions, apply and revert, each taking
the target value and returning the next. The target is the project, one map file, one art image or one provenance
record. The stack groups commands into one undo step and keeps at most 200 steps.

## Validation and the playtest {#sec:validation}

A validation panel lists errors, which stop a game from booting, and warnings, which do not: a species no one can meet, a
map no warp reaches, and touching regions whose hues are too close under common colour-vision deficiencies
([@sec:things]).

The playtest owns the canvas, the loop, input, a reveal inspector, the pause menu, saves and sound. Its pause menu is
not yet complete: the Settings entry opens a placeholder (the studio's settings are in its header), while the exported
player's pause menu has a real settings screen ([@sec:player]). The playtest's session is kept, so switching workshops and
back shows the same game; a new project value boots a new game that keeps the player's place when
it can. Its tools add overlays, a time scale, a second view of the same game beside the first in any of the three, recording and story and
battle tools; because they change the game in ways a recording could not repeat, they are refused while one is
recording.

## Agents as authors {#sec:agents}

A command-line tool does without a browser what the studio does with one: it validates a project exactly as booting does,
renders a frame of any of the three views to an image, replays a recording to its digest, and makes, exports and packages a
game. Every command can print one JSON object, and every problem exits non-zero with all problems listed. The same tool
lists the games, reports which features of the format a game uses, makes a game from a skeleton or forks one, plays a whole
game from the plan the game supplies and records it ([@sec:recordings]), and builds the public site ([@sec:site]). An agent
can therefore author a game with the same checks a person has.


# Determinism and verification {#sec:verification}

This section shows what evidence backs the claims of the earlier sections and how each piece is checked. The claims are
checkable because the game is deterministic and the evidence is stored next to the code: digests, recordings, golden
frames, two independent descriptions, and a gate that runs them all.

## A seeded, stepped simulation {#sec:determinism}

Given a project, a seed and a list of intents, the game reaches the same state. The step takes its time as an argument,
and every caller advances it by the same fixed amount (60 steps per second). Every random choice comes from a
seeded generator, `mulberry32` in `src/core/rng.ts`, whose state is part of the game state; a battle carries its seed and
the number of draws it has made, and the encounter generator starts from a hash of the project identifier. Text is
translated only when shown.

## Two kinds of digest {#sec:digests}

A **state digest** compares simulation states. It is an FNV-style hash computed in two lanes, not cryptographic, and it
covers a stated subset of the state: the player, the view, the clock, the exploration field and the
lit beacons, and, when they are present or have moved off their start, the pending deeds, the encounter generator, the
story, the other maps and a battle in progress. A **frame digest** is a `SHA-256` over a frame's size and bytes and
compares pictures.

## Recordings {#sec:recordings}

A recording is the project identifier, the seed or start map, the intents in run-length form and the state digest after the
last step. Replaying reproduces the digest exactly, and a replay reports a digest every 100th step so a
mismatch can be placed. The view toggle of format 2 cycles the three views; the older format still
replays, with the toggle as the old flip between top-down and first person. The tests require that the committed recordings
replay to their stored digests, that two replays and a live game stepped by hand agree at every checkpoint, and that a
recording that does not fit its project or format is refused. A deliberate change to the simulation makes the recordings
fail, and a tool re-stamps their digests while keeping their inputs.

A recording of a whole game is made differently. A scripted player plays a game from a plan that the game supplies, a list of
goals such as talking to a person, beating a challenger, resting and walking to a tile, and it can play in any of the three
views; a test plays a small plan in each and requires the recording to replay to its digest in the view it was made in. The
repository holds 9 such recordings, one in each of the three views for each of its 3
games (3 from above, 3 in the chase view and 3 on the
ground). The gate's check of a game replays every recording of it and plays the plan again to require the stored recordings
byte for byte, so a rule change that makes the recorded choices stop winning fails there and the recordings are
regenerated, not re-stamped. What a whole-game recording shows is that the scripted player plays the game from its start to its ending and replays
exactly; it does not show that the game is balanced, and the starter's plan loses many of its battles on the way ([@sec:unfinished]).

## Golden frames and the reveal table {#sec:golden}

Stored frames catch what property tests cannot: a wall in the wrong place, a changed texture, a moved curve. There are
48 golden scenes: every combination of a view, one of 5 exploration levels spread across
the stages, and one of 3 places on the starter's road, and 3 further chase scenes
for its boom, its framing of a person and its held horizon. The ground views are drawn at 160 by
100 and the clock is fixed at 12.5 hours; each scene is set by explicit inputs, so nothing depends on how sight or the simulation behaves. The
test compares each frame digest with the stored one and the stored image with it. The scenes use a uniform field and the
default drawing options, so none shows smoothing between tiles of different value, a region with its own order or mist,
heights, or the stage marks ([@sec:evidence-gaps]).

The reveal has its own stored table: `reveal()` at 101 points, the sight cap, and `applyReveal` on
256 fixed combinations of colour, level, hue, highlight and extra mist. The test requires the code to
match it, and that nudging any one constant of the default tuning breaks the match.

## Independent descriptions {#sec:independent}

Two tests hold the code to something it does not share with itself. The parity test ([@sec:parity]) holds every view to a
description that draws nothing. The render-reference test keeps the slow, obvious code that the fast paths replaced and
requires the real code to give the same results on random inputs and the same bytes for whole frames. The reveal also
checks itself: for each invariant a test supplies a tuning that breaks it and requires a sentence that names it.

## The gate and local continuous integration {#sec:gate}

One command runs the gate, 15 checks, and prints one line for each: the toolchain files, the layer rule, the
provenance of assets and of each game's art, the backlog, the project schema, the string tables, the manuscripts, the
links between documents, the skeletons, every game, the test suite, the static build, the export and the type check. The
check of the games runs the command-line test on each folder under `games/`, and the export check exports every game and
every skeleton twice and requires the two to be identical and to hold no studio code. A check that cannot run prints a
skip, and a skip is never a pass.
The suite declares 1180 tests in 102 files, a static count of declarations; the runner's count is
higher.

Continuous integration is local, a recorded decision. A second command exports the committed tree of one revision into a
temporary folder, runs the gate there and prints a verdict bound to that commit and tree, refusing a skip; a push hook runs
it for each ref pushed. The manuscripts are inside the same discipline: a typed number, an unknown token, an uncited
entry or an undrawn figure fails the gate, and a separate command reports whether a rendered PDF is older than its sources.


# Performance {#sec:performance}

This section shows what a frame costs against a budget, how that was measured, and where the budget is missed. Every pixel of
the three views passes through `applyReveal`, so the cost of a frame is the cost of the CPU renderer.

## Budget and method {#sec:budget}

The budget is a design target, not a derived limit: a frame may cost 8 milliseconds at a shipped size,
about half of the 16.7 milliseconds of one step at 60 steps per second, which leaves the rest for
the step, the interface and the upload. A frame twice as wide and tall has four times the pixels, so its budget is 32
milliseconds. The benchmark fails when the median frame exceeds its budget by a factor of 1.5, which is
12 milliseconds at the shipped size and 48 at double. The scene is the starter project
at its spawn point with every tile fully explored; each case draws 20 frames to warm up, then times
100 and reports the median. The benchmark is not part of the gate, because timing depends on the machine.

## Measured {#sec:measured}

Frame times on Apple M4 Pro, darwin 27.2.0 with Node v26.13.1, measured on 2026-11-25, are in [@tbl:frames]; the chase view
draws at the first-person size and has its budget. Each cell is the lowest and highest of the medians of 3
consecutive runs of the benchmark. `tools/manuscripts/measure.mjs` records them in a data file that the paper's tokens read,
and nothing is timed while the paper is built. The range shows run-to-run spread on one machine, with one Node version; it is
not a confidence interval, and the times are those of drawing a frame, with no step, interface or upload.

| View | Frame | Full exploration, ms | Gradient, ms | Budget, ms |
|--------------------|----------------------|----------------------|----------------------|--------------|
| top-down | 240 by 160 | 3.3 to 3.4 | 9.4 to 9.4 | 8 |
| first person | 320 by 200 | 4.8 to 4.9 | 10.1 to 10.2 | 8 |
| chase | 320 by 200 | 5.0 to 5.0 | 10.6 to 10.6 | 8 |
| top-down, double | twice each side | 16.9 to 17.0 | not measured | 32 |
| first person, double | twice each side | 18.3 to 18.4 | not measured | 32 |
| chase, double | twice each side | 18.9 to 19.0 | not measured | 32 |

: Median milliseconds per frame. The third column is the benchmark's fully explored scene; the fourth is the same scene with exploration rising from none at one edge of the map to full at the other. {#tbl:frames}

Every case meets its budget on the fully explored scene, at the shipped sizes and at twice that. That scene is the cheapest
field the views meet: with every tile at one value the mist is exactly zero, every tile is at a whole level of detail so
nothing blends, and no pixel samples the field; the marks and pulses are off. A field in which exploration varies engages
mist, blending and smoothing at once, and the gradient column shows the result: at the shipped sizes all three views are over
the budget of 8 milliseconds and under the line of 12 at which the benchmark would fail.
Real play in partly explored ground can therefore exceed the budget while the benchmark passes. The benchmark has no such
case, so the gradient measurement is this paper's and not part of the gate, and it was not taken at double size
([@sec:evidence-gaps]). The consequence for the design is that the CPU reference is within budget on the cheapest scene and
over it on a ragged one, and a faster renderer would have to match it ([@sec:unfinished]).


# Export, packaging and the public site {#sec:export}

This section shows what leaves the studio and how each form is checked. A game made in the studio ships without the studio.
The decision log records a static web export first: a folder of plain files that any web server can host and that plays
offline once loaded. No browser engine is bundled. Three things are built from the same export: the folder itself, a desktop
folder that opens by double-click, and a public site that lists every game and plays each from a link.

## Export {#sec:exporting}

Exporting is done from the command line; the studio's Export workshop is a placeholder ([@sec:workshops]). The exporter
writes the page an exported game runs and only the engine modules reachable from the player's entry point, found by following
the imports of the type-stripped code. Because the player layer may not import the studio or the app ([@sec:layers]), nothing from either can be reached: the layer
rule is what keeps the studio out of a shipped game. The project file is copied byte for byte, with the folders the game needs: maps, art,
string tables and any other folder the project names. Recordings stay behind, as does the game's own build folder. The
licence and notice of the repository travel with every export and are named in its credits. Nothing records a time and the
walks are sorted, so two exports of the same project are byte for byte identical, which the gate checks for every game and
every skeleton by exporting each twice.

## The exported player {#sec:player}

The exported player runs the fixed-step loop with the same three views, battles, dialogue and stage pulses as the studio's
playtest, and starts in the view its address names or its own settings name. Keyboard, pointer look, gamepad and touch are
merged into one intent, and the browser's reduced-motion preference is honoured. It is smaller than the playtest on purpose:
it has no heads-up display, no party, bag or index screens and no saved games, because each of those would ship in every
exported game.

A failure is shown in the page and not left as a blank screen. A project that does not boot reports its problems, and a
file of the game that does not arrive, which leaves none of the game's own code running to say so, is caught by a small
guard in the page that tells the player to check the connection and reload; this matters on a host that is still spreading a
fresh publish.

It is made to be played from a phone by link alone. The page forbids zoom and scrolling, so a drag belongs to the game;
the canvas is scaled by a whole number of device pixels per game pixel, so every game pixel stays square; and on a touch
screen the whole stage is the touch surface, the left half steering and the right half looking. Buttons for confirming,
going back, opening the menu and switching view sit over the canvas and answer any pointer, a finger, a pen or a mouse on a
touch-screen laptop; the steering and looking zones answer touches only. The game waits behind a start card for a first tap or key, so that the first
gesture is never lost to a browser that wants one before it will lock the pointer, and it waits again, with the same card,
when its page was hidden. Those decisions are in one module that runs in Node.

Tab or P, a gamepad's start button, or the touch menu button opens a pause menu with Settings and Resume. Settings (a real
screen here, unlike the playtest's) holds the view the game starts in, the comfort values, the stage marks, the language when the project has more than one, and the
volume and mute. The choices take effect at once and are kept in the browser's storage under a key of the game's own, from
the shared settings layer ([@sec:layers]), so two games on one origin do not share them and the studio's settings are not
touched. When the browser has Web Audio the game has sound, which follows the reveal ([@sec:things]) and starts on the
first gesture; without it the game plays in silence and says so once.

## Provenance and credits {#sec:provenance}

Originality is enforced by what is allowed in. Every folder of assets that a game ships needs, for each file, a record of
its origin, author and terms, each non-empty; when a record is missing or incomplete, or names a missing file, the export
prints one problem per line and writes nothing, and the credits are written from those records and nothing else. The check
cannot read what a record says, so it rests on people to record generated art as such.

## A desktop folder {#sec:package}

A second tool turns an export into a folder a player can keep and open by double-click. Browsers will not load module files
from a local file, so the packager joins the exported modules into one classic script inside one page and answers the
player's requests for project, maps, strings and art from a table in the page. The folder holds that page, the credits, the
licence and notice, one launcher for each of three operating-system families and a small static server in plain Node. It is
not an installer or a signed application; its launchers have not been run, and the packaged page has run only in Node
against stand-ins for the browser ([@sec:limitations]).

## A public static site {#sec:site}

One command builds the whole workshop as plain static files that any web host serves, so that people can play from a link
with nothing to install. The site has a landing page that lists every game under `games/` with a picture, a paragraph and
what it shows, read from the game's own folder, and says how to play; each game's export under its own path, with its
licence, notice and credits, and a strip that links back to all games; the studio, built statically with its own copy of
the games so the game picker works; and the licence in a paragraph. The pages are plain HTML with inline styles and no
script, font or outside request, and every link and fetched address is relative, so the site works from the root of a host
and from a sub-path. Two builds are byte for byte the same.

Its check builds the site twice, requires the two to be identical, requires every link and address to resolve inside the
folder with nothing absolute or external and no script that reaches for the network, and boots each game's entry page in Node
against stand-ins for the browser at a sub-path address: every address it fetches is recorded, it must draw a first frame
behind the start card and draw again after the start. No real browser is involved, and the studio's page code is not run,
only its data checked.

Publishing is an ordinary push. The tool contacts nothing; with an option it lays the site out as it should appear at the
root of a `gh-pages` branch and prints the commands a person runs from a fresh clone, which add one commit to that branch
and push it without force, so each publish is one more commit and the working copy is never touched. The site of this
repository is published that way at <https://docxology.github.io/Frontier_Studio/>. A site on a Pages host is public even
when the repository is private, as this one is, so the pages, the credits and any source link are checked before
publishing. That the site is published says nothing about how it looks in a browser: the checks above ran in Node, and a written look
at it in real browsers is still to be done ([@sec:evidence-gaps]).


# Limitations and future work {#sec:limitations}

This section states what the evidence does not show and what is unfinished, as the repository records it now. The
next-actions list in `TODO.md` names 20 open backlog entries; the gaps below are those entries grouped
by what they limit, and each entry says what it owns and how to tell it is done.

## What the evidence does not cover {#sec:evidence-gaps}

**Frame cost in partly explored ground.** Every view is over its budget on the gradient scene of [@sec:measured], which the
benchmark does not contain and the gate does not run. **Looks that nothing pins.** No golden frame shows smoothing, a region
with its own order or mist, heights or the stage marks ([@sec:golden]). **What recordings carry.** Recordings omit menu input
and the playtest's tools, and one made with a turn speed other than the default stores the scaled turns. **Balance.** The
whole-game recordings show that a scripted player reaches each game's ending and replays exactly ([@sec:recordings]), not that
the game is well balanced: the starter's scripted playthrough loses many battles because its party begins at a low level.

**What has run in a browser.** Everything headless is exercised in Node, but the browser-facing work has only Node tests.
Sound has not been heard, and pointer lock, the gamepad, touch on a phone, the file pickers, comfort settings, stage marks,
the metallic glint and the desktop folder have not been exercised in a real browser. The exported player's start card, pause
menu and touch layout, and the public site, have been checked in Node against stand-ins for the browser; the site is
published ([@sec:site]), but no written look at the player or the studio in real browsers exists. The staged first-person
battle has not been looked at by eye, and at the smallest frame the player's creature stands partly under the message box.

**The toolchain.** The minimum Node version, 24, is tested only on a newer major version, and nothing checks
that the test index lists every test file.

**Method.** Parity is tested, not proved ([@sec:parity]), and originality is an allow-list whose records the gate cannot read
([@sec:provenance]). The figures fill a view with one exploration value for each stage, so they show stages and not the
ragged edge of a frontier. The paper's numbers move with the games, so a rendered paper goes stale until it is rendered
again.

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

**Smaller screens and menus.** The battle menu shows 4 rows, so the bag is reached by scrolling. The playtest's pause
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


# Availability {#sec:availability}

This paper describes version 0.1.0 of Frontier Studio, which is unreleased. The games are playable in a browser, with
nothing to install, at <https://docxology.github.io/Frontier_Studio/>: the page lists every game and each plays from its link
on a computer or a phone. The source repository is private; the source is available from the author. All of it is under the
Apache License 2.0: the studio, the engine, the tools, the documents, and the games, art, text and data under `games/` and
`templates/`. The licence text is in `LICENSE` and the notice in `NOTICE` at the root, and every export, desktop folder and
site carries both. The licence was chosen because it allows forks, including proprietary ones, grants patent rights
explicitly, and asks only that the licence and notice travel with what is passed on. A game made with the studio belongs to
its maker; only the engine files it ships carry these terms.

A person with the source can check the claims directly. Installing the development packages once and running the gate runs
every check of [@sec:gate]; a development server serves the studio on the loopback address; and the command-line tool
validates a game, reports which features it uses, draws a frame of any view, replays a recording to its digest, plays a whole
game and records it, exports a game and builds the public site ([@sec:site]). The paper's numbers are computed from the
source by one tool, and a separate command reports a rendered PDF that is older than its sources.


# References {#sec:references}
