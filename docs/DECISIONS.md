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

### The screen may use WebGL2; the CPU views stay the reference (D-02)

A WebGL2 renderer may draw the screen, with the reveal as a shader generated from the same tuning. The CPU views remain the tested reference and the fallback. Measured on the CPU (see [PERFORMANCE.md](PERFORMANCE.md)): about 5 ms a frame from above and 7 ms on the ground at the shipped sizes, and 23 and 28 ms at twice the size, which leaves no room for larger frames or heavier effects. A GPU frame matches the reference when, on every golden scene, at least 99.5% of pixels differ by no more than 2 in 255 on each channel and no pixel differs by more than 16.

### Tile steps from above, free movement on the ground (D-03)

Positions stay continuous in the simulation. The top-down controller turns a key press into a walk to the next tile centre; first person moves freely. Both produce the same intents. Switching to first person mid-step hands over control at once, from wherever the player is. Switching to top-down first walks the player to the nearest open tile centre, then takes input.

### A battle is the same battle in both views (D-04)

Battles are turn-based and resolved by one set of rules. From above they use a staged screen; on the ground they are staged at eye level where the encounter happened, with the camera framing both sides. There is no separate real-time combat. Switching views during a battle changes only the staging; the battle state is untouched.

### Elements are hues (D-05)

Creatures and moves carry a hue, or none. Advantage is the function in `src/rules/elements.ts`: strongest, at one and a half times, against a hue a quarter of the wheel behind the attack's own; weakest, at half, a quarter ahead; even against the same and the opposite hue. The two directions of any pairing sum to two. An achromatic creature or move is always even.

### Static web export first (D-06)

A game is exported as a folder of static files that any web server can host and that plays offline once loaded. That is the only supported target. No browser engine is bundled: `tools/package/` (X-06) turns an export into a folder that opens by double-click in the browser already installed, and `docs/EXPORT.md` says how a creator wraps the same folder in a third-party shell.

### Deeds (D-07)

Three deeds raise exploration past the sight cap. Lighting a beacon opens a wide circle around it to full. The first capture of a species opens a small circle where it happened by a quarter. Finishing a region's task sets the whole region to full. So a region gleams around its beacons early, and gleams everywhere only when its task is done. The radii and amounts are in [REVEAL.md](REVEAL.md).

## Open

| Key | Question | Recommended default |
|---|---|---|
| D-01 | Which licence, and is the engine licensed apart from games made with it? | Owner's call. Until then, all rights reserved. |
