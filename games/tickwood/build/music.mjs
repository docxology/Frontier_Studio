// The music of Tickwood's own regions: a loop of a few voices of notes in beats, a tempo and the scale its notes keep to
// (the format is in docs/PROJECT_FORMAT.md, "Music for a region"). The voices are listed in the order they join as the player
// explores: the first is the foundation and always plays. Both pieces are written for this game and borrow from no other.
// A region with no music here plays the engine's own tune for its place in the list, on purpose.

const bar = (items, times) => Array.from({ length: times }, () => items).flat();

/** Mossgear, the hollow's first region: a clockwork walk in E minor pentatonic, a bass, a ticking and a tune that joins last. Sixteen beats. */
export const MOSSGEAR_MUSIC = {
  tempo: 120,
  beats: 16,
  scale: 'E minor-pentatonic',
  voices: [
    { name: 'bass', wave: 'triangle', volume: 0.45, envelope: { attack: 0.005, decay: 0.08, sustain: 0.7, release: 0.1 }, sequence: bar([['E2', 1], [null, 1], ['E2', 1], ['G2', 1], ['A2', 1], [null, 1], ['A2', 1], ['B2', 1]], 2) },
    { name: 'ticking', wave: 'noise', volume: 0.12, envelope: { attack: 0.002, decay: 0.01, sustain: 0.2, release: 0.02 }, notes: Array.from({ length: 16 }, (_, k) => ({ at: k, length: 0.03, volume: k % 4 === 0 ? 1 : 0.45 })) },
    { name: 'gearsong', wave: 'square', volume: 0.12, envelope: { attack: 0.01, decay: 0.08, sustain: 0.5, release: 0.1 }, sequence: [['B4', 1], ['D5', 1], ['E5', 2], ['D5', 1], ['B4', 1], ['G4', 2], ['A4', 1], ['B4', 1], ['D5', 2], ['B4', 2], ['E4', 2]] },
  ],
};

/** The Shoulder Garden: slow bells over a held pad in C pentatonic. Sixteen beats. */
export const SHOULDER_GARDEN_MUSIC = {
  tempo: 76,
  beats: 16,
  scale: 'C pentatonic',
  voices: [
    { name: 'pad', wave: 'triangle', volume: 0.42, envelope: { attack: 0.3, decay: 0.3, sustain: 0.85, release: 0.6 }, sequence: [['C3', 8], ['G2', 8]] },
    { name: 'bells', wave: 'triangle', volume: 0.36, envelope: { attack: 0.004, decay: 0.45, sustain: 0.15, release: 0.5 }, sequence: [['E5', 2], ['G5', 1], ['A5', 1], ['G5', 2], ['E5', 2], ['D5', 3], ['C5', 1], [null, 4]] },
  ],
};
