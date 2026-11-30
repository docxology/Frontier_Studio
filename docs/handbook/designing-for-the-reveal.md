# Designing for the reveal

In this studio a place is not drawn the way you made it until the player has earned it. Exploration, one number per tile, decides how much of your art survives. This page is for the person making the art, the regions and the pacing: what each stage asks of your art, how to choose and order hues, what sight and deeds give, and how to pace the rewards. It does not cover the studio's controls ([art.md](art.md), [regions.md](regions.md), [maps.md](maps.md), [playtest.md](playtest.md)) or the contract itself ([REVEAL.md](../REVEAL.md), with the decisions behind it in [DECISIONS.md](../DECISIONS.md)). It does not repeat their tables; it says what they mean for the work.

## What you make and what the player sees

You make tiles, sprites, interface and regions at full colour: how a thing looks when it is mastered. Every one of them passes through `reveal()` and `applyReveal()` in `src/reveal/reveal.ts`, with the exploration of the place it stands on, and comes out as the picture the player sees. The views never have a second set of rules, so a picture that works in the Art workshop's strip works on the map and in all three views.

The stages are named for what the player sees. Where each starts is in the `stages` of `DEFAULT_TUNING`, and a project can change them, so this page uses the names:

| Stage | What the player sees | What your art must still do |
|---|---|---|
| Unseen | Coarse blocks, heavy mist, exactly gray | Hint at a shape. |
| Sketch | The blocks get finer and the mist thins, still exactly gray until near its end | Read as a thing: path, tree, water, wall. |
| Mono | Full detail, clear air, one colour: the region's signature hue | Be told apart from its neighbours by lightness. |
| Spectrum | The wheel opens around the signature hue, a little at a time | Show its real colour, in order of nearness to the signature hue. |
| Metallic | The whole wheel, contrast and a sheen | Carry the highlights you want to be remembered. |

The Art workshop's **Across the reveal** strip draws the selected cell at the five values in `PREVIEW_EXPLORATIONS` (`src/studio/art/model.ts`). With the default tuning they land one in each stage:

| Exploration | Stage |
|---|---|
| 0 | unseen |
| 0.3 | sketch |
| 0.5 | mono |
| 0.7 | spectrum |
| 1 | metallic |

Look at all five frames before you call a tile done. The [Regions and reveal workshop](regions.md) has a scrubber that draws a whole game at any one value, and outside the studio, `node tools/frontier.mjs render <game> --view topdown --explore <value> --out <file.png>` draws a whole world at any one value, and `--explore sight` draws what walking alone gives ([CLI.md](../CLI.md)).

## Art that reads in gray

Gray is where every player starts, and it is the longest part of any game: most of a world is gray most of the time. If a tile only works in colour it does not work.

- **Silhouette and lightness carry the picture.** In the first two stages there is no hue at all. Design a tile first in values of light and dark. Two tiles of the same lightness are one tile in gray, whatever their colours.
- **The coarse stages sample your art; they do not average it.** A view snaps its picture coordinates with `quantize()` in `src/reveal/reveal.ts` before it reads your pixels, so at the coarsest setting each tile edge is only a few blocks and each block shows one pixel of the cell, the one at its middle. For a cell 16 pixels across, that is the pixel columns and rows below. A one-pixel outline or speckle that falls between them is not seen at that stage, and one that falls on them is as large as a block.

| Blocks along one tile edge | Pixels of a 16-pixel cell that are read, in each direction |
|---|---|
| 2 | 4, 12 |
| 4 | 2, 6, 10, 14 |
| 8 | 1, 3, 5, 7, 9, 11, 13, 15 |
| 16 | all of them |

  Put the lightest and darkest masses of a tile where the coarse samples land, and keep fine detail for the stages that can show it. The blocks per edge run from 2 to 16 with exploration (the `texels` of REVEAL.md).
- **A change of detail does not pop.** Between two levels a tile is drawn from both, mixed by how far exploration has moved toward the finer one, so a tile sharpens gradually rather than snapping (sprites and figures do the same, with the weight of the tile under them). A project can ask for an ordered dither instead of a mix, a hard-pixel look in which each pixel takes one of the two levels (the `detail` field of the reveal tuning, `"blend"` or `"dither"`; [regions.md](regions.md)). Decide which suits your art by looking at the frames between the strip's five.
- **Exploration is smooth between tiles.** The views read the field between tile centres, so mist, saturation and open hues fade across a tile's edge instead of stepping; only the blocks stay aligned to the grid. The edge between explored and unexplored ground is a gradient, not a hard line.
- **Mist is gray and heavy at first.** It mixes the picture toward gray and thins as exploration rises. High contrast survives mist better than subtle contrast.
- **Check it.** Draw the tile, look at the first two frames of the strip, and ask what it is. Do the same with `--explore 0` and a value around the middle of Sketch on a whole map.

## Art that reads in one hue

The end of what sight gives is Mono: sharp, clear, in the region's signature hue and no other. That is where a player spends a whole route, so it is the look most players see most. It is also the stage that surprises artists.

At Mono every colour is pulled onto one hue, and the lightness you drew does not come through unchanged. The table shows the colours of the tileset in `templates/blank/` (the one the tutorial uses), with a signature hue of 120. *Drawn* is the lightness of the colour in the tileset; *Mono* is its lightness after `applyReveal` at the sight cap, `sightCap()`, with no highlight or mist. Lightness here is 0.2126 R + 0.7152 G + 0.0722 B, from 0 to 1.

| Tile kind | Drawn | Mono |
|---|---|---|
| grass | 0.57 | 0.56 |
| path | 0.67 | 0.68 |
| tallgrass | 0.43 | 0.43 |
| water | 0.43 | 0.64 |
| tree | 0.33 | 0.33 |
| rock | 0.49 | 0.55 |
| sand | 0.82 | 0.80 |
| beacon | 0.79 | 0.75 |

Three things follow, and each is a design rule:

- **Rock is grass in Mono.** Their lightness comes out within 0.01 of each other. If a player must tell them apart before they have earned the spectrum, they need a different lightness, or a different shape.
- **The order can flip.** Water is darker than grass as you drew it and lighter than grass in Mono, because blue is turned into green. Do not assume that a dark thing stays dark. Look at the Mono frame.
- **Light things stay light.** Sand and the beacon are the lightest kinds in both columns, so a path of sand on grass reads at every stage.

While few hues are open the reveal also gives grays a little of the signature hue, so stone and paths take part in the single colour instead of staying gray in it ([REVEAL.md](../REVEAL.md), "Applying it").

Pick the lightness of every kind that must be told apart from its neighbours at Mono, and check it with the strip's third frame.

## Art that reads in full colour

When Spectrum begins the wheel opens a little at a time, centred on the signature hue. A colour inside the open arc is drawn as it is; a colour outside it is pulled to the edge of the arc. By default colours nearest the signature hue arrive first and the far side of the wheel last. In a green region, yellow-greens and blue-greens arrive before red or violet. A blue pool in a green region is cyan for a while before it is blue.

A region can choose the order instead: **clockwise** opens the hues above the signature first and runs round upward, **counter** the same downward, and **bands** opens arcs of the wheel you name, one after another, so the hues your art leans on arrive first. The signature hue is always open and the whole wheel is open at the end. Set it in the [Regions and reveal workshop](regions.md); it applies to tiles, roofs, sprites and figures in all three views, and to the Art workshop's strip when its hue is a region's.

- **Do not make a distinction that only hue can carry.** Two things that differ only in hue, such as a red berry and a green one, are the same thing until the wheel is wide open, and some players cannot tell hues apart at all. Give them different shapes or lightness first, and let hue add to the difference.
- **Leave room at the ends.** The Metallic stage raises contrast and adds a highlight supplied by the view. A tile whose darks and lights are already at the extremes has nowhere to go; keep them a little in.
- **Colour is a reward.** If a tile is already pleasing in Mono, the spectrum is a bonus and not a repair.
- **Metal is a sheen, not a repaint.** At Metallic the ground catches light: a glint sweeps across it from above, and in the chase view and first person a sheen follows the view. A highlight only adds light. How much each kind takes depends on its `key`: water, beacons and rock take most, paths and sand less, grass least, and a kind of your own a middling amount, so name your own kinds with that in mind.

## When the player turns on the accessibility settings

The Settings drawer has three choices that change how your art is seen ([settings.md](settings.md)). Turn each on in the studio and look at your tiles with it.

- **Stage marks** lay a pattern over every tile, a different one for each stage after Unseen, on an 8 by 8 grid of cells; on a 16-pixel tile each cell is 2 by 2 pixels. A marked pixel is pushed about 92 percent of the way to ink on light ground or to paper on dark ground ([REVEAL.md](../REVEAL.md)), so the detail under a mark is lost to that player. Do not let the only difference between two tiles be a single pixel.
- **High contrast** thins the mist to 0.45 of its strength at every stage, so gray art is sharper sooner. Art that leans on heavy mist for atmosphere reads lighter.
- **Reduce motion** holds the mist and the metallic glint still. A look that depends on their movement needs to work as a still.

## Choosing signature hues for neighbouring regions

A region is a name and a hue in degrees, 0 up to but not including 360, in the `regions` of a map file. Mono is where the signature hue does its work: the whole region is drawn in it. So the hues of regions that touch are the first thing that tells a player they have crossed a border.

- **Space them out.** Neighbouring regions should differ enough that a player in Mono can tell them apart at a glance. A way to start is to divide the wheel evenly among the regions you have. The Regions and reveal workshop lists touching regions whose hues are under 30 degrees apart, and the validation panel warns of touching regions that a person with a colour-vision deficiency could not tell apart ([regions.md](regions.md)).
- **Borders are soft.** `hueAt` in `src/world/regions.ts` gives the hue at a position. A region shows its own hue exactly only from `BLEND_TILES` tiles away from any other region, and closer in it moves toward the neighbour's hue, reaching the halfway point on the border. It always takes the short way round the wheel: regions at 10 and 350 blend through red, not through the rest of the wheel. A region only a few tiles wide never gets a core of its pure hue. Make the regions that matter wider than that.
- **Pick hues that blend well.** Neighbours at 128 and 208 blend through the hues between them, which are blue-greens. If a blend would pass through a colour that belongs to a third region, the border will look like that region.
- **A region's hue is not a creature's hue.** A species' hue decides how it fares in a fight ([moves.md](moves.md), [creatures.md](creatures.md)) and is its own. Do not pick one to match a region without a reason.
- **Tint the mist to tell regions apart before colour.** A region may carry a mist tint of a hue and a strength up to 0.3. The veil leans toward that hue as colour begins to arrive, never before: a tile still exactly gray stays gray whatever its region says. Use it for a region that should feel different in Sketch and early Mono, such as a warm dust or a cold fog.

Regions are edited in the [Regions and reveal workshop](regions.md), and which tile belongs to which region is painted in the [Maps workshop](maps.md), whose **Preview the reveal** slider draws the map at any one exploration value.

## What sight gives and what deeds give

Walking and looking raise exploration up to the sight cap and no further. The cap is `sightCap()` in `src/reveal/reveal.ts`, just below where Spectrum starts. So sight alone gives you detail, clear air and one hue. It never gives the spectrum or the metallic stage. What sight reaches is every tile the player could see from anywhere in their tile, with walls that stop the view seen but hiding what is behind them, and with ledges and low fences seen over; the Playtest's **Sight** overlay draws it. A forest's far side stays gray until the player goes round. That is a decision ([DECISIONS.md](../DECISIONS.md), "Sight is capped"), and it is what keeps the full colour worth having through a whole game.

Everything past the cap is a deed. A deed raises exploration, up to 1. Nothing lowers it. Three are built in:

| Deed | Raises | How it happens |
|---|---|---|
| Lighting a beacon | A circle around the beacon, to full at its middle, for as long as the player stands on it | Automatic: stepping on a beacon tile does it. The radius and the rate are `beaconRadius` and `beaconRate` in `TUNING` (`src/sim/step.ts`). |
| First capture of a species | A small circle where it happened, by a fixed amount, once | Automatic where a species is first captured (`CAPTURE_RADIUS` and `CAPTURE_AMOUNT` in `src/world/deeds.ts`). A script's `deed` step can ask for it too. |
| Finishing a region's task | Every tile of the region, to 1 | A `deed` step of kind `task` in the task's steps, edited in the [Dialogue and events workshop](story.md) ([SCRIPTS.md](../SCRIPTS.md)). |

A script's `deed` step can also open a circle of any radius by any amount, once, for a reward of your own.

In the tutorial's project, five seconds of standing on the beacon leave its own tile and the tile three steps away at full exploration, and the tile six steps away at three quarters. Five seconds of standing at the start leave the tiles around the player exactly at the sight cap. `tests/handbook.test.ts` checks both.

## Pacing deeds so colour stays a reward

These are suggestions, not rules. The rules are above.

- **Make a beacon a destination.** A beacon at the end of a route means the player has already walked the route in Mono and is rewarded when they arrive. A beacon at the start spends the reward before the player has anything to compare it with.
- **Size the reward to the region.** The beacon's circle has a fixed radius. A region about as wide as that circle is opened by one beacon; a region several times as wide needs several, or a task, or it stays Mono at its edges. Decide which you want. A region that is always Mono at the edges is also a design.
- **Keep the task for the end.** A finished task sets the whole region to full at once, which is the largest change a player ever sees. Use it once, at the end of a region's story, not for every errand.
- **Let captures season it.** A first capture opens only a small circle by a fixed amount. It is for small rewards at places that are not beacons.
- **Check by playing.** In the [Playtest](playtest.md) turn on the **Exploration** overlay and walk the route as a new player: which tiles reach Mono, which reach more? Use **Unknown everywhere** to start again and **Light all beacons** to see the finished look. From the command line, `node tools/frontier.mjs render <game> --view topdown --explore sight --steps 300 --x <x> --y <y> --out <file.png>` shows what the player has after five seconds standing at a place, and at a beacon.
- **Look at it on the first visit and the last.** If the first visit and the last look alike, the pacing has not made colour a reward.
