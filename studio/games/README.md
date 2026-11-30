# games

Every game made with Frontier Studio is a folder here: `games/<id>/`. A game folder is complete and self-contained, so one folder can be validated, tested, played, rendered, exported, packaged, forked or opened in the studio on its own, without knowing which game it is. This page says what a game folder holds, how the four games that ship differ and which to start from. The commands are in [docs/CLI.md](../docs/CLI.md), the project file in [docs/PROJECT_FORMAT.md](../docs/PROJECT_FORMAT.md), the three views in [docs/TRIPLE_VIEW.md](../docs/TRIPLE_VIEW.md), the creator's handbook in [docs/handbook/README.md](../docs/handbook/README.md), and the engine's own parts, which no game edits, in [docs/COMPOSING.md](../docs/COMPOSING.md).

## The games

Four games ship with the repository. `node tools/frontier.mjs list` prints every game folder under `games/`, including one you have made locally or one kept in a repository of its own, and `node tools/frontier.mjs coverage` tabulates which features of the project format each game uses.

| Id | What it is |
|---|---|
| [`starter`](starter/README.md) | The long example: nine regions on six maps, twelve species, six people to battle, eight tasks, an ending, a Spanish translation and a whole-game recording from above and in first person, generated from a description kept in its `build/` folder. The default game ([`studio.json`](../studio.json)). |
| [`saltwrack`](saltwrack/README.md) | The short example, written entirely by hand: three regions on three maps, six species, two people to battle, three tasks, an ending, a Spanish translation and a recording in each of the three views. The one to fork first. |
| [`tickwood`](tickwood/README.md) | The showcase: seven regions on five maps, twelve species, three people to battle, three shrines, seven tasks, an ending, Spanish and French, its own tile art and a recording in each of the three views. It uses nearly every feature of the format and says where. |
| [`cairnpost`](cairnpost/README.md) | The game with no battles: three regions on three maps, no species, no encounters and nobody to fight; a delivery, a buried page, two orders to strike and light, three tasks, an ending, Spanish, its own tile art drawn by its `build/` and a recording in each of the three views. |

### How they differ

| | `starter` | `saltwrack` | `tickwood` | `cairnpost` |
|---|---|---|---|---|
| Written | Generated: the maps, creatures, tasks and text come from `build/` | By hand: every file is plain JSON a person can read and edit | Generated, from `build/`, like the starter | Generated, from `build/`, like the starter |
| Tile art | Its own atlas, `art/frontier-tiles.png` | None: the studio's procedural textures draw the tiles | Its own atlas, `art/tickwood-tiles.png` | Its own atlas, `art/cairnpost-tiles.png`, drawn by `build/draw-tiles.mjs` |
| Languages | English, Spanish | English, Spanish | English, Spanish, French | English, Spanish |
| Whole-game recordings | Top-down and first person | Top-down, chase and first person | Top-down, chase and first person | Top-down, chase and first person |
| What it is for | A long, worked game to read, play and learn the shape of a full project from | A game small enough to read in an hour, touching each core system once | Every capability of the studio wired and demonstrated, with a table of features and where each lives | A game of another kind: walking, delivering and lighting, with nothing to fight, to show the reveal and the views carry more than creature collecting |
| Views | A hedge maze that reads from above; a courtyard that reads at eye level | One small puzzle for each view, chosen so the view shows what the others hide | Three shrines, one for each view, each hiding its answer from the other two | One answer for each view: a ring of stones read from above, painted walls read on the ground, bars on posts read over a parapet from the chase camera |
| Growth in play | Two species grow | One species grows | Four species grow, one of them through a line of three forms, asking each stage of attunement | None: no creatures |

Coverage numbers are not copied here: `coverage` counts them from the files, so they cannot go stale.

## Playing a game

- **In a browser, as a player sees it:** `node tools/frontier.mjs serve <id>` exports the game to a temporary folder and serves it. Add `?view=chase` or `?view=firstperson` to the address to start in another view. The game waits for a first tap or key.
- **In the studio, with the tools:** `node tools/frontier.mjs studio <id>` prints the address that opens the studio on the game, and the **Game** list in its header switches between games ([handbook](../docs/handbook/README.md#choosing-a-game)).
- **On a public site:** `node tools/frontier.mjs site` builds a site with every game playable from a link ([docs/EXPORT.md](../docs/EXPORT.md#a-public-site)). The first paragraph of each game's README is the description the site's landing page shows for it, so it stands alone.

W, A, S, D or the arrow keys walk, F interacts, Shift sprints, Tab or P opens the pause menu, V steps through the three views (top-down, chase, first person) and 1, 2 and 3 choose one. A gamepad and touch controls work too. [The settings page](../docs/handbook/settings.md) lists every key and how to change them.

## A game folder

| Path | Holds | Required |
|---|---|---|
| `project.json` | The project: tile kinds, moves, species, items, tasks, events, encounter tables and the world. | yes |
| `maps/` | One JSON file per authored map the project lists. | when the world is authored |
| `art/` | Atlas images, and `PROVENANCE.json` recording the origin, author and terms of every file in it. | when a tileset names an image |
| `strings/` | One table per language the project lists besides its own. | when the project lists languages |
| `recordings/` | Recorded sessions. `frontier test` replays every one against its stored digest. | no |
| `README.md` | What the game is, how to play it, test it and fork it, and its licence. Its first paragraph is shown on the public site. | yes, for every game here |
| `build/` | The game's own generator, when the game is made from a description: `build/build.mjs` writes the files it owns and imports the studio's tools and sources by relative path. | no |
| `playthrough.mjs` | The game's plan for the scripted whole-game playthrough; `frontier playthrough <game>` regenerates its recordings. | no |
| `checks.mjs` | Checks the game declares, run by `frontier test` after the standard ones. | no |

`starter`, `tickwood` and `cairnpost` have all of these; `saltwrack` has no `art/` and no `build/`, which is what makes it the hand-written one. The studio never reads `build/`, `playthrough.mjs` or `checks.mjs`, and an export carries only the folders the game names (maps, art, strings and what `project.json` references).

## Skeletons

[`templates/`](../templates/) holds three small starting points, `blank`, `first-route` and `no-battles`. They are not games: they have no README, recordings or build, and they are not listed. They stay outside `games/` so that everything under `games/` is a finished, operable game, and a skeleton is only ever copied. `node tools/frontier.mjs new blank my-game` makes `games/my-game/` from one. `first-route` is the project the [tutorial](../docs/handbook/tutorial.md) builds in its first part, and `no-battles` is a field with a sign and a lamp and no species, moves or encounters, the way a game like [`cairnpost`](cairnpost/README.md) begins.

## Forking a game

```
node tools/frontier.mjs new --from saltwrack my-game --name "My Game"
```

makes `games/my-game/` with the copied project (its `id` and `name` rewritten), maps, art with its records, strings and a README written for the new id. It is validated first and written only when valid. The source's recordings (their digests belong to its id), `build/`, `playthrough.mjs`, `checks.mjs` and README are not copied, because they would rewrite or describe the original. Any folder can be the source: `--from` takes an id or a path. Fork `saltwrack` to learn the format, `starter` to see a full game and `tickwood` to see a capability in use.

## Making a game

Start from a skeleton or a fork, then edit the files in the studio (`node tools/frontier.mjs studio my-game`) or by hand. `node tools/frontier.mjs test my-game` is the check to run before committing; the gate runs it on every folder here. When the game is generated from a description, put the generator in `build/` the way `starter` and `tickwood` do.

## Licence

Everything here is under the Apache License 2.0, the repository's own ([LICENSE](../LICENSE), [NOTICE](../NOTICE)): the data, the text, the maps and the art of every game. A fork starts under it too; an export and a desktop folder carry the licence and the notice with the credits written from the art's provenance records ([docs/EXPORT.md](../docs/EXPORT.md), [docs/ORIGINALITY.md](../docs/ORIGINALITY.md)).

## A game in its own repository

A game may live in a repository of its own and be mounted here as a git submodule, `games/<id>/` (the first is `goldilocks`, a game with no battles told after a Frontier Soft Story). The folder is complete in the same way (its own README, project, art records and recordings), `frontier list` marks it, and every command and the studio's game picker work on it when its files are present. The studio's gate, manuscripts, golden frames and public site count only the games in the table above, so they give the same result whether the submodule is fetched or the folder is empty; a game kept in its own repository is tested with `frontier test <id>`, and played without the studio from what `frontier press <id> <outDir>` writes ([docs/EXPORT.md](../docs/EXPORT.md), "A game in its own repository").
