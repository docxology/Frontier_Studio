# Vision

This document owns the feeling of a finished game and the three ideas every game made here rests on. It does not give numbers, formats or structure. For those see [REVEAL.md](REVEAL.md) (how exploration becomes appearance), [RULES.md](RULES.md) (creatures and battles), [PROJECT_FORMAT.md](PROJECT_FORMAT.md) (what a game is made of) and [ARCHITECTURE.md](ARCHITECTURE.md) (how the code is built). The choices that follow from the vision are in [DECISIONS.md](DECISIONS.md).

## The feeling

You start on a small patch of known ground. Everything past it is fog: blocky, pale, colourless shapes that might be trees or might be water. You walk toward one and it resolves. Edges sharpen, the mist thins, and the place turns out to be a meadow. Stay a while and it takes on its colour, one colour, the colour of that region. Do something that matters there and the rest of the spectrum arrives. Master it and the place gleams.

The map of where you have been is the look of the world itself. A player can tell at a glance, in any of the three views, which places they know and how well.

## The three pillars

### One world, three views

The default view looks straight down on a tile world, as handheld games of the 1990s did: small sprites, a grid, a camera that follows the player and stops at the edge of the map, and walking from one tile to the next. A second view stands the world up behind the player: a chase camera over the shoulder, with the player in the picture, walking forward and strafing. A third is first person, from the player's own eyes: strafing, turning with the keys, a pad or the mouse, a held lantern-lens, a reticle and a compact heads-up display. The player turns the camera but cannot tilt it.

It is the same place. A tree to your north in one view is the wall ahead of you in the others. Creatures, people, doors and items sit at the same coordinates. You can switch at any moment, including mid-step, and nothing about the game changes. One button steps through the three and the number keys choose one. Walls have heights: a low fence is seen over, a ledge can be jumped down, a cliff stops you.

The three views suit different things, and a good game uses all of them. From above you plan a route and read the shape of a region. From behind you see yourself in the world while you walk it. In first person you feel the fog close in, see a beacon glint between trunks, and meet a creature at eye level. [TRIPLE_VIEW.md](TRIPLE_VIEW.md) says how they fit together.

### Exploration is the art direction

Each tile carries one number: how well it is known. That number alone decides how the tile is drawn.

| Stage | What you see |
|---|---|
| Unseen | Coarse blocks, heavy mist, gray |
| Sketch | Sharper, clearing, still gray |
| Mono | Full detail, clear air, one colour: the region's signature hue |
| Spectrum | Hues open outward from the signature until the whole wheel shows |
| Metallic | Full colour with a moving sheen |

Seeing a place takes it as far as Mono, and walls block the view, so the far side of a forest stays unknown until you go around. The later stages are earned by deeds there: lighting a beacon, attuning to something that lives there for the first time, finishing what the place asks of you. Colour is the reward the game pays out. A region decides in what order its colours arrive and may tint its mist, so each place has its own palette of discovery.

The same number drives more than tiles. A creature is a gray silhouette until you know it, and its index entry fills with colour as you learn it. The heads-up display and the interaction prompt take their colour from the ground under you. Music starts thin and muffled in fog and gains voices as a region opens. When a place crosses into a new stage a pulse spreads from it.

The stages can be read without colour: marks laid over the picture and a thinner mist keep the progression visible to a player who cannot tell hues apart, and the studio warns when neighbouring regions' hues are too close to tell apart.

### A studio, not one game

Frontier Studio is the tool; games are what it makes. A game is a project, a folder under `games/` of plain data describing maps joined by warps, regions and their hues, creatures, moves, items, encounters, dialogue, events, text in more than one language, and art. The studio is a set of workshops, one per kind of data, around a live playtest that updates as you edit. Export produces a standalone game with no studio in it, which can also be packaged as a folder that opens by double-click, and every game can be put on a public site that plays from a link, on a phone too.

Agents are first-class authors. Everything the studio does to a project, a command-line tool can do too, and a project is validated the same way whoever wrote it.

## Creatures and colour

Creatures carry a hue instead of a named element. Hue decides who has the advantage, by position on the colour wheel, so the chart players learn is the same wheel the world is painted with. A game can pair a region's signature hue with the creatures that live there. An achromatic creature, plain gray, is neutral against everything and is what most things look like before you know them.

You meet creatures in the grass, and you meet people who challenge you. A battle is the same battle in every view: from above a flat screen, on the ground staged where you stand. You fight, switch, run, use what is in your bag, or attune the lantern-lens to a creature to make it a companion. Losing costs nothing but the walk back: you return to the last place you rested, with your party mended.

## What this is not

- It is not a recreation of any existing game. The genre is the starting point; every name, creature, map, sprite and sound is made here ([ORIGINALITY.md](ORIGINALITY.md)).
- It is not a shooter. The first-person view borrows that genre's camera, not its violence. What you hold is a tool for the game's own verbs.
- It is not a general engine. It makes one kind of game well.
