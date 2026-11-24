# Originality

Frontier Studio makes games in a well-loved genre. The genre is free to work in: collecting creatures, turn-based battles, a tile world seen from above, a first-person camera. The particular games that made those ideas famous are not ours to copy.

## The rule

Nothing in this repository, and nothing the studio ships as a starter or template, comes from an existing game. That covers names, creatures, characters, maps, sprites, tiles, music, sound, fonts, interface layouts and text.

Describe the work in genre terms. Docs, issues, commit messages and code say "creature-collecting adventure" and "first-person view", never the name of someone else's game.

## How it is enforced

The gate does not keep a list of forbidden names. It keeps a list of what is allowed in.

- Every file under `assets/` must have an entry in `assets/PROVENANCE.json` with three fields: `origin` (how it was made, or where it came from), `author`, and `terms` (the licence or grant it is used under).
- `tools/check.mjs` fails on any asset without a complete entry, and on any entry without a file.
- Art made by a generative model is recorded as such in `origin`, with the model named.
- Third-party material is admitted only under terms that allow it to be redistributed in a game, and its entry links to those terms.

Exported games carry the same record forward. A project keeps one `PROVENANCE.json` (same shape) in each folder of assets it ships, for example `projects/<id>/art/`; the gate checks them with the same function as `assets/`. `tools/export.mjs` refuses, naming every problem and writing nothing, when any non-JSON file in an exported project folder (other than `maps/`) has no complete record, and it writes `CREDITS.md` and `credits.json` into the game from those records, with a section for the engine's own bundled assets (`assets/`, such as the font).

## For creators using the studio

The studio will make it easy to build your own creatures and worlds and will ask for a provenance entry whenever art is imported. It will not ship with, import from, or convert the data of other games.
