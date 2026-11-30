# Art

The Art workshop draws tile art pixel by pixel, names the cells of an atlas, says which cell draws which tile kind, shows how a cell looks across the reveal, and keeps the provenance record every art file needs. This page covers the screen, what Save writes and what the workshop leaves to be done by hand. It does not cover how art is judged against the reveal ([designing-for-the-reveal.md](designing-for-the-reveal.md)) or the fields of an atlas ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md)). The code is `src/studio/art/`; the edits are in `model.ts`, the rule for what may be saved is in `files.ts`, and both are tested in Node.

## What art is, in a project

A tileset can carry an `atlas`: a PNG under the project's `art/` folder cut into square cells of `size` pixels, with a name for each cell and a list saying which cell draws which tile kind. A tileset without an atlas draws the procedural textures built into the engine. Art goes through the reveal like everything else: you draw at full colour and the reveal takes colour and detail away, so read the design page before you draw.

Every file under a project's `art/` folder needs a record in `art/PROVENANCE.json` giving its `origin`, `author` and `terms`. The local gate checks it, the export refuses a project without one ([EXPORT.md](../EXPORT.md)), and everything must be your own ([ORIGINALITY.md](../ORIGINALITY.md)).

## The screen

**Tileset.** A list of the project's tilesets, each shown as `<id> (<file>)` or `<id> (no art)`.

**New or imported atlas.** A collapsible form, open when the tileset has no atlas. It takes a file name (lowercase letters, digits, dots, hyphens and underscores, ending in `.png`), a number of columns and rows (1 to 64), and either **Start blank atlas**, a transparent image of that many 16-pixel cells, or **Import image**, an image file from your machine whose sides are whole multiples of 16 pixels. Either one replaces the tileset's art with a new atlas, named `cell-<column>-<row>` for each cell, in which the first tile kind draws the first cell until you assign the others. The file name cannot be one the project already has. The new file has an empty provenance record, and the workshop says it must be filled in before the file can be saved.

When a tileset has an atlas whose image is not open in the studio (the folder holding it was not opened), the workshop says so and the tileset is drawn with the procedural textures until you open the folder or start a new atlas.

**Cells.** One button for each named cell, with the tile kinds that use it (a kind that uses it as its standing face is marked `face`). **New cell** names a place in the image: a name (lowercase letters, digits and hyphens, starting with a letter), a column and a row, then **Add cell**. A note beside it says why a name or place is not allowed: a name already used, a place already holding a cell, or a place outside the image.

**Sprites.** Under the cell list, the sprites the tileset's atlas holds, each with its front and back cells and the species that wear it (or "no species draws it"). Choose a species and press **Draw species with it** to give the species that sprite as its picture; it is one undo step, and a choice that names no species is refused with a sentence. The cell list also names, beside each cell, the sprites that list it and the species that wear them. A species' own sprite is started and drawn in the [Creatures workshop](creatures.md).

**The drawing board.** The selected cell enlarged, with a pixel grid, and the tools:

| Tool | Does |
|---|---|
| Pencil | Drag to draw in the chosen colour. |
| Erase | Drag to make pixels see-through. |
| Fill | Click to fill the joined pixels of one colour. |
| Pick colour | Click a pixel to take its colour. A see-through pixel is ignored. |

Beside them are a colour picker and a palette of the colours the cell uses, then of the rest of the atlas; **Mirror left-right**, **Mirror up-down**, **Shift left**, **Shift right**, **Shift up** and **Shift down**; **Clear cell**; and **Copy this cell onto** another cell. Every stroke or operation is one undo step. Pencil and Erase make each pixel fully opaque or fully clear.

**Which cell draws which tile.** For every tile kind of the tileset, a **top** list (the cell drawn from above, or "(procedural)") and, once a kind has a cell, a **face** list for the standing wall face seen in first person and the chase view ("(same as top)" by default). A kind drawn from an atlas always has a top cell.

**Across the reveal.** The cell, tiled three by three, drawn at each value in `PREVIEW_EXPLORATIONS` (`src/studio/art/model.ts`) through the same `reveal` and `applyReveal` the views use, each captioned with its exploration and stage. A **Signature hue** slider picks the region hue to preview with; it starts at the hue of the project's first region (120 when there is none). See-through pixels show the colour of the tile kind that draws the cell as its top (gray when none does). The strip always uses the default reveal tuning, not the project's own. Art has to read in gray, in one colour and in full colour; [the design page](designing-for-the-reveal.md) explains what each frame tests.

**Provenance.** Text boxes for the `origin`, `author` and `terms` of the atlas file, and a line saying either that the record is complete or which fields are missing and that the file cannot be saved without them.

**Unsaved art.** The files that have changed since the project was opened or saved, each marked "ready to save" or "cannot be saved" with what it lacks.

**From the validation panel.** A problem in a tileset opens this workshop on that tileset, and on the cell that the problem's tile kind draws.

## Saving

Save in the header writes `project.json`, the map files that changed and the art that changed. A changed image is written as a PNG into `art/` and `art/PROVENANCE.json` is rewritten with every record. Where the browser can write into a folder opened with **Open folder**, the files go there; otherwise each changed file is downloaded by itself and the message says where to put it. See [README.md](README.md) for the header.

The art is written all together or not at all. It is refused when any changed file lacks an origin, author or terms, or has partly transparent pixels (a pixel whose alpha is neither 0 nor 255, which the browser's PNG writer would change); the message names each file and the first such pixel. The project and map files are still saved, the store stays marked unsaved, and the message says to fix the art and Save again. The PNG is encoded by the browser, so its bytes differ from the same picture saved by another tool.

**Open folder** also reads the art: each atlas image the tilesets name and `art/PROVENANCE.json`. An image or record that is missing or unreadable is said in a notice beside the Maps workshop's map, and the project opens, drawn with the procedural textures where an image is absent.

## What it does not do

- It does not start a sprite or write the list of sprites. A tileset's `atlas.sprites` list figures with walk frames for people and the player (`player.sprite`), and each frame is a named cell; draw the cells here and write the list by hand. A creature's sprite is started and drawn in the [Creatures workshop](creatures.md), which adds its four cells to the atlas and draws them with these same tools, so a species' sprite shows up here as ordinary cells. A frame is a 16-pixel cell with see-through background and the figure's feet on its bottom row.
- It does not set `edges` (variant cells for the sides of a tile that touch a different kind), `tall` (a kind that stands taller than its tile) or `roofed`. Assigning a cell keeps an existing `edges` setting; the variants are cells you name and the flag is written by hand.
- It makes new atlases with 16-pixel cells; an existing atlas keeps the `size` it has.

## By hand

The art is a PNG and a record, which any image editor and a text editor can make.

1. Draw a PNG in square cells of the atlas's `size`, see-through where nothing is drawn.
2. Put it under the project's `art/` folder and add an `atlas` to the tileset in `project.json`: the `file`, the `size`, the named `cells` and the `kinds` that say which cell draws which kind.
3. Add its record to `art/PROVENANCE.json`: `{ "files": { "<file>": { "origin", "author", "terms" } } }`.
4. Check it with `node tools/frontier.mjs validate <game>`, and look at it at several values with `node tools/frontier.mjs render <game> --view topdown --explore 0.3 --out <file.png>`, again at 0.5 and at 1.

Without the record, `node tools/export.mjs <game> <outDir>` refuses, prints a line for each file that lacks one and writes nothing. The starter's image is generated by `games/starter/build/draw-tiles.mjs`, which is a worked example of one.
