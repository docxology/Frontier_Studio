# Tutorial: your first route

This page walks you from a blank project to a small game that is exported and packaged. Part one (steps 1 to 7) makes one route that bends across a field, three creatures and a beacon at its end, and exports it. Part two (steps 8 to 13) grows the game: a second map joined by a warp, a rest point, a person who talks, an item, a task that fills a region with colour, a trainer, a second language and a tuned look. Part three (steps 14 and 15) records a walk, replays it, and makes a desktop folder.

It shows each part of a project once, so the rest of the handbook makes sense. It does not define fields, rules or tools: each step links to the document that does ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md), [SCRIPTS.md](../SCRIPTS.md), [RULES.md](../RULES.md), [REVEAL.md](../REVEAL.md), [CLI.md](../CLI.md), [EXPORT.md](../EXPORT.md)). It does not teach art; see [art.md](art.md).

## Before you start

You need a checkout of this repository, Node 24 or newer, and `npm ci` run once. Every command below runs from the root of the checkout. A text editor is enough for the by-hand track.

Each step gives two ways to do the same thing, because the studio's workshops and your editor change the same data.

- **By hand or with an agent.** Edit the JSON files and run the command line tools. Every step of this track was run in order against a scratch copy, and the output shown is what the tools printed. The tools print absolute paths; they are shown here relative to the checkout. They also write `ExperimentalWarning` lines about type stripping to stderr; these are not problems and are left out. The number of files an export reports depends on the engine's size, so it is written as `N`.
- **In the guide.** The studio follows every step (1 to 15) itself: a card under the rail, **Guide**, shows the step you are on in the words of this page, opens the workshop to use, names the control, checks the open project and says what is still missing. Each check is a function of the project and of what the workshops have seen in the page (`src/studio/guide/`), so the guide moves on when the project is right, not when you press a button. Where no workshop can do a step yet (a warp, a sign, an item, a person, a trainer, the words of another language, the way detail is drawn), the guide has a button that does it as one step you can undo, and its text says so. Its text is the paragraph headed **In the guide** under each of the steps; the two are held equal by a test.
- **In the studio.** Describes what the workshops do, taken from reading the code that builds them. This track has not been walked through in a browser. Where the studio cannot do a step, the step says so and the by-hand way is the only one.

If you only do one track, do the by-hand one. The studio's Save writes the same files you edit.

The state of the project at the end of step 7 is kept in the repository as `templates/first-route/`. If you get stuck in part one, compare your folder with it. Parts two and three build on it and are not kept as a template.

The exported page has not been served or opened in a browser either. The exported files of `templates/first-route/` are booted headlessly in `tests/handbook.test.ts`, and the starter's in `tests/export.test.ts`.

## Part one: a first route

### Step 1: a blank project

**In the guide.** Start from a blank project. Open the Game list in the header, choose New game…, name your game and start it from the blank skeleton. The guide goes on when the studio holds a valid game of your own.

**By hand or with an agent.** Make a game from the `blank` skeleton, then check it. A game is named by its id; `first-route` means `games/first-route`.

```text
$ node tools/frontier.mjs new blank first-route --name "First Route"
created games/first-route
(exit 0)

$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)

$ node tools/frontier.mjs info first-route
First Route (first-route), format 2, authored world
map field: 24x16
region Home Field: hue 120
1 species, 1 moves
(exit 0)
```

The folder `games/first-route/` holds two files: `project.json`, which lists the tile kinds, moves and species and names the map, and `maps/field.json`, the map itself. The map is a 24 by 16 field walled in by trees, with a path along its middle row leading to a beacon. [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) describes both files. `--out <folder>` makes the game somewhere other than `games/`; the tool refuses an id that already exists there. It also wrote a `README.md` with the commands that operate the folder; `node tools/frontier.mjs test first-route` runs every check on it.

`validate` is the command you will run most. It reads the project and the map files it names, and lists every problem it finds, not only the first. Here is what a mistake looks like, from a copy in which the move named in `species[1].moves` was misspelled (this one is from after step 4):

```text
$ node tools/frontier.mjs validate broken
error: species[1].moves[0]: no move has the id 'sprot'
(exit 1)
```

The part before the colon is a path into the file. The studio shows the same list under the header's validation button and sends you to the workshop that owns the path. Add `--json` to any `frontier` command for one JSON object on stdout ([CLI.md](../CLI.md)).

Now look at it. `render` boots the project and writes one picture. `--explore` fills the whole exploration field with one value: 0 is a world nobody has seen, 1 is a world known completely ([REVEAL.md](../REVEAL.md)).

```text
$ node tools/frontier.mjs render first-route --view topdown --explore 0 --out renders/1-topdown-0.png
wrote renders/1-topdown-0.png (topdown, 240x160, player at 3.5, 8.5, angle 0, explore 0)
(exit 0)

$ node tools/frontier.mjs render first-route --view topdown --explore 1 --out renders/1-topdown-1.png
wrote renders/1-topdown-1.png (topdown, 240x160, player at 3.5, 8.5, angle 0, explore 1)
(exit 0)

$ node tools/frontier.mjs render first-route --view firstperson --explore 0 --out renders/1-firstperson-0.png
wrote renders/1-firstperson-0.png (firstperson, 160x100, player at 3.5, 8.5, angle 0, explore 0)
(exit 0)

$ node tools/frontier.mjs render first-route --view firstperson --explore 1 --out renders/1-firstperson-1.png
wrote renders/1-firstperson-1.png (firstperson, 160x100, player at 3.5, 8.5, angle 0, explore 1)
(exit 0)
```

Open the four PNGs. At 0 both pictures are gray and soft; the first-person picture is close to featureless. At 1 the grass is green, the path is tan and the sky is blue. The game has a third view, the chase camera behind and above the player; `node tools/frontier.mjs render first-route --view chase --explore 1 --out renders/1-chase-1.png` draws it, and it moves through the same two ends ([TRIPLE_VIEW.md](../TRIPLE_VIEW.md)). These two ends are the range every picture in your game moves through, which is why [designing for the reveal](designing-for-the-reveal.md) matters.

Finally, export it. The blank project is already a game.

```text
$ node tools/export.mjs first-route out/first-route
exported N files into out/first-route
(exit 0)
```

`out/first-route/` now holds `index.html`, `project.json`, `maps/`, `CREDITS.md`, `credits.json` and the engine modules under `src/`. The export tool empties the output folder before it writes, so never point it at a folder that holds anything else. Nothing from the studio is in the export. See [EXPORT.md](../EXPORT.md).

**In the studio.** Start the page with `node tools/frontier.mjs studio first-route`, which prints the address that opens the studio on your game, `http://127.0.0.1:5173/?game=first-route`. The header has a **Game** list of every folder under `games/` (choosing one reloads the page on it), **Open** (one `project.json`), **Open folder**, **Save**, Undo, Redo, **Settings** and the validation button. The last entry of the Game list, **New game…**, makes a game too ([the handbook](README.md#starting-a-game)); the command above does the same. To save your edits, press **Open folder** and choose `games/first-route` (the folder that holds `project.json`). The header then shows the project's name, and the validation button says **Valid**. **Save** writes `project.json`, the map files, the string tables and the art that changed. In a browser that can write into a chosen folder it writes them in place; in any other it downloads each changed file for you to put back by hand, and says so in a note beside the button. While the folder is open in the studio, do not also edit its files by hand: the next Save would write the studio's copy over yours.

The studio has eleven workshops, listed in the rail on the left; the eleventh, Export, is not used in this tutorial (nor is Sound, which shapes the music of a region: [sound.md](sound.md), nor Rules and Look, which tunes the game's numbers and its look: [rules.md](rules.md)) (step 14 exports from the command line, and [export.md](export.md) does it from the page). Which one does what in this tutorial:

| Workshop | Page | Used in |
|---|---|---|
| Playtest | [playtest.md](playtest.md) | steps 6, 8 to 11, 14 |
| Maps | [maps.md](maps.md) | steps 2, 3, 5, 8 |
| Regions and reveal | [regions.md](regions.md) | step 13 |
| Creatures | [creatures.md](creatures.md) | step 4 |
| Moves | [moves.md](moves.md) | step 4 |
| Dialogue and events | [story.md](story.md) | steps 9, 10 |
| Encounters | [encounters.md](encounters.md) | step 5 |
| Art | [art.md](art.md) | not used; the project draws with the built-in textures |

### Step 2: lay out a route

**In the guide.** Bend the path. In Maps, choose the layer Ground and the value 1 path, and paint with the Brush: east along the middle row, north up a short climb, then east again. The guide goes on when the route turns.

The field is open grass with one straight path. You will bend the path: east along the middle row, north up a short climb, then east again toward the beacon.

A map is five layers of rows. In the layer `ground`, each row is a string of runs: `0x14` is fourteen cells of tile kind 0, and `1` is one cell of kind 1. The tile kinds are numbered by their order in the tileset: 0 grass, 1 path, 2 tallgrass, 3 water, 4 tree, 5 rock, 6 sand, 7 beacon. Rows are counted from 0 at the top. A row must add up to 24 cells.

**By hand or with an agent.** In `games/first-route/maps/field.json`, replace five rows of the `ground` layer (rows 4 to 8, which are lines 19 to 23 of the file). The path now runs along row 8 to column 14, up column 14 to row 4, and along row 4 to column 21.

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
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)

$ node tools/frontier.mjs render first-route --view topdown --explore 1 --out renders/2-topdown-1.png
wrote renders/2-topdown-1.png (topdown, 240x160, player at 3.5, 8.5, angle 0, explore 1)
(exit 0)

$ node tools/export.mjs first-route out/first-route
exported N files into out/first-route
(exit 0)
```

The player still starts at column 3, row 8, which is on the path, so nothing else needs to change.

**In the studio.** Open the **Maps** workshop and choose the map `field`. Choose the layer **Ground**, then the value `1 path` in the palette, and paint with the **Brush** or **Rectangle** tool. Choose `0 grass` to take path away. Each stroke is one undo step, and the line under the canvas names the tile under the pointer. The **Playtest here** tool puts you in the Playtest at the tile you click, so you can walk what you painted. [maps.md](maps.md) lists every control.

### Step 3: put the beacon at the end of it

**In the guide.** Move the beacon to the end of the route. In Maps choose the layer Objects, choose None and click the beacon where it stands, then choose 7 beacon and click the tile at the end of the path, past the bend. The guide goes on when the story doctor finds the beacon can be reached.

A beacon is a tile of kind `beacon` in the `objects` layer, the layer for things that stand on the ground. The value 255 means no object. The blank map has its beacon at the east end of the old straight path, at column 20, row 8. Move it to the end of the new route, at column 21, row 4.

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
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)

$ node tools/export.mjs first-route out/first-route
exported N files into out/first-route
(exit 0)
```

**In the studio.** In the **Maps** workshop choose the layer **Objects**. Choose `None`, and click the beacon's old tile (column 20, row 8) to take it away. Then choose `7 beacon` and click column 21, row 4. The status line under the canvas shows the column and row of the tile under the pointer, with what the ground, object, collision, region and encounter zone are there.

### Step 4: three creatures

**In the guide.** Make three creatures. In Moves press Add a move until the game has three moves, and in Creatures press New species until it has three species, giving each a move of its own hue. The guide goes on when there are three of each.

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
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)

$ node tools/frontier.mjs info first-route
First Route (first-route), format 2, authored world
map field: 24x16
region Home Field: hue 120
3 species, 3 moves
(exit 0)

$ node tools/export.mjs first-route out/first-route
exported N files into out/first-route
(exit 0)
```

Each new species has a move of its own hue. That is a convention the studio's validation panel checks for and warns about; it is not a rule of the format.

**In the studio.** Open **Moves**, press **Add a move**, and fill in its name, hue and power. Open **Creatures**, press **New species**, and fill in its name, hue, the four stats and its starting moves. Both workshops check each edit and say in a sentence why one is refused.

One difference matters for the next step. In the studio a new move or species gets its id from the name it has when it is created, and the id does not change when you rename it. The id is shown in the form. Where the next step writes `fernkin` or `tidepip`, write the ids your project has.

### Step 5: let the player meet them

**In the guide.** Let the player meet them. In Maps paint a patch of tall grass, then give the same tiles a zone number on the layer Encounters. In Encounters make a table for that zone with the creatures that live there. The guide has a button that gives the player a creature to begin with, because no workshop does. The guide goes on when all four are done.

Creatures are met in tall grass. Two things make that happen: the map says where, and the project says what lives there. A cell of the map's `encounters` layer holds a zone number, 0 for none. The project's `encounters` list has one table for each zone number: the chance of a meeting each time a tile is entered, and the species that can turn up with the levels they can have. `start.party` is what the player carries from the beginning; the species there start out captured.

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
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)

$ node tools/export.mjs first-route out/first-route
exported N files into out/first-route
(exit 0)
```

A `weight` of 3 against 1 makes `fernkin` three times as likely as `tidepip` when a meeting happens. The rolls are seeded from the project's id, so the same walk gives the same meetings every time.

**In the studio.** Painting the grass and the zone works: in **Maps**, choose the layer **Ground** and value `2 tallgrass` for the patch, then the layer **Encounters** and the zone number 1 for the same cells. Turn on **Encounters** under **Show** to see the zones tinted. The tables are edited in the **Encounters** workshop ([encounters.md](encounters.md)), which also walks a seeded stretch of ground and lists what it met. No workshop edits `start.party`: it is written by hand as above, and the studio picks the change up the next time you open the folder; the guide has a button, **Give the player a first creature**, that writes it for you as one undoable step.

### Step 6: walk it

**In the guide.** Walk it. Open the Playtest, follow the path to the beacon and stand on it. The guide goes on when the Playtest has lit a beacon.

Both tracks end in the same place: you walk from the start to the beacon, and the grass and the beacon do what they should.

**By hand or with an agent.** There is no player in the command line, but you can look at what walking does. `--explore sight` idles the player for `--steps` simulated steps with no key pressed, so what the player can see from there is explored and nothing else. Do it at the start, then at the beacon, which lights it:

```text
$ node tools/frontier.mjs render first-route --view topdown --explore sight --steps 300 --out renders/6-start-sight.png
wrote renders/6-start-sight.png (topdown, 240x160, player at 3.5, 8.5, angle 0, explore sight)
(exit 0)

$ node tools/frontier.mjs render first-route --view topdown --x 21.5 --y 4.5 --explore sight --steps 300 --out renders/6-beacon.png
wrote renders/6-beacon.png (topdown, 240x160, player at 21.5, 4.5, angle 0, explore sight)
(exit 0)
```

At the start the picture shows a clear circle of ground around the player, all in the region's one green (the tan path is drawn as a paler green) and gray beyond it. At the beacon the circle is larger, the path is tan again, and the colours are the full ones. Sight alone ends at one colour; the beacon is a deed ([designing for the reveal](designing-for-the-reveal.md) says why). `tests/handbook.test.ts` walks the route to the beacon with the same intents the keyboard produces, lights it, and checks the meetings in the grass.

**In the studio.** Open the **Playtest** workshop. It boots the open project and runs it. Walk with W, A, S, D or the arrow keys (V steps through the three views, top-down, chase and first person, and 1, 2 and 3 choose one). Walking is tile to tile from above; in the chase view and first person the player turns and walks freely. From above, a press toward a way you are not facing turns you, a press toward the way you face steps. Follow the path to the beacon and stand on it, and watch the inspector at the right: the exploration value and the stage rise, and **Beacons lit** changes from 0 of 1 to 1 of 1. Walk into the tall grass and now and then a wild battle begins: fight, switch, run, attune to capture, or use the bag. Press Tab or P for the pause menu. The **Tools** panel in the inspector lets you light every beacon or make the whole map known to see the finished look. [playtest.md](playtest.md) lists all of it.

### Step 7: export the game

**In the guide.** Export the game. Save the project, then open Export and press Check. The guide goes on when the project is saved, valid and the story doctor finds nothing that can never happen.

You exported after every step; this is the last one of part one, and the one that counts.

```text
$ node tools/export.mjs first-route out/first-route
exported N files into out/first-route
(exit 0)
```

Serve `out/first-route/` with any static file server and open it. Two details matter. First, `tools/serve.mjs` serves the repository, not an arbitrary folder; `node tools/frontier.mjs serve first-route` exports the game into a temporary folder and serves that, or use any other static server on `out/first-route/`. Second, the page loads `project.json`, the map files and its modules over HTTP, so it needs a server rather than a double click on `index.html`; step 15 makes a folder that opens without one.

In the exported game the page waits for a first tap or key behind a start card (and again after it has been hidden), then you walk with W, A, S, D or the arrow keys, V steps through the views, F interacts, battles and dialogue work as in the Playtest, and the picture is scaled by whole numbers to fit the window; touch controls and a gamepad work too. It has no inspector or tools; it saves the game by itself and offers Continue and New game when you come back; Tab or P (a pad's Start, or the touch Menu button) opens a pause menu with Party, Bag, Index, Journal, Storage, Save, Settings and Resume, and the Settings screen is kept for the game. A link to `CREDITS.md` sits at the bottom right. [EXPORT.md](../EXPORT.md) lists what is written and what the player does and does not have.

## Part two: a bigger game

Part two continues in the same folder, `games/first-route/`, after step 7. Each step ends with a `validate`, and the game stays valid throughout. Every snippet is a complete JSON value; the text says which list or file it goes into.

### Step 8: a second map, a warp and a rest point

**In the guide.** Add a second map, join it to the first and make a place to rest. In Maps press New map and name a small map, then press the guide's button: no workshop places a warp or a sign, so the button writes a warp each way and a sign that rests the party, as one step you can undo. The guide goes on when the maps are joined and a sign rests the party.

A project can list many maps. Each has its own tiles, exploration and lit beacons, and the player moves between them through **warps**: a tile that takes the player to a tile of another map when walked onto. You will add a hut, a small interior, reached from the field.

**By hand or with an agent.** First, a tile kind for the hut's floor. Add this to the tileset's `kinds` in `project.json`; it becomes kind 8. `roofed` puts a roof over the kind: first person draws a ceiling above it instead of sky.

```jsonc
{
  "key": "plank",
  "solid": false,
  "wall": false,
  "roofed": true,
  "color": [0.62, 0.44, 0.26],
  "accent": [0.48, 0.33, 0.19]
}
```

Then list the map: the project's `world.maps` becomes `["field", "hut"]`. The game still begins on the map named by `world.start`, which stays `field`.

Create `maps/hut.json`. It is 16 by 16 (the smallest a map can be), floored with kind 8, walled with rock (kind 5) in the `objects` layer, and open at the bottom row at column 7 for the door. The rows are grouped four to a line here to save room. It also holds the first **entity**, a sign whose script says a line, rests the party, and says another, and a warp from the door tile back to the field. The `rest` step heals the party and makes this tile and map the place the player wakes after a lost battle ([RULES.md](../RULES.md), "Resting and recovering").

```jsonc
{
  "format": 1,
  "name": "hut",
  "width": 16,
  "height": 16,
  "tileset": "frontier",
  "regions": [{ "name": "Hut", "hue": 30 }],
  "layers": {
    "ground": [
      "8x16", "8x16", "8x16", "8x16",
      "8x16", "8x16", "8x16", "8x16",
      "8x16", "8x16", "8x16", "8x16",
      "8x16", "8x16", "8x16", "8x16"
    ],
    "objects": [
      "5x16", "5 255x14 5", "5 255x14 5", "5 255x14 5",
      "5 255x14 5", "5 255x14 5", "5 255x14 5", "5 255x14 5",
      "5 255x14 5", "5 255x14 5", "5 255x14 5", "5 255x14 5",
      "5 255x14 5", "5 255x14 5", "5 255x14 5", "5x7 255 5x8"
    ],
    "collision": [
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16"
    ],
    "regions": [
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16"
    ],
    "encounters": [
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16",
      "0x16", "0x16", "0x16", "0x16"
    ]
  },
  "entities": [
    {
      "id": "hearth-note",
      "kind": "sign",
      "x": 8,
      "y": 5,
      "facing": "south",
      "script": [
        {
          "steps": [
            { "do": "say", "pages": ["A note on a beam reads: trim the wick and the lamp burns all night."] },
            { "do": "rest" },
            { "do": "say", "pages": ["You sit by the lamp a while. Your party is whole again, and this is where you wake if a battle goes badly."] }
          ]
        }
      ]
    }
  ],
  "warps": [
    { "x": 7, "y": 15, "to": { "map": "field", "x": 9, "y": 8, "facing": "south" } }
  ]
}
```

Finally the way in. In `maps/field.json`, make a doormat: change row 7 of the `ground` layer (line 22 of the file) from `"0x14 1 0x9"` to `"0x9 6 0x4 1 0x9"`, which puts one sand tile at column 9, just above the path. Then add a top-level `warps` list to the map file with this one warp (the second warp is the hut's, above):

```jsonc
{ "x": 9, "y": 7, "to": { "map": "hut", "x": 7, "y": 14, "facing": "north" } }
```

Wrapped as `"warps": [ ... ]`, it goes beside `layers` in the map file. Only walking onto the tile sets a warp off; a player placed on one, as on arrival, stays. A warp's tile must be one the player can walk onto, and its target tile must lie inside the target map and not be blocked, or `validate` says so with a path. An entity needs an `interact` text or a `script` to be interacted with; a sign that blocks is faced by walking into it, and F interacts.

```text
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)

$ node tools/frontier.mjs info first-route
First Route (first-route), format 2, authored world
map field: 24x16
map hut: 16x16
region Home Field: hue 120
region Hut: hue 30
3 species, 3 moves
(exit 0)
```

Walking from the start east along the path to column 9 and north onto the sand tile raises `map-left` and `map-entered`, and the player stands at column 7, row 14 of `hut`. Inside, walking north to row 6, one tile east to column 8, and north once more to face the sign, then pressing F, says the first line, rests, says the second, and makes the tile the player stands on, column 8, row 6 of `hut`, the rest point.

**In the studio.** In **Maps**, **New map** takes a name, a size and a ground tile; the new map starts with the regions of the open map. Painting is as in steps 2 and 3. The tile kind, the entity and both warps are not editable in the studio: warps and entities are written in the map file, and tile kinds in `project.json` ([maps.md](maps.md)). The Playtest follows an edit: it boots the changed project again and keeps the player where they were if that tile is still open. The validation panel warns of a map that no warp or `warp` step leads to.

### Step 9: a person who talks, a flag and an item

**In the guide.** Add a person who talks and gives an item. No workshop adds an item or places a person, so the guide's button adds a Dew Tonic, two flags and a caretaker beside the route who gives two tonics the first time you talk to them, as one step you can undo. The guide goes on when a person gives an item the project declares and the project declares a flag.

A person is an entity with a `script`: a list of cases. When the player interacts, the first case whose `when` holds runs. A case is a list of steps ([SCRIPTS.md](../SCRIPTS.md)). A name a script changes must be declared: a **flag** is true or false, a **counter** is a whole number, and an **item** is declared with a kind that decides what it does ([RULES.md](../RULES.md), "Items").

**By hand or with an agent.** In `project.json`, add a list of `items` with one tonic, which restores vigor in the bag or in battle, and a list of `flags`:

```jsonc
[
  {
    "id": "dew-tonic",
    "name": "Dew Tonic",
    "kind": "tonic",
    "amount": 20,
    "description": "Cool water in a reed flask. Restores 20 vigor."
  }
]
```

```jsonc
[
  { "id": "met-keeper", "kind": "flag" },
  { "id": "talks", "kind": "counter", "initial": 0 },
  { "id": "field-awake", "kind": "flag" },
  { "id": "trainer-beaten", "kind": "flag" }
]
```

(The last two flags are used in steps 10 and 11.) Then add this entity to the `entities` list of `maps/field.json`, which does not exist yet: add `"entities": [ ... ]` beside `layers` and put the keeper in it. It stands on the grass above the path at column 6, row 7, so the player passes below it and faces it by walking north.

```jsonc
{
  "id": "keeper",
  "kind": "person",
  "x": 6,
  "y": 7,
  "facing": "south",
  "script": [
    {
      "when": { "flag": "met-keeper" },
      "steps": [
        { "do": "face", "entity": "keeper", "facing": "player" },
        { "do": "say", "speaker": "Keeper", "pages": ["Back already? The beacon is at the end of the path."] },
        { "do": "add", "flag": "talks", "amount": 1 }
      ]
    },
    {
      "steps": [
        { "do": "face", "entity": "keeper", "facing": "player" },
        { "do": "say", "speaker": "Keeper", "pages": ["Follow the path to the beacon and stand on it.", "Take this, for the grass."] },
        { "do": "give", "item": "dew-tonic", "count": 2 },
        { "do": "set", "flag": "met-keeper" },
        { "do": "add", "flag": "talks", "amount": 1 }
      ]
    }
  ]
}
```

The first time, `met-keeper` is false, so the second case, which has no `when` and so always holds, runs: two pages, two tonics, the flag set. Every later time the first case runs. The first interaction raises one dialogue of two pages and leaves `met-keeper` true, `talks` at 1 and two `dew-tonic` in the inventory. The second raises the first case's line and leaves `talks` at 2.

```text
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)
```

**In the studio.** The **Dialogue and events** workshop ([story.md](story.md)) edits flags, counters, tasks, events and the scripts of the entities a map already has, as forms for each step and condition, and shows where each name is set and read. It does not place entities: the keeper's tile and kind are written in the map file first. Items have no workshop; they are written in `project.json`. In the Playtest, the Bag in the pause menu lists the tonics and uses one on a party member.

### Step 10: a task that fills the region with colour

**In the guide.** Make a task that fills the region with colour. In Dialogue and events declare a flag, add a task whose condition is that the beacon is lit, give it the steps Set (your flag) and Deed (kind task), and add an event that starts when the flag is true. Then light the beacon in the Playtest. The guide goes on when the Playtest has done the task.

A **task** is a goal tied to a region: when its `when` condition first holds, it is done, once, and its `done` steps run. A `deed` step of kind `task` opens the whole region its place lies in to full exploration. An **event** is a script the project runs when a trigger fires: here, when a flag becomes true.

The condition is that the beacon at column 21, row 4 is lit. The read-only name `beacon:21,4` is true once it is ([SCRIPTS.md](../SCRIPTS.md), "Flags and counters").

**By hand or with an agent.** In `project.json`, add `tasks` and `events`:

```jsonc
[
  {
    "id": "light-the-field",
    "name": "Light the field",
    "region": "Home Field",
    "when": { "flag": "beacon:21,4" },
    "done": [
      { "do": "set", "flag": "field-awake" },
      { "do": "deed", "kind": "task", "place": { "x": 21, "y": 4 }, "radius": 1, "amount": 1 }
    ]
  }
]
```

```jsonc
[
  {
    "id": "field-lit",
    "trigger": { "kind": "flag", "flag": "field-awake" },
    "steps": [
      { "do": "say", "pages": ["The whole field takes on its colours."] }
    ]
  }
]
```

```text
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)
```

Standing on the beacon raises `beacon-lit`, then `task-completed` and `deed-requested`. `light-the-field` is then done, `field-awake` is true, the event says its line, and every tile of the field has exploration 1. A flag trigger fires when the name becomes the value in `is` (true when `is` is left out), so a task can set a flag that starts an event, as here.

**In the studio.** The same workshop lists tasks and events, with the trigger of each event as a form. Use **Playtest** to check: the **Story** section of its Tools panel shows every declared flag and counter with its value and lets you change one, so you can set `field-awake` and see the event run without walking there.

### Step 11: a trainer

**In the guide.** Add a trainer beside the route. No workshop edits a challenger, so the guide's button places a person who battles on sight with your first creature, and declares the flag that records the win, as one step you can undo. The guide goes on when a person has a challenger with a party and a declared flag.

A **challenger** is a person who battles on sight. The `challenger` block on an entity gives how many tiles it sees along its facing, its party, its `skill` (`novice`, `steady` or `keen`: how well it plays), the words said before and after, and the flag that records its defeat. [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) lists the fields and [SCRIPTS.md](../SCRIPTS.md) says what runs. When the player stands in its line of sight it says the first line, and the battle starts after the player closes the box; once beaten it only talks.

**By hand or with an agent.** Add this second entity to the `entities` list of `maps/field.json`. It stands at column 17, row 5, below the path, facing north, so the tile at column 17, row 4 is in its sight and the player meets it on the way to the beacon without it blocking the route.

```jsonc
{
  "id": "angler",
  "kind": "person",
  "x": 17,
  "y": 5,
  "facing": "north",
  "challenger": {
    "sight": 2,
    "party": [{ "species": "wisp", "level": 3 }],
    "skill": "steady",
    "before": "Not so fast. Show me what you carry.",
    "after": "Well fought. The beacon is at the end of the path.",
    "flag": "trainer-beaten"
  }
}
```

```text
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)
```

When the player reaches column 17, row 4, the trainer's first line is said; closing the box raises `battle-requested` and `battle-started` for a `trainer` battle. Winning it says the after line and sets `trainer-beaten`. The beacon is then reached and lights as before.

A battle offers Fight, Switch, Run and Attune; Run and Attune are legal only against wild creatures, and the bag is used as a turn. From above it is a flat screen; in the chase view and first person it is staged on the ground in front of the player. The rules are in [RULES.md](../RULES.md), "Battles", "Capture" and "Items in battle". A player who loses is healed and put back at the rest point, which is the hut's sign once it has been used and the start tile before that.

**In the studio.** Nothing edits a challenger: it is written in the map file. The Dialogue and events workshop reads its flag, so it appears in the table of where a name is set and read. The validation panel counts a challenger's party when it decides whether a species can be met. The Playtest's **Tools** panel has a **Battle** section that starts a wild battle with a species and level you pick, which is the quickest way to try Switch, Attune and the bag.

### Step 12: words in two languages

**In the guide.** Add a second language. No workshop edits the words of another language, so the guide's button lists Spanish and writes strings/es.json with one line for you to finish, as one step you can undo; Save writes the file. The guide goes on when the project lists another language and holds a table of words for it.

All text a player reads can be shown in another language. The project's own text is the default. Each other language has a string table, `strings/<code>.json`, mapping keys to text; a key a table lacks shows the default, so a partial table is fine. The keys say where the text lives ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md), "Text in more than one language").

**By hand or with an agent.** Add this top-level `languages` value to `project.json`:

```jsonc
{ "default": "en", "others": ["es"] }
```

Create `strings/es.json` beside `project.json`. The keys here are a species name, a move name, a region name and one page the keeper says. The keeper's key counts steps from 0, so its `say` is `steps[1]` because `face` is step 0:

```jsonc
{
  "species.fernkin.name": "Helechín",
  "moves.splash.name": "Chapoteo",
  "maps.field.regions[0].name": "Campo de casa",
  "maps.field.entities.keeper.script[0].steps[1].pages[0]": "¿Ya de vuelta? La baliza está al final del sendero."
}
```

```text
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)
```

A key that matches no text is a problem, because a stale translation would never show. With `species.fernkin.nam` in the table instead:

```text
$ node tools/frontier.mjs validate broken
error: strings/es.json#species.fernkin.nam: stale translation: no text in the project has this key
(exit 1)
```

Translation happens when text is about to be shown, never in the simulation, so recordings are the same in every language. The engine's own words (battle menu, pause menu, prompts) have built-in English and Spanish tables, and a string table can supply them for any other language under the interface keys. The font covers printable ASCII and the accented letters and ligatures of Spanish, French, German, Portuguese and Italian; other scripts are not supported ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md) lists what is).

**In the studio.** Open folder reads each listed table and Save writes one back only when it changed; no workshop edits them. Once the project lists more than one language, the Settings drawer has a **Language** list for the game's text ([settings.md](settings.md)). The exported game picks its language from `?lang=es` in the address, then an earlier choice, then the browser's preferred languages, then the project's default ([EXPORT.md](../EXPORT.md)).

### Step 13: set the look

**In the guide.** Set the look. In Regions and reveal give a region a sky, an order or a mist, and change a tuning number so the project has curves of its own. No workshop chooses how detail is drawn between levels, so the guide's button chooses the dither, as one step you can undo. The guide goes on when a region has a look, the curves are the project's own and the detail is chosen.

Everything so far used the default look. A region carries more than a hue, and the whole project can tune the reveal curves ([REVEAL.md](../REVEAL.md), "Region palettes and soft borders", "Tuning"). The Regions and reveal workshop edits them ([regions.md](regions.md)); by hand:

**By hand or with an agent.** Replace the first entry of `regions` in `maps/field.json` with the following. `sky` is the first-person sky while the player stands in the region, from the top of the view to the horizon. `order` is the order the region's colours arrive in as exploration rises: `clockwise` opens the wheel one way from the signature hue instead of both ways. `mist` leans the veil toward a hue, with a strength from 0 to 0.3.

```jsonc
{
  "name": "Home Field",
  "hue": 120,
  "sky": { "top": [0.28, 0.48, 0.82], "horizon": [0.86, 0.9, 0.94] },
  "order": { "mode": "clockwise" },
  "mist": { "hue": 200, "strength": 0.1 }
}
```

Then add a top-level `reveal` to `project.json`. When present it is given whole: the five ramps, the stage starts, the sight cap's offset and, here, `detail`, which chooses how a change of texture detail is drawn between levels: `blend` (the default) mixes them, `dither` picks one per pixel in an ordered pattern for a hard-pixel look. These are the default numbers (`DEFAULT_TUNING` in `src/reveal/reveal.ts`) with `detail` added:

```jsonc
{
  "stages": { "sketch": 0.15, "mono": 0.4, "spectrum": 0.6, "metallic": 0.85 },
  "texels": { "from": 0, "to": 0.4 },
  "mist": { "from": 0, "to": 0.45 },
  "saturation": { "from": 0.3, "to": 0.55 },
  "hue": { "from": 0.6, "to": 0.85 },
  "metallic": { "from": 0.85, "to": 1 },
  "sightCapOffset": 0.001953125,
  "detail": "dither"
}
```

```text
$ node tools/frontier.mjs validate first-route
first-route is a valid project (first-route).
(exit 0)

$ node tools/frontier.mjs render first-route --view firstperson --explore 0.2 --out renders/13-dither.png
wrote renders/13-dither.png (firstperson, 160x100, player at 3.5, 8.5, angle 0, explore 0.2)
(exit 0)
```

A tuning that breaks an invariant of the reveal is refused at boot and by `validate`, naming it. With the `mono` start moved to 0.7, above `spectrum`:

```text
$ node tools/frontier.mjs validate broken
error: reveal: Invariant "stages come in order": the sketch, mono, spectrum and metallic starts must be numbers that rise strictly inside 0 to 1.
(exit 1)
```

What the tuning does not reach is also worth knowing: the Mono stage shows one hue per region (only the veil of mist can lean toward another, as in this step), the sight cap keeps sight alone below the Spectrum stage, and the studio warns when two neighbouring regions' hues are too close to tell apart under common kinds of colour-vision deficiency. Players can turn on **stage marks** and **high contrast** and change the comfort of the chase and first-person views in the Settings drawer ([settings.md](settings.md)); those are the player's choices, not the project's.

**In the studio.** **Regions and reveal** has a form for each region (name, hue, order, mist and, for a map file's region, sky), a control for every tuning number that shows the invariant message as you type, and a scrubber that draws all three views of the open project at one exploration value. It does not choose `detail`; that is written in `project.json`.

## Part three: test and ship

### Step 14: record a walk and replay it

**In the guide.** Record a walk. In the Playtest open Tools, press Record, walk, then press Stop. The studio replays the recording at once. The guide goes on when the replay ends in the digest the recording stores.

A recording is the player's movement and interactions, step by step, with the digest of the game state it ended in. Replaying it runs the simulation again and compares digests, so a recording is a regression test for your story.

**In the studio.** In the Playtest, open **Tools**, press **Record**, walk, press **Stop**, then **Download recording**; the file is named `<project id>-recording.json`. Put it at `games/first-route/recordings/walk.json`. Record restarts the game from its start. The pause menu's changes to the party and the bag are recorded; opening screens and anything done with the tools are not, which is why the tools are off while recording. **Load and replay**, in the same panel, runs a recording file in the open project and says whether it ended in its digest ([playtest.md](playtest.md)).

**By hand or with an agent.** A recording can also be made by driving `record` in `src/sim/replay.ts` from a script. Either way, replay it:

```text
$ node tools/frontier.mjs play first-route walk
replay matches: final digest cb4c4f87d7a2f4b6, stored cb4c4f87d7a2f4b6, 480 steps
checkpoints: b78b13fe486604aa 9750c24a77f17594 219829ae0b403f00 3d1cd33d8f925763
(exit 0)
```

The digest and the step count are those of a recording of 360 steps east and 120 idle; yours differ. A recording that no longer ends in its digest, because you changed the map or the story it walked through, exits 1 with `replay DIFFERS`. Record again. Recordings stay out of the export, and `frontier new` does not copy them to a new game. The repository's own recordings are checked by its gate ([TESTING.md](../TESTING.md)).

### Step 15: package a desktop folder

**In the guide.** Package a desktop folder. Save the project, open Export, press Check, then press Write the desktop folder. The guide goes on when a desktop folder has been written from the saved project.

An export needs a web server. `package` turns it into a folder a player can double-click.

```text
node tools/frontier.mjs package first-route out/first-route-desktop
packaged 8 files into out/first-route-desktop (open game.html)
```

Run `export` first; `package` reads the export, leaves it alone and empties its own output folder, which must be another folder. The result holds `game.html`, the whole game in one file that opens from `file://` offline, `CREDITS.md`, `credits.json`, launchers for macOS, Linux and Windows that open it in an installed browser's app window, a small Node static server and a `README.txt` for the player. It is not an installer or a signed application. [EXPORT.md](../EXPORT.md) says what it is and is not, and how to wrap it in a shell of your own.

Everything shipped must be your own or properly licensed. This project has no art files, so it has no provenance records to keep; a project that draws its own tiles needs a record for every file under `art/` or the export refuses ([ORIGINALITY.md](../ORIGINALITY.md), [art.md](art.md)).

Delete `renders/` and `out/` when you are done with them; both are only output.

## What the tutorial leaves out

Each of these exists and is described where it is owned. The tutorial does not repeat it.

| Feature | Where it is described |
|---|---|
| Heights: walls of any height, ledges, low fences, and the sight they change | [PROJECT_FORMAT.md](../PROJECT_FORMAT.md), "The map file", and [REVEAL.md](../REVEAL.md), "Sight" |
| Drawn tiles, sprites, atlases and their provenance | [art.md](art.md), [PROJECT_FORMAT.md](../PROJECT_FORMAT.md), [ORIGINALITY.md](../ORIGINALITY.md) |
| Growth, learned moves, change of form, party and storage, capture odds, knowledge of species | [RULES.md](../RULES.md), [creatures.md](creatures.md), [moves.md](moves.md) |
| Keys, gamepad and touch interface actions, the view a game starts in, comfort, stage marks, high contrast, reduced motion, sound | [settings.md](settings.md), [playtest.md](playtest.md) |
| The three views, and what each one sees over | [TRIPLE_VIEW.md](../TRIPLE_VIEW.md), [PROJECT_FORMAT.md](../PROJECT_FORMAT.md), "Heights" |
| Choosing a game in the studio, forking one of the games that ship, the public site | [README.md](README.md), [games/README.md](../../games/README.md), [EXPORT.md](../EXPORT.md) |
| Saves, autosave and save slots (the Playtest has them; an export does not) | [playtest.md](playtest.md) |
| The top-down camera, whole-pixel scaling, smoothing between tiles, the metallic stage, sight, deeds | [REVEAL.md](../REVEAL.md), [ARCHITECTURE.md](../ARCHITECTURE.md) |
| Thinned mist and stage marks for colour-blind players, the hue-clash warning | [REVEAL.md](../REVEAL.md), "Reveal without colour vision" |
| Generated worlds and baking a map from a generator | [PROJECT_FORMAT.md](../PROJECT_FORMAT.md), [CLI.md](../CLI.md) |
| The gate, local CI and the pre-push hook | [AGENTS.md](../../AGENTS.md), [TESTING.md](../TESTING.md) |

## Where to go next

- Read the page for each workshop: [playtest.md](playtest.md), [maps.md](maps.md), [regions.md](regions.md), [creatures.md](creatures.md), [moves.md](moves.md), [story.md](story.md), [encounters.md](encounters.md) and [art.md](art.md).
- Read [designing for the reveal](designing-for-the-reveal.md) before you draw anything. The game's look depends on how pictures behave at each stage.
- The games that ship are worked examples of everything here at a larger scale: `games/saltwrack/` is short and hand-written, `games/starter/` long and generated, `games/tickwood/` a showcase of the whole format ([games/README.md](../../games/README.md)).
