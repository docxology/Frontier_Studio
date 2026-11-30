// Where the map sits on the canvas, and what the editor draws: pure, so checked in Node.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readProject } from './support/project.ts';
import type { MapFile } from '../src/content/map.ts';
import type { TilesetDef } from '../src/content/project.ts';
import { applyReveal, quantize, reveal } from '../src/reveal/reveal.ts';
import { createFrame } from '../src/render/frame.ts';
import { tileColor } from '../src/render/textures.ts';
import { type Overlays, buildScene, drawScene, levelTint, patchCells, shadeHeights, wallTint } from '../src/studio/map/draw.ts';
import { canvasPoint, centreOn, clampPan, fitView, nearestTile, panBy, tileAt, zoomAt } from '../src/studio/map/view.ts';
import { kindAt, regionAt } from '../src/world/map.ts';

const CANVAS = { width: 640, height: 448 };
const MAP = { width: 60, height: 36 };
const NONE: Overlays = { collision: false, regions: false, encounters: false, entities: false, grid: false, heights: null };

test('fit picks the largest whole zoom and centres the map', () => {
  const v = fitView(MAP, CANVAS);
  assert.equal(v.zoom, 10);
  assert.deepEqual([v.ox, v.oy], [20, 44]);
  assert.equal(fitView({ width: 255, height: 255 }, CANVAS).zoom, 1);
  assert.equal(fitView({ width: 16, height: 16 }, CANVAS).zoom, 16, 'capped');
});

test('tiles under pixels, inside and outside the map', () => {
  const v = fitView(MAP, CANVAS);
  assert.deepEqual(tileAt(v, MAP, 20, 44), { x: 0, y: 0 });
  assert.deepEqual(tileAt(v, MAP, 29, 53), { x: 0, y: 0 });
  assert.deepEqual(tileAt(v, MAP, 30, 54), { x: 1, y: 1 });
  assert.equal(tileAt(v, MAP, 10, 44), null);
  assert.equal(tileAt(v, MAP, 620, 44), null);
  assert.deepEqual(nearestTile(v, MAP, -50, 9999), { x: 0, y: 35 }, 'a drag past the edge stays on the edge');
});

test('zooming keeps the tile under the pointer under the pointer', () => {
  let v = { zoom: 4, ox: 0, oy: 0 };
  const big = { width: 200, height: 150 };
  v = panBy(v, -100, -80, big, CANVAS);
  const before = tileAt(v, big, 300, 200)!;
  const after = zoomAt(v, 8, 300, 200, big, CANVAS);
  assert.equal(after.zoom, 8);
  assert.deepEqual(tileAt(after, big, 300, 200), before);
  assert.equal(zoomAt(v, 99, 0, 0, big, CANVAS).zoom, 16);
  assert.equal(zoomAt(v, 0, 0, 0, big, CANVAS).zoom, 1);
});

test('panning cannot drag the map off the canvas, and a small map stays centred', () => {
  const big = { width: 200, height: 150 };
  const v = clampPan({ zoom: 4, ox: 500, oy: 500 }, big, CANVAS);
  assert.deepEqual([v.ox, v.oy], [0, 0]);
  const far = clampPan({ zoom: 4, ox: -9999, oy: -9999 }, big, CANVAS);
  assert.deepEqual([far.ox, far.oy], [CANVAS.width - 800, CANVAS.height - 600]);
  const small = panBy(fitView(MAP, CANVAS), 100, 100, MAP, CANVAS);
  assert.deepEqual([small.ox, small.oy], [20, 44]);
  const centred = centreOn({ zoom: 8, ox: 0, oy: 0 }, 100, 75, big, CANVAS);
  assert.deepEqual(tileAt(centred, big, 320, 224), { x: 100, y: 75 });
});

test('a pointer is placed on the canvas through the CSS scale', () => {
  const rect = { left: 100, top: 50, width: 320, height: 224 };
  assert.deepEqual(canvasPoint(rect, 100, 50, CANVAS), { x: 0, y: 0 });
  assert.deepEqual(canvasPoint(rect, 260, 162, CANVAS), { x: 320, y: 224 });
  assert.throws(() => canvasPoint({ ...rect, width: 0 }, 1, 1, CANVAS), /no size/);
});

const starterScene = () => {
  const { stored, maps, atlases } = readProject();
  const set = (stored.tilesets as TilesetDef[])[0]!;
  return { scene: buildScene(maps.meadow as MapFile, set, atlases[set.atlas!.file]), set };
};

test('a drawn tile is the renderer\'s own tile, with the art bound when the image is there', () => {
  const { scene } = starterScene();
  assert.equal(scene.artNote, null);
  const frame = createFrame(CANVAS.width, CANVAS.height);
  const view = { zoom: 8, ox: 0, oy: 0 };
  drawScene(frame, scene, view, { preview: null, overlays: NONE });
  for (const [tx, ty, px, py] of [[3, 2, 3, 5], [10, 18, 4, 1], [30, 20, 0, 0]] as const) {
    const x = tx * 8 + px;
    const y = ty * 8 + py;
    const [r, g, b] = tileColor(kindAt(scene.world, tx, ty), (px + 0.5) / 8, (py + 0.5) / 8, tx, ty);
    const i = (y * frame.width + x) * 4;
    assert.equal(frame.data[i + 3], 255);
    assert.ok(Math.abs(frame.data[i]! - r * 255) <= 1 && Math.abs(frame.data[i + 1]! - g * 255) <= 1 && Math.abs(frame.data[i + 2]! - b * 255) <= 1, `pixel of tile (${tx}, ${ty})`);
  }
});

test('without the atlas image the scene says why the textures are procedural', () => {
  const { stored, maps } = readProject();
  const set = (stored.tilesets as TilesetDef[])[0]!;
  const scene = buildScene(maps.meadow as MapFile, set, undefined);
  assert.match(scene.artNote!, /art\/frontier-tiles\.png.*not loaded.*procedural/);
});

test('the preview draws through reveal and applyReveal at the chosen exploration', () => {
  const { scene } = starterScene();
  const frame = createFrame(CANVAS.width, CANVAS.height);
  const view = { zoom: 8, ox: 0, oy: 0 };
  for (const e of [0.05, 0.4, 1]) {
    drawScene(frame, scene, view, { preview: e, overlays: NONE });
    const p = reveal(e);
    const [tx, ty, px, py] = [12, 7, 5, 2];
    const [r, g, b] = applyReveal(tileColor(kindAt(scene.world, tx, ty), quantize((px + 0.5) / 8, p.texels), quantize((py + 0.5) / 8, p.texels), tx, ty), p, regionAt(scene.world, tx, ty).hue);
    const i = ((ty * 8 + py) * frame.width + tx * 8 + px) * 4;
    assert.ok(Math.abs(frame.data[i]! - r * 255) <= 1 && Math.abs(frame.data[i + 1]! - g * 255) <= 1 && Math.abs(frame.data[i + 2]! - b * 255) <= 1, `exploration ${e}`);
  }
  // At the start of the reveal a map is gray; at the end it has colour.
  const chroma = (e: number) => {
    drawScene(frame, scene, view, { preview: e, overlays: NONE });
    let top = 0;
    for (let i = 0; i < frame.data.length; i += 4) top = Math.max(top, Math.max(frame.data[i]!, frame.data[i + 1]!, frame.data[i + 2]!) - Math.min(frame.data[i]!, frame.data[i + 1]!, frame.data[i + 2]!));
    return top;
  };
  assert.ok(chroma(0.02) < 40);
  assert.ok(chroma(0.9) > 80);
});

test('overlays tint cells, and drawing only some cells leaves the rest alone', () => {
  const { scene } = starterScene();
  const plain = createFrame(CANVAS.width, CANVAS.height);
  const tinted = createFrame(CANVAS.width, CANVAS.height);
  const view = { zoom: 8, ox: 0, oy: 0 };
  drawScene(plain, scene, view, { preview: null, overlays: NONE });
  drawScene(tinted, scene, view, { preview: null, overlays: { ...NONE, regions: true } });
  const at = (f: typeof plain, x: number, y: number) => [...f.data.slice((y * f.width + x) * 4, (y * f.width + x) * 4 + 3)];
  assert.notDeepEqual(at(plain, 3, 3), at(tinted, 3, 3));
  // Patching a cell and redrawing only it changes that cell's pixels and no others.
  const before = Uint8ClampedArray.from(plain.data);
  const cell = 5 * scene.file.width + 5;
  patchCells(scene, 'ground', [cell], scene.decoded.ground[cell] === 6 ? 0 : 6);
  patchCells(scene, 'objects', [cell], 255);
  drawScene(plain, scene, view, { preview: null, overlays: NONE }, [cell]);
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) {
    if (before[i] !== plain.data[i] || before[i + 1] !== plain.data[i + 1] || before[i + 2] !== plain.data[i + 2]) {
      changed++;
      const px = (i / 4) % plain.width;
      const py = Math.floor(i / 4 / plain.width);
      assert.ok(px >= 40 && px < 48 && py >= 40 && py < 48, `pixel (${px}, ${py}) is outside the patched tile`);
    }
  }
  assert.ok(changed > 0);
});

test('heights: the scene holds both parts, the view tints them, and the reveal preview shows them', () => {
  const { scene } = starterScene();
  assert.equal(scene.world.heights!.length, scene.file.width * scene.file.height, 'a map with no heights still has arrays to paint into');
  assert.equal(scene.world.levels!.length, scene.file.width * scene.file.height);
  const view = { zoom: 8, ox: 0, oy: 0 };
  const cell = 5 * scene.file.width + 5;
  const pixel = (f: ReturnType<typeof createFrame>, dx = 4, dy = 2) => [...f.data.slice(((5 * 8 + dy) * f.width + 5 * 8 + dx) * 4, ((5 * 8 + dy) * f.width + 5 * 8 + dx) * 4 + 3)];
  const plain = createFrame(CANVAS.width, CANVAS.height);
  drawScene(plain, scene, view, { preview: null, overlays: NONE });
  // Painting a wall height changes nothing drawn until the wall view is on, and then only that cell.
  patchCells(scene, 'walls', [cell], 12);
  assert.equal(scene.world.heights![cell], 12);
  const unshown = createFrame(CANVAS.width, CANVAS.height);
  drawScene(unshown, scene, view, { preview: null, overlays: NONE });
  assert.deepEqual(pixel(unshown), pixel(plain));
  const walls = createFrame(CANVAS.width, CANVAS.height);
  drawScene(walls, scene, view, { preview: null, overlays: { ...NONE, heights: 'walls' } });
  assert.notDeepEqual(pixel(walls), pixel(plain), 'the wall view tints the cell');
  assert.deepEqual([...walls.data.slice(0, 3)], [...plain.data.slice(0, 3)], 'and not a cell with no wall');
  const asLevels = createFrame(CANVAS.width, CANVAS.height);
  drawScene(asLevels, scene, view, { preview: null, overlays: { ...NONE, heights: 'levels' } });
  assert.deepEqual(pixel(asLevels), pixel(plain), 'the ground-level view does not show walls');
  patchCells(scene, 'levels', [cell], 3);
  drawScene(asLevels, scene, view, { preview: null, overlays: { ...NONE, heights: 'levels' } });
  assert.notDeepEqual(pixel(asLevels), pixel(plain));
  // Taller reads deeper.
  assert.ok(wallTint(40)[0] < wallTint(2)[0] && levelTint(8)[0] < levelTint(1)[0]);
  // The preview shows heights: the foot of a wall is darker, and higher ground is paler, than the same cell with none.
  const flat = createFrame(CANVAS.width, CANVAS.height);
  patchCells(scene, 'walls', [cell], 0);
  patchCells(scene, 'levels', [cell], 0);
  drawScene(flat, scene, view, { preview: 0.9, overlays: NONE });
  patchCells(scene, 'walls', [cell], 12);
  patchCells(scene, 'levels', [cell], 3);
  const raised = createFrame(CANVAS.width, CANVAS.height);
  drawScene(raised, scene, view, { preview: 0.9, overlays: NONE });
  assert.notDeepEqual(pixel(raised, 4, 7), pixel(flat, 4, 7), 'the foot of the cell differs in the preview');
  assert.notDeepEqual(pixel(raised, 4, 0), pixel(flat, 4, 0), 'and so does its top');
  assert.deepEqual(shadeHeights([0.5, 0.5, 0.5], 0.5, 0.5, 0, 0), [0.5, 0.5, 0.5], 'a flat cell is left alone');
  const unpreviewed = createFrame(CANVAS.width, CANVAS.height);
  drawScene(unpreviewed, scene, view, { preview: null, overlays: NONE });
  assert.deepEqual(pixel(unpreviewed), pixel(plain), 'with no preview the tiles are as authored');
});
