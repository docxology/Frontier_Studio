// R-09: reveal that does not depend on colour vision.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Rgb, hslToRgb } from '../src/core/color.ts';
import { DEFICIENCIES, MIN_HUE_DELTA_E, STAGE_MARKS, THIN_MIST, accessInto, accessOptions, accessReveal, adjacentHueClashes, deltaE, grayscale, hueSeparation, isMarkLuma, marked, readStage, simulate } from '../src/reveal/access.ts';
import { REVEAL_STAGES, type RevealStage, reveal, revealCache } from '../src/reveal/reveal.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { type Frame, type View, createFrame } from '../src/render/frame.ts';
import { TILE_PX, drawTopDown } from '../src/render/topdown.ts';
import { warnings } from '../src/studio/problems.ts';
import type { Project } from '../src/content/project.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const asProject = (value: unknown): Project => value as Project;
const STAGES = REVEAL_STAGES.map(s => s.name);
/** An exploration value well inside each stage. */
const INSIDE: Record<RevealStage, number> = { unseen: 0.02, sketch: 0.25, mono: 0.5, spectrum: 0.72, metallic: 0.95 };

/** A whole world at one stage, drawn top-down with the player centred on a tile corner so tiles align to pixels. */
function drawAt(stage: RevealStage, draw: View, options?: Parameters<View>[2], size: [number, number] = [240, 160]): Frame {
  const { state } = bootFromDisk();
  state.field.values.fill(INSIDE[stage]);
  state.player.x = 30.5;
  state.player.y = 20;
  const frame = createFrame(...size);
  draw(state, frame, options);
  return frame;
}

/** Colour removed: the luminance of each pixel, 0 to 1. */
const lumaOf = (frame: Frame, x: number, y: number): number => {
  const i = (y * frame.width + x) * 4;
  const g = grayscale([frame.data[i]! / 255, frame.data[i + 1]! / 255, frame.data[i + 2]! / 255]);
  return g[0];
};

/** For each of the 8x8 cells of the tile, the share of its pixels at an extreme luminance, for the tile whose top-left pixel is (px, py) in a top-down frame. */
function cellsAt(frame: Frame, px: number, py: number): number[] {
  const cell = TILE_PX / 8;
  const out: number[] = [];
  for (let cy = 0; cy < 8; cy++) {
    for (let cx = 0; cx < 8; cx++) {
      let n = 0;
      for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) if (isMarkLuma(lumaOf(frame, px + cx * cell + x, py + cy * cell + y))) n++;
      out.push(n / (cell * cell));
    }
  }
  return out;
}

test('with the marks off the picture is byte-identical, in both views', () => {
  for (const [draw, size] of [[drawTopDown, [240, 160]], [drawFirstPerson, [160, 100]]] as const) {
    for (const stage of STAGES) {
      const plain = drawAt(stage, draw, undefined, [...size]);
      for (const off of [{}, { access: {} }, { access: { cues: false, thinMist: false } }, { access: undefined }]) {
        assert.deepEqual(drawAt(stage, draw, off, [...size]).data, plain.data, `${stage} with ${JSON.stringify(off)}`);
      }
    }
  }
  assert.equal(accessOptions({}), undefined);
  assert.equal(accessOptions({ highContrast: false, stageCues: false }), undefined);
});

test('with colour removed, the marks tell the five stages apart by what they measure', () => {
  const tiles: Array<[number, number]> = [];
  // Whole tiles inside the frame: the player stands on x = 30.5, y = 20, so tile corners fall on the 16-pixel grid.
  for (let ty = 0; ty < 9; ty++) for (let tx = 0; tx < 6; tx++) tiles.push([tx * TILE_PX, ty * TILE_PX]);
  let right = 0;
  let total = 0;
  const wrong: string[] = [];
  for (const stage of STAGES) {
    const frame = drawAt(stage, drawTopDown, { access: { cues: true } });
    for (const [px, py] of tiles) {
      total++;
      const got = readStage(cellsAt(frame, px, py));
      if (got === stage) right++;
      else wrong.push(`${stage} read as ${got} at ${px},${py}`);
    }
  }
  assert.ok(right / total >= 0.95, `${right} of ${total} tiles read right; first misses: ${wrong.slice(0, 5).join('; ')}`);
});

test('without the marks, the same reading cannot tell the stages apart', () => {
  let right = 0;
  let total = 0;
  for (const stage of STAGES) {
    const frame = drawAt(stage, drawTopDown);
    for (let ty = 0; ty < 9; ty++) for (let tx = 0; tx < 6; tx++) {
      total++;
      if (readStage(cellsAt(frame, tx * TILE_PX, ty * TILE_PX)) === stage) right++;
    }
  }
  assert.ok(right / total < 0.5, `${right} of ${total} read right without marks`);
});

test('the marks differ stage by stage and cover more of the tile as the place is better known', () => {
  const coverage = (s: RevealStage): number => {
    let n = 0;
    for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) if (STAGE_MARKS[s](cx, cy)) n++;
    return n / 64;
  };
  assert.equal(coverage('unseen'), 0);
  for (let i = 1; i < STAGES.length; i++) assert.ok(coverage(STAGES[i]!) > coverage(STAGES[i - 1]!), `${STAGES[i]} marks more than ${STAGES[i - 1]}`);
  assert.equal(marked('mono', 0.5, 3 / 8 + 0.01), true);
});

test('the marks survive every colour-vision deficiency: they are luminance, not hue', () => {
  const frame = drawAt('spectrum', drawTopDown, { access: { cues: true } });
  for (const kind of DEFICIENCIES) {
    const cells: number[] = [];
    // Simulate the deficiency on the drawn pixels, then read the marks from the result in gray.
    const sim: Frame = createFrame(frame.width, frame.height);
    for (let i = 0; i < frame.data.length; i += 4) {
      const c = simulate([frame.data[i]! / 255, frame.data[i + 1]! / 255, frame.data[i + 2]! / 255], kind);
      sim.data[i] = c[0] * 255;
      sim.data[i + 1] = c[1] * 255;
      sim.data[i + 2] = c[2] * 255;
      sim.data[i + 3] = 255;
    }
    cells.push(...cellsAt(sim, TILE_PX, TILE_PX));
    assert.equal(readStage(cells), 'spectrum', kind);
  }
});

test('the cue is laid over the tile only where the stage marks', () => {
  const out = [0.5, 0.5, 0.5];
  accessInto(out, reveal(0.02), 0.1, 0.1);
  assert.deepEqual(out, [0.5, 0.5, 0.5], 'unseen is bare');
  const p = reveal(0.95);
  const light = [0.9, 0.9, 0.9];
  accessInto(light, p, 0, 0);
  assert.ok(light[0]! < 0.5, 'a mark on light ground is dark');
  const dark = [0.1, 0.1, 0.1];
  accessInto(dark, p, 0, 0);
  assert.ok(dark[0]! > 0.4, 'a mark on dark ground is light');
});

test('thinning the mist scales it and nothing else; off it is the lookup itself', () => {
  const lookup = revealCache();
  assert.equal(accessReveal(lookup, undefined), lookup);
  assert.equal(accessReveal(lookup, { cues: true }), lookup);
  const thin = accessReveal(lookup, { thinMist: true });
  for (const e of [0, 0.1, 0.3, 0.7, 1]) {
    const a = lookup(e);
    const b = thin(e);
    assert.equal(b.mist, a.mist * THIN_MIST);
    assert.equal(b.stage, a.stage);
    assert.equal(b.texels, a.texels);
    assert.equal(thin(e), b, 'one thinned value per source value');
  }
  // In a frame: a thinner veil is no lighter than the full one (the veil is lighter than the ground).
  const full = drawAt('sketch', drawTopDown);
  const clear = drawAt('sketch', drawTopDown, { access: { thinMist: true } });
  let more = 0;
  for (let i = 0; i < full.data.length; i += 4) if (Math.abs(clear.data[i]! - full.data[i]!) > 2) more++;
  assert.ok(more > 1000, 'the thin mist changes the picture');
});

test('colour-vision simulation behaves: neutral grays stay put, and the red-green pair collapses', () => {
  for (const kind of DEFICIENCIES) {
    for (const g of [0, 0.3, 0.7, 1]) {
      const c = simulate([g, g, g], kind);
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(c[i]! - g) < 0.01, `${kind} moves gray ${g}`);
    }
  }
  const red: Rgb = [0.8, 0.1, 0.1];
  const green: Rgb = [0.1, 0.55, 0.1];
  assert.ok(deltaE(red, green) > 60, 'plainly different to full colour vision');
  assert.ok(deltaE(simulate(red, 'deutan'), simulate(green, 'deutan')) < deltaE(red, green) * 0.6, 'deutan closes much of the gap');
  assert.ok(deltaE(simulate(red, 'protan'), simulate(green, 'protan')) < deltaE(red, green) * 0.6, 'protan closes much of the gap');
  assert.equal(deltaE(red, red), 0);
});

test('hue separation takes the worst way of seeing and is symmetric', () => {
  const near = hueSeparation(24, 128);
  assert.equal(near.under, 'deutan');
  assert.ok(near.deltaE < MIN_HUE_DELTA_E);
  assert.equal(hueSeparation(128, 24).deltaE, near.deltaE);
  assert.equal(hueSeparation(40, 40).deltaE, 0);
  assert.ok(hueSeparation(128, 208).deltaE >= MIN_HUE_DELTA_E, 'the starter pair is fine');
  const sample = (h: number): Rgb => hslToRgb([h, 0.7, 0.5]);
  assert.ok(sample(10)[0] > 0);
});

test('adjacent regions with close hues are found, regions that only share a corner or are far apart are not', () => {
  // Three columns: region 0 | 1 | 2, four tiles wide, one row of regions per row.
  const width = 6;
  const regions = [0, 0, 1, 1, 2, 2, 0, 0, 1, 1, 2, 2];
  const hues = [24, 128, 300];
  const clashes = adjacentHueClashes(regions, width, hues);
  assert.deepEqual(clashes.map(c => [c.a, c.b]), [[0, 1]]);
  // Regions 0 and 2 never touch, though their hues may be near: no warning.
  assert.deepEqual(adjacentHueClashes(regions, width, [24, 200, 30]).map(c => [c.a, c.b]), []);
  // A row end does not wrap to the next row.
  assert.deepEqual(adjacentHueClashes([0, 0, 1, 1], 2, [24, 128]).map(c => [c.a, c.b]), [[0, 1]]);
  assert.deepEqual(adjacentHueClashes([0, 1, 1, 0], 2, [24, 128]).map(c => [c.a, c.b]), [[0, 1]]);
  assert.deepEqual(adjacentHueClashes([0, 1, 2, 2], 2, [24, 200, 260]).map(c => [c.a, c.b]), []);
});

test('the validator warns about two touching regions whose hues are too close, and the starter stays clean', () => {
  const { stored, maps } = readProject();
  assert.deepEqual(warnings(asProject(stored), maps), []);
  const bent = JSON.parse(JSON.stringify(maps.meadow));
  // Make Emberlow (24) as green as Fernreach (128) is: they touch in the starter's meadow only if the map says so,
  // so check the real adjacency first and move whichever pair touches.
  const names = bent.regions.map((r: { name: string }) => r.name);
  assert.deepEqual(names, ['Fernreach', 'Tarnwater', 'Emberlow']);
  bent.regions[1].hue = 140; // Tarnwater next to Fernreach (128)
  const found = warnings(asProject(stored), { ...maps, meadow: bent }).filter(w => w.path.startsWith('maps/meadow.json#regions'));
  assert.ok(found.length >= 1, 'a warning is raised');
  assert.match(found[0]!.message, /Fernreach|Tarnwater/);
  assert.match(found[0]!.message, /hard to tell apart/);
});

test('first person: the marks appear on walls and ground once a place is known, and not on unseen ground', () => {
  const unseenPlain = drawAt('unseen', drawFirstPerson, undefined, [160, 100]);
  const unseenCued = drawAt('unseen', drawFirstPerson, { access: { cues: true } }, [160, 100]);
  assert.deepEqual(unseenCued.data, unseenPlain.data, 'unseen carries no marks');
  for (const stage of ['sketch', 'mono', 'spectrum', 'metallic'] as const) {
    const plain = drawAt(stage, drawFirstPerson, undefined, [160, 100]);
    const cued = drawAt(stage, drawFirstPerson, { access: { cues: true } }, [160, 100]);
    let changed = 0;
    for (let i = 0; i < plain.data.length; i += 4) if (plain.data[i] !== cued.data[i]) changed++;
    assert.ok(changed > 200, `${stage}: ${changed} pixels carry a mark`);
  }
});

test('the settings carry the option, off by default, and it reaches the view options', async () => {
  const { createSettingsStore } = await import('../src/settings/store.ts');
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const store = createSettingsStore(() => storage, () => false);
  assert.equal(store.get().stageCues, false);
  assert.equal(accessOptions(store.get()), undefined);
  store.update({ stageCues: true });
  assert.deepEqual(accessOptions(store.get()), { cues: true, thinMist: false });
  assert.equal(createSettingsStore(() => storage, () => false).get().stageCues, true, 'saved');
  store.update({ stageCues: false, highContrast: true });
  assert.deepEqual(accessOptions(store.get()), { cues: false, thinMist: true });
  mem.set('frontier-studio.settings.v1', JSON.stringify({ stageCues: 'yes' }));
  const bad = createSettingsStore(() => storage, () => false);
  assert.equal(bad.get().stageCues, false);
  assert.ok(bad.notes().some(n => n.includes('stageCues')));
});
