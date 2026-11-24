import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chroma, hueDelta, rgbToHsl } from '../src/core/color.ts';
import { revealValue } from '../src/reveal/knowledge.ts';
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
