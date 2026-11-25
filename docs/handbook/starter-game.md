# The starter game

`games/starter/` ([its README](../../games/starter/README.md) has the commands that operate it) is a short, complete game, and the example every creator opens first. It can be played from its start to its ending in either view; a recording of a whole game from above and another on the ground are kept beside it and replay to their digests. Everything in it is made here: names, creatures, maps, text and numbers.

This page says what is in it, how it is built, and how to change it. It was written from the files and the tests; nothing here was walked through in a browser.

## The game

You wake in a meadow of three coloured regions with a hut behind a door. A keeper hands you a lamp and asks you to light the old basin. A road runs east and west out of the meadow: west through a marsh with a hedge maze to the town of Lanternford, east up an ash road to a glassworks. The great lens at the end of the east road has been clouded since the last lamp went out. It wakes for someone who has brought colour back to every region.

### Maps and how they join

| Map | Size | Regions (hue) | Joined to |
|---|---|---|---|
| `hut` | 16 by 16 | Hearth (36) | the meadow, by its door at (21, 5) |
| `meadow` | 60 by 36 | Fernreach (128), Tarnwater (208), Emberlow (24) | the hut; the Reedway at the west end of its road (1, 18); the Cinderstair at the east end (58, 18) |
| `reedway` | 56 by 34 | Reedway (168), Hedgeknot (300) | the meadow (east end), Lanternford (west end) |
| `lanternford` | 40 by 28 | Lanternford (52) | the Reedway |
| `cinderstair` | 52 by 26 | Cinderstair (350) | the meadow (west end), Glasswell (east end) |
| `glasswell` | 24 by 18 | Glasswell (262) | the Cinderstair |

The player starts where the project always did, on the meadow's road at (10, 18). The meadow's tiles, its three people and the hut are untouched; the two new warps stand on road tiles that were already there.

### Creatures

Twelve species, spread round the hue wheel, each with a move of its own hue. Two grow: Fernwick into Canopant and Reedling into Waderon, at level 16 once the player has come to know a region of their hue (the `becomes` field, [RULES.md](../RULES.md)).

| Species | Hue | Where it is met |
|---|---|---|
| Mistling | none | the start party; every zone of the meadow, the marsh and the town gardens |
| Cindrel | 24 | Emberlow (zone 3), the Cinderstair (zone 7), the cinder scout's and the kiln warden's parties |
| Sunnet | 56 | the town gardens (zone 6), the hawker's party |
| Sedgewren | 92 | the marsh, the hedge, the gardens, the heron keeper's and the hawker's parties |
| Fernwick, Canopant | 128 | Fernreach (zone 1); Canopant by growth only |
| Reedling, Waderon | 170 | the marsh (zone 4) and the heron keeper's party; Waderon by growth only |
| Brookit | 208 | Tarnwater (zone 2), the tarn angler's party |
| Duskmoth | 252 | the hedge's dead ends (zone 5), the Cinderstair, the cinder scout's party |
| Thistlemaw | 300 | the hedge's dead ends, the gardener's and the kiln warden's parties |
| Kilnback | 350 | the Cinderstair (zone 7), the kiln warden's party |

### People to battle

Six, in all three skill levels: the tarn angler in the meadow, the heron keeper and the gardener in the Reedway, the hawker in Lanternford, and the cinder scout and the kiln warden on the Cinderstair. Each has a party, a line before and a line after, and a flag that records the defeat.

### Tasks and the ending

Eight tasks, one for each region of every map but the last. Finishing one fills its whole region with colour (a `deed` of kind `task`); the Glasswell is filled by the ending itself.

| Task | Region | Asks for |
|---|---|---|
| Tend the hearth | Hearth | resting at the hut's hearth |
| Light the Fernreach basin | Fernreach | the basin's beacon (the hand-made task) |
| Still the Tarnwater | Tarnwater | beating the angler and lighting the tarn's beacon |
| Kindle the Emberlow lamp | Emberlow | the Emberlow beacon |
| Ford the Reedway | Reedway | beating the heron keeper and lighting the reed lamp on its island |
| Reach the heart of the hedge | Hedgeknot | the beacon at the middle of the maze |
| Light the Lanternford lamps | Lanternford | giving the keeper's reed lamp to the lamplighter |
| Walk the Cinderstair | Cinderstair | beating the kiln warden and lighting the stair's beacon |

The east gate keeps its warden in the way until Lanternford's lamps burn, so the town comes before the glassworks. At the Glasswell the great lens does one of two things when the player interacts with it: while any of the eight tasks is undone it says it is clouded; once all are done an event says the closing passage, sets `journey-complete` and fills the Glasswell, so that every map of the game is at the metallic stage.

Rest points on the way: the hut's hearth, a bench in the Reedway, the inn at Lanternford, a bench on the Cinderstair. A lost battle wakes the player at the last of them, healed. Items are given (the lamp and two tonics by the keeper, a burr stone by the heron keeper, a lens filter by the lamplighter), found (a tonic in the reeds, another in a garden) and won (the drawer of Lamp Row).

### Both views, on purpose

- **Easier from above: the hedge maze.** The Hedgeknot is a perfect maze of hedges one and a half tiles tall. From above its walls throw a shadow and its shape, its way in and its heart (a beacon) can be read at once; on the ground every corridor looks like every other. The route is one way, with a gardener to battle in a side passage and tall grass in some dead ends.
- **Only on the ground: Lamp Row.** Three pillars of the same stone stand in a walled courtyard, none taller than a tile (so none casts a shadow from above), at three heights: half a tile, three quarters and one. From the ground the lowest is seen over and the other two are not. The sign says to step on the stone at the foot of the lowest, then the next, then the highest. The worn stones are the same from above, so a player there can only try the six orders; a wrong stone starts the count again. It is optional, and its drawer holds two tonics and a thorn stone.

## How it is built

Most of the new content is written by a tool, so it can be made again exactly.

- `node games/starter/build/build.mjs` (or `node tools/frontier.mjs build starter`) is the game's own build, kept in its `build/` folder. It writes the four new maps (painted from a description in `build/maps.mjs`), the two warps on the meadow's road, the new moves, creatures, items, flags, tasks, events and encounter tables of `build/content.mjs`, and `strings/es.json`. The hand-made part of `project.json` is kept; the entries the tool owns are replaced. `--check` says whether the files on disk are what it would write, and `--ascii` prints the maps as characters. Nothing is random: scatters come from the stateless `hash` and the maze from a seeded generator.
- Every line of text is written beside its Spanish (`T('English', 'Español')` in `build/spanish.mjs`); the build fails for a line with no Spanish, so the string table cannot go stale.
- The build also checks that every beacon, person, sign and warp can be walked to, and that the project validates with no studio warning.

## The recorded games

`node tools/frontier.mjs playthrough starter` plays the whole game with the studio's scripted player (`tools/playthrough/driver.mjs`), following the plan the game supplies, `games/starter/playthrough.mjs`: the goals in order (talk to this person, light that beacon, beat that challenger) and where to rest. The player it reads the state each step, walks tile to tile from above or freely on the ground along paths found with the engine's own walking rules, talks, answers dialogue, fights with the opponent policy of `src/rules/opponent.ts`, catches what it needs, rests when the party is weak and trains in tall grass before a hard battle. It records through the real recorder, so the file replays to its digest by construction. `--view firstperson` plays the same story on the ground, and `--check` writes nothing and says whether the stored recordings match a fresh playthrough. The recordings are `recordings/playthrough.json` and `recordings/playthrough-firstperson.json`; `node tools/frontier.mjs play starter playthrough` replays one.

If the simulation changes on purpose, regenerate them with the playthrough command rather than re-stamping them with `node tools/rerecord.mjs`: re-stamping keeps the player's old choices, which may no longer win. `tests/playthrough.test.ts` holds both to their digests and to the end of the game (every task done, the ending set, every beacon lit, every map at the metallic stage).

The two views move the player differently (a tile step from above, free movement on the ground), so one recording cannot be replayed in the other view. The test instead switches the view of the recording from above wherever the player stands still (in dialogue, in battle, at rest) and shows the game ends in the same state, and the recording on the ground shows it can be finished there.

## Changing it

Edit the description files under `games/starter/build/` and run `node tools/frontier.mjs build starter`, then `node tools/frontier.mjs playthrough starter`. Do not edit the new maps by hand: the next build replaces them. `node tools/frontier.mjs test starter` checks that the files match a fresh build, the atlas matches its drawing and the recordings match a fresh playthrough. Tests that want a small known project use `coreStarter()` in `tests/support/project.ts`, which is the starter as it was before this game was built on it. To make a game of your own from it, fork it: `node tools/frontier.mjs new --from starter my-game` ([games/README.md](../../games/README.md)).
