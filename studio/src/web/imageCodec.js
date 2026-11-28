// Decoding a picked image file to RGBA bytes and writing RGBA bytes as a PNG, with the browser's
// own codec. Used by the art workshop. Not exercised by the tests, which use tests/support/png.ts.

                                                  

/** Decode an image blob (PNG, GIF, JPEG, WebP) to RGBA bytes: no premultiplying, no colour conversion. */
export async function decodeImage(blob      )                                                                      {
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('The image could not be decoded: the page has no 2D canvas.');
  context.drawImage(bitmap, 0, 0);
  const { width, height, data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  return { width, height, data };
}

/** The image as PNG bytes. Pixels with partial alpha may shift by a level, as every canvas export does. */
export async function encodeImage(image            )                {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The image could not be written: the page has no 2D canvas.');
  context.putImageData(new ImageData(Uint8ClampedArray.from(image.data), image.width, image.height), 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}
