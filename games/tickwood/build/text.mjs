// The words of Tickwood in its three languages, kept beside each other. `T(english, spanish, french)` returns the
// English (what project.json holds) and remembers the other two, so the string tables are made from the text the game
// actually uses: a line cannot be added to the game without both translations, and a translation cannot go stale. The
// same English with two different renderings is a mistake and throws.

import { GLYPHS } from '../../../src/render/font.ts';

/** The languages besides English, in the order project.json lists them. */
export const OTHERS = ['es', 'fr'];

const PAIRS = new Map();

/** The English text, with its Spanish and French remembered. */
export function T(english, spanish, french) {
  if (typeof spanish !== 'string' || typeof french !== 'string' || spanish === '' || french === '') throw new Error(`'${english}' needs a Spanish and a French text`);
  const known = PAIRS.get(english);
  if (known !== undefined && (known.es !== spanish || known.fr !== french)) throw new Error(`'${english}' is translated two ways`);
  PAIRS.set(english, { es: spanish, fr: french });
  return english;
}

/** The translation of an English text into a language code, or undefined. */
export const translated = (english, language) => PAIRS.get(english)?.[language];

/** Every character of `text` the font cannot draw (a hollow box would be drawn for it). */
export const missingGlyphs = text => [...new Set([...text.normalize('NFC')].filter(ch => ch !== ' ' && !Object.hasOwn(GLYPHS, ch)))];
