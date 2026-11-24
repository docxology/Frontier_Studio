# Issue numbers

Written by `node tools/issues.mjs --map` from the issues of docxology/Frontier_Studio. The entries themselves are in [BACKLOG.md](BACKLOG.md).

| Key | Issue | Title | Milestone | Blocked by | Parallel-safe |
|---|---|---|---|---|---|
| D-01 | #1 | Decide the licence | M0 | none | yes |
| D-02 | #2 | Decide the screen renderer: CPU only, or WebGL2 beside it | M0 | none | yes |
| D-03 | #3 | Decide how the player moves when seen from above | M0 | none | yes |
| D-04 | #4 | Decide what a battle is in first person | M0 | none | yes |
| D-05 | #5 | Decide whether elements are hues | M0 | none | yes |
| D-06 | #6 | Decide how games are distributed | M0 | none | yes |
| D-07 | #7 | Decide which deeds raise exploration past the sight cap | M0 | none | yes |
| F-01 | #8 | Record and replay a play session exactly | M0 | none | yes |
| F-02 | #9 | Give events a typed bus with subscribers | M0 | none | yes |
| F-03 | #10 | Save and load a game | M0 | none | yes |
| F-04 | #11 | Golden frames for both views | M0 | none | yes |
| F-05 | #12 | Benchmark the render paths | M0 | none | yes |
| F-06 | #13 | Show failures in the page | M0 | none | yes |
| F-07 | #14 | Pin the toolchain | M0 | none | yes |
| W-01 | #15 | Map format with layers | M1 | none | no |
| W-02 | #16 | Regions with palettes and soft borders | M1 | #15 | yes |
| W-03 | #17 | Sight that walls block | M1 | none | yes |
| W-04 | #18 | Deeds that raise exploration past the cap | M1 | #7, #9 | yes |
| W-05 | #19 | Smooth the exploration field | M1 | none | yes |
| W-06 | #20 | Warps, doors and interiors | M1 | #15 | yes |
| W-07 | #21 | Things on the map | M1 | #15 | no |
| W-08 | #22 | Encounter zones and spawn tables | M1 | #15 | yes |
| W-09 | #23 | Heights | M1 | #15 | no |
| W-10 | #24 | Generators as plug-ins | M1 | none | yes |
| R-01 | #25 | Freeze the reveal contract and make it tunable | M2 | none | no |
| R-02 | #26 | Mist that moves | M2 | none | yes |
| R-03 | #27 | Changes of detail without popping | M2 | none | yes |
| R-04 | #28 | The order in which colours arrive | M2 | #16 | yes |
| R-05 | #29 | The metallic stage | M2 | none | yes |
| R-06 | #30 | Reveal for sprites, text and menus | M2 | none | yes |
| R-08 | #31 | A WebGL2 renderer that matches the reference | M2 | #2, #25, #11 | yes |
| R-09 | #32 | Reveal that does not depend on colour vision | M2 | none | yes |
| R-10 | #33 | Mark the moment a place changes stage | M2 | #9 | yes |
| X-01 | #34 | Project format with schema and migrations | M7 | none | no |
| X-02 | #35 | Export a standalone game | M7 | #34 | yes |
| X-03 | #36 | Saved games in the browser | M7 | #10, #34 | yes |
| X-04 | #37 | Templates and new projects | M7 | #34 | yes |
| T-01 | #38 | Tilesets and sprites | M3 | none | no |
| X-05 | #39 | Carry provenance into exports | M7 | #35, #38 | yes |
| X-06 | #40 | Desktop packaging | M7 | #6, #35 | yes |
| T-02 | #41 | Walking tile to tile | M3 | #3 | yes |
| T-03 | #42 | The top-down camera | M3 | none | yes |
| T-04 | #43 | Sprites for things on the map | M3 | #21, #38 | yes |
| T-05 | #44 | Text and the dialogue box | M3 | none | yes |
| T-06 | #45 | The in-game menu framework | M3 | #44 | yes |
| T-07 | #46 | The world map | M3 | none | yes |
| P-01 | #47 | First-person controls | M4 | none | yes |
| P-02 | #48 | Tile art and things in first person | M4 | #38, #21 | yes |
| P-03 | #49 | Looking up and down, doors and tall walls | M4 | #23 | yes |
| P-04 | #50 | The held tool and the heads-up display | M4 | none | yes |
| P-05 | #51 | The switch between views | M4 | none | yes |
| P-06 | #52 | Interacting on the ground | M4 | #21 | yes |
| P-07 | #53 | Comfort settings for first person | M4 | none | yes |
| P-08 | #54 | A test that the two views show the same world | M4 | #21 | yes |
| C-01 | #55 | Creatures, moves and stats | M5 | none | yes |
| C-02 | #56 | The battle resolver | M5 | #55, #5 | yes |
| C-03 | #57 | The battle screen | M5 | #56, #45 | yes |
| C-04 | #58 | Battles on the ground | M5 | #57, #4, #48 | yes |
| C-05 | #59 | Capture | M5 | #56 | yes |
| C-06 | #60 | Party, storage and the index | M5 | #55, #45, #30 | yes |
| C-07 | #61 | People who battle | M5 | #56, #21 | yes |
| C-08 | #62 | Growth, change and items | M5 | #56 | yes |
| C-09 | #63 | Flags, tasks and scripted events | M5 | #21, #9 | no |
| S-01 | #64 | The studio shell | M6 | none | no |
| S-11 | #65 | Undo and redo | M6 | #64 | yes |
| S-02 | #66 | The map workshop | M6 | #65, #15 | yes |
| S-03 | #67 | The regions and reveal workshop | M6 | #65, #16, #25 | yes |
| S-04 | #68 | The creature workshop | M6 | #65, #55 | yes |
| S-05 | #69 | The moves workshop | M6 | #65, #55 | yes |
| S-06 | #70 | The dialogue and events workshop | M6 | #65, #63 | yes |
| S-07 | #71 | The encounters workshop | M6 | #65, #22 | yes |
| S-08 | #72 | The art workshop | M6 | #65, #38 | yes |
| S-09 | #73 | Playtest tools | M6 | #64 | yes |
| S-10 | #74 | The validation panel | M6 | #64 | yes |
| S-12 | #75 | A command line for agents | M6 | #34 | yes |
| Q-02 | #76 | The audio engine | M8 | #9 | yes |
| R-07 | #77 | Sound that follows the reveal | M2 | #76 | yes |
| Q-03 | #78 | Settings and key remapping | M8 | none | yes |
| Q-04 | #79 | Text in more than one language | M8 | #44 | yes |
| Q-05 | #80 | The creator's handbook | M8 | #66 | yes |
| Q-06 | #81 | Make it fast | M8 | #12 | yes |
| Q-07 | #82 | Touch controls | M8 | none | yes |
| Q-01 | #83 | A complete starter game | M8 | #66, #59, #22, #18, #63 | no |
