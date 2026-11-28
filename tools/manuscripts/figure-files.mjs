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
};

/** The folder the manuscripts reference figures from, relative to the manuscript source directory. */
export const FIGURE_PREFIX = '../../output/figures/';
