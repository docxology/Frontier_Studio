# Maps

The Maps workshop paints a map: its ground, the things standing on it, where the player cannot walk, which region each tile belongs to and where creatures are met. It also creates, resizes and deletes maps, sets where the game starts, and previews the reveal over the map. This page covers the screen and what is left to the map file. It does not cover the file's every field ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md)), the regions themselves ([regions.md](regions.md)), the tables behind encounter zones ([encounters.md](encounters.md)) or the people and signs on a map ([story.md](story.md)). The code is `src/studio/map/`; the edits are in `model.ts` and are tested in Node.

## What a map is

A map is a file, `maps/<name>.json`, beside `project.json`, and a project's world is the list of maps it names with a start: the tile and map the game begins on. A game can have several maps, joined by warps (below); each map keeps its own exploration, lit beacons and things. A map has five layers, each a list of rows, and the workshop edits those layers. It may also carry heights, two more grids of numbers the workshop paints the same way ([Heights](#heights)).

| Layer | A cell holds |
|---|---|
| Ground | A tile kind: what the ground is. |
| Objects | A tile kind for something standing on the ground (a tree, a rock, a beacon), or none. An object hides the ground under it in every view. |
| Collision | `0` the tile kind decides whether the cell blocks walking, `1` blocked, `2` open whatever the kind says. The palette names them "The tile decides", "Blocked" and "Open". |
| Regions | A region: an index into the map's list of regions. |
| Encounters | An encounter zone number, `0` for none. |

Tile kinds are numbered by their place in the project's tileset. The palette shows them as `<number> <key>` with a swatch of the kind's colour; hover a swatch to see whether the kind blocks walking.

The workshop works on an authored world only. For a project whose world is generated from a seed, the side panel says there are no map files to paint and points to `node tools/bake-map.mjs`, which turns a generated world into a map file.

## The screen

The side panel on the left and the map on the right.

**Maps.** The maps the project lists, one button each, with the start map marked. A button's tooltip says when the map's file is missing.

- **Delete map** removes the selected map from the project's list and from the open project, and can be undone. Saving does not delete the file in the project folder. It is refused for the start map; set the start on another map first.
- **New map** takes a name (lowercase letters, digits and hyphens, starting with a letter; not one already used), a width and a height from `MIN_SIZE` to `MAX_SIZE` (16 to 255, in `src/studio/map/model.ts`) and a ground tile. The map is all that ground, with no objects, nothing blocked, no encounter zones and the regions of the map that is open (a single "Meadow" region when there is none). A project lists at most 255 maps. A new map is not reachable in the game until a warp, a `warp` step or the start leads to it, and the validation panel warns of that.
- **Generate terrain** fills the selected map from a seeded generator: **Meadows and roads**, **Cave**, **Islands** or **Walled town** (the generators of [PROJECT_FORMAT.md](../PROJECT_FORMAT.md)), the seed in the **Seed** box. **Generate** uses the seed shown and **Redo** the next one, so repeated presses give a sequence of worlds, and the box shows the seed in use; the same kind and seed always give the same map. It replaces the map's ground, objects, collision and regions layers with a world of the map's own size and regions (one beacon in each region, every one reachable from the start) and keeps the region list, entities, warps and encounter zones where they are, so a warp or entity the new terrain leaves on blocked ground is listed in the problems panel. When the game starts on this map, the start moves to the generated one. Each press is one undo step. A map whose tileset does not hold the built-in kinds in their built-in order refuses, with a sentence, and a map too small for its regions says so.
- **Resize this map** sets a new width and height and the ground for new cells, and keeps what is there from the top left. It refuses a size that would leave an entity or the start outside the map.

**Layer.** Ground, Objects, Collision, Regions, Encounters, **Wall height** and **Ground level**. The palette under it changes with the layer: tile kinds for Ground and Objects (Objects also offers **None**), the three collision meanings, the map's regions by name, for Encounters a **Zone** number box from 0 to 255 with **None**, and for the two height modes a **Value** box and a row of swatches (see Heights below).

**Tool.**

| Tool | Does |
|---|---|
| Brush | Drag to paint. A **Brush** list offers square brushes of 1, 2, 3, 4, 6 or 8 cells a side. |
| Fill | Click to fill the joined cells that hold the same value. |
| Rectangle | Drag a rectangle. |
| Picker | Click a cell to take its value for the current layer; the tool then returns to Brush. |
| Set start | Click a cell the player can stand on to start the game there. Refused with a sentence when the cell is blocked. |
| Playtest here | Click a cell to switch to the [Playtest](playtest.md) and stand there. Only the start map can be played this way, and the cell must not be blocked; the message says so otherwise. |

**Show.** Overlays on the map: Collision, Regions, Encounters, Entities and Grid, and a **Heights** choice (no heights, wall heights, ground levels). Collision tints cells that block walking red (a stronger red where the layer forces it) and cells the layer forces open green. Entities marks where people, signs and items stand, and Grid draws the cell edges; both appear only from a zoom of 6 and up (`DETAIL_ZOOM` in `src/studio/map/draw.ts`). The workshop does not edit entities.

**Preview the reveal.** Tick it and a slider appears for an exploration value from 0 to 1. The map is then drawn through the same reveal the game uses, with the default tuning, so you can see the map as a player sees it at that value ([designing-for-the-reveal.md](designing-for-the-reveal.md)). The preview also shows heights: higher ground is paler, and the foot of a tile with a wall is darker the taller the wall, so a map with heights is not flat in it. It is a hint of the relief, not the views' own drawing (first person and the chase camera draw the real thing).

**The map.** The wheel zooms in whole steps, right-drag, middle-drag or Shift-drag pans, and **Zoom out**, **Zoom in** and **Fit** are under it. Moving the pointer fills the status line with the column and row under it and what the ground, object, collision, region, zone, wall height and ground level are there. A message line says what the last action did, such as how many cells a stroke changed.

When the map is opened from a problem in the validation panel, the workshop selects the map, layer and row the problem names, or the start, and scrolls it into view.

If the project's art could not be loaded, a notice beside the map says which file was missing and that the map is drawn with the procedural textures.

## Editing and undo

Every stroke, fill, rectangle (height modes included), resize, new map, delete and set-start is one step of the studio's undo stack, with Undo and Redo in the header. A stroke that would put a value the tileset does not have, such as a tile kind that does not exist or a region the map does not list, is refused with a sentence. Painting a map marks the project unsaved, and Save writes the map files that changed ([README.md](README.md)).

## Heights

A map may give each cell a **wall height** (how tall a wall stands, in quarter tiles from 0 to `HEIGHT_LIMITS.maxWall` in `src/content/map.ts`; `0` follows the tile kind, so a wall kind is one tile tall and anything else has no wall) and a **ground level** (0 to `HEIGHT_LIMITS.maxLevel`, in steps of half a tile). A low fence is a blocked cell with a wall height of 2; a tall tree is a wall cell with a height of 8. The rules are in [PROJECT_FORMAT.md](../PROJECT_FORMAT.md), "Heights".

The workshop paints both as layers: choose **Wall height** or **Ground level**, pick a value (swatches, tinted deeper the higher, or the **Value** box) and use any tool, so the brush, fill, rectangle and picker all work, and one stroke is one undo step. Choosing a mode shows its view over the map: each cell with a height is tinted, pale when low and deep when high; the **Heights** choice under Show switches between the two views or hides them. The first stroke of a mode makes that part of the file's `heights` (all 0 elsewhere); undoing it takes the part away again, and a map nobody painted heights on keeps no `heights` at all. Resizing keeps the heights from the top left like the layers. Painting a height never blocks a cell: use Collision or a solid kind for that.

The three views read heights differently: first person and the chase camera stand at different heights, so a wall one sees over the other may not. The workshop's tint and the preview's shading show where the heights are, not what each view sees; check that by playing, or with `node tools/frontier.mjs render <game> --view chase --map <name> --out <file.png>` ([TRIPLE_VIEW.md](../TRIPLE_VIEW.md)). The Playtest's overlays do not show heights. `node tools/bake-map.mjs` keeps the heights of a map it bakes again when the size is unchanged ([CLI.md](../CLI.md#bake-map)).

## What the map file holds that the workshop does not edit

These are written by hand in the map file ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md) has the fields and the checks), and `node tools/frontier.mjs validate <game>` reports a mistake with its path.

- **Entities**: the people, signs, items and doors standing on a map, their facing, whether they block, what they say and the scripts they run. The Dialogue and events workshop edits an entity's script but not the entity.
- **Warps**: a warp is a tile that, when the player walks onto it, takes the player to a tile of a listed map, so one game can have several maps. A map that nothing leads to is a warning in the validation panel. A `warp` step in a script can also cross maps, and a warp may lead to a tile of its own map (a ladder up onto a ledge).
- **Regions list**: the regions a map names and their hues; see [regions.md](regions.md). Add one by appending to the list and paint its number.
- **Challengers**: people who battle on sight, a field of an entity.
- **Tile kinds**: whether a kind blocks walking or stands up as a wall, whether it is roofed or tall, and its colours are `tilesets` fields of `project.json`.

## By hand

Everything above is the file. A row is a string of runs, `7` for one cell and `7x12` for twelve. A row must cover exactly the map's width, and a layer must have exactly as many rows as the map's height. `node tools/frontier.mjs validate <game>` names the layer and row of any mistake, as in `maps/field.json#layers.ground[3]`. [The tutorial](tutorial.md) edits a map this way in steps 2, 3 and 5.
