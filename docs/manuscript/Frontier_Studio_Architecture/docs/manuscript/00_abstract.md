# Abstract {#sec:abstract .unnumbered}

Frontier Studio is a workshop for building creature-collecting adventure games that can be played from above,
in a retro top-down view, from behind the player, in a chase view, and from the ground, in a first-person view of the same
world. In the games it makes,
how well a place is known is how it looks. Unexplored ground is coarse, misty and gray; exploring it brings
resolution, clear air, one colour, the whole spectrum and last a metallic sheen. This paper describes the
architecture that keeps that promise checkable. One simulation advances the game in fixed steps. Three views only
read its state. One function, the reveal, turns a single exploration number per tile into the appearance of every
drawn thing and the sound under the player.

The source is {{SRC_FILES}} TypeScript files in {{LAYER_COUNT}} layers whose imports a gate enforces;
{{HEADLESS_LAYER_COUNT}} of them run in Node without a browser, so tests draw all three views and compare them. It
runs with no build step and no runtime dependency. The studio names no game: a game is a folder, {{GAME_COUNT}} ship with
the repository and {{SKELETON_COUNT}} skeletons start new ones, and an exported game or a public static site plays from a
link, on a phone too. We give the reveal's curves as the code computes them, then the
simulation, the views and their parity, the rules, the studio, and the export. The evidence is a seeded generator, recordings replayed to digests, {{GOLDEN_FRAMES}} golden frames, a parity test over at
least {{PARITY_STATE_FLOOR}} random states, a slow reference renderer that the fast one must match byte for byte, and a
gate of {{GATE_CHECKS}} checks that runs on a clean export of a commit. All three views meet their frame budget on a fully explored scene and exceed it on a partly
explored one; we report both, and the gaps that remain. Every number in the paper is computed from the repository.
