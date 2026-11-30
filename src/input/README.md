# src/input

Devices reduced to what the simulation takes: an `Intent` (axes, turn, view switch, look, pitch, sprint, interact) for moving, and the interface actions (up, down, left, right, accept, back, menu) for menus, the battle screen and the dialogue box. Keyboard, mouse look, gamepad and touch each make both. Layer map: [src/README.md](../README.md).

**Imports:** `sim`. Not headless: the wrappers listen to the browser, but the browser objects are passed in, and the pure cores take plain numbers and run in Node.

| File | What it holds |
|------|---------------|
| `bindings.ts` | Key bindings as data: the actions each view offers (`ACTIONS`), `DEFAULT_BINDINGS`, `rebind`, `parseBindings`, `axesFor`, `pitchFor`, and the reserved keys (`V`, `Escape`). |
| `keyboard.ts` | Keys to an intent for the active view, using the bindings, plus the `V` view switch, Shift for sprint and the two look keys (`KEY_PITCH_STEP` a step while held). The keys for the interface actions are the table in `interface.ts`. |
| `pointer.ts` | Mouse look: turn and pitch (up and down) count only while the pointer is locked to the canvas. |
| `gamepad.ts` | A standard-mapping pad as an intent (`read`) and as interface actions (`readUi`); the list of pads is passed in. The view button (Y) steps once when it is let go, and held with a button of `padViewChoice()` chooses a view directly; `PAD_NAMES` names the buttons. |
| `touch.ts` | Touch controls: from above a floating directional pad, on the ground a move stick on the left and look drag on the right (sideways turns, up and down looks up and down), plus on-screen OK, Back and Menu buttons drawn as page elements over the canvas, and a Switch view button: a tap steps, a hold of `LONG_PRESS_SECONDS` opens a button for each view (`touchViewChoices()`). They stay hidden until a touch is seen; `show()` makes them appear at once for a page that knows it runs on a touch screen (the player does when the pointer is coarse). |
| `interface.ts` | The interface actions as levels (`UiHeld`) that every device can make, pulses with repeat for the four directions, the keyboard's table, the pad's mapping, and `routeUi`, which sends one step's actions to a battle, the pause menu, a dialogue box or the world. |
| `merge.ts` | Pure helpers: dead zones and `mergeIntents`, which combines several devices into the one intent the simulation takes. |

## Before you change it

- Devices never talk to the simulation directly: they produce an intent or interface actions, and the page merges them. Add a new device by producing the same two shapes.
- Touch controls are drawn as DOM elements over the canvas, never into the game frame, so golden frames and recordings are unaffected.
- A new bindable action needs an entry in `ACTIONS` and `DEFAULT_BINDINGS` (`tests/settings.test.ts` checks that every action has a default key). The settings panel lists `ACTIONS` itself, so it needs no edit.
- `routeUi` decides who gets the actions: a battle takes everything; otherwise an open pause menu, then an open dialogue box (accept only); with nothing open, accept interacts and menu opens the pause menu.
