// Fetches and decodes the atlas images a project names, with the browser's own decoder.
// Shared by the studio page and the exported player. Not exercised by the tests, which decode PNG with node:zlib (tests/support/png.ts).

import { atlasNames } from '../runtime/boot.js';
                                                  

/** Every atlas the stored project's tilesets name, fetched from `<base>art/<file>` and decoded to RGBA bytes, by file name. */
export async function loadAtlases(stored         , base        )                                      {
  const out                             = {};
  for (const file of atlasNames(stored)) {
    const response = await fetch(`${base}art/${file}`);
    if (!response.ok) throw new Error(`The atlas art/${file} could not be loaded (HTTP ${response.status}).`);
    // No premultiplying and no colour conversion: the bytes in the file are the bytes drawn.
    const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error(`The atlas art/${file} could not be decoded: the page has no 2D canvas.`);
    context.drawImage(bitmap, 0, 0);
    const { width, height, data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    out[file] = { width, height, data };
  }
  return out;
}
