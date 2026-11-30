# Vibelandia Frontier

**FractiAI / Player 1 working game fork.** This folder is for free modification while a separate FractiAI copy of the studio repo is set up. Forked from [`saltwrack`](../saltwrack/README.md); change maps, creatures, strings and `project.json` here without touching the other games.

A game folder for Frontier Studio: a fork of saltwrack. It is complete and self-contained: `project.json` (the project, [format](../../docs/PROJECT_FORMAT.md)), `maps/`, `art/` with its provenance record, `strings/` and `recordings/`. Edit it in the studio or by hand; every command below takes this folder or its id.

## Commands

Run these from the repository root.

Check the project:

```
node tools/frontier.mjs validate vibelandia
```

Run every check: project, strings, art records, every recording replayed against its digest:

```
node tools/frontier.mjs test vibelandia
```

Replay a recording:

```
node tools/frontier.mjs play vibelandia <recording.json>
```

Draw a frame to a PNG:

```
node tools/frontier.mjs render vibelandia --view topdown --out vibelandia.png
```

Play the exported game in a browser:

```
node tools/frontier.mjs serve vibelandia
```

Open the studio on this game:

```
node tools/frontier.mjs studio vibelandia
```

Export a standalone game into out/:

```
node tools/frontier.mjs export vibelandia
```

Package the export as a desktop folder:

```
node tools/frontier.mjs package vibelandia
```

Fork it into games/<new-id>/:

```
node tools/frontier.mjs new --from vibelandia <new-id>
```

The command line is described in [docs/CLI.md](../../docs/CLI.md).
