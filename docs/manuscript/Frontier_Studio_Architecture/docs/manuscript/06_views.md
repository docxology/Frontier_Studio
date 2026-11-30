# Three views and their parity {#sec:views}

This section establishes the views as functions of the state, the property that only the simulation writes the state, the three
renderers and the camera of the chase view, and the parity property that says they present one world, with exactly what its test
does and does not show.

\begin{definition}[View]\label{def:view}
A \emph{frame} \(F\) is a width, a height and red, green, blue and alpha bytes in a buffer shaped like the browser's image data. A
\emph{view} is a function \(V\) that, given a game state \(G\), a frame and optional presentation options, writes pixels into the frame:
\(F' = V(G, F, \mathit{opts})\). The options are presentation only: a field of view, a horizon, a mist, the stage marks. The three views
are \texttt{drawTopDown}, \texttt{drawChase} and \texttt{drawFirstPerson}, and they are plain CPU code, the reference that any faster
renderer must match.
\end{definition}

\begin{property}[Only the simulation writes the state]\label{ppt:single-writer}
During the play of a game, between a boot or a load and the next restart or load, every change to a component of the state is made
by code of the simulation layer, called from the step or from the few operations that the simulation offers (switching a map,
beginning or ending a battle, applying a capture or a growth). A view reads the state and writes only its frame; a layer that
listens to events or collects input does not assign to the state.
\end{property}

The property is a property of the whole tree and not of one function, and the types do not enforce it: the render layer may import
the simulation, and the state's fields are not read-only. It is held by structure and tested by a state that cannot be written.
**Held in** the layer rule of [@sec:layers], which makes the render, interface, audio, input and settings layers import the
simulation and never the other way, and in the convention that the step is the one caller of the operations that change the
state. **Checked by** `tests/single-writer.test.ts`, which draws everything that is drawn from a state (each view, the
prompt, every overlay, the heads-up display, the pulses, the moves between views, the world map, the battle flat and staged, the
pause menu with each of its screens opened and walked, the dialogue box and the pictures of the reveal workshop) from a read-only
view of the state, built from proxies, that throws on a write at any depth, whether to a field, a typed-array element, a set, an
array or a delete. It does so for every shipped game, in each of the three views, in three states: just begun, played for a while
and scattered with exploration, and in a battle. A fixture view that writes in each of six ways makes the helper throw, so a
silent helper cannot pass. The tests that drawing does not change the game (`tests/views.test.ts`, `tests/chase.test.ts`) remain
and compare values before and after. **Not shown:** that the test draws what it lists and no more, in those three states; a
write that only a state it does not build would reach would not be seen. The exceptions are named and are not violations of the
property as stated: the pause menu's changes to the party, the bag and the difficulty are menu actions that the simulation
applies, and a recording carries them; the studio's playtest tools can set a tile or place the player, and are refused while a
recording is made; a new game begins in the view the settings name, set once on the state before the first step; a restart, a
load and a boot replace the whole state; and the presentation empties the event queue once a frame. The views keep derived
caches of their own, a memo of the player's sight set for the chase view and a memo of the attunement the heads-up display
shows, outside the state and keyed by the map or the field, and they keep what they need to remember (a pulse list, a menu
stack, a transition) in presentation state of their own.

The consequence is the first promise of the paper: a tree to the north from above is the wall ahead on the ground, and no fact of
the world depends on which view is showing ([@fig:triple]).

![One scene in the three views, drawn by the real renderers from the same game state at one exploration value. Each frame is drawn at its shipped size and all are enlarged by the same factor. Note that the road and the signpost appear in all three: only the camera differs.](../../output/figures/fig_triple.png){#fig:triple width=100%}

The three are named `topdown`, `chase` and `firstperson`, and they are the first entries of a registry whose list, `VIEW_ORDER`,
orders them from far to near ({{VIEW_COUNT}} in all). An entry has two halves: the facts that the simulation and the devices need (a name, a
label, how it is steered, its family and nearness, the number a recording stores for it, the number its digest holds, and the pad button that chooses it), in `src/sim/view.ts`, and the drawing and the frame
size, in `src/render/views.ts`, where one call registers both. The player, the playtest, the transition between views, the recorder and the tools
ask the registry and name no view, so a fourth view is one registration, which `tests/view-registry.test.ts` makes from a test
file and finds in the cycle, the number keys, the recorder and the transition without a change to a shipped file. Nothing in the simulation depends on which is showing except how the player is steered: from above
a press walks to the next tile, and in the other two the axes are strafe and forward and the turn is free. All three are
reached through the same intent, so no view has behaviour of its own ([@tbl:views]).

| | Top-down | Chase | First person |
|------------------|------------------------|--------------------------|--------------------------|
| Drawn by | `drawTopDown` | `drawChase` | `drawFirstPerson` |
| Camera | follows the player, whole-pixel origin | behind and above the player, a function of position and facing | the player's own eye |
| Shipped frame | {{TOPDOWN_WIDTH}} by {{TOPDOWN_HEIGHT}} | {{FIRSTPERSON_WIDTH}} by {{FIRSTPERSON_HEIGHT}} | {{FIRSTPERSON_WIDTH}} by {{FIRSTPERSON_HEIGHT}} |
| Steered by | tile steps | turn and walk, strafe | turn and walk, strafe |
| The player | a sprite | one more board, thinned when near | not drawn |
| Battle | the flat screen | staged from the chase camera | staged from the player's eyes |

: What each view draws and how it is steered. {#tbl:views}

**Switching.** One step along the order moves one view closer in and wraps from first person to top-down; the key `V`, a tap of
the gamepad's view button and a tap of the touch Switch view button all do it. The keys one, two and three choose a view directly;
so does the view button of a pad held with the button the registry gives that view, and so does a hold of the touch button, which
opens a button for each view that a sliding finger can pick. The exported player starts in the view its address names. Choosing
the view already showing does nothing and raises no event. Those keys and `V` are reserved, so none can be bound to an action, and every switch raises one view-changed event
that carries the view it came from as well as the one it went to.

## What the views share {#sec:shared}

Every view takes the colour of a tile through one function, so none can disagree about what a tile looks like. The two properties of [@sec:invariants], \propertyref{ppt:no-colour} and \propertyref{ppt:one-colour}, test this sharing. Every view
reads exploration smoothly ([@sec:smoothing]), colour through `applyReveal()` ([@sec:colour]), blend between levels of detail
([@sec:detail]), apply region order, tint, borders and mist ([@sec:regions; @sec:mist]) and, from the Metallic stage, the
view's highlight ([@sec:metal]). All are plain CPU code and are the reference: the decision log allows a faster renderer only if it matches them within a
stated tolerance ([@sec:limitations]).

## The three views {#sec:topdown}

The top-down view draws {{TILE_PIXELS}} pixels to a tile; a shipped frame is {{TOPDOWN_WIDTH}} by {{TOPDOWN_HEIGHT}}
pixels. The camera follows the player but stops at the map's edges and keeps its origin on a whole pixel so the world does
not shimmer.

The first-person view is a grid raycaster. One ray for each screen column finds the wall after crossing at most
{{RAY_STEP_LIMIT}} cells, and each ground pixel is traced back to the tile it lands on. The camera plane has a
half-length of {{PLANE_LENGTH}}, which comfort settings may widen or narrow between {{FOV_MIN}} and {{FOV_MAX}} degrees
of horizontal field of view. Walls stand at their height, every low fence a ray crosses is drawn as a strip, the farthest first, and above the horizon a pixel is
the region's sky or a ceiling over a roofed tile. Entities are boards stood on the ground, clipped against each column's
wall depth and, behind a low fence, against the depth of the strips, so that a fence covers the feet of a person and not the head. A door that opens is one such entity: a leaf across its tile that narrows to a sliver at its hinge as it swings, with whether it is open held in the state and how far it has swung held by the views alone. A shipped frame is {{FIRSTPERSON_WIDTH}} by {{FIRSTPERSON_HEIGHT}} pixels, and a game may set the frame of each view in its
presentation block. The camera turns, and looks up and down without tilting: the rays stay level, so the geometry is a grid, and
looking moves the horizon by the tangent of the angle times the frame's height, within a limit, with everything drawn from the horizon (the ground, the walls at their heights,
the strips of the low fences, the boards and the stage pulse) moving with it. What blocks the view is the same at any angle, and the angle is
view state, as the walk cycle is: the step adds the intent's pitch to the player's and nothing in the simulation reads it, so no recording, save or digest holds it.
A fixed horizon keeps the horizon still. The walk of one ray over that grid is drawn in [@fig:ar_raycast].

![The raycaster's grid traversal. Left, in plan: a ray leaves the eye and crosses cells, each step going to the nearer of the next vertical and horizontal cell edge; it passes two low fences, which it records, and ends at a wall. Right, in elevation along the ray: the low fences are drawn as strips from the farthest to the nearest over the wall behind them, because the eye is above them. Note that the search stops at the step limit even if it meets no wall.](../../output/figures/fig_ar_raycast.png){#fig:ar_raycast width=100%}

The chase view is the same raycaster drawn from another eye. A function draws the world from an eye, a position, a facing and
a height above the ground; the first-person view is that function with the player's own eye, and the chase view is it with
the camera's eye and the player's figure added. At the player's own eye height every operand is the one first person always
used, so first person is the picture it always was, and its golden frames hold that.

The camera sits {{CHASE_BACK}} tiles behind the player and {{CHASE_HEIGHT}} tiles above the ground, on a boom that a wall or
a blocking entity shortens, and tips the horizon down a little so the player stands in the lower middle of the picture. The
player is one more board, whole from {{CHASE_SHOW_FIGURE}} tiles out, thinned between {{CHASE_HIDE_FIGURE}} tile and that
distance, and not drawn closer. The camera is a pure function of the player's position and facing, with no state of its
own, so a replay and a live game draw the same picture. The boom is the clearance along the line behind the player, found
exactly over the grid and eased by a fan of neighbouring lines so that a wall swinging across it as the player turns is met
gradually. With the boom shortened to nothing the frame is first person's, except for the entities that the chase view cuts
to the player's sight set, and a test draws both and compares.

What belongs to the eye is the wall search, the ground and ceiling, the boards and the haze. What stays the player's, because
it is a fact about where the player stands, is the sky and everything about exploration and sight: an entity is drawn only
inside the player's sight set, out to {{CHASE_SIGHT_DEPTH}} tiles. A shipped frame is the size of a first-person frame.

\begin{definition}[Chase camera]\label{def:chase}
Let \((x, y, \varphi)\) be the player's position and facing. The \emph{chase camera} is the function \texttt{chaseCamera} of the player's pose,
the map, the blocking things in the player's sight set, two presentation preferences (reduced motion and a fixed horizon) and the frame
height. It returns an eye at \((x, y) - \beta\,(\cos\varphi, \sin\varphi)\) looking along \(\varphi\), at a height that runs from the player's own eye height at
\(\beta = 0\) to the camera height at full boom; a tilt that runs from none to the chase pitch over the same range, unless a preference holds
both fixed; and a share of the player's figure to draw, zero at the hide distance and one from the show distance out. The boom \(\beta\) is
the least of the full boom and the \emph{eased clearance} of the line behind the player, less a margin and not below zero, where the eased
clearance is the least, over a fan of lines either side of the straight one, of the clearance of that line plus an allowance for each radian
it lies from the straight line.
\end{definition}

\begin{proposition}[The camera is a function and stays out of walls]\label{prop:chase}
The camera depends on nothing but the arguments of \defref{def:chase}: the same pose in the same map gives the same camera whatever came
before. The boom satisfies \(0 \le \beta \le B\) with \(B\) the full boom, and \(\beta\) never exceeds the larger of zero and the clearance of the straight line behind the
player less the margin, so the eye lies before the first tile on that line that stops it, or at the player when the clearance is smaller than the margin: a wall of any height, a solid tile, ground at another
level, the edge of the map, or a blocking thing in the sight set. With the boom shortened to nothing the eye is the player's own and the
frame is first person's.
\end{proposition}

\begin{proof}[Proof sketch]
The fan contains the straight line with no allowance, so the eased clearance is at most the clearance of the straight line, and the
boom is that less the margin, clipped at zero and at \(B\). The eye height, tilt and figure share are functions of \(\beta\) and the two
preferences. Nothing is stored between calls.
\end{proof}

The camera and its two neighbours are drawn together in [@fig:ar_cameras].

![The three cameras in plan and in elevation, for one player and one wall. Left, in plan: the top-down camera sits above the player and looks straight down; the chase camera sits on a boom behind the player, which a wall shortens; the first-person eye is the player's own. Right, in elevation: the same player, the wall, and the three heights of eye, with the field of view that each sees. Note that the boom stops short of the wall by the margin and that the wall hides what is behind it from both ground cameras.](../../output/figures/fig_ar_cameras.png){#fig:ar_cameras width=100%}

**Held in** `src/render/chase.ts` (`chaseCamera`, `boomClearance`, `eased`). **Checked by** `tests/chase.test.ts`: the camera is a function of the
player alone; over random states it never enters a wall, never leaves the map and is only pulled in by something; it eases as the player
turns; and a camera at the player is the first-person view byte for byte, bar the figure that is not drawn. **Not shown:** the random states are
the starter's, generated worlds and random worlds with heights; and the equality with first person is for the picture, and holds
except for the entities the chase view cuts to the player's sight set.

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

\begin{property}[The views show one world]\label{ppt:parity}
Let \(S_{v}(G)\) be the description of what view \(v\) should show for state \(G\), computed by the module \texttt{src/render/visible.ts}, and let
\(\Gamma\) be the states of the parity test. For every \(G \in \Gamma\): (i) what first person shows lies in the sight set of the player's tile; (ii)
every entity the chase view shows, from the eye of \defref{def:chase}, lies in that set, while the walls and floors it shows may lie outside it; (iii) whatever the views list has
one reveal stage, which the real pixels of every frame agree with; (iv) first person and the chase view show nothing that a large enough
top-down frame leaves out; and (v) collision, targeting and the digest do not depend on the view: a neighbouring tile can be walked onto
from above exactly when it can on the ground, the target is the same in every view, and three presses of the switch leave the digest as
it was apart from three view-changed events.
\end{property}

The parity test holds the real frames to that description. It runs over seeded random states of the starter project and of
generated worlds, {{PARITY_WORLDS}} worlds with {{PARITY_STATES_PER_WORLD}} states each, with mixed exploration, and asserts a floor of
{{PARITY_STATE_FLOOR}} states visited, so $\Gamma$ has at least that many members. It also asserts that the states produced floors, walls,
entities and both gray and coloured tiles in large numbers, so a pass cannot hide an empty run.

It is a property and not a proposition, for three reasons. The quantifier ranges over every state of every project, and $\Gamma$ is a
sample of the starter and a few generated worlds. The description and the views share the geometry they are meant to check: the grid
traversal, the camera plane and the boom (\propref{prop:chase}) are the same code or mirrored constants, so a wrong geometry would be wrong in both and pass. And
parity is about pictures, which the golden frames, not this test, pin ([@sec:verification]). **Held in** `src/render/visible.ts` and
the three views. **Checked by** `tests/parity.test.ts` and, for the digest, `tests/triple-view.test.ts`: a recorded walk in chase and in
first person reaches the same simulation digest apart from the view bits, and the digest tells the three views apart by exactly that
bit. **Not shown:** anything about projects other than the ones drawn, and anything the shared geometry gets wrong in both places.
