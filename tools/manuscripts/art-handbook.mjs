// The handbook's own pictures: its cover and the three full-page plates after it. Each is drawn by code from the games
// on disk, the real renderers (src/render) and the drawing kit (draw.mjs, art-handbook-kit.mjs); nothing is a
// hand-made image. Each page is the whole sheet (PAGE in figure-files.mjs), edge to edge.
//
//   cover   art-handbook-cover.mjs   the lamp-lit clearing, Teasel, the lamp-hut, and the title cartouche
//   plate 1 art-handbook-plate1.mjs  a map of the Lowlight
//   plate 2 art-handbook-plate2.mjs  one place seen three ways
//   plate 3 art-handbook-plate3.mjs  a place waking, from Unseen to Metallic
//
// The chapter pictures are in art-handbook-chapters.mjs.

import { drawCover } from './art-handbook-cover.mjs';
import { drawPlate1 } from './art-handbook-plate1.mjs';
import { drawPlate2 } from './art-handbook-plate2.mjs';
import { drawPlate3 } from './art-handbook-plate3.mjs';

/** `file name -> () => frame`; figures.mjs draws these with the shared figures. */
export const HANDBOOK_ART = {
  'fig_hb_cover.png': drawCover,
  'fig_hb_plate1.png': drawPlate1,
  'fig_hb_plate2.png': drawPlate2,
  'fig_hb_plate3.png': drawPlate3,
};
