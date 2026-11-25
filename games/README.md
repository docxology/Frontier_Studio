# games

Every game made with Frontier Studio is a folder here: `games/<id>/`. A game folder is complete and self-contained, so one folder can be validated, tested, played, rendered, exported, packaged, forked or opened in the studio on its own, without knowing which game it is. This page says what a game folder holds and lists the games; the commands are in [docs/CLI.md](../docs/CLI.md), the project file in [docs/PROJECT_FORMAT.md](../docs/PROJECT_FORMAT.md), and the engine's own parts, which no game edits, in [docs/COMPOSING.md](../docs/COMPOSING.md).

## The games

The games that ship with the repository; `node tools/frontier.mjs list` prints every folder under `games/`, including one you have made locally.

| Id | What it is |
|---|---|
| [`starter`](starter/README.md) | A short, complete game of six maps, twelve species and an ending, generated from a description kept in its `build/` folder. The default game ([`studio.json`](../studio.json)). |

## A game folder

| Path | Holds | Required |
|---|---|---|
| `project.json` | The project: tile kinds, moves, species, items, tasks, events, encounter tables and the world. | yes |
| `maps/` | One JSON file per authored map the project lists. | when the world is authored |
| `art/` | Atlas images, and `PROVENANCE.json` recording the origin, author and terms of every file in it. | when a tileset names an image |
| `strings/` | One table per language the project lists besides its own. | when the project lists languages |
| `recordings/` | Recorded sessions. `frontier test` replays every one against its stored digest. | no |
| `README.md` | What the game is and the exact commands that operate it. | yes, for every game here |
| `build/` | The game's own generator, when the game is made from a description: `build/build.mjs` writes the files it owns and imports the studio's tools and sources by relative path. | no |
| `playthrough.mjs` | The game's plan for the scripted whole-game playthrough; `frontier playthrough <game>` regenerates its recordings. | no |
| `checks.mjs` | Checks the game declares, run by `frontier test` after the standard ones. | no |

The studio never reads `build/`, `playthrough.mjs` or `checks.mjs`, and an export carries only the folders the game names (maps, art, strings and what `project.json` references).

## Skeletons

[`templates/`](../templates/) holds two small starting points, `blank` and `first-route`. They are not games: they have no README, recordings or build, and they are not listed. They stay outside `games/` so that everything under `games/` is a finished, operable game, and a skeleton is only ever copied. `node tools/frontier.mjs new blank my-game` makes `games/my-game/` from one.

## Forking a game

```
node tools/frontier.mjs new --from starter my-game --name "My Game"
```

makes `games/my-game/` with the copied project (its `id` and `name` rewritten), maps, art with its records, strings and a README written for the new id. It is validated first and written only when valid. The source's recordings (their digests belong to its id), `build/`, `playthrough.mjs`, `checks.mjs` and README are not copied, because they would rewrite or describe the original. Any folder can be the source: `--from` takes an id or a path.

## Making a game

Start from a skeleton or a fork, then edit the files in the studio (`node tools/frontier.mjs studio my-game`) or by hand. `node tools/frontier.mjs test my-game` is the check to run before committing; the gate runs it on every folder here. When the game is generated from a description, put the generator in `build/` the way `starter` does.
