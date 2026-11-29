// The handbook's own pictures: its cover, the three full-page plates after it, and the figures only it places.
// Each is drawn by code from the games on disk and the drawing kit (draw.mjs); nothing is a hand-made image.

import { PAGE } from './figure-files.mjs';
import { INK, PAPER, canvas, centered, rect } from './draw.mjs';

function placeholder(label, shade) {
  const out = canvas(PAGE[0], PAGE[1], PAPER);
  for (let y = 0; y < PAGE[1]; y += 50) rect(out, 0, y, PAGE[0], 25, [shade, shade * 0.9, 0.8]);
  centered(out, label, PAGE[0] / 2, PAGE[1] / 2, INK, 8);
  return out;
}

/** `file name -> () => frame`; figures.mjs draws these with the shared figures. */
export const HANDBOOK_ART = {
  'fig_hb_cover.png': () => placeholder('COVER', 0.9),
  'fig_hb_plate1.png': () => placeholder('PLATE 1', 0.8),
  'fig_hb_plate2.png': () => placeholder('PLATE 2', 0.7),
  'fig_hb_plate3.png': () => placeholder('PLATE 3', 0.6),
};
