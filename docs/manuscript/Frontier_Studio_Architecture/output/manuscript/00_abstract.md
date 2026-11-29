# Abstract {#sec:abstract .unnumbered}

Frontier Studio is a workshop and engine for creature-collecting adventure games in which how well a place is known is
how it looks: unexplored ground is coarse, misty and gray, and exploring it brings resolution, clear air, one colour, the
whole spectrum and last a metallic sheen. The same world can be played from above in a retro top-down view, from behind the
player in a chase view, and from the ground in a first-person view, and the player may switch at any moment. This paper
states the architecture that keeps two promises checkable: the views never disagree about the world, and every picture
and sound agrees about how known a place is.

The design has three parts. One simulation advances the game in fixed steps and is the only writer of the state. Three
views only read that state. One function, the reveal, turns a single exploration number per tile into the appearance of
every drawn thing and the sound under the player. The paper gives each part as formal statements, 49 in all:
definitions of the state, the step, the views and the reveal, invariants of the reveal, and propositions about layering,
determinism, replay and capture, each tied to the file that enforces it and the test that checks it, with what the test does not
show stated beside it. 12 diagrams drawn from the source show the structure. The source is 177
TypeScript files in 17 layers whose imports a gate enforces; 11 of the layers run in Node
without a browser, so tests draw all three views and compare them. The studio names no game: a game is a folder,
3 ship with the repository and 2 skeletons start new ones, and an exported game or the public
static site plays from a link, on a phone too.

The evidence is stored beside the code: recordings replayed to state digests, 48 golden frames, a parity test
over at least 1000 random states, a slow reference renderer that the fast one must match byte for byte,
and a gate of 15 checks that runs on a clean export of a commit. We also report what the evidence does not
show. All three views meet their frame budget on a fully explored scene and exceed it on a partly explored one, parity and
the reveal's ordering are tested and sampled, not proved, and determinism is established for one JavaScript engine. Every
number in the paper is computed from the repository.
