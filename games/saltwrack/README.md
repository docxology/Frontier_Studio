# Saltwrack

Saltwrack is a small creature-collecting game on a tidal coast: three places, six creatures, two people who will battle you, and a bell that rings once colour has come back to all of them. You wake on a dull strand, score three tally marks for the tide-clerk, earn the key to the sluice, and follow the coast east through the saltpans to a headland. It is written entirely by hand, and each place has a small puzzle that reads best in a different view.

## What it demonstrates

Saltwrack is the one to fork first. It has three maps, six creatures, two people to battle, three tasks and an ending, and every file in it is plain JSON that a person can read and edit with no build step. It touches each core system of the engine once, simply, and says where (the table below), and it shows what each of the three views is good for. The starter ([`games/starter/`](../starter/README.md)) is the long, generated example and [`tickwood`](../tickwood/README.md) the showcase of the whole format; [games/README.md](../README.md) compares the three. Beside this page the engine's rules are in [RULES.md](../../docs/RULES.md), the file format in [PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md), the story steps in [SCRIPTS.md](../../docs/SCRIPTS.md) and the reveal in [REVEAL.md](../../docs/REVEAL.md).

## How to play it

You wake on a strand where the sea has gone dull. Marl, the tide-clerk, wants three tally marks scored on the stakes along the boardwalk, and Ketta the net-mender wants a bout. Then the sluice opens on the saltpans, where Orrin rakes and a marker waits in the north pan. Beyond the pans is Heron's Reach, with a sea-mark at the end of its boards and the Heron Bell at the top of its switchbacks. The bell rings for someone who has brought colour back to all three places.

Start it with `node tools/frontier.mjs serve saltwrack`, or add `?view=chase` or `?view=firstperson` to the address to start in another view. Walk with W, A, S, D or the arrow keys, interact with F, step through the views with V (or choose one with 1, 2 or 3) and open the pause menu with Tab or P ([the settings page](../../docs/handbook/settings.md) lists every key). Stand on a beacon to open a region's full colour.

## What is here

| Path | What it is |
|---|---|
| `project.json` | The whole game apart from the map tiles: tile kinds, moves, species, items, encounters, starting party, flags, tasks and events ([format](../../docs/PROJECT_FORMAT.md)). Its keys follow the starter's order. |
| `maps/strand.json` | 24 by 18. Wrackline, hue 184. The start, the bench, Marl, the stakes, Ketta, the sluice and the sandbar. |
| `maps/saltpans.json` | 20 by 16. Saltpans, hue 44. Orrin, the marker and the salter's gauge. |
| `maps/headland.json` | 20 by 16. Heron's Reach, hue 292. The sea-mark, the Heron Post and the bell. |
| `strings/es.json` | The Spanish table: a line for every text key the game has. |
| `playthrough.mjs` | The plan the scripted player follows to play the whole game ([how](../../tools/playthrough/index.mjs)). |
| `recordings/` | `playthrough.json` (from above), `playthrough-chase.json` and `playthrough-firstperson.json`: a whole game in each view, each replaying to its digest. |
| `checks.mjs` | What the game promises, checked by `frontier test`: the ending in all three recordings, the Spanish, the gate, and the three view details below. |

There is no `art/` folder and no atlas: the studio's own procedural textures draw the tiles, so there is no picture to edit or record.

The maps join like this. The three maps are a line, and each warp is a tile you walk onto:

```
strand (23, 9) --> saltpans (1, 7)        saltpans (19, 7) --> headland (1, 11)
strand (22, 9) <-- saltpans (0, 7)        saltpans (18, 7) <-- headland (0, 11)
```

The strand's warp is behind the sluice, which is shut until you hold Marl's key. That is the gate in the middle of the game.

## Where each system is used

Each row names the file and the key. Change it, run `node tools/frontier.mjs validate saltwrack`, and look at what moved.

| System | Where | To change it |
|---|---|---|
| The creature you start with | `project.json`, `start.party[0]` | Name another species or level. |
| The first creature you meet | `project.json`, `encounters[0].entries[0]` (zone 1, the strand's tall grass) | Another species, weight or levels. Zones are painted on each map in `layers.encounters`. |
| Moves | `project.json`, `moves` (eight) | Power, accuracy, `uses`, `effects`. `shell-up` is a support move that raises guard. |
| Creatures, round the hue wheel | `project.json`, `species`: Pebbit 20, Samphorn 92, Skerrel 164, Brinewing 236, Thriftle 308 | Stats, moves, `learnset`, `hue`. A species' hue decides how it fares in a fight ([RULES.md](../../docs/RULES.md#the-hue-chart)). |
| A creature that grows | `project.json`, `species`, `skerrel.becomes` (into Skerrion at level 16, once 60 percent of a region of its hue is at Mono) | The form, level or attunement. See "Growth" below. |
| Capture | There is no key for it: the odds follow the creature's `hue` against the hue of the region you stand in, how hurt it is and how well you know it ([RULES.md](../../docs/RULES.md#capture)) | Change a species' `hue` or a region's `hue` in `maps/*.json`, `regions[0].hue`. |
| Warps between maps | `maps/strand.json`, `warps[0]`; `maps/saltpans.json`, `warps`; `maps/headland.json`, `warps[0]` | Each has `x`, `y` and `to: { map, x, y, facing }`. |
| A person who battles, with a defeat flag | `maps/strand.json`, entity `ketta`, `challenger` (`sight`, `party`, `skill`, `before`, `after`, `flag: "ketta-beaten"`); `maps/saltpans.json`, entity `orrin` | The flag is declared in `project.json`, `flags`. |
| A script with a condition and a counter | `maps/strand.json`, entity `marl`, `script` (four cases; the third holds when `tally >= 3`, the first two when the key is already given); the stakes `stake-a`, `stake-b` and `stake-c` each `add` 1 to the counter `tally` once | The threshold in the condition, and the counter in `project.json`, `flags`. |
| The gate | `maps/strand.json`, entity `sluice`, `script`: with the item `sluice-key` it takes the key, sets `sluice-open` and hides itself | Remove the entity and the strand is open. |
| An item given | `maps/strand.json`, entity `marl`, the `give` step of its third case | Another item from `project.json`, `items`. |
| An item found | `maps/strand.json`, entity `washed-stone` (kind `item`, at the end of the sandbar) | Its `give` step. A second one: `project.json`, event `heron-line`. |
| Three kinds of item | `project.json`, `items`: `brine-tonic` (a tonic), `barnacle-stone` (a whetstone), `sluice-key` (a key) | `kind`, `amount`, `stat`. |
| A rest step | `maps/strand.json`, entity `bench`, `script` | The step `rest` heals the party and makes that tile the place a lost battle wakes you. |
| A sign | `maps/strand.json`, entity `strand-sign`, `interact.text` | The text. |
| Tasks and a deed | `project.json`, `tasks` (three). The `done` lists of the first two each run a `deed` of kind `task`, which fills the task's region | Add a task: a `when` condition and a `done` list. |
| Music of a region's own | `maps/strand.json`, `regions[0].music`; `maps/saltpans.json`, `regions[0].music` | A tempo, a scale (`E dorian`, `A minor-pentatonic`) and voices of notes in beats; the first voice always plays and later ones join as the place is explored. The headland has none and plays the engine's own tune ([PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md#music-for-a-region)). |
| A region with an order and a tinted mist | `maps/saltpans.json`, `regions[0].order` and `regions[0].mist` | `mode`, and the tint's `hue` and `strength`. Every region also has its own `sky`. |
| A low wall seen over | `maps/strand.json`, `heights.walls`, row 7: four cells of height 2 (half a tile) | Heights are in quarter tiles. See the gauge below for 2 against 3. |
| The ending | `project.json`, event `coast-end` (the bell, once all three `task:` conditions hold); the `deed` in it fills the headland | The closing text and what it sets. |
| Spanish | `project.json`, `languages`; `strings/es.json` | One key for each text, named by where it lives ([PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md#text-in-more-than-one-language)). |

### The ending, and every map at the metallic stage

Wrackline and the Saltpans are filled when their tasks finish (a `deed` of kind `task` in the task's `done`). Heron's Reach is filled by the ending: the bell's event does the same deed on the headland. After it, every tile of every map is at the metallic stage, which the checks and the recordings prove.

### Growth

Skerrel declares `becomes`, and the simulation applies it in play ([RULES.md](../../docs/RULES.md#change-of-form)): a Skerrel at level 16 changes into Skerrion, keeping its level, experience and moves, once the player has come to know 60 percent of a region of its hue to the Mono stage, and the game says so in the dialogue box. The strand is a region of its hue, so the change is within reach of a player who fights and explores. `checks.mjs` asks the rules whether a level-16 Skerrel would be ready at the end of the game.

## Three views, on purpose

Each is one small thing, and the game finishes in any single view ([TRIPLE_VIEW.md](../../docs/TRIPLE_VIEW.md)).

- **Best from above: the sandbar.** North of the strand a spur of sand winds out into the sea and forks. One fork ends at a barnacle stone; the other ends in nothing. From above the shape is plain. On the ground the water all looks alike, so you follow the sign (`spur-sign`) and your luck. The tiles are `maps/strand.json`, `layers.ground`, rows 0 to 5.
- **Best from behind, in the chase view: the Heron Post.** On Heron's Reach a pier of planks runs north to a single post a tile and a half tall (`maps/headland.json`, `layers.objects` and `heights.walls`, row 6, column 12). Walk the planks and the chase camera shows your own figure with the post standing over its head, like a hat, so you can see that you are on the line. Two tiles off the line the post is beside you. At the end of the planks a tonic is wedged in a crack (event `heron-line`). From above or on the ground you find the same tile from the sign.
- **Best in first person: the salter's gauge.** In the south alcove of the saltpans three stakes stand in a row, two half a tile tall and one three quarters (`maps/saltpans.json`, `heights.walls`, row 11). The eye of first person is half a tile above the ground (`HEIGHTS.eye` in `src/world/heights.ts`), so it sees over the two short stakes and not over the tall one; the sign (`gauge-sign`) says the true stake is the one you cannot see over. Standing at its foot (8, 12) gives a glimpse of the north pan: a `deed` of kind `glimpse` in event `gauge-true`. From above the three stakes are the same; the chase camera is higher than the eye and does not tell them apart.

`checks.mjs` holds each one to the geometry (`declared: above`, `declared: chase`, `declared: first person`).

## Commands

Run these from the repository root. Every one takes `--json`. To play it, use `serve`; to test it, `test`, which is the check to run before you commit a change; to fork it, `new --from`.

Check the project:

```
node tools/frontier.mjs validate saltwrack
```

Run every check: project, strings, every recording replayed against its digest, the playthrough plan played again, and `checks.mjs`:

```
node tools/frontier.mjs test saltwrack
```

Play the exported game in a browser (add `?view=chase` or `?view=firstperson` to the address to start there):

```
node tools/frontier.mjs serve saltwrack
```

Open the studio on this game:

```
node tools/frontier.mjs studio saltwrack
```

Replay a recording (a file, or a name in `recordings/`):

```
node tools/frontier.mjs play saltwrack playthrough-chase
```

Regenerate the three recordings from the plan (after any change that alters how the game plays):

```
node tools/frontier.mjs playthrough saltwrack
```

Draw a frame to a PNG (`--view` is `topdown`, `chase` or `firstperson`; `--x`, `--y` and `--angle` place the player on the start map, and `--explore 1` draws everything at full colour):

```
node tools/frontier.mjs render saltwrack --view topdown --out saltwrack.png
```

Export a standalone game into `out/saltwrack/`, and package it as a desktop folder in `out/saltwrack-desktop/`:

```
node tools/frontier.mjs export saltwrack
node tools/frontier.mjs package saltwrack
```

Fork it into `games/<new-id>/`:

```
node tools/frontier.mjs new --from saltwrack my-coast --name "My Coast"
```

A fork takes the project, maps and strings with the new id and name, and a fresh README. It does not take the recordings, `playthrough.mjs` or `checks.mjs`, which belong to this game: the digests are of this game's id. Copy `playthrough.mjs` over by hand if you want a scripted playthrough, change its coordinates to your tiles, and run `node tools/frontier.mjs playthrough my-coast`.

## Make it yours in five edits

Each is a few lines of one file, and each leaves the game valid and finishable by the scripted player. After any of them run `validate`; after one that changes how the game plays, run `playthrough` to make the recordings again, then `test`. `checks.mjs` states what this game promises (a tally of three, the tiles of the gauge and the post), so an edit that changes a promise needs the same edit there.

1. **Another coast.** Fork it (above), which sets the id and name. Then in each map's `regions[0]` change `name` and `hue`, keeping hues at least sixty degrees apart, and give the tasks in `project.json` the new region names in `region`. A hue also changes capture odds, so make the recordings again.
2. **Another first creature.** In `project.json` change `start.party[0].species` to `samphorn`.
3. **A shorter tally.** In `maps/strand.json` change the `"value": 3` in the condition of `marl`'s third case to 2, and the same number in the task `tally-the-strand` in `project.json`. Marl now gives the key after two marks.
4. **A tougher second battle.** In `maps/saltpans.json`, entity `orrin`, raise the `level` of each creature in `challenger.party`. The scripted player trains until it is ready.
5. **Move the rest point.** In `maps/strand.json` change the `y` of `bench` from 12 to 13 (keep it beside the boardwalk). A lost battle now wakes you there.

## Licence

Apache License 2.0, as the whole repository ([LICENSE](../../LICENSE), [NOTICE](../../NOTICE)). Every name, creature, map, line of text and number is original ([ORIGINALITY.md](../../docs/ORIGINALITY.md)). The game ships no art files of its own, so it has no provenance records to keep; an export or a desktop folder carries the licence, the notice and the credits.
