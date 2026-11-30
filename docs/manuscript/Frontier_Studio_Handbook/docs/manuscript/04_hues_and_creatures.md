# Creatures of the Hue Wheel {#sec:creatures}

![Something low and gray in the sedge. Notice that it has an outline and a pair of eyes but no colour yet, while the creature at the traveller's heel is bright.](../../output/figures/fig_hb_vignette_sedge.png){#fig:hb_vignette_sedge width=100%}

*Past the last fence post the sedge comes up to your knees, and something in it moves against the wind. You stop, and the small creature that came with you goes still at your heel. A shape lifts its head above the reeds: a low, round, gray thing the colour of wet slate, with no face you can read. It does not look at you. It does not look like anything you have a name for. Teasel, behind you, speaks quietly. "Do not guess. Look until it has an outline, and then you can ask what it is."*

Creatures in a Frontier game carry a colour instead of an element. Which one has the advantage over which is decided by where their two colours sit on the wheel the world is painted with, so the chart you learn is the wheel you walk through. A plain gray creature has no colour at all and is even against everything. Most creatures look like that before you know them.

![The colour wheel, with the starter game's creatures on the ring at their hues, in degrees, and its regions as ticks on the inside; a creature with no hue sits in the centre. Notice that the creatures are spread all the way round the wheel, and that the gray one stands in the middle, on no side of anything.](../../output/figures/fig_hues.png){#fig:hues width=75%}

## Meeting them

Creatures are met in the places a game's maker has marked as wild. Every time you walk into a tile of such a place, the game rolls once: it may give you nothing, or it may choose a kind of creature and a level from a table the maker wrote. Different places hold different tables, which is why you will want to look in more than one meadow. A meeting starts a wild battle at once, provided one of your creatures is able to fight. If none is, no battle starts. In the Playtest window the game says that something stirs in the grass instead; it names the creature only if the tile under you is known to the Mono stage or better, and says "an unknown shape" before that, and it speaks that line at most once every {{STIR_SECONDS}} seconds. A game played from a link says nothing, and the grass is quiet.

## Why an unknown creature is a gray shape

A creature is drawn as well as you know its kind, by the same rule as the ground. Each kind has its own level of knowledge:

- **Unmet.** You have never seen one. In a battle it appears as a gray shape with its name hidden behind question marks, and the game says only that something unknown appears.
- **Seen.** You have met one. It begins at {{SEEN_VALUE}} on the scale from zero to one, and each further sighting adds {{SEEN_STEP}}, up to {{SEEN_CEILING}}. It is still gray, but clearing.
- **Captured.** You have held one, which is to say you have attuned your lens to it. It stands at {{CAPTURED_VALUE}}, and has colour.
- **Mastered.** You have raised a captured kind to level {{MASTERY_LEVEL}}. It stands at {{MASTERED_VALUE}}, fully revealed.

These only rise. There is a second guard, too: a creature on the map is shown at the lower of what you know of its kind and what you know of the ground it stands on, so even a mastered creature in unseen ground is a gray shape.

One creature, shown at each level in turn, makes the ramp plain in [@fig:hb_unknown_creature].

![One creature at each level of knowing. Notice how the gray blocks sharpen and then take their colour, and how the ramp underneath marks the same five places on the way from nothing to everything.](../../output/figures/fig_hb_unknown_creature.png){#fig:hb_unknown_creature width=100%}

## What a creature is

Every creature has **{{STAT_COUNT}} stats**: vigor, force, guard and pace. Vigor is how much it can take, and a creature at no vigor has fainted. Force and pace give its blows their strength, guard turns them aside, and pace also decides who moves first. Each creature has a level, up to {{MAX_LEVEL}}, and its stats grow with it. Two creatures of one kind are not quite alike: each has a small private bonus of up to {{MAX_QUIRK}} in each stat, fixed for life.

A creature knows up to {{MAX_KNOWN_MOVES}} moves. Each kind may have a picture of its own, a front that a foe shows you and a back that your own creature shows, drawn by the game's maker; a kind without one is drawn as a shape the game grows from its name. Each move has a hue of its own, a power, an accuracy, and a limited number of **uses**. A move is a strike, which hurts using force, a surge, which hurts using pace, or a support move, which does no damage and instead raises or lowers a stat or mends vigor. Some strikes also bring recoil, which hurts the user in return.

## The hue chart

When a move hits, its hue is set against the hue of the creature it strikes, and the blow is multiplied by a number between {{EFFECTIVENESS_MIN}} and {{EFFECTIVENESS_MAX}}. The wheel does the work, with no list of types to memorise. A move is strongest against a creature whose hue lies a quarter of the wheel before its own, taking the degrees in the direction they count up on the wheel of [@fig:hues]. It is weakest against one a quarter of the wheel ahead. The same hue, and the opposite hue, sit between. If either the move or the creature has no hue, there is no advantage either way. Because the wheel is a circle, no hue beats everything. In a battle the game tells you: "A strong hit!" or "A weak hit."

Drawn as a ring of friends, the chart looks like [@fig:hb_hue_wheel_friends]: each arrow points at the creature that the one it leaves hits hardest.

![The wheel as a ring of creatures. Notice that each arrow points a quarter of the wheel back, that the arrows form two squares, and that the gray creature in the middle is on no side of anything.](../../output/figures/fig_hb_hue_wheel_friends.png){#fig:hb_hue_wheel_friends width=100%}

## Your party and the store

You carry up to {{PARTY_SIZE}} creatures, in an order you choose, and a store keeps {{STORAGE_SIZE}} more. A creature you attune joins your party if there is room and goes to the store if not. The pause menu's party screen lets you move a creature up or down the order, send it to the store, or release it for good, which it asks you to confirm. The **Storage** page of the same menu is the other half: it lists the creatures in the store, brings any one of them back into the party when there is room, and leaves a member of the party there. The game will not let you arrange a party with nobody able to fight, and it will not let a party grow past what the game allows.

## Growing

A creature that wins earns experience, and when enough builds up its level rises and its vigor grows with it. Growing never weakens a creature. The vigor it can hold rises, and its present vigor rises by the same amount, so a hurt creature stays as hurt as it was and a fainted one stays fainted. A new level may teach a new move. If the creature already knows its full set, the move is not lost and nothing is forgotten behind your back. It waits as an offer, and the battle text says so. Later, on the party screen, the creature's row is marked, and choosing it asks which known move to forget for the new one, or lets you skip the offer and keep all four. The offers wait as long as you like, oldest first.

## Changing form

Some kinds of creature have a form they grow into, and it is not won in a fight. It is earned by looking. A creature changes when two things are true. It has reached the level its next form asks for, if the form asks for one. And you have grown attuned to a region of its own colour: enough of that region's ground has reached the stage the form asks for, from Sketch to Metallic, as the chapter on waking places described. A region counts as of a creature's colour when the two hues lie within {{HUE_REACH}} degrees of each other on the wheel, and a creature with no hue never changes, because there is no colour of its own to come to know.

So a creature changes because you have come to know the place it belongs to, not because it has fought more. Nothing needs pressing. The game looks whenever something that feeds the rule might have moved: when you leave a battle, when a place reaches a new stage, and when a deed lights up a region. The region that counts can be on any map of the game, not only the one under your feet.

When one is ready, a box appears as soon as nothing else is being said. It reads, with the two names filled in, "Your creature has grown attuned to its land. It becomes something new!", and has a second line if the new form knew a move at once. The change is made in place. The creature keeps its level, its experience, its private bonuses and the moves it already knew, and it keeps the same share of its vigor: a hurt creature is as hurt as it was, and a fainted one stays fainted. If the new form could have taught more moves than there is room for, the creature keeps what it had, and the others wait as offers, as after a level, until you choose.

The new form joins your index at once, as a kind you hold, and a creature already at a high enough level counts it as mastered. A form can itself have a form to grow into, and a creature that is ready for both changes twice in one go. The next chapter is what happens when you meet one.
