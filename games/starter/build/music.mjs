// The music of the starter's own regions: a loop of a few voices of notes in beats, a tempo and the scale its notes keep to
// (the format is in docs/PROJECT_FORMAT.md, "Music for a region"). The voices are listed in the order they join as the player
// explores: the first is the foundation and always plays. Both pieces are written for this game and borrow from no other.
// A region with no music here (the meadow, the Hedgeknot) plays the engine's own tune for its place in the list, on purpose.

/** One chord a bar broken into steps: `pattern` holds indices into the chord, one for each step of a bar. */
const broken = (chords, pattern, step) => chords.flatMap(chord => pattern.map(i => [chord[i], step]));

const soft = { attack: 0.01, decay: 0.08, sustain: 0.5, release: 0.1 };

/** Reedway: a slow marsh in D dorian, a drone, a reed-like line and the odd drip. Sixteen beats. */
export const REEDWAY_MUSIC = {
  tempo: 66,
  beats: 16,
  scale: 'D dorian',
  voices: [
    { name: 'drone', wave: 'triangle', volume: 0.45, envelope: { attack: 0.08, decay: 0.2, sustain: 0.85, release: 0.4 }, sequence: [['D2', 8], ['A2', 8]] },
    { name: 'reeds', wave: 'square', volume: 0.1, envelope: { attack: 0.03, decay: 0.12, sustain: 0.6, release: 0.2 }, sequence: [['F4', 1], ['G4', 1], ['A4', 2], ['G4', 1], ['F4', 1], ['D4', 2], ['E4', 1], ['F4', 1], ['G4', 2], ['F4', 1], ['E4', 1], ['D4', 2]] },
    { name: 'drip', wave: 'noise', volume: 0.1, envelope: { attack: 0.002, decay: 0.02, sustain: 0.1, release: 0.05 }, notes: [3.5, 7.5, 11.5, 15.5].map(at => ({ at, length: 0.05 })) },
  ],
};

/** Lanternford: a warm village waltz in F lydian, three beats to the bar, four bars. */
export const LANTERNFORD_MUSIC = {
  tempo: 84,
  beats: 12,
  scale: 'F lydian',
  voices: [
    { name: 'bass', wave: 'triangle', volume: 0.45, envelope: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.15 }, sequence: [['F2', 3], ['C3', 3], ['G2', 3], ['C3', 3]] },
    { name: 'lamps', wave: 'square', volume: 0.1, envelope: soft, sequence: broken([['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['C4', 'E4', 'G4']], [0, 1, 2], 1) },
    { name: 'chime', wave: 'triangle', volume: 0.38, envelope: { attack: 0.01, decay: 0.3, sustain: 0.3, release: 0.4 }, sequence: [['A4', 1.5], ['C5', 0.5], ['E5', 1], ['D5', 3], ['B4', 1.5], ['A4', 0.5], ['G4', 1], ['F4', 3]] },
  ],
};
