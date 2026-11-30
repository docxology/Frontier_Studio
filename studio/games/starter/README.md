# Starter Frontier

The starter is a short, complete creature-collecting game in which the world sharpens and takes on colour as you explore it. You wake in a meadow with a lamp and walk west through a marsh and a hedge maze to the town of Lanternford, then east up an ash road to a glassworks, bringing colour back to nine regions on six maps among twelve creatures and six people who will battle you, until the great lens at the end of the road wakes. It is the long, generated example of Frontier Studio, with a Spanish translation, and everything in it is original.

## What it demonstrates

A whole game, start to ending, made from a description kept beside it so that it can be made again exactly: six maps joined by warps, twelve species of every hue with two that grow in play, six challengers of all three skill levels, eight tasks that each fill a region with colour, a story with flags, events and items, a Spanish translation, and a tile atlas drawn in code with its provenance record. It also demonstrates the three views: the hedge maze reads from above and Lamp Row reads at eye level, and the game can be finished in any view. [The handbook's page on the starter](../../docs/handbook/starter-game.md) walks through the maps, creatures, tasks and puzzles; `node tools/frontier.mjs coverage starter` lists which features of the project format it uses and which it leaves to the other games.

## How to play it

Start it with `node tools/frontier.mjs serve starter` (the commands below say how). Talk to the keeper for the lamp, light the old basin, and follow the roads west and east. Walk with W, A, S, D or the arrow keys, interact with F, step through the views with V (or choose one with 1, 2 or 3), and open the pause menu with Tab or P; [the settings page](../../docs/handbook/settings.md) has every key. Light a beacon to open a region's full colour, finish all eight tasks, and the lens at the Glasswell shows the ending.

## What is here

| Path | What it is |
|---|---|
| `project.json` | The project: tile kinds, moves, species, items, flags, tasks, events, encounter tables ([format](../../docs/PROJECT_FORMAT.md)). |
| `maps/` | The six map files. |
| `art/` | The tile atlas `frontier-tiles.png` and `PROVENANCE.json`, its record of origin, author and terms. |
| `strings/es.json` | The Spanish string table. |
| `recordings/` | `walk.json`, a short walk, and the three whole-game playthroughs, `playthrough.json` (from above), `playthrough-chase.json` (from behind) and `playthrough-firstperson.json` (first person). Each replays to its stored digest. |
| `build/` | The game's own generator: the description of the new maps, creatures, tasks and Spanish, the music of two regions (`music.mjs`: the Reedway and Lanternford; the meadow and the Hedgeknot play the engine's own tunes), and the drawing of the tile atlas. `build/build.mjs` writes `project.json`, `strings/es.json` and the maps it owns; `build/draw-tiles.mjs` writes the atlas. |
| `playthrough.mjs` | The game's plan for the scripted whole-game playthrough: the goals in order and where to rest. |
| `checks.mjs` | The checks this game declares for `frontier test`: the files match a fresh build, and the atlas matches its drawing. |

## Commands

Run these from the repository root. Every one takes `--json`.

Check the project:

```
node tools/frontier.mjs validate starter
```

Run every check: project, strings, art records, every recording replayed against its digest, the playthrough plan played again, and the checks this folder declares:

```
node tools/frontier.mjs test starter
```

Replay a recording (a file, or a name in `recordings/`):

```
node tools/frontier.mjs play starter playthrough
```

Draw a frame to a PNG:

```
node tools/frontier.mjs render starter --view topdown --out starter.png
```

Play the exported game in a browser:

```
node tools/frontier.mjs serve starter
```

Open the studio on this game:

```
node tools/frontier.mjs studio starter
```

Export a standalone game into `out/starter/`:

```
node tools/frontier.mjs export starter
```

Package the export as a desktop folder in `out/starter-desktop/`:

```
node tools/frontier.mjs package starter
```

Fork it into `games/<new-id>/`:

```
node tools/frontier.mjs new --from starter <new-id>
```

A fork takes the project, maps, art, strings and a fresh README, with the new id and name. It does not take the recordings, `build/`, `playthrough.mjs` or `checks.mjs`, which belong to this game.

## Balance

The party begins with one level 3 creature, and the first meadow's wild creatures reach level 5. The project's `rules` set `foeDamage` to 80 ([PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md#rules)), so every opposing hit deals four fifths of its damage; the value is `RULES` in `build/content.mjs`. A plain playthrough loses rarely and a lost battle stays possible. `node tools/frontier.mjs playthrough starter --check` prints the counts for each view.

## Changing it

The new maps, creatures, items, tasks, events and the Spanish are generated, so edit the description under `build/` and run `node tools/frontier.mjs build starter` (the same as `node games/starter/build/build.mjs`); `--check` says whether the files on disk match. After a change that alters how the game plays, regenerate the whole-game recordings with `node tools/frontier.mjs playthrough starter`. The tile atlas is drawn by `node games/starter/build/draw-tiles.mjs`. Art saved from the studio is canvas-encoded and must not be committed over `art/frontier-tiles.png`, which `tests/atlas.test.ts` requires to be byte-identical to that drawing.

## Testing it

`node tools/frontier.mjs test starter` runs every check: the project validates, the Spanish table has no stale key, the art has its records, both whole-game recordings and `walk.json` replay to their digests, the playthrough plan played again gives the stored recordings byte for byte, and the folder's own `checks.mjs` holds the generated files to a fresh build. `node tools/frontier.mjs playthrough starter --check` says only whether the recordings still match.

## Forking it

`node tools/frontier.mjs new --from starter <new-id>` makes `games/<new-id>/` from the project, maps, art, strings and a README for the new id; the recordings, `build/`, `playthrough.mjs` and `checks.mjs` stay behind. The maps are generated, so a fork edits them by hand or in the studio, not through `build/`. For a smaller game to fork, see [`saltwrack`](../saltwrack/README.md); the three games are compared in [games/README.md](../README.md).

## Licence

Apache License 2.0, as the whole repository ([LICENSE](../../LICENSE), [NOTICE](../../NOTICE)). Every name, creature, map, line of text and number is original, and the tile art is drawn by `build/draw-tiles.mjs`, with its origin, author and terms recorded in `art/PROVENANCE.json` ([ORIGINALITY.md](../../docs/ORIGINALITY.md)). An export or a desktop folder carries the licence, the notice and the credits.
