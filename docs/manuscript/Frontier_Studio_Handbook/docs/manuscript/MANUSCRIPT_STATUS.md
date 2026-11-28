# Manuscript status

- **State:** written. Thirteen sections and the references: a preface, twelve chapters and a glossary.
  Every chapter opens with a short scene set in an invented country (original names, nothing from any
  existing game) and then explains the real system the scene showed.
- **Covers:** the fog and the reveal as a player meets it; the three views (from above, the chase view
  and first person), the key that steps through them and the keys that choose one; the five stages and
  the deeds that raise a place (sight, beacons, a first attunement, a region's task, which may belong to
  one map); creatures, the hue chart, knowledge, the index and a creature changing form in play; a
  battle turn by turn (fight, switch, run, attune, bag), the order of a turn and the opponents;
  challengers, interacting (including an item underfoot), resting and what a lost battle costs; items
  and tasks; the heads-up displays of the two ground views, the prompt and the pause menus; the
  controls on keyboard, gamepad and touch; comfort, accessibility, the view at start and language;
  saving, and what a game played from a link keeps and does not; the three games to begin with; and
  making a game by forking one, under the licence the repository names.
- **Read from the code before writing:** `src/input` (bindings, keyboard, gamepad, touch, interface,
  pointer), `src/ui` (battle, menu, screens, strings, growth, notices), `src/sim` (step, view, walk,
  rest, challengers, interact, growth, save), `src/rules`, `src/reveal`, `src/render` (hud, prompt,
  comfort, chase), `src/settings`, `src/player` (page, pause, settings-env), `src/studio/playtest`,
  `docs/TRIPLE_VIEW.md`, `docs/EXPORT.md` and the README of each game under `games/`.
- **Where the book is honest about gaps** (a reader of the code will find each): in the Playtest the
  pause menu's World map, Save and Settings entries are placeholders; no screen brings a creature back
  from storage or chooses a move to forget; no screen lists tasks; a game played from a link has no
  heads-up display, prompt, party, bag or index screens and no saved games (it keeps only the player's
  settings, for each game), and its pause menu holds Settings and Resume; neither a pad nor touch can
  choose a view directly; the interact prompt prints the default key whatever is bound. When any of
  these is built, the matching passage in the chapters on creatures, things you carry, reading the
  screen, controls and saving changes with it.
- **Numbers:** every number is a token computed by `tools/manuscripts/facts.mjs`. This manuscript added
  the tokens `SIGHT_RADIUS`, `BEACON_RADIUS`, `SPRINT_FACTOR`, `INTERACT_REACH`, `MAX_LENS_SHIFT`,
  `SCRAMBLE_RECOIL`, `AUTOSAVE_SECONDS`, `FOV_MIN`, `FOV_MAX`, `TURN_MIN`, `TURN_MAX`, `THIN_MIST`,
  `MENU_ROWS`, `PAUSE_ENTRIES`, `STIR_SECONDS` and `WALK_PULSE_INTERVAL`, and uses the game counts, the
  licence name and `HUE_REACH` that the shared facts file computes.
- **Figures:** four figures are placed as plates: the three views (`fig_triple.png`), the stages, the
  curves and the hue wheel. `fig_views.png`, the two-view picture, is still drawn but no chapter places it.
- **Cross-references:** every figure and table is cited in its chapter as `[@fig:...]` or `[@tbl:...]`, the bracketed form the
  check resolves and the template renders.
- **Look:** warm serif text and display faces, wide margins, loose leading, coloured headings.
- **Bibliography:** one entry, cited.
- **Length:** about fourteen thousand words; the glossary and the tables are part of that.
- **Title:** "The Frontier Handbook". The longer working title is a commercial book's name, so it is
  not used.
- **Not done:** the PDF has not been rendered since the chapters were rewritten (the render must run
  outside the sandbox); run `python3 tools/manuscripts/build.py handbook`.
- **Release:** `release_status` is unreleased.
