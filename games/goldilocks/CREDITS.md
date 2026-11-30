# Goldilocks

Credits for the assets this game ships, from the provenance records kept with them.

## art/

- `goldilocks-tiles.png`
  - Origin: Drawn as data for this repository by an AI model (Claude Sonnet 5.5, Anthropic), pixel by pixel from rules and the game's own colours (ground, walls, the brass-pipped masts and the three dial faces from procedural drawing functions; figures, signs, levers, gate, door, paper sheet and desk from letter-coded pixel rows); not traced from or based on any existing tileset or game. Source of truth: build/draw-tiles.mjs in this game folder, which regenerates the file byte for byte.
  - Author: The Frontier Studio project
  - Terms: Apache License 2.0

## Engine

Bundled with the Frontier Studio engine (`assets/`).

- `fonts/frontier-5x8.json`
  - Origin: Drawn by hand as data for this repository by an AI model (Claude), glyph by glyph; not traced from or based on any existing font or game. Source of truth: src/render/font.ts.
  - Author: The Frontier Studio project
  - Terms: Apache License 2.0

## Licence

The engine files this game ships (the modules under `src/` and the bundled assets above) are under the Apache License 2.0. The licence text is in `LICENSE` and the notice in `NOTICE`, beside this file; keep both with the game. The terms of the game's own assets are the ones its records state above.
