// The figures placed inside the architecture paper's chapters (not its cover or plates): `file name -> () => frame`.
// Each family of diagrams lives in its own module, art-architecture-diagrams-*.mjs, over the shared kit in art-architecture-diagrams-kit.mjs.

import { REVEAL_DIAGRAMS } from './art-architecture-diagrams-reveal.mjs';
import { SIM_DIAGRAMS } from './art-architecture-diagrams-sim.mjs';
import { WORLD_DIAGRAMS } from './art-architecture-diagrams-world.mjs';
import { TREE_DIAGRAMS } from './art-architecture-diagrams-tree.mjs';

export const ARCHITECTURE_DIAGRAMS = {
  ...REVEAL_DIAGRAMS,
  ...SIM_DIAGRAMS,
  ...WORLD_DIAGRAMS,
  ...TREE_DIAGRAMS,
};
