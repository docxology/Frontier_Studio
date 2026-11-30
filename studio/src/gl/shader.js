// The top-down ground as a fragment shader, written out from the reference's own numbers where it can be (R-08).
//
// `topDownFragment(tuning)` returns GLSL ES 3.00 source. These numbers are read from the module that owns them and written into the
// text, so a change to the contract changes the shader with it: the tuning's ramps for mist, saturation, hue and metal, the mist colour
// and its noise layers, the glint's constants, and the four fixed numbers of `applyReveal` (`APPLY`, held to the literals by a test).
// These are transcribed by hand and held to the reference only by tests that compare frames: the HSL conversion, the order of the
// colour steps, the 1/1024 rounding of smoothed exploration, the 0.7 swing of the mist, the hash and the procedural textures (their
// colours and thresholds). What the shader does per pixel is what `drawTopDown` does
// (src/render/topdown.ts), in the same order: find the tile, read its exploration, smooth it between tile centres, reveal it, snap to
// the tile's texels (blending two levels of detail), take the tile's colour from the art or the procedural texture, and pass it
// through the reveal with the region's hue, the glint and the drifting mist.
//
// Everything that is a decision about a tile (its kind and art cell, its texel count and the two levels of detail it blends, whether its
// hue is steady, which tiles are visible) is made on the CPU by `prepareTopDown` (data.ts) with the reference's own functions and
// arrives as a texture; a hard threshold (the dither's, the texel count's) is never decided by 32-bit arithmetic. The shader reads textures only with
// `texelFetch` (integer addresses, no filtering), so hardware never interpolates a texel.
//
// Tests run this very text through a small GLSL interpreter (tests/support/glsl.ts) and compare the pixels with the reference.

import { BASE, SWEEP_HALF_WIDTH, SWEEP_SECONDS, SWEEP_TILE_FREQ } from '../reveal/metal.js';
import { MIST_LAYERS } from '../reveal/mist.js';
import { APPLY, DEFAULT_TUNING, MIST_COLOR,                              } from '../reveal/reveal.js';

/** The code of each procedural texture a kind key selects (the kind's `key` in `tileColorInto`); any other key draws the default. */
export const PROCEDURAL_CODES                                   = { tree: 1, water: 2, beacon: 3, tallgrass: 4 };

/** Texels per window tile in the tile texture. */
export const TILE_TEXELS = 5;
/** Frame pixels along a tile edge, and so the side of a hue patch. */
export const TILE_PIXELS = 16;

/** A number as GLSL text: always a float literal. */
const f = (x        )         => {
  if (!Number.isFinite(x)) throw new RangeError(`A shader constant must be finite; got ${x}.`);
  const s = String(x);
  return /[.e]/i.test(s) ? s : `${s}.0`;
};
const ramp = (r      )         => `${f(r.from)}, ${f(r.to)}`;

export const VERTEX_SOURCE = `#version 300 es
// One triangle that covers the frame; the fragment shader does the work.
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

/**
 * The fragment shader of the top-down ground for a tuning: its mist, saturation, hue and metal ramps are written into the text, so a
 * project's own tuning is another shader. (The texel ramp and the detail mode are the CPU's: they decide each tile's levels of detail.)
 */
export function topDownFragment(tuning               = DEFAULT_TUNING)         {
  const layers = MIST_LAYERS.map(l => `  n += ${f(l.weight)} * valueNoise((wx + ${f(l.vx)} * t) * ${f(l.scale)}, (wy + ${f(l.vy)} * t) * ${f(l.scale)}, ${l.seed});`).join('\n');
  return `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

// The window of tiles the frame shows, one texel each and one tile wider on every side (edge-extended): the exploration.
uniform sampler2D uField;
// Five texels per window tile: (kind code, art cell x, art cell y, sheen gain), the kind's colour, its accent, (steady hue or -1, hue patch,
// how many of the 16 dither ranks the finer level wins), and its detail: (texel count, coarser level, finer level, weight of the finer).
uniform sampler2D uTile;
// 16 by 16 hues for every window tile near a region border, one patch under another.
uniform sampler2D uPatch;
// The tileset's atlas, 8 bits a channel.
uniform sampler2D uAtlas;
// The world pixel at the frame's top left corner, and the first window tile.
uniform ivec2 uOrigin;
uniform ivec2 uTile0;
// The clock the glint and the mist read (0 when motion is reduced), and the factor the thin mist option puts on the veil.
uniform float uTime;
uniform float uMistScale;
// Pixels along a cell of the atlas, and 1 when a change of detail is dithered, 0 when it is blended.
uniform int uAtlasSize;
uniform int uDither;

out vec4 outColor;

const int TILE_PX = ${TILE_PIXELS};
const float MIST_R = ${f(MIST_COLOR[0])};
const float MIST_G = ${f(MIST_COLOR[1])};
const float MIST_B = ${f(MIST_COLOR[2])};

float ss(float e0, float e1, float x) {
  float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

// The reveal curves of the tuning (src/reveal/reveal.ts), each a smoothstep of the exploration; the texel curve is the CPU's.
float revMist(float e) { return (1.0 - ss(${ramp(tuning.mist)}, e)) * uMistScale; }
float revSaturation(float e) { return ss(${ramp(tuning.saturation)}, e); }
float revHueSpan(float e) { return 360.0 * ss(${ramp(tuning.hue)}, e); }
float revMetallic(float e) { return ss(${ramp(tuning.metallic)}, e); }

float quantize(float u, float texels) {
  return (floor(u * texels) + 0.5) / texels;
}

// The reference's hash (src/core/rng.ts): 32-bit wrap-around products, which is what unsigned integers do here.
float hash4(int a, int b, int c, int d) {
  uint h = uint(a) * 0x27d4eb2du ^ uint(b) * 0x165667b1u ^ uint(c) * 0x9e3779b1u ^ uint(d) * 0x85ebca6bu;
  h = (h ^ (h >> 15)) * 0x2c1b3c6du;
  h = (h ^ (h >> 12)) * 0x297a2d39u;
  return float(h ^ (h >> 15)) / 4294967296.0;
}

float valueNoise(float x, float y, int seed) {
  float fx0 = floor(x);
  float fy0 = floor(y);
  int ix = int(fx0);
  int iy = int(fy0);
  float fx = x - fx0;
  float fy = y - fy0;
  float sx = fx * fx * (3.0 - 2.0 * fx);
  float sy = fy * fy * (3.0 - 2.0 * fy);
  float h00 = hash4(ix, iy, seed, 0);
  float h10 = hash4(ix + 1, iy, seed, 0);
  float h01 = hash4(ix, iy + 1, seed, 0);
  float h11 = hash4(ix + 1, iy + 1, seed, 0);
  float top = h00 + (h10 - h00) * sx;
  float bottom = h01 + (h11 - h01) * sx;
  return top + (bottom - top) * sy;
}

// The drifting mist (src/reveal/mist.ts): layered value noise over world position and the clock.
float mistNoise(float wx, float wy, float t) {
  float n = 0.0;
${layers}
  return clamp(n, 0.0, 1.0);
}

// The glint that sweeps across the ground from above (src/reveal/metal.ts).
float sweepBand(int tx, int ty, float t) {
  float fr = float(tx + ty) * ${f(SWEEP_TILE_FREQ)} - t / ${f(SWEEP_SECONDS)};
  float wrapped = fr - floor(fr);
  return 1.0 - ss(0.0, ${f(SWEEP_HALF_WIDTH)}, abs(wrapped - 0.5));
}

// The rank 0 to 15 of a place in the 4 by 4 ordered dither (BAYER in src/reveal/detail.ts), from its bits: the table is [0 8 2 10; 12 4 14 6; 3 11 1 9; 15 7 13 5].
int bayerRank(int x, int y) {
  int a = x ^ y;
  return ((a & 1) << 3) | ((y & 1) << 2) | (((a >> 1) & 1) << 1) | ((y >> 1) & 1);
}

vec4 fetchTile(int i, int j, int k) {
  return texelFetch(uTile, ivec2(${TILE_TEXELS} * i + k, j), 0);
}

float fieldAt(int i, int j) {
  return texelFetch(uField, ivec2(i, j), 0).r;
}

// The colour of a tile at a quantized (u, v): its atlas cell, or the procedural texture of its kind (src/render/textures.ts).
vec3 tileColor(int code, int ax, int ay, vec3 kc, vec3 ka, float u, float v, int tx, int ty) {
  if (ax >= 0) {
    int last = uAtlasSize - 1;
    int x = ax + min(last, int(floor(u * float(uAtlasSize))));
    int y = ay + min(last, int(floor(v * float(uAtlasSize))));
    vec4 px = texelFetch(uAtlas, ivec2(x, y), 0);
    return px.rgb * px.a + kc * (1.0 - px.a);
  }
  float n = hash4(int(floor(u * 16.0)), int(floor(v * 16.0)), tx, ty);
  if (code == 1) {
    float r = length(vec2(u - 0.5, v - 0.5));
    if (r < 0.18) return ka;
    float k = r < 0.46 ? n * 0.5 : 0.85;
    return kc + (vec3(0.06, 0.2, 0.1) - kc) * k;
  }
  if (code == 2) {
    float k = 0.5 + 0.5 * sin((v * 3.0 + u + float(tx) * 0.7) * 6.283) > 0.82 ? 0.8 : n * 0.15;
    return kc + (ka - kc) * k;
  }
  if (code == 3) {
    float r = length(vec2(u - 0.5, v - 0.5));
    if (r < 0.2) return ka;
    if (r < 0.4) return kc;
    vec3 path = vec3(0.78, 0.66, 0.44);
    return path + (kc - path) * (n * 0.2);
  }
  if (code == 4) {
    float k = mod(floor(u * 8.0), 2.0) == 0.0 ? n : n * 0.3;
    return kc + (ka - kc) * k;
  }
  return kc + (ka - kc) * (n * n);
}

// rgbToHsl and hslToRgb of src/core/color.ts: hue in degrees, saturation and lightness in 0 to 1.
vec3 rgbToHsl(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float l = (mx + mn) / 2.0;
  float d = mx - mn;
  if (d < 1e-9) return vec3(0.0, 0.0, l);
  float s = clamp(d / (1.0 - abs(2.0 * l - 1.0)), 0.0, 1.0);
  float h = mx == c.r ? (c.g - c.b) / d : (mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0);
  h = h * 60.0;
  if (h < 0.0) h = h + 360.0;
  return vec3(h, s, l);
}

vec3 hslToRgb(float h, float s, float l) {
  float c = (1.0 - abs(2.0 * l - 1.0)) * s;
  float hp = mod(h, 360.0) / 60.0;
  float x = c * (1.0 - abs(mod(hp, 2.0) - 1.0));
  float m = l - c / 2.0;
  vec3 q;
  if (hp < 1.0) q = vec3(c, x, 0.0);
  else if (hp < 2.0) q = vec3(x, c, 0.0);
  else if (hp < 3.0) q = vec3(0.0, c, x);
  else if (hp < 4.0) q = vec3(0.0, x, c);
  else if (hp < 5.0) q = vec3(x, 0.0, c);
  else q = vec3(c, 0.0, x);
  return vec3(q.x + m, q.y + m, q.z + m);
}

void main() {
  int px = int(gl_FragCoord.x);
  int py = int(gl_FragCoord.y);
  int wpx = uOrigin.x + px;
  int wpy = uOrigin.y + py;
  // The pixel's centre in tiles and its place in its tile: exact, because the camera's origin is a whole pixel.
  float wx = (float(wpx) + 0.5) / float(TILE_PX);
  float wy = (float(wpy) + 0.5) / float(TILE_PX);
  int tx = wpx >> 4;
  int ty = wpy >> 4;
  int fx = wpx & 15;
  int fy = wpy & 15;
  float lu = (float(fx) + 0.5) / float(TILE_PX);
  float lv = (float(fy) + 0.5) / float(TILE_PX);
  int ti = tx - uTile0.x;
  int tj = ty - uTile0.y;

  // The tile's own exploration, and whether it and its eight neighbours agree (flatAround).
  float eTile = fieldAt(ti + 1, tj + 1);
  bool same = true;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      if (fieldAt(ti + 1 + dx, tj + 1 + dy) != eTile) same = false;
    }
  }

  // The exploration this pixel is revealed with: the tile's, or sampled between tile centres and rounded to 1/1024 (src/render/sample.ts).
  float e = eTile;
  if (!same) {
    float gx = wx - 0.5;
    float gy = wy - 0.5;
    int x0 = int(floor(gx));
    int y0 = int(floor(gy));
    float sfx = gx - float(x0);
    float sfy = gy - float(y0);
    int ci = x0 - uTile0.x + 1;
    int cj = y0 - uTile0.y + 1;
    float a = fieldAt(ci, cj);
    float b = fieldAt(ci + 1, cj);
    float c = fieldAt(ci, cj + 1);
    float d = fieldAt(ci + 1, cj + 1);
    float top = a + (b - a) * sfx;
    float bottom = c + (d - c) * sfx;
    float es = top + (bottom - top) * sfy;
    e = floor(clamp(es, 0.0, 1.0) * 1024.0 + 0.5) / 1024.0;
  }

  float mist = revMist(e);
  float saturation = revSaturation(e);
  float hueSpan = revHueSpan(e);
  float metallic = revMetallic(e);

  vec4 t0 = fetchTile(ti, tj, 0);
  vec3 kc = fetchTile(ti, tj, 1).rgb;
  vec3 ka = fetchTile(ti, tj, 2).rgb;
  vec4 t3 = fetchTile(ti, tj, 3);
  vec4 t4 = fetchTile(ti, tj, 4);
  float texels = t4.x;
  float da = t4.y;
  float db = t4.z;
  float dw = t4.w;
  int code = int(t0.x);
  int ax = int(t0.y);
  int ay = int(t0.z);

  vec3 src;
  if (dw > 0.0) {
    if (uDither != 0) {
      float tq = bayerRank(int(floor(lu * 16.0)) & 3, int(floor(lv * 16.0)) & 3) < int(t3.z) ? db : da;
      src = tileColor(code, ax, ay, kc, ka, quantize(lu, tq), quantize(lv, tq), tx, ty);
    } else {
      vec3 s0 = tileColor(code, ax, ay, kc, ka, quantize(lu, da), quantize(lv, da), tx, ty);
      vec3 s1 = tileColor(code, ax, ay, kc, ka, quantize(lu, db), quantize(lv, db), tx, ty);
      src = s0 + (s1 - s0) * dw;
    }
  } else {
    src = tileColor(code, ax, ay, kc, ka, quantize(lu, texels), quantize(lv, texels), tx, ty);
  }

  // The region's signature hue: steady inside a region, read from the tile's patch near a border (hueAt).
  float sig = t3.x;
  if (sig < 0.0) sig = texelFetch(uPatch, ivec2(fx, int(t3.y) * TILE_PX + fy), 0).r;

  // The glint (metalTop) and the drifting mist (mistExtra), from the clock this frame was given.
  float spec = 0.0;
  if (metallic > 0.0) spec = t0.w * (${f(BASE)} + (1.0 - ${f(BASE)}) * sweepBand(tx, ty, uTime));
  float extra = 0.0;
  if (mist > 0.0) extra = mist * ((mistNoise(wx, wy, uTime) - 0.5) * 0.7);

  // applyReveal (src/reveal/reveal.ts), in its order: hue, saturation, metal, mist.
  vec3 hsl = rgbToHsl(src);
  float halfSpan = hueSpan / 2.0;
  float hue = sig + clamp(mod(hsl.x - sig + 180.0, 360.0) - 180.0, -halfSpan, halfSpan);
  float sat = max(hsl.y, ${f(APPLY.tintFloor)} * (1.0 - hueSpan / 360.0)) * saturation;
  float contrast = 0.5 + (hsl.z - 0.5) * (1.0 + ${f(APPLY.metalContrast)} * metallic);
  float light = clamp(contrast + ${f(APPLY.metalLight)} * metallic * spec * spec, 0.0, 1.0);
  vec3 col = hslToRgb(hue, clamp(sat, 0.0, 1.0), light);
  float k = clamp(${f(APPLY.mistWeight)} * mist + extra, 0.0, 1.0);
  outColor = vec4(col.r + (MIST_R - col.r) * k, col.g + (MIST_G - col.g) * k, col.b + (MIST_B - col.b) * k, 1.0);
}
`;
}
