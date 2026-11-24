# Vision

## The feeling

You start on a small patch of known ground. Everything past it is fog: blocky, pale, colourless shapes that might be trees or might be water. You walk toward one and it resolves. Edges sharpen, the mist thins, and the place turns out to be a meadow. Stay a while and it takes on its colour, one colour, the colour of that region. Do something that matters there and the rest of the spectrum arrives. Master it and the place gleams.

The map of where you have been is the look of the world itself. A player can tell at a glance, in either view, which places they know and how well.

## The three pillars

### One world, two views

The default view looks straight down on a tile world, as handheld games of the 1990s did: small sprites, a grid, a camera that follows the player. One button switches to a first-person camera with the controls and framing of a modern first-person shooter: free look, strafing, a held tool, a reticle and a compact heads-up display.

It is the same place. A tree to your north in one view is the wall ahead of you in the other. Creatures, people, doors and items sit at the same coordinates. You can switch at any moment, including mid-step, and nothing about the game changes.

The two views suit different things, and a good game uses both. From above you plan a route and read the shape of a region. On the ground you feel the fog close in, see a beacon glint between trunks, and meet a creature at eye level.

### Exploration is the art direction

Each tile carries one number: how well it is known. That number alone decides how the tile is drawn.

| Stage | What you see |
|---|---|
| Unseen | Coarse blocks, heavy mist, gray |
| Sketch | Sharper, clearing, still gray |
| Mono | Full detail, clear air, one colour: the region's signature hue |
| Spectrum | Hues open outward from the signature until the whole wheel shows |
| Metallic | Full colour with a moving sheen |

Seeing a place takes it as far as Mono. The later stages are earned by deeds there: lighting a beacon, befriending what lives there, finishing what the place asks of you. Colour is the reward the game pays out.

The same number will drive more than tiles. Creatures are gray silhouettes until known. Their index entries fill with colour as you learn them. Music starts thin and muffled in fog and gains voices as a region opens.

### A studio, not one game

Frontier Studio is the tool; games are what it makes. A game is a project: a folder of plain data describing maps, regions and their hues, creatures, moves, encounters, dialogue, events and art. The studio is a set of workshops, one per kind of data, around a live playtest that updates as you edit. Export produces a standalone game with no studio in it.

Agents are first-class authors. Everything the studio can do to a project, a command-line tool can do too, and a project is validated the same way whoever wrote it.

## Creatures and colour

Creatures carry a hue instead of a named element. Hue decides who has the advantage, by position on the colour wheel, so the chart players learn is the same wheel the world is painted with. A region's signature hue hints at what lives there. An achromatic creature, plain gray, is neutral against everything and is what most things look like before you know them.

## What this is not

- It is not a recreation of any existing game. The genre is the starting point; every name, creature, map, sprite and sound is made here.
- It is not a shooter. The first-person view borrows that genre's camera and controls, not its violence. What you hold is a tool for the game's own verbs.
- It is not a general engine. It makes one kind of game well.
