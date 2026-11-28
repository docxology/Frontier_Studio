# Originality

This document owns the rule that everything in Frontier Studio, and in the games it makes, is our own or properly licensed, and how the gate and the exporter enforce it. It does not cover why the repository is under the Apache License 2.0, which is D-01 in [DECISIONS.md](DECISIONS.md), or the layout of the provenance files inside an export, which [EXPORT.md](EXPORT.md) describes.

Frontier Studio makes games in a well-loved genre. The genre is free to work in: collecting creatures, turn-based battles, a tile world seen from above, a first-person camera. The particular games that made those ideas famous are not ours to copy.

## The rule

Nothing in this repository, and nothing the studio ships as a starter or template, comes from an existing game. That covers names, creatures, characters, maps, sprites, tiles, music, sound, fonts, interface layouts and text.

Describe the work in genre terms. Docs, issues, commit messages and code say "creature-collecting adventure" and "first-person view", never the name of someone else's game.

## How it is enforced

For assets the gate does not keep a list of forbidden names. It keeps a list of what is allowed in.

- Every file under `assets/` must have an entry in `assets/PROVENANCE.json` with three fields: `origin` (how it was made, or where it came from), `author`, and `terms` (the licence or grant it is used under). Each must be non-empty.
- Every file under `games/<id>/art/` must have an entry in that folder's own `PROVENANCE.json`, with the same three fields.
- `tools/check.mjs` fails on any file without a complete entry and on any entry without a file. The check is `checkProvenance` in `tools/provenance.mjs`, the one function the gate and the exporter share.
The gate checks that each field is present and not empty; it cannot read what a field says. Three rules rest on the author and the reviewer:

- Art made by a generative model is recorded as such in `origin`, with the model named.
- Third-party material is admitted only under terms that allow it to be redistributed in a game, and its entry links to those terms.
- A record for something made for this repository names its licence in `terms`: `Apache License 2.0`, the licence of the whole repository ([LICENSE](../LICENSE), [NOTICE](../NOTICE)). It does not say "the same as the repository", because a record is copied into every export and fork, where that phrase would point at nothing.

The manuscripts' text is held to the rule differently, because prose has no records to check: the gate's `manuscripts` check hashes every phrase of one to three words in them and looks each up in `tools/manuscripts/franchise.sha256`, a list of digests of other people's game names, so the repository holds no such name to refuse one ([CLI.md](CLI.md), "The manuscripts").

## What an exported game carries

A project keeps one `PROVENANCE.json` (same shape) in each folder of assets it ships, for example `games/<id>/art/`. `tools/export.mjs` refuses, naming every problem and writing nothing, when any non-JSON file in an exported project folder (other than `maps/`) has no complete record. It writes `CREDITS.md` and `credits.json` into the game from those records, with a section for the engine's own bundled assets (`assets/`, such as the font) and one that names the licence the engine files are under. `LICENSE` and `NOTICE`, the repository's own, are written beside them, in every export and in every desktop folder, so the licence travels with the files it covers. The credits page is linked from the exported game's `index.html` and travels with the desktop folder.

## For creators using the studio

The Art workshop keeps a provenance record for each art file and will not save a file until its `origin`, `author` and `terms` are all filled in ([handbook/art.md](handbook/art.md)). The studio does not ship with, import from, or convert the data of other games.
