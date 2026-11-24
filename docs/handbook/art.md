# Art

The Art workshop draws tile art pixel by pixel, assigns the drawn cells to tile kinds, shows how a cell looks across the reveal, and keeps the provenance record the art needs. Its code is `src/studio/art/`; the edits are in `model.ts` and `files.ts` and are tested in Node.

Everything about the screen on this page was read from that code. None of it was walked through in a browser.

**Read this first.** Two things are not wired yet, from `TODO.md` ("Known gaps"):

- **Saving art does not work.** The workshop knows which image and provenance files changed and lists them under **Unsaved art**, but nothing writes the PNG or `art/PROVENANCE.json`. **Save** in the header writes `project.json` and the map files. Whatever you draw in the studio is lost when you close the page, unless you export the pixels some other way.
- **Opening a folder does not hand its art to this workshop.** The workshop loads the images for the tilesets it finds from the starter project's folder, whatever project is open. For any other project it says the image is not open in the studio.

So today the workshop is for trying art and checking how it reads, not for producing a project's art file. The by-hand way, below, is how art gets into a project.

## What art is, in a project

A tileset can carry an `atlas`: a PNG under the project's `art/` folder cut into square cells, with names for the cells and a list saying which cell draws which tile kind. [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) describes the fields (`tilesets[].atlas` and its `cells`, `kinds` and `sprites`). A tileset without an atlas draws the procedural textures built into the engine, which is what the tutorial's project does.

Art goes through the reveal like everything else. You draw it at full colour and the reveal takes colour and detail away. Read [designing for the reveal](designing-for-the-reveal.md) before you draw.

Every file under a project's `art/` folder needs a record in `art/PROVENANCE.json` giving its `origin`, `author` and `terms`. The gate checks it, and the export tool refuses a project without one ([EXPORT.md](../EXPORT.md), [ORIGINALITY.md](../ORIGINALITY.md)). Nothing is copied from an existing game, and the record says how the art was made.

## The screen

**Tileset.** A chooser listing the project's tilesets, each marked with its atlas file or "(no art)".

**New or imported atlas.** Open for a tileset without an atlas. It takes a file name, a number of columns and rows, and either **Start blank atlas** (a transparent image of that many cells) or **Import image** (an image file from your machine, decoded in the page). Either one gives the tileset a new atlas, which replaces the tileset's art; the first tile kind draws the first cell until you assign the others. The new file needs an origin, an author and terms before it could be saved.

**Cells.** The cells of the atlas, one button each, with the tile kinds that use each. **New cell** adds a named cell at a column and row of the image; a note says why a position or name is not allowed.

**The drawing board.** The selected cell, enlarged, with the tools:

| Tool | Does |
|---|---|
| Pencil | Drag to draw in the chosen colour. |
| Erase | Drag to make pixels see-through. |
| Fill | Click to fill the joined pixels of one colour. |
| Pick colour | Click a pixel to take its colour. |

Beside the tools: a colour picker, a palette of the colours the cell uses and then the rest of the atlas, **Mirror left-right**, **Mirror up-down**, **Shift left / right / up / down**, **Clear cell**, and **Copy** of this cell onto another. Each stroke or operation is one undo step. Sprite frames are not edited: a sprite is a cell for now.

**Which cell draws which tile.** For every tile kind of the tileset, a **top** chooser (the cell drawn from above, or "(procedural)") and, once it has a cell, a **face** chooser for the standing wall face in first person ("(same as top)" by default).

**Across the reveal.** The cell is drawn five times in a row, one for each value of `PREVIEW_EXPLORATIONS` in `src/studio/art/model.ts`, through the same `reveal` and `applyReveal` the views use, labelled with the exploration and the stage name. A **Signature hue** slider sets the region hue to preview with; it starts at the hue of the project's first region. The line under the strip says what to look for: art has to read in gray, in one colour and in full colour. [Designing for the reveal](designing-for-the-reveal.md) explains what each frame tests.

**Provenance.** Text boxes for `origin`, `author` and `terms` of the atlas file. A line says that the record is complete or which fields are missing.

**Unsaved art.** The files that have changed since the project was opened or saved, each marked ready to save or missing fields. See the note above: nothing yet saves them.

## By hand

The fast way to see the whole path is to copy the starter's art. This was run on the tutorial's project, `projects/first-route/`.

1. Copy `projects/starter/art/` into your project's folder (it holds `frontier-tiles.png` and `PROVENANCE.json`).
2. In `project.json`, give the tileset an `atlas` copied from the starter's tileset `frontier`. The tile kinds must match: the blank template and the starter use the same eight kinds in the same order.
3. Edit the copied record in `art/PROVENANCE.json` so it says honestly that the file was copied from the starter and who drew it.

```text
$ node tools/frontier.mjs validate projects/first-route
projects/first-route is a valid project (first-route).
(exit 0)

$ node tools/export.mjs projects/first-route out/first-route
exported 69 files into out/first-route
(exit 0)
```

Without the record, the export refuses and writes nothing:

```text
$ node tools/export.mjs projects/first-route out/first-route
art/PROVENANCE.json is missing
art/frontier-tiles.png has no provenance record
(exit 1)
```

To make art of your own, draw a PNG in any image editor, in the same layout: square cells of the atlas's `size`, see-through where nothing is drawn, a figure's feet on the bottom row of its cell. Name each cell in the atlas, say which cell draws which kind, and add the record. The starter's image is generated by `tools/draw-tiles.mjs`, which is a worked example of one. Run `node tools/frontier.mjs render <project> --view topdown --explore 0 --out <file.png>` and again with `--explore 1`, and at some values between, to see how the art reads.
