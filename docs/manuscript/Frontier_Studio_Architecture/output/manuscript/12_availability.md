# Availability {#sec:availability}

This paper describes version 0.1.0 of Frontier Studio. It is archived at <https://doi.org/10.5281/zenodo.24690126>, and <https://doi.org/10.5281/zenodo.24690125> always leads to its newest version. Its companion, *The Frontier Handbook*, tells the same games to the person holding the controls, and is archived at <https://doi.org/10.5281/zenodo.24690127>. The games are playable in a browser, with
nothing to install, at <https://docxology.github.io/Frontier_Studio/>: the page lists every game and each plays from its link
on a computer or a phone. The source repository is public at <https://github.com/docxology/Frontier_Studio>; the source, tests and tools are there. All of it is under the
Apache License 2.0: the studio, the engine, the tools, the documents, and the games, art, text and data under `games/` and
`templates/`. The license text is in `LICENSE` and the notice in `NOTICE` at the root, and every export, desktop folder and
site carries both. The license was chosen because it allows forks, including proprietary ones, grants patent rights
explicitly, and asks only that the license and notice travel with what is passed on. A game made with the studio belongs to
its maker; only the engine files it ships carry these terms.

A person with the source can check the claims directly. Every statement of the paper names the file that holds it and the test or gate that checks it. Installing the development packages once and running the gate runs
every check of [@sec:gate]; a development server serves the studio on the loopback address; and the command-line tool
validates a game, reports which features it uses, draws a frame of any view, replays a recording to its digest, plays a whole
game and records it, exports a game and builds the public site ([@sec:site]). The paper's numbers are computed from the
source by one tool, and a separate command reports a rendered PDF that is older than its sources.
