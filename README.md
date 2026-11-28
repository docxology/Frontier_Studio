# Frontier Studio

A workshop for building creature-collecting adventure games in which the world is not fully there until you have been to it.

This page is the front door: what the repository is, how to run the studio, play, make a game, export it and test the code, and where every document lives. It does not explain the design or the formats; each section links to the document that does.

Three ideas define every game made here:

1. **One world, two views.** The game is a tile world seen from above, in the manner of handheld games of the 1990s. One button stands the same world up around you in first person. Nothing in the game changes when you switch; only the camera does.
2. **Exploration is the art direction.** Ground nobody has visited is coarse, misty and gray. As it is explored it sharpens and clears, then takes on a single colour, then the whole wheel, then a metallic sheen.
3. **A studio, not one game.** Maps, regions, creatures, moves, dialogue and art are data in a game folder. The studio is generic: it opens whichever game it is told to, edits it and exports it as a standalone game.

[docs/VISION.md](docs/VISION.md) says what a finished game feels like.

## What is here

- **The studio**, a web page with eight workshops around a live playtest: Playtest, Maps, Regions and reveal, Creatures, Moves, Dialogue and events, Encounters and Art. A ninth, Export, is planned. The creator's guide is the [handbook](docs/handbook/README.md).
- **The game engine**, plain TypeScript with no outside dependencies: several maps joined by warps, walking tile to tile from above and freely on the ground, walls with heights, turn-based battles with capture ("Attune"), switching, running, bag items and challengers of three skill levels, staged on the ground in first person, rest points and recovery after a lost battle, growth, items, tasks, events, flags and deeds, text in more than one language, saved games with an autosave, recordings that replay exactly, and sound that follows the reveal. Its structure is [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); its rules are [docs/RULES.md](docs/RULES.md) and [docs/SCRIPTS.md](docs/SCRIPTS.md).
- **The reveal**, the one function that turns how well a place is known into how it looks: detail, mist, saturation, open hues and metallic sheen, with a colour order and tinted mist for each region, blending between levels of detail (or an ordered dither), smoothing between tiles, and stage marks and thinner mist for players who cannot rely on colour. It is [docs/REVEAL.md](docs/REVEAL.md).
- **Comfort and access settings**: field of view, turn speed, head bob, a fixed horizon, reduced motion, high contrast, stage marks, volume, language and rebindable keys, with keyboard, mouse, gamepad and touch controls.
- **One command line** that operates any game folder without a browser, so an agent can author, test, play, render and export a game from a shell ([docs/CLI.md](docs/CLI.md)), and a small supported surface for using the engine without the studio ([docs/COMPOSING.md](docs/COMPOSING.md)).
- **Export**, a standalone game of static files, a desktop folder that opens by double-click, and a public static site that lists every game and plays from a link, on a phone too ([docs/EXPORT.md](docs/EXPORT.md)).
- **Games**, each a complete folder under `games/` ([games/README.md](games/README.md)), among them the starter game, `games/starter/`; and two skeletons to start from, `templates/blank/` and `templates/first-route/`.

## Run the studio

Node 24 or newer is the only requirement to run and test. The source is TypeScript that Node and the development server run directly, so there is no build step while working.

```bash
node tools/serve.mjs
```

Then open `http://127.0.0.1:5173/`. The server listens on this machine only; pass a port as an argument or set `PORT` to change it. The studio opens the game the address names, `?game=<id>`, and the default game (`studio.json`) when it names none; a picker in the header lists the games under `games/`, and an address that names a game that is not there says so in the page, with the games there are as links. The header stays on one row down to 720 px wide and wraps on purpose below it. Open loads a `project.json`, and Open folder loads a project with its maps, string tables and art; Save writes them back.

```bash
npm ci
```

`npm ci` installs the locked tools for type checking and reproducible PNG generation. [CLI setup](docs/CLI.md)

## Play

The Playtest workshop runs the open project as a game, and follows your edits.

| Action | Top-down | First person |
|---|---|---|
| Move | W A S D or the arrow keys, one tile at a time | W and S walk, A and D strafe |
| Turn | not used | arrow keys Left and Right, Q and E, or the mouse after you click the picture |
| Switch view | V or the button | V or the button |
| Interact | F | F |
| Pause menu | Tab or P | Tab or P |

Enter, Space or E moves a dialogue box on. A battle takes the keyboard, a gamepad or the on-screen touch buttons. Stand on a beacon to raise the ground around it toward full colour. The full controls, the Tools panel, saves and the console hooks are in [docs/handbook/playtest.md](docs/handbook/playtest.md). Keys can be rebound in Settings, except V and Escape ([docs/handbook/settings.md](docs/handbook/settings.md)).

An exported game plays with the keyboard, mouse look and a gamepad. Its pause menu (Tab or P) has a Settings screen for the view at start, comfort, stage marks, language and sound, kept for that game in the browser; it has no saves, party screens or heads-up display ([ARCHITECTURE.md](docs/ARCHITECTURE.md), "The player"), and starts in the language the address, its settings, the browser or the project chooses, in that order ([EXPORT.md](docs/EXPORT.md)).

## Make a game

Start from the tutorial, [docs/handbook/tutorial.md](docs/handbook/tutorial.md). A game is a folder under `games/` with a `project.json`, its map files, string tables, art and a README ([games/README.md](games/README.md), [docs/PROJECT_FORMAT.md](docs/PROJECT_FORMAT.md)). From a shell, a game is named by its id:

```bash
node tools/frontier.mjs new blank my-game --name "My Game"
node tools/frontier.mjs validate my-game
node tools/frontier.mjs render my-game --view firstperson --explore 1 --out renders/look.png
node tools/frontier.mjs test my-game
node tools/frontier.mjs studio my-game
```

`new` makes `games/my-game/` from a skeleton, or from any game with `new --from starter my-game`. `validate` reports every problem in the project, `test` runs every check on the folder, `render` draws one frame of either view, `play` replays a recording, `studio` opens the studio on the game, and `list` shows every game. All of them take `--json`. See [docs/CLI.md](docs/CLI.md).

## Export

```bash
node tools/frontier.mjs export starter out/starter
node tools/frontier.mjs package starter out/starter-desktop
```

The first writes the game as static files any web server can host (`node tools/frontier.mjs serve starter` serves such an export). The second turns it into a folder with one self-contained `game.html`, launchers for macOS, Linux and Windows, and a small Node server. Every asset in an export needs a provenance record, and the export carries a credits page ([docs/EXPORT.md](docs/EXPORT.md), [docs/ORIGINALITY.md](docs/ORIGINALITY.md)).

## Test

```bash
npm run check
```

`npm run check` is the gate. It prints one line per check, `ok`, `FAIL` or `skip`, and a skip is never a pass. [docs/CLI.md](docs/CLI.md), "The gate", lists the checks.

| Command | Does |
|---|---|
| `npm test` | Runs the tests only. |
| `npm run typecheck` | Runs the type checker only. |
| `npm run ci` | Runs the gate on a clean export of the last commit and refuses any skip. |
| `npm run bench` | Times both views against their frame budget ([docs/PERFORMANCE.md](docs/PERFORMANCE.md)). |
| `node tools/golden.mjs` | Compares the golden frames of both views; `--record` re-records them on purpose. |
| `node tools/doc-links.mjs` | Checks that every relative link in the Markdown resolves. |

Enable the pre-push hook once per clone with `git config core.hooksPath .githooks`; it runs the clean-export gate for every commit pushed. Nothing runs on hosted runners. How to work in the repository is [AGENTS.md](AGENTS.md).

## Where things are

| Folder | Holds |
|---|---|
| `src/` | The engine and the studio, in layers ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)); each layer has its own guide, indexed in [src/README.md](src/README.md). |
| `tools/` | The server, the gate, export and packaging, the command line, and the other tools ([tools/README.md](tools/README.md)). |
| `tests/` | The tests, the golden frames and the reveal table ([docs/TESTING.md](docs/TESTING.md)). |
| `games/` | Every game, one folder each, and its own README ([games/README.md](games/README.md)). |
| `templates/` | The skeletons a new game starts from: blank and first-route. |
| `studio.json` | The one place the default game is named. |
| `assets/` | The engine's own bundled assets, with their provenance. |
| `docs/` | Every document; [docs/README.md](docs/README.md) indexes them and says what each owns. |
| `index.html`, `player.html` | The studio page and the page an exported game runs. |

The documents that matter first:

- [docs/handbook/README.md](docs/handbook/README.md): the creator's handbook, a tutorial and a page for each workshop.
- [docs/VISION.md](docs/VISION.md): what a finished game feels like.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the layers and the rules between them.
- [docs/DECISIONS.md](docs/DECISIONS.md): what is settled and what is still open.
- [docs/BACKLOG.md](docs/BACKLOG.md): every planned piece of work, mirrored as GitHub issues ([docs/ISSUES.md](docs/ISSUES.md) maps keys to numbers); [TODO.md](TODO.md) names the next ones.
- [AGENTS.md](AGENTS.md): how to work in this repository.

## Licence

Everything here is under the [Apache License 2.0](LICENSE): the studio, the engine, the tools, the documents, and the games, art, text and data under `games/` and `templates/`. You may use, change, fork and sell it, including in closed-source and commercial games, provided you keep the licence and the [NOTICE](NOTICE) with what you pass on and say what you changed. A game you make with the studio is yours: only the engine files it ships carry these terms. Decision D-01 in [docs/DECISIONS.md](docs/DECISIONS.md) gives the reasons.
