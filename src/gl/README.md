# src/gl

An opt-in WebGL2 drawing of the top-down ground, and the measure that holds it to the reference. The software views stay the default and the reference ([docs/DECISIONS.md](../../docs/DECISIONS.md), D-02); this layer is only used when the player turns the GPU ground on in Settings (or a host asks for it), and a frame it cannot draw is drawn by the reference with the reason said. What it draws, what it refuses, and what only a browser can show is [docs/GL.md](../../docs/GL.md). Layer map: [src/README.md](../README.md).

**Imports:** `core`, `reveal`, `world`, `sim`, `render`. Headless: the WebGL2 context and the canvas arrive as arguments, so Node tests run everything but the calls into a GPU.

| File | What it holds |
|------|---------------|
| `shader.ts` | `topDownFragment(tuning)`: the GLSL ES 3.00 text of the ground, written out from the reference's own numbers (the tuning's ramps, `APPLY`, the mist colour and layers, the glint's constants); `VERTEX_SOURCE`; the texture layout constants. |
| `data.ts` | `prepareTopDown`: the small textures of one frame (the visible tiles' exploration, kinds, art cells, hues, texel counts and levels of detail), every decision made with the reference's own functions; `topDownSupport`: why a frame is not the shader's to draw. |
| `topdown.ts` | `createGlTopDown(painter)`: a `View` that asks `topDownSupport`, hands the ground to a painter, draws the reference's overlay and fade over it, and falls back to `drawTopDown` with a reason; `GlUnavailable`; `GlFrameReport`. |
| `webgl.ts` | The WebGL2 side: `createWebGlPainter(gl)` compiles, uploads, draws one triangle and reads the pixels back; `createGlTopDownFor(canvas)` is the view for a canvas, or the reference with a reason when the canvas gives no WebGL2. A shader the driver refuses and a lost context are `GlUnavailable` (said, not thrown past the host); a restored context makes its program and textures again. The one file only a browser can run. |
| `switch.ts` | `createGroundSwitch(enabled, makeGpu)`: the top-down `View` a host draws with: the reference while `enabled()` is false (no GPU view is made), the GPU view while true; `status()` is the reason the CPU drew a frame the player asked the GPU for. Behind the Settings row "GPU ground". |
| `compare.ts` | D-02's measure (`D02`, `compareFrames`, `meetsD02`), the scenes the comparison page and the tests share (`compareScenes`) and `runScene`. |

## Before you change it

- A number that shapes a pixel is read from the module that owns it and written into the shader text where the owner can export it (the tuning's ramps, `MIST_LAYERS`, the glint's constants, `APPLY`). The rest is transcribed in `shader.ts`'s text and held to the reference only by `tests/gl.test.ts`, which compares frames: the HSL conversion, the 1/1024 rounding, the mist's swing, the hash and the procedural textures. A change to any of those in the reference fails that test until the shader follows.
- A decision with a hard threshold (a texel count, a dither rank, which atlas cell, whether a hue is steady) is made on the CPU in `data.ts` and arrives as data; 32-bit arithmetic on the GPU must not be asked to decide it.
- What the shader does not draw is listed in `topDownSupport` and in docs/GL.md together. Never draw something near it.
- A change to the shader or its data is checked by `tests/gl.test.ts`, which runs the shader's text; a change that only a GPU can show goes on the checklist in docs/GL.md.
