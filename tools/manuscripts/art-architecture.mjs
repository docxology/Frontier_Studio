// The architecture's own pictures: its cover, the three full-page plates after it, and the figures only it places.
// Each is drawn by code from the games on disk and the drawing kit (draw.mjs); nothing is a hand-made image.
// The four pages are drawn by art-architecture-cover.mjs and art-architecture-plate1.mjs to -plate3.mjs, on the shared
// kit art-architecture-kit.mjs.

import { drawCover } from './art-architecture-cover.mjs';
import { drawPlate1 } from './art-architecture-plate1.mjs';
import { drawPlate2 } from './art-architecture-plate2.mjs';
import { drawPlate3 } from './art-architecture-plate3.mjs';

/** `file name -> () => frame`; figures.mjs draws these with the shared figures. */
export const ARCHITECTURE_ART = {
  'fig_ar_cover.png': drawCover,
  'fig_ar_plate1.png': drawPlate1,
  'fig_ar_plate2.png': drawPlate2,
  'fig_ar_plate3.png': drawPlate3,
};
