// Figures: the sprites of the things on the map and of the player, seen from above. Facing, walk frame,
// the reveal, sorting by the feet, and tall tiles, each checked on real frames.

import { cameraOrigin } from '../src/render/camera.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { STRIDE, facingOf, figureSprite, walkFrame } from '../src/render/figures.ts';
import { type Frame, createFrame } from '../src/render/frame.ts';
import { drawEntitiesTopDown } from '../src/render/entities.ts';
import { TILE_PX, drawTopDown } from '../src/render/topdown.ts';
import { withPalette } from '../src/reveal/order.ts';
import { applyReveal, reveal } from '../src/reveal/reveal.ts';
import { valueAt } from '../src/world/exploration.ts';
import { hueAt } from '../src/world/regions.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { digest } from '../src/sim/replay.ts';
import { IDLE, type GameState } from '../src/sim/state.ts';
import { step } from '../src/sim/step.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { type AtlasImage, type AtlasSpec, bindArt, spritesFor } from '../src/world/art.ts';
import { kindAt } from '../src/world/map.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const W = 240;
const H = 160;
const DT = 1 / 60;

const render = (state: GameState): Frame => {
  const frame = createFrame(W, H);
  drawTopDown(state, frame);
  return frame;
};
/** The same world without its figures: the map object is a copy, which nothing is bound to, so markers and the dot are drawn. */
const withoutFigures = (state: GameState): GameState => ({ ...state, map: { ...state.map } });
const pixel = (f: Frame, x: number, y: number): number[] => [...f.data.subarray((y * f.width + x) * 4, (y * f.width + x) * 4 + 3)];
const explored = (state: GameState, level: number): GameState => {
  state.field.values.fill(level);
  return state;
};
/** True when a frame has a pixel whose channels are not all equal, that is, a colour. */
const hasColour = (f: Frame): boolean => {
  for (let i = 0; i < f.data.length; i += 4) if (f.data[i] !== f.data[i + 1] || f.data[i + 1] !== f.data[i + 2]) return true;
  return false;
};
const SIGN = { x: 11.5, y: 17.5 };

test('the starter names its figures: a traveler for the player, a signpost for the sign, a tall tree', () => {
  const { stored, maps } = readProject();
  assert.equal(stored.player.sprite, 'traveler');
  assert.deepEqual((maps.meadow as { entities: { id: string; sprite?: string }[] }).entities.find(e => e.id === 'road-sign')?.sprite, 'signpost');
  assert.equal(stored.tilesets[0].kinds.find((k: { key: string }) => k.key === 'tree').tall, true);
  const { state } = bootFromDisk();
  const art = spritesFor(state.map)!;
  assert.equal(art.player, 'traveler');
  assert.deepEqual([...art.sprites.keys()], ['traveler', 'signpost']);
  assert.equal(state.entities.find(e => e.id === 'road-sign')!.sprite, 'signpost');
  assert.equal(kindAt(state.map, 0, 0).tall, true);
});

test('facing: the four compass angles pick their own side, a diagonal reads as east or west', () => {
  assert.equal(facingOf(0), 'east');
  assert.equal(facingOf(Math.PI / 2), 'south');
  assert.equal(facingOf(Math.PI), 'west');
  assert.equal(facingOf(-Math.PI / 2), 'north');
  assert.equal(facingOf(Math.PI * 1.5), 'north');
  assert.equal(facingOf(Math.PI / 4), 'east');
  assert.equal(facingOf((3 * Math.PI) / 4), 'west');
  assert.equal(facingOf(0.3), 'east');
  assert.equal(facingOf(1.3), 'south');
});

test('facing selects the right cells: each side and frame is the atlas cell, west is east flipped', () => {
  const { stored, atlases } = readProject();
  const { state } = bootFromDisk();
  const art = spritesFor(state.map)!.sprites.get('traveler')!;
  const sheet = atlases['frontier-tiles.png']!;
  const cells = new Map<string, { col: number; row: number }>(stored.tilesets[0].atlas.cells.map((c: { name: string; col: number; row: number }) => [c.name, c]));
  const cell = (name: string, x: number, y: number): number[] => {
    const c = cells.get(name)!;
    const i = ((c.row * 16 + y) * sheet.width + c.col * 16 + x) * 4;
    return [...sheet.data.subarray(i, i + 4)];
  };
  const seen = new Set<string>();
  for (const facing of ['south', 'north', 'east'] as const) {
    for (const frame of [0, 1]) {
      const sprite = figureSprite(art, facing, frame);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) assert.deepEqual([...sprite.data.subarray((y * 16 + x) * 4, (y * 16 + x) * 4 + 4)], cell(`traveler-${facing}-${frame}`, x, y));
      seen.add(Buffer.from(sprite.data).toString('hex'));
    }
  }
  assert.equal(seen.size, 6, 'every side and walk frame is a different picture');
  for (const frame of [0, 1]) {
    const east = figureSprite(art, 'east', frame);
    const west = figureSprite(art, 'west', frame);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) assert.deepEqual([...west.data.subarray((y * 16 + x) * 4, (y * 16 + x) * 4 + 4)], [...east.data.subarray((y * 16 + (15 - x)) * 4, (y * 16 + (15 - x)) * 4 + 4)]);
  }
  // Frames wrap, so a walk phase of any size is a valid index.
  assert.equal(figureSprite(art, 'south', 2), figureSprite(art, 'south', 0));
  assert.equal(figureSprite(art, 'south', -1), figureSprite(art, 'south', 1));
  // On screen, a player facing another way is a different picture.
  const a = explored(bootFromDisk().state, 1);
  const b = explored(bootFromDisk().state, 1);
  a.player.angle = Math.PI / 2;
  b.player.angle = -Math.PI / 2;
  assert.notDeepEqual(render(a).data, render(b).data);
});

test('the walk frame advances with the distance walked, and standing still holds it', () => {
  assert.equal(walkFrame(0, 2), 0);
  assert.equal(walkFrame(STRIDE * 0.99, 2), 0);
  assert.equal(walkFrame(STRIDE, 2), 1);
  assert.equal(walkFrame(STRIDE * 2, 2), 0);
  assert.equal(walkFrame(STRIDE * 5.5, 3), 2);
  assert.equal(walkFrame(7, 1), 0);
  const { state } = bootFromDisk();
  assert.equal(state.player.walk ?? 0, 0);
  const start = { x: state.player.x, y: state.player.y };
  const frames: number[] = [];
  for (let i = 0; i < 30; i++) {
    step(state, { ...IDLE, axisX: 1 }, DT);
    frames.push(walkFrame(state.player.walk!, 2));
  }
  const moved = state.player.x - start.x;
  assert.ok(moved > 1, 'the player walked');
  assert.ok(Math.abs(state.player.walk! - Math.hypot(moved, state.player.y - start.y)) < 1e-9, 'walk is the distance covered');
  assert.deepEqual([...new Set(frames)].sort(), [0, 1], 'both frames were shown');
  // Letting go finishes the tile; once the player rests on its centre, standing still adds nothing and keeps the frame.
  for (let i = 0; i < 20; i++) step(state, IDLE, DT);
  const held = state.player.walk!;
  for (let i = 0; i < 20; i++) step(state, IDLE, DT);
  assert.equal(state.player.walk, held);
  // Pushing against a wall adds only what moved: nothing when nothing moved.
  const wall = bootFromDisk().state;
  wall.player.x = 0.5; // on the centre of the edge tile, so a push west faces the wall and goes nowhere
  wall.player.y = 20.5;
  for (let i = 0; i < 30; i++) step(wall, { ...IDLE, axisX: -1 }, DT);
  assert.equal(wall.player.walk ?? 0, 0, 'a wall stops the walk phase too');
  // Two frames on the screen: the player is a different picture a stride later, in the same place.
  const a = explored(bootFromDisk().state, 1);
  const b = explored(bootFromDisk().state, 1);
  a.player.walk = 0;
  b.player.walk = STRIDE;
  assert.notDeepEqual(render(a).data, render(b).data);
  b.player.walk = STRIDE * 2;
  assert.deepEqual(render(a).data, render(b).data);
});

test('the replay digest does not include the walk phase', () => {
  const { state } = bootFromDisk();
  const before = digest(state);
  state.player.walk = 123.456;
  assert.equal(digest(state), before);
});

test('sprites pass through the reveal with the exploration of their tile: unexplored, no coloured pixel anywhere', () => {
  const state = explored(bootFromDisk().state, 0);
  const frame = render(state);
  assert.ok(!hasColour(frame), 'a frame of unexplored ground is gray, figures included');
  // The figures are there: the frame is not the one without them.
  assert.notDeepEqual(frame.data, render(withoutFigures(state)).data);
  // Explore only the sign's tile: colour appears, and only inside that tile.
  const lit = explored(bootFromDisk().state, 0);
  lit.field.values[17 * lit.map.width + 11] = 1;
  const f = render(lit);
  const { left, top } = cameraOrigin(lit, W, H, TILE_PX);
  const x0 = Math.round((11 - left) * TILE_PX);
  const y0 = Math.round((17 - top) * TILE_PX);
  let inside = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [r, g, b] = pixel(f, x, y);
      if (r === g && g === b) continue;
      // The field is smoothed between tile centres, so colour may fade out up to half a tile past the lit tile's edge.
      assert.ok(x >= x0 - 9 && x <= x0 + 24 && y >= y0 - 9 && y <= y0 + 24, `a coloured pixel at (${x}, ${y}) lies outside the explored tile and its fade`);
      inside++;
    }
  }
  assert.ok(inside > 100, 'the explored tile shows colour');
  // The sprite itself is coloured there: the signpost's board is on top of the ground.
  const without = render(withoutFigures(lit));
  let differs = 0;
  for (let y = y0; y < y0 + 16; y++) for (let x = x0; x < x0 + 16; x++) if (pixel(f, x, y).join() !== pixel(without, x, y).join()) differs++;
  assert.ok(differs > 60, 'the signpost is drawn on the explored tile');
});

test('the player sprite is sharp even on unexplored ground, but only in gray', () => {
  const state = explored(bootFromDisk().state, 0);
  state.player.angle = Math.PI / 2;
  const frame = render(state);
  // Every row of the cell shows dark outline pixels at full detail, not coarse blocks.
  const darkRows = new Set<number>();
  for (let y = 72; y < 88; y++) for (let x = 112; x < 128; x++) if (pixel(frame, x, y)[0]! < 60) darkRows.add(y);
  assert.ok(darkRows.size >= 12, `the outline spans ${darkRows.size} rows`);
  assert.ok(!hasColour(frame));
});

test('with no art bound the markers and the dot are drawn as before', () => {
  const { stored, maps } = readProject();
  const { state } = bootProject(stored, { maps, atlases: {} });
  assert.equal(spritesFor(state.map), undefined);
  explored(state, 1);
  const frame = render(state);
  // The dot: paper at the middle, ink on its ring, as in the old view.
  assert.deepEqual(pixel(frame, W / 2, H / 2), [255, 255, 255]);
  assert.deepEqual(pixel(frame, W / 2 + 4, H / 2), [20, 20, 20]);
  // The sign is the marker the entity pass draws: every pixel it draws is in the frame.
  const markers = createFrame(W, H);
  drawEntitiesTopDown(state, markers, TILE_PX);
  let marked = 0;
  for (let i = 0; i < markers.data.length; i += 4) {
    if (markers.data[i + 3] === 0) continue;
    marked++;
    assert.deepEqual([...frame.data.subarray(i, i + 3)], [...markers.data.subarray(i, i + 3)]);
  }
  assert.ok(marked > 50, 'there is a marker in view');
  // And the figured world differs from it.
  assert.notDeepEqual(render(explored(bootFromDisk().state, 1)).data, frame.data);
});

test('an entity without a figure keeps its marker while the others are sprites', () => {
  const { state } = bootFromDisk();
  explored(state, 1);
  state.entities.push({ id: 'stone', kind: 'item', x: 13.5, y: 18.5, facing: 0, blocks: false, sprite: 'item', interact: null });
  const frame = render(state);
  const markers = createFrame(W, H);
  drawEntitiesTopDown({ ...state, entities: state.entities.slice(-1) }, markers, TILE_PX);
  let kept = 0;
  for (let i = 0; i < markers.data.length; i += 4) {
    if (markers.data[i + 3] === 0) continue;
    kept++;
    assert.deepEqual([...frame.data.subarray(i, i + 3)], [...markers.data.subarray(i, i + 3)]);
  }
  assert.ok(kept > 30);
});

/** A tree with room above and below it, away from the sign, and the free-standing frame where the player stands at (x, y). */
function treeSpot(): { tx: number; ty: number } {
  const { state } = bootFromDisk();
  // Far enough from every edge that the camera follows the player (T-03 stops it at the edges), so the player is mid-frame.
  for (let ty = 7; ty < state.map.height - 7; ty++) {
    for (let tx = 9; tx < state.map.width - 9; tx++) {
      if (kindAt(state.map, tx, ty).key === 'tree' && Math.abs(tx - 11) > 4 && Math.abs(ty - 17) > 4) return { tx, ty };
    }
  }
  throw new Error('the starter has no tree to stand by');
}

test('a person behind a tree is hidden by its top; in front of it, covers its trunk', () => {
  const { tx, ty } = treeSpot();
  const stand = (x: number, y: number): GameState => {
    const state = explored(bootFromDisk().state, 1);
    Object.assign(state.player, { x, y, angle: Math.PI / 2 });
    return state;
  };
  const region = (f: Frame, x0: number, y0: number, x1: number, y1: number): number[][] => {
    const out: number[][] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push(pixel(f, x, y));
    return out;
  };
  // Behind: the player's feet reach into the top of the tree's tile. The frame's middle column is the tile's column.
  const behind = stand(tx + 0.5, ty - 0.3);
  const bare = render(withoutFigures(behind));
  const tree = kindAt(behind.map, tx, ty);
  // The player's cell spans rows 72 to 87; the tree's upper half starts at row 85, and the dot reaches row 85 at most, so rows 86 and 87 are tree in the bare frame.
  assert.deepEqual(region(render(behind), 112, 86, 127, 87), region(bare, 112, 86, 127, 87), 'the top of the tree covers the feet of someone behind it');
  assert.notDeepEqual(region(render(behind), 112, 72, 127, 84), region(bare, 112, 72, 127, 84), 'the rest of the person is drawn above the tree');
  // The same feet over a tile that is not tall are drawn: the cover is the tree's doing.
  (tree as { tall?: boolean }).tall = false;
  try {
    assert.notDeepEqual(region(render(behind), 112, 86, 127, 87), region(bare, 112, 86, 127, 87), 'without the tall flag the feet are drawn over the tree');
  } finally {
    (tree as { tall?: boolean }).tall = true;
  }
  // In front: the person stands south of the tree and their head is drawn over its lower half.
  const front = stand(tx + 0.5, ty + 1.3);
  const bareFront = render(withoutFigures(front));
  // The cell spans rows 72 to 87; the tree's lower rows end at row 74; the dot starts at row 75.
  assert.notDeepEqual(region(render(front), 112, 72, 127, 74), region(bareFront, 112, 72, 127, 74), 'someone in front of the tree covers its trunk');
});

test('sorted by the feet: the lower figure overlaps the higher, whichever the kind', () => {
  const overlap = (state: GameState): { x: number; y: number } => {
    const art = spritesFor(state.map)!.sprites;
    const hero = figureSprite(art.get('traveler')!, 'south', 0);
    const sign = figureSprite(art.get('signpost')!, 'south', 0);
    const { left, top } = cameraOrigin(state, W, H, TILE_PX);
    const [sx, sy] = [Math.round((SIGN.x - left) * TILE_PX - 8), Math.round((SIGN.y - top) * TILE_PX - 8)];
    const [px, py] = [Math.round((state.player.x - left) * TILE_PX - 8), Math.round((state.player.y - top) * TILE_PX - 8)];
    for (let y = Math.max(sy, py); y < Math.min(sy, py) + 16; y++) {
      for (let x = Math.max(sx, px); x < Math.min(sx, px) + 16; x++) {
        const a = sign.data.subarray(((y - sy) * 16 + (x - sx)) * 4, ((y - sy) * 16 + (x - sx)) * 4 + 4);
        const b = hero.data.subarray(((y - py) * 16 + (x - px)) * 4, ((y - py) * 16 + (x - px)) * 4 + 4);
        // Both drawn there, in different colours, so which one is on top can be seen.
        if (a[3] === 255 && b[3] === 255 && (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2])) return { x, y };
      }
    }
    throw new Error('the two figures do not overlap');
  };
  const at = (y: number): { state: GameState; spot: { x: number; y: number } } => {
    const state = explored(bootFromDisk().state, 1);
    Object.assign(state.player, { x: SIGN.x, y, angle: Math.PI / 2 });
    return { state, spot: overlap(state) };
  };
  // The player south of the sign (lower): drawn over it, so the sign is not seen there.
  const south = at(SIGN.y + 0.25);
  const noSign = (s: GameState): Frame => render({ ...s, entities: [] });
  assert.deepEqual(pixel(render(south.state), south.spot.x, south.spot.y), pixel(noSign(south.state), south.spot.x, south.spot.y));
  // The player north of the sign: the sign is drawn over the player.
  const north = at(SIGN.y - 0.25);
  assert.notDeepEqual(pixel(render(north.state), north.spot.x, north.spot.y), pixel(noSign(north.state), north.spot.x, north.spot.y));
});

/** The atlas of the starter, with its figures replaced. */
function withSprites(sprites: AtlasSpec['sprites'], player?: string): () => void {
  const { stored, atlases } = readProject();
  const { state } = bootFromDisk();
  const spec = { ...(stored.tilesets[0].atlas as AtlasSpec), sprites };
  const image = atlases['frontier-tiles.png'] as AtlasImage;
  return () => bindArt(state.map, spec, image, player);
}

test('sprite lists are checked: names, both ways to say west, and the player\'s figure', () => {
  const ok = { id: 'x', south: ['grass'], north: ['grass'], east: ['grass'], mirrorWest: true };
  withSprites([ok], 'x')();
  assert.throws(withSprites([{ ...ok, south: ['nope'] }]), /sprite 'x' names the cell 'nope' for south/);
  assert.throws(withSprites([{ id: 'x', south: ['grass'], north: ['grass'], east: ['grass'] }]), /no west cells/);
  assert.throws(withSprites([{ ...ok, west: ['grass'] }]), /gives west cells and also asks to mirror/);
  assert.throws(withSprites([ok], 'ghost'), /player\.sprite names 'ghost'/);
  withSprites([{ id: 'x', south: ['grass'], north: ['grass'], east: ['grass'], west: ['tree'] }])();

  const { stored, maps } = readProject();
  const problems = (change: (p: Record<string, any>) => void): string[] => {
    const copy = structuredClone(stored);
    change(copy);
    return validateProject(copy, generatorNames(), maps).map(p => p.path);
  };
  assert.deepEqual(problems(() => {}), []);
  assert.deepEqual(problems(p => (p.player = { sprite: 3 })), ['player.sprite']);
  assert.deepEqual(problems(p => (p.tilesets[0].atlas.sprites[0].south = [])), ['tilesets[0].atlas.sprites[0].south']);
  assert.deepEqual(problems(p => (p.tilesets[0].atlas.sprites[1].id = 'traveler')), ['tilesets[0].atlas.sprites[1].id']);
  assert.deepEqual(problems(p => (p.tilesets[0].kinds[4].tall = 'yes')), ['tilesets[0].kinds[4].tall']);
  // A project that names a figure the atlas lacks does not boot, and says so in a sentence.
  const broken = structuredClone(stored);
  broken.player = { sprite: 'ghost' };
  assert.throws(() => bootProject(broken, { maps, atlases: readProject().atlases }), /player\.sprite names 'ghost'/);
  // An older project with no figures at all still boots and draws markers and the dot.
  const old = structuredClone(stored);
  delete old.player;
  delete old.tilesets[0].atlas.sprites;
  assert.equal(spritesFor(bootProject(old, { maps, atlases: readProject().atlases }).state.map), undefined);
});

test('a figure in a region with a colour order and a tinted mist is drawn with that order, as the ground under it is', () => {
  const { state } = bootFromDisk();
  explored(state, 0.7);
  state.entities.length = 0;
  const region = state.map.regionTable[0]!;
  Object.assign(region, { order: { mode: 'clockwise' }, mist: { hue: 220, strength: 0.3 } });
  const art = spritesFor(state.map)!;
  const hero = art.sprites.get(art.player!)!;
  const facing = facingOf(state.player.angle);
  const sprite = figureSprite(hero, facing, walkFrame(state.player.walk ?? 0, hero.frames[facing].length));
  const { left, top } = cameraOrigin(state, W, H, TILE_PX);
  const px = Math.round((state.player.x - left) * TILE_PX - sprite.width / 2);
  const py = Math.round((state.player.y - top) * TILE_PX - sprite.height / 2);
  const marked = render(state);
  Object.assign(region, { order: undefined, mist: undefined });
  const plain = render(state);
  const e = valueAt(state.field, Math.floor(state.player.x), Math.floor(state.player.y));
  const p = withPalette({ ...reveal(e, state.tuning), mist: 0 }, { order: { mode: 'clockwise' }, mist: { hue: 220, strength: 0.3 } });
  let checked = 0;
  let differed = 0;
  for (let y = 0; y < sprite.height; y++) for (let x = 0; x < sprite.width; x++) {
    const at = (y * sprite.width + x) * 4;
    if (sprite.data[at + 3] !== 255) continue;
    const want = applyReveal([sprite.data[at]! / 255, sprite.data[at + 1]! / 255, sprite.data[at + 2]! / 255], p, hueAt(state.map, state.player.x, state.player.y));
    const got = pixel(marked, px + x, py + y);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(got[k]! - want[k]! * 255) < 1.01, `figure pixel (${x}, ${y}), channel ${k}`);
    checked++;
    if (got.some((v, k) => v !== pixel(plain, px + x, py + y)[k])) differed++;
  }
  assert.ok(checked > 20 && differed > 0, `${checked} opaque pixels checked, ${differed} changed by the order`);
});
