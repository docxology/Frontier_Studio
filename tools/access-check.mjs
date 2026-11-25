// Shows that the stages stay distinguishable without colour (backlog R-09), and which touching regions
// have hues too close under the common colour-vision deficiencies.
//
//   node tools/access-check.mjs [project folder]      (default projects/starter)
//
// For each stage it draws the top-down view with the stage marks on, passes the frame through each
// simulated way of seeing (gray, protan, deutan, tritan) and reads the stage back from the marks alone.
// Then it lists every pair of touching regions with its least distance. Exit 1 if any stage is misread
// or any pair is too close.

import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { DEFICIENCIES, MIN_HUE_DELTA_E, adjacentHueClashes, grayscale, hueSeparation, isMarkLuma, readStage, simulate } from '../src/reveal/access.ts';
import { REVEAL_STAGES } from '../src/reveal/reveal.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { decodeMap } from '../src/content/map.ts';
import { createFrame } from '../src/render/frame.ts';
import { TILE_PX, drawTopDown } from '../src/render/topdown.ts';
import { isMain, requireNode } from './lib.mjs';
import { readProjectDir } from './project.mjs';

const INSIDE = { unseen: 0.02, sketch: 0.25, mono: 0.5, spectrum: 0.72, metallic: 0.95 };
const WAYS = ['gray', ...DEFICIENCIES];

/** The stage read from the tile at pixel (px, py), after the given way of seeing. */
function readTile(frame, px, py, way) {
  const cell = TILE_PX / 8;
  const shares = [];
  for (let cy = 0; cy < 8; cy++) {
    for (let cx = 0; cx < 8; cx++) {
      let n = 0;
      for (let y = 0; y < cell; y++) {
        for (let x = 0; x < cell; x++) {
          const i = ((py + cy * cell + y) * frame.width + px + cx * cell + x) * 4;
          const c = [frame.data[i] / 255, frame.data[i + 1] / 255, frame.data[i + 2] / 255];
          const seen = way === 'gray' ? grayscale(c) : simulate(c, way);
          if (isMarkLuma(0.2126 * seen[0] + 0.7152 * seen[1] + 0.0722 * seen[2])) n++;
        }
      }
      shares.push(n / (cell * cell));
    }
  }
  return readStage(shares);
}

/** Per stage and way of seeing: how many of the sampled tiles read as that stage. */
export function stageReport(folder) {
  const rows = [];
  for (const { name } of REVEAL_STAGES) {
    const row = { stage: name, ways: {} };
    for (const way of WAYS) {
      const { state } = bootProject(folder.stored, { maps: folder.maps, atlases: folder.atlases, strings: folder.strings });
      state.field.values.fill(INSIDE[name]);
      state.player.x = Math.floor(state.player.x) + 0.5; // tiles align to the pixel grid when the player stands at a half tile
      state.player.y = Math.floor(state.player.y);
      const frame = createFrame(240, 160);
      drawTopDown(state, frame, { access: { cues: true } });
      let right = 0;
      let total = 0;
      for (let ty = 0; ty < 9; ty++) {
        for (let tx = 0; tx < 14; tx++) {
          total++;
          if (readTile(frame, tx * TILE_PX, ty * TILE_PX, way) === name) right++;
        }
      }
      row.ways[way] = { right, total };
    }
    rows.push(row);
  }
  return rows;
}

/** One line per pair of touching regions in the project's listed maps, with its distance. */
export function pairReport(folder) {
  const rows = [];
  for (const name of folder.stored.world?.maps ?? []) {
    const file = folder.maps[name];
    if (file === undefined) continue;
    const map = decodeMap(file);
    const hues = map.regions.map(r => r.hue);
    for (const c of adjacentHueClashes(map.regionIds, map.width, hues, Infinity)) {
      const pair = hueSeparation(hues[c.a], hues[c.b]);
      rows.push({ map: name, a: map.regions[c.a].name, b: map.regions[c.b].name, deltaE: pair.deltaE, under: pair.under, ok: pair.deltaE >= MIN_HUE_DELTA_E });
    }
  }
  return rows;
}

if (isMain(import.meta.url)) {
  requireNode();
  const dir = process.argv[2] ?? join(fileURLToPath(new URL('..', import.meta.url)), 'projects', 'starter');
  const folder = readProjectDir(dir);
  let bad = 0;
  console.log('Stage read back from the marks alone (tiles read right / tiles):');
  for (const row of stageReport(folder)) {
    const cells = WAYS.map(w => `${w} ${row.ways[w].right}/${row.ways[w].total}`);
    for (const w of WAYS) if (row.ways[w].right / row.ways[w].total < 0.9) bad++;
    console.log(`  ${row.stage.padEnd(9)} ${cells.join('  ')}`);
  }
  console.log(`Touching regions (least distance over normal and deficient vision, at least ${MIN_HUE_DELTA_E}):`);
  const pairs = pairReport(folder);
  if (pairs.length === 0) console.log('  none');
  for (const p of pairs) {
    if (!p.ok) bad++;
    console.log(`  ${p.ok ? 'ok  ' : 'WARN'} ${p.map}: ${p.a} / ${p.b}  ${p.deltaE.toFixed(0)} (${p.under})`);
  }
  if (bad) process.exit(1);
}
