# src/render

Frames and everything drawn into them: the three views (top-down, chase and first person; [docs/TRIPLE_VIEW.md](../../docs/TRIPLE_VIEW.md)), the battle picture, text, the heads-up display, the camera and the overlays. A view is a function from state to frame and never changes the state. All three views read one exploration value per tile and pass every colour through the reveal ([docs/REVEAL.md](../../docs/REVEAL.md)); speed budgets are in [docs/PERFORMANCE.md](../../docs/PERFORMANCE.md). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `world`, `sim`. Headless.

| File | What it holds |
|------|---------------|
| `frame.ts` | `Frame` (width, height, RGBA bytes), `createFrame`, `put`, and the `View` and `ViewOptions` types. |
| `views.ts` | The drawing half of the view registry (the facts half is `src/sim/view.ts`): `registerView` adds a view's facts and its drawing in one call, `drawingOf` finds the drawing, and `createViewSet(frames, draws)` makes the frame of each view at the registered size or the one a game sets (`presentation.frames`); `draws` names a view a host draws another way (the opt-in GPU ground, [src/gl](../gl/README.md)), and the registered drawing stays the default. The player, the Playtest, the transition and the tools ask it; none names a view. |
| `topdown.ts` | The top-down view, `TILE_PX` pixels to a tile. |
| `firstperson.ts` | The first-person view: a CPU grid raycaster, the reference any faster renderer must match. `drawFromEye` draws from any `Eye`; `drawFirstPerson` passes the player's own. |
| `eye.ts` | `Eye`: where a ground view looks from (position, facing, height above the ground), and `eyeAt`, the eye of someone standing at a point. |
| `chase.ts` | The chase view: the same raycaster seen from a camera behind and above the player (`chaseCamera`, a pure function of position and facing, pulled in by a boom against walls), the player drawn as a figure in the lower middle, and `drawChase`. |
| `textures.ts` | `tileColor`: the one answer to what a tile looks like, shared by all three views. |
| `atlas.ts` | Sampling drawn tile art, with auto-tiling edge masks; procedural textures are the fallback. |
| `sample.ts` | Smooth exploration between tile centres, so mist, saturation and hue fade across an edge instead of stepping, and the parameters for a sampled value found by index. |
| `staging.ts` | What the views do with a script's staged moments: `lookedFrom` turns the ground views toward the place a script points the camera at, and `fadeFrame` darkens the finished picture by the script's fade. Both do nothing for a state with no staging. |
| `camera.ts` | The top-down camera, clamped to the map and centred on a small one, and `fitFrame`, the whole-pixel window scale. |
| `figures.ts` | The player and the things on the map drawn from the atlas's sprites with a facing and a walk frame (`drawFiguresTopDown`); `figureSprite` and `walkFrame` also pick the sprite the chase view draws for the player. |
| `creature.ts` | A species' own picture, cut from the atlas sprite its `sprite` field names (`creatureSprite`: front is the south cells, back the north cells) and scaled to the size a screen asks for; `scaleSprite` and `grayOut`. A species with no sprite has none here, and the screen keeps its placeholder. |
| `entities.ts` | Plain markers for things: `drawEntitiesTopDown`, which `figures.ts` uses for a thing whose sprite the atlas does not supply, and `drawEntitiesFirstPerson`, a flat board on the ground. |
| `billboard.ts` | The ground views: each entity as a board on the ground, drawn far to near and clipped against the wall depths and the depth of the low strips, revealed as the ground under it is (region palette, blended detail). |
| `atmosphere.ts` | What fills the ground views where there is no wall: the distance haze, the region's sky, the ceiling over a roofed tile. |
| `lowwall.ts` | The ground views (first person and chase) on maps with heights: every wall the eye sees over (a low fence) on a ray drawn as a strip, the farthest first, in front of what lies beyond. |
| `relief.ts` | Top-down on maps with heights: the lip on a step up, the shadow below it, the shadow south of a tall wall. |
| `visible.ts` | What each of the three views should show for a state (`visibleTopDown`, `visibleFirstPerson`, `visibleChase`), worked out without drawing; `tests/parity.test.ts` holds the real frames to it. |
| `transition.ts` | The switch between any two registered views drawn as one move (a cross-fade for a view of the `other` family); presentation time only, never touches the simulation. |
| `comfort.ts` | Comfort for the ground views (first person and chase): field of view, turn speed, a fixed horizon, head bob (first person only) and, in first person, the horizon shift of looking up or down (`pitchShift`). |
| `hud.ts` | The heads-up display of the ground views: in first person the held tool, reticle, compass, corner map and region name with its attunement; the chase view (`drawChaseHud`) has the same without the tool and reticle. |
| `prompt.ts` | The interaction prompt (key and verb) for the target `sim/interact.ts` names. |
| `moments.ts` | The overlay that shows a stage change: a ring from above, a band on the ground in first person and, from the chase camera, in the chase view, a soft lift. |
| `battle.ts` | The flat battle picture: plates, message box, menu, and `battleLayout`, a function of the frame size alone. |
| `battle3d.ts` | The same battle staged on the ground, from the player's eyes in first person or from the chase camera in the chase view: both creatures as boards, the world behind them. `staging` picks the way the staging looks so the player's creature clears the message box and both are seen; `drawStagedWorld` is the world and boards alone. |
| `worldmap.ts` | The world map: every tile of the map in one picture, through the reveal. |
| `sprite.ts` | `Sprite`, a small picture with transparency, and `drawSprite`, which applies the reveal at a given knowledge: blended between levels of detail and in its region's colour order and mist. |
| `text.ts` | Text drawn with the bitmap font, with word wrapping; text is interface and does not pass through the reveal. |
| `font.ts` | The bitmap font as data: printable ASCII, the accented Latin letters of Spanish, French, German, Portuguese and Italian, the ligatures oe and ae in both cases and the ordinal indicators; the header of the module says what is still not covered. |

## Before you change it

- A view only reads the state. Presentation state (the camera, comfort settings, a transition, a pulse) is never saved, recorded or part of the digest.
- All three views must tell the same truth about the world. Add a rule to `sim` or `world`, then draw it; never decide it in one view.
- The fast paths are checked against slow reference copies, to the byte (`tests/render-fast.test.ts`). A change of picture that you intend fails `tests/golden.test.ts` until `node tools/golden.mjs --record` is run and the new PNGs are committed.
- `assets/fonts/frontier-5x8.json` records `font.ts` and a test keeps the two identical; change them together.
