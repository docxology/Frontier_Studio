# Tutorial: your first route

You will start from a blank project and finish with a small game: one route that bends across a field, three creatures, and a beacon at the end of the route. The game exports as a folder of static files.

This is a first hour, not a finished game. It is meant to show every part of a project once, so the rest of the handbook makes sense.

## Before you start

You need a checkout of this repository, Node 24 or newer, and `npm ci` run once. Every command below runs from the root of the checkout. A text editor is enough for the by-hand track.

Each step gives two ways to do the same thing, because the studio's workshops and your editor change the same data.

- **By hand or with an agent.** Edit the JSON files and run the command line tools. Everything in this track was run, in order, from a scratch folder with this repository's tools, and the output you see is what it printed. Paths in the output are shortened to be relative to your checkout. The tools write `ExperimentalWarning` lines about type stripping to stderr; they are not problems and are left out below.
- **In the studio.** Describes what the workshops do, taken from reading the code that builds them. This track has not been walked through in a browser. Where the studio cannot yet do a step, the step says so.

If you only do one track, do the by-hand one. It is the one that was verified end to end, and the studio's Save writes the same files you edit.

The finished project is kept in the repository as `templates/first-route/`. If you get stuck, compare your folder with it. `tests/handbook.test.ts` checks that it validates, boots, can be walked from the start to the beacon, and exports.

## Step 1: a blank project

**By hand or with an agent.** Make a project from the `blank` template, then check it.

```text
$ node tools/new-project.mjs blank first-route --name "First Route"
created projects/first-route
(exit 0)

$ node tools/frontier.mjs validate projects/first-route
projects/first-route is a valid project (first-route).
(exit 0)

$ node tools/frontier.mjs info projects/first-route
First Route (first-route), format 2, authored world
map field: 24x16
region Home Field: hue 120
1 species, 1 moves
(exit 0)
```

The folder `projects/first-route/` holds two files: `project.json`, which lists the tile kinds, moves and species and names the map, and `maps/field.json`, the map itself. The map is a 24 by 16 field walled in by trees, with a path along its middle row leading to a beacon. [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) describes both files.

`validate` is the command you will run most. It reads the project and the map files it names, and lists every problem it finds, not only the first. Here is what a mistake looks like, from a copy in which the move named in `species[1].moves` was misspelled:

```text
$ node tools/frontier.mjs validate broken
error: species[1].moves[0]: no move has the id 'sprot'
(exit 1)
```

The part before the colon is a path into the file. The studio shows the same list under the header's validation button and sends you to the workshop that owns the path.

Now look at it. `render` boots the project and writes one picture. `--explore` fills the whole exploration field with one value: 0 is a world nobody has seen, 1 is a world known completely ([REVEAL.md](../REVEAL.md)).

```text
$ node tools/frontier.mjs render projects/first-route --view topdown --explore 0 --out renders/1-topdown-0.png
wrote renders/1-topdown-0.png (topdown, 240x160, player at 3.5, 8.5, angle 0, explore 0)
(exit 0)

$ node tools/frontier.mjs render projects/first-route --view topdown --explore 1 --out renders/1-topdown-1.png
wrote renders/1-topdown-1.png (topdown, 240x160, player at 3.5, 8.5, angle 0, explore 1)
(exit 0)

$ node tools/frontier.mjs render projects/first-route --view firstperson --explore 0 --out renders/1-firstperson-0.png
wrote renders/1-firstperson-0.png (firstperson, 160x100, player at 3.5, 8.5, angle 0, explore 0)
(exit 0)

$ node tools/frontier.mjs render projects/first-route --view firstperson --explore 1 --out renders/1-firstperson-1.png
wrote renders/1-firstperson-1.png (firstperson, 160x100, player at 3.5, 8.5, angle 0, explore 1)
(exit 0)
```

Open the four PNGs. At 0 both views are gray and soft; the first-person picture is close to featureless. At 1 the grass is green, the path is tan and the sky is blue. These two ends are the range every picture in your game moves through, which is why [designing for the reveal](designing-for-the-reveal.md) matters.

Finally, export it. The blank project is already a game.

```text
$ node tools/export.mjs projects/first-route out/first-route
exported 67 files into out/first-route
(exit 0)
```

`out/first-route/` now holds `index.html`, `project.json`, `maps/`, `CREDITS.md`, `credits.json` and the engine modules under `src/`. The export tool empties the output folder before it writes, so never point it at a folder that holds anything else. Nothing from the studio is in the export. See [EXPORT.md](../EXPORT.md).

**In the studio.** Start the page with `node tools/serve.mjs` and open `http://127.0.0.1:5173/`. The studio opens with the starter project loaded. It has no button that creates a project, so the command above is the only way to make one. To work on yours, press **Open folder** in the header and choose `projects/first-route` (the folder that holds `project.json`). The header then shows the project's name, and the validation button says **Valid**. **Save** writes `project.json` and the map files that changed. In a browser that can write into a chosen folder it writes them in place; in any other it downloads each changed file for you to put back by hand, and says so in a note beside the button. While the folder is open in the studio, do not also edit its files by hand: the next Save would write the studio's copy over yours.

## Step 2: lay out a route

The field is open grass with one straight path. You will bend the path: east along the middle row, north up a short climb, then east again toward the beacon.

A map is five layers of rows. In the layer `ground`, each row is a string of runs: `0x14` is fourteen cells of tile kind 0, and `1` is one cell of kind 1. The tile kinds are numbered by their order in the tileset: 0 grass, 1 path, 2 tallgrass, 3 water, 4 tree, 5 rock, 6 sand, 7 beacon. Rows are counted from 0 at the top. A row must add up to 24 cells.

**By hand or with an agent.** In `projects/first-route/maps/field.json`, replace five rows of the `ground` layer (rows 4 to 8, which are lines 19 to 23 of the file). The path now runs along row 8 to column 14, up column 14 to row 4, and along row 4 to column 21.

```diff
--- a/maps/field.json
+++ b/maps/field.json
@@ -16,11 +16,11 @@
       "0x24",
       "0x24",
       "0x24",
-      "0x24",
-      "0x24",
-      "0x24",
-      "0x24",
-      "0 1x22 0",
+      "0x14 1x8 0x2",
+      "0x14 1 0x9",
+      "0x14 1 0x9",
+      "0x14 1 0x9",
+      "0 1x14 0x9",
       "0x24",
       "0x24",
       "0x24",
```

```text
$ node tools/frontier.mjs validate projects/first-route
projects/first-route is a valid project (first-route).
(exit 0)

$ node tools/frontier.mjs render projects/first-route --view topdown --explore 1 --out renders/2-topdown-1.png
wrote renders/2-topdown-1.png (topdown, 240x160, player at 3.5, 8.5, angle 0, explore 1)
(exit 0)

$ node tools/export.mjs projects/first-route out/first-route
exported 67 files into out/first-route
(exit 0)
```

The player still starts at column 3, row 8, which is on the path, so nothing else needs to change.

**In the studio.** Open the **Maps** workshop and choose the map `field`. Choose the layer **Ground**, then the value `1 path` in the palette, and paint with the **Brush** or **Rectangle** tool. Choose `0 grass` to take path away. Each stroke is one undo step, and the line under the canvas names the tile under the pointer. The **Playtest here** tool puts you in the Playtest at the tile you click, so you can walk what you painted. [maps.md](maps.md) lists every control.

## Step 3: put the beacon at the end of it

A beacon is a tile of kind `beacon` in the `objects` layer, the layer for things that stand on the ground. The value 255 means no object. The blank map has its beacon in the middle of the old straight path. Move it to the end of the new route, at column 21, row 4.

Walking onto a beacon lights it. While the player stands on it, it raises the exploration of every tile around it, to full near the beacon and less further out. That is how a region earns its full colour ([REVEAL.md](../REVEAL.md), "Deeds").

**By hand or with an agent.** Remove the beacon from row 8 of the `objects` layer and add one to row 4. Row 4 is line 37 of the file and row 8 is line 41.

```diff
--- a/maps/field.json
+++ b/maps/field.json
@@ -34,11 +34,11 @@
       "4 255x22 4",
       "4 255x22 4",
       "4 255x22 4",
+      "4 255x20 7 255 4",
       "4 255x22 4",
       "4 255x22 4",
       "4 255x22 4",
       "4 255x22 4",
-      "4 255x19 7 255x2 4",
       "4 255x22 4",
       "4 255x22 4",
       "4 255x22 4",
```

After the edit row 4 is the beacon row, `"4 255x20 7 255 4"`, and row 8 is the same as the rows around it, `"4 255x22 4"`. The row adds up: one tree, twenty empty cells, the beacon, one empty cell, one tree. A row that does not add up to 24 cells is the commonest mistake here, and `validate` names the row.

```text
$ node tools/frontier.mjs validate projects/first-route
projects/first-route is a valid project (first-route).
(exit 0)

$ node tools/export.mjs projects/first-route out/first-route
exported 67 files into out/first-route
(exit 0)
```

**In the studio.** In the **Maps** workshop choose the layer **Objects**. Choose `None`, and click the beacon's old tile (column 20, row 8) to take it away. Then choose `7 beacon` and click column 21, row 4. The status line under the canvas shows the column and row of the tile under the pointer, with what the ground, object, collision, region and encounter zone are there.

## Step 4: three creatures

A creature is a species in `project.json`. The blank project has one, `wisp`, which has no hue. You will add two more, each with a move of its own hue, so there are three species: `wisp`, `fernkin` and `tidepip`. Species and moves are separate lists. A species names the moves it starts with by id.

**By hand or with an agent.** In `project.json`, add two moves after `nudge` in `moves`, and two species after `wisp` in `species`. `category: "surge"` makes a move damage by pace instead of force; [RULES.md](../RULES.md) explains the categories. The stats and the hues are yours to choose, and the numbers here are only a starting point.

```json
{
  "id": "sprout",
  "name": "Sprout",
  "hue": 140,
  "power": 40
}
```

```json
{
  "id": "splash",
  "name": "Splash",
  "hue": 210,
  "power": 40,
  "category": "surge"
}
```

```json
{
  "id": "fernkin",
  "name": "Fernkin",
  "hue": 140,
  "stats": {
    "vigor": 45,
    "force": 38,
    "guard": 40,
    "pace": 30
  },
  "moves": [
    "sprout"
  ]
}
```

```json
{
  "id": "tidepip",
  "name": "Tidepip",
  "hue": 210,
  "stats": {
    "vigor": 36,
    "force": 40,
    "guard": 30,
    "pace": 55
  },
  "moves": [
    "splash"
  ]
}
```

```text
$ node tools/frontier.mjs validate projects/first-route
projects/first-route is a valid project (first-route).
(exit 0)

$ node tools/frontier.mjs info projects/first-route
First Route (first-route), format 2, authored world
map field: 24x16
region Home Field: hue 120
3 species, 3 moves
(exit 0)

$ node tools/export.mjs projects/first-route out/first-route
exported 67 files into out/first-route
(exit 0)
```

Each new species has a move of its own hue. That is a convention the studio's validation panel checks for and warns about; it is not a rule of the format.

**In the studio.** Open **Moves**, press **Add a move**, and fill in its name, hue and power. Open **Creatures**, press **New species**, and fill in its name, hue, the four stats and its starting moves. Both workshops check each edit and say in a sentence why one is refused.

One difference matters for the next step. In the studio a new move or species gets its id from the name it has when it is created (`new-move`, `new-species-2`), and the id does not change when you rename it. The id is shown in the form. Where the next step writes `fernkin` or `tidepip`, write the ids your project has.

## Step 5: let the player meet them

Creatures are met in tall grass. Two things make that happen: the map says where, and the project says what lives there. A cell of the map's `encounters` layer holds a zone number, 0 for none. The project's `encounters` list has one table for each zone number: the chance of a meeting each time a tile is entered, and the species that can turn up with the levels they can have. `start.party` is what the player carries from the beginning; the species there start out met.

You will make a patch of tall grass south of the path, call it zone 1, and let it hold `fernkin` and `tidepip`. The player starts with `wisp`.

**By hand or with an agent.** In `maps/field.json` change rows 9 to 11 of the `ground` layer (lines 24 to 26) so the patch is tall grass, and the same rows of the `encounters` layer (lines 96 to 98) so it is zone 1.

```diff
--- a/maps/field.json
+++ b/maps/field.json
@@ -21,12 +21,12 @@
       "0x14 1 0x9",
       "0x14 1 0x9",
       "0 1x14 0x9",
+      "0x6 2x7 0x11",
+      "0x6 2x7 0x11",
+      "0x6 2x7 0x11",
       "0x24",
       "0x24",
       "0x24",
-      "0x24",
-      "0x24",
-      "0x24",
       "0x24"
     ],
     "objects": [
@@ -93,9 +93,9 @@
       "0x24",
       "0x24",
       "0x24",
-      "0x24",
-      "0x24",
-      "0x24",
+      "0x6 1x7 0x11",
+      "0x6 1x7 0x11",
+      "0x6 1x7 0x11",
       "0x24",
       "0x24",
       "0x24",
```

In `project.json`, add `encounters` and `start` after `species` (note the comma that now ends the `species` list):

```json
"encounters": [
  {
    "zone": 1,
    "chance": 0.3,
    "entries": [
      { "species": "fernkin", "weight": 3, "level": { "min": 2, "max": 4 } },
      { "species": "tidepip", "weight": 1, "level": { "min": 2, "max": 3 } }
    ]
  }
],
"start": {
  "party": [{ "species": "wisp", "level": 5 }]
}
```

```text
$ node tools/frontier.mjs validate projects/first-route
projects/first-route is a valid project (first-route).
(exit 0)

$ node tools/export.mjs projects/first-route out/first-route
exported 67 files into out/first-route
(exit 0)
```

A `weight` of 3 against 1 makes `fernkin` three times as likely as `tidepip` when a meeting happens. The rolls are seeded from the project's id, so the same walk gives the same meetings every time.

**In the studio.** Painting the grass and the zone works: in **Maps**, choose the layer **Ground** and value `2 tallgrass` for the patch, then the layer **Encounters** and the zone number 1 for the same cells. Turn on **Encounters** under **Show** to see the zones tinted. There is no workshop yet for the encounter tables or the starting party, which are the rest of this step. Edit `project.json` by hand as above; the studio will pick the change up the next time you open the folder. Pages for the encounters workshop will be added to this handbook when it exists.

## Step 6: walk it

Both tracks end in the same place: you walk from the start to the beacon, and the grass and the beacon do what they should.

**By hand or with an agent.** There is no player in the command line, but you can look at what walking does. `--explore sight` idles the player for `--steps` simulated steps with no key pressed, so what the player can see from there is explored and nothing else. Do it at the start, then at the beacon, which lights it:

```text
$ node tools/frontier.mjs render projects/first-route --view topdown --explore sight --steps 300 --out renders/6-start-sight.png
wrote renders/6-start-sight.png (topdown, 240x160, player at 3.5, 8.5, angle 0, explore sight)
(exit 0)

$ node tools/frontier.mjs render projects/first-route --view topdown --x 21.5 --y 4.5 --explore sight --steps 300 --out renders/6-beacon.png
wrote renders/6-beacon.png (topdown, 240x160, player at 21.5, 4.5, angle 0, explore sight)
(exit 0)
```

At the start the picture shows a clear circle of ground around the player, all in the region's one green (the tan path is drawn as a paler green) and gray beyond it. At the beacon the circle is larger, the path is tan again, and the colours are the full ones. Sight alone ends at one colour; the beacon is a deed ([designing for the reveal](designing-for-the-reveal.md) says why). The walk to the beacon, the lit beacon and the meetings in the grass are checked in `tests/handbook.test.ts`, which steps the simulation along the route with the same intents the keyboard produces.

**In the studio.** Open the **Playtest** workshop. It boots the open project and runs it. Walk with W, A, S, D or the arrow keys (V switches views). Follow the path to the beacon and stand on it, and watch the inspector at the right: the exploration value and the stage rise, and **Beacons lit** changes from 0 of 1 to 1 of 1. Walk into the tall grass and now and then a line of text says something stirs there. A creature on a tile that is not yet explored to the Mono stage is called "an unknown shape". Nothing starts a battle yet. Press Tab or P for the pause menu, which has a Party screen and an Index. The **Tools** panel in the inspector lets you light every beacon or make the whole map known to see the finished look. [playtest.md](playtest.md) lists all of it.

## Step 7: export the game

You exported after every step; this is the last one, and the one that counts.

```text
$ node tools/export.mjs projects/first-route out/first-route
exported 67 files into out/first-route
(exit 0)
```

Serve `out/first-route/` with any static file server and open it. Two details matter. First, `tools/serve.mjs` serves the repository, not an arbitrary folder, so use another server for the exported game. Second, the page loads `project.json`, the map file and its modules over HTTP, so it needs a server rather than a double click on `index.html`.

In the exported game you walk with W, A, S, D or the arrow keys, V switches views, F interacts, and the picture is scaled by whole numbers to fit the window. It has no inspector, tools or pause menu. It also does not yet say anything when you meet a creature in the grass: the Playtest shows that line, and the exported player does not. A link to `CREDITS.md` sits at the bottom right.

What was and was not verified: the export tool ran at every step above; the exported files were booted headlessly from the exported folder in `tests/export.test.ts` (for the starter) and in `tests/handbook.test.ts` (for this project). The exported page was not served or opened in a browser.

## Where to go next

- Read the page for each workshop: [playtest.md](playtest.md), [maps.md](maps.md), [creatures.md](creatures.md), [moves.md](moves.md) and [art.md](art.md).
- Read [designing for the reveal](designing-for-the-reveal.md) before you draw anything. The game's look depends on how pictures behave at each stage.
- This project draws its tiles from the built-in procedural textures. To give it drawn art, a tileset needs an `atlas` and a provenance record; see [art.md](art.md), which says what the art workshop can and cannot save today.
- People, signs, scripts and flags are data too, in `docs/SCRIPTS.md`. Their workshop is still to come.
