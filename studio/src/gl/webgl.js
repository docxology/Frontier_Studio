// The WebGL2 side of the top-down renderer (R-08): compile the shader of src/gl/shader.ts, upload one frame's textures, draw one
// triangle that covers the frame, and read the pixels back into the frame the reference's overlay is then drawn on.
//
// This file is the one that only a browser can run. Node tests cannot call it, so it holds no decision: the shader text, the
// data and the pipeline around it are all tested without a GPU, and what is left here is the API calls in the order WebGL2 needs.
// It names no browser global; the context and the canvas arrive as arguments.

import { DEFAULT_TUNING,                   } from '../reveal/reveal.js';
                                                       
import { VERTEX_SOURCE, topDownFragment } from './shader.js';
import {                                     GlUnavailable, createGlTopDown } from './topdown.js';

/** The part of a canvas this needs: a context of the kind WebGL2 gives, asked for with the attributes that keep pixels exact. */
                           
                                                                                               
                                                                                                                                        
                                                                                                           
 

/** The context attributes: no antialiasing and no alpha blend with the page, so every pixel is the shader's own. */
export const CONTEXT_ATTRIBUTES                          = { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false };

                    
                                 
                                                                 
 

const SAMPLERS = ['uField', 'uTile', 'uPatch', 'uAtlas']         ;

/** A painter that draws with `gl`. It compiles one program for each tuning it is given (a project's own tuning is a different shader). */
export function createWebGlPainter(gl                        )                {
  const programs = new Map                  ();
  const textures = new Map                      ();
  const refused = new Map                       (); // a tuning's shader the driver refused: said again each frame, never compiled again
  let lost = false; // seen lost: whatever was made before is gone, so a restored context starts again

  const shader = (type        , source        , what        )              => {
    const s = gl.createShader(type);
    if (s === null) throw new GlUnavailable('WebGL2 gave no shader object.');
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (gl.getShaderParameter(s, gl.COMPILE_STATUS) !== true) throw new GlUnavailable(`This GPU did not accept the ${what} shader: ${gl.getShaderInfoLog(s) ?? '(no log)'}`);
    return s;
  };

  const compiled = (tuning              )           => {
    const key = JSON.stringify(tuning);
    const no = refused.get(key);
    if (no !== undefined) throw no;
    let c = programs.get(key);
    if (c === undefined) {
      try {
        c = build(tuning);
      } catch (error) {
        if (error instanceof GlUnavailable && !gl.isContextLost()) refused.set(key, error); // a context lost mid-compile is not the driver's refusal
        throw error;
      }
      programs.set(key, c);
    }
    return c;
  };

  const build = (tuning              )           => {
    const program = gl.createProgram();
    if (program === null) throw new GlUnavailable('WebGL2 gave no program object.');
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX_SOURCE, 'vertex'));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, topDownFragment(tuning), 'fragment'));
    gl.linkProgram(program);
    if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) throw new GlUnavailable(`This GPU did not link the shader program: ${gl.getProgramInfoLog(program) ?? '(no log)'}`);
    const uniforms                                              = {};
    for (const name of [...SAMPLERS, 'uOrigin', 'uTile0', 'uTime', 'uMistScale', 'uAtlasSize', 'uDither']) uniforms[name] = gl.getUniformLocation(program, name);
    return { program, uniforms };
  };

  const upload = (unit        , name        , t         )       => {
    let tex = textures.get(name);
    if (tex === undefined) {
      const made = gl.createTexture();
      if (made === null) throw new GlUnavailable('WebGL2 gave no texture object.');
      tex = made;
      textures.set(name, tex);
    }
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (t.data instanceof Float32Array) {
      if (t.channels === 1) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, t.width, t.height, 0, gl.RED, gl.FLOAT, t.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, t.width, t.height, 0, gl.RGBA, gl.FLOAT, t.data);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, t.width, t.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, t.data);
    }
    // texelFetch ignores filtering, but an incomplete texture (the default mipmapped filter) reads as black, so set it.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };

  return (input, state, frame) => {
    if (gl.isContextLost()) {
      lost = true;
      throw new GlUnavailable('The WebGL2 context was lost.');
    }
    if (lost) { // restored: the programs and textures made before belong to the lost context
      programs.clear();
      textures.clear();
      refused.clear();
      lost = false;
    }
    const canvas = gl.canvas                                     ;
    if (canvas.width !== input.width || canvas.height !== input.height) {
      canvas.width = input.width;
      canvas.height = input.height;
    }
    const { program, uniforms } = compiled(state.tuning ?? DEFAULT_TUNING);
    gl.useProgram(program);
    gl.viewport(0, 0, input.width, input.height);
    SAMPLERS.forEach((name, unit) => {
      upload(unit, name, input.textures[name]);
      gl.uniform1i(uniforms[name] , unit);
    });
    gl.uniform2i(uniforms['uOrigin'] , input.origin[0], input.origin[1]);
    gl.uniform2i(uniforms['uTile0'] , input.tile0[0], input.tile0[1]);
    gl.uniform1f(uniforms['uTime'] , input.time);
    gl.uniform1f(uniforms['uMistScale'] , input.mistScale);
    gl.uniform1i(uniforms['uAtlasSize'] , input.atlasSize);
    gl.uniform1i(uniforms['uDither'] , input.dither ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new Error(`WebGL2 reported error 0x${error.toString(16)} while drawing the top-down ground.`);
    // The shader draws frame row r into framebuffer row r (counted from the bottom), and readPixels returns rows from the bottom,
    // so the bytes arrive in frame order: no flip.
    gl.readPixels(0, 0, input.width, input.height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(frame.data.buffer, frame.data.byteOffset, frame.data.length));
  };
}

/**
 * The GPU top-down view for a canvas: WebGL2 when the canvas gives a context, the reference (with the reason, in `last()`) when
 * it does not. Pass a canvas made for the purpose; its pixels are read back and never shown.
 */
export function createGlTopDownFor(canvas          , onChange                                        )            {
  const gl = canvas.getContext('webgl2', CONTEXT_ATTRIBUTES);
  if (gl === null) return createGlTopDown(null, 'This browser gave no WebGL2 context.', onChange);
  canvas.addEventListener?.('webglcontextlost', event => event.preventDefault()); // without this the browser never restores it
  return createGlTopDown(createWebGlPainter(gl), undefined, onChange);
}
