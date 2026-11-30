// The figures the manuscripts may place, and what each one shows. figures.mjs draws exactly these;
// facts.mjs --check refuses a manuscript that places a figure not listed here.

import { gameIds } from '../games.mjs';

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** A count in words (digits past ten), for the titles and captions that count games. */
export const countWord = n => NUMBER_WORDS[n] ?? String(n);

/** The number of games on disk, in words. */
export const GAMES = countWord(gameIds().length);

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
  'fig_hb_cover.png': 'The handbook cover: a lamp-lit clearing of full colour in a gray, misted, blocky country, with Teasel the lamp-keeper in the foreground and her lamp-hut at the crossroads, drawn from the real top-down renderer laid out as receding ground, under a title cartouche.',
  'fig_hb_plate1.png': 'The handbook, second page: a map of the Lowlight, the real maps of the Saltwrack coast, the meadow country and Tickwood laid out as lands in a sea of mist, with the traveller\'s trail in colour, place names, a compass and a legend of the five stages.',
  'fig_hb_plate2.png': 'The handbook, third page: one place seen three ways, from above, from behind and through the traveller\'s own eyes, drawn by the three real views from the same game state with the same signpost marked in each, a one-tile scale bar on the plan, and a plaque under each camera medallion.',
  'fig_hb_plate3.png': 'The handbook, fourth page: a place waking, the same road drawn five times by the real chase view from Unseen to Metallic on a staircase of cards, with all five stages at once in rings seen from above and a bestiary margin of creatures going from gray shapes to colour.',
  // ---- The handbook's chapter pictures (tools/manuscripts/art-handbook-chapters.mjs): fig_hb_*.png ----
  'fig_hb_vignette_edge.png': 'The preface vignette: a traveller and a small creature on a knoll at the edge of a gray country, with a band of spectrum waiting low on the far horizon.',
  'fig_hb_vignette_ferry.png': 'The first chapter vignette: the ferry at the landing, gray crates for trees on the far shore, and the lamp-keeper holding up a lantern whose small light turns the planks to colour, with bollards, a mooring rope, barrels and gulls round the landing.',
  'fig_hb_vignette_threeways.png': 'The second chapter vignette: one place drawn by the real game from above, from behind and from the player\'s own eyes, in three numbered frames with the signpost bracketed in each, a small window beside each showing where its camera stands, and the key that steps from one view to the next.',
  'fig_hb_vignette_stair.png': 'The third chapter vignette: a lantern on a flat stone at the top of a stair, and colour spreading from it ring by ring across the field, drawn through the game\'s own reveal, with three dotted contour rings on the ground named Metallic, Spectrum and Mono where the lamp\'s field falls below each stage start, moss on the stair and birds in the sky.',
  'fig_hb_vignette_sedge.png': 'The fourth chapter vignette: a round gray creature lifting its head above the sedge, with a traveller, a small companion and the lamp-keeper waiting in colour.',
  'fig_hb_vignette_meadow.png': 'The fifth chapter vignette: the reeds part around an unknown gray shape while a companion steps forward and the lamp-keeper holds up a lens.',
  'fig_hb_vignette_crossing.png': 'The sixth chapter vignette: the drover and her ember-coloured creature at the crossing, beside the hearth where the traveller wakes.',
  'fig_hb_vignette_gifts.png': 'The seventh chapter vignette: at the foot of the stair the lamp-keeper holds out a flask and a sliver of lamp glass.',
  'fig_hb_vignette_lens.png': 'The eighth chapter vignette: a brass lens held up, with the real first-person view and its display seen through the glass.',
  'fig_hb_vignette_card.png': 'The ninth chapter vignette: the worn card pinned inside the lamp-hut door, with a hand marked for walking on one side and a thumb on the touch buttons on the other, a lit lantern and a bell hanging beside them.',
  'fig_hb_vignette_deck.png': 'The tenth chapter vignette: the ferry deck, with ginger for the unsteady, a still horizon, and posts notched in a different pattern for every stage of the shore, with a cup of ginger tea, a lifebelt, two lamps, a far sail and gulls.',
  'fig_hb_vignette_morning.png': 'The eleventh chapter vignette: the lamp-hut at dusk with the kettle set down, and the same hut in the morning with the lantern still in its window.',
  'fig_hb_vignette_wall.png': 'The twelfth chapter vignette: the lamp-hut wall of pencilled maps with one bare patch left for the next piece, pins and tape on the sheets, a pencilled compass rose and a jar of pencils on the rail.',
  'fig_hb_vignette_shelf.png': 'The glossary vignette: a shelf of curios, each with a paper label, from a beacon and a key to a creature unmet, seen, captured and mastered.',
  'fig_hb_three_games.png': `${GAMES[0].toUpperCase()}${GAMES.slice(1)} postcards, one from each game that comes with the studio, each a real frame drawn by the game in one of the three views.`,
  'fig_hb_chase_wall.png': 'Three real chase-view frames as a wall comes up behind the player: the camera draws in, and the figure thins out, until the chase view is first person.',
  'fig_hb_crate_tree.png':'One tile with a tree on it, drawn through the reveal at four levels of knowing, from a few gray blocks to full colour.',
  'fig_hb_lantern_reach.png': 'A real map with the sight circle and the wider beacon circle drawn over the exploration they leave, ground outside both still gray.',
  'fig_hb_unknown_creature.png': 'One creature drawn at each level of knowing, unmet, seen, seen often, captured and mastered, above the reveal ramp with each level marked.',
  'fig_hb_hue_wheel_friends.png': 'The hue wheel as a ring of eight little creatures, with an arrow from each to the creature it hits hardest, a quarter of the wheel before its own colour, each creature shown twice, calm and glad.',
  'fig_hb_battle_turn.png': 'The real battle screen with its foe plate, its own plate, message box and menu numbered, and the order of a turn along the foot.',
  'fig_hb_five_choices.png': 'Five cards for the five things you can do in a battle: Fight, Switch, Run, Attune and Bag.',
  'fig_hb_sight_line.png': 'A real top-down map with the tiles a challenger notices tinted gold, as the game itself computes them, and a tile to the side where the player is not seen.',
  'fig_hb_items.png': 'The four kinds of item, a tonic, a whetstone, a lens filter and a key, each with what it does.',
  'fig_hb_screen_tour.png': 'The real first-person view with its heads-up display numbered: compass, corner map, region and bar, lens, reticle and prompt.',
  'fig_hb_hands.png': 'A keyboard, a gamepad and a phone drawn as friendly objects, with the keys and buttons the game reads, matching src/input.',
  'fig_hb_pause_settings.png': 'The real pause menu of a game played from a link, and its Settings screen at the top of its list and scrolled to the foot.',
  'fig_hb_kept.png': 'What a game played from a link keeps, its settings and the place you stand, beside what the studio\'s Playtest keeps.',
  'fig_hb_basket.png': 'A game as a picnic basket: maps, creatures, words and pictures, with a fork beside it for copying.',
  'fig_hb_spot_lantern_moth.png': 'A lantern in the dark with moths round its glass, the glossary\'s beacon.',
  // ---- The architecture paper's own pictures (tools/manuscripts/art-architecture.mjs) ----
  'fig_ar_cover.png': 'The architecture paper cover: a panorama of one game swept from Unseen to Metallic, and below the title panel one game state drawn by the real top-down, chase and first-person views with the cameras\' fans and the five reveal curves on the same exploration axis.',
  'fig_ar_plate1.png': 'Plate 1, the system at a glance: the layers of src/ as read from tools/boundaries.mjs with their file and line counts, the three seams, the games that feed them, the path of a frame and a step, the gate, the tools and the evidence.',
  'fig_ar_plate2.png': 'Plate 2, the reveal contract on one page: the five ramps of reveal() on one exploration axis with the stage starts and the sight cap, real top-down tiles at twenty-one exploration values, the four lines of the colour function, and the invariants as checks run when the page is drawn.',
  'fig_ar_plate3.png': `Plate 3, one state, three views, ${GAMES} games: each shipped game drawn by the top-down, chase and first-person views from one state at a radial reveal, with plan and elevation insets of each camera, the parity guarantee and the frame sizes.`,
  // ---- The architecture paper's diagrams (tools/manuscripts/art-architecture-diagrams.mjs): fig_ar_*.png ----
  'fig_ar_bands.png': 'The stage partition of exploration: the five stages as bands, where sight stops and deeds take over, and the five ramps of reveal() drawn on the same axis.',
  'fig_ar_colour.png': 'What happens to one pixel between a texture sample and the frame: hue window, saturation, lightness and glint, mist, with the parameter or view input that each step takes.',
  'fig_ar_step.png': 'One call of step() as a numbered flow, in the order of its source: the battle check, the script check, the view switch, movement, sight, beacons, deeds, crossings, encounters, growth, scripts, interaction, the clock and the start of a battle.',
  'fig_ar_state.png': 'The components of GameState, read from its interface, each with the module of the simulation that writes it: the step itself, another simulation module, the presentation that empties the event queue, or nothing after boot.',
  'fig_ar_battle.png': 'The battle as a state machine in two layers: the resolver phases choose, replace and ended with what moves between them, and the simulation around them that begins a battle and ends it on a confirmation.',
  'fig_ar_story.png': 'The model of scripts: triggers start a script, its steps change flags, items, things, places and battles or request a deed, tasks complete once and run a script, and beacons and deeds are the only way the exploration field rises past sight.',
  'fig_ar_replay.png': 'The replay loop: a live game is recorded, the recording is replayed against its project to a digest and checkpoints, and the digest is compared with the stored one.',
  'fig_ar_cameras.png': 'The top-down, chase and first-person cameras in plan and in elevation for one player and one wall, with the chase camera computed by chaseCamera and its boom shortened by the wall.',
  'fig_ar_raycast.png': 'One ray of the first-person view crossing grid cells by the raycaster\'s recurrence, passing two low fences and ending at a wall, in plan and in elevation along the ray.',
  'fig_ar_project.png': 'A game folder as it is on disk, with what an export carries, the keys of its project file, and the stages of bootProject with the problems each stage can report.',
  'fig_ar_export.png': 'What a game export, a desktop folder and the public site contain, with the layers of the source that an export reaches counted from the player\'s imports.',
  'fig_ar_evidence.png': 'The verification pyramid: the gate, the tests, parity and the reference renderer, whole-game recordings, golden frames and what the evidence does not cover, with the counts read from disk.',
};

/** Whose a figure is: `fig_hb_` files are the handbook's alone, `fig_ar_` files the architecture paper's alone, the rest are shared. */
export const figuresFor = lane => Object.keys(FIGURES).filter(f => (f.startsWith('fig_hb_') ? lane === 'handbook' : f.startsWith('fig_ar_') ? lane === 'architecture' : true));

/** The size of a full page in pixels (US letter at 150 to the inch): the cover and the three plates that follow it. */
export const PAGE = [1275, 1650];

/** The four full pages each manuscript opens with, in order; the preamble of each places them before the contents. */
export const FRONT_PAGES = { handbook: ['fig_hb_cover.png', 'fig_hb_plate1.png', 'fig_hb_plate2.png', 'fig_hb_plate3.png'], architecture: ['fig_ar_cover.png', 'fig_ar_plate1.png', 'fig_ar_plate2.png', 'fig_ar_plate3.png'] };

/** The folder the manuscripts reference figures from, relative to the manuscript source directory. */
export const FIGURE_PREFIX = '../../output/figures/';
