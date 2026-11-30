# How Places Wake {#sec:stages}

![The lantern wakes and the color spreads outward ring by ring. Notice how far it has traveled, and where the gray still holds out.](../../output/figures/fig_hb_vignette_stair.png){#fig:hb_vignette_stair width=100%}

*A lantern stands on a flat stone at the top of the Lantern Stair, unlit, its brass gone dull. Teasel has told you only: "Stand on it." You do. For a few breaths nothing happens. Then the ground under your boots remembers it was green, and the memory spreads outward, ring after ring, across the field below. Trees sharpen. A road finds its color. Far away, at the edge of what you can see, the gray holds out, and then it too begins to let go.*

A place is known to a degree, and the degree has {{STAGE_COUNT}} named stages ([@tbl:stages]). Walking and looking will take a place a long way, but only as far as one color. The later stages are earned by deeds.

: The stages of a place and where each begins on the scale from zero to one. Notice that color does not appear until the third row. {#tbl:stages}

| Stage | Begins at | What you see |
|--------|--------|-------------------------------------------|
| Unseen | zero | coarse blocks, heavy mist, gray |
| Sketch | {{STAGE_SKETCH}} | sharper and clearing, gray until late in the stage |
| Mono | {{STAGE_MONO}} | full detail, clear air, the region's one color |
| Spectrum | {{STAGE_SPECTRUM}} | the other colors open outward |
| Metallic | {{STAGE_METALLIC}} | full color with a moving sheen |

![The five stages of one place, top-down on the upper row and first person on the lower row. Notice that the second column is sharper but still gray, and that color first appears in the third.](../../output/figures/fig_stages.png){#fig:stages width=100%}

Read [@fig:stages] from left to right. In the first column the place is almost nothing: a gray smear in which you can barely tell path from field. In the second it has structure but no color. In the third it has one color, the region's, and nothing else. In the fourth the other colors arrive beside it. In the last the same colors are brighter and carry a moving glint.

## Sight: how far looking takes you

Every moment you stand or walk, the ground within {{SIGHT_RADIUS}} tiles of you that you can actually see grows a little more known. Standing still, the tile under your feet reaches its limit in about a second, and the tiles around it follow a little behind, the farther ones the slower.

But sight has a ceiling. It lifts a tile no higher than {{SIGHT_CAP}}, which is just short of where Spectrum begins at {{STAGE_SPECTRUM}}. That is the point of the design. Anywhere you have only looked, you will find sharp detail, clear air and one color, the Mono stage, and never more. Everything above it is a gift, and you must do something to receive it.

## Deeds: how color is earned

A deed is something you did in a place that the game counts as knowing it. Three kinds reach past the ceiling of sight, all the way to one, and none of them ever lowers a tile.

- **Standing on a beacon.** A beacon is a special kind of tile, and the first time you stand on it, it lights. For as long as you stay, it pours knowledge into everything within {{BEACON_RADIUS}} tiles of it, strongest at its center and fading to nothing at the edge. The prompt for a beacon you are facing says "Look", but the work is done by standing on it.
- **Attuning a kind of creature for the first time.** The first time you hold a kind of creature (the chapter on battles says how), a small circle of ground around you opens by {{CAPTURE_DEED_AMOUNT}}, within {{CAPTURE_DEED_RADIUS}} tiles, once.
- **Finishing what a region asks.** A game can set a task for a region and make finishing it a deed, and then every tile of that region is made fully known in one stroke. A task can belong to one particular place, a map of its own, and then the color goes to that place even if you happen to be standing somewhere else when the task completes.

So in practice a region goes like this. You arrive, and sight brings it to one clear color. You find its beacon, and the colors open around it. You finish what its people ask of you, and in a game that rewards the task this way the whole region settles into full color with its sheen. Color is what the game pays out, and you are paid in the places you worked.

The two reaches are easier to see than to describe, and [@fig:hb_lantern_reach] draws both on a real map.

![How far a lantern reaches, on a real map. Notice the small circle of sight, the wider circle of a beacon with its rainbow of stages, and the gray that still lies beyond both.](../../output/figures/fig_hb_lantern_reach.png){#fig:hb_lantern_reach width=100%}

## Watching a place change

When a place reaches a new stage, a short pulse spreads from where it happened. From above it is a ring; in the chase view and in first person it is a band that crosses the floor in front of you. The pulse is a glow of white, so ground that is still gray stays exactly gray as it passes; it takes the region's color only over ground that has reached Mono or later. Lighting a beacon or finishing a task always makes a large pulse, while ordinary walking makes small ones, never less than {{WALK_PULSE_INTERVAL}} second apart. If you have asked for reduced motion, the ring becomes a gentle change in brightness over the same area.

The five curves in [@fig:curves] show the whole thing. The detail steps up in blocks, the mist drains away, color strength rises, the span of the color wheel that is open widens, and the sheen comes in last. The vertical dashed lines mark where each stage begins. Color strength finishes by {{SATURATION_TO}}, the open span of hues grows between {{HUE_FROM}} and {{HUE_TO}}, and the sheen runs from {{METALLIC_FROM}} to {{METALLIC_TO}}.

![How a place looks as it becomes known: detail, mist, color strength, open hues and sheen against how well it is known. Notice that detail rises in steps while the others rise smoothly, and that open hues and sheen start only after color strength has finished.](../../output/figures/fig_curves.png){#fig:curves width=90%}

## When color is hard to see

If telling hues apart is difficult for you, **stage marks** lay a pattern over every tile that differs by stage, so you can read how well you know a place in gray. The chapter on playing comfortably says where to turn them on.

Color is also what the creatures carry. The next chapter is about them.
