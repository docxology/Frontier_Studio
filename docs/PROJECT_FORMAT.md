# Project format

A game made in the studio is a project: a folder with a `project.json` and, later, the maps and art it refers to. The types are in `src/content/project.ts`, and `validateProject()` there is the authority on what is valid. The format is described once, as data, in `src/content/schema.ts`; the validator and [project.schema.json](project.schema.json) (a JSON Schema for editors and agents) are both derived from it. `node tools/schema.mjs` rewrites the schema file and the gate fails when it is stale. `projects/starter/` is the reference project and the worked example; the tests, golden frames and replay also load it, so it is not a template to edit freely. Templates live in `templates/`.

## Version 2, as implemented

```json
{
  "format": 2,
  "id": "starter",
  "name": "Starter Frontier",
  "world": {
    "maps": ["meadow"],
    "start": { "map": "meadow", "x": 10, "y": 18 }
  },
  "tilesets": [
    { "id": "frontier", "kinds": [
      { "key": "grass", "solid": false, "wall": false, "color": [0.36, 0.66, 0.3], "accent": [0.5, 0.78, 0.36] }
    ] }
  ],
  "moves": [{ "id": "nudge", "name": "Nudge", "hue": null, "power": 35 }],
  "species": [
    { "id": "mistling", "name": "Mistling", "hue": null, "stats": { "vigor": 40, "force": 35, "guard": 35, "pace": 50 }, "moves": ["nudge"] }
  ]
}
```

| Field | Rule |
|---|---|
| `format` | The format version. This document describes 2. |
| `id`, `name` | Non-empty strings. |
| `world` | Either generated or authored, never both. A world with a `maps` field is authored; any other is generated. |
| `world.maps` | Authored. One to 255 map names, each unique. The map named `foo` is the file `maps/foo.json` beside `project.json`. |
| `world.start` | Authored. `map` (one of `world.maps`) and the tile `x`, `y` the player begins on. It must lie inside that map and not be blocked. The game begins on that map; the other listed maps are reached through warps (a map file's `warps`, or a script's `warp` step). Each map keeps its own exploration, lit beacons and things. |
| `world.generator` | Generated. A name from the registry in `src/world/generators/`: `sample` (meadows and roads) or `cave` (tunnels in rock). Any other name is rejected and the valid names are listed. |
| `world.seed` | Generated. An integer. The same seed always gives the same world. |
| `world.width`, `world.height` | Generated. Integers from 16 to 255. |
| `world.regions` | Generated. One to 255 regions, each with a name and a signature hue in degrees from 0 up to, not including, 360. Each may also carry an optional `order` (`mode` of `both`, `clockwise`, `counter` or `bands`, with `bands` a list of `{ from, to }` hue arcs only for `bands`) and `mist` (`{ hue, strength }`, strength 0 to 0.3); see [REVEAL.md](REVEAL.md). |
| `tilesets[]` | `id` (lowercase letters, digits and hyphens, unique) and `kinds`: one to 254 tile kinds. A kind's id is its position in the list. Generated worlds always use the built-in kinds, which `src/world/tiles.ts` exports. |
| `tilesets[].kinds[]` | `key` (unique within the tileset; the renderer picks a texture by it, and the keys `tree`, `water`, `beacon` and `tallgrass` have their own), `solid` (blocks walking), `wall` (stands up in first person and blocks sight), and `color` and `accent`, each three numbers from 0 to 1. Every tileset needs a kind that is both solid and a wall: the first such kind is what lies beyond the edge of the map. Optional `roofed: true` puts a roof over the kind: first person draws a ceiling (the kind's own picture, darker, through the reveal) above it instead of sky, which is how an interior is made. |
| `tilesets[].atlas` | Optional drawn art. `file` is a `.png` under the project's `art/` folder; `size` the pixels per cell side (tiles are 16); `cells` the named cells by `col` and `row` in the image; `kinds` which cell draws which kind (`key`, `cell`, optional `face`, the standing wall face in first person, and optional `edges`). With `edges`, a tile touching a different kind on some sides draws `cell-` plus those sides in the order n, e, s, w (`path-ne`); an undrawn variant falls back to `cell`. Without an atlas, or when the caller supplies no image, the procedural textures are drawn. The image is decoded by the caller and passed in as `bootProject(project, { maps, atlases: { 'file.png': { width, height, data } } })`; the page does this once for every boot with `setPageAtlases`, tests and tools through `tests/support/project.ts`. Every file under `art/` needs a record in `art/PROVENANCE.json`; `tools/draw-tiles.mjs` redraws the starter's. |
| `tilesets[].kinds[].tall` | Optional, default false. A kind that stands taller than its tile (a tree). From above, its upper half is drawn over any figure whose feet are above the tile's middle: a person behind it is hidden by its top, and one in front of it covers its trunk. |
| `tilesets[].atlas.sprites[]` | Optional figures: `id`, and for each of `south`, `north`, `east` a list of one to eight cell names (the walk frames, in order), and for `west` either its own list or `mirrorWest: true` to flip the east cells. A figure is a 16-pixel cell with see-through background, its feet on the bottom row, drawn so its middle is its position. It goes through the reveal with the exploration of the tile it stands on. |
| `player.sprite` | Optional. The id of a figure in the start map's atlas that draws the player, with the walk frame set by the distance walked (`player.walk` in the game state, one frame per half tile). Absent, or with no atlas image supplied, the player is the dot and entities are markers. An entity names its figure with `sprite` in the map file. |
| `moves[]` | `id` (lowercase letters, digits and hyphens, unique), `name`, `hue` (a hue or `null`), `power` (0 to 250). Optional: `accuracy` (1 to 100, default 100), `category` (`strike`, `surge` or `support`, default `strike`), `uses` (1 to 99, default 20) and `effects` (up to four; default none), each `{ kind, amount, stat?, target? }` with `kind` one of `raise`, `lower`, `mend`, `recoil`. What each means is in [RULES.md](RULES.md). Adding them needs no migration. |
| `species[]` | `id`, `name`, `hue` (a hue, or `null` for achromatic), four stats from 1 to 255, and at least one move id that exists (the moves it starts with). Optional: `learnset` (up to 32 `{ level, move }` pairs, level 2 to 50, move an existing id; default none) and `yield` (1 to 255, default 40). See [RULES.md](RULES.md). |
| `encounters[]` | Optional. One table per zone id painted on a map's `encounters` layer: `zone` (1 to 255, unique), `chance` (0 to 1, rolled once per tile entered), and `entries` of `species` (an id that exists), `weight` (1 to 1000) and `level` as `{ min, max }` within 1 to 50. The rolls are seeded, so the same path gives the same meetings. |
| `start` | Optional. `party`: up to six `{ species, level }` entries (a species id that exists, a level from 1 to 50); the player begins carrying them, and their species start out captured. Absent means no creatures. See [RULES.md](RULES.md). |
| `reveal` | Optional. The reveal curves as one object, given whole when given: `stages` (`sketch`, `mono`, `spectrum`, `metallic`), the ramps `texels`, `mist`, `saturation`, `hue` and `metallic` (each `{ "from", "to" }`), and `sightCapOffset`; every number from 0 to 1. Absent means the defaults. A tuning that breaks an invariant of [REVEAL.md](REVEAL.md) is refused at boot, naming it, under the path `reveal`. Adding it needs no format change or migration. |

Validation reports every problem with its path, such as `species[0].moves[0]`. A project with any problem does not boot.

A generated world is still a complete world in version 2: `{ "generator": "sample", "seed": 20261124, "width": 60, "height": 36, "regions": [...] }` with `"tilesets": []`. The built-in kinds are what the picture is made from, so nothing else is needed. `tools/bake-map.mjs` turns a generated world into a map file.

## The map file

One authored map, plain JSON, at `projects/<id>/maps/<name>.json`. The types, the validation and the run-length coding are in `src/content/map.ts`; `tools/bake-map.mjs` writes one from a generator.

```json
{
  "format": 1,
  "name": "meadow",
  "width": 60,
  "height": 36,
  "tileset": "frontier",
  "generated": { "generator": "sample", "seed": 20261124 },
  "regions": [{ "name": "Fernreach", "hue": 128 }, { "name": "Tarnwater", "hue": 208 }, { "name": "Emberlow", "hue": 24 }],
  "layers": {
    "ground": ["0x60", "0 3x14 6x3 0 6x3 3x13 6x3 3x10 6 2 0x10"],
    "objects": ["4x60", "4 255x52 4x7"],
    "collision": ["0x60", "0x60"],
    "regions": ["0x20 1x20 2x20", "0x20 1x20 2x20"],
    "encounters": ["0x60", "0x60"]
  }
}
```

(The example shows two rows of each layer; a real file has `height` rows in every layer.)

| Field | Rule |
|---|---|
| `format` | The map file version, 1. It is separate from the project's. |
| `name` | Lowercase letters, digits and hyphens. It matches the file name and the name in `world.maps`. |
| `width`, `height` | Integers from 16 to 255. |
| `tileset` | The `id` of a tileset in the project. |
| `generated` | Optional. The generator and seed the map was baked from, so it can be baked again. |
| `regions` | One to 255 regions, each with a name and a hue as in the project, and an optional `sky`: `{ "top": [r, g, b], "horizon": [r, g, b] }`, colours from 0 to 1, the sky first person shows while the player stands in that region (absent means the default blue gradient). The `regions` layer indexes this list. |
| `layers` | All five layers, each with exactly `height` rows and no others. |
| `entities` | Optional, so older map files stay valid. The things standing on the map; see below. |
| `warps` | Optional. The tiles that lead to other maps; see below. |
| `heights` | Optional, so older map files stay valid. `{ "walls": rows, "ground": rows }`, either part optional, each with exactly `height` rows of runs like a layer. `walls` is how tall a wall stands, in quarter tiles from 0 to 40 (`0` follows the tile kind: a wall kind is one tile tall, anything else has no wall); a low fence is a blocked cell of `2`, a tall tree a wall cell of `8`. `ground` is the ground level in steps of half a tile, 0 to 8. The eye is half a tile above the ground: a tile whose top is higher stops the view, a lower one is seen over (and drawn as a strip in first person). A step to a higher level cannot be walked; a step down of up to two levels can, a longer one is a cliff. Height never makes a tile blocked: use `collision` or a solid kind. Rules in `src/world/heights.ts`. |

Each layer is a list of rows, top row first, and a row is a string of runs separated by spaces. A run `7` is one cell with the value 7; `7x12` is twelve cells with the value 7. A row must cover exactly `width` cells. Runs keep files small, and with one row to a line a changed tile is a changed line in a diff.

| Layer | Values |
|---|---|
| `ground` | A tile kind id of the map's tileset: what the ground is. |
| `objects` | A tile kind id for something standing on the ground (a tree, a rock, a beacon), or `255` for nothing. An object hides the ground under it, in both views. |
| `collision` | `0`: the tile kind decides whether the cell blocks walking. `1`: blocked. `2`: open, whatever the kind says. Sight is decided by the kind alone. |
| `regions` | A region id: an index into the map's `regions`. |
| `encounters` | An encounter zone id from 0 to 255, `0` for none. Zones get meaning with encounter tables (W-06). |

Each entity in `entities` is an object: `id` (lowercase, unique in the map), `kind` (`sign`, `person`, `item`, `creature`, `door` or a lowercase name of your own), the tile `x`, `y`, and optionally `facing` (`north`, `east`, `south` or `west`; south when absent), `blocks` (true or false; every kind blocks except `item`), `sprite` (the picture's name; the kind's name when absent) and `interact` (`{ "text": "..." }`). Only an entity with an `interact` can be interacted with: the player faces it, within 1.5 tiles and about half a tile off the facing line, and presses the interact key (F), which raises an `entity-interacted` event; the Playtest opens the dialogue box with a sign's text. Both views decide this the same way, in `src/sim/interact.ts`. `tools/bake-map.mjs` carries the `entities` of an existing map file into the file it writes.

Each warp in `warps` is `{ "x": 21, "y": 5, "to": { "map": "hut", "x": 7, "y": 9, "facing": "north" } }`: walking onto the tile (x, y) takes the player to the middle of the tile (`to.x`, `to.y`) of the map `to.map`, which the project lists, facing `to.facing` (the facing is kept when it is absent). Only walking onto the tile sets a warp off: a player placed on it, on arrival or by a script, stays, and a warp's target may itself be a warp's tile. A tile has at most one warp. Validation (`src/content/warps.ts`, `src/content/warp-targets.ts`) reports, with a path into the map file, a target map the project does not list, a target tile outside that map or blocked, and a warp on a tile the player cannot walk onto. A warp to the same map is allowed. A map no warp or `warp` step leads to is a warning in the studio. The game raises `map-left` and then `map-entered` (which carries the region of the arrival tile, so its music begins). `tools/bake-map.mjs` also carries `warps` and the objects an author placed by hand over a baked map.

`validateProject(project, generators, maps)` checks every listed map file when the files are supplied, and reports problems with a path into the file, such as `maps/meadow.json#layers.ground[3]`. A listed map with no file, a file whose `name` differs, a tileset the project lacks, and a start tile outside the map or blocked are all reported. Headless code cannot read files, so whoever boots a project reads the map files and passes them in: `bootProject(project, { maps: { meadow: parsedFile } })`. The page fetches them (`mapNames(project)` lists which); tests and tools read them from disk through `tests/support/project.ts`.

To make a map file from a generator, run `tools/bake-map.mjs`; its header shows the flags. The starter's `meadow` is the `sample` generator at seed 20261124, 60 by 36, baked that way, and a test checks that the file equals the generated world tile for tile.

A recording made in an authored project stores the start map's name (`map`) where a generated project's stores its `seed`. A recording that carries only a seed (made before authored worlds) still replays in an authored project: its digest is the check.

## Text in more than one language

Player-visible game text lives in the project: species, move, task and region names, the pages a `say` step speaks (and its `speaker`), and a sign's text. An optional top-level `languages` lists the languages the game can be shown in; the text written in the project itself is the default language.

```json
"languages": { "default": "en", "others": ["es"] }
```

Each other language has a string table, `projects/<id>/strings/<code>.json`: an object of keys to text. A key says where the text lives, so authors invent no ids. A table overrides by key, and a key it lacks (or leaves empty) shows the default text.

| Key | Text |
|---|---|
| `species.<id>.name`, `moves.<id>.name`, `tasks.<id>.name` | The name. |
| `events.<id>.steps[<n>].pages[<m>]` and `.speaker` | A `say` step of an event. |
| `tasks.<id>.done[<n>].pages[<m>]` and `.speaker` | A `say` step of a task's `done`. |
| `maps.<map>.regions[<i>].name` | A region of a map file (`world.regions[<i>].name` for a generated world). |
| `maps.<map>.entities.<id>.text` | What an entity says when it has `interact` and no script. |
| `maps.<map>.entities.<id>.script[<c>].steps[<n>].pages[<m>]` and `.speaker` | A `say` step of case `c` of an entity's script. |

`stringKeys(project, maps)` in `src/content/strings.ts` lists every key with its default text. Item names and descriptions have keys (`items.<id>.name`, `items.<id>.description`), and so do a challenger's two lines (`maps.<map>.entities.<id>.challenger.before` and `.after`).

**What is checked.** A key in a table that matches no text is a *problem* (a stale translation): `bootProject(stored, { maps, strings })` refuses it with the path `strings/es.json#<key>`, as do a listed language with no table, a table for a language the project does not list or for its default, and a value that is not text. The gate checks every project folder with a `strings/` folder. A key a table lacks is *not* a problem: the project stays valid and shows the default text. `missingStrings(project, maps, tables)` returns what each language lacks, for a tool to show as a warning. The caller supplies the tables, as with map files: `tools/project.mjs` reads `strings/` beside `project.json`, the page fetches `./projects/starter/strings/<code>.json` (the player `./strings/<code>.json`).

**Where translation happens.** When text is about to be shown, never in the simulation, so recordings and digests are the same in every language. A `dialogue-requested` event carries the default text and an optional `key` (the step's key, or the sign's text key) so the presentation can translate it. The engine's own words (pause menu, party and index screens, the prompt's verbs, the "Something stirs in the grass" line) are built-in tables in `src/ui/strings.ts`, English and Spanish; a language with no table shows English. The player's choice is the `language` setting (null: the project's default), chosen in the settings panel's *Language* list, or `__frontier.language('es')` for one session. The exported player starts in `?lang=es` when the address says so, else in a choice stored from an earlier visit, else in the first of the browser's preferred languages the project has (`es-MX` matches `es`), else in the project's default (`src/player/language.ts`).

**Characters.** The font (`src/render/font.ts`, recorded in `assets/fonts/frontier-5x8.json`) covers printable ASCII and the accented Latin letters of Spanish, French, German and Portuguese: `á é í ó ú ñ ü à è ì ò ù â ê î ô û ä ö ë ï ç ã õ ß`, the same capitals, `¿ ¡ « » ’ “ ” — … °`. A lowercase accent sits in rows 0 and 1 above the letter. A capital has no room above its top row in the eight-row cell, so an accented capital is merged: the letter is squeezed into rows 1 to 5 (one of its middle rows is dropped) and the accent is one row of ink in row 0; a cedilla hangs in rows 6 and 7. Text is composed (NFC) before it is drawn, so a letter followed by a combining accent that makes a letter above is drawn as that letter.

**Not supported:** non-Latin scripts (Cyrillic, Greek, Arabic, Hebrew, CJK, Devanagari and the rest), right-to-left text, combining marks that make no letter the font has, ligatures such as `æ` and `œ`, and characters outside the Basic Multilingual Plane (emoji). A character the font lacks is drawn as a hollow box and reported once (`missingGlyphs()` in `src/render/text.ts`; the Playtest logs it to the console); tests ask for the old throwing behaviour with `strict: true`. The studio's own interface (its workshops, buttons and settings panel) stays in English, and the Playtest's region line in the inspector panel is not translated. Open folder reads each listed `strings/<code>.json` into the store, and Save writes a table back only when it differs from what was opened.

## Templates and new projects

`templates/blank/` is the smallest valid version-2 project with an authored map: a 24 by 16 field walled in by trees, a path along its middle row leading to a beacon, one region, the built-in tileset, one achromatic species (`wisp`) and one move. Its map `maps/field.json` is written by hand as run-length rows (the layers are mostly uniform, so each row is one or two runs); `node tools/bake-map.mjs` makes a larger map from a generator when you want one instead.

```
node tools/new-project.mjs <template> <id> [--name "Name"] [--out projects/]
npm run new -- blank my-game --name "My Game"
```

`<template>` is a folder under `templates/` or `starter`, which copies `projects/starter/` (recordings are left behind, since they belong to the original). The id is lowercase letters, digits and hyphens. The tool sets `id` and `name`, validates the result with its map files, and writes `projects/<id>/` only when it is valid; it refuses an existing target, an unknown template or an invalid id, lists every problem and exits non-zero. `node tools/check.mjs` validates every folder under `templates/`.

## Migrations

`src/content/migrate.ts` holds a chain of steps, each taking a project from version n to n + 1. `bootProject` runs `migrate()` before validation, so an older project opens as the current version; the stored value is copied, never changed. A project from a newer format than the build knows is refused with a message saying so. Any change to the format adds a step and raises `PROJECT_FORMAT`.

- **1 to 2.** A version-1 world is a generated one and stays exactly that: the generator, seed, size and regions are untouched. The project gains `"tilesets": []`.

## Where it is going

The format grows by issue, each with a migration from the version before (X-01):

- Regions with palettes and reveal tuning (W-02, R-01).
- Encounter tables, people, signs, warps, events and flags (W-06 to W-08, C-09).
- Tileset art and sprites with provenance records (T-01, X-05).
- Saved games, kept apart from projects (X-03).

Two rules will not change. A project is plain data that can be read, compared and written by hand or by an agent. And a project never contains code.
