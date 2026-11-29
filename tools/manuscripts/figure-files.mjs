// The figures the manuscripts may place, and what each one shows. figures.mjs draws exactly these;
// facts.mjs --check refuses a manuscript that places a figure not listed here.

/** File name under docs/manuscript/<name>/output/figures/, with the sentence that says what the figure shows. */
export const FIGURES = {
  'fig_stages.png': 'The five reveal stages, left to right, each drawn by the real top-down view (upper row) and the real first-person view (lower row) at the same place in the starter project.',
  'fig_views.png': 'One scene in both views: the top-down view and the first-person view of the same place, drawn from the same game state.',
  'fig_triple.png': 'One scene in the three views: the top-down view, the chase view from behind the player and the first-person view, drawn from the same game state.',
  'fig_curves.png': 'The reveal curves: texel count, mist, saturation, hue span and metallic strength against exploration, drawn from reveal() itself, with the stage starts marked.',
  'fig_layers.png': 'The layers of src/ and the imports each may make, drawn from tools/boundaries.mjs as a diagram with the redundant arrows removed.',
  'fig_frame.png': 'The path of a frame and a step: input becomes an intent, the step is the only writer of the game state, a view reads the state into a frame, and the project, the reveal, recordings, events and frame digests meet that path.',
  'fig_hues.png': 'The hue wheel with the starter project\'s species and region signature hues placed on it; achromatic species sit in the centre.',
  // ---- The handbook's own pictures (tools/manuscripts/art-handbook.mjs) ----
  'fig_hb_cover.png': 'The handbook cover: a full page.',
  'fig_hb_plate1.png': 'The handbook, second page: a full-page plate.',
  'fig_hb_plate2.png': 'The handbook, third page: a full-page plate.',
  'fig_hb_plate3.png': 'The handbook, fourth page: a full-page plate.',
  // ---- The handbook's chapter pictures (tools/manuscripts/art-handbook-chapters.mjs): fig_hb_*.png ----
  // ---- The architecture paper's own pictures (tools/manuscripts/art-architecture.mjs) ----
  'fig_ar_cover.png': 'The architecture paper cover: a full page.',
  'fig_ar_plate1.png': 'The architecture paper, second page: a full-page plate.',
  'fig_ar_plate2.png': 'The architecture paper, third page: a full-page plate.',
  'fig_ar_plate3.png': 'The architecture paper, fourth page: a full-page plate.',
  // ---- The architecture paper's diagrams (tools/manuscripts/art-architecture-diagrams.mjs): fig_ar_*.png ----
};

/** Whose a figure is: `fig_hb_` files are the handbook's alone, `fig_ar_` files the architecture paper's alone, the rest are shared. */
export const figuresFor = lane => Object.keys(FIGURES).filter(f => (f.startsWith('fig_hb_') ? lane === 'handbook' : f.startsWith('fig_ar_') ? lane === 'architecture' : true));

/** The size of a full page in pixels (US letter at 150 to the inch): the cover and the three plates that follow it. */
export const PAGE = [1275, 1650];

/** The four full pages each manuscript opens with, in order; the preamble of each places them before the contents. */
export const FRONT_PAGES = { handbook: ['fig_hb_cover.png', 'fig_hb_plate1.png', 'fig_hb_plate2.png', 'fig_hb_plate3.png'], architecture: ['fig_ar_cover.png', 'fig_ar_plate1.png', 'fig_ar_plate2.png', 'fig_ar_plate3.png'] };

/** The folder the manuscripts reference figures from, relative to the manuscript source directory. */
export const FIGURE_PREFIX = '../../output/figures/';
