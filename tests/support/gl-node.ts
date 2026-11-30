// The top-down shader run in Node: its source text through the GLSL interpreter (tests/support/glsl.ts), pixel by pixel.
//
// This is the stand-in for a GPU in the tests. It runs the very text the browser compiles, on the very data `prepareTopDown`
// builds, and stores each colour as a GPU's framebuffer would (clamped, times 255, rounded to the nearest). The interpreter rounds
// every float operation to 32 bits but cannot reproduce a particular GPU's sin, sqrt and division to the last unit, so a test
// states a tolerance instead of expecting equal bytes (docs/GL.md).

import type { GroundPainter } from '../../src/gl/topdown.ts';
import type { TopDownInput } from '../../src/gl/data.ts';
import { topDownFragment } from '../../src/gl/shader.ts';
import type { RevealTuning } from '../../src/reveal/reveal.ts';
import type { Frame } from '../../src/render/frame.ts';
import { compileGlsl, type Program } from './glsl.ts';

const programs = new Map<string, Program>();

/** The compiled shader of a tuning, reused between frames as a driver reuses a program. */
export function programFor(tuning: RevealTuning): Program {
  const key = JSON.stringify(tuning);
  let p = programs.get(key);
  if (p === undefined) {
    p = compileGlsl(topDownFragment(tuning));
    programs.set(key, p);
  }
  return p;
}

/** The byte a framebuffer stores for a colour value: clamp to 0 to 1, times 255, nearest whole number. */
export const toByte = (v: number): number => Math.floor(Math.min(1, Math.max(0, v)) * 255 + 0.5);

/** Runs the shader for the pixels at every `stride`th column and row from (`offset`, `offset`) and writes them into `frame`; other pixels are left as they are. */
export function runGround(program: Program, input: TopDownInput, frame: Frame, stride = 1, offset = 0): number {
  const u = program.uniforms;
  u['uField'] = input.textures.uField;
  u['uTile'] = input.textures.uTile;
  u['uPatch'] = input.textures.uPatch;
  u['uAtlas'] = input.textures.uAtlas;
  u['uOrigin'] = [...input.origin];
  u['uTile0'] = [...input.tile0];
  u['uTime'] = Math.fround(input.time);
  u['uMistScale'] = Math.fround(input.mistScale);
  u['uAtlasSize'] = input.atlasSize;
  u['uDither'] = input.dither ? 1 : 0;
  let n = 0;
  for (let y = offset; y < input.height; y += stride) {
    for (let x = offset; x < input.width; x += stride) {
      const c = program.run(x + 0.5, y + 0.5);
      const o = (y * input.width + x) * 4;
      frame.data[o] = toByte(c[0]!);
      frame.data[o + 1] = toByte(c[1]!);
      frame.data[o + 2] = toByte(c[2]!);
      frame.data[o + 3] = toByte(c[3]!);
      n++;
    }
  }
  return n;
}

/** A painter that runs every pixel through the shader's text. */
export const nodePainter: GroundPainter = (input, state, frame) => {
  runGround(programFor(state.tuning), input, frame);
};
