# Maps

The Maps workshop paints a map: its ground, the things standing on it, where the player cannot walk, which region each tile belongs to and where creatures are met. It also creates, resizes and deletes maps, sets where the game starts, and lets you preview the reveal over the map. Its code is `src/studio/map/`; the edits it makes are in `model.ts` and are tested in Node.

Everything on this page was read from that code. None of it was walked through in a browser.

## What a map is

A map is a file, `maps/<name>.json`, beside `project.json`. It has five layers, each a list of rows, and the workshop edits those layers. [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) ("The map file") is the reference for the file; in short:

| Layer | A cell holds |
|---|---|
| Ground | A tile kind: what the ground is. |
| Objects | A tile kind for something standing on the ground (a tree, a rock, a beacon), or none. An object hides the ground under it in both views. |
| Collision | `0` the tile kind decides whether the cell blocks walking, `1` blocked, `2` open whatever the kind says. |
| Regions | A region: an index into the map's list of regions. |
| Encounters | An encounter zone number, `0` for none. |

Tile kinds are numbered by their place in the project's tileset. The workshop's palette shows them as `<number> <key>`, with a swatch of the kind's colour; hover a swatch to see whether it blocks walking.

The workshop opens a project with an authored world only. For a project whose world is generated from a seed, the side panel says there are no map files to paint and points to `node tools/bake-map.mjs`, which turns a generated world into a map file.

## The screen

The side panel on the left and the map on the right.

**Maps.** The maps the project lists, one button each; the start map is marked. **Delete map** removes the selected map and its entry in the project's list, and can be undone; it is refused for the start map, so set the start on another map first. **New map** takes a name (lowercase letters, digits and hyphens, starting with a letter), a width, a height and a ground tile. The new map copies the regions of the one that is open. Sizes run from `MIN_SIZE` to `MAX_SIZE` in `src/studio/map/model.ts`. A new map cannot be reached until you set the start on it, because only the start map is played so far; the validation panel warns about this. **Resize this map** changes the size, keeping what is there from the top left and filling new ground with the tile you choose. It refuses a size that would leave the start or an entity outside the map.

**Layer.** Ground, Objects, Collision, Regions, Encounters. The palette under it changes with the layer: tile kinds for Ground and Objects (Objects also offers **None**), the three collision meanings, the map's regions by name, and for Encounters a zone number box with **None**.

**Tool.**

| Tool | Does |
|---|---|
| Brush | Drag to paint. A **Brush** size box offers square brushes from 1 by 1 up. |
| Fill | Click to fill the joined cells that hold the same value. |
| Rectangle | Drag a rectangle. |
| Picker | Click a cell to take its value for the current layer; the tool then returns to Brush. |
| Set start | Click a cell the player can stand on to start the game there. Refused with a sentence when the cell is blocked. |
| Playtest here | Click a cell to switch to the [Playtest](playtest.md) and stand there. Only the start map can be played, and the cell must not be blocked. |

**Show.** Overlays on the map: Collision, Regions, Encounters, Entities and Grid. Entities are drawn so you can see where people and signs stand; the workshop does not edit them.

**Preview the reveal.** Tick it and a slider appears for an exploration value from 0 to 1. The whole map is then drawn through the same reveal the game uses, so you can see the map as a player sees it at that value of knowledge. See [designing for the reveal](designing-for-the-reveal.md).

**The map.** The wheel zooms, right-drag, middle-drag or Shift-drag pans, and **Zoom out**, **Zoom in** and **Fit** are under it. Moving the pointer fills the status line with the column and row under it and what the ground, object, collision, region and zone are there. A message line says what the last action did, for example how many cells a stroke changed.

If the project's art could not be loaded, a notice beside the map says which file was missing and that the map is drawn with the procedural textures.

## Editing and undo

Every stroke, fill, rectangle, resize, new map, delete and set-start is one step of the studio's undo stack. Undo and Redo are in the header, with Ctrl or Cmd Z and Shift Ctrl or Cmd Z. A stroke that would put a value the tileset does not have, such as a tile kind that does not exist, is refused with a sentence.

Save writes the files that changed, `project.json` and the map files ([the tutorial](tutorial.md) says how Save behaves in different browsers).

## What it does not do yet

- It does not edit entities (people, signs, items), only shows them. Edit them in the map file; the field is described in PROJECT_FORMAT.md and the scripts they run in [SCRIPTS.md](../SCRIPTS.md).
- It does not add, rename or recolour regions. The regions layer indexes the `regions` list of the map file, which the **Regions and reveal** workshop edits. Each region's `hue` is its signature colour; see [designing for the reveal](designing-for-the-reveal.md).
- Encounter zones are painted here; the tables that say what lives in each zone are edited in the **Encounters** workshop.
- It does not place warps or heights. A map file's `warps` join maps and its `heights` block gives walls and ledges their height; both are written by hand (PROJECT_FORMAT.md).

## By hand

Everything above is the file. A row is a string of runs, `7` for one cell and `7x12` for twelve. A row must cover exactly the map's width, and a layer must have exactly as many rows as the map's height. `node tools/frontier.mjs validate <project>` names the layer and row of any mistake, as in `maps/field.json#layers.ground[3]`. [The tutorial](tutorial.md) edits a map this way in steps 2, 3 and 5.
