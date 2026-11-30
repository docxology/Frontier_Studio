# src/world

The world as data and pure queries: tiles, maps, regions, the exploration field, sight, heights, warps, entities, encounter tables, deeds and generators. It does not step anything (that is [sim](../sim/README.md)) and does not read files (that is [content](../content/README.md)). The map file itself is described in [docs/PROJECT_FORMAT.md](../../docs/PROJECT_FORMAT.md); what exploration means for the picture is in [docs/REVEAL.md](../../docs/REVEAL.md). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`. Headless.

| File | What it holds |
|------|---------------|
| `map.ts` | `WorldMap` (tiles, regions, spawn, optional collision, encounter zones, entities, warps, heights and levels), `Region`, `Sky`, and `inBounds`, `kindAt`, `solidAt`, `regionAt`. |
| `tiles.ts` | `TileKind`, the built-in kinds `TILES` and `DEFAULT_TILESET_ID`. |
| `authored.ts` | Turns the plain arrays a map file decodes to into a `WorldMap` and back (`worldFromMap`, `mapFromWorld`); it knows nothing of files. |
| `art.ts` | Binds a decoded atlas image to the tile kinds of a map (`bindArt`), with sprites for things, and `bindCreatureArt` for the sprites species name (`creatureArt`); it only binds and validates, `render/atlas.ts` samples. |
| `regions.ts` | Soft region borders: a continuous position gets a hue that slides toward the neighbouring region's hue across `BLEND_TILES` tiles. |
| `exploration.ts` | `ExplorationField`, one value in [0, 1] per tile (the only input the reveal reads), `observe`, `observeSight`, `bloom`, `coverage`. |
| `sight.ts` | Symmetric shadow casting: `visibleTiles`, the tiles seen from a tile, and `eyeVisibleTiles`, the wider set an eye anywhere in the tile could see, which first person draws from; the last result is cached on the field. |
| `heights.ts` | Optional wall heights and ground levels: low fences the eye sees over, steps up of one level, ledges, cliffs; `canStepTo`, `stopsSight`, `createRayHeights`. |
| `deeds.ts` | Deeds (a beacon, a first capture, a finished task) and `applyDeed`, the only code that raises exploration past the sight cap. |
| `attunement.ts` | How much of each region has reached each reveal stage (`attunement`, `attunementAll`). |
| `entities.ts` | Signs, people, items, creatures in the open and doors: `EntityDef` (stored), `Entity` (live), facings, challenger blocks, blocking (an open door does not block) and interaction reach, and the `opens`, `open` and `swing` of a door that opens. |
| `encounters.ts` | Encounter tables and `rollEncounter`: a table and generator state in, an outcome and next state out; zone lookup and odds. |
| `warps.ts` | `Warp` and `warpAt`: the tile that leads to a tile of another (or the same) map; `isWalkStep`. |
| `generate.ts` | The seeded `sample` world: noise-built regions and beacons; `valueNoise`, which the other generators share. |
| `generators/index.ts` | The registry of generators by the name a project's `world.generator` uses (`sample`, `cave`, `islands`, `town`); `generateWorld` refuses an unknown name and lists the valid ones. |
| `generators/cave.ts` | The `cave` generator: cellular-automata rock, a beacon in each region, tunnels to the spawn. |
| `generators/islands.ts` | The `islands` generator: one island for each region in open sea, a beacon at each heart, causeways of path where the shores do not meet. |
| `generators/town.ts` | The `town` generator: a wall with a gate on each side, a high street, a cross street through each region, houses between, a beacon where each cross street meets the high street. |
| `generators/shared.ts` | What the generators share: the region bands, reachability, `connect` (carves the cheapest route to any target the terrain left apart) and `checked`, the invariants every generator proves on its own map (open start, one beacon in each region, every beacon reachable). |
| `generators/types.ts` | The `Generator` and `GeneratorOptions` types. |

## Before you change it

- A map without `heights` or `levels` must behave exactly as before; each function in `heights.ts` answers the old way on its first line.
- In a game, exploration rises past the sight cap only through `applyDeed`. The only other code that writes the field's values directly is loading a save (`sim/save.ts`, `sim/worldsave.ts`) and the studio playtest's paint-exploration tool (`studio/playtest/tools.ts`); do not add another.
- Generators are deterministic: the same seed and options give the same map. To add one, write a `Generator` and list it in `generators/index.ts`. A generator that promises a connected world ends with `checked(...)`, and `tests/generators.test.ts` runs a thousand seeds of each.
- This layer imports neither `rules` nor `content`, so anything those layers own (species, items) arrives as plain parameters or structures.
