# Playing Comfortably {#sec:comfort}

*The ferryman, Ambrose, has crossed the sound so many times that he has stopped noticing the sway, but the new passengers have not. Teasel walks the deck with a paper bag of crystallised ginger. She presses a piece into the hand of the green-faced traveller by the rail. "Look at the horizon, not the water," she says, and to the quiet woman by the winch, who cannot tell the red buoys from the green: "Notch the posts. A pattern for every stage of the shore. You will not need the colour." Nobody is made to do without anything.*

A game that is about looking should be easy to look at, and the settings that keep it comfortable belong to you, not to the game's maker. This chapter covers them. They live in the studio window, in a drawer that opens from the **Settings** button at the right of the header, and **Close** or Escape shuts it. It opens by itself at the start if there is a note for you to read about your stored settings.

Nothing in this chapter changes the game itself. A comfort choice changes what is drawn or shown and never the state of the game, a save, or a replay. The single exception is turn speed, which scales how fast you turn before the game moves you.

## Keys

Two lists, **Top-down keys** and **First person keys**, show every action with its keys. Click an action's button, which then reads **Press a key (Esc to cancel)**, and press the key you want. It replaces all of that action's keys. If another action in the same view uses the key, it is taken from that action and a line at the top says so, unless that would leave the other action with none, in which case nothing changes. **Restore default keys** puts everything back. V and Escape cannot be bound.

## First-person comfort

These apply to the ground view only.

- **Field of view.** How wide the view is, from {{FOV_MIN}} to {{FOV_MAX}} degrees. The default gives the game's original picture exactly, so change it only if the view makes you uneasy.
- **Turn speed.** A multiplier on how fast the keys, a pad and the mouse turn you, from {{TURN_MIN}} to {{TURN_MAX}} times your usual speed.
- **Head bob while walking.** Off by default. Turned on, the horizon lifts and falls a very little with each step.
- **Fixed horizon (no bob).** Keeps the horizon still. It wins over head bob, and it starts on if your system asks for reduced motion.

## Comfort, accessibility and sound

- **Reduce motion.** Starts from your system's setting. The mist keeps its shape but stops drifting, the move between views becomes a short cross-fade instead of a tilt, and the pulse that marks a place changing stage becomes a gentle change of brightness. It also stills the studio page's own animations.
- **High contrast.** Starts from your system's setting. It thins the mist to {{THIN_MIST}} of its usual strength at every stage, in both views.
- **Stage marks.** Off by default. It lays a pattern over every tile, and every wall face, that differs by stage (Unseen stays bare), so you can read how well a place is known without telling hues apart. [@fig:stages] in the chapter on waking places shows the stages; the marks are an extra layer over the same picture.
- **Master volume and mute.** The volume of the game's sound, from silence to full, and a switch to silence it. Sound starts at your first key press, click or touch, because a browser allows nothing sooner. In the fog the music is muffled and thin; as a place wakes, it opens out and gains voices, and in the metallic stage a high shimmer is added.

## Language

A **Game language** list appears only when the game offers more than one language, and names each in its own words. Choosing one redraws all the game's text at once. Two kinds of words are translated: those that belong to the game, its people, creatures, places and speech, come from the game's own tables, while the engine's own words, such as the pause menu, the party and index pages and the verbs of the prompt, are written in English and Spanish, and show in English in any other language. Nothing in the simulation depends on the language, so a battle or a save is the same in every one. The studio's own workshops and this drawer are in English only.

An exported game has no drawer and chooses its language when it starts: first from its page address, which can end in `?lang=` and a code, then from a choice remembered earlier, then from your browser's preferred languages in order, and last the game's default.

## Where your choices are kept

Your choices are stored in your browser, for that browser and that address. The first time, reduced motion and high contrast follow your system and everything else takes its default. If the browser cannot store anything, or what it stored is unreadable, the drawer shows a note, uses the defaults, and opens at the start so you see it. An exported game has none of these settings, as the table in the chapter on reading the screen shows, and the pause menu's Settings entry only opens a note.
