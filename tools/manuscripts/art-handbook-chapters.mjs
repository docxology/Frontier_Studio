// The figures placed inside the handbook's chapters (not its cover or plates): `file name -> () => frame`.
// The vignettes that open each chapter, the plates that explain a system, and the small spot pictures are drawn in the
// art-handbook-chapters-*.mjs modules from the real games on disk, a kit of pixel grids and the game's own reveal.

import { VIGNETTES } from './art-handbook-chapters-vignettes.mjs';
import { PLATES } from './art-handbook-chapters-plates.mjs';
import { PLATES2 } from './art-handbook-chapters-plates2.mjs';

export const HANDBOOK_CHAPTER_ART = {
  'fig_hb_vignette_edge.png': VIGNETTES.edge,
  'fig_hb_vignette_ferry.png': VIGNETTES.ferryLanding,
  'fig_hb_vignette_threeways.png': VIGNETTES.threeWays,
  'fig_hb_vignette_stair.png': VIGNETTES.stairRings,
  'fig_hb_vignette_sedge.png': VIGNETTES.sedge,
  'fig_hb_vignette_meadow.png': VIGNETTES.meadowBattle,
  'fig_hb_vignette_crossing.png': VIGNETTES.crossing,
  'fig_hb_vignette_gifts.png': VIGNETTES.gifts,
  'fig_hb_vignette_lens.png': VIGNETTES.lens,
  'fig_hb_vignette_card.png': VIGNETTES.card,
  'fig_hb_vignette_deck.png': VIGNETTES.deck,
  'fig_hb_vignette_morning.png': VIGNETTES.morning,
  'fig_hb_vignette_wall.png': VIGNETTES.wall,
  'fig_hb_vignette_shelf.png': VIGNETTES.shelf,
  'fig_hb_three_games.png': PLATES.threeGames,
  'fig_hb_crate_tree.png': PLATES2.crateToTree,
  'fig_hb_chase_wall.png': PLATES.chaseWall,
  'fig_hb_lantern_reach.png': PLATES.lanternReach,
  'fig_hb_unknown_creature.png': PLATES2.unknownCreature,
  'fig_hb_hue_wheel_friends.png': PLATES2.hueWheel,
  'fig_hb_battle_turn.png': PLATES.battleTurn,
  'fig_hb_five_choices.png': PLATES2.fiveChoices,
  'fig_hb_sight_line.png': PLATES.sightLine,
  'fig_hb_items.png': PLATES2.items,
  'fig_hb_screen_tour.png': PLATES.screenTour,
  'fig_hb_hands.png': PLATES2.hands,
  'fig_hb_pause_settings.png': PLATES.pauseSettings,
  'fig_hb_kept.png': PLATES2.kept,
  'fig_hb_basket.png': PLATES2.basket,
  'fig_hb_spot_lantern_moth.png': PLATES2.lanternMoth,
};
