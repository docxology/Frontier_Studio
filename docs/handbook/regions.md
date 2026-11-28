# Regions and reveal

The Regions and reveal workshop edits two things that decide how a game looks as it is explored: the **regions** (each one's name, signature hue, the order its colours arrive in, the tint of its mist and, in a map file, its sky in the chase and first-person views) and the **reveal curves** (how exploration turns into detail, mist, saturation, open hues and sheen). It also holds a scrubber that draws the open project in all three views at one exploration value. This page covers the workshop's screen and what each control writes. It does not cover why the reveal is built this way ([REVEAL.md](../REVEAL.md)), how to choose hues and pace deeds ([designing-for-the-reveal.md](designing-for-the-reveal.md)), or which tile each region covers, which is painted in the [Maps workshop](maps.md). The code is `src/studio/reveal/`; the edits are in `model.ts` and are tested in Node.

## What a region is

A region is a name and a signature hue in degrees, 0 up to but not including 360, kept in one of two places: the `regions` of a map file, or the `world.regions` of a generated world. It may also carry an `order` and a `mist` tint, and a map file's region may carry a `sky`. The fields are in [PROJECT_FORMAT.md](../PROJECT_FORMAT.md). A map's `regions` layer, painted in the Maps workshop, gives every tile a region by its position in that list.

The signature hue is the one colour a place has when sight alone has shown it: in the Mono stage every coloured pixel of the region carries it ([REVEAL.md](../REVEAL.md)). The edge between two regions is soft: a region shows its own hue exactly only from `BLEND_TILES` tiles away from any other region (`src/world/regions.ts`, `hueAt`), and closer in it moves toward its neighbour's hue.

## The screen

Four panes, which stack on a narrow window.

### The list of regions

Every region of the project, numbered, with a swatch of its hue, its hue in degrees and, when the project has regions in more than one place, where it lives (`world` or the map's name). Choose one to edit it. Under the list is the **hue wheel** with each region marked by its number and the selected one outlined; click the wheel to set the selected region's hue to the degree you clicked.

**Neighbouring hues** lists each pair of regions that touch on the game's start map whose signature hues are less than 30 degrees apart (`MIN_HUE_SEPARATION` in `model.ts`), naming both, how many tile edges they share and the angle. A border between such regions is hard to see in the Mono stage. With no such pair it says so. This list reads the booted game, so it needs a valid project, and it looks at the start map only.

Regions cannot be added or removed here: the map's regions layer refers to them by position. To add one, append it to the `regions` list of the map file by hand and paint its number with the Maps workshop's **Regions** layer; to retire one, repaint its tiles first.

### The form for the selected region

| Field | What it writes |
|---|---|
| **Name** | The region's `name`. Tasks name their region by this text, so renaming also changes the `region` of every task that carried the old name, as one undo step; a region name is also what a string table translates. |
| **Hue (degrees)** | The signature hue, 0 to 359. |
| **Opening order**, **Mode** | `order.mode`: `both ways (default)` (no `order` field), `clockwise`, `counter` or `bands`. In order, the signature hue first and then the other hues open evenly both ways; or upward from it; or downward; or in the arcs you name. |
| **Band n from**, **to**, **Remove**, **Add a band** | For `bands` only: arcs of the wheel in degrees, opened one after another in the order listed, up to `MAX_BANDS` (12) of them. Choosing `bands` starts with one arc of 120 degrees from the signature hue. A band whose ends are equal is refused. |
| **Mist tint**: **Hue**, **Strength**, **No tint** | `mist.hue` and `mist.strength`, from 0 to `MAX_MIST_TINT` (0.3). The region's mist leans toward that hue, by that much at most, as colour arrives. Setting the hue of a region with no tint starts it at strength 0.1; setting the strength first starts it at the region's own hue. **No tint** removes the field. |
| **Sky (first person)**: **Top**, **Horizon**, **Default sky** | Two colours, shown only for a region of a map file. They are the sky the chase and first-person views show while the player stands in that region. **Default sky** removes the field; a generated world's regions have no sky and use the default gradient. |

Both order and tint are applied to tiles and roofs, in all three views. Sprites, figures and the studio's previews still draw with the plain window of open hues and the plain gray mist.

An edit that the format refuses (a name left empty, a hue out of range, a bad band) is shown as a sentence under the form, and nothing changes. Each edit that is made is one undo step.

### The reveal curves

A plot of the five curves against exploration from 0 to 1: **Detail**, **Mist**, **Saturation**, **Hues open** and **Metallic**, with the stages shaded behind them and a white line at the scrubber's value. Under it are fifteen controls, each a slider and a number box:

| Controls | Number |
|---|---|
| Sketch, Mono, Spectrum, Metallic **starts at** | Where each stage begins. |
| **Detail begins**, **Detail is full** | The two ends of the detail curve. |
| **Air begins to clear**, **Air is clear** | The mist curve. |
| **Colour begins**, **Colour is full** | The saturation curve. |
| **Hues begin to open**, **Whole wheel open** | The open-hue curve. |
| **Sheen begins**, **Sheen is full** | The metallic curve. |
| **Sight cap below Spectrum** | How far below the Spectrum start sight alone stops. |

Dragging only previews: the plot redraws and a line under the controls says whether every invariant of the reveal still holds. The edit is saved when you release, and an edit that would break an invariant is refused with the sentence that names it and the control goes back. The first edit writes the whole tuning into the project as its `reveal` field; until then the project uses `DEFAULT_TUNING` (`src/reveal/reveal.ts`) and a line says so. **Reset to defaults** removes the project's `reveal` field altogether, which is one undo step. The invariants and the numbers are in [REVEAL.md](../REVEAL.md) and the field is in [PROJECT_FORMAT.md](../PROJECT_FORMAT.md).

The reveal tuning has one more field that no control here edits: `detail`, which chooses how a change of detail is drawn. `blend` (the default) mixes the two nearest levels of detail so a tile never pops; `dither` picks one of the two for each pixel with an ordered pattern, for a hard-pixel look. Add `"detail": "dither"` to the `reveal` object by hand. The workshop keeps it through edits, and **Reset to defaults** removes it with the rest.

### The scrubber

A slider for an exploration value from 0 to 1, with the open project's game drawn in all three views, top-down, chase and first person, with every tile at that value. It draws a throwaway copy of the game, so the Playtest's running game is never touched, and it follows your edits as you make them. With the project invalid it says so and draws nothing. Use it to see a region's order, tint and sky and the curves' effect together, and to compare stages without walking there.

## Checks outside the workshop

Two checks look at neighbouring hues, and they ask different questions.

- The workshop's list above asks whether two touching hues are at least 30 degrees apart on the wheel.
- The validation panel's warning asks whether two touching regions can be told apart by a person with normal colour vision, protanopia, deuteranopia or tritanopia, using a colour distance (`MIN_HUE_DELTA_E`, `src/reveal/access.ts`). It covers every map file the world lists, names both regions and the way of seeing, and opens this workshop on the second region when clicked.

The panel also warns of a region no tile of its map belongs to. Both are warnings and never stop the project from running.

## By hand

Everything here is plain data. `regions` in a map file is a list of `{ "name", "hue" }` objects with the optional fields above; `reveal` in `project.json` is the tuning object. `node tools/frontier.mjs validate <game>` names the path of any mistake, such as `maps/field.json#regions[1].hue` or `reveal`. `node tools/frontier.mjs render <game> --view topdown --explore 0.7 --out <file.png>` draws the world at one exploration value, as the scrubber does.
