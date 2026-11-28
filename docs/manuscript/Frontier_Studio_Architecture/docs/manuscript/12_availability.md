# Availability {#sec:availability}

This paper describes version {{VERSION}} of Frontier Studio, which is unreleased. The repository is
`docxology/Frontier_Studio`, at `https://github.com/docxology/Frontier_Studio`. All of it is under the {{LICENCE_NAME}}:
the studio, the engine, the tools, the documents, and the games, art, text and data under `games/` and `templates/`. The
licence text is in `LICENSE` and the notice in `NOTICE` at the root, and every export, desktop folder and site carries both.
The licence was chosen because it allows forks, including proprietary ones, grants patent rights explicitly, and asks only
that the licence and notice travel with what is passed on. A game made with the studio belongs to its maker; only the engine
files it ships carry these terms.

A person with the repository can check the claims directly. Installing the development packages once and running the gate
runs every check of [@sec:gate]; a development server serves the studio on the loopback address; and the command-line tool
validates a game, reports which features it uses, draws a frame of any view, replays a recording to its digest, plays a
whole game and records it, exports a game and builds the public site ([@sec:site]). The site, a landing page, every game
playable from a link and the studio, is built by that command and published by an ordinary push to a `gh-pages` branch of
the repository; this paper does not give its address, because no published site is recorded here. The paper's
numbers are computed from the source by one tool, and a separate command reports a rendered PDF that is older than its
sources.
