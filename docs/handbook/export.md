# Export

The Export workshop turns the game saved in its folder into something to give to a player: a standalone game for any web server, a desktop folder that opens by double-click, or a small site for that one game. It checks the game first, shows what an export holds, how big it is and the credits it will write, and refuses with the validator's own sentences when the game does not validate. It edits nothing in the project. This page covers the screen and what it writes. It does not cover what an export contains and how it is made ([EXPORT.md](../EXPORT.md)), the command line that does the same ([CLI.md](../CLI.md)) or the rule that every asset is original ([ORIGINALITY.md](../ORIGINALITY.md)). The code is `src/studio/export/`; its logic is in `model.ts` and the tools it asks are `tools/export.mjs`, `tools/package/` and `tools/site.mjs`.

## What it needs

The studio's local server: start the studio with `node tools/frontier.mjs studio <game>` (or `npm run dev`) and open the address it prints. The workshop asks that server to do the exporting, with the command line's own tools, so what it writes is what `frontier export` and `frontier package` write, byte for byte. A copy of the studio that is only files (the public site) has no such server; the workshop then says so in the page, and the command line does the same work.

The export is made from the **saved** files of the game's folder, the one the address names with `?game=<id>`. When the open project has changes that are not saved, a note says so; press **Save** in the header first to include them.

## The screen

The page checks the game when it opens, and **Check again** repeats it. It shows:

- **Game** and a line saying **Ready: N files, size** or how many problems stop the export. The problems are the validator's sentences, the same ones `node tools/frontier.mjs validate <game>` prints, followed by any art or asset that has no provenance record. While there are problems nothing can be written.
- **What an export holds**: a table of the folders (the engine's modules under `src/`, `maps/`, `art/`, `strings/` and so on) with the number of files and their size in each, and **All files**, a list of every file with its size. Recordings and anything nothing names stay behind ([EXPORT.md](../EXPORT.md), "What is written").
- **The credits it writes**: the text of `CREDITS.md` exactly as it will be written, from the provenance records of the art, the engine's own assets and the licence. If a record is missing the credits cannot be written, and the check says which.
- **Write it**: three ways, each a button with the folder it goes to. The folder is emptied first, as the command line empties it, and the page says so.

| Way | Writes | Is the command |
|---|---|---|
| A standalone game | `out/<id>/`: `index.html`, `project.json`, the folders the game names, `CREDITS.md`, `credits.json`, the licence, and the engine modules it needs. Serve it with any web server. | `node tools/frontier.mjs export <id>` |
| A desktop folder | `out/<id>-desktop/`: `game.html` (one file, opened by double-click), launchers for a local server, the credits and the licence. | `node tools/frontier.mjs package <id>` |
| A site | `out/<id>-site/`: a front page, the game, its credits page and the licence, for this game alone. No studio, no other game, no link to a source repository. | `node tools/site.mjs` for the whole collection; the workshop builds the one game's |

After a write the page says how many files it wrote, how big they are and where, and how to open them. The folders are under `out/` of the repository, which git ignores; the workshop never writes anywhere else, and it takes no folder from the page.

## By hand

Everything above is `node tools/frontier.mjs export <game> [outDir]`, `package <game> [outDir]` and `site` ([CLI.md](../CLI.md)), and the check is `node tools/frontier.mjs validate <game>`. [EXPORT.md](../EXPORT.md) owns what an export is.
