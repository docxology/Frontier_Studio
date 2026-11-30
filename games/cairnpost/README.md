# Cairnpost

Cairnpost is a small walking game with no battles on a ridge of three lamp stations: you are the post-runner, and the lamp-chain from Lowpost to the summit has gone dark. You deliver a letter and a parcel, find the keeper's buried page, strike three plates in the old order and light three lamps in the order cut on their posts, and each place takes its colour back as you do it. It is written by a build kept beside it (`build/`), draws its own tile art, and is a whole game in each of the three views, with no creature, no encounter and nobody to fight.

## What it demonstrates

Cairnpost shows that the reveal and the three views carry a game that is not a creature-collecting adventure. Its verbs are walking, reading, delivering, striking and lighting; its rules are tasks, deeds, scripts, flags and beacons, and the first three games' species, moves, encounter tables and challengers are all absent. The other games are [`starter`](../starter/README.md), [`saltwrack`](../saltwrack/README.md) and [`tickwood`](../tickwood/README.md); [games/README.md](../README.md) compares all four. Beside this page are the rules in [RULES.md](../../docs/RULES.md), the file format in [PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md), the story steps in [SCRIPTS.md](../../docs/SCRIPTS.md) and the reveal in [REVEAL.md](../../docs/REVEAL.md). The skeleton to start a game like it is [`templates/no-battles`](../../templates/no-battles/project.json).

## How to play it

Start it with `node tools/frontier.mjs serve cairnpost` (add `?view=chase` or `?view=firstperson` to start in another view). Walk with W, A, S, D or the arrow keys, interact with F, and step through the views with V ([the settings page](../../docs/handbook/settings.md) lists every key). Speak to Haldis at the post office and take the bag; deliver the letter to Wenn and the parcel to Odd; find the buried page at the heart of the ring of stones north-west of the start; light the lamp on the east track and go through the ridge gate. In the Listening Hall strike the three plates in the order the sign gives, light the terrace lamp, go on to the Lamp Stair, light its three lamps in the order of the bars on the posts, and walk up to the summit lamp. The lamps of the terraces and the stair may be lit in either order: the last task is also the ending, and comes when all three tasks hold.

## What is here

| Path | Holds |
|---|---|
| `project.json` | The project: one tileset with its atlas, four items, eight flags and counters, three tasks and three events. Written by the build. |
| `maps/lowpost.json` | 22 by 16. Lowpost, hue 40. The start, Haldis, Wenn, Odd, the ring of stones, the lamp and the ridge gate. |
| `maps/terraces.json` | 22 by 16. The Terraces, hue 205. The Listening Hall (three painted walls, three plates), the terrace gate and the terrace lamp. |
| `maps/stair.json` | 22 by 16. The Lamp Stair, hue 305. Three lamps, the parapet, three posts, the summit gate and the summit lamp. |
| `strings/es.json` | The Spanish table, made by the build from the translation kept beside each English line. |
| `art/cairnpost-tiles.png` | The tile atlas: fourteen tile kinds (walls with a face) and six figures, drawn by code. `build/music.mjs` holds the music of Lowpost and the Stair. `art/PROVENANCE.json` records it. |
| `build/` | `build.mjs` writes the project, maps and Spanish from `content.mjs`, `maps.mjs`, `layout.mjs`, `tileset.mjs` and `text.mjs`; `draw-tiles.mjs` draws the atlas. `node games/cairnpost/build/build.mjs --check` says which files differ from a fresh build, and `--ascii` prints the maps. |
| `playthrough.mjs` | The plan the scripted player follows to play the whole game ([how](../../tools/playthrough/index.mjs)). |
| `recordings/` | `playthrough.json` (from above), `playthrough-chase.json` and `playthrough-firstperson.json`: a whole game in each view, each replaying to its digest. |
| `checks.mjs` | What the game promises, checked by `frontier test`: it matches its build and its art, the ending in all three recordings and in either order of the lamps, no battle feature in use, the Spanish, the gates, the order of the plates and lamps, the clues, and the view details below. |

The maps join in a line, and each warp is a tile you walk onto:

```
lowpost (21, 8) --> terraces (1, 8)        terraces (21, 12) --> stair (1, 12)
lowpost (19, 8) <-- terraces (0, 8)        terraces (20, 12) <-- stair (0, 12)
```

Each map has a gate (a `gate` entity, hidden by a script) that stands between its arrival and its way on: the ridge gate opens when Lowpost is settled, the terrace gate when the plates have been struck in order, and the summit gate when the three lamps burn together.

## No battles, and what that costs

The game has nothing to fight, and the engine let it. Where the format asks for something battle-shaped the game gives the least it may:

- `project.json` lists `species` and `moves` as empty arrays. The schema requires the two lists (`species` and `moves` are among the required fields of the project) but accepts them empty, so the game has no creature at all, not a placeholder one.
- There is no `start.party`, no `encounters` table, no challenger and no tile on any map's encounter layer. The party is empty throughout; the pause menu's party screen shows its "no creatures" line.
- Nothing needed a change to the engine. The one battle-shaped requirement that remains is the pair of empty lists above. `frontier coverage cairnpost` lists every battle feature (`species.*`, `move.*`, `encounter.*`, `challenger.*`, `step.battle`, `step.battle-wait`, the battle items and the starting party) as unused, and `validate` and `warnings` say nothing about it. `checks.mjs` ("no battles") holds that to the data.

## Where each system is used

| System | Where | To change it |
|---|---|---|
| Delivery | `maps/lowpost.json`, entities `haldis` (gives the bag, a letter and a parcel), `wenn` and `odd` (`take` the item and set `wenn-served` and `odd-served`) | The text, or an item from `project.json`, `items`. |
| A deed from a task | `project.json`, `tasks` (three). Each `done` list runs a `deed` of kind `task`, which fills the task's region | Add a task: a `when` condition and a `done` list. |
| A task that names its map | `project.json`, `tasks[].map`, so a task of one map reads its beacon (`beacon:x,y`) wherever the player is | The map, and the tile. |
| A deed that opens another map | `project.json`, event `ring-heart`: its three `deed` steps of kind `glimpse` carry `map: "stair"`, so finding the page opens the three posts of the Stair before the player walks there | The place, `radius` and `amount`. |
| Beacons | `maps/*.json`, the `beacon` object: Lowpost (17, 4), the Terraces (19, 4), the Stair's summit (11, 2). A task asks `beacon:x,y` | Where the lamp stands. |
| A trigger on a tile | `project.json`, event `ring-heart` (`enter` the heart of the ring) | The tile. |
| A trigger on a flag, a task and a counter | events `open-ridge-gate` (the task `settle-lowpost`), `lamps-lit` (the counter `lamps` becoming 3) and `ridge-end` (the task `kindle-the-stair`, when two other tasks are done) | The trigger. |
| Gates | entities `ridge-gate`, `terrace-gate` and `summit-gate`, kind `gate`; a `hide` step opens each | Remove one and that way is open. |
| An order | `maps/terraces.json`, entities `plate-star`, `plate-bell` and `plate-leaf` (counter `seq`); `maps/stair.json`, entities `lamp-a`, `lamp-b` and `lamp-c` (counter `lamps`) | Each entity's cases: the right one raises the counter, any other sets it to 0. |
| Items that are keys | `project.json`, `items`: the bag, the letter, the parcel and the page. None is used up but the letter and the parcel | The text. |
| A region with an order, a mist and a sky | `maps/*.json`, `regions[0]` | The hue, `order` and `mist`. Every region has its own `sky`. |
| A low wall, and tall posts | `maps/stair.json`, `heights.walls`, row 7 (the parapet, three quarters of a tile) and row 5 (the posts, two tiles) | Heights are in quarter tiles. |
| Art with faces and figures | `art/cairnpost-tiles.png`; the atlas block of `project.json`, `kinds[].face` and `sprites` | The drawing in `build/draw-tiles.mjs`, then the build. |
| The ending | `project.json`, task `kindle-the-stair`: it asks for the three lamps, the summit lamp and the other two tasks, and its `done` list says the closing text, fills the Stair and sets `ridge-awake`. A task's `done` acts on its map wherever the player stands, so the ending comes in either order of the lamps | The closing text. |
| Spanish | `project.json`, `languages`; `strings/es.json` | Write the Spanish beside the English in the build, which makes the table. |

### The ending, and every map at the metallic stage

Lowpost, the Terraces and the Stair are each filled when their task finishes (a `deed` of kind `task` in the task's `done`), and the ending event does it once more at the summit. After it every tile of every map is at the metallic stage, which the checks and the recordings prove.

## Three views, on purpose

Each map keeps one answer where one view reads it best, and the game finishes in any single view ([TRIPLE_VIEW.md](../../docs/TRIPLE_VIEW.md)). Its checks hold each to the data.

- **Best from above: the ring at Lowpost.** North-west of the start a ring of scree, round the heart (5, 5) and broken by one gap on its south side, lies on the heath. From above the ring is plain; on the ground it is a few stretches of gravel. The keeper's page is buried at the heart. The sign (`ring-sign`) says where to look. The ring is the only scree on the map (`declared: above`).
- **Best in first person: the murals of the Terraces.** In the Listening Hall the north wall carries a bell, a star and a leaf, painted on the faces of three walls. They share one plaster top, so from above the three walls are alike; in first person, close to a plate, the picture fills the view; in chase the figure drawn on the player stands over it. The sign (`hall-sign`) says to strike the plates star, bell, leaf (`declared: on the ground`).
- **Best from behind, in the chase view: the posts of the Stair.** Behind a low parapet (three quarters of a tile) stand three posts two tiles tall, each cut with one, two or three brass bars in the top of its face. The first-person eye is half a tile up and the parapet stops it; the chase camera is nine tenths up and sees over it, and the tops of the posts stand clear above the head of the figure drawn on the player, so the bars read straight ahead of each lamp; from above the three posts share one top. The page found at Lowpost (which also opens the posts to the Mono stage, since the sight of the ground cannot reach them) and the sign (`stair-sign`) say the bars give the order of the lamps (`declared: chase`, `declared: clues`).

An order can be found by trying: a plate or lamp struck out of turn only starts the count again, and there are six orders of three. `declared: order` plays all six of each.

## Commands

Run these from the repository root. Every one takes `--json`. To play it, use `serve`; to test it, `test`, which is the check to run before you commit a change; to fork it, `new --from`.

Check the project:

```
node tools/frontier.mjs validate cairnpost
```

Run every check: project, strings, every recording replayed against its digest, the playthrough plan played again, and `checks.mjs`:

```
node tools/frontier.mjs test cairnpost
```

Play the exported game in a browser (add `?view=chase` or `?view=firstperson` to the address to start there):

```
node tools/frontier.mjs serve cairnpost
```

Open the studio on this game:

```
node tools/frontier.mjs studio cairnpost
```

Replay a recording (a file, or a name in `recordings/`):

```
node tools/frontier.mjs play cairnpost playthrough-chase
```

Regenerate the three recordings from the plan (after any change that alters how the game plays):

```
node tools/frontier.mjs playthrough cairnpost
```

Draw a frame to a PNG (`--view` is `topdown`, `chase` or `firstperson`; `--x`, `--y` and `--angle` place the player on the start map, and `--explore 1` draws everything at full colour):

```
node tools/frontier.mjs render cairnpost --view topdown --out cairnpost.png
```

Export a standalone game into `out/cairnpost/`, and package it as a desktop folder in `out/cairnpost-desktop/`:

```
node tools/frontier.mjs export cairnpost
node tools/frontier.mjs package cairnpost
```

Fork it into `games/<new-id>/`:

```
node tools/frontier.mjs new --from cairnpost my-ridge --name "My Ridge"
```

A fork takes the project, maps and strings with the new id and name, and a fresh README. It does not take the recordings, `playthrough.mjs` or `checks.mjs`, which belong to this game: the digests are of this game's id. Copy `playthrough.mjs` over by hand if you want a scripted playthrough, change its coordinates to your tiles, and run `node tools/frontier.mjs playthrough my-ridge`.

## Make it yours in five edits

Each is a few lines of the build, and each leaves the game valid. After any of them run `node games/cairnpost/build/build.mjs` (it writes the project, maps and Spanish and refuses a line without its Spanish), then `playthrough` to make the recordings again, then `test`. `checks.mjs` states what this game promises, so an edit that changes a promise needs the same edit there.

1. **Another ridge.** Fork it (above), then change the `hue` of each region in `build/maps.mjs` and the names in `build/content.mjs`, keeping hues at least sixty degrees apart.
2. **A different order of plates.** In `build/layout.mjs` change `TERRACES.order`, and the plate scripts in `build/maps.mjs`; the sign's text and the playthrough plan follow.
3. **Fewer lamps to light.** Remove `lamp-b` from `STAIR.lamps` in `build/layout.mjs`, and change the `3` in `lamps-lit` and `kindle-the-stair`.
4. **Another delivery.** Add an item to `ITEMS` in `build/content.mjs`, a `give` in Haldis's script and a person like `wenn` in `build/maps.mjs`; add the flag to the task `settle-lowpost`.
5. **A bigger ring.** Change `LOWPOST.radius` in `build/layout.mjs`; the ring is drawn from it.

## Licence

Apache License 2.0, as the whole repository ([LICENSE](../../LICENSE), [NOTICE](../../NOTICE)). Every name, place, line of text, picture and number is original ([ORIGINALITY.md](../../docs/ORIGINALITY.md)). The tile art is drawn by `build/draw-tiles.mjs` and recorded in `art/PROVENANCE.json`.
