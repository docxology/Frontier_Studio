import { clamp } from './math.js';

/** Red, green, blue, each in [0, 1]. */
                                                    
/** Hue in degrees [0, 360), saturation and lightness in [0, 1]. */
                                                    

export function rgbToHsl([r, g, b]     )      {
  const out                           = [0, 0, 0];
  rgbToHslInto(out, r, g, b);
  return out;
}

/**
 * Allocation-free `rgbToHsl`: writes hue, saturation, lightness into `out`. This is the one
 * implementation; `rgbToHsl` wraps it, so the two cannot differ.
 */
export function rgbToHslInto(out                         , r        , g        , b        )       {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-9) {
    out[0] = 0;
    out[1] = 0;
    out[2] = l;
    return;
  }
  const s = clamp(d / (1 - Math.abs(2 * l - 1)), 0, 1);
  // A float remainder is slow; for |x| < 6, `x % 6` is x exactly, so only a stray value takes the remainder.
  const q = (g - b) / d;
  let h = max === r ? (q > -6 && q < 6 ? q : q % 6) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  out[0] = h;
  out[1] = s;
  out[2] = l;
}

export function hslToRgb([h, s, l]     )      {
  const out                           = [0, 0, 0];
  hslToRgbInto(out, h, s, l);
  return out;
}

/** Allocation-free `hslToRgb`: writes red, green, blue into `out`. `hslToRgb` wraps it. */
export function hslToRgbInto(out                         , h        , s        , l        )       {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = wrap360(h) / 60;
  // For hp in [0, 6) `hp % 2` is hp minus 0, 2 or 4, each subtraction exact.
  const x = c * (1 - Math.abs((hp < 2 ? hp : hp < 4 ? hp - 2 : hp < 6 ? hp - 4 : hp % 2) - 1));
  const m = l - c / 2;
  let r        ;
  let g        ;
  let b        ;
  if (hp < 1) {
    r = c;
    g = x;
    b = 0;
  } else if (hp < 2) {
    r = x;
    g = c;
    b = 0;
  } else if (hp < 3) {
    r = 0;
    g = c;
    b = x;
  } else if (hp < 4) {
    r = 0;
    g = x;
    b = c;
  } else if (hp < 5) {
    r = x;
    g = 0;
    b = c;
  } else {
    r = c;
    g = 0;
    b = x;
  }
  out[0] = r + m;
  out[1] = g + m;
  out[2] = b + m;
}

export const mix = (a     , b     , t        )      => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Signed shortest distance from `ref` to `h` around the hue wheel, in (-180, 180]. */
export const hueDelta = (h        , ref        )         => wrap360(h - ref + 180) - 180;

/**
 * `((v % 360) + 360) % 360` exactly, without the float remainders for the common cases.
 * For v in [0, 360) or (-360, 0) the sum v + 360 is at most one rounding away from the answer
 * and subtracting 360 from it is exact; anything else takes the plain expression.
 */
export function wrap360(v        )         {
  if (v >= 0 && v < 360) {
    const t = v + 360;
    if (t < 720) return t - 360;
  } else if (v < 0 && v > -360) {
    const t = v + 360;
    return t < 360 ? t : t - 360;
  }
  return ((v % 360) + 360) % 360;
}

/** Largest difference between channels: 0 for any gray. */
export const chroma = ([r, g, b]     )         => Math.max(r, g, b) - Math.min(r, g, b);
