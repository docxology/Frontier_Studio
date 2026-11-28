# Abstract {#sec:abstract .unnumbered}

Frontier Studio is a workshop for building creature-collecting adventure games that can be played from above,
in a retro top-down view, from behind the player, in a chase view, and from the ground, in a first-person view of the same
world. In the games it makes,
how well a place is known is how it looks. Unexplored ground is coarse, misty and gray; exploring it brings
resolution, clear air, one colour, the whole spectrum and last a metallic sheen. This paper describes the
architecture that keeps that promise checkable. One simulation advances the game in fixed steps. Three views only
read its state. One function, the reveal, turns a single exploration number per tile into the appearance of every
drawn thing and the sound under the player.

The source is 168 TypeScript files in 15 layers whose imports a gate enforces;
9 of them run in Node without a browser, so tests draw all three views and compare them. It
runs with no build step and no runtime dependency. We give the reveal's curves as the code computes them, then the
simulation, the views and their parity, the rules, and the studio. The evidence is a seeded generator, recordings replayed to digests, 48 golden frames, a parity test over at
least 1000 random states, a slow reference renderer that the fast one must match byte for byte, and a
gate that runs on a clean export of a commit. All three views meet their frame budget on a fully explored scene and exceed it on a partly
explored one; we report both, and the gaps that remain. Every number in the paper is computed from the repository.



```{=latex}
\newpage
```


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
and art as plain data, watches a live playtest update and exports a standalone game. Three promises must hold whatever a
creator does: the views agree about the world; every picture and sound agrees about how known a place is, through one
ramp; and a project behaves identically for a person, a test and an agent, in a browser and in Node.

The paper's claim is that these promises can be held by structure and not by habit, and that the structure can be
inspected as running code. The simulation is the only place a fact of the world lives, and the views only read it
([@sec:views]). Everything drawn passes through one function ([@sec:reveal]). The source is cut into layers that may import
only the layers beneath them, which a gate enforces ([@sec:architecture]). A suite of 91 test files, stored
frames and recordings, and a frame-time budget keep the claims checkable ([@sec:verification; @sec:performance]). The module
boundary as a decision about what to hide follows Parnas [@parnas1972]; in the vocabulary of Hunicke, LeBlanc and Zubek
[@hunicke2004mda] the reveal is one mechanic whose dynamic is the pacing of exploration and whose aesthetic is discovery.

## Terms {#sec:terms}

**Exploration** is the number from zero to one stored for each tile that says how well it is known; it only rises. **Sight**
raises it to a cap just short of the Spectrum stage, and a **deed** raises it past the cap. A **stage** names where
exploration sits: Unseen, Sketch, Mono, Spectrum or Metallic. An **intent** is what the player wants in one step. A
**seam** is a small typed interface, with tests, where two large parts meet. A layer is **headless** when it never touches
a browser global and so runs in Node.



```{=latex}
\newpage
```


# Design goals and constraints {#sec:goals}

Each goal below has a mechanism that holds it and a test or check that notices when it breaks ([@tbl:goals]).

**One world, three views.** The game is simulated once and every view draws the same state; modes with their own movement
and rules would drift apart and multiply the cost of every feature. **One reveal.** One pure function maps exploration to
appearance for every view, sprite, menu and sound, so the look is tuned in one place. **Colour beyond one hue is earned.**
Walking brings a place to full detail and its signature colour and no further, so the rest of the spectrum stays meaningful
through a whole game. **Determinism.** Given a project, a seed and a list of intents, the game reaches the same state.
**No build step and no runtime dependency.** Source is TypeScript restricted to syntax that Node can strip, the engine
imports nothing from outside, and the minimum Node major version is 24. **Originality.** The genre is the
starting point and everything else is made here, enforced by an allow-list of provenance records and not a scan for names.
**Agents are authors.** Everything the studio does to a project, a command-line tool can do too. **Fail loudly.** No empty
handler and no silent fallback; the validator reports every problem with a path.

| Goal | Mechanism | Noticed by |
|----------------------|-------------------------------------------|-----------------------------------|
| One world, three views | `GameState`; views are `(state, frame) => void` | `tests/parity.test.ts`, `tests/views.test.ts` |
| One reveal | `reveal()` and `applyReveal()` | `tests/reveal.test.ts`, the golden table |
| Earned colour | the sight cap | `checkTuning`, `tests/reveal.test.ts` |
| Determinism | fixed step, seeded generators | `tests/replay.test.ts`, recordings |
| No build step | erasable TypeScript, `.ts` imports | the gate's layers and types checks |
| Originality | provenance records | the gate's provenance checks |
| Agents as authors | commands and a CLI over one project value | `tests/cli.test.ts`, `tests/commands.test.ts` |
| Fail loudly | the validator reports every problem | `tests/project.test.ts` |

: The goals, the mechanism that holds each, and what notices a break. {#tbl:goals}

Three constraints shape the work: the CPU renderers are the reference, which keeps pictures testable in Node and caps frame
size ([@sec:performance]); export is a static folder that plays offline ([@sec:export]); and continuous integration is
local ([@sec:verification]).



```{=latex}
\newpage
```


# Architecture {#sec:architecture}

## The shape of a frame and a step {#sec:shape}

A project is loaded into a game state. Input becomes an intent. The simulation advances the state in fixed steps
and appends events to a queue. A view draws the state into a pixel frame, passing every colour through the reveal.
Interface layers draw over the finished frame, and sound and the stage-change pulses listen to the events. The
studio wraps this loop with editors that change the project, and the loop reboots from the new project value.
Three properties carry the paper: everything a player changes is plain data, so it can be saved, digested and rebuilt; a
view is a function from that state to a frame, so it cannot reach into the step; and exploration is written only by the
simulation.

## Layers and their import rules {#sec:layers}

The source under `src/` is 168 files, about 28426 lines, in 15 layers, one for each
folder. A table in `tools/boundaries.mjs` lists the layers each may import, 71 imports in all, and the gate
fails on any other. Every import names its file with the `.ts`
ending, no import names a package, and a folder that is not in the table fails. Of the layers,
9 are headless: the gate fails if their code names `document`, `window`, `navigator`,
`localStorage`, `requestAnimationFrame` or an `HTML...Element` type. The other 6 may touch the
page ([@tbl:layers]; [@fig:layers]).

| Layer | Files | May import | Headless | Holds |
|----------|------|------------------------------------|---------|---------------------------------------|
| `core` | 5 | nothing | yes | maths, seeded randomness, colour, text keys |
| `reveal` | 8 | `core` | yes | the exploration-to-appearance contract |
| `world` | 17 | `core`, `reveal` | yes | tiles, maps, regions, exploration, sight, deeds, warps |
| `rules` | 9 | `core` | yes | creature, battle, capture and item rules |
| `content` | 9 | `core`, `rules` | yes | the project and map formats, validation |
| `sim` | 22 | `core`, `reveal`, `world`, `rules`, `content` | yes | state, intents, events, the step, scripts, saves, replay |
| `render` | 27 | `core`, `reveal`, `world`, `sim` | yes | frames, textures, the three views, overlays |
| `ui` | 11 | `core`, `reveal`, `sim`, `render` | yes | dialogue, menus, the battle screen |
| `input` | 7 | `sim` | no | devices turned into intents |
| `audio` | 6 | `core`, `reveal`, `world`, `sim` | no | sound as data, and an engine |
| `runtime` | 3 | `core`, `reveal`, `world`, `rules`, `content`, `sim` | yes | booting a project, saved games |
| `web` | 2 | `core`, `world`, `content`, `runtime` | no | loading and codecs only a browser can do |
| `player` | 2 | every layer but `studio` and `app` | no | the page an exported game runs |
| `studio` | 36 | every layer but `player` and `app` | no | the workshops that edit a project |
| `app` | 4 | every layer but `player` | no | the page that wires the studio together |

: The layers of `src/`, their size in files, the layers each may import, and whether each is headless. {#tbl:layers}

![The layers and the imports each may make, drawn from the rule the gate enforces. An arrow points from a layer to a layer it may import from, and an arrow that another path already implies is left out.](../figures/fig_layers.png){#fig:layers width=100%}

The rule is a decision about what each layer may know, in the sense of Parnas [@parnas1972]. The reveal imports only the
base, so the contract that decides every picture cannot depend on a map or a view; the rules layer imports only the base, so
battles are pure functions that cannot read the world. The rule has a visible cost: the content layer may not import the
world, so the limits on wall height that a map file may state are written in both places and a test keeps them equal.
Because the headless layers run in Node, tests can draw all three views and compare pixels.

## The three seams {#sec:seams}

Each seam is a small typed interface with tests, where new work plugs in ([@tbl:seams]).

| Seam | Where | Promise | Held by |
|------------------|------------------------|--------------------------------------|--------------------|
| Simulation and view | `GameState`; `View` in `src/render/frame.ts` | A view maps state to frame and never changes the state. | `tests/parity.test.ts`, `tests/views.test.ts` |
| Exploration and appearance | `reveal()` and `applyReveal()` | One number per tile decides every look and sound, the same in every view. | `tests/reveal.test.ts`, the golden table |
| Project and runtime | `validateProject()`; `bootProject()` | A project is plain data, fully validated before anything runs. | `tests/project.test.ts` |

: The three seams. {#tbl:seams}

The first is developed in [@sec:views], the second in [@sec:reveal], and the third below. The runtime sees a project
value and nothing of the editor that made it.

## The project format {#sec:project}

A game is a project: plain JSON in a folder. It carries a format version, currently 2, an identifier and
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
migrated as it is opened. A saved game and a recording each carry a version, currently 1 and 2. The starter project is 6 maps joined by warps, 9 regions,
12 species and 12 moves.



```{=latex}
\newpage
```


# The reveal contract {#sec:reveal}

The reveal turns how well a place is known into how it looks and sounds. Every formula below is the arithmetic of
the reveal layer and of the view-side sampling in `src/render/sample.ts`, in the order the code applies it, with the
shipped defaults.

## The exploration field {#sec:field}

Each tile carries one number, its exploration $e$, from zero (never seen) to one (mastered), in a flat array of
single-precision floats owned by the game state. A value only rises, and only the simulation writes it ([@sec:views]).
Sight raises a value up to a cap, and deeds past it.

## Sight {#sec:sight}

On every step the simulation raises the tiles around the player. A tile at distance $d$ from the player, measured
to its centre and inside the radius $R$, gains exploration at a rate that falls in a straight line from $\rho$ at the
player to nothing at the radius, and is never raised above the sight cap $c$:

$$ e' = \min\!\Big(c,\; e + \rho\,\Delta t\,\big(1 - \tfrac{d}{R}\big)\Big) \quad (d < R,\; e < c) $$ {#eq:sight}

with $\rho$ equal to 0.55 per second, $R$ equal to 4.5 tiles and $\Delta t$ one step. The cap
lies just short of the Spectrum start $e_S$ (0.6),

$$ c = e_{S} - \frac{1}{D} $$ {#eq:cap}

with $D$ equal to 512, so $c$ is about 0.598. A tile lifted by sight alone is in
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
and does not drive the picture; the five parameters below do ([@tbl:stages]). The names are those of
`REVEAL_STAGES` in `src/reveal/reveal.ts`, written with a capital in prose.

| Stage | Starts at | What is seen | How it is reached |
|----------|----------|---------------------------------------------|-----------------------------------|
| Unseen | 0 | coarse blocks, heavy mist, gray | the starting condition |
| Sketch | 0.15 | sharper and clearing, still gray until late | sight |
| Mono | 0.4 | full detail, nearly clear air, the region's one colour | sight, up to the cap |
| Spectrum | 0.6 | hues open outward from the signature | a deed |
| Metallic | 0.85 | full colour with a moving sheen | a deed, such as a finished task |

: The five stages, the exploration value at which each starts under the default tuning, and what the player sees. {#tbl:stages}

![The five stages, left to right, each drawn by the real top-down view (upper row) and the real first-person view (lower row) at the same place in the starter project. Each frame fills every tile with one exploration value: the middle of the stage, and for the last stage full exploration.](../figures/fig_stages.png){#fig:stages width=100%}

## The reveal function and its curves {#sec:curves}

The function `reveal(e)` returns the stage and five parameters, each following a smoothstep between two
exploration values:

$$ s(e; a, b) = t^{2}(3 - 2t), \qquad t = \operatorname{clamp}\!\Big(\frac{e - a}{b - a},\, 0,\, 1\Big) $$ {#eq:ramp}

Writing $s_x$ for the ramp of parameter $x$ with its own ends, the parameters are

$$ \begin{aligned}
\tau(e) &= 2^{\operatorname{round}(1 + 3\, s_{\tau}(e))} &&\text{texels along a tile edge}\\
\mu(e) &= 1 - s_{\mu}(e) &&\text{mist}\\
\sigma(e) &= s_{\sigma}(e) &&\text{saturation}\\
\eta(e) &= 360\, s_{\eta}(e) &&\text{open hue span, in degrees}\\
M(e) &= s_{M}(e) &&\text{metallic strength}
\end{aligned} $$ {#eq:params}

with the ends in [@tbl:ramps]. The texel count takes the powers of two from 2 to 16,
stepping where $1 + 3 s_\tau$ crosses a half. The curves are drawn from `reveal()` itself ([@fig:curves]).

| Parameter | Runs from | Ramp starts at | Ramp ends at |
|--------------------|-------------------------|---------------------------|----------------------------|
| detail | 2 texels | 0 | 0.4 |
| mist | full veil | 0 | 0.45 |
| saturation | gray | 0.3 | 0.55 |
| hue span | one hue | 0.6 | 0.85 |
| metallic | matte | 0.85 | 1 |

: The five ramps of the default tuning. A parameter is at its first value at and below the start and at its last value at and above the end. {#tbl:ramps}

![The reveal curves, drawn from `reveal()` itself. Each parameter is scaled to run from zero to one and the stage starts are marked. The texel count steps because it is a power of two.](../figures/fig_curves.png){#fig:curves width=85%}

The ramps are ordered on purpose, and the order is checked ([@sec:invariants]).

### Tuning {#sec:tuning}

The numbers that shape the curves are one plain value, `RevealTuning`, which a project may replace; the views, the sight
cap, the stage events and sound read it from the game state. `checkTuning` checks every invariant of [@sec:invariants] on
a grid of 2001 points and around every ramp end and stage start, and booting refuses a project whose
tuning breaks any.

## Drawing a colour {#sec:colour}

The function `applyReveal` takes the colour a thing would have when mastered, in hue $h$, saturation $s$ and
lightness $l$ [@smith1978hsl], and returns the colour to draw. Given the region's signature hue $h_s$, the open span
$\eta$, saturation $\sigma$, metallic strength $M$, a highlight term $q$ between zero and one, and the view's own
extra veil $x$:

$$ \begin{aligned}
h' &= h_s + \operatorname{clamp}\!\big(\Delta(h, h_s),\, -\tfrac{\eta}{2},\, \tfrac{\eta}{2}\big)\\
s' &= \max\!\big(s,\, f\big)\,\sigma, \qquad f = 0.3\Big(1 - \frac{\eta}{360}\Big)\\
l' &= \operatorname{clamp}\!\Big(\tfrac{1}{2} + \big(l - \tfrac{1}{2}\big)\big(1 + 0.35\,M\big) + 0.22\,M\,q^{2},\, 0,\, 1\Big)\\
c' &= c + (g - c)\,\operatorname{clamp}\!\big(0.82\,\mu + x,\, 0,\, 1\big)
\end{aligned} $$ {#eq:colour}

where $\Delta$ is the signed short-way difference of two hues, $c$ is the colour of the first three lines and $g$ is
the mist colour, a gray of 0.79 in each channel. The first line, for a region with the default order, pulls a
source hue toward the signature until it is within half the span: at span zero every colour is the signature hue, at
the maximum nothing moves. The floor $f$ tints grays with the signature hue while few hues are open, so the single colour
reads on stone as well as grass. The third line only adds light. A view snaps texture coordinates to the texel count,
$\operatorname{quantize}(u, \tau) = (\lfloor u\tau \rfloor + \tfrac{1}{2})/\tau$.

### Detail without popping {#sec:detail}

Left alone, the texel count changes picture in a single frame. A module of the reveal layer, `src/reveal/detail.ts`,
keeps the level $L(e) = 1 + 3\, s_{\tau}(e)$ continuous across its 4 whole levels and draws a tile
from the two neighbouring powers of two, weighted by the fractional part $w$ of $L$. By default the colours $c_a$ and $c_b$ of
the two quantized samples are mixed, $(1 - w)\,c_a + w\,c_b$; in the alternative mode an ordered dither [@bayer1973] takes the finer sample where
$w$ exceeds the threshold at that pixel.

### Mist that moves {#sec:mist}

The extra veil $x$ may carry drifting noise: 3 layers of value noise over world position and the
clock, the same in every view. With noise $n$ between zero and one,

$$ x = \mu\,\big(n - \tfrac{1}{2}\big)\,0.7\, b $$ {#eq:mistnoise}

where $b$ is a body factor that grows with distance and is neutral from above. The veil is proportional to the tile's
own mist, so a clear tile gets exactly nothing, and it swings around its mean. First person adds a distance haze,
heavier on unknown ground.

### Metallic {#sec:metal}

Each view supplies its highlight $q$, which only adds light, and only from the Metallic stage. From above, a glint
sweeps diagonally across the ground, one sweep taking 8 seconds; on the ground, from the first-person or chase eye, it
is a Blinn-style term [@blinn1977] that depends on the viewing direction. Both are scaled by what the ground takes,

$$ q = g_k\,\big(B + (1 - B)\,\beta\big) $$ {#eq:highlight}

where $\beta$ is the band, $B$ is a base of 0.15 and $g_k$ is a gain for the tile kind: water, beacons and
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

**Things.** A creature has knowledge $k$ between zero and one, kept for each species, and goes through the same two
functions as a tile; there is no second ramp. A thing on the map is drawn with the lower of what is known of it and
how explored its tile is,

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
Mono start $e_M$,

$$ f(e) = f_{\text{fog}}\Big(\frac{f_{\text{open}}}{f_{\text{fog}}}\Big)^{s(e;\,0,\,e_{M})} $$ {#eq:cutoff}

so fog is muffled. Music voices grow with the stage to 8 from Spectrum, and a shimmer joins at Metallic.

## Invariants {#sec:invariants}

These hold for every view and every tuning that boot accepts, each checked in `checkTuning` or on drawn frames by a
test. **The ends are fixed.** **Stages come in order** and **every parameter moves one way** as exploration
grows. **The order is fixed**: detail before colour, saturation full before any second hue, clear air before more hues,
no metal before the whole wheel. **Sight alone ends at one full colour**, and **an unexplored world drawn in any view
contains no coloured pixel.**



```{=latex}
\newpage
```


# The simulation {#sec:simulation}

The simulation advances the game. It is the one place where a fact of the world lives, and it knows which view is
active only to interpret the controls.

## State, intents and the fixed step {#sec:step}

The state, `GameState`, is one plain object: the current map and its exploration field, the player, the active view,
the clock, beacons, deeds, entities, the event queue, the reveal tuning, encounter generators, the party, the story, the
world of maps and the battle in progress. Everything the player changes is plain data, so it can be saved, digested and
rebuilt.

An **intent** is what the player wants this step: two axes, a turn, a view toggle, and optionally a direct choice of view,
a mouse turn, a sprint, an interaction, a confirmation that a dialogue box or a finished battle was closed, and a battle
choice. The toggle steps through the views in a fixed order, top-down, chase, first person, and back to the start. From
above the axes are compass directions; in the chase and first-person views they are strafe and forward.

The step is `step(state, intent, dt)`, and the time it advances is an argument. The fixed step is the convention of its
callers, the playtest, the player and the replay, which all advance by the same time, 60 steps per second.
In order, a step does only battle work while a battle is on; freezes movement while a script runs; switches the view if
asked; moves the player; raises exploration ([@sec:sight]); lights a beacon and applies deeds ([@sec:deeds]); queues
crossing events and rolls the encounter table of a zone entered; on entering a tile starts its scripts and takes a warp;
interacts with the target; runs the running script; lets challengers notice the player and advances the clock; and begins
a battle that was asked for, in the same step.

**Tile steps from above, free movement on the ground.** Positions are continuous in every view. From above, the rule
that turns a press into a walk to the next tile centre lives in the simulation, so a recording replays the same walk; a
press toward a direction the player is not facing only turns, until 0.12 seconds of holding it start the walk.
The player walks at 4.2 tiles per second, 1.6 times that when sprinting, with a body of radius
0.3 tiles; on the ground, in the chase and first-person views, the turn rate is 2.6 radians per second and each axis is tried on its own
so walls are slid along. A solid tile, a blocking entity or a climb is refused, and a step down of at most
2 levels is allowed.

**Target and events.** What the player points at is one function of the state, the nearest interactable thing along the
facing within 1.5 tiles, so the interaction, reticle and prompt cannot disagree. Events are facts the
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
when their condition first holds. One script runs at a time, and a line of dialogue waits for the confirmation intent, so
a recording that carries intents carries the script as well.

## Creatures and the rules of play {#sec:rules}

The rules are pure functions in a layer that imports only the base. Creatures carry a hue instead of a named element,
so the combat chart is the colour wheel itself ([@fig:hues]). An attack of hue $a$ against a defender of hue $d$, in
degrees, is scaled by

$$ m(a, d) = 1 + \tfrac{1}{2}\sin(a - d) $$ {#eq:effectiveness}

which ranges from 0.5 to 1.5. An attack is strongest against a hue a quarter of the
wheel behind its own and weakest against one a quarter ahead, and an achromatic creature or move is always even. The
chart a player learns is the wheel the world is painted with.

![The hue wheel with the starter project's species and region signature hues placed on it. Achromatic species sit in the centre.](../figures/fig_hues.png){#fig:hues width=75%}

A creature is a species, a level up to 50, experience, vigor, at most 4 known moves and a
variation of 4 small flat bonuses; a party holds up to 6 creatures and storage 60. Knowledge of a species feeds the reveal for things ([@sec:things]): seen starts at
0.2 and rises to 0.45, captured is 0.5, and mastered, reached at a creature of level
20, is 1.

**Battles.** A battle is plain data with its seeded generator inside, and the resolver takes both sides' actions for a
turn and returns the next battle and the events that happened, without changing the battle it was given. A side is a
party of up to 6 creatures with one in play. An action is a move, a scramble when no move has uses
left, a switch, a run in a wild battle, a capture (attunement, in the interface), or a bag item. Actions that are
not moves come first; among equals the higher staged pace goes first, and a tie is one seeded draw. Stats take stages
from minus to plus 6. A hit does

$$ b = \Big\lfloor \frac{p\,(\ell + 9)\,A}{G \cdot 36} \Big\rfloor, \qquad \text{damage} = \max\big(1,\ \lfloor b\, s\, m \rfloor\big) $$ {#eq:damage}

where $p$ is the move's power, $\ell$ the user's level, $A$ the user's staged force or pace, $G$ the target's staged
guard, $m$ the hue multiplier rounded to hundredths and $s$ a spread drawn once from 90 to 100
percent, written as a fraction; the damage never exceeds the target's remaining vigor. The scramble has power
30, no hue and a recoil of 25 percent of the damage dealt. A run gains 15
percentage points for each earlier failure.

**Capture.** Attuning the lens to a creature in a wild battle comes before moves, so a failed attempt costs the turn.
The odds are a plain function of what is known:

$$ \pi = 0.5\,w + 0.3\,\alpha + 0.2\,\phi, \qquad P = \min\big(P_{\max},\ P_{\min} + (P_{\max} - P_{\min})\,\pi + \delta\big) $$ {#eq:capture}

where $w = 1 - v / v_{\max}$ is the share of vigor lost, $\alpha = \tfrac{1}{2}(1 + \cos(\lambda - \kappa))$ is how near the
lens hue $\lambda$, the signature hue of the region the player stands in, is to the creature's hue $\kappa$
(0.5 when either is missing), $\phi$ is the species' knowledge, $\delta$ is the shift of a lens filter, at most
50 percentage points, $P_{\min}$ is 0.05 and $P_{\max}$ is 0.95: no attempt is
hopeless and none is certain.

**Opponents and rest.** A challenger is a map entity that battles with its whole party, at one of 3 skills,
with randomness that is a function of the battle, so a recorded session replays exactly. A script's rest step heals the
party and sets the one rest point a lost battle returns the player to.

## Saves and recordings {#sec:saves}

A save turns a state into a versioned plain object and back. The storage layer keeps 4 slots for each
project, one of them the autosave, written every 30 seconds, and refuses to overwrite a save it cannot
read.



```{=latex}
\newpage
```


# Three views and their parity {#sec:views}

A view is a function from a game state, a frame and optional presentation options to pixels. A frame is a width, a
height and RGBA bytes in a buffer shaped like the browser's image data. A view reads the state and never changes it. The
consequence is the first promise of the paper: a tree to the north from above is the wall ahead on the ground, and no
fact of the world depends on which view is showing ([@fig:triple]).

![One scene in the three views, drawn by the real renderers from the same game state at one exploration value. Each frame is drawn at its shipped size and all are enlarged by the same factor.](../figures/fig_triple.png){#fig:triple width=100%}

## What the views share {#sec:shared}

Every view takes the colour of a tile through one function, so none can disagree about what a tile looks like. Every view
reads exploration smoothly ([@sec:smoothing]), colour through `applyReveal()` ([@sec:colour]), blend between levels of detail
([@sec:detail]), apply region order, tint, borders and mist ([@sec:regions; @sec:mist]) and, from the Metallic stage, the
view's highlight ([@sec:metal]). All are plain CPU code and are the reference: the decision log allows a faster renderer
only if it matches them within a stated tolerance, and none exists yet.

## The three views {#sec:topdown}

The top-down view draws 16 pixels to a tile; a shipped frame is 240 by 160
pixels. The camera follows the player but stops at the map's edges and keeps its origin on a whole pixel so the world does
not shimmer.

The first-person view is a grid raycaster. One ray for each screen column finds the wall after crossing at most
64 cells, and each ground pixel is traced back to the tile it lands on. The camera plane has a
half-length of 0.66, which comfort settings may widen or narrow between 50 and 100 degrees
of horizontal field of view. Walls stand at their height, a low fence is drawn as a strip, and above the horizon a pixel is
the region's sky or a ceiling over a roofed tile. Entities are boards stood on the ground, clipped against each column's
wall depth. A shipped frame is 320 by 200 pixels. The camera
turns but does not tilt, which keeps the geometry a grid.

The chase view is the same raycaster drawn from another eye. The camera sits 2.2 tiles behind the player and
0.9 tiles above the ground, on a boom that a wall or a blocking entity shortens, and tips the horizon down a
little so the player stands in the lower middle of the picture. The player is one more board, whole from
1.6 tiles out, thinned between 1 tile and that distance, and not drawn closer. The
camera is a pure function of the player's position and facing, with no state of its own, so a replay and a live game draw
the same picture. Sight stays the player's: an entity is drawn only inside the player's sight set, out to
24 tiles. A shipped frame is the size of a first-person frame.

A battle is the same battle in every view; from the ground views it is staged where the player stands, reading the state
and changing none of it.

## Parity {#sec:parity}

The guarantee that the views never disagree about the world is held by a separate module that draws nothing. For a
state it says what each view should show: for the top-down view the tiles whose area meets the frame and the entities on
them; for the first-person view, from the same rays, one for each column, the wall tile each ends on, the floor tiles the
ground pixels land on, and the entities whose board has a column nearer than the wall, each with its reveal stage; for the
chase view the same description from the chase eye, with the entities cut to the player's sight set. It does not read which
view is active and shares no drawing code with the views, only the geometry, and a test keeps the constants it mirrors
equal to the views' own.

The parity test holds the real frames to that description. Over seeded random states of the starter project and of
generated worlds, 7 worlds with 150 states each and a floor of
1000 states asserted to have been visited, with mixed exploration, it requires that what first person
shows lies in the sight set; that every entity the chase view shows lies in the same set, while the walls and floors it
shows may lie outside it, because the camera looks at ground the player cannot see; that whatever the views list has one
reveal stage, which the real pixels of every frame agree with; that first person and the chase view show nothing a large
enough top-down frame leaves out; and that collision, targeting and the digest do not depend on the view. For a player at
rest in the top-down view, three presses of the switch go all the way round and change nothing but three view-changed
events. The test also asserts that the states produced floors, walls, entities and both gray and coloured tiles in large
numbers, so a pass cannot hide an empty run.

The guarantee is a property of the tested states and not a proof: the description and the views share the geometry they
are meant to check, and the golden frames, not the parity test, pin the look of a frame ([@sec:verification]).



```{=latex}
\newpage
```


# The studio {#sec:studio}

The studio is a shell around one open project. A game is a project, and the studio is a set of workshops,
8 built and 1 planned of 9, around a live playtest that updates
as the project is edited.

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

The playtest owns the canvas, the loop, input, a reveal inspector, the pause menu, saves and sound. Its session is kept, so
switching workshops and back shows the same game; a new project value boots a new game that keeps the player's place when
it can. Its tools add overlays, a time scale, a second view, recording and story and
battle tools; because they change the game in ways a recording could not repeat, they are refused while one is
recording.

## Agents as authors {#sec:agents}

A command-line tool does without a browser what the studio does with one: it validates a project exactly as booting does,
renders a frame of any view to an image, replays a recording to its digest, and makes, exports and packages a game.
Every command can print one JSON object, and every problem exits non-zero with all problems listed.



```{=latex}
\newpage
```


# Determinism and verification {#sec:verification}

The claims of the earlier sections are checkable because the game is deterministic and the evidence is stored next to the
code.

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

A recording is the project identifier, the seed or start map, the intents in run-length form and the state digest after
the last step. Replaying reproduces the digest exactly, and a replay reports a digest every 100th step
so a mismatch can be placed. The view toggle of format 2 cycles the three views; the older format still
replays, with the toggle as the old flip between top-down and first person. The tests require that the committed recording replays to its stored digest, that two
replays and a live game stepped by hand agree at every checkpoint, and that a recording that does not fit its project or
format is refused. A deliberate change to the simulation makes the recordings fail, and a tool re-stamps their digests
while keeping their inputs.

## Golden frames and the reveal table {#sec:golden}

Stored frames catch what property tests cannot: a wall in the wrong place, a changed texture, a moved curve. There are
48 golden scenes: every combination of a view, one of 5 exploration levels spread across
the stages, and one of 3 places on the starter's road, and 3 further chase scenes
for its boom, its framing of a person and its held horizon. The ground views are drawn at 160 by
100 and the clock is fixed at 12.5 hours; each scene is set by explicit inputs, so nothing depends on how sight or the simulation behaves. The
test compares each frame digest with the stored one and the stored image with it. The scenes use a uniform field and the
default drawing options, so none shows smoothing between tiles of different value, a region with its own order or mist,
heights, or the stage marks ([@sec:limitations]).

The reveal has its own stored table: `reveal()` at 101 points, the sight cap, and `applyReveal` on
256 fixed combinations of colour, level, hue, highlight and extra mist. The test requires the code to
match it, and that nudging any one constant of the default tuning breaks the match.

## Independent descriptions {#sec:independent}

Two tests hold the code to something it does not share with itself. The parity test ([@sec:parity]) holds every view to a
description that draws nothing. The render-reference test keeps the slow, obvious code that the fast paths replaced and
requires the real code to give the same results on random inputs and the same bytes for whole frames. The reveal also
checks itself: for each invariant a test supplies a tuning that breaks it and requires a sentence that names it.

## The gate and local continuous integration {#sec:gate}

One command runs the gate and prints one line for each check, from the toolchain files and the layer rule through the
provenance of assets, the string tables, the manuscripts, the test suite and the export to the type check. A check that
cannot run prints a skip, and a skip is never a pass.
The suite declares 1049 tests in 91 files, a static count of declarations; the runner's count is
higher.

Continuous integration is local, a recorded decision. A second command exports the committed tree of one revision into a
temporary folder, runs the gate there and prints a verdict bound to that commit and tree, refusing a skip; a push hook runs
it for each ref pushed. The manuscripts are inside the same discipline: a typed number, an unknown token, an uncited
entry or an undrawn figure fails the gate, and a separate command reports whether a rendered PDF is older than its sources.



```{=latex}
\newpage
```


# Performance {#sec:performance}

Every pixel of the three views passes through `applyReveal`, so the cost of a frame is the cost of the CPU renderer.

## Budget and method {#sec:budget}

A frame may cost 8 milliseconds at a shipped size, about half of the 16.7 milliseconds of
one step at 60 steps per second. A frame twice as wide and tall has four times the pixels, so its budget is 32
milliseconds. The benchmark fails when the median frame exceeds its budget by a factor of 1.5, which is
12 milliseconds at the shipped size and 48 at double. The scene is the starter project
at its spawn point with every tile fully explored; each case draws 20 frames to warm up, then times
100 and reports the median. The benchmark is not part of the gate, because timing depends on the machine.

## Measured {#sec:measured}

Frame times on Apple M4 Pro, darwin 27.2.0 with Node v26.13.1, measured on 2026-11-25, are in [@tbl:frames]; the chase view
draws at the first-person size and has its budget. Each cell is the lowest and highest of the medians of 3 consecutive runs, which
`tools/manuscripts/measure.mjs` records in a data file that the paper's tokens read; nothing is timed while the paper is
built.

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
nothing blends, and no pixel samples the field; the marks and pulses are off, and the step, the interface and the upload are not timed. A field in which exploration varies engages mist, blending and smoothing at once,
and the gradient column shows the result: at the shipped sizes all three views are over the budget of 8
milliseconds and under the line of 12 at which the benchmark would fail. Real play in partly explored ground
can therefore exceed the budget while the benchmark passes. The benchmark has no such case, and the gradient measurement
is this paper's and not part of the gate ([@sec:limitations]). The decision log permits a GPU renderer, with the CPU views
as reference and fallback; none exists.



```{=latex}
\newpage
```


# Export and packaging {#sec:export}

A game made in the studio ships without the studio. The decision log records a static web export first: a folder of plain
files that any web server can host and that plays offline once loaded. No browser engine is bundled.

## Export {#sec:exporting}

Exporting is done from the command line; the studio's Export workshop is a placeholder ([@sec:workshops]). The exporter
writes the page an exported game runs and only the engine modules reachable from the player's entry point, found by following
the imports of the type-stripped code. Because the player
layer may not import the studio or the app ([@sec:layers]), nothing from either can be reached: the layer rule is what keeps
the studio out of a shipped game. The project file is copied byte for byte, with the folders the game needs: maps, art,
string tables and any other folder the project names. Recordings stay behind. Nothing records a time and the walks are
sorted, so two exports of the same project are byte for byte identical, which the gate checks by exporting the starter
twice.

The exported player runs the fixed-step loop with the same views, battles, dialogue and stage pulses, starts in the view
its address names, and shows any failure in the page. It has no sound, touch controls, settings, stage marks, pause menu or saved games ([@sec:limitations]).

## Provenance and credits {#sec:provenance}

Originality is enforced by what is allowed in. Every folder of assets that a game ships needs, for each file, a record of
its origin, author and terms, each non-empty; when a record is missing or incomplete, or names a missing file, the export
prints one problem per line and writes nothing, and the credits are written from those records and nothing else. The check
cannot read what a record says, so it rests on people to record generated art as such.

## A desktop folder {#sec:package}

A second tool turns an export into a folder a player can keep and open by double-click. Browsers will not load module files
from a local file, so the packager joins the exported modules into one classic script inside one page and answers the
player's requests for project, maps, strings and art from a table in the page. The folder holds that page, the credits, one
launcher for each of three operating-system families and a small static server in plain Node. It is not an installer or a
signed application; its launchers have not been run, and the packaged page has run only in Node against stand-ins for the
browser ([@sec:limitations]).



```{=latex}
\newpage
```


# Limitations and future work {#sec:limitations}

The paper's claims are limited by what the repository does. These are the known gaps that bear on the architecture.

## What the evidence does not cover {#sec:evidence-gaps}

**Frame cost in partly explored ground.** Every view is over its budget on the gradient scene of [@sec:measured], which
the benchmark does not contain and the gate does not run. **Looks that nothing pins.** No golden frame shows smoothing, a region with its own order or mist, heights or the stage
marks ([@sec:golden]). **What recordings carry.** Recordings omit menu input and the playtest's tools.

**What has run in a browser.** Everything headless is exercised in Node, but the browser-facing work has only Node tests:
sound has not been heard, and pointer lock, the gamepad, touch, the file pickers,
comfort settings, stage marks, the metallic glint and the desktop folder have not been exercised in a real browser. The minimum Node version, 24, is tested only on a newer major version.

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



```{=latex}
\newpage
```


# Availability {#sec:availability}

This paper describes version 0.1.0 of Frontier Studio, which is unreleased. The repository is
`docxology/Frontier_Studio`. No licence has been chosen: which to use, and whether the engine is licensed apart from the
games made with it, is the one decision the decision log leaves open, and until it is made all rights are reserved. The
paper therefore promises no public access to the code.

A person with the repository can check the claims directly. Installing the development packages once and running the gate
runs every check of [@sec:gate]; a development server serves the studio on the loopback address; and the command-line tool
validates a project, draws a frame of any view, replays a recording to its digest and exports a game. The paper's
numbers are computed from the source by one tool, and a separate command reports a rendered PDF that is older than its
sources.



```{=latex}
\newpage
```


# References {#sec:references}
