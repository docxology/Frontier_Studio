# Frontier Studio

A workshop for building creature-collecting adventure games in which the world is not fully there until you have been to it.

Frontier Studio is a studio and an engine, in plain TypeScript with no build step. A **game** is a folder of plain data under `games/`: maps, regions, creatures, moves, dialogue, text in more than one language and art. The studio opens any game, lets you edit it beside a live playtest and exports it as a standalone game; one command line does the same from a shell. Every game is drawn three ways from one simulation: from above, from a camera behind the player (chase), and from the player's own eyes (first person). **Play** one from a link by building the public site, which puts every game on a page that runs on a phone too (`node tools/frontier.mjs site`, [docs/EXPORT.md](docs/EXPORT.md)), or run the studio on your machine. **Start a game of your own** with `node tools/frontier.mjs new blank my-game`, then follow the [tutorial](docs/handbook/tutorial.md). Everything here is under the [Apache License 2.0](#licence).

**Play the games in a browser, with nothing to install:** <https://docxology.github.io/Frontier_Studio/>. The page lists every game under `games/`, and each plays from its link on a computer or a phone.

**Read the two books, as PDFs kept in this repository:** [the architecture paper](docs/manuscript/Frontier_Studio_Architecture/output/pdf/architecture.pdf), a technical account of how the studio is built, and [the Player Handbook](docs/manuscript/Frontier_Studio_Handbook/output/pdf/handbook.pdf), a storybook guide to playing a Frontier game. The site carries both as well: [architecture.pdf](https://docxology.github.io/Frontier_Studio/manuscripts/architecture.pdf) and [handbook.pdf](https://docxology.github.io/Frontier_Studio/manuscripts/handbook.pdf). Both are archived with a DOI: the paper at [10.5281/zenodo.24690125](https://doi.org/10.5281/zenodo.24690125) and the handbook at [10.5281/zenodo.24690127](https://doi.org/10.5281/zenodo.24690127); [CITATION.cff](CITATION.cff) says how to cite them.

The [reproducible companion](docs/manuscript/README.md#repository-companion) is a short, buildable walkthrough of the shared simulation and its three views.

This page is the front door: what the repository is, how to run the studio, play, make a game, export it and test the code, and where every document lives. It does not explain the design or the formats; each section links to the document that does.

Three ideas define every game made here:

1. **One world, three views.** The game is a tile world seen from above, in the manner of handheld games of the 1990s. One button steps through three views of the same place: top-down, chase and first person (the keys 1, 2 and 3 choose one). Nothing in the game changes when you switch; only the camera does ([docs/TRIPLE_VIEW.md](docs/TRIPLE_VIEW.md)).
2. **Exploration is the art direction.** Ground nobody has visited is coarse, misty and gray. As it is explored it sharpens and clears, then takes on a single colour, then the whole wheel, then a metallic sheen.
3. **A studio, not one game.** Maps, regions, creatures, moves, dialogue and art are data in a game folder. The studio is generic: it opens whichever game it is told to, edits it and exports it as a standalone game.

[docs/VISION.md](docs/VISION.md) says what a finished game feels like.

## What is here

- **The studio**, a web page of workshops around a live playtest: Playtest, Maps, Regions and reveal, Creatures, Moves, Dialogue and events, Encounters, Art and Export (which writes a standalone game, a desktop folder or a site; the same files come from the command line). A new game is made from the game list or the command line. The creator's guide is the [handbook](docs/handbook/README.md).
- **The game engine**, plain TypeScript with no outside dependencies: several maps joined by warps, walking tile to tile from above and freely on the ground (from behind the player or from their eyes), walls with heights, turn-based battles with capture ("Attune"), switching, running, bag items and challengers of three skill levels, staged on the ground in first person, rest points and recovery after a lost battle, growth, items, tasks, events, flags and deeds, text in more than one language, saved games with an autosave, recordings that replay exactly, and sound that follows the reveal. Its structure is [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); its rules are [docs/RULES.md](docs/RULES.md) and [docs/SCRIPTS.md](docs/SCRIPTS.md).
- **The reveal**, the one function that turns how well a place is known into how it looks: detail, mist, saturation, open hues and metallic sheen, with a colour order and tinted mist for each region, blending between levels of detail (or an ordered dither), smoothing between tiles, and stage marks and thinner mist for players who cannot rely on colour. It is [docs/REVEAL.md](docs/REVEAL.md).
- **Comfort and access settings**: field of view, turn speed, head bob, a fixed horizon, reduced motion, high contrast, stage marks, volume, language and rebindable keys, with keyboard, mouse, gamepad and touch controls.
- **One command line** that operates any game folder without a browser, so an agent can author, test, play, render and export a game from a shell ([docs/CLI.md](docs/CLI.md)), and a small supported surface for using the engine without the studio ([docs/COMPOSING.md](docs/COMPOSING.md)).
- **Export**, a standalone game of static files, a desktop folder that opens by double-click, and a public static site that lists every game and plays from a link, on a phone too ([docs/EXPORT.md](docs/EXPORT.md)). The exported player waits for a first tap or key behind a start card, has a pause menu with Settings, sound where the browser has Web Audio, touch controls and whole-pixel scaling.
- **Games**, each a complete folder under `games/` ([games/README.md](games/README.md)): the starter game, `games/starter/` (the default, named in `studio.json`), `games/saltwrack/`, a small hand-written game to fork, `games/tickwood/`, the feature showcase, and `games/cairnpost/`, a game with no battles; and three skeletons to start from, `templates/blank/`, `templates/first-route/` and `templates/no-battles/`. `node tools/frontier.mjs list` prints every game.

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

| Action | Top-down | Chase and first person |
|---|---|---|
| Move | W A S D or the arrow keys, one tile at a time | W and S walk, A and D strafe |
| Turn | not used | arrow keys Left and Right, Q and E, or the mouse after you click the picture |
| Switch view | V or the button steps top-down, chase, first person; 1, 2 or 3 choose one | the same |
| Interact | F | F |
| Pause menu | Tab or P | Tab or P |

Enter, Space or E moves a dialogue box on. A battle takes the keyboard, a gamepad or the on-screen touch buttons. Stand on a beacon to raise the ground around it toward full colour. The full controls, the Tools panel, saves and the console hooks are in [docs/handbook/playtest.md](docs/handbook/playtest.md). Keys can be rebound in Settings, except V, 1, 2, 3 and Escape ([docs/handbook/settings.md](docs/handbook/settings.md)).

An exported game plays with the keyboard, mouse look, a gamepad and touch controls. It waits for a first tap or key before it starts, and again after its page was hidden. Its pause menu (Tab or P, a pad's Start, or the touch Menu button) has Party, Bag, Index, Journal, Storage, Save and Settings screens (the last for the view at start, comfort, stage marks, contrast, the prompt and heads-up display, keys, language and sound, kept for that game in the browser); the game is autosaved, and the page tells a screen reader what the game says ([ARCHITECTURE.md](docs/ARCHITECTURE.md), "The player"). Which language and view it starts in is in [EXPORT.md](docs/EXPORT.md).

## Make a game

Start from the tutorial, [docs/handbook/tutorial.md](docs/handbook/tutorial.md). A game is a folder under `games/` with a `project.json`, its map files, string tables, art and a README ([games/README.md](games/README.md), [docs/PROJECT_FORMAT.md](docs/PROJECT_FORMAT.md)). From a shell, a game is named by its id:

```bash
node tools/frontier.mjs new blank my-game --name "My Game"
node tools/frontier.mjs validate my-game
node tools/frontier.mjs render my-game --view firstperson --explore 1 --out renders/look.png
node tools/frontier.mjs test my-game
node tools/frontier.mjs studio my-game
```

`new` makes `games/my-game/` from a skeleton, or from any game with `new --from starter my-game`. `validate` reports every problem in the project, `test` runs every check on the folder, `render` draws one frame of any of the three views (`--map NAME` draws another map of the game), `play` replays a recording, `studio` opens the studio on the game, `list` shows every game and `coverage` says which features of the format a game uses. All of them take `--json`. See [docs/CLI.md](docs/CLI.md), which lists every command and option.

## Export

```bash
node tools/frontier.mjs export starter out/starter
node tools/frontier.mjs package starter out/starter-desktop
node tools/frontier.mjs site
```

The first writes the game as static files any web server can host (`node tools/frontier.mjs serve starter` serves such an export). The second turns it into a folder with one self-contained `game.html`, launchers for macOS, Linux and Windows, and a small Node server. The third builds a public static site into `dist/site`: a landing page, every game under `/games/<id>/`, the studio under `/studio/` and the licence; publishing it is an ordinary push of that folder to a `gh-pages` branch, and the tool never contacts GitHub. Every asset in an export needs a provenance record, and the export carries a credits page, `LICENSE` and `NOTICE` ([docs/EXPORT.md](docs/EXPORT.md), [docs/ORIGINALITY.md](docs/ORIGINALITY.md)).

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
| `npm run bench` | Times the three views against their frame budget ([docs/PERFORMANCE.md](docs/PERFORMANCE.md)). |
| `node tools/golden.mjs` | Compares the golden frames of all three views; `--record` re-records them on purpose. |
| `node tools/doc-links.mjs` | Checks that every relative link in the Markdown resolves. |
| `npm run backlog` | Parses and checks the backlog without touching GitHub. |

Enable the pre-push hook once per clone with `git config core.hooksPath .githooks`; it runs the clean-export gate for every commit pushed. Nothing runs on hosted runners. New here? [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) takes a clone to a green gate in five commands and to a first change; the rules for working in the repository are [AGENTS.md](AGENTS.md).

## Where things are

| Folder | Holds |
|---|---|
| `src/` | The engine and the studio, in layers ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)); each layer has its own guide, indexed in [src/README.md](src/README.md). |
| `tools/` | The server, the gate, export and packaging, the command line, and the other tools ([tools/README.md](tools/README.md)). |
| `tests/` | The tests, the golden frames and the reveal table ([docs/TESTING.md](docs/TESTING.md)). |
| `games/` | Every game, one folder each, and its own README ([games/README.md](games/README.md)). |
| `templates/` | The skeletons a new game starts from: `blank`, `first-route` and `no-battles`. |
| `studio.json` | The one place the default game is named. |
| `assets/` | The engine's own bundled assets, with their provenance. |
| `docs/` | Every document, the handbook and the two manuscripts; [docs/README.md](docs/README.md) indexes them and says what each owns. |
| `LICENSE`, `NOTICE` | The Apache License 2.0 and its notice. |
| `index.html`, `player.html` | The studio page and the page an exported game runs. |

The documents that matter first:

- [docs/handbook/README.md](docs/handbook/README.md): the creator's handbook, a tutorial and a page for each workshop.
- [docs/VISION.md](docs/VISION.md): what a finished game feels like.
- [docs/TRIPLE_VIEW.md](docs/TRIPLE_VIEW.md): the three views and how they fit together.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the layers and the rules between them.
- [docs/DECISIONS.md](docs/DECISIONS.md): what is settled and what is still open.
- [docs/manuscript/README.md](docs/manuscript/README.md): the two manuscripts, a technical paper and a player's handbook, and how they are rendered.
- [docs/BACKLOG.md](docs/BACKLOG.md): every planned piece of work, mirrored as GitHub issues ([docs/ISSUES.md](docs/ISSUES.md) maps keys to numbers); [TODO.md](TODO.md) names the next ones.
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md): from a clone to a green gate and a first change.
- [AGENTS.md](AGENTS.md): how to work in this repository.
- [CHANGELOG.md](CHANGELOG.md): release history and unreleased changes (newest release 0.1.0).

## Licence

Everything here is under the [Apache License 2.0](LICENSE): the studio, the engine, the tools, the documents, and the games, art, text and data under `games/` and `templates/`. You may use, change, fork and sell it, including in closed-source and commercial games, provided you keep the licence and the [NOTICE](NOTICE) with what you pass on and say what you changed. A game you make with the studio is yours: only the engine files it ships carry these terms. Decision D-01 in [docs/DECISIONS.md](docs/DECISIONS.md) gives the reasons.

## Release history and DOI roles

The latest software release is [v0.1.0](https://github.com/docxology/Frontier_Studio/releases/tag/v0.1.0)
from 30 November 2026. The [changelog](CHANGELOG.md) lists `2026.12.29` as
planned. This development version appears in `package.json`, `pyproject.toml`
and the top-level `version` in `CITATION.cff`. The separate `manuscriptVersion`
in `package.json` pins both books to their published edition, `0.1.0`.

The two Zenodo records expose both a concept DOI (always resolves to the latest
archived version) and a version DOI (the exact `0.1.0` edition). The README links
above use the concept DOIs `10.5281/zenodo.24690125` (architecture paper) and
`10.5281/zenodo.24690127` (Player Handbook). `CITATION.cff` records the exact
version DOIs `10.5281/zenodo.24690126` and `10.5281/zenodo.24690128` in `doi`,
with the matching concept DOIs in `url`; cite the version DOI when you need to
pin the archived `0.1.0` text and the concept DOI for the latest version.
