# The creator's handbook

This handbook is for someone making a game with Frontier Studio, a creature-collecting adventure whose world sharpens and takes on colour as the player explores it. It covers the studio window and every workshop in it, how to design for the reveal, and which parts of a project no workshop edits. It assumes you can run a command in a terminal and edit a text file. It does not define the project format, the rules, the scripts or the reveal, which have their own documents, and it does not cover how to change the engine. [The repository's README](../../README.md) says how to run the studio.

A project is plain data: a `project.json` and the map files, string tables and art it names. The studio's workshops and your text editor change the same files, and so can an agent using the command line tools. Each page says what the studio does and also how to do the same by hand.

## Start here

1. [Tutorial: your first route](tutorial.md). From a blank project to a small game with one route, three creatures and a beacon, exported. It is meant to fit in a first hour.
2. [Designing for the reveal](designing-for-the-reveal.md). Read it before you draw: art that reads in gray, in one hue and in full colour; choosing and ordering hues for neighbouring regions; pacing deeds so colour stays a reward.
3. [The starter game](starter-game.md). A whole small game made in the studio, start to ending: its maps, a dozen creatures, six people to battle, eight tasks, the two puzzles that use one view each, how it is built from a description and how a recording of the whole game is made.

## The workshops

The studio is a column of workshops down the left of the page, with the open project's header across the top. There are eight workshops and a ninth, Export, that is planned.

| Workshop | Page | What it is for |
|---|---|---|
| Playtest | [playtest.md](playtest.md) | Play the open project in either view, with tools for testing it, saves and recordings. |
| Maps | [maps.md](maps.md) | Paint tiles, collision, regions and encounter zones; create maps; set the start. |
| Regions and reveal | [regions.md](regions.md) | Name and colour regions, set the order colours arrive in, tint the mist, and tune the reveal curves. |
| Creatures | [creatures.md](creatures.md) | Species: hue, stats and moves. |
| Moves | [moves.md](moves.md) | Moves, their effects and the hue chart. |
| Dialogue and events | [story.md](story.md) | Flags, tasks, events and the scripts of people and signs. |
| Encounters | [encounters.md](encounters.md) | What lives in each zone: tables, odds and a walk. |
| Art | [art.md](art.md) | Draw tile art, assign it to tile kinds, check it across the reveal and keep its provenance. |
| Export (planned) | none | Shows what it will do and edits nothing. Export from the command line, and turn an export into a desktop folder that opens by double-click ([EXPORT.md](../EXPORT.md), [CLI.md](../CLI.md)). |

Settings are not a workshop but a drawer opened from the header: [settings.md](settings.md) covers keys, first-person comfort, accessibility, the game's language and sound.

## The studio window

**The header.** From left to right:

- The project's name, and a dot while there are changes that are not saved.
- The **validation button**, which reads **Valid** or the number of problems. It opens the validation panel.
- **Undo** and **Redo**. Their tooltips name the step they would take. The keys are Ctrl or Cmd Z, Shift Ctrl or Cmd Z and Ctrl Y, and they are ignored while you are typing in a field. Every edit in every workshop is an undo step, up to 200 of them; opening another project forgets them.
- **Open**, **Open folder**, **Save**, and **Settings**.

The header's rule and accent colour start gray and take their colour from the hues of the open project's regions.

**Open and Save.**

- **Open** (Ctrl or Cmd O) reads one `project.json`. A project that lists map files shows those files as missing, because only that one file is read: use **Open folder** for it. Save then writes back to the file that was opened where the browser allows it, and otherwise downloads it.
- **Open folder** reads a project's folder: `project.json`, the map files it lists, the string tables of its languages and the art its tilesets name with its provenance record. The folder is the one that holds `project.json`. A missing image or record is a note and the project still opens, drawn with the procedural textures.
- **Save** (Ctrl or Cmd S) writes only the files that changed (formatting alone does not count): the map files, the string tables, `project.json` and the art. With a folder opened and a browser that lets a page write into folders, they go into the folder, and a project's maps that are no longer listed are left in it. Otherwise each changed file is downloaded by itself and a message beside Save says where to put it. The message also says when the art was refused ([art.md](art.md)).
- The studio opens the game its address names (`?game=<id>`, else the default game) when the page loads, with a game picker in the header, and asks before an Open or Open folder would lose unsaved changes. The page also asks before it is closed with unsaved changes.

**The validation panel.** Click the validation button. The panel lists every problem the project has, with the path into the file, and the warnings, grouped by the workshop that owns each, errors before warnings and each row marked **Problem** or **Warning**. Each row is a button that opens its workshop with the item in focus. The panel opens by itself when a project is opened with problems, and closes when the project becomes valid. A project with a problem does not start in the Playtest.

Problems in fields that no workshop owns (the project's id and name, its starting party, its items, its languages, its player sprite and its encounter tables) are listed under the heading **Project** without a link. The warnings are legal things that are probably not meant, and none stops the game:

| Warning | Page |
|---|---|
| A move no species knows | [moves.md](moves.md) |
| A species with no move of its own hue; a species no one can meet | [creatures.md](creatures.md) |
| A map no warp leads to from the start map | [maps.md](maps.md) |
| A tileset no map uses | [art.md](art.md) |
| A region no tile belongs to; touching regions whose hues are hard to tell apart | [regions.md](regions.md) |

A generated world gets only the first three kinds of warning.

**Errors.** A failure while the studio is open appears in a banner under the header. An uncaught error in the page is added to a list headed **Errors** with a count, and a **Clear** button.

## What no workshop edits

These parts of a project are written by hand or with the command line, and each is described in the document named.

| Part | Where it is described |
|---|---|
| People, signs, items and doors standing on a map (`entities`), challengers, warps between maps, heights | [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) |
| Tile kinds' flags and colours, a tileset's sprites, edges and roofs, the player's sprite | [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) |
| Items (`items`), the form a species changes into (`becomes`), the starting party | [RULES.md](../RULES.md), [PROJECT_FORMAT.md](../PROJECT_FORMAT.md) |
| Languages and string tables | [PROJECT_FORMAT.md](../PROJECT_FORMAT.md), [settings.md](settings.md) |
| The reveal's `detail` field | [regions.md](regions.md) |
| Export, and the desktop folder | [EXPORT.md](../EXPORT.md), [CLI.md](../CLI.md) |

## How to read the pages

- **Numbers that live in the code** are named with the file they come from and are not copied, so they cannot drift. Where a number is shown it is a worked example, and `tests/handbook.test.ts` recomputes it.
- **By hand** sections give the same change as a workshop makes, as an edit and a command, because the studio and your editor change the same files.
- **A "does not do" list** on a page names what the workshop leaves to you, so a missing control is not a mystery.
- The list of known gaps in the studio and engine is [TODO.md](../../TODO.md).

## The reference documents

The handbook explains. These define:

- [PROJECT_FORMAT.md](../PROJECT_FORMAT.md): every field of a project and a map file.
- [REVEAL.md](../REVEAL.md): the exploration-to-appearance contract.
- [RULES.md](../RULES.md): the numbers behind creatures, moves, battles, capture, items and growth.
- [SCRIPTS.md](../SCRIPTS.md): flags, tasks and scripted events.
- [CLI.md](../CLI.md): the command line tools.
- [EXPORT.md](../EXPORT.md): what an exported game contains.
- [ORIGINALITY.md](../ORIGINALITY.md): the rule that everything in a game is your own.

Changing the engine, its tests and its gate, including the recordings, golden frames and the local gate that runs before every push, is covered in [AGENTS.md](../../AGENTS.md).
