# Triple View

This document owns the three views of the game and how they fit together: top-down, chase and first person, how the player switches between them, and the chase camera in full. It does not give the reveal's curves ([REVEAL.md](REVEAL.md)), the layers the views sit in ([ARCHITECTURE.md](ARCHITECTURE.md)), the frame budget ([PERFORMANCE.md](PERFORMANCE.md)) or the keys of the settings screens ([handbook/settings.md](handbook/settings.md)). Why there is one simulation and several views is in [DECISIONS.md](DECISIONS.md).

The game is drawn three ways from one simulation. Every constant named below lives in the code, in the file named beside it; this page gives the reason for each and never its value.

| | Top-down | Chase | First person |
|---|---|---|---|
| Name in code | `topdown` | `chase` | `firstperson` |
| Picture | the world from above, one tile a square of `TILE_PX` pixels | the world from a camera behind and above the player, looking the way they face; the player is in the picture | the world from the player's own eyes |
| Drawn by | `drawTopDown` (`src/render/topdown.ts`) | `drawChase` (`src/render/chase.ts`) | `drawFirstPerson` (`src/render/firstperson.ts`) |
| Frame size as shipped | the `size` of its entry in the view registry (`src/sim/view.ts`): 240 by 160 | 320 by 200 | 320 by 200 |
| Steered by | tile steps (D-03) | turn and walk forward, strafe | turn and walk forward, strafe |
| Heads-up display | the prompt only | compass, corner map, region and attunement, prompt; no held tool, no reticle (`drawChaseHud`) | the whole display (`drawHud`) |
| Staged battle | the flat screen | the staging seen from the chase camera | the staging seen from the player's eyes |
| Comfort settings | none | field of view, turn speed, fixed horizon (no head bob) | field of view, turn speed, head bob, fixed horizon |
| Playtest overlays | drawn | not drawn | not drawn |

`ViewMode` in `src/sim/state.ts` is a view's name. The views are a registry (`src/sim/view.ts` for what the simulation and the inputs need, `src/render/views.ts` for what draws them; [COMPOSING.md](COMPOSING.md#a-new-view) adds one), and the shipped three come first: top-down, chase, first person. `VIEW_ORDER` lists them in the order of the cycle (far to near for the shipped three), `nextView` is the cycle, and `viewNamed` turns a name into a view or null. A game may set the size of each frame and the view a new game starts in (`presentation`, [PROJECT_FORMAT.md](PROJECT_FORMAT.md#presentation)). Nothing in the simulation depends on which view is showing except how the player is steered: `walksOnGround(view)` is true for chase and first person.

The command line draws any of them: `node tools/frontier.mjs render <game> --view topdown|chase|firstperson` ([CLI.md](CLI.md)).

## Switching

The switch moves one step along the order and, from first person, goes back out to the start: top-down, chase, first person, top-down. `nextView(view)` is the rule; `switchView` in `src/sim/view.ts` applies it, and both the step and the battle step call that one function, so a switch means the same during a battle.

| Device | One step along the order | Direct choice |
|---|---|---|
| Keyboard | `V` | `1` top-down, `2` chase, `3` first person (the number row and the keypad) |
| Gamepad | the toggle button (`PAD.toggle` in `src/input/gamepad.ts`), when it is let go | the toggle button held with a button of `PAD_VIEW_CHOICE`: the left bumper for top-down, the right bumper for chase, the right trigger for first person |
| Touch | the on-screen Switch view button, tapped | the same button held for `LONG_PRESS_SECONDS` (`src/input/touch.ts`) opens a button for each view; slide onto one and lift, or tap one |
| Console in the Playtest | `__frontier.toggle()` | `__frontier.setView('chase')` (also `'topdown'`, `'firstperson'`; any other name throws a sentence) |
| Exported player | `V`, the pad's toggle button and the Switch view button | the number keys, the pad's chord and touch's long press above; `?view=chase` in the address starts there |

`V`, `Escape` and the digits `1`, `2`, `3` (and the keypad digits) are reserved (`RESERVED_KEYS` in `src/input/bindings.ts`): they cannot be bound to an action. `parseBindings` replaces a saved binding that used one with the action's default and says so in a note.

**Intent.** `Intent.toggleView` is the cycle. `Intent.setView?: ViewMode` is the direct choice, absent unless a key was pressed. With both set, `setView` wins. Choosing the view already showing does nothing and raises no event. `mergeIntents` and the battle session carry `setView` through.

**Event.** `view-changed` carries `view` and `from`. `from` is optional on the type so an event made before there were three views still means something; the transition then falls back to the old pair.

## The chase camera

`chaseCamera(state, options, frameHeight)` in `src/render/chase.ts` is the whole camera. It is a pure function of the player's position and facing, and of two presentation preferences (`reducedMotion` and `fixedHorizon`). There is no camera state anywhere, so a live game and a replay draw the same picture for the same state, and drawing never writes to the game. The camera has no lag and no sway: it does not move with the walk cycle.

**Constants** (`CHASE` in `src/render/chase.ts`; `tests/chase.test.ts` pins how they relate):

| Constant | What it is and why |
|---|---|
| `back` | How far behind the player the camera sits at full boom, along their facing. The player's board is one tile tall, so at this distance it fills about half the frame's height. |
| `height` | The camera's height above the ground at full boom. Above the player's own eye (`HEIGHTS.eye`), so the view is over their shoulder; below the top of a one-tile wall, so a wall still hides what is behind it, which is what lets the column raycaster occlude correctly. |
| `pitch` | How far the horizon is raised, as a fraction of the frame's height, at full boom. The view tips down, and the player, who stands on the ground ahead of the camera, ends in the lower middle. |
| `margin` | The gap the boom keeps from the first tile that stops it. |
| `hideFigure` | At this distance and closer the player's figure is not drawn: the camera is in their shoulders. |
| `showFigure` | From this distance out the figure is drawn whole, with its feet inside the frame at every height and tilt the camera takes, the fixed ones included. Between `hideFigure` and here it is thinned (see The player). |
| `fadeNear` | A board nearer the camera than this is thinned (see Entities and the camera). |
| `sightDepth` | The reach of the sight set that decides which entities the view shows. |

The field of view is the first-person plane (`PLANE`), or the comfort setting.

**The boom.** From the player a line runs straight behind them. It stops at the first tile the camera may not be on: outside the map, solid (the collision layer first, then the kind), a wall kind, any cell with a wall height above 0 (a low fence stops it too, though the player can see over one), ground at another level than the player's, or a tile that a blocking entity stands on and that is in the player's sight set (a sign, a person, so the camera never flies through one; an entity that does not block is no obstacle, and one outside the sight set is not looked at, so it cannot give itself away by holding the camera in). `boomClearance` is the exact walk over the grid. The camera sits `back` tiles along the line, where `back` is the clearance of the straight line less the margin, never more than `CHASE.back`, brought in a little by the lines around it (see Easing). It can come all the way in to the player, never past the margin of a tile on the straight line, never off the map and never in a wall. A property test checks this over thousands of random states on the starter, generated worlds and random worlds with heights and levels.

**Easing.** The state holds no history, so a camera that lags behind a turn cannot exist. What this camera has is a smoothness that is a function of the position and the facing alone. `eased` measures the boom along the lines of `FAN`, a set of directions around the straight one, and holds the camera to the least of each line's clearance plus `EASE_GAIN` tiles for every radian it lies from the straight line. The straight line has no allowance, so the camera still stops short of the first tile on it. A wall beside the boom holds the camera in only a little, and a wall that swings across it as the player turns is met over the width of the fan, not all at once, so the boom changes by small steps between neighbouring facings where the straight line alone would jump.

**Coming in.** As the boom shortens, the eye's height and the tilt fade smoothly to first person's. At a boom of 0 the camera is at the player's eye with a level horizon and no figure, and the frame is first person's, byte for byte when no entity lies outside the player's sight set (a test draws both and compares; the entity cut is the one difference the two views can have). So a player backed against a wall is in the first-person view, and moving off it the camera rises and the view tips as it goes out.

**Reduced motion and fixed horizon.** With reduced motion (the system preference) or the fixed-horizon comfort setting, the height and the tilt are held at their full-boom values while the boom itself still has to stop short of walls. Nothing about the picture then moves except by the player's own movement.

## What it draws

The chase view is the first-person renderer with a different eye. `drawFromEye(state, frame, options, eye, figures?)` in `src/render/firstperson.ts` is the column raycaster; `drawFirstPerson` is it with `eyeAt(player)` and `drawChase` is it with the chase eye and the player's figure. An `Eye` (`src/render/eye.ts`) is a position, a facing and a height above the ground of its tile. At the player's own eye height every operand is the one first person always used, so first person is byte for byte the picture it would be without the chase view; the golden frames, the render-fast reference comparisons and the parity tests hold that.

What takes the eye and not the player: the wall search, the floor and ceiling casting, the height spans and the low-wall strips, the haze and the mist distances, the sheen on metal ground, the entity boards, the sprite facing a board shows (`shownFacing`), and the stage pulse. What stays the player's, because it is a fact about where the player stands: the sky (the colour of their region's sky, revealed by the exploration of their tile) and everything about exploration and sight.

**Walls, ground, sky.** A wall is drawn from the ground to its height as the eye at the camera's height sees it, the ground beyond the horizon is cast with the eye's height, and a roof is drawn as a ceiling just above the eye. On maps with wall heights and ground levels the spans are taken relative to the camera's eye, and a wall the camera sees over is drawn as a strip, as in first person.

**The reveal.** Every colour goes through `reveal()` and `applyReveal()` with the exploration of the tile it shows, as in first person. The camera can look at ground the player has not seen. Such ground draws as its exploration value says, so unexplored ground is coarse, misty and gray from this camera too. The whole picture, including the player's figure, has no coloured pixel in an unexplored world (a test checks it).

**Entities.** Boards stood on the ground, one tile wide and tall, drawn far to near and clipped against the camera's per-column wall depth, with the same picture function as first person (`boardTexel`), seen from the camera. An entity is drawn only if its tile is in the player's sight set: `eyeVisibleTiles` of the player's tile out to `sightDepth`, memoised on the render side (`chaseSight`, never written into the exploration field). So the chase view never shows something the player's tile could not see, however the camera is placed, and beyond `sightDepth` nothing is drawn. The entity the player faces has the paper outline, as in the other views. **Low fences.** On a map with heights a board is also tested against the nearest low strip in each pixel, not only against the tall wall in its column: `drawLowStrips` records the strip's depth for every pixel it draws (`BoardOptions.lowDepth`), and a board farther than that depth is hidden there. A person behind a half-tile fence has their lower rows covered by it, as far as the strip's rows reach, and their head above the fence's top shows; one in front of the fence is drawn over it. First person and chase share the code, so both do this (tests: `heights`).

**Entities and the camera.** Two things keep a board from filling the frame as the camera passes it. An entity that blocks (and is in the sight set) holds the boom short like a solid tile, so the camera stops in front of a sign or a person standing behind the player and never reaches it. One that does not block (an item, a walk-through person) the camera can pass, and the board is thinned as it nears: a board nearer than `fadeNear` draws only a share of its pixels, the square of how far its depth is along from the nearest a board is drawn to `fadeNear`, by the same ordered pattern as the figure (`BoardOptions.fadeNear`; first person sets none, so it is untouched). The square keeps the share of the frame the board covers small while it grows, so there is nothing left to vanish at the cull. The same fade applies to every entity in chase, the player's figure excepted (it has its own, below).

**The player.** One more board, at the player's position, facing the way they face, in order of depth with the entities (an entity between the camera and the player covers part of them; the player covers one behind), and drawn sharp: full detail and no mist, though its colour still follows the reveal, as the top-down view draws the player. With art bound (`spritesFor(map).player`) it is the art's figure for the facing the camera sees (`shownFacing`, which is the back) in its walk frame (`walkFrame`, the same cycle as the top-down figure). With no art bound it is `playerMarker`: an original hooded figure from behind on a 16 by 16 grid, a pale head over a teal cloak that widens to the hem, with a white chevron on its back pointing the way they face, outlined in ink, see-through elsewhere.

**The figure coming in.** The figure is not a switch. At `hideFigure` and closer it is not drawn; from `showFigure` out it is whole; between, only a share of its pixels is drawn, rising across the range and chosen by a fixed 4 by 4 ordered pattern that fills in as the share grows (`thinned` in `src/render/billboard.ts`; no randomness, the same frame every time). `ChaseCamera.figureShare` is that share and `figure` is true when it is above 0. The reason: with the camera between those distances the figure's feet land below the bottom of the frame, so a hard threshold made a figure that fills most of the frame appear in one step. Thinning keeps a small move of the camera to a small change of the picture, and past `showFigure` the whole figure, feet included, is in the frame. A test measures both.

## Sight and parity

Sight is taken from the player's tile and never from the camera: exploration is observed there (`observeSight`), the sight set is that tile's, and `target(state)` (what the player points at, the prompt, interaction) is the simulation's and the same in all three views.

`tests/parity.test.ts` holds, over a thousand random states in the starter and in generated worlds:

1. what first person shows is in the sight set of the player's tile;
2. every entity the chase view lists is in the same sight set; the walls and floors it lists may lie outside it (the camera looks at ground the player cannot see, and the test requires such cases to occur), and are judged by their exploration;
3. what the views list has one reveal stage: a tile in the chase list and in the top-down or first-person list has the same stage and exploration, and the real pixels of the chase frame agree with it;
4. every entity chase shows is in a top-down frame large enough to hold it;
5. an entity changes the chase frame exactly when it is on the list (a board hidden entirely behind the player's own figure excepted), and one outside the sight set that the chase eye could otherwise see never changes it;
6. movement, targeting and the digest do not depend on the view; three presses of the switch go all the way round and leave the digest as it was.

`src/render/visible.ts` describes what each view should show without drawing: `visibleTopDown`, `visibleFirstPerson` (which takes an optional camera) and `visibleChase`, which is first person from the chase eye with the entities cut to the sight set and the player's figure box.

## Steering and comfort

Chase uses the first-person control scheme: forward and back, strafe, turn (keys, the pad's right stick, the right half of the touch surface, and mouse look with the pointer locked by a click on the canvas). `ControlScheme` (`'topdown' | 'firstperson'`) is what the bindings are keyed by; `schemeOf(view)` maps a view to it, so one table of keys serves both ground views, and the settings panel lists "Chase and first person keys". `axesFor`, the gamepad's turn, the touch stick's sprint and look all use `walksOnGround`.

**Looking up and down.** In first person the mouse, moved up or down with the pointer locked, the pad's right stick pushed up or down, a finger dragged up or down on the right half of a touch screen, and the two look keys (`lookUp` and `lookDown`, rebindable, with the usual keys in [handbook/settings.md](handbook/settings.md); `KEY_PITCH_STEP` radians a step while held) tilt the view by up to `PITCH_LIMIT` (0.45 radians, about 26 degrees) either way. It moves the horizon, by the tangent of the angle times the frame's height in rows, and everything drawn from the horizon moves with it: the ground, the walls at their heights, the low strips of a fence, the boards and the stage pulse. Looking up at a tall wall (a heights map's `walls`, up to ten tiles) shows more of it and the sky above; looking down shows more ground. A low wall is still seen over, and a tall one is still not: what blocks is the same at any pitch. Pitch is `Player.pitch`, view state like the walk cycle: the step adds `Intent.pitch` to it in the ground views, nothing in the simulation reads it, and no recording, save or digest holds it. The chase view has its own tilt and the fixed-horizon setting holds the horizon still, so neither takes pitch. Every device adds to the same `Intent.pitch`, so they sum and the step clamps the total.

Comfort (`src/render/comfort.ts`, `comfortViewOptions`): the field of view applies to both ground views; turn speed scales every view's intent (`scaleTurn`); head bob is first person only and never reaches the chase view; the fixed-horizon setting reaches the chase view as `fixedHorizon` (see Reduced motion and fixed horizon).

## Over and between the pictures

**Heads-up display.** `drawChaseHud` (`src/render/hud.ts`) draws the corner map, the compass strip, the region's name and attunement, and the interaction prompt at the bottom centre. There is no held tool and no reticle: the player is in the picture, and the thing they face is outlined on its board. The colours go through the reveal like the first-person display's, so in unknown ground the display is exactly gray. From above only the prompt is drawn.

**Stage pulse** (`src/render/moments.ts`). From above, the ring; from the ground views, the band on the ground, which in the chase view is projected from the chase camera and drawn only for an origin in front of it. It is white and neutral, so gray stays gray.

**Access marks.** The stage marks and the thinner mist ride the view options and reach the chase view through the shared raycaster: wall faces and ground carry the same marks as in first person, and with the marks off the picture is byte for byte the plain one (a test). The player's figure is not marked, as boards are not marked in first person.

**Staged battles** (`src/render/battle3d.ts`). `drawStagedBattle` stages a battle in the world where the player stands. From first person the camera is the player's eyes; from the chase view it is the chase camera. The creatures stand where `stageOf` puts them, with the camera given, so their feet clear the message box from the higher eye and the boom's distance, and they stand as near the player as the staging allows, which makes them as large in the picture as in first person's staging. The player's own figure is left out so the two creatures are the cast, and the plates, message and menu are drawn over it. The battle state and its event list are the same in all three presentations, and switching views during a battle changes nothing but the staging (tests: the same events and end state from above, in chase and in first person, with the views switched through all three mid-battle). The battle session draws the staging for any view but top-down, and is given the motion preferences so the staged camera holds the same height and tilt as the view it replaces. **Clear of the box, and seen.** The player's creature must stand with its feet no lower than the top of the message box, and both creatures must be seen from the camera. That needs a free run ahead of the camera as long as the staging puts the creatures from it, so `staging` looks for it: the player's own facing when that has the run, else the nearest way, a sixteenth of a turn at a time, that has it and shows both creatures (no wall between the camera and the middle or edges of either board). The facing is the staging's alone, on a copy; the player's own is untouched. Where no way has the run (a narrow place), the best of them is drawn. `drawStagedWorld` draws the creatures in that world with no plates, message or menu over it, so a test can read which pixels each creature covers (tests: `battle3d`).

**Transitions** (`src/render/transition.ts`). Every pair of views has a move, in either direction:

- top-down to chase, and top-down to first person: the overhead picture turns until the facing points up, tilts toward the horizon, and cross-fades into the ground view's frame (the tilt ends at the chase picture's own horizon, which is higher than first person's);
- chase to first person (and back): the chase picture zooms in about its horizon while the first-person frame fades in over it;
- with reduced motion every pair is a cross-fade (`REDUCED_SECONDS` rather than `TRANSITION_SECONDS`).

The blend runs from the farther view (0) to the nearer (1); `retarget` reverses a move that heads back to where it started, from where it stands, so there is no jump. A move toward a third view starts a new move from the view the old one was heading for, so the picture jumps to that view first (a rapid second press). The presentation hands the comfort setting `fixedHorizon` to the move as well, so the chase picture inside it keeps the height and tilt the view has. Every pixel is taken from a frame a view drew, so the reveal's guarantees hold at every instant (a test: no colour at any step of any move in an unexplored world).

## Saves, recordings, digests

**Saves.** `view` in a save is one of the three names; a save that holds any other name is refused with a sentence.

**Digest.** The view's number in the digest is `viewBit` in `src/sim/replay.ts`: top-down 0, first person 1, chase 2.

**Recordings.** The recording format is `RECORDING_FORMAT` in `src/sim/replay.ts`, and `OLDEST_FORMAT` still replays. The difference is the meaning of `toggleView`: in the oldest format it flipped between top-down and first person; in the current one it cycles the three views. A recording that toggles, replayed with the other meaning, goes to a different game, so `replay` reads an oldest-format recording's toggle as the old flip, whatever view is showing, and never reaches chase; its stored digest still holds. A recording made now has the current format (3; [TESTING.md](TESTING.md#recordings) says what each format carries and covers). A run that chooses a view directly carries one more entry, `view` (1 top-down, 2 chase, 3 first person), after the battle choice (0 when there is none); a run that does not stays as short as it was. The whole format is in `src/sim/replay.ts`, and [TESTING.md](TESTING.md) says how recordings are used.

**Replay in the three views.** A recorded walk replays to the same simulation digest in chase and first person apart from the view bits (a test replays the same walk in each, with the view chosen by a direct choice in the first step). Top-down is steered by tile steps, so a walk is not the same walk from above; a recording that only waits replays to the same digest in all three views apart from the view bits, and three presses of the switch from any state go all the way round and leave the digest as it was.

## Settings, the player, words

**Starting view.** `Settings.defaultView` (any of the three, default top-down, kept with the other settings, `src/settings/store.ts`) is the view a new game starts in. The Playtest applies it to a game that has not begun; a resumed or carried game keeps its own view. The exported player starts in the view `src/player/language.ts` (`chooseStart`) finds: `?view=` in the address, else the view in the game's own settings, else the studio's saved view when the page shares its origin, else from above. The settings panel has a "Starting view" menu, and the exported player's Settings screen has the same choice.

**Words.** `src/ui/strings.ts` has `view.topdown`, `view.chase`, `view.firstperson` and `view.switchTo` in English and Spanish, with `viewLabel(view)` and `switchViewLabel(view)`. The studio's own buttons (the Playtest's switch button, the tools panel) are English only.

## The studio

- **Playtest.** The button reads "Switch to <next view> (V)". The caption names the view and its keys and says that V steps through and 1, 2, 3 choose. The display, the prompt and the click-to-lock rule follow the table at the top. Overlays (exploration, regions and the rest) are top-down only.
- **Two views side by side.** The tools panel's "Two views side by side" has a "Second view" menu: the next in the cycle (the default), or any of the three (a choice equal to the main view shows the next instead). The second view gets its own display: the chase display for chase, the first-person one for first person, the overlays for top-down.
- **Reveal workshop.** The scrubber draws all three views (`drawBoth` in `src/studio/reveal/model.ts` returns `topdown`, `chase` and `firstperson`), every tile explored to the scrubber's value, so the workshop that checks that every view obeys the reveal checks chase too. At 0 all three are exactly gray.
- **Console.** `__frontier.setView(name)`, `__frontier.toggle()` (the cycle), `__frontier.info()` (the view among the rest) and `__frontier.sideBySide(on, view)`; while recording, a view choice or a toggle is one recorded step. All hooks are listed in [handbook/playtest.md](handbook/playtest.md).

## Limits

- There is no direct choice of view on the pad or on touch, only the step along the cycle.
- The chase view has no held tool and no reticle, by design.
- A rapid second press in the middle of a move starts the next move from the finished one, so the picture jumps (see Transitions).
- Reduced motion and the fixed horizon change only the fade of the camera's height and tilt, because the camera has no lag and no sway.
- The studio's own labels are not translated.

## Tests

| Claim | Where |
|---|---|
| The switch cycles; a direct choice works from every view to every view; a choice wins; digests tell the views apart | `tests/triple-view.test.ts` |
| Chase and first person walk alike; a recorded walk replays to the same digest in both and a waiting recording in all three, apart from the view bits | `tests/triple-view.test.ts` |
| A choice is recorded only when used; old recordings and old saves load; bad choices are refused | `tests/triple-view.test.ts` |
| An oldest-format toggle is the old two-view flip, so a stored digest holds; the current format is the cycle; a new recording has the current format | `tests/triple-view.test.ts`, `tests/replay.test.ts` |
| A staged battle in chase gives the same events and end state; the chase staging; the boards clear the message box | `tests/triple-view.test.ts` |
| Number keys, `setView` through merge, bindings, gamepad, touch, settings, comfort, words in Spanish, the display, the stage pulse, access marks | `tests/triple-view.test.ts` |
| Camera geometry, the camera never enters a wall or leaves the map (a property test over random states, heights and levels), the easing, a deterministic picture, where the figure, sky and ground are, unexplored stays unexplored, entities and walls, the marker | `tests/chase.test.ts` |
| An entity that blocks holds the boom short, one that does not fades without filling the frame or vanishing in a step, the figure grows into view and its feet are in the frame once it is whole | `tests/chase.test.ts` |
| Parity of the chase view with the other two over a thousand random states; an entity the chase eye could see but the player's tile cannot is never drawn | `tests/parity.test.ts` |
| The Reveal workshop's scrubber draws all three views, gray at 0, coloured at 1 | `tests/reveal-workshop.test.ts` |
| Every pair of views has a move, no colour in an unexplored move, retargeting | `tests/transition.test.ts` |
| The golden frames of all three views, and the measurements of the chase frames | `tests/golden.test.ts` ([TESTING.md](TESTING.md#golden-frames)) |
| First person is byte for byte as the reference draws it | `tests/render-fast.test.ts`, `tests/views.test.ts` |
| The command line renders chase and matches its golden frame | `tests/cli.test.ts` |
