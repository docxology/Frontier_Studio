// Tickwood's tile kinds, once: the project lists them in this order (a kind's number is its position), the art
// is drawn from their colours, and the maps paint with the numbers in KIND.

/** The kinds, in order. Colours are red, green, blue from 0 to 1. */
export const KINDS = [
  { key: 'moss', solid: false, wall: false, color: [0.3, 0.5, 0.3], accent: [0.46, 0.66, 0.36] },
  { key: 'plate', solid: false, wall: false, color: [0.7, 0.58, 0.36], accent: [0.5, 0.4, 0.25] },
  { key: 'fern', solid: false, wall: false, color: [0.16, 0.4, 0.28], accent: [0.4, 0.7, 0.46] },
  { key: 'oil', solid: true, wall: false, color: [0.1, 0.16, 0.32], accent: [0.5, 0.32, 0.74] },
  { key: 'geartree', solid: true, wall: true, tall: true, color: [0.4, 0.3, 0.18], accent: [0.8, 0.62, 0.3] },
  { key: 'girder', solid: true, wall: true, color: [0.44, 0.47, 0.54], accent: [0.68, 0.7, 0.76] },
  { key: 'grit', solid: false, wall: false, color: [0.76, 0.72, 0.64], accent: [0.56, 0.52, 0.46] },
  { key: 'beacon', solid: false, wall: false, color: [0.98, 0.82, 0.3], accent: [0.9, 0.4, 0.3] },
  { key: 'hatch', solid: false, wall: false, color: [0.5, 0.4, 0.28], accent: [0.26, 0.2, 0.14] },
  { key: 'deck', solid: false, wall: false, roofed: true, color: [0.62, 0.5, 0.38], accent: [0.38, 0.28, 0.2] },
  { key: 'bramble', solid: true, wall: true, color: [0.2, 0.28, 0.16], accent: [0.56, 0.2, 0.32] },
  { key: 'rail', solid: true, wall: true, color: [0.62, 0.54, 0.44], accent: [0.34, 0.28, 0.22] },
  { key: 'tablet-i', solid: true, wall: true, color: [0.6, 0.62, 0.64], accent: [0.26, 0.28, 0.34] },
  { key: 'tablet-ii', solid: true, wall: true, color: [0.6, 0.62, 0.64], accent: [0.26, 0.28, 0.34] },
  { key: 'tablet-iii', solid: true, wall: true, color: [0.6, 0.62, 0.64], accent: [0.26, 0.28, 0.34] },
  { key: 'sigil-i', solid: true, wall: true, color: [0.5, 0.46, 0.58], accent: [0.9, 0.8, 0.44] },
  { key: 'sigil-ii', solid: true, wall: true, color: [0.5, 0.46, 0.58], accent: [0.9, 0.8, 0.44] },
  { key: 'sigil-iii', solid: true, wall: true, color: [0.5, 0.46, 0.58], accent: [0.9, 0.8, 0.44] },
  { key: 'cairn', solid: true, wall: true, color: [0.56, 0.54, 0.52], accent: [0.76, 0.72, 0.66] },
];

/** The number a map cell holds for each kind. */
export const KIND = Object.fromEntries(KINDS.map((k, i) => [k.key, i]));

/** The kinds that are drawn with sixteen edge variants, one row of the atlas each. */
export const EDGED = ['plate', 'grit', 'oil', 'fern'];
