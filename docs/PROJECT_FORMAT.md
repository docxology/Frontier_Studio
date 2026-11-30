# Project format

This document describes the files a game is made of: `project.json`, the map files under `maps/`, the string tables under `strings/`, and the art under `art/`. It lists every field, its range and its default, so that a person or an agent can write a project by hand.

It does not describe what the fields do while the game runs. The meaning of the numbers is in [RULES.md](RULES.md), the story fields (`flags`, `tasks`, `events` and an entity's `script`) are in [SCRIPTS.md](SCRIPTS.md), the reveal curves are in [REVEAL.md](REVEAL.md), and the screens that edit all of this are in the [handbook](handbook/README.md). Exporting a game is in [EXPORT.md](EXPORT.md), and the command line is in [CLI.md](CLI.md).

## Where the format is defined

- `src/content/schema.ts` describes the project as data. The validator in `src/content/project.ts` and [project.schema.json](project.schema.json), a JSON Schema for editors and agents, are both derived from it. `node tools/schema.mjs` rewrites the schema file, and the gate fails when it is stale (`node tools/schema.mjs --check`).
- `validateProject()` in `src/content/project.ts` is the authority on what is valid. It reports every problem with a path such as `species[0].moves[0]`, and a project with any problem does not boot.
- `src/content/map.ts` holds the map file: its types, its validation and its run-length coding. `src/content/warps.ts` and `src/content/warp-targets.ts` check warps, and `src/content/challenger.ts` checks challengers.
- `src/content/strings.ts` lists and checks the string tables. `src/content/migrate.ts` upgrades older projects.
- The JSON Schema covers `project.json` only. A map file's shape is checked by `validateMap()`.
- A project lives in a game folder, `games/<id>/` ([games/README.md](../games/README.md)): `project.json` beside its `maps/`, `art/`, `strings/` and `recordings/`. `games/starter/` is the reference game and the worked example; the other games beside it are listed in that README. The tests, the golden frames and the replay also load the starter, so it is not a skeleton to edit freely. Skeletons live in `templates/`, and any game can be forked.

## A project

A project is a folder:

```
project.json        the project
maps/<name>.json    one file for each name in world.maps
art/<file>.png      the atlases that tilesets name, with art/PROVENANCE.json
strings/<code>.json one string table for each language in languages.others
recordings/         recordings made in the project (not part of an export)
```

A small project with an authored map (the map file `maps/meadow.json` is described under [The map file](#the-map-file); the tileset needs a solid wall kind, here `tree`):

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
      { "key": "grass", "solid": false, "wall": false, "color": [0.36, 0.66, 0.3], "accent": [0.5, 0.78, 0.36] },
      { "key": "tree", "solid": true, "wall": true, "color": [0.14, 0.4, 0.2], "accent": [0.42, 0.28, 0.16] }
    ] }
  ],
  "moves": [{ "id": "nudge", "name": "Nudge", "hue": null, "power": 35 }],
  "species": [
    { "id": "mistling", "name": "Mistling", "hue": null, "stats": { "vigor": 40, "force": 35, "guard": 35, "pace": 50 }, "moves": ["nudge"] }
  ]
}
```

An id is a lowercase letter followed by lowercase letters, digits and hyphens (`^[a-z][a-z0-9-]*$`). A hue is a number of degrees from 0 up to, not including, 360. A colour is three numbers from 0 to 1 (red, green, blue).

### Top-level fields

| Field | Rule |
|---|---|
| `format` | Required. The format version, 2. See [Migrations](#migrations). |
| `id`, `name` | Required. Non-empty strings. `id` is stored in the project's recordings, and the seed of its encounter rolls comes from it. |
| `world` | Required. Authored or generated, never both. See [The world](#the-world). |
| `tilesets` | Required, may be empty. See [Tilesets](#tilesets). |
| `player` | Optional. See [Tilesets](#tilesets). |
| `moves`, `species` | Required, may be empty. See [Moves](#moves) and [Species](#species). |
| `items` | Optional. See [Items](#items). |
| `encounters` | Optional. See [Encounters](#encounters). |
| `start` | Optional. See [Starting party](#starting-party). |
| `reveal` | Optional. See [Reveal tuning](#reveal-tuning). |
| `presentation` | Optional. See [Presentation](#presentation). |
| `rules` | Optional. See [Rules](#rules). |
| `difficulties` | Optional. See [Difficulty presets](#difficulty-presets). |
| `flags`, `tasks`, `events` | Optional. Declared in [SCRIPTS.md](SCRIPTS.md). A task, an event and a `deed` step may each name the map they speak of, and a beacon name may say its map (`beacon:<x>,<y>@<map>`): [SCRIPTS.md](SCRIPTS.md#which-map-a-script-speaks-of). |
| `languages` | Optional. See [Text in more than one language](#text-in-more-than-one-language). |

### The world

A world with a `maps` field is authored; any other world is generated. A world that has fields of both kinds is refused, naming each stray field.

| Field | Rule |
|---|---|
| `world.maps` | Authored. One to 255 map names, each unique. The map named `foo` is the file `maps/foo.json` beside `project.json`. |
| `world.start` | Authored. `map` (one of `world.maps`), and the tile `x` and `y` (each 0 to 254) the player begins on. The tile must lie inside that map and not be blocked. The game begins on that map. The other listed maps are reached through warps (a map file's `warps`) or a script's `warp` step. Each map keeps its own exploration, lit beacons and things. |
| `world.generator` | Generated. A name from the registry in `src/world/generators/`: `sample` (meadows and roads), `cave` (tunnels in rock), `islands` (one island for each region in open sea, joined by causeways) or `town` (a walled town with a high street, a cross street through each region and houses between). Any other name is rejected and the valid names are listed. The last three each make a connected world: the start is on open ground and each region holds exactly one beacon that can be walked to from it. A map too small for its regions (a region needs 4 tiles of width in a cave, 5 in a town, and a space 5 tiles wide and high in the islands) is refused with a sentence. |
| `world.seed` | Generated. An integer. The same seed always gives the same world. |
| `world.width`, `world.height` | Generated. Integers from 16 to 255. |
| `world.regions` | Generated. One to 255 regions: `name`, `hue`, and the optional `order`, `mist` and `music` described under [Regions](#regions). |

A generated world is a complete world: `{ "generator": "sample", "seed": 20261124, "width": 60, "height": 36, "regions": [...] }` with `"tilesets": []`. The built-in tile kinds, exported by `src/world/tiles.ts`, are what the picture is made from, so nothing else is needed. A generated world has one map, no entities, no warps and no heights. `tools/bake-map.mjs` turns a generated world into a map file, so it can be edited by hand.

#### Regions

A region is a name and a signature hue, with optional fields that shape how the reveal looks there and what plays there. `src/core/palette.ts` validates `order` and `mist` and `src/core/music.ts` validates `music`; [REVEAL.md](REVEAL.md#region-palettes-and-soft-borders) says what the first two do. They are the same in a generated world's `world.regions` and in a map file's `regions`.

| Field | Rule |
|---|---|
| `order` | `mode` is `both` (the default behaviour), `clockwise`, `counter` or `bands`. With `bands`, `bands` is required: 1 to 12 arcs `{ "from", "to" }`, each a hue, with `from` different from `to`. With any other mode `bands` is refused. |
| `mist` | `{ "hue", "strength" }`: a tint for the region's mist, `strength` from 0 to 0.3. |
| `music` | Optional. The music the region plays; see [Music for a region](#music-for-a-region). Absent means the engine's own tune for the region's place in the list. |

#### Music for a region

A region's `music` is a loop of a few voices of notes, written in the notation the engine's own score uses (`src/audio/score.ts`). It is presentation: nothing in the simulation, a recording or a saved game reads it, and it does not change the format number.

```json
"music": {
  "tempo": 84, "beats": 12, "scale": "F lydian",
  "voices": [
    { "name": "bass", "wave": "triangle", "volume": 0.45, "sequence": [["F2", 3], ["C3", 3], ["G2", 3], ["C3", 3]] },
    { "name": "tick", "wave": "noise", "volume": 0.1, "notes": [{ "at": 1, "length": 0.1 }, { "at": 7, "length": 0.1 }] }
  ]
}
```

| Field | Rule |
|---|---|
| `tempo` | Beats per minute, 30 to 300. |
| `beats` | The length of one pass, above 0 and at most 256. Every time in the music is in beats. |
| `loopStart` | Optional, default 0. The beat the music returns to at the end; what comes before it is an intro, heard once. |
| `scale` | Optional. A root (`A` to `G`, with `#` or `b`) and a scale name: `major`, `minor`, `dorian`, `phrygian`, `lydian`, `mixolydian`, `harmonic-minor`, `pentatonic` or `minor-pentatonic`. When given, every pitched note must be one of its notes; a note outside it is a problem naming the note. The engine plays what is written and never reads the scale. |
| `voices` | One to 8 voices. Their order is the order they join as the player explores: the first is the foundation and always plays, and the rest follow the reveal exactly as the built-in tunes do ([REVEAL.md](REVEAL.md#sound)). |

A voice has a unique `name`, a `wave` (`square`, `triangle`, `saw` or `noise`), a `volume` from 0 to 1 and an optional `envelope` `{ "attack", "decay", "sustain", "release" }` (attack at least 0.002 s, release at least 0.005 s, sustain 0 to 1; left out, `DEFAULT_ENVELOPE` of `src/core/music.ts`). Its notes are given one of two ways, never both. `notes` is a list of `{ "at", "length", "pitch", "volume" }` in beats, with `volume` (0 to 1, a multiplier) optional and `pitch` a note name (`C4`, `F#3`, `Eb2`; A4 is 440 Hz) or a number of hertz, left out for a `noise` voice. `sequence` is a list of `[pitch, length]` pairs laid one after the other from `start` (default 0); a pitch of `null` is a rest. A noise voice takes `notes` only. No note may run past `beats` or cross `loopStart`, and a voice has at most 512 notes.

Entering the region plays its music with the same cross-fade as the built-in tunes, and entering another region of the same map or another map fades to that region's music. A region with no `music` plays what it played before the field existed. The Sound workshop ([handbook/sound.md](handbook/sound.md)) plays it at any exploration value and edits it as data, writing each edit only after `musicProblems` accepts it. `regionMusicProblems(region, path)` returns every problem with a path such as `maps/hollow.json#regions[0].music.voices[1].notes[2].pitch`; `bootProject` and `validateMap` report them, and `docs/project.schema.json` carries the shape for a generated world's regions.

### Tilesets

`tilesets[]` has an `id` (unique) and `kinds`: one to 254 tile kinds. A kind's number is its position in the list.

| Field of a kind | Rule |
|---|---|
| `key` | An id, unique within the tileset. The renderer picks a texture by it, and the keys `tree`, `water`, `beacon` and `tallgrass` have their own. |
| `solid` | Blocks walking. |
| `wall` | Stands up in the ground views (first person and chase) and blocks sight. |
| `color`, `accent` | Colours. |
| `roofed` | Optional. A roof stands over the kind: the ground views (first person and chase) draw a ceiling above it (the kind's own picture, darker, through the reveal) instead of sky. This is how an interior is made. |
| `tall` | Optional, default false. The kind stands taller than its tile, as a tree does. From above, its upper half is drawn over any figure whose feet are above the tile's middle: a person behind it is hidden by its top, and one in front of it covers its trunk. |

Every tileset needs a kind that is both solid and a wall: the first such kind is what lies beyond the edge of the map.

A tileset may carry drawn art in `atlas`. Without it, or when the caller supplies no image, the procedural textures are drawn.

| Field of `atlas` | Rule |
|---|---|
| `file` | The name of a `.png` under the project's `art/` folder. |
| `size` | Pixels per cell side, 4 to 256. Tiles are 16. |
| `cells[]` | The named cells: `name` (an id, unique), and `col` and `row` in the image, counted from 0. A cell outside the image is refused when the art is bound. |
| `kinds[]` | Which cell draws which tile kind: `key`, `cell`, and optionally `face` (the cell for the standing wall face in the ground views) and `edges`. With `edges: true`, a tile touching a different kind on some sides draws the cell named `cell-` plus those sides in the order n, e, s, w (`path-ne`). An undrawn variant falls back to `cell`. |
| `sprites[]` | Optional figures, below. |

A figure has an `id`, and a list of one to eight cell names for each of `south`, `north` and `east`: the walk frames, in order. For `west` it has either its own list or `mirrorWest: true`, which flips the east cells. It has exactly one of the two; binding the art refuses both and neither. A figure is a 16-pixel cell with a see-through background and its feet on the bottom row, drawn so that its middle is its position. The top-down view draws figures, through the reveal with the exploration of the tile they stand on. The walk frame advances once per half tile walked (`player.walk` in the game state is the distance).

The image is decoded by the caller and passed in: `bootProject(project, { maps, atlases: { 'file.png': { width, height, data } } })`. The page does this once for every boot with `setPageAtlases`, and tests and tools do it through `tests/support/project.ts`. Every map gets the art of its own tileset. Every file under `art/` needs a record in `art/PROVENANCE.json`; `games/starter/build/draw-tiles.mjs` redraws the starter's art.

`player` is optional: `{ "sprite": id }` names the figure that draws the player. It must exist in every atlas that is bound for a map. Absent, or with no atlas image supplied, the player is a dot and entities are markers. An entity names its figure with `sprite` in the map file.

### Moves

`moves[]`: `id` (unique), `name`, `hue` (a hue or `null`), `power` (0 to 250). Optional:

| Field | Rule |
|---|---|
| `accuracy` | 1 to 100. Default 100. |
| `category` | `strike`, `surge` or `support`. Default `strike`. |
| `uses` | 1 to 99. Default 20. |
| `effects` | Up to four, default none. Each is `{ kind, amount, stat?, target? }`: `kind` is `raise`, `lower`, `mend` or `recoil`, `amount` is 1 to 100, `stat` is `force`, `guard` or `pace`, and `target` is `self` or `foe`. A `raise` or `lower` needs a `stat`, which the schema cannot say but `validateProject` reports. |

What each means is in [RULES.md](RULES.md#moves).

### Species

`species[]`: `id` (unique), `name`, `hue` (a hue, or `null` for an achromatic species), `stats` (`vigor`, `force`, `guard` and `pace`, each 1 to 255), and `moves`: at least one existing move id, the moves it starts with. Optional:

| Field | Rule |
|---|---|
| `learnset` | Up to 32 `{ level, move }` pairs, `level` 2 to 50 and `move` an existing id. Default none. |
| `yield` | 1 to 255. Default 40. |
| `sprite` | The id of a sprite of any tileset's atlas (`tilesets[].atlas.sprites`, see [Tilesets](#tilesets)); a project that names one no atlas describes is invalid. Its `south` cells draw the species from the front (a foe in a battle, the index, a row of the party list) and its `north` cells from the back (the player's own creature in a battle), one cell for each frame. Absent means a placeholder shape generated from the species' id. It is presentation, as a tile's art is: nothing in the simulation, a recording or a save reads it, so it needs no format number. A sprite is cut from an atlas image that the game loads, so a species is drawn with it only once the image is. [DECISIONS.md](DECISIONS.md), "A species' sprite is an atlas sprite", says why it is a sprite of an atlas rather than a file of its own. |
| `becomes` | `{ species, level?, attunement: { stage, share } }`: `species` is an existing id, `level` is 2 to 50, `stage` is `sketch`, `mono`, `spectrum` or `metallic`, and `share` is 0.01 to 1. A species may not become itself, the chain of forms may not loop, and an achromatic species may not have one. |

What these do is in [RULES.md](RULES.md).

### Items

`items[]`: `id` (unique), `name`, `kind` (`tonic`, `whetstone`, `key` or `lens-filter`), and optionally `description`, `amount` (1 to 999) and `stat` (`force`, `guard` or `pace`). Which kinds need or forbid `amount` and `stat`, and their narrower ranges, are checked by `checkItems` and listed in [RULES.md](RULES.md#items).

When a project declares any items, every `give`, `take` and `item:<id>` condition in its scripts must name a declared one. A project that declares none accepts any id.

### Encounters

`encounters[]` holds one table for each zone id painted on a map's `encounters` layer. The tables are shared by all maps.

| Field | Rule |
|---|---|
| `zone` | 1 to 255. A zone has one table. |
| `chance` | 0 to 1, rolled once for each tile entered in the zone. |
| `entries[]` | At least one: `species` (an existing id), `weight` (1 to 1000) and `level` as `{ min, max }` within 1 to 50, `min` at most `max`. |

The rolls are seeded from the project id and carried in saves, so the same path gives the same meetings. See [RULES.md](RULES.md#meeting-creatures).

### Starting party

`start`: `{ "party": [{ "species", "level" }] }`, up to six entries in order, with a species id that exists and a level from 1 to 50. The player begins carrying them, and their species start out captured. Without `start`, the player begins with no creatures.

### Reveal tuning

`reveal` gives the curves of [REVEAL.md](REVEAL.md#tuning) as one object, and it is given whole when given:

| Field | Rule |
|---|---|
| `stages` | `sketch`, `mono`, `spectrum` and `metallic`: the exploration value at which each stage starts. |
| `texels`, `mist`, `saturation`, `hue`, `metallic` | Each a ramp `{ "from", "to" }`. |
| `sightCapOffset` | How far below the Spectrum start the sight cap sits. |
| `detail` | Optional: `blend` (the default) or `dither`. How a change of detail is drawn, either mixed or as an ordered dither (`src/reveal/detail.ts`). |

Every number is from 0 to 1. Absent means the defaults. A tuning that breaks an invariant of [REVEAL.md](REVEAL.md) is refused at boot with a sentence that names it, under the path `reveal`.

### Presentation

`presentation` is how a game looks around its world. It is optional, so is each part of it, and a game that sets none of it draws as the engine always has: no migration, the format number is the same.

| Field | Rule |
|---|---|
| `frames` | Optional. The frame each view draws at, in pixels, by the view's name: `{ "chase": { "width": 288, "height": 180 } }`. A width is a whole number from 160 to 640 and a height from 100 to 400. A view the object does not name keeps the size it is registered with (240 by 160 from above, 320 by 200 for the other two). The names are those of the registered views (`topdown`, `chase`, `firstperson` and any a program adds, [COMPOSING.md](COMPOSING.md)); the boot refuses any other, naming the views there are. |
| `palette` | Optional: `panel`, `ink` and `accent`, each three numbers from 0 to 1 (red, green, blue). The panel is the fill of the dialogue box, the menus and the hints; the ink is their writing; the accent is their edge and a menu's title. The dimmed writing and the cursor bar are mixed from the three. Interface colours are not passed through the reveal. |
| `startView` | Optional. The view a new game begins in, by name. A view chosen by the player (`?view=` in the exported player, the Settings screen) wins. |

The frame sizes and the palette are read by the exported player and by the Playtest. A palette is checked for contrast, as WCAG 2.1 measures it: the ink against the panel should reach 4.5 to 1 and the accent against the panel 3 to 1, and a palette below either is a warning (`presentation/warn-contrast`), not an error, so a deliberate low-contrast look is allowed and says so.

### Rules

`rules` holds the numbers of the game that a project may tune without code. Every field is optional and absent means the engine's own value (`DEFAULT_RULES` in `src/rules/ruleset.ts`, each the constant of the file that owns it), so a project without `rules` plays exactly as it always did. The numbers' reasons are in [RULES.md](RULES.md#rules-a-game-can-tune).

| Field | Rule |
|---|---|
| `sightRadius` | How far the player sees the ground open, in tiles: a number from 1 to 12. |
| `beaconRadius` | How far a lit beacon opens the ground, in tiles: a number from 1 to 16. |
| `capture` | `floor` (0 to 0.5), `ceiling` (0.5 to 1) and `weights`, `{ "weakness", "accord", "familiarity" }`, each from 0 to 1 and together 1. The floor is below the ceiling. Any part may be given alone. |
| `levelCap` | The highest level experience gives: an integer from 2 to the engine's own limit. A creature may still start or be met above it. |
| `partySize` | The most creatures the party holds: an integer from 1 to the engine's own limit. Creatures beyond it wait in storage. |
| `experience` | `{ "quadratic", "linear" }`, integers from 0 to 50 and not both 0: the experience to reach a level is `quadratic * n * n + linear * n`, with `n` the level minus 1. |
| `foeDamage` | Percent of its damage a hit of the opposing side deals: an integer from 25 to 300. |
| `experienceGain` | Percent of the experience a won fight gives: an integer from 25 to 400. |

The starting party may not hold more than `partySize` creatures or a level above `levelCap`, and an encounter entry's highest level may not be above the cap; each is a problem under the path it names. The engine's own limits are `PARTY_SIZE` in `src/rules/party.ts` and `MAX_LEVEL` in `src/rules/creature.ts`.

### Difficulty presets

`difficulties` lists up to six named presets, each `{ "id", "name", "rules" }`. A preset's `rules` may change `sightRadius`, `beaconRadius`, `capture`, `foeDamage` and `experienceGain`, laid over the project's `rules`; it may not change the level cap, the party size or the experience curve, because those shape a party that is already saved. A game that lists any shows a Difficulty row in Settings, with the project's own rules as the first choice and each preset after it. The choice is part of the game: it is saved with the game and a recording carries it ([TESTING.md](TESTING.md#recordings)). A preset's name is translated like other text, under the key `difficulties.<id>.name`.

### Validation

`validateProject(project, generators, maps)` checks the shape of everything above, then the rules a shape cannot say: references to moves, species, flags, tasks, entities and maps, duplicate ids, the solid wall kind of each tileset, one table for each zone, and the forms of species. When the map files are supplied it checks each of them too, with paths such as `maps/meadow.json#layers.ground[3]`: a listed map with no file, a file whose `name` differs, a tileset the project lacks, a start tile outside the map or blocked, and warps (below).

The studio also shows warnings, from `warnings()` in `src/studio/problems.ts`. A warning is legal but probably not meant: a move no species starts with or learns, a species with no move of its own hue, a species no one can meet (no encounter table, starting party, challenger, `battle` step or earlier form names it), a map no warp or `warp` step leads to, a tileset no map uses, a region no tile belongs to, and neighbouring regions whose hues come too close to tell apart under some way of seeing. The first three apply to any world; the rest only to an authored one.

Headless code cannot read files, so whoever boots a project reads the map files and passes them in: `bootProject(project, { maps: { meadow: parsedFile } })`. `mapNames(project)` lists which. The page fetches them; tests and tools read them from disk through `tests/support/project.ts`.

### Problem codes

Every problem and every warning has a code, `<area>/<rule>`, and a one-sentence remedy. The command line prints them under the problem (`frontier validate`, `frontier warnings`, and any command that boots a game; with `--json` they are the `code`, `remedy` and `doc` of each problem), and the studio's problem panel shows them under each row; a row is a button that opens the workshop that owns the item, at the field it names. The **area** is the part of a project the path points into and says where this document, or [SCRIPTS.md](SCRIPTS.md), describes it; the **rule** is the kind of mistake the message describes. `src/content/remedies.ts` holds both lists and `tests/problems.test.ts` holds this section to them: every code has a remedy and a link that resolves.

| Area | Where it points | Described in |
|---|---|---|
| `project` | The project itself | [PROJECT_FORMAT.md#top-level-fields](PROJECT_FORMAT.md#top-level-fields) |
| `languages` | Languages | [PROJECT_FORMAT.md#text-in-more-than-one-language](PROJECT_FORMAT.md#text-in-more-than-one-language) |
| `strings` | String tables | [PROJECT_FORMAT.md#text-in-more-than-one-language](PROJECT_FORMAT.md#text-in-more-than-one-language) |
| `world` | The world | [PROJECT_FORMAT.md#the-world](PROJECT_FORMAT.md#the-world) |
| `regions` | Regions | [PROJECT_FORMAT.md#regions](PROJECT_FORMAT.md#regions) |
| `tilesets` | Tilesets | [PROJECT_FORMAT.md#tilesets](PROJECT_FORMAT.md#tilesets) |
| `moves` | Moves | [PROJECT_FORMAT.md#moves](PROJECT_FORMAT.md#moves) |
| `species` | Species | [PROJECT_FORMAT.md#species](PROJECT_FORMAT.md#species) |
| `items` | Items | [PROJECT_FORMAT.md#items](PROJECT_FORMAT.md#items) |
| `encounters` | Encounters | [PROJECT_FORMAT.md#encounters](PROJECT_FORMAT.md#encounters) |
| `start` | The starting party | [PROJECT_FORMAT.md#starting-party](PROJECT_FORMAT.md#starting-party) |
| `reveal` | Reveal tuning | [PROJECT_FORMAT.md#reveal-tuning](PROJECT_FORMAT.md#reveal-tuning) |
| `presentation` | Presentation | [PROJECT_FORMAT.md#presentation](PROJECT_FORMAT.md#presentation) |
| `rules` | Rules | [PROJECT_FORMAT.md#rules](PROJECT_FORMAT.md#rules) |
| `difficulties` | Difficulty presets | [PROJECT_FORMAT.md#difficulty-presets](PROJECT_FORMAT.md#difficulty-presets) |
| `flags` | Flags and counters | [SCRIPTS.md#flags-and-counters](SCRIPTS.md#flags-and-counters) |
| `tasks` | Tasks | [SCRIPTS.md#tasks](SCRIPTS.md#tasks) |
| `events` | Events and steps | [SCRIPTS.md#steps](SCRIPTS.md#steps) |
| `map` | A map file | [PROJECT_FORMAT.md#the-map-file](PROJECT_FORMAT.md#the-map-file) |
| `map-regions` | The regions of a map | [PROJECT_FORMAT.md#regions](PROJECT_FORMAT.md#regions) |
| `map-entities` | The entities of a map | [PROJECT_FORMAT.md#entities](PROJECT_FORMAT.md#entities) |
| `map-warps` | The warps of a map | [PROJECT_FORMAT.md#warps](PROJECT_FORMAT.md#warps) |

| Rule | How to fix it |
|---|---|
| `file` | Check that the file exists, can be read and holds valid JSON (a trailing comma or a missing quote is the usual cause). |
| `format` | Set the format to the number the message gives, or open the project in the studio, which upgrades an older file. |
| `unknown-field` | Delete the field, or correct its spelling; only the fields the format reference lists are read. |
| `unknown-reference` | Name something that exists: correct the spelling, or add the thing it names (a move, species, flag, item, map or tileset) where the project declares it. |
| `duplicate` | Give each its own id or place; they are unique within their list. |
| `blocked` | Move it to a tile the player can stand on, or change the tile so it is not solid. |
| `world-kind` | Keep to one kind of world: a generated world has a generator and no maps, an authored world has maps and no generator. |
| `stale-translation` | Delete the key from the table, or restore the text that uses it; no text in the project has this key. |
| `language-list` | Make `languages` and the `strings/` folder agree: add the missing table, or remove the language or the table that has no partner. |
| `mismatch` | Make the name inside the file the name the project lists for it, or list the file under the name it has. |
| `hue-less` | Give the species a hue that a region has, or take the change of form that needs one out. |
| `choice` | Use one of the values the message lists. |
| `range` | Bring the number inside the range the message names. |
| `beyond-rules` | Bring the party, the level or the encounter inside the rules block: raise the cap or the party size, or lower what exceeds it. |
| `needs` | Add the part the message says is needed; this kind of thing cannot work without it. |
| `id-format` | Write it in lowercase letters, digits and hyphens, starting with a letter (a language code is like en or pt-br). |
| `grid` | Give the layer one row for each row of the map, each a string of runs such as "3x7 4"; saving the map from the Maps workshop writes it correctly. |
| `shape` | Replace the value with one of the shape the message describes (text, a number, true or false, a list or an object, as the format reference gives for this field). |
| `music` | Make the tune fit its own length: shorten the note or move it earlier, give each voice either notes or a sequence, and give an envelope its attack, decay, sustain and release. |
| `other` | Read the message, then the part of the format reference this area links to, and correct the field it names. |

| Warning | Area | How to fix it |
|---|---|---|
| `warn-unused` | `moves` | Give a species the move (as one it starts with or learns), or delete the move if it is not wanted. |
| `warn-own-hue` | `species` | Add a move of the creature's own hue to its moves, or change its hue. |
| `warn-unmeetable` | `species` | Put the species in an encounter table, a starting party, a challenger's party or a battle step, or let an earlier form grow into it. |
| `warn-unreachable` | `world` | Add a warp, or a warp step in a script, that leads to the map from the start map, or remove the map from the world. |
| `warn-tileset-unused` | `tilesets` | Use the tileset in a map, or delete it. |
| `warn-region-empty` | `map-regions` | Paint tiles with the region, or delete the region from the map. |
| `warn-task-stuck` | `tasks` | Give the player a way to meet the condition: the message names what is missing (an item nothing gives, a flag nothing sets, a place with no route); or change the condition. |
| `warn-event-stuck` | `events` | Make what the event waits for possible (the message says what is missing), or delete the event. |
| `warn-beacon-stuck` | `map` | Open a way to the beacon: move or unlock the thing the message names that shuts it in, or paint a path; or paint the beacon somewhere the player can walk. |
| `warn-map-sealed` | `world` | Open a way to the warp that leads to the map (see what the message says shuts it in), or add another warp or a warp step that does not depend on it. |
| `warn-contrast` | `presentation` | Make the ink lighter or darker than the panel, or move the accent further from it, until the ratio the message names is reached. |
| `warn-hue-clash` | `map-regions` | Move one of the two hues further round the wheel, as the message suggests. |
## The map file

One authored map, plain JSON, at `games/<id>/maps/<name>.json`.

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

The example shows two rows of each layer; a real file has `height` rows in every layer.

| Field | Rule |
|---|---|
| `format` | The map file version, 1. It is separate from the project's. |
| `name` | An id. It matches the file name and the name in `world.maps`. |
| `width`, `height` | Integers from 16 to 255. |
| `tileset` | The `id` of a tileset in the project. |
| `generated` | Optional. The generator and seed the map was baked from, so it can be baked again. |
| `regions` | One to 255 regions. Each has a name, a hue, the optional `order`, `mist` and `music` of [Regions](#regions), and an optional `sky`: `{ "top": colour, "horizon": colour }`, the sky the ground views show while the player stands in that region. Absent means the default blue gradient. The `regions` layer indexes this list. |
| `layers` | All five layers, each with exactly `height` rows, and no other layer. |
| `entities` | Optional. The things standing on the map. See [Entities](#entities). |
| `warps` | Optional. The tiles that lead to other maps. See [Warps](#warps). |
| `heights` | Optional. See [Heights](#heights). |

Each layer is a list of rows, top row first, and a row is a string of runs separated by spaces. A run `7` is one cell with the value 7; `7x12` is twelve cells with the value 7. Values are 0 to 255, and a row covers exactly `width` cells. Runs keep files small, and with one row to a line a changed tile is a changed line in a diff.

| Layer | Values |
|---|---|
| `ground` | A tile kind of the map's tileset: what the ground is. |
| `objects` | A tile kind for something standing on the ground (a tree, a rock, a beacon), or `255` for nothing. An object hides the ground under it, in every view. |
| `collision` | `0`: the tile kind decides whether the cell blocks walking. `1`: blocked. `2`: open, whatever the kind says. Sight is decided by the kind (and by the map's [heights](#heights)), never by this layer. |
| `regions` | A region id: an index into the map's `regions`. |
| `encounters` | An encounter zone id, `0` for none. A zone gets meaning from the project's `encounters` table with that `zone`. |

### Entities

Each entity in `entities` is an object:

| Field | Rule |
|---|---|
| `id` | Required. An id, unique in the map. |
| `kind` | Required. `sign`, `person`, `item`, `creature`, `door` or a lowercase name of your own. |
| `x`, `y` | Required. The tile it stands on. |
| `facing` | Optional: `north`, `east`, `south` or `west`. Default south. |
| `blocks` | Optional: true or false. Default true for every kind except `item`. |
| `sprite` | Optional. The picture's name. Default the kind's name. |
| `interact` | Optional: `{ "text": "..." }`. |
| `opens` | Optional: true or false. A door that opens (see below). Default false. |
| `script` | Optional. A list of one to 32 cases of steps; see [SCRIPTS.md](SCRIPTS.md#where-a-script-lives). |
| `challenger` | Optional. A person who battles on sight; see [Challengers](#challengers). |

Only an entity with an `interact`, a `script`, a `challenger` or `opens` can be interacted with. The player faces it, within 1.5 tiles and about half a tile off the facing line, with no wall or blocking entity between, and presses the interact key (F). An entity that does not block, such as an item on the path, can also be stood on: with nothing else faced, the press reaches the one on the player's own tile. That raises an `entity-interacted` event and queues what the entity says or does (a sign's text is a one-step `say`). Every view decides this the same way, in `src/sim/interact.ts`. What an interaction runs is in [SCRIPTS.md](SCRIPTS.md#where-a-script-lives).

A door that opens (`opens: true`, usually with `kind` `door`) is opened by the interact key and shut by it again. While it stands open it does not block walking or a challenger's line of sight, and the prompt says Close in place of Open. It cannot be shut on someone standing in its doorway. Whether it is open is part of the game's state, so a recording that opens it replays and a save made with it open brings it back open; how far it has swung is only the views', which draw it as a leaf across its tile that narrows to a sliver at its hinge as it opens (from above, a filled marker that becomes a frame). A door without `opens`, which is every door the shipped games have, is as it was.

`tools/bake-map.mjs` carries over the `entities` of an existing map file, its encounter layer when the size is unchanged, its `warps`, and the objects an author placed by hand over a baked map, and its `heights` when the size is unchanged (a changed size drops them and says so).

#### Challengers

A challenger is a person who battles on sight. The `challenger` block has exactly these fields:

| Field | Rule |
|---|---|
| `sight` | 1 to 12: how many tiles along the entity's facing it sees. |
| `party` | One to six `{ species, level }` creatures, `level` 1 to 50, in the order they are sent out. Each species must exist in the project. |
| `skill` | `novice`, `steady` or `keen`: how well it fights ([RULES.md](RULES.md#opponents)). |
| `before` | The words said when the player is noticed. Non-empty. |
| `after` | The words said after the player has won, and whenever they talk to it later. Non-empty. |
| `flag` | The id of a declared project flag (not a counter) that records the defeat. |

Noticing, the compiled scripts and the battle are in [SCRIPTS.md](SCRIPTS.md#challengers). The two lines have string keys, so they can be translated.

### Warps

Each warp in `warps` is `{ "x": 21, "y": 5, "to": { "map": "hut", "x": 7, "y": 9, "facing": "north" } }`. Walking onto the tile (x, y) takes the player to the middle of the tile (`to.x`, `to.y`) of the map `to.map`, which the project lists, facing `to.facing`; the facing is kept when it is absent. Only walking onto the tile sets a warp off: a player placed on it, on arrival or by a script, stays, and a warp's target may itself be a warp's tile. A tile has at most one warp. A warp to the same map is allowed. The game raises `map-left` and then `map-entered`, which carries the region of the arrival tile so its music begins.

Validation reports, with a path into the map file, a target map the project does not list, a target tile outside that map or blocked, and a warp on a tile the player cannot walk onto.

### Heights

`heights` is `{ "walls": rows, "ground": rows }`, either part optional, each with exactly `height` rows of runs like a layer. The rules are in `src/world/heights.ts`.

- `walls` is how tall a wall stands, in quarter tiles, from 0 to 40. `0` follows the tile kind: a wall kind is one tile tall, and anything else has no wall. A low fence is a blocked cell (collision `1`) with a wall height of 2; a tall tree is a wall cell with a height of 8.
- `ground` is the ground level, in steps of half a tile, from 0 to 8.
- The eye is half a tile above the ground (`HEIGHTS.eye`). A tile whose top is higher stops the view, and a lower one is seen over and drawn as a strip in first person. A ray may pass several such tiles: each is drawn, the farthest first, so a nearer one covers what it hides and a taller one behind a lower one shows above it.
- The chase camera's eye is higher: `CHASE.height` (`src/render/chase.ts`) above the ground at full boom, coming down to the player's eye as the boom shortens ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)). So the chase view sees over more than first person does. A worked example with the shipped constants (0.5 and 0.9): a wall of 3 quarters is 0.75 tall, which stops the view in first person and is seen over, and drawn as a strip, from the chase camera at full boom. Draw the walls of a map for first person and for chase, and keep a wall that must hide what is behind it at 4 quarters or more.
- A step up of one level (half a tile, `HEIGHTS.maxRise`) can be walked, so stairs and ledges need no warp; a rise of two or more levels is a cliff. A step down of up to two levels (`HEIGHTS.maxDrop`) can be walked; a longer one is a cliff. The view does not glide up a step: the eye is taken from the tile the player stands on, so it moves half a tile when the player crosses the tile edge ([DECISIONS.md](DECISIONS.md), "A step up is one level, and the eye does not glide").
- Height never makes a tile blocked. Use `collision` or a solid kind.
- A challenger's line of sight stops where the player's would: at a solid tile or a blocking entity, as ever, and also at a tile whose top lies above an eye half a tile over the challenger's own ground (`stopsSight`). A wall two tiles tall, or a rise of two levels, hides the player from a challenger on the other side, and a half-tile fence does not ([DECISIONS.md](DECISIONS.md), "A challenger's eye is the player's eye").

A map with neither part behaves as a flat map whose walls are one tile tall.

### The file text and recordings

`formatMap` writes a map file with one row to a line. A recording made in an authored project stores the start map's name (`map`) where a generated project's stores its `seed`. A recording that carries only a seed still replays in an authored project, and its digest is the check.

## Text in more than one language

Player-visible game text lives in the project: species, move, item and task names, item descriptions, region names, the pages a `say` step speaks and its `speaker`, a sign's text, and a challenger's two lines. An optional top-level `languages` lists the languages the game can be shown in. The text written in the project itself is the default language.

```json
"languages": { "default": "en", "others": ["es"] }
```

`default` is a language code (`en`, `es`, `pt-br`: two or three lowercase letters, optionally a region), and `others` lists up to 32 more, each unique and none equal to `default`. A project with no `languages` field has English only.

Each other language has a string table, `games/<id>/strings/<code>.json`: an object of keys to text. A key says where the text lives, so authors invent no ids. A table overrides by key, and a key it lacks, or leaves empty, shows the default text. A table may also hold the engine's own interface words (below), which override the built-in ones of that language.

| Key | Text |
|---|---|
| `species.<id>.name`, `moves.<id>.name`, `tasks.<id>.name`, `items.<id>.name`, `difficulties.<id>.name` | The name. |
| `tasks.<id>.hint` | A task's hint line, when it has one. |
| `items.<id>.description` | An item's description, when it has one. |
| `events.<id>.steps[<n>].pages[<m>]` and `.speaker` | A `say` step of an event. |
| `tasks.<id>.done[<n>].pages[<m>]` and `.speaker` | A `say` step of a task's `done`. |
| `maps.<map>.regions[<i>].name` | A region of a map file (`world.regions[<i>].name` for a generated world). |
| `maps.<map>.entities.<id>.text` | An entity's `interact` text, said when no script case or event answers. |
| `maps.<map>.entities.<id>.script[<c>].steps[<n>].pages[<m>]` and `.speaker` | A `say` step of case `c` of an entity's script. |
| `maps.<map>.entities.<id>.challenger.before` and `.after` | A challenger's two lines. |
| `pause.title`, `party.stays`, `settings.volume`, ... | The engine's own interface words: every key of the English table in `src/ui/strings.ts` (`interfaceKeys()`), in the namespaces of `INTERFACE_NAMESPACES` (`src/core/textkeys.ts`). |

`stringKeys(project, maps)` in `src/content/strings.ts` lists every key with its default text.

**What is checked.** A key in a table that matches no text is a problem (a stale translation). `bootProject(stored, { maps, strings })` refuses it with the path `strings/es.json#<key>`, as it does a listed language with no table, a table for a language the project does not list or for its default, and a value that is not text. The gate checks every project folder with a `strings/` folder. A key a table lacks is not a problem: the project stays valid and shows the default text. `missingStrings(project, maps, tables)` returns what each language lacks, and `missingInterfaceStrings(languages, tables)` (`src/ui/strings.ts`) the interface keys each declared language has no words for, neither built in nor in its table; `frontier warnings` and the studio's problems list show both as warnings, one line for each language, naming every interface key that lacks words and the first few pieces of text. A key in an interface namespace is let through by `bootProject`; the gate and `frontier test` check it against the exact list of interface keys (`checkStrings` with the key set) and refuse a misspelt one, and `checkInterfaceStrings` refuses interface words that fill in different `{values}` from the English. The caller supplies the tables, as with map files: `tools/project.mjs` reads `strings/` beside `project.json`, the studio's Open folder reads each listed `strings/<code>.json` into the store and Save writes a table back only when it differs from what was opened, and the exported player fetches `./strings/<code>.json`.

**Where translation happens.** When text is about to be shown, never in the simulation, so recordings and digests are the same in every language. A `dialogue-requested` event carries the default text and an optional `key` (the step's key, or the sign's text key) so the presentation can translate it. The engine's own words (pause menu, party and index screens, growth, settings, the prompt's verbs, the "Something stirs in the grass" line) are built-in tables in `src/ui/strings.ts`, English and Spanish. A project supplies them for any language it declares, in that language's string table under the same keys (`pause.title`, `growth.changed`, ...), and a word there overrides the built-in word of that language; a key neither has shows English. The default language takes no table, so its interface words are the built-in ones and the project's warnings say when there are none. Tickwood's French words are written in `games/tickwood/build/interface.mjs` and built into `strings/fr.json`.

**Choosing a language.** The player's choice is the `language` setting (null means the project's default), made in the settings panel's *Language* list, or for one session with `__frontier.language('es')`. The exported player picks its starting language in `chooseStart` in `src/player/language.ts`, the first of these that the project offers:

1. `?lang=es` in the address. The choice is then kept in the game's settings for the next visit.
2. The language chosen in the game's own Settings screen (kept for that game in the browser).
3. A language an earlier version of the player remembered after `?lang=`.
4. The `language` of the studio's saved settings, when the page shares the studio's origin.
5. The first of the browser's preferred languages the project has; `es-MX` matches `es`.
6. The project's default.

**Characters.** The font (`src/render/font.ts`, recorded in `assets/fonts/frontier-5x8.json`) covers printable ASCII and the accented Latin letters of Spanish, French, German, Portuguese and Italian: `á é í ó ú ñ ü à è ì ò ù â ê î ô û ä ö ë ï ç ã õ ß ÿ`, the same capitals (and `Ÿ`), the ligatures `œ æ Œ Æ`, the ordinal indicators `º ª`, `¿ ¡ « » ’ “ ” — … °`. A lowercase accent sits in rows 0 and 1 above the letter. A capital has no room above its top row in the eight-row cell, so an accented capital is merged: the letter is squeezed into rows 1 to 5 (one of its middle rows is dropped) and the accent is one row of ink in row 0; a cedilla hangs in rows 6 and 7. Text is composed (NFC) before it is drawn, so a letter followed by a combining accent that makes a letter above is drawn as that letter.

**Not supported:** non-Latin scripts (Cyrillic, Greek, Arabic, Hebrew, CJK, Devanagari and the rest), right-to-left text, combining marks that make no letter the font has, the capital eszett, the letters of other Latin-script languages (Polish, Czech, Turkish, the Nordic ones), and characters outside the Basic Multilingual Plane (emoji). A character the font lacks is drawn as a hollow box and reported once (`missingGlyphs()` in `src/render/text.ts`; the Playtest logs it to the console); tests ask for a thrown sentence with `strict: true`. The studio's own interface (its workshops, buttons and settings panel) stays in English, and the Playtest's region line in the inspector panel is not translated.

## Skeletons and new games

`templates/` holds skeletons, the starting points a new game is copied from. They are not games: they hold only a `project.json` and its maps, and sit outside `games/` so that everything under `games/` is a finished game with a README, whereas a skeleton is only ever copied.


- `blank` is the smallest valid version-2 project with an authored map: a 24 by 16 field walled in by trees, a path along its middle row leading to a beacon, one region, the built-in tileset, one achromatic species and one move. Its map `maps/field.json` is written by hand as run-length rows.
- `no-battles` is the same field with no species, no moves, no encounters and no party: a sign that sets a flag, a beacon at the end of the path and a task that asks for both. The format requires the `species` and `moves` lists and accepts them empty ([cairnpost](../games/cairnpost/README.md) is a whole game of this kind).
- `first-route` is a field of the same size whose path bends up to a beacon and which has a patch of tall grass painted as encounter zone 1, with three species, three moves, an encounter table and a starting party.

`node tools/bake-map.mjs` makes a larger map from a generator when you want one instead.

```
node tools/frontier.mjs new blank my-game --name "My Game"
node tools/frontier.mjs new --from starter my-game
```

`new <template> <id>` copies a skeleton; `new --from <game> <id>` forks any game folder (an id or a path). The id is lowercase letters, digits and hyphens. The tool sets `id` and `name`, validates the result with its map files and string tables, and writes `games/<id>/` only when it is valid, with a README for the new id. A fork leaves behind what belongs to the original alone: its recordings, `build/`, `playthrough.mjs`, `checks.mjs` and README. It refuses an existing target, an unknown skeleton or game or an invalid id, lists every problem and exits non-zero. `node tools/check.mjs` validates every folder under `templates/` and runs `frontier test` on every game ([CLI.md](CLI.md)).

## Migrations

`src/content/migrate.ts` holds a chain of steps, each taking a project from version n to n + 1. `bootProject` runs `migrate()` before validation, so an older project opens as the current version; the stored value is copied, never changed. A project from a newer format than the build knows is refused with a message saying so. Any change to the format adds a step and raises `PROJECT_FORMAT`; a field that is optional with a default needs neither.

- **1 to 2.** A version-1 world is a generated one and stays exactly that: the generator, seed, size and regions are untouched. The project gains `"tilesets": []`.

## What does not change

A project is plain data that can be read, compared and written by hand or by an agent. A project never contains code. Saved games are kept apart from projects.
