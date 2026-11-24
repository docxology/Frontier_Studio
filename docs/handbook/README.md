# The creator's handbook

This handbook is for someone making a game with Frontier Studio: a creature-collecting adventure whose world sharpens and takes on colour as the player explores it. It assumes you can run a command in a terminal and edit a text file. It does not assume you have read the rest of `docs/`, though the pages point there for the exact definitions.

A project is plain data: a `project.json` and the map files and art it names. The studio's workshops and your text editor change the same files, and so can an agent using the command line tools. Each page says what the studio does and also how to do the same by hand.

## Start here

1. [Tutorial: your first route](tutorial.md). From a blank project to a small game with one route, three creatures and a beacon, exported. It is meant to fit in a first hour.
2. [Designing for the reveal](designing-for-the-reveal.md). Read it before you draw: art that reads in gray, in one hue and in full colour; choosing hues for neighbouring regions; pacing deeds so colour stays a reward.

## One page for each workshop

The studio is a row of workshops down the left of the page. These pages cover the ones that exist.

| Workshop | Page | What it is for |
|---|---|---|
| Playtest | [playtest.md](playtest.md) | Walk the open project in either view, with tools for testing it. |
| Maps | [maps.md](maps.md) | Paint tiles, collision, regions and encounter zones; set the start. |
| Creatures | [creatures.md](creatures.md) | Species: hue, stats and moves. |
| Moves | [moves.md](moves.md) | Moves, their effects and the hue chart. |
| Art | [art.md](art.md) | Draw tile art and check how it reads across the reveal. |

Pages for the workshops still to be built (Regions and reveal, Dialogue and events, Encounters and Export) are to come, and will be added when each exists. Until then the tutorial and the pages above show the by-hand way for what those workshops will do.

## How to read the pages

- **What the studio does** comes from reading the code that builds each screen. This handbook was written without access to a browser, so none of the studio descriptions were walked through. The tutorial's by-hand track is the one that was run, step by step, and its output is real.
- **Where the studio cannot yet do something**, the page says so and gives the by-hand way. The list of known gaps is in [TODO.md](../../TODO.md). The ones that matter to a creator: saving art from the art workshop is not wired, opening a folder does not load its art into the art workshop, and battles have no screen yet.
- **Numbers that live in the code** are named, with the file they come from, and are not copied here, so they cannot drift. Where a number is shown, it is a worked example, and the tests in `tests/handbook.test.ts` recompute it.

## The reference documents

The handbook explains. These define:

- [PROJECT_FORMAT.md](../PROJECT_FORMAT.md): every field of a project and a map file.
- [REVEAL.md](../REVEAL.md): the exploration-to-appearance contract.
- [RULES.md](../RULES.md): the numbers behind creatures, moves and battles.
- [SCRIPTS.md](../SCRIPTS.md): flags, tasks and scripted events.
- [CLI.md](../CLI.md): the command line tools.
- [EXPORT.md](../EXPORT.md): what an exported game contains.
- [ORIGINALITY.md](../ORIGINALITY.md): the rule that everything in a game is your own.
