# Before You Begin {#sec:preface .unnumbered}

*You are standing at the edge of a map that has not finished being drawn. The ground ahead is a rough gray and the air is thick with something between mist and forgetting. Somewhere out in it, colour is waiting. This book is how you go and wake it.*

This is a book for the person holding the controls. It tells you how to play a Frontier game, and, more broadly, how to play the idea underneath one: a world that looks exactly as well as you know it. The ground you have never seen is coarse, misted and gray. Ground you have walked sharpens and takes on one colour. Ground you have earned opens into the whole wheel of colours, and the best of it gains a moving sheen. Everything you do in a Frontier game is, one way or another, a way of waking the world.

A game has rules, the play that comes of those rules, and the feelings that come of the play [@hunicke2004mda]. This book is mostly about the third, and it names the first two only as far as they explain it. If you want to know how a game like this is made, that is a different book; the last chapter points you to it.

## How the chapters work

Each chapter opens with a short scene. The scenes are story. They happen in an invented country of mist and returning colour, with invented people and creatures, and nothing in them is a rule. After the scene, the chapter explains the real system the scene showed, in plain words. When the book says what a key does or what a menu offers, it is describing what the game does, and where a screen is not built yet it says so.

The numbers in this book are read from the game's own code when the book is made, so they match the version you are holding: this one is 0.1.0.

## Where you play

Frontier Studio is a workshop for making these games, and the workshop has a window for playing them, the Playtest. Today that window is the whole game: both views, battles, the pause menu with its party, bag and index, the heads-up display, saved games, sound, touch controls and the comfort settings. A finished game can also be exported as a page of its own. That page is deliberately smaller. It has both views, the keyboard, a gamepad and mouse look, dialogue, battles, the pulse that marks a place changing, and a choice of language. It does not yet have the pause menu, the heads-up display, saved games, sound, touch controls or the settings drawer.

Each chapter says which of the two a feature belongs to, and one table near the end, in the chapter on reading the screen, gathers it all in one place.

## What a game made here shares

A game made with the studio is different from the next one in its map, its creatures, its people and its words. It shares the paradigm: one simulation drawn in two views, one rule for how a place looks, and a set of plain, readable rules for creatures. The starter game that ships with the studio is a small example, and this book calls it only "the starter game". Everything in these pages about the paradigm holds for any game made here; anything particular to one game is left to that game.



```{=latex}
\newpage
```


# The World Before You Know It {#sec:fog}

*The ferry leaves the landing at Oldcairn before you have found your feet. Ahead, the shore is a gray slope of crates stacked on crates, and the crates are the trees. The water is the colour of the sky and the sky is the colour of nothing. Teasel, the lamp-keeper, is the only thing for a hundred paces with an edge on it. She holds up her lantern, and its light does not reach very far. "Everybody arrives like this," she says. "Walk toward something."*

You begin on a small patch of known ground, and everything past it is fog: blocky, pale, colourless shapes that might be trees and might be water. Walk toward one and it resolves. The edges sharpen, the mist thins, and the place turns out to be a meadow. Stay a while and it takes on one colour, the colour of that region.

That is the first and most important thing to understand about a Frontier game. **The look of a place tells you how well you know it.** There is no separate map you must consult to see where you have been. The world itself is the map, and it is drawn the same way from above and from the ground.

## One number for every tile

The world is a grid of tiles, and the game keeps one number for each: how well you know it. The number runs from zero, never seen, up to one, mastered. It only ever rises. A place you have woken does not fall back into fog when you walk away, and nothing in the game, not a lost battle and not a long absence, takes it back.

Four things change as the number climbs, and the game blends them smoothly rather than switching them on all at once:

- **Detail.** A tile is drawn from a grid of blocks. Where you know nothing it is only 2 blocks along an edge, which is why far ground looks like stacked crates. By the time the number reaches 0.4 the tile is drawn with its full 16 blocks along an edge.
- **Mist.** The veil is thickest at zero and is gone by 0.45.
- **Colour.** Colour begins to arrive near 0.3, first as a single hue, the signature colour of the region you are standing in.
- **Sheen.** Near the top of the scale, the colours begin to catch the light and move.

You do not have to remember any of these numbers. They are given here so that you can see the shape of the thing: grayness fades first, then coarseness, then colour spreads outward from one hue, and last comes the shine. The next chapters take them in the order you will meet them.

## Everything follows the same rule

It is not only the ground. Creatures are drawn through the same rule, as well as you know them. The little display of the first-person view, its lens, its compass, its corner map and its region name, is drawn through it too, so that in unknown ground the display is sparse and exactly gray and in well-known ground it is full colour. The prompt that names what you are facing follows it. So does the sound: in fog the music is muffled and thin, and it opens up as the place wakes.

The effect is a game with no seams between what you know and what you see. If a place looks gray, the game is telling you the truth about yourself: you have not been here, or not properly. If it is full of colour, you have.



```{=latex}
\newpage
```


# Your Two Ways of Seeing {#sec:views}

*From the hill above the landing, Oldcairn is a pattern: a road laid across a field like a stitch, a scatter of dark tree-crowns, a blue strip of water at the edge. You trace the road with a finger in the air. Then you let your breath out, drop into the lane, and the pattern stands up around you. The crowns are a wall of leaves taller than you are. The road runs away toward a gray seam where the world has not been drawn. Teasel, from her stool: "Same place. Different question."*

The game looks straight down on a tile world, and at any moment you may drop to the ground and see the same place at eye level. It is one world. A tree to your north from above is the wall of leaves ahead of you on the ground, and nothing about the game changes when you switch. Both pictures are drawn from the same game state, so a creature or a signpost that is present in one is present in the other, as the two pictures in [@fig:views] show.

![One place, seen from above and from the ground, from the same state of the game.](../figures/fig_views.png){#fig:views width=100%}

## The key to switch

Press **V** to switch views. On a gamepad it is the top one of the four buttons on the right. On a touch screen it is the **Switch view** button. In the Playtest window there is also a button above the picture that names the view you would be switching to. The change is a short tilt of the picture, or, if you have asked for reduced motion, a plain cross-fade.

You can switch whenever you like, even in the middle of a battle: from above a battle is a flat screen, and on the ground it is staged in front of you. It is the same battle either way.

## From above

The top-down picture is 240 pixels wide and 160 tall, drawn as large as will fit with every pixel kept square, and each tile of the ground is 16 pixels across. The camera follows you and stops at the edge of the map.

From above you walk tile to tile. Press toward a direction you are not facing and you turn to face it without moving. Hold the key a moment and you start to walk; a quick tap only turns. A held key walks on without stopping between tiles, and when you let go you finish the tile you are on and stop in its middle. A tile you cannot enter, such as a wall, a tree or a person standing in the way, is faced and not entered.

Use the top view when you want to **plan**: to read the shape of a region, to find the edge of a wall, to see where a path bends before you commit to it, or to line yourself up with something you want to talk to. It is also the view that shows you how people on the road can see you, because they look along straight lines.

## On the ground

The first-person picture is 320 pixels wide and 200 tall. You move freely: forward and back, side to side, and you turn to look. On a computer you can click the picture to let the mouse do the looking, and press Escape to give the mouse back. Holding Shift sprints, at 1.6 times your walking pace, and it works from above as well.

Use the ground view to **feel** a place: the fog closing in at a distance, the haze that hangs thicker over ground you do not know, the walls that rise on either side. It is also the view that carries the heads-up display, described in the chapter on reading the screen: a compass, a small corner map, and the name of the region with how much of it you know.

## What the views share

Seeing does not depend on the view you are in. The game counts every tile that an eye anywhere in your own tile could see a part of. A wall that stops the view is itself seen, but what lies behind it is not, so the far side of a forest stays unknown until you walk around. Both views raise knowledge by the same rule, and the game is tested so that they never disagree about a fact of the world.



```{=latex}
\newpage
```


# How Places Wake {#sec:stages}

*A lantern stands on a flat stone at the top of the Lantern Stair, unlit, its brass gone dull. Teasel has told you only: "Stand on it." You do. For a few breaths nothing happens. Then the ground under your boots remembers it was green, and the memory spreads outward, ring after ring, across the field below. Trees sharpen. A road finds its colour. Far away, at the edge of what you can see, the gray holds out, and then it too begins to let go.*

A place is known to a degree, and the degree has 5 named stages ([@tbl:stages]). Walking and looking will take a place a long way, but only as far as one colour. The later stages are earned by deeds.

: The stages of a place and where each begins on the scale from zero to one. {#tbl:stages}

| Stage | Begins at | What you see |
|---|---|---|
| Unseen | zero | coarse blocks, heavy mist, gray |
| Sketch | 0.15 | sharper and clearing, gray until late in the stage |
| Mono | 0.4 | full detail, clear air, the region's one colour |
| Spectrum | 0.6 | the other colours open outward |
| Metallic | 0.85 | full colour with a moving sheen |

![The five stages, top-down on the upper row and first person on the lower row, at one place.](../figures/fig_stages.png){#fig:stages width=100%}

Read [@fig:stages] from left to right. In the first column the place is almost nothing: a gray smear in which you can barely tell path from field. In the second it has structure but no colour. In the third it has one colour, the region's, and nothing else. In the fourth the other colours arrive beside it. In the last the same colours are brighter and carry a moving glint.

## Sight: how far looking takes you

Every moment you stand or walk, the ground within 4.5 tiles of you that you can actually see grows a little more known. Standing still, the tile under your feet reaches its limit in about a second, and the tiles around it follow a little behind, the farther ones the slower.

But sight has a ceiling. It lifts a tile no higher than 0.598, which is just short of where Spectrum begins at 0.6. That is the point of the design. Anywhere you have only looked, you will find sharp detail, clear air and one colour, the Mono stage, and never more. Everything above it is a gift, and you must do something to receive it.

## Deeds: how colour is earned

A deed is something you did in a place that the game counts as knowing it. Three kinds reach past the ceiling of sight, all the way to one, and none of them ever lowers a tile.

- **Standing on a beacon.** A beacon is a special kind of tile, and the first time you stand on it, it lights. For as long as you stay, it pours knowledge into everything within 8 tiles of it, strongest at its centre and fading to nothing at the edge. The prompt for a beacon you are facing says "Look", but the work is done by standing on it.
- **Attuning a kind of creature for the first time.** The first time you hold a kind of creature (the chapter on battles says how), a small circle of ground around you opens by 0.25, within 3 tiles, once.
- **Finishing what a region asks.** A game can set a task for a region and make finishing it a deed, and then every tile of that region is made fully known in one stroke.

So in practice a region goes like this. You arrive, and sight brings it to one clear colour. You find its beacon, and the colours open around it. You finish what its people ask of you, and in a game that rewards the task this way the whole region settles into full colour with its sheen. Colour is what the game pays out, and you are paid in the places you worked.

## Watching a place change

When a place reaches a new stage, a short pulse spreads from where it happened. From above it is a ring; on the ground it is a band that crosses the floor in front of you. The pulse is a glow of white, so ground that is still gray stays exactly gray as it passes; it takes the region's colour only over ground that has reached Mono or later. Lighting a beacon or finishing a task always makes a large pulse, while ordinary walking makes small ones, never less than 1 second apart. If you have asked for reduced motion, the ring becomes a gentle change in brightness over the same area.

The five curves in [@fig:curves] show the whole thing. The detail steps up in blocks, the mist drains away, colour strength rises, the span of the colour wheel that is open widens, and the sheen comes in last. The vertical dashed lines mark where each stage begins. Colour strength finishes by 0.55, the open span of hues grows between 0.6 and 0.85, and the sheen runs from 0.85 to 1.

![How a place looks as it becomes known: detail, mist, colour strength, open hues and sheen against how well it is known.](../figures/fig_curves.png){#fig:curves width=90%}

## When colour is hard to see

If telling hues apart is difficult for you, **stage marks** lay a pattern over every tile that differs by stage, so you can read how well you know a place in gray. The chapter on playing comfortably says where to turn them on.



```{=latex}
\newpage
```


# Creatures of the Hue Wheel {#sec:creatures}

*Past the last fence post the sedge comes up to your knees, and something in it moves against the wind. You stop. A shape lifts its head above the reeds: a low, round, gray thing the colour of wet slate, with no face you can read. It does not look at you. It does not look like anything you have a name for. Teasel, behind you, speaks quietly. "Do not guess. Look until it has an outline, and then you can ask what it is."*

Creatures in a Frontier game carry a colour instead of an element. Which one has the advantage over which is decided by where their two colours sit on the wheel the world is painted with, so the chart you learn is the wheel you walk through. A plain gray creature has no colour at all and is even against everything. Most creatures look like that before you know them.

![The colour wheel, with the starter game's creatures and regions placed on it; a creature with no hue sits in the centre.](../figures/fig_hues.png){#fig:hues width=75%}

## Meeting them

Creatures are met in the places a game's maker has marked as wild. Every time you walk into a tile of such a place, the game rolls once: it may give you nothing, or it may choose a kind of creature and a level from a table the maker wrote. Different places hold different tables, which is why you will want to look in more than one meadow. A meeting starts a wild battle at once, provided one of your creatures is able to fight. In the Playtest window, if none is, no battle starts, and the game says that something stirs in the grass instead. It names the creature only if the tile under you is known to the Mono stage or better, and says "an unknown shape" before that, and it speaks that line at most once every 8 seconds.

## Why an unknown creature is a gray shape

A creature is drawn as well as you know its kind, by the same rule as the ground. Each kind has its own level of knowledge:

- **Unmet.** You have never seen one. In a battle it appears as a gray shape with its name hidden behind question marks, and the game says only that something unknown appears.
- **Seen.** You have met one. It begins at 0.2 on the scale from zero to one, and each further sighting adds 0.05, up to 0.45. It is still gray, but clearing.
- **Captured.** You have held one, which is to say you have attuned your lens to it. It stands at 0.5, and has colour.
- **Mastered.** You have raised a captured kind to level 20. It stands at 1, fully revealed.

These only rise. There is a second guard, too: a creature on the map is shown at the lower of what you know of its kind and what you know of the ground it stands on, so even a mastered creature in unseen ground is a gray shape.

## What a creature is

Every creature has **4 stats**: vigor, force, guard and pace. Vigor is how much it can take, and a creature at no vigor has fainted. Force and pace give its blows their strength, guard turns them aside, and pace also decides who moves first. Each creature has a level, up to 50, and its stats grow with it. Two creatures of one kind are not quite alike: each has a small private bonus of up to 5 in each stat, fixed for life.

A creature knows up to 4 moves. Each move has a hue of its own, a power, an accuracy, and a limited number of **uses**. A move is a strike, which hurts using force, a surge, which hurts using pace, or a support move, which does no damage and instead raises or lowers a stat or mends vigor. Some strikes also bring recoil, which hurts the user in return.

## The hue chart

When a move hits, its hue is set against the hue of the creature it strikes, and the blow is multiplied by a number between 0.5 and 1.5. The wheel does the work, with no list of types to memorise. A move is strongest against a creature whose hue lies a quarter of the wheel before its own, taking the degrees in the direction they count up on the wheel of [@fig:hues]. It is weakest against one a quarter of the wheel ahead. The same hue, and the opposite hue, sit between. If either the move or the creature has no hue, there is no advantage either way. Because the wheel is a circle, no hue beats everything. In a battle the game tells you: "A strong hit!" or "A weak hit."

## Your party and the store

You carry up to 6 creatures, in an order you choose, and a store keeps 60 more. A creature you attune joins your party if there is room and goes to the store if not. The pause menu's party screen lets you move a creature up or down the order, send it to the store, or release it for good, which it asks you to confirm. The game will not let you arrange a party with nobody able to fight. Two honest notes: the party screen shows how many creatures wait in the store, but this version has no screen that brings one back; and when a creature could learn a move but already knows its full set, the battle text says so, but this version has no screen for choosing what to forget.

## Growing

A creature that wins earns experience, and when enough builds up its level rises and its vigor grows with it. Growing never weakens a creature. The vigor it can hold rises, and its present vigor rises by the same amount, so a hurt creature stays as hurt as it was and a fainted one stays fainted. A new level may teach a new move. A game's maker can also give a kind of creature a form it grows into once you know a region of its colour well enough, but nothing in play changes a creature's form yet.



```{=latex}
\newpage
```


# A Battle, Turn by Turn {#sec:battle}

*The gray shape in the sedge turns toward you at last, and the whole meadow seems to hold still. You hear your own companion take one step forward. Teasel does not move to help. "You have a lens," she says. "A lens is for looking closely. But looking closely at a thing that is afraid of you takes some patience." The reeds part. Something unknown appears.*

A battle is part of the game itself, and the same in both views. Its chance is seeded, which means a recorded battle plays out again exactly as it did. While a battle is on, the world stands still around it. You cannot walk, no script advances, and no time passes outside it. You can still press V to change how you are looking at it.

## What is on the screen

Two **plates**, one for the foe at the upper left and one for your own creature on the right, each with a name, a level and a bar of vigor. Your own plate also shows the vigor as numbers. A foe you have never met shows question marks for its name and is drawn as a gray shape. Along the bottom, on the left, is the **message box**, where the game tells you what happens one line at a time, typed out as it goes. Press confirm to finish a line at once and again to move on, or just wait and the next line comes by itself. While you are choosing, the message box instead holds a line of help describing whichever row the cursor is on. To the right of the box is the menu, which shows 4 rows at a time.

## Your five choices

The menu holds **Fight**, **Switch**, **Run**, **Attune** and **Bag**. Because only 4 rows fit, the last of them, Bag, is reached by scrolling down. A choice that cannot be made now is greyed out and the cursor skips it.

**Fight** opens a list of your creature's moves. Each row shows the move's name and, at the right edge, how many uses it has left; the help line shows its power, its accuracy and its uses. A move with no uses left is greyed. If a creature has no uses left in any move, the only move it has is the **Scramble**, a last strike that costs no use and that hurts your creature too, by 25 percent of the damage it does. It is there so that a battle can never stall, and a spent creature wants resting.

**Switch** opens your party, each row with a creature's name and, at the right edge, its vigor; the help line adds its level. You cannot switch to the creature already out, or to one that has fainted. A switch is a whole turn, and it comes before attacks, so the foe's blow lands on whoever you sent in.

**Run** tries to slip away, in a wild battle only. Faster creatures get away more easily, and every failed attempt makes the next one likelier by 15 points, so running always works in the end.

**Attune** tries to bring the foe into your lens, in a wild battle only. It is the game's way of keeping a creature, and the next section is about it.

**Bag** opens the items you can use now, each with a count at the right. An item costs the turn. The chapter on things you carry says what the items do.

## Attuning the lens

Your lens is set to the signature colour of the region you are standing in, and the game weighs three things when you try to attune it to a creature. How **worn** the creature is counts for 0.5 of the pull: a creature that has lost most of its vigor has little left to resist. How **close** the creature's colour is to the lens's counts for 0.3: it is easier to hold a creature in the colour of the place you found it. A creature with no colour sits in the middle. And how **familiar** the kind is to you counts for 0.2, a reward for having looked before you reached.

The odds never fall below 0.05 and never rise above 0.95, so no attempt is hopeless and none is certain. A failed attempt costs the turn, and the foe then acts. A success ends the battle without any experience: the creature comes with you, to the party if there is room and to the store if there is not. The first time you hold a kind, a little colour opens around you, as the chapter on waking places described.

The game never shows you the odds. What it lets you feel is a tension in the design: wearing a creature down makes it easier to attune, but strike too hard and it faints, and then you cannot attune it at all.

## The order of a turn

Each turn you choose, then the foe chooses, and both are carried out together. Switching, running, attuning and using an item come before any move. Among moves, the creature with the higher pace goes first, and an exact tie is settled by a seeded draw. A creature that faints before its turn does not act. A move can miss, and a missed move still spends a use. Moves that raise or lower a stat change a **stage** that runs from minus 6 to plus 6 and resets when a creature leaves the field; the text says "rose", "fell" or "sharply".

## When a creature faints

A fainted creature stays at no vigor. If you have another that can fight, the screen shows **Next**, a list of your party, and you must pick one. It cannot be put off. If the foe loses a creature, you earn experience, shared evenly among your creatures that have faced it and can still fight, and the text tells you of any level reached or move learned.

The battle ends when one side has nobody left, or when you run or attune successfully. The last line stays on the screen, and then the game says the battle is over. Press confirm to leave. The creatures that survive go back to your party, every creature you faced is now at least **seen**, and a creature you held is yours.

## Opponents

A wild creature picks at random among what it may do. People play at one of 3 grades of skill: a novice picks at random, a steady opponent usually attacks and favours the hue chart, and a keen one weighs how much damage each move should do and will switch out of a matchup it is losing. No opponent uses an item, runs, or attunes a lens.



```{=latex}
\newpage
```


# People on the Road {#sec:people}

*The drover stands very still at the crossing, facing down the lane, her crook planted like a flag. You are three steps along that lane when she says, without turning her head, "You will do." Her dog-shaped creature, ember-coloured, rises from the verge. You lose, and it is not close. The next thing you know there is a low fire, a smell of boiled barley, and Teasel's face over a bowl. "Hearth at Oldcairn," she says. "You are whole. So is everything you carry. The road will still be there."*

The world is not empty. Signs say things, people talk, and some people will not let you pass without a contest. All of it works through one small action.

## Facing, and the interact key

You act on what you are facing. Press **F** (the interact key) to read a sign, talk to a person, take an item from the ground, open a door, or look at what is there. The game looks along the way you face for the nearest thing within 1.5 tiles, and that is the thing you act on. A wall or a person standing between you and something behind them hides it. The reticle in the first-person view and the prompt always point at the same thing the key will act on, so you can trust them.

The prompt names the key and the action: "F  Read" for a sign, "Talk" for a person, "Take" for an item, "Open" for a door, "Look" for a creature or a beacon, and "Use" for anything the game's maker invented a kind for. On a gamepad the same action is the bottom button, and on a touch screen it is **OK**.

When someone speaks, a dialogue box appears over the picture and types its words out one page at a time, with the speaker's name before them. Press confirm, which is **Enter**, **Space** or **E**, to finish a page and again to move on. While a person or a sign is speaking, the world waits for you.

## Challengers

A **challenger** is a person who battles on sight. A challenger notices you when you step onto a tile in a straight line along the way they are facing, near enough for them to see, with nothing solid between you. This is why the top-down view is such a good place to plan: it shows you the line. Once you are noticed, you stop where you are, the challenger speaks, and a battle begins with their whole party in the order they set.

Battles with challengers are the same as the battles in the grass, with three differences. You cannot run, and you cannot attune the lens, so those rows are greyed. The foe's creatures are replaced for them automatically as they fall, so you never have to wait for their choice. And you earn experience for every one of their creatures that you fell.

Win, and the challenger says their piece, and never challenges you again. Lose, and they stay ready, which is to say that they will notice you again next time you cross their line, and you have a chance to come back stronger.

## Losing, and the hearth

The game remembers one **rest point**: a map and a tile. A new game's rest point is the tile where you began. When a game's maker gives you a place to rest, a hearth, a bed, a bench by a lamp, using it heals every creature in your party to full vigor and full uses of every move, and makes where you are the new rest point. Creatures in the store are not carried and so are not healed.

When you lose a battle, the same thing happens by itself. Your party is healed in the same way, you are put back at the rest point, even if that is on another map, and a line of text says so: "You come to at the last place you rested. Your party is whole again."

Nothing else is taken from you. Your flags, your items, how well you know the ground, which creatures you have attuned and what you have learned of the kinds you met all stay as they were. Losing costs you the walk back and the fight, not the game, and that is on purpose. You can be reckless in this world without fear of ruining it. A battle can also never begin if none of your creatures is able to fight, so you cannot be stranded without anyone to send in.



```{=latex}
\newpage
```


# Things You Carry and Tasks You Take Up {#sec:carry}

*At the foot of the Lantern Stair, Teasel presses two things into your hands. The first is a flask of reed water, cool through the wicker. The second is a sliver of lamp glass, thin as a leaf. "That one makes a frightened creature settle," she says, "if you hold it up first. And there is a thing the Stair wants, which is its light back. I will not tell you how. You will know it when you are standing in it."*

You carry what you have been given or found. The bag holds it, and it does not hold much besides. There are 4 kinds of item, and what each one is for is fixed by its kind, however a game's maker names it.

## The kinds of item

- **Tonic.** Restores a set amount of vigor to a creature, never past its fullest. It works in battle and out of it, but not on a creature that has fainted or is already at full.
- **Whetstone.** Raises one stat of the creature in play by a few steps for the rest of the battle. It works only in battle, and the creature is unchanged afterwards, because the steps reset when a creature leaves the field.
- **Lens filter.** Improves the odds of your next attempt to attune a creature. Several filters add up, to at most 50 points, and the next attempt spends the whole bonus whether it succeeds or not. A filter is for planning: spend a turn now to win the attempt later. It cannot be used against a person's creature.
- **Key.** Has no use of its own. A key is a thing the story looks for, like a lamp that a keeper expects you to be carrying. The Bag shows it as something that cannot be used here, and a battle's bag leaves it out.

## Using what you carry

Outside a battle, open the pause menu with **Tab** or **P** and choose **Bag**. It lists everything you hold with a count, and the help line describes each item. Choose one, and, if it can be used here, you are shown your party, one row each, and you choose whom to use it on. If it cannot be used, the page says so. A tonic that will not work, on a fainted creature or a full one, tells you why in a notice and keeps the item.

In a battle, the **Bag** row of the battle menu lists only what a battle could use, each with its count at the right. An item that cannot be used right now is greyed out and the help line says why. Using an item costs your turn, and the foe acts after it.

Where do items come from? They are found lying about, to be looked at and taken, or they are handed to you by people, and a game's maker decides which. Remember that the pause menu belongs to the Playtest window; the chapter on reading the screen says what a game exported on its own page has.

## Tasks

A **task** is a thing a region asks of you, such as lighting a basin or returning something to someone. Each task has a condition that the game watches for, and the moment it holds, the task is done, once. Doing it may make someone say something, hand you an item, or fill a whole region with colour.

This book can only promise what this version does. There is no list of tasks on any screen: a task is complete when its condition is met, silently, and you find out by what it changes. It might be a line of speech, a pulse of light across the ground, or a region that has been gray all along suddenly becoming a place with colour. That is the game's own way of telling you, and a good one: in a game that rewards its tasks with colour, finishing one is one of the ways to full colour.

The colour a task gives fills the one region its deed names, and no other. That is why a finished region can look so different from the one beside it, and why it is worth finishing one before you go on.



```{=latex}
\newpage
```


# Reading the Screen {#sec:screen}

*Teasel hands you the lens and shows you how to hold it: brass ring, glass disc, a small warm core. "It is not a weapon," she says, "and you will not fire it. Look through it." You raise it, and the edges of the world fill in with a gray frame, with a strip of letters along the top and a tiny square of country at the corner, and a name at the bottom with a bar beside it that is mostly dark. "That is how much of this place is yours," she says. "Not much yet."*

A Frontier game shows you very little on top of the world, and what it does show follows the same rule as everything else. The words and marks of the display are drawn through the reveal, so in ground you do not know they are sparse and gray, and in ground you know well they are full colour.

## From above

The top-down view has almost nothing laid over it. When you face something you can act on, a short prompt appears at the bottom of the picture: the interact key, then the action, "F  Read" for a sign, "F  Talk" for a person. If you have rebound the interact key, the prompt still prints the default, F, so go by the key you chose. Everything else is the world.

## On the ground: the heads-up display

The first-person view adds a small display, all of it around the edges so that the middle stays clear:

- **The lens.** In the lower right you hold the lantern-lens: a brass ring around a glass disc. It is a tool for looking closer, for attuning creatures and for lighting beacons, and it is not a weapon.
- **The reticle.** A mark in the middle of the picture shows what you are pointing at. When it rests on something you can act on, the prompt appears just under it.
- **The compass.** A strip along the top shows the direction you are facing, with the letters N, E, S and W at the points of the compass and ticks between them.
- **The corner map.** In the upper left is a small map of the ground around you with north at the top. Tiles you do not know are a gray stipple, and known ones take their region's colour. You are a bright block with a pointer on the side you face.
- **The region and its bar.** At the lower left, the name of the region you are standing in. Beside it a bar divides that region's tiles by stage, with Unseen at the left end and Metallic at the right, and a percentage at its end says how much of the region has reached Mono or better. When the percentage is large and the bar is mostly to the right, the region is yours.

## The window around the game

In the Playtest window a panel to the right of the picture, headed "Reveal here", marks which of the 5 stages the tile under you is in and gives readings of its exploration, detail, mist, colour and sheen, and a small picture of the whole map. It is a maker's instrument, but it shows what the game thinks of each step you take.

## The pause menu

Press **Tab** or **P** to open the pause menu. On a gamepad it is **Start**, and on a touch screen the **Menu** button. It stops the world while it is open, and it does not open during a battle. It lists 6 places and one way out ([@tbl:pause]).

: The pause menu's entries and what each does in this version. {#tbl:pause}

| Entry | What it does |
|---|---|
| Party | The creatures you carry, one row each with its level, a swatch of its hue and a bar of its vigor. Choose one to see its stats and moves, and to move it up or down, send it to the store, or release it. |
| Bag | What you hold, with counts. Choose an item to read about it and, if it can be used here, to use it on a creature of your party. |
| Index | Every kind of creature, in order. A kind you have not met is question marks. A kind you have seen shows how well it is known, a kind you hold shows its hue and base stats, and a mastered kind also shows the moves it starts with. |
| World map | Opens a note saying that the world map is not built yet. |
| Save | Opens a note saying that saving from the menu is not built yet; the chapter on saving says what happens instead. |
| Settings | Opens a note saying that the settings screen is not built yet; settings live in a drawer of the studio window. |
| Resume | Back to the game. |

Inside the menu, the arrow keys or **W**, **A**, **S** and **D** move the cursor, **Enter**, **Space** or **E** choose, and **Escape**, **Backspace**, **Tab** or **P** go back one screen. Going back from the first screen closes the menu. A greyed row cannot be chosen, and the cursor skips it. In the party screen the bar is green while a creature is healthy, amber when it is low, and red when it is nearly gone.

## Which of this you have

The studio's Playtest window has everything described in this book. A game exported as a page of its own is deliberately smaller ([@tbl:where]).

: What the studio's Playtest window has, and what an exported game's page has in this version. {#tbl:where}

| Feature | The Playtest window | An exported game's page |
|---|---|---|
| Both views, and V to switch | yes | yes |
| Keyboard, gamepad and mouse look | yes | yes |
| Touch controls | yes | no |
| Dialogue and battles | yes | yes |
| The pulse where a place changes stage | yes | yes |
| The prompt and the heads-up display | yes | no |
| The pause menu: party, bag, index | yes | no |
| Saved games | yes, as an autosave | no |
| Sound | yes | no |
| The settings drawer: keys, comfort, stage marks, volume | yes | no |
| Game language | in the drawer, when the game has more than one | from the page address, as `?lang=` followed by a code |
| Reduced motion | the drawer, starting from the system's choice | the system's choice |



```{=latex}
\newpage
```


# Controls {#sec:controls}

*Teasel keeps a card pinned inside the door of the lamp-hut, and she unpins it for you. It is soft with handling. On one side, a hand with its fingers marked for walking; on the other, a hand with a thumb on a glass. "Every traveller learns it in an afternoon," she says. "It is not many things. It is the same few things in three languages: hand, hand and thumb."*

There are three ways to play: a keyboard (with a mouse, if you like), a gamepad, and a touch screen. You can use them at the same time, and the game adds them together, so a hand on the keyboard and a thumb on the screen do not fight. This chapter is the whole list ([@tbl:controls]).

: The controls on keyboard, gamepad and touch. {#tbl:controls}

| To do this | Keyboard and mouse | Gamepad | Touch |
|---|---|---|---|
| Walk from above | W, A, S, D or the arrow keys | left stick or d-pad | drag on the left half of the picture |
| Walk on the ground | W and S or Up and Down to go forward and back; A and D to sidestep | left stick or d-pad | drag on the left half |
| Turn on the ground | Left and Right arrows, or Q and E | right stick, sideways | drag on the right half |
| Look with the mouse | click the picture, then move the mouse; Escape gives it back | the right stick, as above | the right half, as above |
| Sprint | Shift, either one | press the left stick, or the left bumper | on the ground, push the left pad to its edge |
| Switch view | V | the top button of the four on the right | the Switch view button |
| Interact: read, talk, take, open, look | F | the bottom button of the four | OK |
| Open the pause menu | Tab or P | Start | Menu |
| Move in a menu, a battle or a list | W, A, S, D or the arrow keys | d-pad or left stick | the left pad, or the same drag |
| Confirm, and turn the page of a dialogue box | Enter, Space or E | the bottom button | OK |
| Go back, or close the pause menu | Escape, Backspace, Tab or P | the right button | Back |

## A few things the table does not say

**One key, two jobs.** On the ground, **E** turns you to the right. In a box, a menu or a battle it confirms. **Tab** and **P** open the pause menu and, once it is open, take you back a step.

**Held directions repeat.** Hold a direction in a menu or a battle and the cursor repeats after a short wait.

**The touch controls appear when you touch.** They stay out of the way until the first touch, so someone with a keyboard never meets them. The left pad floats, centred wherever your thumb lands, and the right half of the picture looks, on the ground only.

**Rebinding.** The keyboard's movement and interact keys can be changed in the settings drawer, described in the chapter on playing comfortably. V and Escape cannot be bound, the gamepad and touch controls cannot be changed, and the keys for menus and battles are fixed. The prompt prints F whatever you bind.



```{=latex}
\newpage
```


# Playing Comfortably {#sec:comfort}

*The ferryman, Ambrose, has crossed the sound so many times that he has stopped noticing the sway, but the new passengers have not. Teasel walks the deck with a paper bag of crystallised ginger. She presses a piece into the hand of the green-faced traveller by the rail. "Look at the horizon, not the water," she says, and to the quiet woman by the winch, who cannot tell the red buoys from the green: "Notch the posts. A pattern for every stage of the shore. You will not need the colour." Nobody is made to do without anything.*

A game that is about looking should be easy to look at, and the settings that keep it comfortable belong to you, not to the game's maker. This chapter covers them. They live in the studio window, in a drawer that opens from the **Settings** button at the right of the header, and **Close** or Escape shuts it. It opens by itself at the start if there is a note for you to read about your stored settings.

Nothing in this chapter changes the game itself. A comfort choice changes what is drawn or shown and never the state of the game, a save, or a replay. The single exception is turn speed, which scales how fast you turn before the game moves you.

## Keys

Two lists, **Top-down keys** and **First person keys**, show every action with its keys. Click an action's button, which then reads **Press a key (Esc to cancel)**, and press the key you want. It replaces all of that action's keys. If another action in the same view uses the key, it is taken from that action and a line at the top says so, unless that would leave the other action with none, in which case nothing changes. **Restore default keys** puts everything back. V and Escape cannot be bound.

## First-person comfort

These apply to the ground view only.

- **Field of view.** How wide the view is, from 50 to 100 degrees. The default gives the game's original picture exactly, so change it only if the view makes you uneasy.
- **Turn speed.** A multiplier on how fast the keys, a pad and the mouse turn you, from 0.25 to 2 times your usual speed.
- **Head bob while walking.** Off by default. Turned on, the horizon lifts and falls a very little with each step.
- **Fixed horizon (no bob).** Keeps the horizon still. It wins over head bob, and it starts on if your system asks for reduced motion.

## Comfort, accessibility and sound

- **Reduce motion.** Starts from your system's setting. The mist keeps its shape but stops drifting, the move between views becomes a short cross-fade instead of a tilt, and the pulse that marks a place changing stage becomes a gentle change of brightness. It also stills the studio page's own animations.
- **High contrast.** Starts from your system's setting. It thins the mist to 0.45 of its usual strength at every stage, in both views.
- **Stage marks.** Off by default. It lays a pattern over every tile, and every wall face, that differs by stage (Unseen stays bare), so you can read how well a place is known without telling hues apart. [@fig:stages] in the chapter on waking places shows the stages; the marks are an extra layer over the same picture.
- **Master volume and mute.** The volume of the game's sound, from silence to full, and a switch to silence it. Sound starts at your first key press, click or touch, because a browser allows nothing sooner. In the fog the music is muffled and thin; as a place wakes, it opens out and gains voices, and in the metallic stage a high shimmer is added.

## Language

A **Game language** list appears only when the game offers more than one language, and names each in its own words. Choosing one redraws all the game's text at once. Two kinds of words are translated: those that belong to the game, its people, creatures, places and speech, come from the game's own tables, while the engine's own words, such as the pause menu, the party and index pages and the verbs of the prompt, are written in English and Spanish, and show in English in any other language. Nothing in the simulation depends on the language, so a battle or a save is the same in every one. The studio's own workshops and this drawer are in English only.

An exported game has no drawer and chooses its language when it starts: first from its page address, which can end in `?lang=` and a code, then from a choice remembered earlier, then from your browser's preferred languages in order, and last the game's default.

## Where your choices are kept

Your choices are stored in your browser, for that browser and that address. The first time, reduced motion and high contrast follow your system and everything else takes its default. If the browser cannot store anything, or what it stored is unreadable, the drawer shows a note, uses the defaults, and opens at the start so you see it. An exported game has none of these settings, as the table in the chapter on reading the screen shows, and the pause menu's Settings entry only opens a note.



```{=latex}
\newpage
```


# Saving and Coming Back {#sec:saving}

*You do not remember deciding to stop. You only remember the lamp-hut at dusk, and Teasel setting the kettle down, and a long breath of woodsmoke. The next thing you know it is morning and the hut is the same, except that the lantern in the window is the colour it was when you left it. Your lens is in your hand. Teasel does not ask where you have been. "Back, then," she says, and holds the door.*

A Frontier game has no save button that you have to remember to press. In the studio's Playtest window it saves itself, and picks up where you left off.

## What the game saves

While the Playtest is showing, the game saves every 30 seconds of play, and also whenever the page is hidden or closed, or the game is about to be replaced by an edit. The save goes into a slot called **auto**. A save holds everything about your game: where you are, which way you face, which view you are in, how well you know every tile, which beacons are lit, your party and your store, what you have attuned, what you carry, the story's flags, the tasks you have done, your rest point, and a battle if one is under way.

## Coming back

When you open the same game again in the same browser, it resumes from its autosave. There is nothing to choose and nothing to press. If the save cannot be used, because the game has changed too much underneath it, the window tells you so in its notice line, keeps the save until the next autosave replaces it, and starts a fresh game.

Saves are kept in your browser's own storage, one set for each game, so they survive a reload and a closed tab. They do not travel to another browser or another machine, and clearing a browser's site data clears them.

## What is not there yet

The pause menu has a **Save** entry, but it is a note saying that menu saving is not built yet. There is no on-screen list of saves. A maker or a curious player can reach the autosave and the other slots, which are named by numbers, from the browser's console, to save, load, list, export and import them, but that is a tool for testing and not part of playing.

A game exported as a page of its own has no saved games at all in this version, and closing it loses the walk. That is the plainest difference between the two, and it is the first thing to check if you are handing a game to someone else.

## Losing is not the same as starting over

It helps to keep two different ideas apart. **Saving** keeps your game between sessions. **Resting** is something that happens inside the game, at a place a maker has made, and it heals your party and moves your rest point. If you lose a battle, you wake at your last rest and everything you have learned and earned is still yours, as the chapter on people on the road said. Neither of these is the other.



```{=latex}
\newpage
```


# Making Your Own Frontier {#sec:makers}

*Teasel puts a stub of charcoal in your hand and turns you to face the wall of the lamp-hut. It is covered, floor to rafters, with the pencilled outlines of places: the Stair, the sound, the sedge, the crossing where the drover waits. Some are fine and some are crooked. At the edge, one patch of plaster is still bare. "Everyone who has walked far enough ends up here," she says. "The map has your handwriting in it by now. Draw the next piece."*

If you have played this far, you already know most of what a maker needs to know, because a Frontier game is the same four ideas every time, in different clothes: one world seen two ways, a rule for how a place looks as it becomes known, creatures whose colours are their rules, and a story made of simple conditions and deeds. This chapter is the studio in two pages. The full book for makers is the creator's handbook in the repository's `docs/handbook/` folder, with 13 pages, and this chapter points you to it.

## Page one: what a game is made of

A game is plain data. A folder holds a project file and the files it names: the maps, the string tables for each language, and the art. There is no code to write. The maps say where the tiles, walls, regions, wild places and people are; the project file says which creatures, moves and items exist, what the wild places hold, what the story's tasks and events are, and which creature you start with. Because it is data, a game can be changed in a text editor, in the studio or from the command line, and all three change the same files. The studio checks a project and lists every problem it finds, rather than starting a half-broken game.

Everything in a game has to be the maker's own. The repository's checks fail for any art that has no record of where it came from, and it keeps no names, characters, pictures, music or text from anyone else's game.

## Page two: the studio

The studio is a web page. You start it with one command from the repository's root, and open the address it prints. It wants Node 24 or newer and a single run of `npm ci`.

```bash
node tools/serve.mjs
```

It is a set of **9 workshops** around a live game, with 8 working and 1 planned ([@tbl:workshops]).

: The workshops of the studio. {#tbl:workshops}

| Workshop | What it is for |
|---|---|
| Playtest | Play the open game in either view, with tools for testing it, autosaves and recordings. It is the window this book has been describing. |
| Maps | Paint tiles, walls, regions and wild places; make new maps; choose where the player starts. |
| Regions and reveal | Name and colour regions, choose the order their colours arrive in, tint the mist, and tune the curves from the chapter on waking places. |
| Creatures | The kinds of creature: hue, stats and starting moves. |
| Moves | Moves, their effects and the hue chart. |
| Dialogue and events | Flags, tasks, events, and what people and signs say. |
| Encounters | What lives in each wild place, with odds, and a walk to test them. |
| Art | Draw tile art, assign it to the kinds of ground, and check it across the stages. |
| Export | Planned. For now, a game is exported from the command line. |

The one thing every maker learns is **designing for the reveal**. Art has to read in gray, in one colour and in full colour, because a player will see it in all three. Neighbouring regions need hues that stay apart even for someone who cannot tell colours apart easily, and the studio warns you when they do not. And deeds have to be paced so that colour stays a reward: a game in which everything is full colour from the first minute has thrown away its one big idea. The creator's handbook has a page on this, and it is the page to read before you draw anything.

## Your first game

The tutorial in the creator's handbook walks you from a blank project to a small game with one route, a few creatures and a beacon, and then exports it. After that a game can grow in any direction: more maps joined together, a resting place, tasks, people who battle on sight, a second language.

When you export a game, remember what the chapter on reading the screen said: the page is smaller than the Playtest, and has no pause menu, saves, sound or settings in this version. Say so to the people you hand it to.

If you want to know why the code has layers, why the rules are data and why the reveal is a single function, that is the other manuscript in this repository, the technical paper on the architecture. It is the companion to this book, which is the one for the person holding the controls.



```{=latex}
\newpage
```


# Glossary {#sec:glossary}

**Achromatic.** Having no hue. A creature or move with no colour gains and loses nothing by the hue chart.

**Attune.** To bring a wild creature into your lens in a battle, so that it comes with you.

**Attunement.** How much of a region you know: the share of its tiles at Mono or later, shown as the percentage beside its name, with a bar of the stages.

**Beacon.** A special tile that lights the first time you stand on it and raises the ground around it for as long as you stay.

**Challenger.** A person who battles on sight, along the line they are facing.

**Deed.** Something you did that the game counts as knowing a place: standing on a beacon, attuning a kind of creature for the first time, or finishing a region's task.

**Exploration.** The number from zero to one that the game keeps for each tile. It only rises.

**Faint.** To be at no vigor. A fainted creature cannot act.

**Force, guard, pace, vigor.** A creature's 4 stats. Force gives a strike its power, guard turns a blow aside, pace decides who moves first and powers a surge, and vigor is how much it can take.

**Hue.** A colour as a place on the wheel, in degrees. The **hue chart** is that wheel used as the rule for strong and weak hits.

**Index.** The list of every kind of creature, gray until met.

**Lens.** The lantern-lens you carry, for looking closely, attuning creatures and lighting beacons.

**Mist.** The veil over places you do not know well.

**Party and store.** The creatures you carry, in an order you choose, and the place where more wait when the party is full.

**Prompt.** The short line that names the key and the action for what you are facing.

**Pulse.** The short ring or band of light that spreads from a place when it reaches a new stage.

**Quirk.** A creature's small private bonus to a stat, fixed for life.

**Region.** A named part of a map with its own signature colour.

**Rest point.** Where you come back to after losing a battle: the last place you rested or, at first, where you began.

**Reveal.** The one rule that turns how well a place is known into how it looks and sounds.

**Scramble.** The last-resort strike of a creature with no uses left in any move.

**Sight.** Looking. It raises the ground around you up to the Mono stage and no further.

**Stage.** One of the 5 named degrees of knowing a place: **Unseen** (coarse, misted, gray), **Sketch** (sharper, nearly gray), **Mono** (full detail and one colour), **Spectrum** (the other colours open) and **Metallic** (full colour with a moving sheen).

**Stage marks.** An optional pattern, different for each stage, that lets you read how well a place is known without colour.

**Task.** Something a region asks of you, done once when its condition is met.

**Tile.** One square of the world, the unit that knowledge is kept for.

**Uses.** How many times a move can be used before rest restores it.



```{=latex}
\newpage
```


# References {#sec:references}
