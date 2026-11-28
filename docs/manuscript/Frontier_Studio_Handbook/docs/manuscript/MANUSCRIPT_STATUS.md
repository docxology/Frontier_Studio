# Manuscript status

- **State:** written. Thirteen sections and the references: a preface, twelve chapters and a glossary.
  Every chapter opens with a short scene set in an invented country (original names, nothing from any
  existing game) and then explains the real system the scene showed.
- **Covers:** the fog and the reveal as a player meets it; the two views and the key that switches
  them; the five stages and the deeds that raise a place (sight, beacons, a first attunement, a
  region's task); creatures, the hue chart, knowledge and the index; a battle turn by turn (fight,
  switch, run, attune, bag), the order of a turn and the opponents; challengers, interacting, resting
  and what a lost battle costs; items and tasks; the heads-up display, the prompt and the pause menu;
  the controls on keyboard, gamepad and touch; comfort, accessibility and language; saving; and an
  outline of making a game, pointing to `docs/handbook/`.
- **Read from the code before writing:** `src/input` (bindings, keyboard, gamepad, touch, interface,
  pointer), `src/ui` (battle, menu, screens, strings), `src/sim` (step, walk, rest, challengers,
  interact, save), `src/rules`, `src/reveal`, `src/render` (hud, prompt, comfort), `src/app/settings*.ts`,
  `src/player`, `src/studio/playtest`.
- **Where the book is honest about gaps** (a reader of the code will find each): the pause menu's
  World map, Save and Settings entries are placeholders; no screen brings a creature back from
  storage or chooses a move to forget; no screen lists tasks; no creature changes form in play; an
  exported game's page has no pause menu, heads-up display, prompt, saves, sound, touch controls or
  settings; the interact prompt prints the default key whatever is bound. When any of these is built,
  the matching passage in the chapters on creatures, things you carry, reading the screen, controls and
  saving changes with it.
- **Numbers:** every number is a token computed by `tools/manuscripts/facts.mjs`. This manuscript added
  the tokens `SIGHT_RADIUS`, `BEACON_RADIUS`, `SPRINT_FACTOR`, `INTERACT_REACH`, `MAX_LENS_SHIFT`,
  `SCRAMBLE_RECOIL`, `AUTOSAVE_SECONDS`, `FOV_MIN`, `FOV_MAX`, `TURN_MIN`, `TURN_MAX`, `THIN_MIST`,
  `MENU_ROWS`, `PAUSE_ENTRIES`, `STIR_SECONDS` and `WALK_PULSE_INTERVAL`.
- **Figures:** four of the five that `tools/manuscripts/figures.mjs` draws are placed as plates: the
  views, the stages, the curves and the hue wheel.
- **Cross-references:** every figure and table is cited in its chapter as `[@fig:...]` or `[@tbl:...]`, the bracketed form the
  check resolves and the template renders.
- **Look:** warm serif text and display faces, wide margins, loose leading, coloured headings.
- **Bibliography:** one entry, cited.
- **Length:** about ten thousand words, more than the first target; the glossary and the tables are
  part of that.
- **Title:** "The Frontier Handbook". The longer working title is a commercial book's name, so it is
  not used.
- **Not done:** the PDF has not been rendered since the chapters were written (the render must run
  outside the sandbox); run `python3 tools/manuscripts/build.py handbook`.
- **Release:** `release_status` is unreleased.
