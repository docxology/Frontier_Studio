# Tickwood

Tickwood is a creature-collecting adventure in a forest that grew over a machine: its trees are pylons and geartrees, its moss is the only living thing, and a great wheel in the east, the Escapement, has stopped. You are a winder's apprentice with a tuning lens, and you wake the machine by bringing colour back to seven regions on five maps and winning three seals from three shrines, each of which keeps its answer in a different view. It is the showcase game of Frontier Studio, with twelve creatures, Spanish and French translations, its own tile art and a recording of the whole game in each of the three views.

## What it demonstrates

Tickwood is the game to fork when you want every capability of the studio already wired and demonstrated. It has five maps, twelve species, three challengers, three shrines, seven tasks and an ending, and everything in it is original. The theme is the three views: each shrine reads in one of them and hides its answer from the other two. The table of every format feature it uses, and where, is [further down](#the-feature-table); `checks.mjs` holds that table to the data. The starter ([`games/starter/`](../starter/README.md)) is the long example and [`saltwrack`](../saltwrack/README.md) the short, hand-written one; [games/README.md](../README.md) compares the three.

## How to play it

Start it with `node tools/frontier.mjs serve tickwood`, or add `?view=chase` or `?view=firstperson` to the address to start in another view. Walk with W, A, S, D or the arrow keys, interact with F (a dial turns one number on, a gong says how many are right), step through the views with V (or choose one with 1, 2 or 3) and open the pause menu with Tab or P ([the settings page](../../docs/handbook/settings.md) lists every key). Speak to the elder in Mossgear, light the lamps, win your fights and open the three shrines, then take the seals to the gate in the east. The shrines below say which view reads which.

## The game

You are a winder's apprentice with a tuning lens: look through it and a place remembers its colour. The elder in Mossgear gives you a winding key and some oil, and sends you east to a gate that wants three seals. Three shrines keep them, and the theme of the game is that each shrine reads in one of the three views and hides its answer from the other two (below). The Escapement wakes when every region has its colour back.

### Maps and how they join

| Map | Size | Regions (hue, order of hues) | Joined to |
|---|---|---|---|
| `hollow` | 56 by 34 | Mossgear (175, clockwise), Brassfall (35, counter), Oilmere (275, both) | the Plan Court by a hatch at (6, 4), the Shoulder Garden at (28, 31), the Eye Halls at (50, 5), the Escapement at (53, 24) behind the gate, and itself by a ladder at (27, 17) up onto the plateau |
| `plan-court` | 30 by 22 | Plan Court (285, bands) | the hollow, by its hatch at (15, 20) |
| `shoulder-garden` | 34 by 22 | Shoulder Garden (170, counter) | the hollow, by its hatch at (16, 20) |
| `eye-halls` | 28 by 24 | Eye Halls (330, clockwise) | the hollow, by its hatch at (13, 22) |
| `escapement` | 24 by 16 | Escapement (350, bands) | the hollow, by its hatch at (1, 8) |

The player starts on the hollow's road at (6, 24). Every region has mist tinted toward its own hue except Oilmere, and every shrine, Oilmere and the Escapement has a sky of its own.

### Creatures

Twelve species round the hue wheel, one with no hue, each with a move of its own hue. Cogsprout grows into Cogbloom and Cogbloom into Cogcrown (a line of three forms), Oilskink into Tidevane and Pyloncap into Plumdyne (growth is applied in play: [RULES.md](../../docs/RULES.md#change-of-form)).

| Species | Hue | Where it is met |
|---|---|---|
| Paletick | none | the start party; Mossgear, Brassfall and the Plan Court (zones 1, 2, 4) |
| Rustnib | 20 | Brassfall (zone 2); the ferrier's party |
| Brassmoth | 45 | Brassfall (zone 2); the tallyman's party |
| Lichwhirl | 95 | Mossgear (zone 1), the Shoulder Garden (zone 5); the tallyman's party |
| Cogsprout, Cogbloom | 140 | Mossgear (zone 1), the loose plate, the start party; Cogbloom in the Shoulder Garden |
| Cogcrown | 140 | by growth only |
| Oilskink, Tidevane | 195, 225 | Oilmere (zone 3); the drover's party |
| Pyloncap | 275 | the Plan Court (zone 4) |
| Plumdyne | 320 | the Plan Court and the Shoulder Garden (zones 4, 5) |
| Embergear | 350 | Oilmere (zone 3); the drover's party |

### People

Three challengers, one of each skill: the ferrier in Mossgear (novice, one creature, sight 3), the tallyman in Brassfall (steady, two creatures) and the drover in Oilmere (keen, three creatures). The elder gives the key and the oil, the plateau reader gives advice, the gatekeeper wants the winding key and the three seals and takes the seals, and every shrine has a plaque that says how its puzzle is read.

### How hard it is

The fights climb in three steps. The ferrier's one creature is below the start party, so the first fight is a lesson. The tallyman's pair is a level or two above the party's lesser creature, which the start party can lose to once, and the fern of Brassfall (zone 2) gives the levels to beat it. The drover's three are the wall: a party still at its starting levels loses, and the plan trains in the Shoulder Garden's fern before it goes. The nearest fern to the tallyman and the drover is the Oilmere's, whose creatures are a level above the party's, so the plan names its own zone to train in rather than grind there. The recordings lose one fight to a person (the tallyman, on a first try) and win the rest, flee the wild creatures they cannot beat, and train only as far as the next fight asks.

### Tasks and the ending

Seven tasks. One is not tied to a region (meeting the elder); the other six fill the region they name with colour, and the Escapement fills its own at the ending.

| Task | Region | Asks for |
|---|---|---|
| Meet the elder | none | speaking to the elder |
| Wake Mossgear | Mossgear | beating the ferrier and lighting the Mossgear lamp |
| Wake Brassfall | Brassfall | beating the tallyman and lighting the gantry lamp on the plateau |
| Wake Oilmere | Oilmere | beating the drover and lighting the mere lamp |
| Open the Plan Seal | Plan Court | the Plan Court's gong |
| Open the Shoulder Seal | Shoulder Garden | the Shoulder Garden's gong |
| Open the Eye Seal | Eye Halls | the Eye Halls' gong |

The gatekeeper takes the three seals and steps aside (a `move` step). At the Escapement an event runs when all seven tasks are done: it says the closing passage, sets `journey-complete` and fills the Escapement, so every map of the game is at the metallic stage. Before that the machine says it is clouded.

## Triple View: the three shrines

Each shrine has three dials and a gong. Interacting with a dial turns it one number on (one, two, three, one); the gong says how many dials show the right number, and all three open the seal. The right numbers are written in the shrine, and each shrine writes them where only one view can read them. The other views can still open it by trying, because the gong says how many notes rang true.

| Shrine | Read in | What it keeps and how | Why the other two cannot read it | File and key |
|---|---|---|---|---|
| Plan Court | from above | Three rooms of bramble, two tiles tall, with no door; each holds one to three cairns, west to east: 2, 3, 1. The dials, left to right, take those numbers | Bramble stops a first-person eye and the chase camera, and a room has no door, so no one can walk in. From above the whole block fits in one screen (15 by 10 tiles). Sight cannot reach the cairns, so they would stay unexplored and be drawn coarse and gray: stepping off the arrival tile, the one way out of it, opens the rooms to the eye with a deed (`glow`) | `maps/plan-court.json` `heights.walls`, `entities`, `project.json` `events` |
| Shoulder Garden | from behind (chase) | Three tablets a tile tall in a ring of rail three quarters of a tile tall, with bars cut in their faces, west to east: 3, 1, 2 | A first-person eye is half a tile up and the rail stops it; the chase camera, nine tenths of a tile up, sees over the rail to the tablets, a tile tall, whose faces it draws. From above the three tablets have one top, the same slate, so they look alike. Stepping on the plate opens the tablets to the eye with a deed (`glow`), because sight cannot reach them | `maps/shoulder-garden.json` `heights.walls`, `project.json` `events` |
| Eye Halls | first person | Three halls, each one tile wide and straight, end in a stone with notches cut in the lower half of its face: west 2, north 1, east 3. The dials, left to right, answer the west, north and east halls | In a hall the chase camera stands behind the player, whose figure covers the end stone, because the stone is on the view axis and the notches are low; from above a stone has no face, and the three stones share one top | `maps/eye-halls.json` `layers.objects`, `art/tickwood-tiles.png` |

The checks hold these claims against the data (`checks.mjs`, "views"): that no walker in the Plan Court sees a cairn at either eye height; that the rail of the Shoulder Garden stops a first-person eye and not the chase camera on the plate, which has full room behind it; that its tablets are at least two tiles to either side of the figure; that a deed opens the cairns and the tablets to the Mono stage (sharp, in one hue) when the player first walks to where they are read, and that sight alone does it for the sigil stones of the Eye Halls ("clues"); that each hall is straight and one tile wide; that the glyphs of the Eye Halls are in the lower half of the stone faces and differ there only; and that the stones of a shrine share one top. The pictures were looked at, with `node tools/frontier.mjs render` and the engine's own views, in each of the three views from the standing places; the plan view and the chase and first-person pictures behave as the table says. A browser was not used.

A shrine is completable in any single view: the recordings show it. In `playthrough.mjs` each shrine is opened by setting the dials to the code in the view that reads it, and in the other two by trying: strike the gong, turn a dial to its next number and strike again, keep what rang truer. `checks.mjs` ("shrines") runs the real scripts from every one of the 27 settings of the dials and requires the code to be found in at most eight strikes.

## What is here

| Path | What it is |
|---|---|
| `project.json` | The project: tile kinds and their atlas, moves, species, items, flags, tasks, events, encounter tables, reveal tuning, start party ([format](../../docs/PROJECT_FORMAT.md)). Written by the build. |
| `maps/` | The five map files. Written by the build. |
| `art/` | The tile atlas `tickwood-tiles.png` and `PROVENANCE.json`, its record of origin, author and terms. |
| `strings/` | `es.json` and `fr.json`, the Spanish and French of every line of text; `fr.json` also holds the French words of the engine's own interface (menus, party and index pages, growth, settings), written in `build/interface.mjs`, because the engine ships only English and Spanish. Written by the build. |
| `recordings/` | The three whole-game playthroughs: `playthrough.json` (from above), `playthrough-chase.json` (from behind) and `playthrough-firstperson.json` (first person), each from the start to the ending. Each replays to its stored digest. |
| `build/` | The game's own generator: `build.mjs` (the project, maps and strings), `content.mjs` (moves, creatures, items, tasks, events, the dials and gongs), `maps.mjs` and `paint.mjs` (the maps), `layout.mjs` (where things stand), `tileset.mjs` (the tile kinds), `draw-tiles.mjs` (the atlas), `text.mjs` (the three languages), `interface.mjs` (the French words of the engine's own interface), `music.mjs` (the music of two regions). |
| `playthrough.mjs` | The plan for the scripted playthrough: the goals in order, where to rest, the ladder and the shrines. |
| `checks.mjs` | The checks this game declares for `frontier test`. |

## Commands

Run these from the repository root. Every one takes `--json`. To play it, use `serve`; to test it, `test`, which is the check to run before you commit a change; to fork it, `new --from`.

Check the project:

```
node tools/frontier.mjs validate tickwood
```

Run every check: project, strings, art records, the three recordings replayed against their digests, the plan played again, and the checks this folder declares:

```
node tools/frontier.mjs test tickwood
```

Replay a recording (a file, or a name in `recordings/`):

```
node tools/frontier.mjs play tickwood playthrough-chase
```

Draw a frame to a PNG:

```
node tools/frontier.mjs render tickwood --view topdown --out tickwood.png
```

Play the exported game in a browser:

```
node tools/frontier.mjs serve tickwood
```

Open the studio on this game:

```
node tools/frontier.mjs studio tickwood
```

Export a standalone game into `out/tickwood/`:

```
node tools/frontier.mjs export tickwood
```

Package the export as a desktop folder in `out/tickwood-desktop/`:

```
node tools/frontier.mjs package tickwood
```

Fork it into `games/<new-id>/`:

```
node tools/frontier.mjs new --from tickwood <new-id>
```

A fork takes the project, maps, art, strings and a fresh README with the new id and name. It does not take the recordings, `build/`, `playthrough.mjs` or `checks.mjs`.

Report which features of the format it uses, or every game against every feature:

```
node tools/frontier.mjs coverage tickwood
node tools/frontier.mjs coverage
```

## Changing it

Edit the description under `build/` and run `node tools/frontier.mjs build tickwood` (the same as `node games/tickwood/build/build.mjs`); `--check` says whether the files on disk match, and `--ascii` prints the maps as characters. The atlas is drawn by `node games/tickwood/build/draw-tiles.mjs`, and `art/tickwood-tiles.png` must stay byte for byte that drawing (never save art over it from the studio, which writes the same pixels in other bytes). After a change that alters how the game plays, regenerate the recordings with `node tools/frontier.mjs playthrough tickwood`; `--view` picks one, `--check` writes nothing. `node tools/frontier.mjs test tickwood` checks that all of it still agrees.

## The feature table

Every feature of the format this game uses, found by `node tools/frontier.mjs coverage tickwood` (the ids below are its ids). The first column says what the feature is, the last where to find it. `checks.mjs` requires every row to name features the game really uses, every feature the game uses to be in a row, and every file to exist and hold the key named.

| Feature | Coverage ids | Where in this game | File and key |
|---|---|---|---|
| An authored world of five maps, with all five layers | `world.authored` `world.several-maps` `layer.ground` `layer.objects` `layer.regions` | the five maps listed above | `project.json` `world` `maps/*.json` `layers` |
| Collision forced blocked and forced open | `layer.collision` `collision.blocked` `collision.open` | the hollow: a plate blocked at (16, 20), and a girder at (15, 26) that can be walked through | `maps/hollow.json` `layers.collision` |
| Encounter zones painted as fern | `layer.encounters` `world.encounter-zone` | eleven patches of fern in five zones, a table for each zone | `maps/hollow.json` `layers.encounters` |
| Warps, with the arrival facing | `world.warp` `world.warp-facing` | nine: a hatch on every map, and the shrine and gate doors in the hollow | `maps/hollow.json` `warps` |
| A warp to the same map: the way back up a ledge | `world.warp-same-map` `heights.way-up` | the ladder at (27, 17) up onto the plateau at (27, 14) | `maps/hollow.json` `warps` |
| A starting party | `world.start-party` | Paletick and Cogsprout | `project.json` `start` |
| Wall heights and ground levels | `heights.walls` `heights.ground` | the hollow, and the Plan Court and Shoulder Garden for walls | `maps/hollow.json` `heights` |
| Low walls the eye sees over | `heights.low-wall` | the rail along the weigh-yard, half a tile tall | `maps/hollow.json` `heights.walls` |
| Walls above a first-person eye and below the chase camera | `heights.wall-over-eye` | the windbreak behind the cot; the ring of the Shoulder Garden | `maps/shoulder-garden.json` `heights.walls` |
| Tall walls | `heights.tall-wall` | the bramble of the Plan Court (two tiles); pylons in the hollow | `maps/plan-court.json` `heights.walls` |
| Ledges jumped down, and a cliff | `heights.ledge` `heights.cliff` | the plateau (two levels up, jumped down anywhere) and the crown (five levels, a cliff) | `maps/hollow.json` `heights.ground` |
| Several regions on a map | `region.several` | Mossgear, Brassfall and Oilmere | `maps/hollow.json` `regions` |
| Order of hues: clockwise, counter, bands, both | `region.order-clockwise` `region.order-counter` `region.order-bands` `region.order-both` | Mossgear clockwise; Brassfall counter; the Plan Court and the Escapement in bands; Oilmere both | `maps/hollow.json` `regions` `order` |
| Music of a region's own | `region.music` | Mossgear (a clockwork walk in E minor pentatonic, with a noise voice) and the Shoulder Garden (bells over a held pad in C pentatonic); the other regions play the engine's own tunes | `maps/hollow.json` `regions` `music` |
| Tinted mist and a sky of its own | `region.mist` `region.sky` | mist in six regions; skies in the shrines, Oilmere and the Escapement | `maps/plan-court.json` `regions` `mist` `sky` |
| Custom reveal tuning | `reveal.stages` `reveal.texels` `reveal.mist` `reveal.saturation` `reveal.hue` `reveal.metallic` `reveal.sightCapOffset` | stages a little earlier, air that clears sooner | `project.json` `reveal` |
| Reveal detail as an ordered dither | `reveal.detail-dither` | a change of detail is dithered, not mixed | `project.json` `detail` |
| Beacons, lit by standing on them | `tile.beacon` `deed.beacon` | four: Mossgear, the plateau, the mere, the Escapement | `maps/hollow.json` `layers.objects` |
| Tile kinds: a solid kind that is no wall, walls, a roofed kind, a tall kind | `tile.solid-open` `tile.wall` `tile.roofed` `tile.tall` | oil; girder, bramble, rail, tablets, sigils, cairn; deck; geartree | `project.json` `tilesets` |
| A tileset drawn in an atlas, with edges, faces and a top shared by several kinds | `art.atlas` `art.edges` `art.face` `art.shared-top` | four kinds with sixteen edge variants; eleven wall kinds with faces; three tablets and three sigil stones, each trio with one top and three faces | `project.json` `atlas` `art/tickwood-tiles.png` |
| Sprites: walk frames, mirrored west, an own west, a sprite for the player | `art.sprites` `art.walk-frames` `art.mirror-west` `art.west-own` `art.player-sprite` | the wanderer; the winder and reader (two kinds of people), the plaque (a sign), bell, dial, can and tick | `project.json` `sprites` |
| A provenance record for the art | `art.provenance` | the atlas | `art/PROVENANCE.json` |
| Moves of every category | `move.strike` `move.surge` `move.support` | Scuff, Cog Whirl, Idle Whir and others | `project.json` `moves` |
| Effects of every kind, on every stat, on self and foe, several at once | `move.effect-raise` `move.effect-lower` `move.effect-mend` `move.effect-recoil` `move.effect-force` `move.effect-guard` `move.effect-pace` `move.target-self` `move.target-foe` `move.several-effects` | Overclock raises force and lowers guard; Sprout Mend mends; Tide Shear recoils | `project.json` `effects` |
| Accuracy below 100, uses, moves with no hue and with one | `move.accuracy` `move.uses` `move.achromatic` `move.hued` | Cog Whirl 90; Scuff and Idle Whir have no hue | `project.json` `accuracy` `uses` |
| Species: an achromatic one, hued ones, learnsets, yields | `species.achromatic` `species.hued` `species.learnset` `species.yield` | Paletick; the other eleven | `project.json` `species` `learnset` |
| Growth, with a level, in two steps, asking each stage of attunement | `species.becomes` `species.becomes-level` `species.growth-two-step` `species.attunement-sketch` `species.attunement-mono` `species.attunement-spectrum` `species.attunement-metallic` | Cogsprout, Cogbloom, Cogcrown (mono, then spectrum); Oilskink to Tidevane (sketch); Pyloncap to Plumdyne (metallic, no level) | `project.json` `becomes` `attunement` |
| Items of every kind, with descriptions | `item.tonic` `item.whetstone` `item.key` `item.lens-filter` `item.description` | oil cups, wedges, the clear lens, the key and the three seals | `project.json` `items` |
| Encounter tables with weights and ranges of levels | `encounter.table` `encounter.weights` `encounter.level-range` | five tables | `project.json` `encounters` |
| Challengers of every skill, with a party of several and different sight | `challenger.novice` `challenger.steady` `challenger.keen` `challenger.party` `challenger.sight` | the ferrier, the tallyman and the drover | `maps/hollow.json` `challenger` |
| Flags and counters, with initial values | `flag.flag` `flag.counter` `flag.initial` | sixteen flags; counters for the dials, the notes and the talks | `project.json` `flags` |
| Tasks: with steps when done, and with no region | `task.task` `task.done` `task.unplaced` | seven | `project.json` `tasks` |
| Events on every trigger, on another map, with a condition | `trigger.start` `trigger.interact` `trigger.enter` `trigger.flag` `trigger.event-map` `trigger.event-when` | the opening; the elder; the loose plate and the plate of the Shoulder Garden; the lamps and gifts | `project.json` `events` |
| Conditions: all, any, not, a comparison, with every operator | `condition.all` `condition.any` `condition.not` `condition.flag` `condition.op-==` `condition.op-!=` `condition.op-<` `condition.op-<=` `condition.op->` `condition.op->=` | the dials (`>=`, `==`, `<`), the gong (`<=`, `==`, `>`), the loose plate (`!=`) | `maps/plan-court.json` `when` |
| Conditions on built-in names | `condition.beacon` `condition.task` `condition.item` | the elder's line about a lit lamp; the ending; the gatekeeper | `maps/hollow.json` `when` |
| Dialogue steps | `step.say` `step.speaker` `step.say-pages` | the elder, the gatekeeper, the opening | `project.json` `speaker` `pages` |
| Steps that set and count | `step.set` `step.add` | the dials and the gong; the talks counter | `maps/plan-court.json` `do` |
| Steps that give and take | `step.give` `step.take` `step.give-count` | the key and two cups; the gatekeeper takes the seals | `maps/hollow.json` `count` |
| Steps that move and show entities | `step.move` `step.face` `step.show` `step.hide` `step.face-player` | the gatekeeper steps aside; the lens pane hides; the gate lamp is hidden and shown | `maps/hollow.json` `entity` |
| A step with a "when" | `step.when` | the gong adds a note for each dial that is right | `maps/plan-court.json` `when` |
| Steps that warp and rest | `step.warp` `step.warp-map` `step.rest` | the cable in the Escapement warps to the hollow; the cot and the stove rest | `maps/escapement.json` `warp` |
| A scripted battle the script waits for, and a wait | `step.battle` `step.battle-wait` `step.wait` | the loose plate | `project.json` `battle` `wait` |
| Deeds of every kind | `deed.task` `deed.capture` `deed.custom` `step.deed` | a task fills its region; the clear lens opens a small circle (`capture`); lighting the gantry lamp and opening the gate use `bloom`, and the Plan Court and the Shoulder Garden's plate use `glow` | `project.json` `deed` `kind` |
| Staged moments | `step.walk-to` `step.fade` `step.look-at` | the gatekeeper walks aside once the gate opens; the ending darkens the wood, ticks the machine behind the dark and brings the light back | `maps/hollow.json` `project.json` `walk-to` `fade` `look-at` |
| A step that ends a script | `step.end` | the gatekeeper | `maps/hollow.json` `end` |
| Entities of every kind of the format, and a kind of the game's own | `entity.sign` `entity.person` `entity.item` `entity.creature` `entity.door` `entity.custom-kind` | plaques, people, the lens pane, a sleeping Paletick, the gate lamp; dials, gongs and the machine | `maps/hollow.json` `kind` |
| Facings, interact text, scripts of several cases, blocks, sprites | `entity.facing-north` `entity.facing-east` `entity.facing-south` `entity.facing-west` `entity.interact` `entity.script` `entity.script-cases` `entity.blocks` `entity.sprite` | the elder's four cases; the sleeping Paletick does not block | `maps/hollow.json` `facing` `interact` `script` `blocks` `sprite` |
| A language list with a third language | `language.other` `language.third` | Spanish and French, each with a table | `project.json` `languages` |
| The game's own build, plan, checks, recordings and README | `folder.build` `folder.playthrough` `folder.checks` `folder.recordings` `folder.readme` | this folder | `build/build.mjs` `playthrough.mjs` `checks.mjs` `README.md` |

## Features the format has that this game cannot use

| Features | Why |
|---|---|
| `world.generated` | A world is authored or generated, never both; this game is authored. |
| `reveal.detail-blend` | It is the other choice for `reveal.detail`; this game dithers. |

## Licence

Apache License 2.0, as the whole repository ([LICENSE](../../LICENSE), [NOTICE](../../NOTICE)). Every name, creature, map, line of text, number and tile is original, and the atlas is drawn by `build/draw-tiles.mjs` with its origin, author and terms recorded in `art/PROVENANCE.json` ([ORIGINALITY.md](../../docs/ORIGINALITY.md)). An export or a desktop folder carries the licence, the notice and the credits.
