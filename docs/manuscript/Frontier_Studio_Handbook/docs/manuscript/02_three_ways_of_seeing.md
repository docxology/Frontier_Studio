# Your Three Ways of Seeing {#sec:views}

![Three questions asked of one place, each answered by the game itself. Notice that the signpost stands in every frame.](../../output/figures/fig_hb_vignette_threeways.png){#fig:hb_vignette_threeways width=100%}

*From the hill above the landing, Oldcairn is a pattern: a road laid across a field like a stitch, a scatter of dark tree-crowns, a blue strip of water at the edge. You trace the road with a finger in the air. Then you let your breath out, and the pattern lifts and tilts, and there you are on the lane in a small hooded cloak, seen from behind, with the road running ahead of you and the crowns standing up around you. Another breath, and the cloak is gone and the eyes are yours: the crowns are a wall of leaves taller than you are, and the road runs away toward a gray seam where the world has not been drawn. Teasel, from her stool: "Same place. Three questions."*

The game can be seen three ways, and you may change between them whenever you like. **From above** looks straight down on a tile world. **The chase view** follows a little behind and above you, so that you are in the picture. **First person** puts the camera in your own eyes. It is one world. A tree to your north from above is the wall of leaves ahead of you on the ground, and nothing about the game changes when you switch. All three pictures are drawn from the same game state, so a creature or a signpost that is present in one is present in the others, as the three pictures in [@fig:triple] show.

![One place, seen from above, from behind and from your own eyes, from the same state of the game. Notice that the road and the signpost are in all three: only the camera differs.](../../output/figures/fig_triple.png){#fig:triple width=100%}

## The keys to switch

Press **V** to step through the views: from above to the chase view, to first person, and back out to above. Press `1`, `2` or `3` to choose one directly: from above, the chase view, or first person. The number row and the number pad both work. On a gamepad the top one of the four buttons on the right steps through the views when you tap it. Hold it and press a bumper or the right trigger to choose directly: the left bumper for the view from above, the right bumper for the chase view and the right trigger for first person. On a touch screen a tap on **Switch view** steps through the views, and holding it opens a button for each view; slide your thumb to the one you want and let go. In the Playtest window there is also a button above the picture that names the view you would be switching to.

A game can also begin in the view you prefer. A game played from a link has a **view at start** row in its Settings, the studio's drawer has one too, and a game's page address can end in `?view=chase` or `?view=firstperson` to begin in one of those. The chapter on playing comfortably says more.

The change between two views is a short move of the picture. From above it turns until you face the top of the screen and tips down toward the ground; between the chase view and first person the camera draws in toward your shoulders or back out again. If you have asked for reduced motion, every change is a plain cross-fade. You can switch whenever you like, even in the middle of a battle: from above a battle is a flat screen, and in the other two it is staged in front of you. It is the same battle in all three.

## From above

The top-down picture is {{TOPDOWN_WIDTH}} pixels wide and {{TOPDOWN_HEIGHT}} tall, drawn as large as will fit with every pixel kept square, and each tile of the ground is {{TILE_PIXELS}} pixels across. The camera follows you and stops at the edge of the map.

From above you walk tile to tile. Press toward a direction you are not facing and you turn to face it without moving. Hold the key a moment and you start to walk; a quick tap only turns. A held key walks on without stopping between tiles, and when you let go you finish the tile you are on and stop in its middle. A tile you cannot enter, such as a wall, a tree or a person standing in the way, is faced and not entered.

Use the top view when you want to **plan**: to read the shape of a region, to find the edge of a wall, to see where a path bends before you commit to it, or to line yourself up with something you want to talk to. It is also the view that shows you how people on the road can see you, because they look along straight lines.

## The chase view

The chase view is the one that lets you see yourself. The camera floats behind you and a little above, looking the way you face, so you stand in the lower middle of the picture with your back to you. Your figure is a small cloaked shape with a mark on its back that points the way you are going, unless a game has drawn you something of its own.

You steer exactly as you do on the ground: forward and back, a sidestep to either side, and turning to look. The picture is the same size as the first-person one, {{FIRSTPERSON_WIDTH}} pixels wide and {{FIRSTPERSON_HEIGHT}} tall.

The camera keeps its distance but never goes into a wall. Back up against a tree and it comes in, closer and closer, until it is at your shoulders; backed all the way against something, the chase view is first person. Walk away from the wall and the camera rises and tips again as it goes out. If a sign or a person stands behind you, the camera stops in front of them rather than flying through. Something that does not block you, such as an item lying on the road, the camera may pass, and it grows thin as the camera nears it, so that it never fills the picture.

Use the chase view when you want to **travel**: you can see where you are going, and where you are in it, and a battle is staged from the same camera. It has its own small display of a compass, a corner map and the name of the region, described in the chapter on reading the screen, but no lens in the corner and no reticle; instead the thing you face is outlined in the picture. The camera may look at ground you have not seen, and then that ground is drawn as it is known, coarse, misted and gray. It never shows you a creature or a person that you could not have seen from where you stand.

The camera's habit of drawing in is easier to watch than to describe, and [@fig:hb_chase_wall] shows it.

![The chase camera as a wall comes up behind the player. Notice that the camera draws in, and that the figure thins out as the camera nears it, until the chase view is first person.](../../output/figures/fig_hb_chase_wall.png){#fig:hb_chase_wall width=100%}

## On the ground

The first-person picture is {{FIRSTPERSON_WIDTH}} pixels wide and {{FIRSTPERSON_HEIGHT}} tall. You move freely: forward and back, side to side, and you turn to look. On a computer you can click the picture to let the mouse do the looking, and press Escape to give the mouse back; that works in the chase view too. Holding Shift sprints, at {{SPRINT_FACTOR}} times your walking pace, and it works from above as well.

First person also lets you look up and down, a little way either side of level. Move the mouse up or down while it is doing the looking, push a pad's right stick up or down, drag up or down on the right half of a touch screen, or hold R to look up and C to look down (Page Up and Page Down work too, and both pairs can be changed in the key list). The horizon slides with your gaze, and everything drawn from it slides too: the ground, the walls, the boards and the pulse. Looking up at a tall wall shows more of it and the sky above, and looking down shows more of the ground. It does not change what blocks you, or what you can see over: a low fence is still seen over and a tall wall is not, whichever way you look. The chase view does not tilt for you, and a fixed horizon (the chapter on playing comfortably) keeps the horizon still in first person as well.

Use the ground view to **feel** a place: the fog closing in at a distance, the haze that hangs thicker over ground you do not know, the walls that rise on either side. It carries the whole heads-up display, described in the chapter on reading the screen: the lens, the reticle, a compass, a small corner map, and the name of the region with how much of it you know. Settings can leave the compass, the corner map and the region name out, and the prompt too, and show you the world alone.

## What the views share

Seeing does not depend on the view you are in. The game counts every tile that an eye anywhere in your own tile could see a part of, and it counts from where you stand, never from where the camera is. A wall that stops the view is itself seen, but what lies behind it is not, so the far side of a forest stays unknown until you walk around. All three views raise knowledge by the same rule, and the game is tested so that they never disagree about a fact of the world. What you are pointing at, what the prompt says and what the interact key does are the same in all three.

You now have three ways to look. The next chapter goes back to the fog and shows how a place earns each stage of its color.
