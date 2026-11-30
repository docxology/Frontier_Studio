# Sound

The Sound workshop lets you hear and shape a region's music. You pick a region, play its music at any exploration value, change its tempo, length, loop point, key and voices (each voice's wave, volume, envelope and notes, as a piano roll and as text), play the engine's short cues, and render the music to a WAV file to check it without speakers. This page covers the screen, what each edit writes and what only ears can judge. It does not cover the fields of `music` ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md#music-for-a-region)), why sound follows the reveal as it does ([REVEAL.md](../REVEAL.md)) or how the engine plays notes (`src/audio/`). The code is `src/studio/sound/`; the edits are in `model.ts` and the render is in `src/audio/render.ts`, both tested in Node.

## What the music is

A region's optional `music` is a short loop of voices, each a wave and a list of notes in beats, with a tempo and, optionally, a loop point and a key. It sits in the region itself: a generated world's `world.regions[n]`, or a map file's `regions[n]`, and the workshop writes it to whichever holds the region. A region with no `music` plays the engine's built-in tune for its place in the list, so a project that never opens this workshop sounds as it always did. The music is presentation: nothing in the simulation, a recording or a save reads it, so changing it never breaks a recording.

The order of the voices is the order they join. The first is the foundation and always plays; the others join as the player explores, and the low-pass that muffles the music opens with exploration too, until the first stage that opens every voice and, in a fully explored place, the shimmer ([REVEAL.md](../REVEAL.md), "Sound"). The workshop shows which voices play at the exploration you choose and the exploration at which each one joins, so you can write for the reveal: a melody in the last voice is a reward that only an explored place has.

## The screen

**Regions.** Every region of the project with its map (or "world") and whether it has music of its own or plays a built-in tune. When the workshop is opened from a problem in the validation panel, the region the problem names is selected.

**Starting.** A region with no music shows which built-in tune it plays. **Start from the built-in tune** copies that tune into the project as data, to change; **Start from a blank loop** makes a small bass loop in C major. **Take the music out** removes the field, and the region plays its built-in tune again. Each is one undo step.

**Listen.** The **Exploration** slider sets the value the sound is made for, and the line under it says what that gives: the stage, which voices play, the low-pass cutoff in hertz and the shimmer's level. **Play** starts the music through the game's own audio engine on a context made when you first press it (a browser holds sound until a gesture). The Playtest wakes its own sound on any key or click, so while this workshop makes sound the Playtest is muted, through the same mute setting the Settings drawer shows, and it is put back when you press **Stop** or leave the workshop (a mute you had set yourself is left alone). The slider moves the filter, the voices and the shimmer as you drag. An edit while the music plays restarts it with what you just wrote, so what you hear is what is stored. **Stop** stops it. The cues below are played at the same exploration.

**The loop.** **Tempo** (beats a minute), **Length** (the beats in one pass), **Loop back to beat** (what comes before it is an intro, heard once) and **Key** and **Scale**, which make the music refuse any pitched note that is not in the scale. A key with no scale is "any pitch". The ranges are `MUSIC_LIMITS` in `src/core/music.ts`. Every number is checked first: one the engine could not play is refused with the sentence the project's own validator gives (a note that would run past the end if you shorten the loop, a note that would cross the loop point, a pitch outside the key), and the page shows the stored value again.

**Voices.** For each voice: its name, wave (`square`, `triangle`, `saw` or `noise`), volume, and envelope (attack, decay, sustain, release). Below that is a **piano roll**: one row for each pitch of the key across the voice's octaves, one column for each beat, the loop point marked. Click an empty place to add a note (as long as **Snap clicks to** says, at the pitch of the row), click a note to remove it. The same notes are listed as text, one to a line: the beat, the length and the pitch (a name such as `C4` or `Eb2`, or hertz), with `x0.5` after it for a quieter note. **Apply notes** replaces the voice's notes with the lines, and a line that is wrong is refused with its number. A noise voice has no pitch, so its lines are the beat and the length. A voice kept as a `sequence` is turned into a list of notes the first time you edit its notes. **Move up** and **Move down** change when it joins; **Remove voice** keeps at least one, and a music holds at most `MUSIC_LIMITS.maxVoices` voices.

**Check without speakers.** **Measure** renders the music at the chosen exploration, for the passes given, and says how long it lasts, how loud its peak is and whether it clips (a pile of loud voices past full scale), and how long one loop is. **Save as WAV** writes the same render as a 16-bit mono file that any editor or spectrum view opens, named from the region and the exploration. The render follows the engine's notes, envelopes, music level and noise exactly, but its low-pass is a simple one-pole filter at the cutoff the reveal asks for, not the browser's. It is a check of what plays and when, how loud and how bright, and the same bytes every time. **Measure with the engine** renders the first pass through the real engine and its real filters on an offline context and reports peak, level and length; it needs a browser.

**Cues.** Every built-in cue (the short sounds that events make) with how many voices, notes and seconds it has, and **Play** and **Measure** for each. They are the engine's own and have no editor here.

## What only ears can judge

The workshop and its tests check that the notes land where the data says, at the engine's level, through the filter and voices the reveal asks for, and that the file is the same bytes every time. They cannot say whether the music is good. Listen for these:

- Whether each voice is pleasant at its wave and volume, and whether the envelope clicks (an attack shorter than the validator allows is refused, but a very fast one can still sound sharp).
- Whether the loop seam is smooth: the last notes joining the first (or the loop point), and an intro's notes that end before it.
- Whether the music still reads through the fog: at exploration 0 only the first voice plays through a muffling filter, so the foundation has to carry the place alone.
- Whether the voices that join are a reward: slide from 0 to 1 and hear whether each addition improves the music.
- Whether the volume balance between voices is right when all play, and between the music and the cues.

## By hand

The music is a few lines of JSON in the region, and the validator ([PROJECT_FORMAT.md](../PROJECT_FORMAT.md#music-for-a-region)) reports a mistake with its path, such as `maps/hollow.json#regions[0].music.voices[1].notes[2].pitch`; `node tools/frontier.mjs validate <game>` runs it. The browser hook `await __frontier.audioCheckRegion(0)` in the Playtest ([playtest.md](playtest.md)) renders the music a region of the open map plays, offline, and reports its peak, level and length.
