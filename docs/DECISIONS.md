# Decisions

## Settled

### One simulation, two views

The game is simulated once. Top-down and first person are two functions that draw the same state. The alternative, two modes with their own movement and rules, would let the views drift apart and would double every feature. Consequences: positions are continuous numbers on a tile grid; a view may never change the state; anything true in one view is true in the other.

### The reveal is a single pure function

Exploration is one number per tile, and one function maps it to appearance for every view. The alternative, per-view effects, would make the central idea of the game inconsistent. Consequences: views cannot add their own ramps; the curves are tested for order and direction; tuning happens in one place.

### Sight is capped; colour beyond one hue is earned

Walking past a place brings it to full detail and its signature colour and no further. The rest is reached by deeds. This keeps the full spectrum meaningful through a whole game instead of being used up by walking around.

### TypeScript with no build step and no runtime dependencies

Source is TypeScript restricted to syntax Node can strip. Node runs the tests directly and the development server strips types on the way to the browser. The engine imports nothing from outside. The alternative, a bundler and a framework, buys little for a canvas game and adds an install step to every agent run. Consequences: no `enum`, `namespace` or parameter properties; imports carry the `.ts` ending; the only installed package is the type checker.

### The CPU renderers are the reference

Both views are plain code drawing into a byte buffer. They run in Node, so tests can look at real frames. A faster renderer may replace them on screen but must match them.

### Local CI only

The gate runs on a clean export of a commit, from a push hook. Nothing depends on hosted runners.

### Allow-list for assets

Originality is enforced by requiring a provenance record for every asset, not by scanning for forbidden names.

## Open

Each has a recommended default and an issue. An agent may adopt the default, note it in the issue, and move the entry to Settled. D-01 is for the owner.

| Key | Question | Recommended default |
|---|---|---|
| D-01 | Which licence, and is the engine licensed apart from games made with it? | Owner's call. Until then, all rights reserved. |
| D-02 | Stay on CPU rendering, or add a WebGL2 renderer? | Add WebGL2 for the screen with the reveal as a shader; keep the CPU views as the tested reference. |
| D-03 | Does the player move freely or in tile steps when seen from above? | The simulation stays continuous. The top-down controller walks tile to tile; first person moves freely. Both produce the same intents. |
| D-04 | What is a battle in first person? | The same turn-based battle, staged at eye level in the world. No separate real-time combat. |
| D-05 | Are elements hues? | Yes. Advantage is a function of hue angle, as in `src/rules/elements.ts`. |
| D-06 | How are games distributed? | Static web export first. A desktop wrapper later, only if a game needs it. |
| D-07 | Which deeds raise exploration past the sight cap, and by how much? | Beacons open a wide area; a first capture of a species opens the tiles around it; finishing a region's task sets the whole region to 1. |
