// A region's palette beyond its signature hue: the order in which other hues open and a
// mist tint. Both are optional. This file holds the plain types and their validation, so
// the project and map files (content) and the world map can share them.
// docs/REVEAL.md says what the fields mean.

                                                                   

/** An arc of the hue wheel, from `from` clockwise (rising hue) to `to`, wrapping past 360. */
                          
                        
                      
 

/** How other hues open around the signature: both ways at once, one way only, or arc by arc. */
                              
                           
                                                                                                       
                                      
 

/** A tint for the region's mist. Applies only where the tile is above the Sketch stage (saturation above zero), so unexplored ground stays exactly gray. */
                             
                       
                                                                     
                            
 

export const ORDER_MODES                       = ['both', 'clockwise', 'counter', 'bands'];
export const MAX_BANDS = 12;
export const MAX_MIST_TINT = 0.3;

                                 
                        
                           
 

const isObject = (v         )                               => typeof v === 'object' && v !== null && !Array.isArray(v);
const isHue = (v         )          => typeof v === 'number' && v >= 0 && v < 360;

/**
 * Problems with the optional `order` and `mist` of one region value at `path` (such as
 * `regions[1]`). With `structural` false only what a plain schema cannot say is checked
 * (bands with the right mode, arcs that are not empty), for callers whose schema has
 * already checked the shapes.
 */
export function regionPaletteProblems(region         , path        , structural = true)                   {
  const out                   = [];
  if (!isObject(region)) return out;
  const bad = (at        , message        )       => void out.push({ path: `${path}.${at}`, message });
  const { order, mist } = region;
  if (order !== undefined) {
    if (!isObject(order)) {
      if (structural) bad('order', 'an object with a mode is required');
    } else {
      const mode = order.mode;
      const modeOk = typeof mode === 'string' && (ORDER_MODES                     ).includes(mode);
      if (!modeOk && structural) bad('order.mode', `one of ${ORDER_MODES.join(', ')} is required`);
      const bands = order.bands;
      if (modeOk && mode === 'bands') {
        if (!Array.isArray(bands) || bands.length < 1 || bands.length > MAX_BANDS) bad('order.bands', `between 1 and ${MAX_BANDS} hue bands are required with mode 'bands'`);
      } else if (modeOk && bands !== undefined) bad('order.bands', "bands are allowed only with mode 'bands'");
      if (Array.isArray(bands)) {
        bands.forEach((b, i) => {
          if (!isObject(b)) return structural ? bad(`order.bands[${i}]`, 'an object with from and to is required') : undefined;
          if (structural) {
            if (!isHue(b.from)) bad(`order.bands[${i}].from`, 'a hue in [0, 360) is required');
            if (!isHue(b.to)) bad(`order.bands[${i}].to`, 'a hue in [0, 360) is required');
          }
          if (isHue(b.from) && isHue(b.to) && b.from === b.to) bad(`order.bands[${i}]`, 'a band needs a from different from its to');
        });
      } else if (structural && bands !== undefined) bad('order.bands', 'a list of bands is required');
    }
  }
  if (mist !== undefined && structural) {
    if (!isObject(mist)) bad('mist', 'an object with hue and strength is required');
    else {
      if (!isHue(mist.hue)) bad('mist.hue', 'a hue in [0, 360) is required');
      const s = mist.strength;
      if (typeof s !== 'number' || !(s >= 0 && s <= MAX_MIST_TINT)) bad('mist.strength', `a number from 0 to ${MAX_MIST_TINT} is required`);
    }
  }
  return out;
}
