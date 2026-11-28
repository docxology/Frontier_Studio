# Manuscript status

- **State:** written. Thirteen sections and the references: a preface, twelve chapters and a glossary.
  Every chapter opens with a short scene set in the Lowlight, an invented country (original names,
  nothing from any existing game), and then explains the real system the scene showed. Each chapter
  ends by pointing to the next.
- **The way in:** the preface gives the address where the games are published,
  `https://docxology.github.io/Frontier_Studio/`, a passage called "Your first five minutes" (open,
  start card, walk, the three views, a person or a sign) and the two places to play. The chapter on
  making a game repeats the address for a reader who has not yet played.
- **Recurring cast and places:** Teasel the lamp-keeper and her lamp-hut at Oldcairn, the Lantern
  Stair, the ferryman Ambrose and the sound, the drover at the crossing, the sedge. None of them is
  data of any game; the book never names a region, creature or item of a game.
- **Covers:** the fog and the reveal as a player meets it; the three views (from above, the chase view
  and first person), the key that steps through them and the keys that choose one; the five stages and
  the deeds that raise a place (sight, beacons, a first attunement, a region's task, which may belong to
  one map); creatures, the hue chart, knowledge, the index and a creature changing form in play; a
  battle turn by turn (fight, switch, run, attune, bag), the order of a turn and the opponents;
  challengers, interacting (including an item underfoot), resting and what a lost battle costs; items
  and tasks; the heads-up displays of the two ground views, the prompt and the pause menus; the
  controls on keyboard, gamepad and touch in one table, with the touch buttons and what answers a
  finger, a pen or a mouse; comfort, accessibility, the view at start and language; saving, and what a
  game played from a link keeps and does not; the three games to begin with, each played from its
  first picture to its ending in all three views; and making a game by forking one, under the licence
  the repository names.
- **Read from the code before writing:** `src/input` (bindings, keyboard, gamepad, touch, interface,
  pointer), `src/ui` (battle, menu, screens, strings, growth, notices), `src/sim` (step, view, walk,
  rest, challengers, interact, growth, save), `src/rules`, `src/reveal`, `src/render` (hud, prompt,
  comfort, chase), `src/settings`, `src/player` (page, pause, settings-env), `player.html` (the
  start card and the load guard that asks for a reload), `src/studio/playtest`, `tools/site.mjs` (the
  buttons of the public site), `docs/TRIPLE_VIEW.md`, `docs/EXPORT.md` and the README of each game
  under `games/`.
- **Where the book is honest about gaps** (a reader of the code will find each): in the Playtest the
  pause menu's World map, Save and Settings entries are placeholders; no screen brings a creature back
  from storage or chooses a move to forget; no screen lists tasks; a game played from a link has no
  heads-up display, prompt, party, bag or index screens and no saved games (it keeps only the player's
  settings, for each game), and its pause menu holds Settings and Resume; neither a pad nor touch can
  choose a view directly; the interact prompt prints the default key whatever is bound. Each is said
  once, in the chapter where a reader would look: creatures, things you carry, reading the screen,
  controls (the table says "none") and saving. When any of these is built, the matching passage
  changes with it.
- **Numbers:** every number is a token computed by `tools/manuscripts/facts.mjs`. This manuscript added
  the tokens `SIGHT_RADIUS`, `BEACON_RADIUS`, `SPRINT_FACTOR`, `INTERACT_REACH`, `MAX_LENS_SHIFT`,
  `SCRAMBLE_RECOIL`, `AUTOSAVE_SECONDS`, `FOV_MIN`, `FOV_MAX`, `TURN_MIN`, `TURN_MAX`, `THIN_MIST`,
  `MENU_ROWS`, `PAUSE_ENTRIES`, `STIR_SECONDS`, `WALK_PULSE_INTERVAL`, `TOUCH_BUTTONS` and
  `GAMES_PLAYED_THROUGH`, and uses the game counts, the licence name and `HUE_REACH` that the shared
  facts file computes. The address of the public site is an address, which the check does not count.
- **Figures and tables:** four figures are placed: the three views (`fig_triple.png`), the stages, the
  curves and the hue wheel; each caption says what to notice. Five tables are placed (the stages,
  the pause menu, what the Playtest and a link each have, the controls, the workshops), with column
  widths set by the dashes of their rule lines. `fig_views.png`, the two-view picture, is still drawn
  for other uses but no chapter places it.
- **Cross-references:** every figure and table is cited in its chapter as `[@fig:...]` or `[@tbl:...]`,
  the bracketed form the check resolves and the template renders, never at the start of a sentence.
- **Look:** warm serif text and display faces, wide margins, loose leading, coloured headings, links
  and citations in one colour. A chapter starts on a new page (`section_breaks` in `config.yaml`), so
  that each begins as a chapter of a storybook does; a chapter that ends early leaves the rest of its
  last page blank on purpose. The preface's sections and the glossary are unnumbered.
- **Bibliography:** one entry, cited.
- **Length:** about fifteen thousand words; the glossary and the tables are part of that.
- **Title:** "The Frontier Handbook". The longer working title is a commercial book's name, so it is
  not used.
- **Not done:** the PDF in `output/pdf/` was rendered before the latest revision of the chapters; the
  render must run outside the sandbox. Run `python3 tools/manuscripts/build.py handbook`, then look
  at every page for overfull lines, a table that splits across pages and a near-empty page. A plate of
  the on-screen touch buttons would help the chapter on controls and is not drawn.
- **Release:** `release_status` is unreleased.
