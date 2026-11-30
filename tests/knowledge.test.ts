import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chroma, hueDelta, rgbToHsl } from '../src/core/color.ts';
import { hash } from '../src/core/rng.ts';
import { revealValue } from '../src/reveal/knowledge.ts';
import { blendDetail, detailAt } from '../src/reveal/detail.ts';
import { withPalette } from '../src/reveal/order.ts';
import { DEFAULT_TUNING, applyReveal, quantize, reveal } from '../src/reveal/reveal.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { bootFromDisk } from './support/project.ts';
import { createFrame } from '../src/render/frame.ts';
import { createSprite, drawSprite } from '../src/render/sprite.ts';

const SIZE = 16;
const HUE = 200;

/** Red, green, blue and yellow quadrants; the top-left 4x4 corner is transparent. */
function testSprite() {
  const s = createSprite(SIZE, SIZE);
  const colors = [[230, 40, 30], [40, 200, 60], [30, 60, 230], [230, 210, 40]];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const c = colors[(y >= 8 ? 2 : 0) + (x >= 8 ? 1 : 0)]!;
      const i = (y * SIZE + x) * 4;
      s.data.set([...c, x < 4 && y < 4 ? 0 : 255], i);
    }
  return s;
}

const rgbAt = (data: Uint8ClampedArray, x: number, y: number) => [0, 1, 2].map((k) => data[(y * SIZE + x) * 4 + k]! / 255) as [number, number, number];
const draw = (value: number) => {
  const f = createFrame(SIZE, SIZE);
  drawSprite(f, testSprite(), 0, 0, value, HUE);
  return f;
};
const opaque = (f: ReturnType<typeof draw>) => [...Array(SIZE * SIZE).keys()].filter((i) => f.data[i * 4 + 3] === 255);

test('a sprite goes from gray, to one hue, to full colour', () => {
  for (const e of [0, 0.2]) {
    const f = draw(e);
    for (const i of opaque(f)) assert.ok(chroma(rgbAt(f.data, i % SIZE, Math.floor(i / SIZE))) < 0.01, `gray at ${e}`);
  }
  const mono = draw(0.5);
  for (const i of opaque(mono)) {
    const c = rgbAt(mono.data, i % SIZE, Math.floor(i / SIZE));
    assert.ok(chroma(c) > 0.05, 'coloured');
    assert.ok(Math.abs(hueDelta(rgbToHsl(c)[0], HUE)) < 6, 'signature hue only');
  }
  const full = draw(1);
  const hues = new Set(opaque(full).map((i) => Math.round(rgbToHsl(rgbAt(full.data, i % SIZE, Math.floor(i / SIZE)))[0] / 30)));
  assert.ok(hues.size >= 3, 'several hues are open');
  for (const [x, y, src] of [[6, 6, [230, 40, 30]], [2, 12, [30, 60, 230]]] as const) {
    const c = rgbAt(full.data, x, y);
    assert.ok(Math.abs(hueDelta(rgbToHsl(c)[0], rgbToHsl(src.map((v) => v / 255) as [number, number, number])[0])) < 2, 'source hue kept');
  }
});

test('transparent pixels stay transparent', () => {
  for (const e of [0, 0.3, 0.7, 1]) {
    const f = draw(e);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) assert.equal(f.data[(y * SIZE + x) * 4 + 3], 0, `alpha at ${e}`);
    assert.equal(f.data[(10 * SIZE + 10) * 4 + 3], 255);
  }
});

test('coarse stages draw the sprite in blocks', () => {
  const blocks = (e: number) => new Set(opaque(draw(e)).map((i) => rgbAt(draw(e).data, i % SIZE, Math.floor(i / SIZE)).join())).size;
  assert.ok(blocks(0) < blocks(0.4));
  const f = draw(0);
  assert.deepEqual(rgbAt(f.data, 9, 9), rgbAt(f.data, 15, 15));
});

test('a thing is drawn with the lower of its knowledge and its tile', () => {
  assert.equal(revealValue(0.9, 0.3), 0.3);
  assert.equal(revealValue(0.2, 1), 0.2);
  assert.equal(revealValue(2, -1), 0);
  assert.deepEqual(draw(revealValue(1, 0)).data, draw(0).data);
});

// ---- Detail and palette (R-11, R-12) ----

/** A sprite of varied, fully opaque pixels, so two levels of detail differ. */
function noisySprite() {
  const s = createSprite(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const l = 0.9 * (0.45 + 0.25 * hash(x, y, 3));
    s.data.set([Math.round(255 * 2 * l * 0.9), Math.round(255 * 2 * l * 0.55), Math.round(255 * 2 * l * 0.25), 255], (y * SIZE + x) * 4);
  }
  return s;
}

/** The largest change of any channel, in bytes, between consecutive frames as `value` rises from 0 to 0.29 (the texels ramp, before any colour opens) in steps of 0.29 / 250. */
const biggestStep = (draw: (value: number) => Uint8ClampedArray): number => {
  let before = draw(0);
  let worst = 0;
  for (let i = 1; i <= 250; i++) {
    const now = draw((0.29 * i) / 250);
    for (let k = 0; k < now.length; k++) if (k % 4 !== 3) worst = Math.max(worst, Math.abs(now[k]! - before[k]!));
    before = now;
  }
  return worst;
};

test('a sprite changes detail as smoothly as the ground: no step of its value moves a pixel more than a tile\'s does', () => {
  const sprite = noisySprite();
  const spriteStep = biggestStep(value => {
    const f = createFrame(SIZE, SIZE);
    drawSprite(f, sprite, 0, 0, value, HUE);
    return f.data;
  });
  const { state } = bootFromDisk();
  state.entities.length = 0;
  const tileStep = biggestStep(value => {
    state.field.values.fill(value);
    const f = createFrame(240, 160);
    drawTopDown(state, f);
    // The top-left corner, away from the player's figure.
    const out = new Uint8ClampedArray(40 * 40 * 4);
    for (let y = 0; y < 40; y++) out.set(f.data.subarray(y * 240 * 4, (y * 240 + 40) * 4), y * 40 * 4);
    return out;
  });
  assert.ok(spriteStep <= tileStep, `the sprite jumps ${spriteStep} bytes in one step, the tile ${tileStep}`);
  // The hard-edged picture it replaces jumps far more at a stage boundary: the test sees a pop.
  const popped = biggestStep(value => {
    const f = createFrame(SIZE, SIZE);
    const p = reveal(value);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const at = (Math.min(SIZE - 1, Math.floor(quantize((y + 0.5) / SIZE, p.texels) * SIZE)) * SIZE + Math.min(SIZE - 1, Math.floor(quantize((x + 0.5) / SIZE, p.texels) * SIZE))) * 4;
      const c = applyReveal([sprite.data[at]! / 255, sprite.data[at + 1]! / 255, sprite.data[at + 2]! / 255], p, HUE);
      f.data.set([c[0] * 255, c[1] * 255, c[2] * 255, 255], (y * SIZE + x) * 4);
    }
    return f.data;
  });
  assert.ok(popped > 4 * Math.max(1, tileStep), `an unblended sprite jumps ${popped} bytes`);
});

test('between two levels of detail a sprite pixel is the two quantized samples mixed by the weight the tiles use', () => {
  const sprite = noisySprite();
  for (const value of [0.05, 0.15, 0.25, 0.35]) {
    const f = createFrame(SIZE, SIZE);
    drawSprite(f, sprite, 0, 0, value, HUE);
    const d = detailAt(value, DEFAULT_TUNING);
    assert.ok(d.w > 0, `${value} lies between two levels`);
    for (const [x, y] of [[3, 3], [9, 4], [12, 13]] as const) {
      const out = new Float64Array(3);
      blendDetail(out, d, (x + 0.5) / SIZE, (y + 0.5) / SIZE, (c, u, v) => {
        const at = (Math.min(SIZE - 1, Math.floor(v * SIZE)) * SIZE + Math.min(SIZE - 1, Math.floor(u * SIZE))) * 4;
        c[0] = sprite.data[at]! / 255;
        c[1] = sprite.data[at + 1]! / 255;
        c[2] = sprite.data[at + 2]! / 255;
      });
      const want = applyReveal([out[0]!, out[1]!, out[2]!], reveal(value), HUE);
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(f.data[(y * SIZE + x) * 4 + k]! - want[k]! * 255) < 1.01, `value ${value} at (${x}, ${y}), channel ${k}`);
    }
  }
});

test('a sprite in a region with a colour order and a tinted mist is drawn with that order and tint', () => {
  const region = { order: { mode: 'clockwise' as const }, mist: { hue: 220, strength: 0.3 } };
  const sprite = noisySprite();
  let differed = 0;
  for (const value of [0.35, 0.45, 0.7, 0.8]) {
    const plain = createFrame(SIZE, SIZE);
    const marked = createFrame(SIZE, SIZE);
    drawSprite(plain, sprite, 0, 0, value, HUE);
    drawSprite(marked, sprite, 0, 0, value, HUE, DEFAULT_TUNING, false, region);
    const p = withPalette(reveal(value), region);
    const d = detailAt(value, DEFAULT_TUNING);
    for (const [x, y] of [[3, 3], [9, 4], [12, 13]] as const) {
      const out = new Float64Array(3);
      blendDetail(out, d, (x + 0.5) / SIZE, (y + 0.5) / SIZE, (c, u, v) => {
        const at = (Math.min(SIZE - 1, Math.floor(v * SIZE)) * SIZE + Math.min(SIZE - 1, Math.floor(u * SIZE))) * 4;
        c[0] = sprite.data[at]! / 255;
        c[1] = sprite.data[at + 1]! / 255;
        c[2] = sprite.data[at + 2]! / 255;
      });
      const src: [number, number, number] = d.w > 0 ? [out[0]!, out[1]!, out[2]!] : rgbAt(sprite.data, x, y);
      const want = applyReveal(src, p, HUE);
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(marked.data[(y * SIZE + x) * 4 + k]! - want[k]! * 255) < 1.01, `value ${value} at (${x}, ${y}), channel ${k}`);
    }
    if (marked.data.some((v, i) => v !== plain.data[i])) differed++;
  }
  assert.ok(differed >= 3, 'the order and the tint change the picture at most of these values');
  // Gray stays gray whatever the region says.
  const gray = createFrame(SIZE, SIZE);
  drawSprite(gray, sprite, 0, 0, 0.1, HUE, DEFAULT_TUNING, false, region);
  for (let i = 0; i < gray.data.length; i += 4) assert.ok(Math.abs(gray.data[i]! - gray.data[i + 1]!) <= 1 && Math.abs(gray.data[i + 1]! - gray.data[i + 2]!) <= 1);
});
