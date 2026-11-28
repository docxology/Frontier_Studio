# Three views and their parity {#sec:views}

This section shows how three renderers present one world and how the claim that they agree is tested. A view is a function
from a game state, a frame and optional presentation options to pixels. A frame is a width, a height and RGBA bytes in a
buffer shaped like the browser's image data. A view reads the state and never changes it. The consequence is the first
promise of the paper: a tree to the north from above is the wall ahead on the ground, and no fact of the world depends on
which view is showing ([@fig:triple]).

![One scene in the three views, drawn by the real renderers from the same game state at one exploration value. Each frame is drawn at its shipped size and all are enlarged by the same factor. Note that the road and the signpost appear in all three: only the camera differs.](../../output/figures/fig_triple.png){#fig:triple width=100%}

The three are named `topdown`, `chase` and `firstperson`, and one list, `VIEW_ORDER`, orders them from far to near
({{VIEW_COUNT}} in all). Nothing in the simulation depends on which is showing except how the player is steered: from above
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

The top-down view draws {{TILE_PIXELS}} pixels to a tile; a shipped frame is {{TOPDOWN_WIDTH}} by {{TOPDOWN_HEIGHT}}
pixels. The camera follows the player but stops at the map's edges and keeps its origin on a whole pixel so the world does
not shimmer.

The first-person view is a grid raycaster. One ray for each screen column finds the wall after crossing at most
{{RAY_STEP_LIMIT}} cells, and each ground pixel is traced back to the tile it lands on. The camera plane has a
half-length of {{PLANE_LENGTH}}, which comfort settings may widen or narrow between {{FOV_MIN}} and {{FOV_MAX}} degrees
of horizontal field of view. Walls stand at their height, every low fence a ray crosses is drawn as a strip, the farthest first, and above the horizon a pixel is
the region's sky or a ceiling over a roofed tile. Entities are boards stood on the ground, clipped against each column's
wall depth. A shipped frame is {{FIRSTPERSON_WIDTH}} by {{FIRSTPERSON_HEIGHT}} pixels. The camera
turns but does not tilt, which keeps the geometry a grid.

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
generated worlds, {{PARITY_WORLDS}} worlds with {{PARITY_STATES_PER_WORLD}} states each, with mixed exploration, and
asserts a floor of {{PARITY_STATE_FLOOR}} states visited. For each state it requires that:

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
