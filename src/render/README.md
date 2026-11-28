# src/render

Frames and everything drawn into them: the top-down view, the first-person view, the battle picture, text, the heads-up display, the camera and the overlays. A view is a function from state to frame and never changes the state. Both views read one exploration value per tile and pass every colour through the reveal ([docs/REVEAL.md](../../docs/REVEAL.md)); speed budgets are in [docs/PERFORMANCE.md](../../docs/PERFORMANCE.md). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `world`, `sim`. Headless.

| File | What it holds |
|------|---------------|
| `frame.ts` | `Frame` (width, height, RGBA bytes), `createFrame`, `put`, and the `View` and `ViewOptions` types. |
| `topdown.ts` | The top-down view, sixteen pixels to a tile (`TILE_PX`). |
| `firstperson.ts` | The first-person view: a CPU grid raycaster, the reference any faster renderer must match. |
| `textures.ts` | `tileColor`: the one answer to what a tile looks like, shared by both views. |
| `atlas.ts` | Sampling drawn tile art, with auto-tiling edge masks; procedural textures are the fallback. |
| `sample.ts` | Smooth exploration between tile centres, so mist, saturation and hue fade across an edge instead of stepping. |
| `camera.ts` | The top-down camera, clamped to the map and centred on a small one, and `fitFrame`, the whole-pixel window scale. |
| `figures.ts` | The player and the things on the map drawn from the atlas's sprites with a facing and a walk frame. |
| `entities.ts` | Plain markers for things: `drawEntitiesTopDown`, which `figures.ts` uses for a thing whose sprite the atlas does not supply, and `drawEntitiesFirstPerson`, a flat board on the ground. |
| `billboard.ts` | First person: each entity as a board on the ground, drawn far to near and clipped against the wall depths. |
| `atmosphere.ts` | What fills first person where there is no wall: the distance haze, the region's sky, the ceiling over a roofed tile. |
| `lowwall.ts` | First person on maps with heights: every wall the eye sees over (a low fence) on a ray drawn as a strip, the farthest first, in front of what lies beyond. |
| `relief.ts` | Top-down on maps with heights: the lip on a step up, the shadow below it, the shadow south of a tall wall. |
| `visible.ts` | What each view should show for a state, worked out without drawing; `tests/parity.test.ts` holds the real frames to it. |
| `transition.ts` | The switch between views drawn as one move; presentation time only, never touches the simulation. |
| `comfort.ts` | First-person comfort: field of view, turn speed, head bob, a fixed horizon. |
| `hud.ts` | The first-person heads-up display: held tool, reticle, compass, corner map, region name with its attunement. |
| `prompt.ts` | The interaction prompt (key and verb) for the target `sim/interact.ts` names. |
| `moments.ts` | The overlay that shows a stage change: a ring from above, a band on the ground in first person, a soft lift. |
| `battle.ts` | The flat battle picture: plates, message box, menu, and `battleLayout`, a function of the frame size alone. |
| `battle3d.ts` | The same battle staged on the ground in first person: both creatures as boards, the world behind them. |
| `worldmap.ts` | The world map: every tile of the map in one picture, through the reveal. |
| `sprite.ts` | `Sprite`, a small picture with transparency, and `drawSprite`, which applies the reveal at a given knowledge. |
| `text.ts` | Text drawn with the bitmap font, with word wrapping; text is interface and does not pass through the reveal. |
| `font.ts` | The 5 by 8 bitmap font as data: printable ASCII and the accented Latin letters of Spanish, French, German and Portuguese. |

## Before you change it

- A view only reads the state. Presentation state (the camera, comfort settings, a transition, a pulse) is never saved, recorded or part of the digest.
- Both views must tell the same truth about the world. Add a rule to `sim` or `world`, then draw it; never decide it in one view.
- The fast paths are checked against slow reference copies, to the byte (`tests/render-fast.test.ts`). A change of picture that you intend fails `tests/golden.test.ts` until `node tools/golden.mjs --record` is run and the new PNGs are committed.
- `assets/fonts/frontier-5x8.json` records `font.ts` and a test keeps the two identical; change them together.
