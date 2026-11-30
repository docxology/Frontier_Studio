// The music of Cairnpost's own regions: a loop of a few voices of notes in beats, a tempo and the scale its notes keep to
// (the format is in docs/PROJECT_FORMAT.md, "Music for a region"). The voices are listed in the order they join as the
// player explores: the first is the foundation and always plays. Both pieces are written for this game and borrow from
// no other. A region with no music here plays the engine's own tune for its place in the list, on purpose.

/** Lowpost: an unhurried walking tune in D dorian, a bass, a soft tap of boots and a whistled line that joins last. Sixteen beats. */
export const LOWPOST_MUSIC = {
  tempo: 96,
  beats: 16,
  scale: 'D dorian',
  voices: [
    { name: 'bass', wave: 'triangle', volume: 0.42, envelope: { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.12 }, sequence: [['D2', 2], ['A2', 2], ['D2', 2], ['F2', 2], ['G2', 2], ['D2', 2], ['A2', 2], ['C3', 2]] },
    { name: 'boots', wave: 'noise', volume: 0.1, envelope: { attack: 0.002, decay: 0.01, sustain: 0.2, release: 0.02 }, notes: Array.from({ length: 8 }, (_, k) => ({ at: k * 2, length: 0.04, volume: k % 2 === 0 ? 1 : 0.5 })) },
    { name: 'whistle', wave: 'triangle', volume: 0.22, envelope: { attack: 0.03, decay: 0.1, sustain: 0.6, release: 0.2 }, sequence: [['A4', 2], ['C5', 1], ['D5', 1], ['F5', 2], ['E5', 2], ['D5', 2], ['C5', 1], ['A4', 1], [null, 4]] },
  ],
};

/** The Lamp Stair: long held notes and a high bell in A minor pentatonic, slow, as of lamps one after another. Sixteen beats. */
export const STAIR_MUSIC = {
  tempo: 72,
  beats: 16,
  scale: 'A minor-pentatonic',
  voices: [
    { name: 'drone', wave: 'triangle', volume: 0.4, envelope: { attack: 0.4, decay: 0.3, sustain: 0.85, release: 0.6 }, sequence: [['A2', 8], ['E3', 8]] },
    { name: 'lamp-bell', wave: 'triangle', volume: 0.32, envelope: { attack: 0.004, decay: 0.5, sustain: 0.1, release: 0.5 }, sequence: [['A5', 2], [null, 2], ['C6', 2], [null, 2], ['E6', 4], [null, 4]] },
  ],
};
