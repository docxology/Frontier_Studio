# Export, packaging and the public site {#sec:export}

This section establishes what leaves the studio, why none of the studio does, and how each form is checked. A game made in the studio ships without the studio.
The decision log records a static web export first: a folder of plain files that any web server can host and that plays
offline once loaded. No browser engine is bundled. Three things are built from the same export: the folder itself, a desktop
folder that opens by double-click, and a public site that lists every game and plays each from a link ([@fig:ar_export]).

## Export {#sec:exporting}

Exporting is done from the command line, and from the studio's Export workshop, which asks the studio's local server for the same checks and the same export and shows the answer ([@sec:workshops]); a studio with no such server behind it, as the public site's, says so in one sentence, and nothing in the workshop builds a byte of an export. The exporter
writes the page an exported game runs and only the engine modules reachable from the player's entry point, found by following
the imports of the type-stripped code. Because the player layer may not import the studio or the app ([@sec:layers]), nothing from either can be reached: the layer
rule is what keeps the studio out of a shipped game. The project file is copied byte for byte, with the folders the game needs: maps, art,
string tables and any other folder the project names. Recordings stay behind, as does the game's own build folder. The
license and notice of the repository travel with every export and are named in its credits. Nothing records a time and the
walks are sorted, so two exports of the same project are byte for byte identical, which the gate checks for every game and
every skeleton by exporting each twice.

\begin{definition}[Export]\label{def:export}
The \emph{export} of a project is a folder of plain files: the page the player runs, the modules of \texttt{src/} that are
reachable from the player's entry point by following imports of the type-stripped code, the project file copied byte for byte, the folders the
project names (maps, art, string tables), the license and notice, and the credits written from the provenance records. Recordings and the game's own
build folder stay behind. The files are written sorted and no time is recorded.
\end{definition}

\begin{proposition}[The studio is not in an export]\label{prop:export}
The set of source files an export writes is the import closure of \texttt{src/player/main.ts}, and it holds no file of the layers \texttt{studio}
and \texttt{app}, nor of \texttt{engine}. Two exports of the same project are byte for byte identical.
\end{proposition}

\begin{proof}[Proof sketch]
By \defref{def:layers} the layer of the entry point, \texttt{player}, may not import \texttt{studio} or \texttt{app}. The layers it may import are those of
its row of the table, and none of them may import \texttt{studio}, \texttt{app} or \texttt{engine}: the only layer that lists \texttt{studio} is \texttt{app},
and no layer lists \texttt{app} or \texttt{engine} (\propref{prop:layer-order}). A chain of imports from the entry would have to pass through a layer that
may import one of them, and there is none. Determinism of the output is the sorted walk and the absence of any time.
\end{proof}

The first half holds of the files the gate's reader sees (\propref{prop:gate}); the exporter follows imports with that same reader, and
it stops with a sentence on any import it cannot resolve. **Held in** `tools/export.mjs`. **Checked by** the gate's export check, which exports every game and every skeleton
twice and requires the two to be identical and to hold no studio code, and by `tests/export.test.ts`. **Not shown:** that an export plays in a real browser
([@sec:evidence-gaps]).

![What a game export, a desktop folder and the public site contain. Left, an export: the page, the modules of the layers the player reaches, the project and its folders, the license and the credits, and no studio. Middle, a desktop folder made from an export: one page, the credits, three launchers and a small server. Right, the public site: a landing page, each game's export under its own path, the studio built statically with its own copy of the games, and the license. Note that no export carries any of the studio, and that the site is the only one of the three that holds the studio, built as a separate page.](../../output/figures/fig_ar_export.png){#fig:ar_export width=100%}

## The exported player {#sec:player}

The player of an export (\defref{def:export}) runs the fixed-step loop with the same three views, battles, dialogue and stage pulses as the studio's
playtest, and starts in the view its address names or its own settings name. Keyboard, pointer look, gamepad and touch are
merged into one intent, and the browser's reduced-motion preference is honored. It carries the playtest's interface and none of
its tools: the heads-up display, the interaction prompt, the party, bag, index, journal and storage screens, saved games and the
settings are all there, and the workshops, the overlays, the recorder and the reveal inspector are not. Everything it imports
ships in every exported game, so what it carries is measured and stated in the export document, and a change to it changes that size.

A failure is shown in the page and not left as a blank screen. A project that does not boot reports its problems, and a
file of the game that does not arrive, which leaves none of the game's own code running to say so, is caught by a small
guard in the page that tells the player to check the connection and reload; this matters on a host that is still spreading a
fresh publish.

It is made to be played from a phone by link alone. The page forbids zoom and scrolling, so a drag belongs to the game;
the canvas is scaled by a whole number of device pixels per game pixel, so every game pixel stays square; and on a touch
screen the whole stage is the touch surface, the left half steering and the right half looking. Buttons for confirming,
going back, opening the menu and switching view sit over the canvas and answer any pointer, a finger, a pen or a mouse on a
touch-screen laptop; the steering and looking zones answer touches only. The game waits behind a start card for a first tap or key, so that the first
gesture is never lost to a browser that wants one before it will lock the pointer, and it waits again, with the same card,
when its page was hidden. Those decisions are in one module that runs in Node.

Tab or P, a gamepad's start button, or the touch menu button opens a pause menu with the party, the bag, the index, the journal of tasks,
the storage screen, the Save screen, Settings and Resume. The party screen settles a move a creature has been offered while knowing
four, by forgetting one or skipping the offer, and the storage screen withdraws and deposits; each change is one menu action that the
simulation applies, and a recording can carry it ([@sec:recordings]). Settings holds the view the game starts in, the comfort values, the stage marks,
high contrast, the interaction prompt and the ground display, the first-minute hints, the key list with a way to rebind a key, the
difficulty when the project has presets, the language when it has more than one, and the volume and mute. The choices take effect at
once and are kept in the browser's storage under a key of the game's own, from the shared settings layer ([@sec:layers]), so two games
on one origin do not share them and the studio's settings are not touched. A touch screen or a pad can choose a view directly: a hold
of the switch button on a touch screen opens a button for each view, and on a pad the view button held with a bumper or the right
trigger chooses one, which the view registry gives each view ([@sec:views]). When the browser has Web Audio the game has sound, which
follows the reveal ([@sec:things]) and starts on the first gesture; without it the game plays in silence and says so once.

A game played from a link keeps one saved game of its own. The start card offers to continue it or to start over, and starting
over asks twice before it erases anything. The game autosaves while it is played and when its page is hidden, never before the player has
chosen on the card, and the Save screen saves at once or clears the save, again asking twice, after which the autosave stays off
until the player saves. The saves live under a prefix of the player's own, apart from the studio's saves of the same game. A save the
player cannot use, from a newer format or a damaged file or another version of the game, is named on the card and is replaced only
by an explicit choice. The first minute teaches itself with {{HINT_COUNT}} hints, each shown once, in the
terms of the device used last, and shown again from Settings.

Everything the player draws as pixels is also said as text. A live region of the page receives, a line at a time, the dialogue, the
screen of the pause menu and its rows, the battle's choices, the prompt for what the player faces and the hint on show, so that a
screen reader hears the game; each new line of interface text needs a line in both built-in languages and, if it is drawn, a line for
the region. The decisions of the page are in modules that run in Node: the gate of the start card, the pause menu, the saves, the
language choice, the settings, the key list and the names of the buttons.

## Provenance and credits {#sec:provenance}

Originality is enforced by what is allowed in. Every folder of assets that a game ships needs, for each file, a record of
its origin, author and terms, each non-empty; when a record is missing or incomplete, or names a missing file, the export
prints one problem per line and writes nothing, and the credits are written from those records and nothing else. The check
cannot read what a record says, so it rests on people to record generated art as such.

## A desktop folder {#sec:package}

A second tool turns an export into a folder a player can keep and open by double-click. Browsers will not load module files
from a local file, so the packager joins the exported modules into one classic script inside one page and answers the
player's requests for project, maps, strings and art from a table in the page. The folder holds that page, the credits, the
license and notice, one launcher for each of three operating-system families and a small static server in plain Node. It is
not an installer or a signed application; its launchers have not been run, and the packaged page has run only in Node
against stand-ins for the browser ([@sec:limitations]).

## A public static site {#sec:site}

One command builds the whole workshop as plain static files that any web host serves, so that people can play from a link
with nothing to install. The site has a landing page that lists every game under `games/` with a picture, a paragraph and
what it shows, read from the game's own folder, and says how to play; each game's export under its own path, with its
license, notice and credits, and a strip that links back to all games; the studio, built statically with its own copy of
the games so the game picker works; and the license in a paragraph. The landing page and the credits pages are plain HTML with inline styles and no
script, font or outside request, and every link and fetched address is relative, so the site works from the root of a host
and from a sub-path. Two builds are byte for byte the same.

Each game's folder also holds what lets it be kept and played offline: a web manifest that starts the game inside its folder
full screen, two icons drawn from the game's own explored picture, and a service worker. The worker keeps exactly the files the
build wrote, no more and no fewer, in a cache named for the game and versioned by a digest of those files, so a changed build is a
new version and no game's cache touches another's. The page registers it once it has loaded, where the browser has service
workers, and says in the console, and changes nothing else, when registering fails. A phone can therefore put a game on its home
screen and, after one visit, start it with no connection.

Its check builds the site twice, requires the two to be identical, requires every link and address to resolve inside the
folder with nothing absolute or external and no script that reaches for the network, and boots each game's entry page in Node
against stand-ins for the browser at a sub-path address: every address it fetches is recorded, it must draw a first frame
behind the start card and draw again after the start. The check also holds each worker's file list to the files of its folder, its
version to their digest, and the manifest and the icons to the sizes they say. No real browser is involved, and the studio's page code is not run,
only its data checked.

Publishing is an ordinary push. The tool contacts nothing; with an option it lays the site out as it should appear at the
root of a `gh-pages` branch and prints the commands a person runs from a fresh clone, which add one commit to that branch
and push it without force, so each publish is one more commit and the working copy is never touched. The site of this
repository is published that way at <https://docxology.github.io/Frontier_Studio/>. A site on a Pages host is public even
when the repository is private, as this one is, so the pages, the credits and any source link are checked before
publishing. The checks above ran in Node. In one desktop browser the worker was seen to register, to cache the game's files, to start the game with the server stopped, and, when asked to look for an update, to replace an older build's cache with a newer one's; a phone, an installed game and other browsers are still to be looked at ([@sec:evidence-gaps]).

## A game in its own repository {#sec:incubated}

A game need not live in this repository. A folder under `games/` may be a git submodule, read from the repository's list of submodules without running git; such a game is called incubated. When its files are present the studio lists it, opens it and runs every command on it. The gate, the manuscripts' counts and the public site take only the games tracked here, so they give the same result whether the submodule is fetched or not, and a test holds both states with a fixture root. One command presses an incubated game out: the export dressed as the site dresses a game, the desktop folder beside it, and an index naming the game's version, the studio commit and a digest of every file, the same bytes twice. Pushed as the pages branch of the game's own repository, that folder is the game played from a link with nothing of the studio in it. **Held in** `tools/games.mjs` and `tools/press.mjs`. **Checked by** `tests/games.test.ts` and `tests/press.test.ts`. **Not shown:** a pressed game served from a real host.
