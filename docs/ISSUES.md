# Issue numbers

Written by `node tools/issues.mjs --map` from the issues of docxology/Frontier_Studio. The entries themselves are in [BACKLOG.md](BACKLOG.md).

| Key | Issue | Title | Milestone | Blocked by | Shares files with |
|---|---|---|---|---|---|
| D-01 | #1 | Decide the licence | M0 | none | #2, #3, #4, #5, #6, #7 |
| D-02 | #2 | Decide the screen renderer: CPU only, or WebGL2 beside it | M0 | none | #1, #3, #4, #5, #6, #7 |
| D-03 | #3 | Decide how the player moves when seen from above | M0 | none | #1, #2, #4, #5, #6, #7 |
| D-04 | #4 | Decide what a battle is in first person | M0 | none | #1, #2, #3, #5, #6, #7 |
| D-05 | #5 | Decide whether elements are hues | M0 | none | #1, #2, #3, #4, #6, #7 |
| D-06 | #6 | Decide how games are distributed | M0 | none | #1, #2, #3, #4, #5, #7 |
| D-07 | #7 | Decide which deeds raise exploration past the sight cap | M0 | none | #1, #2, #3, #4, #5, #6, #25, #28, #32, #77 |
| F-01 | #8 | Record and replay a play session exactly | M0 | none | #89 |
| F-02 | #9 | Give events a typed bus with subscribers | M0 | none | #21, #49 |
| F-03 | #10 | Save and load a game | M0 | none | none |
| F-04 | #11 | Golden frames for both views | M0 | none | #87 |
| F-05 | #12 | Benchmark the render paths | M0 | none | #81, #88 |
| F-06 | #13 | Show failures in the page | M0 | none | #64, #82 |
| F-07 | #14 | Pin the toolchain | M0 | none | #90 |
| W-01 | #15 | Map format with layers | M1 | none | #23, #37, #83, #92 |
| W-02 | #16 | Regions with palettes and soft borders | M1 | #15 | #22, #34, #55, #63 |
| W-03 | #17 | Sight that walls block | M1 | none | #19 |
| W-04 | #18 | Deeds that raise exploration past the cap | M1 | #7, #9 | #20, #21, #41 |
| W-05 | #19 | Smooth the exploration field | M1 | none | #17, #81 |
| W-06 | #20 | Warps, doors and interiors | M1 | #15 | #18, #21, #41 |
| W-07 | #21 | Things on the map | M1 | #15 | #9, #18, #20, #41, #49, #61 |
| W-08 | #22 | Encounter zones and spawn tables | M1 | #15 | #16, #34, #55, #63 |
| W-09 | #23 | Heights | M1 | #15 | #15, #26, #27, #29, #42, #43, #48, #49, #50, #52, #53, #58, #81 |
| W-10 | #24 | Generators as plug-ins | M1 | none | none |
| R-01 | #25 | Freeze the reveal contract and make it tunable | M2 | none | #7, #28, #32, #77, #81 |
| R-02 | #26 | Mist that moves | M2 | none | #23, #27, #29, #42, #43, #48, #49, #50, #52, #53, #58, #81 |
| R-03 | #27 | Changes of detail without popping | M2 | none | #23, #26, #29, #42, #43, #48, #49, #50, #52, #53, #58, #81, #97 |
| R-04 | #28 | The order in which colours arrive | M2 | #16 | #7, #25, #32, #77, #81 |
| R-05 | #29 | The metallic stage | M2 | none | #23, #26, #27, #42, #43, #48, #49, #50, #52, #53, #58, #81 |
| R-06 | #30 | Reveal for sprites, text and menus | M2 | none | #43, #81, #97, #98 |
| R-08 | #31 | A WebGL2 renderer that matches the reference | M2 | #2, #25, #11 | #44, #76 |
| R-09 | #32 | Reveal that does not depend on colour vision | M2 | none | #7, #25, #28, #77 |
| R-10 | #33 | Mark the moment a place changes stage | M2 | #9 | #42, #46, #51, #64 |
| X-01 | #34 | Project format with schema and migrations | M7 | none | #16, #22, #55, #63 |
| X-02 | #35 | Export a standalone game | M7 | #34 | #36, #39 |
| X-03 | #36 | Saved games in the browser | M7 | #10, #34 | #35 |
| X-04 | #37 | Templates and new projects | M7 | #34 | #15, #83, #102 |
| T-01 | #38 | Tilesets and sprites | M3 | none | #44, #81, #83, #94 |
| X-05 | #39 | Carry provenance into exports | M7 | #35, #38 | #35 |
| X-06 | #40 | Desktop packaging | M7 | #6, #35 | none |
| T-02 | #41 | Walking tile to tile | M3 | #3 | #18, #20, #21 |
| T-03 | #42 | The top-down camera | M3 | none | #23, #26, #27, #29, #33, #43, #46, #51, #64, #81 |
| T-04 | #43 | Sprites for things on the map | M3 | #21, #38 | #23, #26, #27, #29, #30, #42, #81, #97, #98 |
| T-05 | #44 | Text and the dialogue box | M3 | none | #31, #38, #76, #79, #81, #83, #94 |
| T-06 | #45 | The in-game menu framework | M3 | #44 | #60, #86 |
| T-07 | #46 | The world map | M3 | none | #33, #42, #51, #64, #81 |
| P-01 | #47 | First-person controls | M4 | none | none |
| P-02 | #48 | Tile art and things in first person | M4 | #38, #21 | #23, #26, #27, #29, #49, #50, #52, #53, #58, #81, #91, #97 |
| P-03 | #49 | Looking up and down, doors and tall walls | M4 | #23 | #9, #21, #23, #26, #27, #29, #48, #50, #52, #53, #58, #81 |
| P-04 | #50 | The held tool and the heads-up display | M4 | none | #23, #26, #27, #29, #48, #49, #52, #53, #58, #81 |
| P-05 | #51 | The switch between views | M4 | none | #33, #42, #46, #64, #81 |
| P-06 | #52 | Interacting on the ground | M4 | #21 | #23, #26, #27, #29, #48, #49, #50, #53, #58, #81 |
| P-07 | #53 | Comfort settings for first person | M4 | none | #23, #26, #27, #29, #48, #49, #50, #52, #58, #78, #81 |
| P-08 | #54 | A test that the two views show the same world | M4 | #21 | #81 |
| C-01 | #55 | Creatures, moves and stats | M5 | none | #16, #22, #34, #56, #59, #63 |
| C-02 | #56 | The battle resolver | M5 | #55, #5 | #55, #59 |
| C-03 | #57 | The battle screen | M5 | #56, #45 | #81, #85 |
| C-04 | #58 | Battles on the ground | M5 | #57, #4, #48 | #23, #26, #27, #29, #48, #49, #50, #52, #53, #81 |
| C-05 | #59 | Capture | M5 | #56 | #55, #56 |
| C-06 | #60 | Party, storage and the index | M5 | #55, #45, #30 | #45 |
| C-07 | #61 | People who battle | M5 | #56, #21 | #21 |
| C-08 | #62 | Growth, change and items | M5 | #56 | none |
| C-09 | #63 | Flags, tasks and scripted events | M5 | #21, #9 | #16, #22, #34, #55 |
| S-01 | #64 | The studio shell | M6 | none | #13, #33, #42, #46, #51, #82 |
| S-11 | #65 | Undo and redo | M6 | #64 | none |
| S-02 | #66 | The map workshop | M6 | #65, #15 | #101 |
| S-03 | #67 | The regions and reveal workshop | M6 | #65, #16, #25 | none |
| S-04 | #68 | The creature workshop | M6 | #65, #55 | #86 |
| S-05 | #69 | The moves workshop | M6 | #65, #55 | none |
| S-06 | #70 | The dialogue and events workshop | M6 | #65, #63 | #100 |
| S-07 | #71 | The encounters workshop | M6 | #65, #22 | none |
| S-08 | #72 | The art workshop | M6 | #65, #38 | #98 |
| S-09 | #73 | Playtest tools | M6 | #64 | #99 |
| S-10 | #74 | The validation panel | M6 | #64 | none |
| S-12 | #75 | A command line for agents | M6 | #34 | none |
| Q-02 | #76 | The audio engine | M8 | #9 | #31, #44, #77, #95 |
| R-07 | #77 | Sound that follows the reveal | M2 | #76 | #7, #25, #28, #32, #76 |
| Q-03 | #78 | Settings and key remapping | M8 | none | #53 |
| Q-04 | #79 | Text in more than one language | M8 | #44 | #44, #81 |
| Q-05 | #80 | The creator's handbook | M8 | #66 | #93 |
| Q-06 | #81 | Make it fast | M8 | #12 | #12, #19, #23, #25, #26, #27, #28, #29, #30, #38, #42, #43, #44, #46, #48, #49, #50, #51, #52, #53, #54, #57, #58, #79, #85, #91, #94, #97, #98 |
| Q-07 | #82 | Touch controls | M8 | none | #13, #64 |
| Q-01 | #83 | A complete starter game | M8 | #66, #59, #22, #18, #63 | #15, #37, #38, #44, #94, #102 |
| C-10 | #85 | Fit the battle screen at the smallest frame | M5 | none | #57, #81 |
| C-11 | #86 | A sprite slot for species | M5 | none | #45, #68, #95 |
| F-08 | #87 | Golden frames for what no frame shows yet | M0 | none | #11 |
| F-09 | #88 | Benchmark a half-explored frontier | M0 | none | #12 |
| F-10 | #89 | Record menu input | M0 | none | #8, #96 |
| F-11 | #90 | Check the documented Node floor and the test index | M0 | none | #14 |
| P-09 | #91 | Hide boards behind a low fence | M4 | none | #48, #81, #97 |
| P-10 | #92 | Let the player step up one ground level | M4 | none | #15 |
| Q-08 | #93 | Interface text in more languages | M8 | none | #80 |
| Q-09 | #94 | More letters in the built-in font | M8 | none | #38, #44, #81, #83 |
| Q-10 | #95 | Music for a region in the project format | M8 | none | #76, #86 |
| Q-11 | #96 | Look at the player and the studio in real browsers | M8 | none | #89 |
| R-11 | #97 | Blend sprites and figures between levels of detail | M2 | none | #27, #30, #43, #48, #81, #91, #98 |
| R-12 | #98 | Colour order and tinted mist for sprites, figures and previews | M2 | none | #30, #43, #72, #81, #97 |
| S-13 | #99 | Settings in the Playtest pause menu | M8 | none | #73 |
| S-14 | #100 | A map for a task in the Story workshop | M6 | none | #70 |
| S-15 | #101 | Heights in the map workshop and the baker | M6 | none | #66 |
| Q-12 | #102 | Balance the starter's first hours | M8 | none | #37, #83 |
