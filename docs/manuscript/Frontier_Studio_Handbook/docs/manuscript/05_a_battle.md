# A Battle, Turn by Turn {#sec:battle}

![The reeds part. Notice the companion stepping forward and the gray shape that has turned toward you.](../../output/figures/fig_hb_vignette_meadow.png){#fig:hb_vignette_meadow width=100%}

*The gray shape in the sedge turns toward you at last, and the whole meadow seems to hold still. You hear your own companion take one step forward. Teasel does not move to help. "You have a lens," she says. "A lens is for looking closely. But looking closely at a thing that is afraid of you takes some patience." The reeds part. Something unknown appears.*

A battle is part of the game itself, and the same in all three views. While a battle is on, the world stands still around it. You cannot walk, no script advances, and no time passes outside it. You can still press V, or `1`, `2` or `3`, to change how you are looking at it: a flat screen from above, and staged in the world in front of you, seen from the chase camera or from your own eyes. When a wall stands close ahead, the staged picture turns a little, as little as it can, to the nearest way with room for both creatures to stand, with open ground between them and neither hidden behind the message box. It turns the picture only; you are still facing the way you were when the battle ends.

## What is on the screen

Two **plates**, one for the foe at the upper left and one for your own creature on the right, each with a name, a level and a bar of vigor. Your own plate also shows the vigor as numbers. A foe you have never met shows question marks for its name and is drawn as a gray shape. Along the bottom, on the left, is the **message box**, where the game tells you what happens one line at a time, typed out as it goes. Press confirm to finish a line at once and again to move on, or just wait. While you are choosing, the box holds a line of help for whichever row the cursor is on. To the right of the box is the menu, which shows {{MENU_ROWS}} rows at a time, and so all of your choices at once.

Every part of the screen in [@fig:hb_battle_turn] is drawn by the game itself.

![The real battle screen, numbered. Notice the two plates, the message box that helps with whichever row is under the cursor, and the menu that shows all its rows at once.](../../output/figures/fig_hb_battle_turn.png){#fig:hb_battle_turn width=100%}

## Your five choices

The menu holds **Fight**, **Switch**, **Run**, **Attune** and **Bag**, all in view without scrolling. A choice that cannot be made now is grayed out and the cursor skips it. A list opened from a choice can be longer than the menu is tall, a full party or a heavy bag, and that list scrolls as you move down it.

**Fight** opens a list of your creature's moves. Each row shows the move's name and, at the right edge, how many uses it has left; the help line shows its power, its accuracy and its uses. A move with no uses left is greyed. If a creature has no uses left in any move, the only move it has is the **Scramble**, a last strike that costs no use and that hurts your creature too, by {{SCRAMBLE_RECOIL}} percent of the damage it does. It is there so that a battle can never stall, and a spent creature wants resting.

**Switch** opens your party, each row with a creature's name and, at the right edge, its vigor; the help line adds its level. You cannot switch to the creature already out, or to one that has fainted. A switch is a whole turn, and it comes before attacks, so the foe's blow lands on whoever you sent in.

**Run** tries to slip away, in a wild battle only. Faster creatures get away more easily, and every failed attempt makes the next one likelier by {{RUN_BONUS}} points, so running always works in the end.

**Attune** tries to bring the foe into your lens, in a wild battle only. It is the game's way of keeping a creature, and the next section is about it.

**Bag** opens the items you can use now, each with a count at the right. An item costs the turn. The chapter on things you carry says what the items do.

The five choices fit on one page of cards in [@fig:hb_five_choices].

![The five things you can do in a battle. Notice which two belong to the wild only, and which two cost the turn.](../../output/figures/fig_hb_five_choices.png){#fig:hb_five_choices width=100%}

## Attuning the lens

Your lens is set to the signature colour of the region you are standing in, and the game weighs three things when you try to attune it to a creature. How **worn** the creature is counts for {{WEAKNESS_WEIGHT}} of the pull: a creature that has lost most of its vigor has little left to resist. How **close** the creature's colour is to the lens's counts for {{ACCORD_WEIGHT}}: it is easier to hold a creature in the colour of the place you found it. A creature with no colour sits in the middle. And how **familiar** the kind is to you counts for {{FAMILIARITY_WEIGHT}}, a reward for having looked before you reached.

The odds never fall below {{CAPTURE_FLOOR}} and never rise above {{CAPTURE_CEILING}}, so no attempt is hopeless and none is certain. A failed attempt costs the turn, and the foe then acts. A success ends the battle without any experience: the creature comes with you, to the party if there is room and to the store if there is not. The first time you hold a kind, a little colour opens around you, as the chapter on waking places described.

The game never shows you the odds. What it lets you feel is a tension in the design: wearing a creature down makes it easier to attune, but strike too hard and it faints, and then you cannot attune it at all.

## The order of a turn

Each turn you choose, then the foe chooses, and both are carried out together. Switching, running, attuning and using an item come before any move. Among moves, the creature with the higher pace goes first, and an exact tie is settled by a seeded draw. A creature that faints before its turn does not act. A move can miss, and a missed move still spends a use. Moves that raise or lower a stat change a **stage** that runs from minus {{MAX_BATTLE_STAGE}} to plus {{MAX_BATTLE_STAGE}} and resets when a creature leaves the field; the text says "rose", "fell" or "sharply".

## When a creature faints

A fainted creature stays at no vigor. If you have another that can fight, the screen shows **Next**, a list of your party, and you must pick one. It cannot be put off. If the foe loses a creature, you earn experience, shared evenly among your creatures that have faced it and can still fight, and the text tells you of any level reached or move learned.

The battle ends when one side has nobody left, or when you run or attune successfully. Press confirm to leave. The creatures that survive go back to your party, every creature you faced is now at least **seen**, and a creature you held is yours. If a level won in the battle has made a creature ready to change form, the change comes as you leave, as the chapter on creatures described.

## Opponents

A wild creature picks at random among what it may do. People play at one of {{SKILL_COUNT}} grades of skill: a novice picks at random, a steady opponent usually attacks and favours the hue chart, and a keen one weighs how much damage each move should do and will switch out of a matchup it is losing. No opponent uses an item, runs, or attunes a lens.

Not every battle is a meeting in the grass. Some are started by people who have been watching the road, and the next chapter is about them.
