// Cairnpost's tile kinds, once: the project lists them in this order (a kind's number is its position), the art is
// drawn from their colours, and the maps paint with the numbers in KIND.

/** The kinds, in order. Colours are red, green, blue from 0 to 1. */
export const KINDS = [
  { key: 'heath', solid: false, wall: false, color: [0.5, 0.52, 0.3], accent: [0.66, 0.66, 0.38] },
  { key: 'track', solid: false, wall: false, color: [0.62, 0.5, 0.34], accent: [0.42, 0.32, 0.22] },
  { key: 'scree', solid: false, wall: false, color: [0.66, 0.65, 0.62], accent: [0.44, 0.44, 0.46] },
  { key: 'slate', solid: false, wall: false, color: [0.4, 0.45, 0.52], accent: [0.26, 0.3, 0.36] },
  { key: 'tarn', solid: true, wall: false, color: [0.16, 0.36, 0.56], accent: [0.56, 0.78, 0.9] },
  { key: 'crag', solid: true, wall: true, color: [0.42, 0.4, 0.4], accent: [0.64, 0.6, 0.56] },
  { key: 'beacon', solid: false, wall: false, color: [0.98, 0.8, 0.3], accent: [0.9, 0.42, 0.24] },
  { key: 'parapet', solid: true, wall: true, color: [0.7, 0.66, 0.58], accent: [0.46, 0.43, 0.4] },
  { key: 'post-i', solid: true, wall: true, color: [0.3, 0.32, 0.4], accent: [0.9, 0.7, 0.3] },
  { key: 'post-ii', solid: true, wall: true, color: [0.3, 0.32, 0.4], accent: [0.9, 0.7, 0.3] },
  { key: 'post-iii', solid: true, wall: true, color: [0.3, 0.32, 0.4], accent: [0.9, 0.7, 0.3] },
  { key: 'mural-bell', solid: true, wall: true, color: [0.82, 0.78, 0.68], accent: [0.8, 0.58, 0.2] },
  { key: 'mural-star', solid: true, wall: true, color: [0.82, 0.78, 0.68], accent: [0.3, 0.4, 0.74] },
  { key: 'mural-leaf', solid: true, wall: true, color: [0.82, 0.78, 0.68], accent: [0.28, 0.58, 0.32] },
];

/** The number a map cell holds for each kind. */
export const KIND = Object.fromEntries(KINDS.map((k, i) => [k.key, i]));
