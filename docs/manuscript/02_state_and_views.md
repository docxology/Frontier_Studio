# One simulation, three drawings

A simulation step consumes intent and updates the state. Each view then reads that state to draw a frame. Camera selection changes the presentation and how input becomes intent. Shared simulation rules own world facts such as location, exploration and battle progress. This distinction gives authors one project to validate across the available views. The [architecture paper](https://github.com/docxology/Frontier_Studio/blob/a2ef8860ebf3938d33c175f00d3ce456fb49014c/docs/manuscript/Frontier_Studio_Architecture/README.md) details the engine boundaries and the state contract.

![Top-down, chase and first-person frames of the same Starter scene, drawn headlessly from one state.](../../output/figures/frontier-three-views.png){#fig:frontier-three-views}

[@fig:frontier-three-views] shows the projection change. The manuscript figure generator builds the scene with the bundled Starter data and draws each frame through the native CPU renderer. The [reveal contract](https://github.com/docxology/Frontier_Studio/blob/a2ef8860ebf3938d33c175f00d3ce456fb49014c/docs/REVEAL.md) explains how exploration controls texture detail, mist, saturation, available hues and sheen.

The opt-in WebGL2 path draws the top-down ground. The CPU draws chase and first person and remains the reference for comparisons. See the [WebGL2 guide](https://github.com/docxology/Frontier_Studio/blob/a2ef8860ebf3938d33c175f00d3ce456fb49014c/docs/GL.md) for GPU eligibility and fallback.
