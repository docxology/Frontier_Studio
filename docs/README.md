# Documents

This page indexes every document under `docs/`, the handbook in `docs/handbook/` and the manuscripts in `docs/manuscript/`, and says what each one owns. Each fact is told once, in its owner; every other document links to the owner instead of repeating it. It does not hold any of those facts itself. The repository's front door is [../README.md](../README.md), and the rules for working in it are [../AGENTS.md](../AGENTS.md).

## Where to start

| If you want to | Read |
|---|---|
| Know what the project is and how to run it | [../README.md](../README.md) |
| Feel what a finished game is like | [VISION.md](VISION.md) |
| Make a game | [handbook/tutorial.md](handbook/tutorial.md), then [handbook/README.md](handbook/README.md) |
| Understand the code | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Understand the three views | [TRIPLE_VIEW.md](TRIPLE_VIEW.md) |
| Put the games on a public site | [EXPORT.md](EXPORT.md), "A public site" |
| Read the technical paper or the player's handbook | [Manuscripts](manuscript/README.md) |
| Use the engine from your own program, or extend it | [COMPOSING.md](COMPOSING.md), then [API.md](API.md) |
| Make a first change | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Change the code | [../AGENTS.md](../AGENTS.md), then [TESTING.md](TESTING.md) |
| Read version history | [../CHANGELOG.md](../CHANGELOG.md), then [releases/v0.1.0.md](releases/v0.1.0.md) |

## Design

| Document | Owns |
|---|---|
| [VISION.md](VISION.md) | The feeling of a finished game and the three pillars: one world in three views, exploration as art direction, a studio rather than one game. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | The layers of `src/` and what each holds, the three seams, the simulation step and its events, the views, the studio's structure, the player, and the tools. |
| [TRIPLE_VIEW.md](TRIPLE_VIEW.md) | The three views (top-down, chase, first person): how the player switches between them, the chase camera and its constants, what each view draws and shows, transitions, how recordings, saves and digests carry the view, and the tests that hold it. |
| [DECISIONS.md](DECISIONS.md) | Each settled decision with its reason and consequences, the licence (D-01) among them. |
| [ORIGINALITY.md](ORIGINALITY.md) | The rule that nothing comes from an existing game, and how provenance records enforce it. |

## Reference

| Document | Owns |
|---|---|
| [REVEAL.md](REVEAL.md) | The exploration-to-appearance contract: its input, the five parameters and five stages, how colours are applied, the invariants, tuning, knowledge for things, sound, region palettes, soft borders, and reveal without colour vision. |
| [RULES.md](RULES.md) | The formulas for creatures, stats, experience, moves, the party, change of form, items, knowledge, battles, resting and capture, and which of them a game may tune (the rules block and the difficulty presets). |
| [SCRIPTS.md](SCRIPTS.md) | Flags, counters, conditions, script steps (including staged moments), tasks and events, and how scripts run and are validated. |
| [PROJECT_FORMAT.md](PROJECT_FORMAT.md) | Every field of a project and of a map file, text in more than one language, skeletons and new games, and migrations. |
| [project.schema.json](project.schema.json) | The project format as a JSON Schema, generated from `src/content/schema.ts` by `tools/schema.mjs`. |
| [CLI.md](CLI.md) | Every program under `tools/` and every npm script: the `frontier` command line that operates any game folder (each command, its options and its exit status), the gate and each of its checks, local CI and the pre-push hook, the tools that re-record, the manuscript tools. |
| [COMPOSING.md](COMPOSING.md) | The supported surface for using the engine without the studio, which of its names are stable and which experimental, the one-file bundle, with examples a test runs, and the extension points: a new view, tile kind, script step, world generator, workshop or generated game. |
| [API.md](API.md) | Every export of the engine with its signature, its one-line comment and whether it is stable or experimental, written from `src/engine/index.ts` by `tools/api-docs.mjs`. |
| [EXPORT.md](EXPORT.md) | What an export writes and what the exported player does, the provenance and credits it carries, the desktop folder made from it, and the public static site and how it is published. |
| [PERFORMANCE.md](PERFORMANCE.md) | The frame budget, how it is measured, what was measured for the three views, and why the renderers are fast. |
| [GL.md](GL.md) | The opt-in WebGL2 drawing of the top-down ground: what it draws and refuses, how it is generated from the reveal's numbers, what is held in Node and what only a browser can show, and how to compare it with the reference in Chrome. |
| [CONTRIBUTING.md](CONTRIBUTING.md) | The path from a clone to a first change: five commands to a green gate, how to pick an issue, the shape of a change, re-recording golden frames and recordings, rendering the manuscripts. The rules themselves are [../AGENTS.md](../AGENTS.md). |
| [TESTING.md](TESTING.md) | How the tests are organised and run (every test file, by area), their shared support code, and the stored references: the golden frames, the reveal table, the recordings and the parity references. |

## Plans

| Document | Owns |
|---|---|
| [BACKLOG.md](BACKLOG.md) | Every planned piece of work, as the source of the GitHub issues. |
| [ISSUES.md](ISSUES.md) | The table from backlog keys to issue numbers, generated by `tools/issues.mjs`. |

## The creator's handbook

[handbook/README.md](handbook/README.md) is the handbook's own index. It explains how to make a game; the reference documents above define it.

| Document | Owns |
|---|---|
| [handbook/README.md](handbook/README.md) | The handbook's index and how to read its pages. |
| [handbook/tutorial.md](handbook/tutorial.md) | A first hour: a blank project to a small exported game, in the studio and by hand. |
| [handbook/designing-for-the-reveal.md](handbook/designing-for-the-reveal.md) | Making art, regions and pacing that work across the stages. |
| [handbook/starter-game.md](handbook/starter-game.md) | The starter game: its maps, creatures, people, tasks and ending, how it is built from a description, and how its whole-game recordings are made. |
| [handbook/playtest.md](handbook/playtest.md) | The Playtest workshop: walking, saves, the Tools panel and the console hooks. |
| [handbook/maps.md](handbook/maps.md) | The Maps workshop. |
| [handbook/regions.md](handbook/regions.md) | The Regions and reveal workshop: region hues, colour order, mist tint and the reveal curves. |
| [handbook/creatures.md](handbook/creatures.md) | The Creatures workshop. |
| [handbook/moves.md](handbook/moves.md) | The Moves workshop and the hue chart. |
| [handbook/story.md](handbook/story.md) | The Dialogue and events workshop: flags, events, tasks and entity scripts as the studio edits them. |
| [handbook/encounters.md](handbook/encounters.md) | The Encounters workshop: zones, tables and the seeded walk that checks them. |
| [handbook/art.md](handbook/art.md) | The Art workshop and provenance for art. |
| [handbook/settings.md](handbook/settings.md) | The Settings drawer: keys, comfort, accessibility, language and sound. |

## The manuscripts

[manuscript/README.md](manuscript/README.md) is the manuscripts' own guide. Two manuscripts render to PDF through docxology/template; their numbers, figures and PDFs are bound to the code by `tools/manuscripts/` ([CLI.md](CLI.md), "The manuscripts"), so they say nothing that the code does not.

| Document | Owns |
|---|---|
| [manuscript/README.md](manuscript/README.md) | What the manuscripts are, their layout, the commands that check and render them, and the rules their text follows. |
| [manuscript/Frontier_Studio_Architecture/README.md](manuscript/Frontier_Studio_Architecture/README.md) | [The PDF](manuscript/Frontier_Studio_Architecture/output/pdf/architecture.pdf). The technical paper: one simulation and three views, the reveal contract, the layers, rules as data, the studio and how it is verified. |
| [manuscript/Frontier_Studio_Handbook/README.md](manuscript/Frontier_Studio_Handbook/README.md) | [The PDF](manuscript/Frontier_Studio_Handbook/output/pdf/handbook.pdf). The storybook player's guide to the paradigm and its games. |
| [manuscript/historical-review-pdfs/README.md](manuscript/historical-review-pdfs/README.md) | An archive of the two original review PDFs and their fingerprints. It is never edited. |

## Guides outside `docs/`

- [../README.md](../README.md): the front door.
- [../AGENTS.md](../AGENTS.md): how to work in the repository.
- [../TODO.md](../TODO.md): the next actions and the known gaps.
- [../games/README.md](../games/README.md): what a game folder is, the list of games, and how to fork one.
- [../src/README.md](../src/README.md): an index of the guide each layer of `src/` carries.
- [../tools/README.md](../tools/README.md): each tool, file by file.
- [../tests/README.md](../tests/README.md): each test file and what it checks.

## Which document owns what

When a fact changes, change its owner and check the documents that link to it.

| Fact | Owner |
|---|---|
| The reveal curves, stages, deeds' radii and amounts, sound parameters | [REVEAL.md](REVEAL.md) |
| Stats, damage, capture odds, experience, item effects | [RULES.md](RULES.md) |
| Fields of `project.json` and map files, language tables | [PROJECT_FORMAT.md](PROJECT_FORMAT.md) |
| Script steps and conditions | [SCRIPTS.md](SCRIPTS.md) |
| Which layer may import which, the step order, the event types | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Why a choice was made | [DECISIONS.md](DECISIONS.md) |
| Commands and options of the tools | [CLI.md](CLI.md), [EXPORT.md](EXPORT.md) |
| Frame budgets | [PERFORMANCE.md](PERFORMANCE.md) |
| The WebGL2 renderer: what it covers, its measure against the reference, the browser checklist | [GL.md](GL.md) |
| The three views, the chase camera, how the player switches views | [TRIPLE_VIEW.md](TRIPLE_VIEW.md) |
| Which language and view an exported game starts in | [PROJECT_FORMAT.md](PROJECT_FORMAT.md), "Text in more than one language" |
| The public site and how it is published | [EXPORT.md](EXPORT.md) |
| A game kept in a repository of its own (a submodule): which games the gate counts, pressing it out, publishing and tagging it | [EXPORT.md](EXPORT.md), "A game in its own repository" |
| The licence | [DECISIONS.md](DECISIONS.md) (D-01), [../LICENSE](../LICENSE) |
| Every test file and what its area covers | [TESTING.md](TESTING.md) |
| The path from a clone to a first change | [CONTRIBUTING.md](CONTRIBUTING.md) (the rules it points to are [../AGENTS.md](../AGENTS.md)) |
| The engine's exports, their signatures and stability | [API.md](API.md), written from the source; which are stable: [COMPOSING.md](COMPOSING.md) |
| What each workshop's screen offers | the workshop's page in the [handbook](handbook/README.md) |

## Repository standard

- [Documentation index](documentation-index.md) — index of standard and existing documents
- [Repository standard](repository-standard.md) — the docxology public-repository standard
- [Verification](verification.md) — reproducible commands and evidence
- Guides: [getting started](guides/getting-started.md), [testing](guides/testing.md), [manuscript rendering](guides/manuscript-rendering.md), [versioning and releases](guides/versioning-and-releases.md)

