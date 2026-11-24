# Frontier Studio

A workshop for building creature-collecting adventure games in which the world is not fully there until you have been to it.

Three ideas define every game made here:

1. **One world, two views.** The game is a tile world seen from above, in the manner of handheld games of the 1990s. One button stands the same world up around you in first person. Nothing in the game changes when you switch; only the camera does.
2. **Exploration is the art direction.** Ground nobody has visited is coarse, misty and gray. As it is explored it sharpens and clears, then takes on a single colour, then the whole wheel, then a metallic sheen.
3. **A studio, not one game.** Maps, regions, creatures, moves, dialogue and art are data in a project. The studio edits projects and exports them as standalone games.

## Where it stands

The repository is a working skeleton. It runs: you can walk a seeded sample world in either view and watch it reveal itself. Every editor in the studio is still to be built, and the work is laid out as issues.

- [docs/handbook/README.md](docs/handbook/README.md): the creator's handbook, a tutorial and a page for each workshop.
- [docs/VISION.md](docs/VISION.md): what a finished game feels like.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the layers and the rules between them.
- [docs/REVEAL.md](docs/REVEAL.md): the exploration-to-appearance contract.
- [docs/PROJECT_FORMAT.md](docs/PROJECT_FORMAT.md): what a project is.
- [docs/DECISIONS.md](docs/DECISIONS.md): what is settled and what is still open.
- [docs/ORIGINALITY.md](docs/ORIGINALITY.md): the rule that everything here is our own.
- [docs/BACKLOG.md](docs/BACKLOG.md): every planned piece of work, mirrored as GitHub issues ([docs/ISSUES.md](docs/ISSUES.md) maps keys to numbers).
- [AGENTS.md](AGENTS.md): how to work in this repository.

## Run it

Node 24 or newer is the only requirement to run and test. The source is TypeScript that Node and the development server run directly, so there is no build step while working.

```bash
node tools/serve.mjs
```

Then open `http://127.0.0.1:5173/`. Walk with WASD or the arrow keys, press V (or the button) to switch views, and stand on a beacon to open a region's full colour.

```bash
npm ci
```

```bash
npm run check
```

`npm ci` installs the TypeScript compiler, which the gate uses for type checking. `npm run check` is the gate: layer rules, asset records, backlog consistency, tests, a static build, and types.

## Licence

No licence has been chosen; the repository is private and all rights are reserved until decision D-01 is made.
