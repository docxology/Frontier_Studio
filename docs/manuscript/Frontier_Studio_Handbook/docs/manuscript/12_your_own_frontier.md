# Making Your Own Frontier {#sec:makers}

![The wall of pencilled maps. Notice the bare patch of plaster at the edge, and the charcoal waiting for you.](../../output/figures/fig_hb_vignette_wall.png){#fig:hb_vignette_wall width=100%}

*Teasel puts a stub of charcoal in your hand and turns you to face the wall of the lamp-hut. It is covered, floor to rafters, with the pencilled outlines of places: the Stair, the sound, the sedge, the crossing where the drover waits. Some are fine and some are crooked. At the edge, one patch of plaster is still bare. "Everyone who has walked far enough ends up here," she says. "The map has your handwriting in it by now. Draw the next piece."*

If you have played this far, you already know most of what a maker needs to know, because a Frontier game is the same four ideas every time, in different clothes: one world seen three ways, a rule for how a place looks as it becomes known, creatures whose colors are their rules, and a story made of simple conditions and deeds. This chapter is the studio in two pages. The full book for makers is the creator's handbook in the repository's `docs/handbook/` folder, with {{HANDBOOK_PAGES}} pages, and this chapter points you to it. If you have not yet played, begin at the games' own address, <https://docxology.github.io/Frontier_Studio/>, and come back.

## Page one: what a game is made of

A game is plain data, and a game is a folder. Each game that comes with the studio lives in a folder of its own under `games/`, and a folder there holds a project file and the files it names: the maps, the string tables for each language, and the art. There is no code to write. The maps say where the tiles, walls, regions, wild places, doors and people are, and which tune a region plays; the project file says which creatures, moves and items exist, what the wild places hold, what the story's tasks and events are, and which creature you start with. Even the rules are data: how far a player sees and how far a beacon reaches, the odds of attuning a creature, the level a creature stops at, the size of the party, how experience builds, how hard foes hit and how much a win gives, and a few named difficulty presets that change some of them. So are the size of each view's picture, the palette of the menus and the view a new game starts in, a creature's own picture, and words in as many languages as you care to write. A script can do more than speak: it can walk a person across the screen, darken the picture and point the camera at something, for a moment that matters. A game can even have no battles at all, as one of the games that comes with the studio shows. Because it is data, a game can be changed in a text editor, in the studio or from the command line, and all three change the same files. The studio checks a project and lists every problem it finds, each with a code and one sentence on how to fix it, rather than starting a half-broken game. A **doctor** goes further and proves that a game can be finished: it works out everything a player could ever reach and either gives an order that lights every beacon and finishes every task, or names each task, event and map that can never happen and what is missing. The same doctor runs from the command line.

![A game as a picnic basket: maps, creatures, words and pictures all in one folder, and a fork beside it. Notice that nothing in it is code.](../../output/figures/fig_hb_basket.png){#fig:hb_basket width=100%}

Everything in a game has to be the maker's own. The repository's checks fail for any art that has no record of where it came from, and it keeps no names, characters, pictures, music or text from anyone else's game.

## Page two: the studio

The studio is a web page. You can try it without installing anything: the games' public site has a link to it, and it opens on the default game, with its changes kept in your browser until you save them to a file. To make a game of your own, run it on your machine. You start it with one command from the repository's root, and open the address it prints. It wants Node {{NODE_MINIMUM}} or newer and a single run of `npm ci`.

```bash
node tools/serve.mjs
```

It opens one game at a time, and a **Game** list in its header switches between the games in the `games/` folder. It is a set of **{{WORKSHOP_COUNT}} workshops** around a live game, and a guide card under them that walks you through your first route and checks each step against your project ([@tbl:workshops]).

: The workshops of the studio. Notice that the Playtest is the first, and that it is the window the rest of this book describes. {#tbl:workshops}

| Workshop | What it is for |
|-------------|-------------------------------------------------|
| Playtest | Play the open game in any of the three views, with tools for testing it, autosaves and recordings. It is the window this book has been describing. |
| Maps | Paint tiles, walls and their heights, regions and wild places; make new maps, or fill one from a seeded generator of caves, islands or towns; choose where the player starts. |
| Regions and reveal | Name and color regions, choose the order their colors arrive in, tint the mist, and tune the curves from the chapter on waking places. |
| Creatures | The kinds of creature: hue, stats, starting moves and a picture of their own. |
| Moves | Moves, their effects and the hue chart. |
| Dialogue and events | Flags, tasks with their hints, events, and what people and signs say, and the whole story drawn as a graph of what sets what. |
| Encounters | What lives in each wild place, with odds, and a walk to test them. |
| Art | Draw tile art, assign it to the kinds of ground, and check it across the stages. |
| Sound | Write the tune of a region, hear it at any degree of knowing, and check it without speakers. |
| Rules and Look | Set a game's rules (how far a player sees, the odds of attuning, the level cap, the size of the party, how hard foes hit), its difficulty presets, and how it presents itself: the size of each view's picture, the colors of its menus and the view a new game starts in. |
| Export | Check a game, see how big its export is and what its credits will say, and write the export. |

The one thing every maker learns is **designing for the reveal**. Art has to read in gray, in one color and in full color, because a player will see it in all three. Neighboring regions need hues that stay apart even for someone who cannot tell colors apart easily, and the studio warns you when they do not. And deeds have to be paced so that color stays a reward: a game in which everything is full color from the first minute has thrown away its one big idea. The creator's handbook has a page on this, and it is the page to read before you draw anything.

## Your first game

The simplest way to start is not to start from nothing. A game is a folder, so you can fork one: copy a game that comes with the studio, give the copy a name of your own, and change what you like.

```bash
node tools/frontier.mjs new --from saltwrack my-game --name "My Game"
```

That makes `games/my-game/` with the maps, creatures, words and art copied across and checked before anything is written. Fork Saltwrack to learn how a game is put together, because it is small and written by hand; fork Starter Frontier to see a whole game; fork Tickwood to see a capability of the studio in use. There are also {{SKELETON_COUNT}} bare skeletons in the `templates/` folder, a blank field, a first route and a field with no battles, for a game that starts from nothing, and inside the studio a **New game** panel makes either kind of copy for you. `node tools/frontier.mjs list` names every game on your machine, including yours, and `node tools/frontier.mjs coverage` shows which features of the format each one uses.

The tutorial in the creator's handbook walks you from a blank project to a small game with one route, a few creatures and a beacon, and then exports it. After that a game can grow in any direction: more maps joined together, a resting place, tasks, people who battle on sight, a second language.

You are free to do this. The whole repository, the games included, is under the {{LICENCE_NAME}}, which lets you copy a game, change it and share what you make, as long as the license and its notice travel with it. An export and a desktop folder carry both for you.

## Sharing it

A finished game can be exported as a page of its own that any web host serves, packaged as a folder that opens by double-click, or put, with every other game and the studio, on a public site in one command, `node tools/frontier.mjs site`. A site is plain files, and publishing it is an ordinary push of a branch, which this book leaves to the maker's handbook. The address in the preface is a site made this way, so a game you make can be played from a link in the same fashion. A game can also be kept in a repository of its own and mounted in the studio while it is being made; one command then presses it out as a folder that plays from a link, or by double-click, with nothing of the studio in it. A game on such a site can also be kept on a phone's home screen, and it plays with no connection once it has loaded. To show people a game before they play it, one command films a recording as an animated picture and a strip of stills.

Whatever you hand to people, tell them what the page is: the whole game, with saves that live in the browser they play in. A game played on one phone is not on another, and clearing a browser's site data clears it, which is worth saying once.

If you want to know why the code has layers, why the rules are data and why the reveal is a single function, that is the other manuscript, the technical paper on the architecture, archived at <https://doi.org/{{ARCHITECTURE_DOI}}>. It is the companion to this book, which is the one for the person holding the controls.

This book is version {{VERSION}}, archived at <https://doi.org/{{HANDBOOK_VERSION_DOI}}>; <https://doi.org/{{HANDBOOK_DOI}}> always leads to its newest version.

The glossary that follows gathers the book's terms in one place.
