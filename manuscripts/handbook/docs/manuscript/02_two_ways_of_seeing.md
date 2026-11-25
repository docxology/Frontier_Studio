# Your Two Ways of Seeing {#sec:views}

*From the hill above the landing, Oldcairn is a pattern: a road laid across a field like a stitch, a scatter of dark tree-crowns, a blue strip of water at the edge. You trace the road with a finger in the air. Then you let your breath out, drop into the lane, and the pattern stands up around you. The crowns are a wall of leaves taller than you are. The road runs away toward a gray seam where the world has not been drawn. Teasel, from her stool: "Same place. Different question."*

The game looks straight down on a tile world, and at any moment you may drop to the ground and see the same place at eye level. It is one world. A tree to your north from above is the wall of leaves ahead of you on the ground, and nothing about the game changes when you switch. Both pictures are drawn from the same game state, so a creature or a signpost that is present in one is present in the other, as the two pictures in [@fig:views] show.

![One place, seen from above and from the ground, from the same state of the game.](../../output/figures/fig_views.png){#fig:views width=100%}

## The key to switch

Press **V** to switch views. On a gamepad it is the top one of the four buttons on the right. On a touch screen it is the **Switch view** button. In the Playtest window there is also a button above the picture that names the view you would be switching to. The change is a short tilt of the picture, or, if you have asked for reduced motion, a plain cross-fade.

You can switch whenever you like, even in the middle of a battle: from above a battle is a flat screen, and on the ground it is staged in front of you. It is the same battle either way.

## From above

The top-down picture is {{TOPDOWN_WIDTH}} pixels wide and {{TOPDOWN_HEIGHT}} tall, drawn as large as will fit with every pixel kept square, and each tile of the ground is {{TILE_PIXELS}} pixels across. The camera follows you and stops at the edge of the map.

From above you walk tile to tile. Press toward a direction you are not facing and you turn to face it without moving. Hold the key a moment and you start to walk; a quick tap only turns. A held key walks on without stopping between tiles, and when you let go you finish the tile you are on and stop in its middle. A tile you cannot enter, such as a wall, a tree or a person standing in the way, is faced and not entered.

Use the top view when you want to **plan**: to read the shape of a region, to find the edge of a wall, to see where a path bends before you commit to it, or to line yourself up with something you want to talk to. It is also the view that shows you how people on the road can see you, because they look along straight lines.

## On the ground

The first-person picture is {{FIRSTPERSON_WIDTH}} pixels wide and {{FIRSTPERSON_HEIGHT}} tall. You move freely: forward and back, side to side, and you turn to look. On a computer you can click the picture to let the mouse do the looking, and press Escape to give the mouse back. Holding Shift sprints, at {{SPRINT_FACTOR}} times your walking pace, and it works from above as well.

Use the ground view to **feel** a place: the fog closing in at a distance, the haze that hangs thicker over ground you do not know, the walls that rise on either side. It is also the view that carries the heads-up display, described in the chapter on reading the screen: a compass, a small corner map, and the name of the region with how much of it you know.

## What the views share

Seeing does not depend on the view you are in. The game counts every tile that an eye anywhere in your own tile could see a part of. A wall that stops the view is itself seen, but what lies behind it is not, so the far side of a forest stays unknown until you walk around. Both views raise knowledge by the same rule, and the game is tested so that they never disagree about a fact of the world.
