# The WebGL2 renderer

This page covers the opt-in WebGL2 drawing of the top-down ground: the setting that turns it on, what it draws and what it refuses, how its shader is made from the reveal's own numbers, what the tests hold in Node and what only a browser can show, and how to compare it with the reference in a real browser. It does not cover the reveal's arithmetic ([REVEAL.md](REVEAL.md)), the decision to keep the CPU views as the reference and the tolerance a GPU frame must meet ([DECISIONS.md](DECISIONS.md), D-02), the frame budget ([PERFORMANCE.md](PERFORMANCE.md)) or the views themselves ([TRIPLE_VIEW.md](TRIPLE_VIEW.md)). The code is in [src/gl](../src/gl/README.md).

## What exists

One view has a GPU drawing: the **top-down ground**, the tiles and the reveal over them. First person and chase have none; they are the reference's only ([why](#why-first-person-and-chase-have-none)). The software views are the default everywhere, are what the golden frames and every recording are made with, and are what a host gets unless the player turns the GPU ground on in Settings. The GPU view is not a registered view (it adds no entry to the cycle, no recording code and no digest number): it is another drawing of the top-down view, and nothing it does reaches a state, a save or a replay.

A frame is drawn in three parts. The shader draws the ground into a canvas; its pixels are read back into the frame the host gave; the reference's own overlay (the lip and shadow of heights, the figures or markers, the player) and the script's fade are then drawn over them. The overlay is the reference's code, so a frame differs from the reference's only in the ground, and the reading back is what keeps the figures and the heads-up display on the CPU. Drawing straight to the screen with no read-back is not done.

## How the shader is made

`topDownFragment(tuning)` ([src/gl/shader.ts](../src/gl/shader.ts)) writes GLSL ES 3.00 text. Some numbers are read from the module that owns them and written into the text: the ramps of the tuning for mist, saturation, hue and metal (so a project's own tuning is another shader), the mist colour and layers, the glint's constants, and `APPLY`, the four fixed numbers of `applyReveal`. `APPLY` is a second spelling of literals that stay in `applyRevealInto`, because the manuscripts' tools read those from the source text; `tests/gl.test.ts` holds each to its literal. The rest is **transcribed by hand** into the shader and held to the reference only by the tests that compare frames: the HSL conversion and the order of the colour steps, the rounding of smoothed exploration to 1/1024, the 0.7 swing of the mist, the hash, and the colours and thresholds of the procedural textures. A change to any of those in the reference fails the frame comparison until the shader follows. The shader's per-pixel work is the top-down view's, in the same order: the tile and the place in it, the exploration smoothed between tile centres and rounded to 1/1024, the reveal parameters, the tile's colour at its texels (drawn art or a procedural texture, with the two levels of detail blended or dithered), the glint, the drifting mist, and `applyReveal`.

Every **decision about a tile** is made on the CPU by `prepareTopDown` ([src/gl/data.ts](../src/gl/data.ts)) with the reference's own functions and arrives as a texture: the kind, its art cell and the edge variant chosen for it, the sheen the kind takes, whether its hue is steady or must be read per pixel near a region border (the reference's `hueAt`, evaluated for each pixel of those tiles), its texel count, the two levels of detail and the weight between them, and how many dither ranks the finer level wins. A threshold is never left to 32-bit arithmetic on the GPU. Textures are read with `texelFetch` (integer addresses, no filtering), so hardware never interpolates a texel.

## What it draws and what it refuses

It draws the top-down ground of any game whose frame lies inside its map, with drawn art or procedural tiles, soft region borders, smoothing between tile centres, both ways of changing detail, the glint, the drifting mist, reduced motion and the thin mist option, in any frame size.

It refuses, and the reference draws the whole frame instead, saying why (`topDownSupport`):

| Frame | Why |
|---|---|
| The stage marks (`access.cues`) are on | The shader does not draw them. |
| A region in view has its own colour order or mist tint | The shader draws the symmetric hue range and the plain mist. |
| The map is smaller than the frame | The view shows ground beyond the edge. |
| The kinds in view are drawn from more than one atlas image or cell size | The shader binds one atlas. |
| The browser gives no WebGL2 context, or the context is lost | There is nothing to draw with. |

A fallback is never silent: `GlTopDown.last()` says which renderer drew the last frame and why, `onChange` is called when that changes, and the comparison page shows the reason above the pictures. A fallback frame is the reference's own, byte for byte, so it proves nothing about the shader.

## What the tests hold, and what only a browser can show

Node has no GPU. The tests run the shader's own text, as the browser would compile it, through a small GLSL interpreter ([tests/support/glsl.ts](../tests/support/glsl.ts)) on the data the renderer builds, with 32-bit float arithmetic, wrap-around integers and `texelFetch`, and compare the frames with the reference's by D-02's measure ([src/gl/compare.ts](../src/gl/compare.ts)): at least 99.5% of pixels within 2 of 255 on every channel, none off by more than 16.

**Held in Node** (`tests/gl.test.ts`, `tests/gl-compare.test.ts`, `tests/glsl.test.ts`):

- the shader text, executed, draws the golden top-down scenes, a ragged edge, the map's corners, other frame sizes, dithered detail, thin mist, reduced motion, a project's own tuning and the procedural tiles within D-02 (the golden test prints the largest difference it found);
- the shader's hash, its dither ranks, its mist noise and its glint equal the reference's;
- every refusal in the table above falls back to the reference, byte for byte, with its reason; a lost context is told and a bug is not swallowed;
- the switch (`tests/gl-switch.test.ts`): off, the frame is the reference's byte for byte and no GPU view is made; on, the GPU's frame meets D-02 and the reason of every fallback is in `status()`; the WebGL painter, run against a stand-in context that counts what it makes, reuses its program and textures, remembers a driver's refusal, and makes them again after a restore; the setting is off by default, kept, and its Settings row reads and writes it; the exported player in a stand-in page whose context refuses the shader draws the CPU view's picture;
- the software view is still the registered drawing, the view registry has no new entry, and drawing leaves the state as it was;
- the interpreter itself computes what GLSL ES says and refuses what a driver refuses (no implicit conversion, reserved words, reads outside a texture).

**Only a browser can show:**

- that a driver accepts the source and the program links (the interpreter is strict, but it is not a driver);
- how a GPU rounds `sin`, `sqrt`, division and the 8-bit store: the interpreter rounds every operation to 32 bits but uses the host's `Math` functions, so the tests state a tolerance and do not promise equal bytes. Water's wave texture compares a `sin` with a threshold and is the likeliest place for a GPU to differ by more than a unit;
- that the fragment shader has 32-bit precision on the device (the page prints it);
- the `readPixels` order and the texture uploads (the WebGL calls in [src/gl/webgl.ts](../src/gl/webgl.ts), which no Node test can call against a real context: the stand-in one counts calls and says nothing of what a driver draws);
- that a real browser loses and restores a context the way the painter expects (the page's **Lose the context, then restore it** button stages it with `WEBGL_lose_context`);
- that the Settings row, the pause menu and the studio's drawer switch the drawing in the player and the Playtest (the Node tests drive the parts and a stand-in page, not Chrome);
- the frame time. Nothing here has been timed on a GPU. D-02 asked for the cost of `drawFirstPerson` at 640 by 400 in a browser before the choice; that measurement is still open, and the page's **Time 120 frames** button gives the top-down numbers (the GPU view's include the read-back).

## The setting

**GPU ground** is a row of the Settings screen of the exported player's pause menu and of the Playtest's, and a check box of the studio's settings drawer. It is off unless the player turns it on, is kept with the other settings (`gpuGround`, [src/settings](../src/settings/README.md)), and changes nothing but which drawing fills the top-down frame: no state, save, recording or digest. While it is off no canvas is made and WebGL is never asked for.

While it is on, each top-down frame goes to the GPU view, and a frame it cannot draw is the reference's, with the reason in the row's detail ("Drawn without the GPU now: ..."): no WebGL2 context, the context was lost, the GPU did not accept or link the shader (said once per tuning, not compiled again each frame), or the frame needs what the shader refuses (the table above). A lost context is restored by the browser when it can; the first frame after a restore makes the program and the textures again. The reasons are the engine's sentences, in English, whatever the language of the game.

The pieces are `createGroundSwitch(enabled, makeGpu)` ([src/gl/switch.ts](../src/gl/switch.ts)), which a host builds with `() => createGlTopDownFor(document.createElement('canvas'))` and hands to `createViewSet(sizes, { topdown: ground.view })` ([src/render/views.ts](../src/render/views.ts)); `ground.status()` is what the Settings row reads. The transition between views draws through the same view set, so it uses the GPU ground too.

## Why first person and chase have none

They are not drawn. The reasons are about what holding them to the reference would take, not a measurement that failed:

- The reference is a column raycaster (`drawFromEye`, [src/render/firstperson.ts](../src/render/firstperson.ts)): a grid walk of up to 64 steps per column over ground heights (`createRayHeights`), wall faces with their own textures and reveal, low walls (`drawLowStrips`), roofs and ceilings, a sky row, distance haze and the chase camera's boom measured along the lines of its fan. Every one of those would be transcribed by hand into a shader and held to the reference by comparing frames, as the top-down shader is, and the comparison would run the interpreter over rays and floor casting for 320 by 200 frames, which is far more work for it than the top-down block of tiles.
- The data the shader would read is what the other open work changes now: heights in overlays and challenger sight (W-12) and doors in the digest (F-20) change what a ray meets. A shader written beside them would be held to a reference that moves under it.
- The entity pass needs each column's wall depth (`ViewOptions.wallDepth`) from the walls the GPU drew, so the depths would have to be read back as well as the pixels.

So no shader for either view exists, nothing about them is proved, and the claim stays "top-down only". A later issue that takes them on would start from `topDownSupport`'s pattern: decisions on the CPU, the shader per pixel, and a Node comparison against the golden first-person and chase frames by D-02's measure before any host can turn it on.

## Using it without the setting

A host that wants the GPU view for its own use makes one for a canvas it does not show, and calls the view it returns where it would call `drawTopDown`:

```ts
import { createGlTopDownFor } from '../gl/webgl.ts';
const gpu = createGlTopDownFor(document.createElement('canvas'), report => console.warn(report.reasons));
gpu.view(state, frame, options); // the reference's frame when it cannot draw it, with the reason in gpu.last()
```

## Checking it in a browser

```text
node tools/frontier.mjs studio          # or: node tools/serve.mjs
open http://127.0.0.1:5173/tools/gl-compare.html
```

(The port is the studio's. The page opens the studio's default game; `?game=<id>` is any other game under `games/`.) The page boots the game, draws the scene you pick with the software view and with WebGL2 from one state, and shows both, the difference (sixteen times, brightest where they differ) and D-02's verdict. **Run every scene** fills a table and a JSON block to paste into a report (`window.__glCompare.results`).

Real Chrome, a visible tab (a hidden tab stops animation, and the page's live mode with it), and the console open. Look at:

1. The line under the title: WebGL2 is available, the renderer name is the machine's GPU and not a software one (SwiftShader, llvmpipe), and the fragment precision is 23 bits or more. A software renderer proves the code path but not a GPU's rounding; say which it was.
2. Every row of the table says GPU and meets D-02, except `stage-marks`, which must say software and give the stage-marks reason. Any other row that says software names a reason: read it.
3. The largest difference per scene. Where it is above 2, open that scene and find where the difference picture lights up. Water is the first suspect (the `sin` threshold), then the tile borders in `rough` (smoothing), then the sweep of the glint in `level-100` and `late-clock`.
4. `level-000` and `level-030`: gray, coarse, veiled ground; the veil drifts in both pictures alike when you press **Draw** again (the clock is fixed; compare the pictures, not the motion).
5. `level-050` and `level-070`: one colour at full detail, then the hues opening; no seam along tile borders in the GPU picture.
6. `dither`: the hard-pixel pattern between levels of detail is identical in both, pixel for pixel.
7. `late-clock`: a large clock does not make the veil jitter or the glint band jump (32-bit floats lose precision here).
8. `corner-*`: the camera stops at the map's edge; no stripe of the wrong colour along it.
9. **Live**: tick it and walk with the arrow keys onto unexplored ground (the page has no battle screen: an encounter starts the walk again). The two pictures stay together while the veil lifts, and the running largest difference stays small. The first frames after a switch compile nothing new; a stall there is worth reporting.
10. **Time 120 frames** on `level-100` and `rough`: write down both times and the machine. They are informational.
11. Console: no errors, no WebGL warnings. Resize and zoom the window, and reload with the tab in the background: the picture must stay the reference's or the GPU's, never half of each.
12. **Lose the context, then restore it**: the rows read `before: gpu`, `lost: software` with "The WebGL2 context was lost.", then `restored: gpu` and meeting D-02; the console shows the loss and the restore and no other error. A browser that gives no `WEBGL_lose_context` says so.
13. In a browser with WebGL2 turned off (`chrome://flags`, or a profile without a GPU): every row says software with "no WebGL2 context" and the pictures are equal. That is the fallback, shown.

Report the browser and its version, the GPU, the table's JSON, the largest difference, and anything that looked wrong that the numbers did not say.

## Checking the setting in the player and the Playtest

Real Chrome, a visible tab, the console open. Do this once for the exported player (`node tools/export.mjs`, then the folder it wrote, served by any static server) and once for the Playtest.

1. Start in top down. Open the pause menu (Tab or P in the player; the Playtest's pause key), then Settings. **GPU ground: off**; its detail reads "Top-down ground drawn with WebGL2". Play: nothing differs from before.
2. Turn it on (confirm, or left and right). The ground keeps drawing. Walk onto unexplored ground and back: the veil lifts as before. The row's detail is the plain one while the GPU draws. If it says "Drawn without the GPU now: ...", read the reason: it is the machine's, and the picture is the CPU view's.
3. Turn the stage marks on (Settings, "Stage marks"): the row's detail gives the stage-marks reason (the CPU view draws the frame); turn them off and the detail goes back.
4. Press V to chase and first person: they draw as they did (software). Back to top down: the GPU ground again. Reload the page: the setting is kept, and a game in the other view starts without touching WebGL.
5. In the player, `?view=topdown` with the setting on at load: the first frame is already the GPU's or says why not.
6. With WebGL2 turned off in the browser (a profile without a GPU): the row says "no WebGL2 context" and the game plays on the CPU view.
7. Watch the frame time while it is on (the page's **Time 120 frames** is the measurement; the pause menu has none). A hitch at the first frame after turning it on is the shader compiling.
8. Turn it off again: the next frame is the CPU view's, with no stall.

Report what each step showed, with the browser's version and GPU.
