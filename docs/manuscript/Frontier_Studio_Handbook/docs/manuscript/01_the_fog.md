# The World Before You Know It {#sec:fog}

*The ferry leaves the landing at Oldcairn before you have found your feet. Ahead, the shore is a gray slope of crates stacked on crates, and the crates are the trees. The water is the colour of the sky and the sky is the colour of nothing. Teasel, the lamp-keeper, is the only thing for a hundred paces with an edge on it. She holds up her lantern, and its light does not reach very far. "Everybody arrives like this," she says. "Walk toward something."*

You begin on a small patch of known ground, and everything past it is fog: blocky, pale, colourless shapes that might be trees and might be water. Walk toward one and it resolves. The edges sharpen, the mist thins, and the place turns out to be a meadow. Stay a while and it takes on one colour, the colour of that region.

That is the first and most important thing to understand about a Frontier game. **The look of a place tells you how well you know it.** There is no separate map you must consult to see where you have been. The world itself is the map, and it is drawn the same way from above, from behind and from your own eyes.

## One number for every tile

The world is a grid of tiles, and the game keeps one number for each: how well you know it. The number runs from zero, never seen, up to one, mastered. It only ever rises. A place you have woken does not fall back into fog when you walk away, and nothing in the game, not a lost battle and not a long absence, takes it back.

Four things change as the number climbs, and the game blends them smoothly rather than switching them on all at once:

- **Detail.** A tile is drawn from a grid of blocks. Where you know nothing it is only {{TEXELS_MIN}} blocks along an edge, which is why far ground looks like stacked crates. By the time the number reaches {{TEXELS_TO}} the tile is drawn with its full {{TEXELS_MAX}} blocks along an edge.
- **Mist.** The veil is thickest at zero and is gone by {{MIST_TO}}.
- **Colour.** Colour begins to arrive near {{SATURATION_FROM}}, first as a single hue, the signature colour of the region you are standing in.
- **Sheen.** Near the top of the scale, the colours begin to catch the light and move.

You do not have to remember any of these numbers. They are given here so that you can see the shape of the thing: grayness fades first, then coarseness, then colour spreads outward from one hue, and last comes the shine. The next chapters take them in the order you will meet them.

## Everything follows the same rule

It is not only the ground. Creatures are drawn through the same rule, as well as you know them. The little display of the views on the ground, its compass, its corner map and its region name (and, in first person, its lens), is drawn through it too, so that in unknown ground the display is sparse and exactly gray and in well-known ground it is full colour. The prompt that names what you are facing follows it. So does the sound: in fog the music is muffled and thin, and it opens up as the place wakes.

The effect is a game with no seams between what you know and what you see. If a place looks gray, the game is telling you the truth about yourself: you have not been here, or not properly. If it is full of colour, you have.
