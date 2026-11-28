# Export and packaging {#sec:export}

A game made in the studio ships without the studio. The decision log records a static web export first: a folder of plain
files that any web server can host and that plays offline once loaded. No browser engine is bundled.

## Export {#sec:exporting}

Exporting is done from the command line; the studio's Export workshop is a placeholder ([@sec:workshops]). The exporter
writes the page an exported game runs and only the engine modules reachable from the player's entry point, found by following
the imports of the type-stripped code. Because the player
layer may not import the studio or the app ([@sec:layers]), nothing from either can be reached: the layer rule is what keeps
the studio out of a shipped game. The project file is copied byte for byte, with the folders the game needs: maps, art,
string tables and any other folder the project names. Recordings stay behind. Nothing records a time and the walks are
sorted, so two exports of the same project are byte for byte identical, which the gate checks by exporting the starter
twice.

The exported player runs the fixed-step loop with the same views, battles, dialogue and stage pulses, starts in the view
its address names, and shows any failure in the page. It has no sound, touch controls, settings, stage marks, pause menu or saved games ([@sec:limitations]).

## Provenance and credits {#sec:provenance}

Originality is enforced by what is allowed in. Every folder of assets that a game ships needs, for each file, a record of
its origin, author and terms, each non-empty; when a record is missing or incomplete, or names a missing file, the export
prints one problem per line and writes nothing, and the credits are written from those records and nothing else. The check
cannot read what a record says, so it rests on people to record generated art as such.

## A desktop folder {#sec:package}

A second tool turns an export into a folder a player can keep and open by double-click. Browsers will not load module files
from a local file, so the packager joins the exported modules into one classic script inside one page and answers the
player's requests for project, maps, strings and art from a table in the page. The folder holds that page, the credits, one
launcher for each of three operating-system families and a small static server in plain Node. It is not an installer or a
signed application; its launchers have not been run, and the packaged page has run only in Node against stand-ins for the
browser ([@sec:limitations]).
