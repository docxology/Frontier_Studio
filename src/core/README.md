# src/core

The smallest layer: maths, seeded randomness, colour conversion, the grammar of text keys and the shape of a region's music. It does not hold game concepts; those start in [reveal](../reveal/README.md) and [world](../world/README.md). Layer map: [src/README.md](../README.md).

**Imports:** nothing. Headless.

| File | What it holds |
|------|---------------|
| `color.ts` | `Rgb` and `Hsl` types, conversions between them (plain and `Into` forms that write to a given object), `mix`, the short-way hue distance `hueDelta`, `wrap360`, `chroma`. |
| `math.ts` | `clamp`, `lerp` and the Hermite ramp `smoothstep`. |
| `trig.ts` | `sin`, `cos`, `atan2` and `length`, built from operations every JavaScript engine rounds the same way, with their error stated; the simulation, the world and the rules call these instead of the `Math` built-ins. `withBuiltinMath` swaps the built-ins back in for replaying a recording of format 2 or earlier. |
| `palette.ts` | The types and checks for a region's optional colour order (`RegionOrder`, `HueBand`) and mist tint (`RegionMist`), shared by the project and map files and the world map. |
| `music.ts` | The data a region's optional `music` is (`RegionMusic`, voices of notes in beats with a tempo and a scale), the scales, and `musicProblems` / `regionMusicProblems`, shared by the project and map files and read by the audio layer; and the JSON Schema of the field. |
| `rng.ts` | `createRng`, a seeded generator (mulberry32), and `hash`, a stateless integer hash to [0, 1). |
| `textkeys.ts` | The grammar of text keys such as `species.<id>.name` and `events.<id>.steps[0].pages[1]`, the `StringTable` type, `lookup`, and `INTERFACE_NAMESPACES` / `isInterfaceKey`, which tell the engine's own interface keys from a project's. |

## Before you change it

- Nothing under `sim`, `world` or `rules` calls `Math.sin`, `Math.cos`, `Math.atan2`, `Math.hypot` or any other transcendental `Math` function; they use `trig.ts`. A gate check in `tests/determinism.test.ts` fails on one. A change to `trig.ts` changes every recording's digest.
- `createRng` is for every game outcome; `hash` is for textures and noise only. Swapping one for the other changes recordings or pictures.
- Hues are degrees in [0, 360) and distances between hues go the short way round the wheel. Every layer relies on that.
- `textkeys.ts` lives here because the content layer lists keys, the simulation names the key a spoken line came from and the interface translates by key. A new kind of text gets its key builder here, and the content layer must list it (see [content](../content/README.md)).
