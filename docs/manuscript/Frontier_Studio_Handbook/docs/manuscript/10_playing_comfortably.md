# Playing Comfortably {#sec:comfort}

![The ferry deck. Notice the five posts on the far landing, each notched in its own pattern, and the horizon that stays perfectly still.](../../output/figures/fig_hb_vignette_deck.png){#fig:hb_vignette_deck width=100%}

*The ferryman, Ambrose, has crossed the sound so many times that he has stopped noticing the sway, but the new passengers have not. Teasel walks the deck with a paper bag of crystallized ginger. She presses a piece into the hand of the green-faced traveler by the rail. "Look at the horizon, not the water," she says, and to the quiet woman by the winch, who cannot tell the red buoys from the green: "Notch the posts. A pattern for every stage of the shore. You will not need the color." Nobody is made to do without anything.*

A game that is about looking should be easy to look at, and the settings that keep it comfortable belong to you, not to the game's maker. This chapter covers them. There are two homes for them.

In the studio window they live in a drawer that opens from the **Settings** button at the right of the header, and **Close** or Escape shuts it. It opens by itself at the start if there is a note for you to read about your stored settings.

In a game played from a link there is no drawer. Tab or P, a pad's Start, or the touch **Menu** button opens the pause menu, and its **Settings** entry holds these rows, in this order: the view at start, field of view, turn speed, head bob, fixed horizon, reduced motion, stage marks, high contrast, the prompt, the ground display, the ground drawn by the graphics card, the hints, the keys, the difficulty (when the game has presets), the language (when the game has more than one), volume and mute. A row changes with left and right, or with confirm, and shows at once. The Settings entry of the Playtest's pause menu is the same screen without the keys, which the drawer holds. The Playtest always draws the prompt and the ground display and has no hints, so those three rows change nothing there.

A comfort choice changes what is drawn or shown and never the state of the game, a save, or a replay. Two choices reach further. Turn speed scales how fast you turn before the game moves you, and the difficulty, below, changes the rules the game plays by.

The three screens of [@fig:hb_pause_settings] are the real ones.

![The pause menu of a game played from a link and its Settings screen. Notice how the list scrolls, and that every row shows its value.](../../output/figures/fig_hb_pause_settings.png){#fig:hb_pause_settings width=100%}

## Keys

Two lists, **Top-down keys** and **Chase and first person keys**, show every action with its keys; the chase view and first person are steered alike, so they share one list. Click an action's button, which then reads **Press a key (Esc to cancel)**, and press the key you want. It replaces all of that action's keys. If another action in the same view uses the key, it is taken from that action and a line at the top says so, unless that would leave the other action with none, in which case nothing changes. **Restore default keys** puts everything back. V, `1`, `2`, `3` and Escape cannot be bound.

A game played from a link has the same two lists behind the **Keys** row of Settings. Choose an action, and its row reads "press a key (Esc cancels)"; press the key you want and a line below says what changed, or that the key cannot be used. **Reset keys** at the foot puts everything back. The keys are kept for that game, with your other choices.

## Comfort in the chase view and first person

These apply to the two views that look the way you face, and not to the view from above. A game played from a link has them in its Settings, too.

- **Field of view.** How wide the view is, in both, from {{FOV_MIN}} to {{FOV_MAX}} degrees. The default gives the game's original picture exactly, so change it only if the view makes you uneasy.
- **Turn speed.** A multiplier on how fast the keys, a pad and the mouse turn you in both, from {{TURN_MIN}} to {{TURN_MAX}} times your usual speed.
- **Head bob while walking.** First person only, and off by default. Turned on, the horizon lifts and falls a very little with each step. The chase camera never bobs.
- **Fixed horizon (no bob).** Keeps the horizon still. It wins over head bob, and it starts on if your system asks for reduced motion. In the chase view it also keeps the camera from easing its height and tilt as it draws in toward you.

## The view you start in

The **Starting view** list, or in a game played from a link the **view at start** row, chooses which of the three views a new game begins in: from above, the chase view or first person. A game you resume keeps the view it was saved in. A game's page address can also say, with `?view=chase` or `?view=firstperson` at the end, and the address wins over the setting. You can always change views with V, or with `1`, `2` and `3`.

## Comfort, accessibility and sound

- **Reduce motion.** Starts from your system's setting. The mist keeps its shape but stops drifting, the move between views becomes a short cross-fade instead of a tilt, and the pulse that marks a place changing stage becomes a gentle change of brightness. In the studio it also stills the page's own animations.
- **High contrast.** Starts from your system's setting, and can be changed in the drawer or in a link's Settings. It thins the mist to {{THIN_MIST}} of its usual strength at every stage, in all three views.
- **Stage marks.** Off by default. It lays a pattern over every tile, and every wall face, that differs by stage (Unseen stays bare), so you can read how well a place is known without telling hues apart. The stages themselves are drawn in [@fig:stages] in the chapter on waking places; the marks are an extra layer over the same picture.
- **The prompt and the ground display.** Two rows hide what is laid over the picture on the ground, in a game played from a link and in the Playtest alike: **Prompt** hides the line that names the key and the action, and **Ground display** hides the compass, the corner map and the region's name. Both start on, and the key still works with the prompt hidden.
- **The ground drawn by the graphics card.** Off unless you turn it on. When it is on, the ground seen from above is drawn by your graphics card instead of by the page itself; the picture is meant to be the same. When the card cannot draw a frame (an old browser, a lost connection to the card, or a place whose colors need what only the page can do), the page draws it as usual and the row says why.
- **Master volume and mute.** The volume of the game's sound, from silence to full, and a switch to silence it. Both are in the drawer and in a link's Settings. Sound starts at your first key press, click or touch, because a browser allows nothing sooner. In the fog the music is muffled and thin; as a place wakes, it opens out and gains voices, and in the metallic stage a high shimmer is added.

## Hints and difficulty

A game played from a link teaches itself in your first minute. There are {{HINT_COUNT}} hints, one for walking, one for the other views, one for what can be used and one for the pause menu, and each appears once, when its moment comes: the walking hint almost at once, the view hint after you have walked a good way, the use hint when you first face something you can act on, the menu hint a little later. A hint goes away when you do what it says, or after a short while. It speaks in the terms of whatever you used last, so it names keys, pad buttons or touch buttons as you do, and it waits while a box, a menu or a battle holds the picture. The **Hints** row of Settings says how many have been shown, and choosing it shows them all again.

A game may offer **difficulty** presets, and then Settings has a **Difficulty** row that lists the standard way of playing and each preset by name; a game lists up to {{DIFFICULTY_MAX}}. A preset can make the foe's blows softer or harder, make a won fight give more or less experience, change how far you see and how far a beacon reaches, or change how easily a creature is attuned. A change counts from that moment on. A new game starts on the preset you chose last, and a game you resume keeps the one it was saved on.

## Language

A **Game language** list appears only when the game offers more than one language, and names each in its own words. Choosing one redraws all the game's text at once. Two kinds of words are translated: those that belong to the game, its people, creatures, places and speech, come from the game's own tables, while the engine's own words, such as the pause menu, the party and index pages and the verbs of the prompt, are built in for English and Spanish. A game that offers another language, as one of them offers French, may bring those words in its own table, and where it has not they show in English. Nothing in the simulation depends on the language, so a battle or a save is the same in every one. The studio's own workshops and this drawer are in English only.

A game played from a link chooses its language when it starts: first from its page address, which can end in `?lang=` and a code, then from the choice you made in its Settings, then from your browser's preferred languages in order, and last the game's default. When the game offers more than one language, its Settings has a **Language** row that steps through them.

## Where your choices are kept

Your choices are stored in your browser. The studio keeps one set for that browser and that address, shared by every game it opens. A game played from a link keeps its own set, one for each game, so Saltwrack's comfort never changes another game's. The first time, reduced motion and high contrast follow your system and everything else takes its default. If the browser cannot store anything, or what it stored is unreadable, the drawer shows a note, uses the defaults, and opens at the start so you see it; a link's Settings screen shows the note at its top, and your choices last until you close the page. The table in the chapter on reading the screen gathers what each place has.

Your choices are kept, and so is your walk. The next chapter is about how.
