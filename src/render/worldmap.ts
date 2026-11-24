// The world map: every tile of the map in one picture, one or two pixels to a tile.
// Each tile goes through the reveal like anything else, so an unexplored map is gray and
// explored places show their stage. A view reads the state and never changes it.

import type { Rgb } from '../core/color.ts';
import { REVEAL_STAGES, applyReveal, reveal } from '../reveal/reveal.ts';
import type { GameState } from '../sim/state.ts';
import { valueAt } from '../world/exploration.ts';
import { kindAt, regionAt } from '../world/map.ts';
import { type Frame, put } from './frame.ts';
import { drawLines, drawText, fillRect, lineWidth, measureLines, wrapText } from './text.ts';
import { LINE_HEIGHT } from './font.ts';

const INK: Rgb = [0.08, 0.08, 0.08];
const PAPER: Rgb = [1, 1, 1];
/** Behind and around the map: gray, so it never adds a colour of its own. */
const BACKDROP: Rgb = [0.16, 0.16, 0.16];

/** A rectangle of a frame. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Where the map lies in a rectangle: pixels per tile (1 or 2) and the corner of tile 0,0. */
export interface MapLayout {
  readonly scale: 1 | 2;
  readonly left: number;
  readonly top: number;
}

/** Two pixels to a tile when the whole map fits that way, otherwise one; centred in the rectangle. */
export function layoutMap(state: GameState, area: Rect): MapLayout {
  const { width, height } = state.map;
  const scale = width * 2 <= area.width && height * 2 <= area.height ? 2 : 1;
  return {
    scale,
    left: area.x + Math.floor((area.width - width * scale) / 2),
    top: area.y + Math.floor((area.height - height * scale) / 2),
  };
}

function drawInto(frame: Frame, state: GameState, area: Rect): void {
  const { map, field, player, tuning } = state;
  const { scale, left, top } = layoutMap(state, area);
  const x0 = Math.max(area.x, 0);
  const y0 = Math.max(area.y, 0);
  const x1 = Math.min(area.x + area.width, frame.width);
  const y1 = Math.min(area.y + area.height, frame.height);
  const set = (x: number, y: number, c: Rgb) => {
    if (x >= x0 && x < x1 && y >= y0 && y < y1) put(frame, x, y, c);
  };
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(frame, x, y, BACKDROP);

  for (let ty = 0; ty < map.height; ty++) {
    for (let tx = 0; tx < map.width; tx++) {
      const p = reveal(valueAt(field, tx, ty), tuning);
      const c = applyReveal(kindAt(map, tx, ty).color, p, regionAt(map, tx, ty).hue);
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) set(left + tx * scale + dx, top + ty * scale + dy, c);
    }
  }

  // Lit beacons: a paper spot on the tile's first pixel, with the rest of a two-pixel tile in ink.
  for (const cell of state.litBeacons) {
    const bx = left + (cell % map.width) * scale;
    const by = top + Math.floor(cell / map.width) * scale;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) set(bx + dx, by + dy, dx === 0 && dy === 0 ? PAPER : INK);
  }

  // The player: a paper pixel on the tile they stand in, ringed in ink.
  const px = left + Math.floor(player.x) * scale;
  const py = top + Math.floor(player.y) * scale;
  const r = scale;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) set(px + dx, py + dy, INK);
  set(px, py, PAPER);
}

/** Draw the whole map into a frame, centred, at one or two pixels per tile. */
export function drawWorldMap(frame: Frame, state: GameState): void {
  drawInto(frame, state, { x: 0, y: 0, width: frame.width, height: frame.height });
}

/**
 * The map as a whole screen, sized to a view-sized frame: a title, the map centred, and a short
 * legend of the five stages. The pause menu can call this to show the map.
 */
export function drawWorldMapScreen(frame: Frame, state: GameState): void {
  fillRect(frame, 0, 0, frame.width, frame.height, BACKDROP);
  const margin = 6;
  const title = 'World map';
  drawText(frame, title, Math.floor((frame.width - lineWidth(title, 2)) / 2), margin, PAPER, { scale: 2 });
  const mapTop = margin + 2 * LINE_HEIGHT + 4;

  // The legend: a swatch of grass at each stage's start, then its name; then what the marks mean.
  const hue = regionAt(state.map, Math.floor(state.player.x), Math.floor(state.player.y)).hue;
  const grass = state.map.kinds ? state.map.kinds[0]!.color : ([0.36, 0.66, 0.3] as Rgb);
  const swatchSize = 8;
  const gap = 6;
  const start = (i: number) => (i === 0 ? 0 : state.tuning.stages[REVEAL_STAGES[i]!.name as keyof typeof state.tuning.stages]);
  // Each swatch is the stage's own look, taken midway through it (the last at full exploration).
  const items = REVEAL_STAGES.map((s, i) => ({ name: s.name, color: applyReveal(grass, reveal(i === REVEAL_STAGES.length - 1 ? 1 : (start(i) + start(i + 1)) / 2, state.tuning), hue) }));
  const rows: (typeof items)[] = [[]];
  let rowWidth = 0;
  for (const item of items) {
    const w = swatchSize + 3 + lineWidth(item.name);
    if (rowWidth > 0 && rowWidth + gap + w > frame.width - 2 * margin) {
      rows.push([]);
      rowWidth = 0;
    }
    rows[rows.length - 1]!.push(item);
    rowWidth += (rowWidth > 0 ? gap : 0) + w;
  }
  const note = wrapText('White dot: you. White spot: a lit beacon.', frame.width - 2 * margin);
  const legendHeight = rows.length * (swatchSize + 3) + 4 + measureLines(note, 0, 0).height;
  const legendTop = frame.height - margin - legendHeight;
  rows.forEach((row, i) => {
    let x = margin;
    const y = legendTop + i * (swatchSize + 3);
    for (const item of row) {
      fillRect(frame, x, y, swatchSize, swatchSize, item.color);
      drawText(frame, item.name, x + swatchSize + 3, y, PAPER);
      x += swatchSize + 3 + lineWidth(item.name) + gap;
    }
  });
  drawLines(frame, note, margin, legendTop + rows.length * (swatchSize + 3) + 4, PAPER);

  drawInto(frame, state, { x: 0, y: mapTop, width: frame.width, height: Math.max(0, legendTop - 4 - mapTop) });
}
