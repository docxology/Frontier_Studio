// The words of Cairnpost in its two languages, kept beside each other. `T(english, spanish)` returns the English (what
// project.json holds) and remembers the Spanish, so the string table is made from the text the game actually uses: a
// line cannot be added without its translation, and a translation cannot go stale. The same English with two
// different renderings is a mistake and throws.

import { GLYPHS } from '../../../src/render/font.ts';

/** The languages besides English, in the order project.json lists them. */
export const OTHERS = ['es'];

const PAIRS = new Map();

/** The English text, with its Spanish remembered. */
export function T(english, spanish) {
  if (typeof spanish !== 'string' || spanish === '') throw new Error(`'${english}' needs a Spanish text`);
  const known = PAIRS.get(english);
  if (known !== undefined && known !== spanish) throw new Error(`'${english}' is translated two ways`);
  PAIRS.set(english, spanish);
  return english;
}

/** The translation of an English text into a language code, or undefined. */
export const translated = (english, language) => (language === 'es' ? PAIRS.get(english) : undefined);

/** Every character of `text` the font cannot draw (a hollow box would be drawn for it). */
export const missingGlyphs = text => [...new Set([...text.normalize('NFC')].filter(ch => ch !== ' ' && !Object.hasOwn(GLYPHS, ch)))];
