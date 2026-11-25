# Starter Frontier

The starter is a short, complete creature-collecting game and the worked example of Frontier Studio: six maps, twelve species, six challengers, eight tasks, an ending, a Spanish translation and recorded playthroughs from above and on the ground. Everything in it is original. What is in it and how it plays is described in [the handbook page on the starter game](../../docs/handbook/starter-game.md); this page is how to operate the folder.

## What is here

| Path | What it is |
|---|---|
| `project.json` | The project: tile kinds, moves, species, items, flags, tasks, events, encounter tables ([format](../../docs/PROJECT_FORMAT.md)). |
| `maps/` | The six map files. |
| `art/` | The tile atlas `frontier-tiles.png` and `PROVENANCE.json`, its record of origin, author and terms. |
| `strings/es.json` | The Spanish string table. |
| `recordings/` | `walk.json`, a short walk, and the two whole-game playthroughs, `playthrough.json` (from above) and `playthrough-firstperson.json` (on the ground). Each replays to its stored digest. |
| `build/` | The game's own generator: the description of the new maps, creatures, tasks and Spanish, and the drawing of the tile atlas. `build/build.mjs` writes `project.json`, `strings/es.json` and the maps it owns; `build/draw-tiles.mjs` writes the atlas. |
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

## Changing it

The new maps, creatures, items, tasks, events and the Spanish are generated, so edit the description under `build/` and run `node tools/frontier.mjs build starter` (the same as `node games/starter/build/build.mjs`); `--check` says whether the files on disk match. After a change that alters how the game plays, regenerate the whole-game recordings with `node tools/frontier.mjs playthrough starter`. The tile atlas is drawn by `node games/starter/build/draw-tiles.mjs`. Art saved from the studio is canvas-encoded and must not be committed over `art/frontier-tiles.png`, which `tests/atlas.test.ts` requires to be byte-identical to that drawing.
