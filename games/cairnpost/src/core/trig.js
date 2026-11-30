// Sine, cosine, arctangent and length built from the operations the language does fix to the last
// bit (addition, subtraction, multiplication, division, square root, rounding to a whole number).
// `Math.sin`, `Math.cos`, `Math.atan2` and `Math.hypot` are allowed to differ between JavaScript
// engines, so the simulation, the world and the rules call these instead and a recording replays
// to the same digest in every browser (docs/DECISIONS.md, "The step's own maths").
//
// Stated error against the true value, for any finite argument of magnitude below 1e6 radians:
// `sin` and `cos` within 2e-16 absolute, `atan2` within 2e-15 absolute, `length` within 1 ulp.

const HALF_PI = Math.PI / 2;
const TWO_OVER_PI = 0.6366197723675814;

// The quarter turn in three parts, the first two with few enough bits that a whole number times
// each is exact (the reduction in fdlibm's `__ieee754_rem_pio2`).
const PIO2_1 = 1.5707963267341256;
const PIO2_2 = 6.077100506303966e-11;
const PIO2_3 = 2.0222662487959506e-21;

// Polynomial coefficients for sine and cosine on [-pi/4, pi/4] (fdlibm `__kernel_sin`, `__kernel_cos`).
const S1 = -1.66666666666666324348e-01;
const S2 = 8.33333333332248946124e-03;
const S3 = -1.98412698298579493134e-04;
const S4 = 2.75573137070700676789e-06;
const S5 = -2.50507602534068634195e-08;
const S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02;
const C2 = -1.38888888888741095749e-03;
const C3 = 2.48015872894767294178e-05;
const C4 = -2.75573143513906633035e-07;
const C5 = 2.08757232129817482790e-09;
const C6 = -1.13596475577881948265e-11;

/** Whether the built-in functions stand in for ours: only inside `withBuiltinMath`, for recordings made before these existed. */
let builtin = false;

/**
 * Run `fn` with the engine's own `Math.sin`, `Math.cos`, `Math.atan2` and `Math.hypot` in place of these functions.
 * A recording of format 2 or earlier was made with them and reaches its stored digest only that way, and only on the
 * engine that made it; replay (src/sim/replay.ts) is the one caller.
 */
export function withBuiltinMath   (fn         )    {
  const before = builtin;
  builtin = true;
  try {
    return fn();
  } finally {
    builtin = before;
  }
}

/** The sine and cosine of `x - n` quarter turns, for the quarter turn count `n` that brings it nearest zero. */
function reduce(x        )                           {
  const n = Math.round(x * TWO_OVER_PI);
  const r = x - n * PIO2_1 - n * PIO2_2 - n * PIO2_3;
  return { r, q: ((n % 4) + 4) % 4 };
}

const kernelSin = (r        )         => {
  const z = r * r;
  return r + r * z * (S1 + z * (S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)))));
};

const kernelCos = (r        )         => {
  const z = r * r;
  const p = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  const w = 1 - 0.5 * z;
  return w + ((1 - w) - 0.5 * z + z * p);
};

/** Sine of an angle in radians; NaN for a number that is not finite. */
export function sin(x        )         {
  if (builtin) return Math.sin(x);
  if (!Number.isFinite(x)) return NaN;
  const { r, q } = reduce(x);
  return q === 0 ? kernelSin(r) : q === 1 ? kernelCos(r) : q === 2 ? -kernelSin(r) : -kernelCos(r);
}

/** Cosine of an angle in radians; NaN for a number that is not finite. */
export function cos(x        )         {
  if (builtin) return Math.cos(x);
  if (!Number.isFinite(x)) return NaN;
  const { r, q } = reduce(x);
  return q === 0 ? kernelCos(r) : q === 1 ? -kernelSin(r) : q === 2 ? -kernelCos(r) : kernelSin(r);
}

const SQRT3 = Math.sqrt(3);
const SIXTH_PI = Math.PI / 6;
const TAN_SIXTEENTH = 0.2679491924311227; // tan(pi / 12): the series below is used only up to here

/** Arctangent of a number from 0 up, by a series on [0, tan(pi/12)] after folding the rest in. */
function arctanUp(t        )         {
  if (t > 1) return HALF_PI - arctanUp(1 / t);
  if (t > TAN_SIXTEENTH) return SIXTH_PI + arctanUp((t * SQRT3 - 1) / (SQRT3 + t));
  const z = t * t;
  let sum = 0;
  for (let k = 14; k >= 0; k--) sum = (k % 2 === 0 ? 1 : -1) / (2 * k + 1) + z * sum;
  return t * sum;
}

/** The angle of the vector (`x`, `y`) in radians, from -pi to pi: 0 along +x, a quarter turn along +y. Exact on the four axes. */
export function atan2(y        , x        )         {
  if (builtin) return Math.atan2(y, x);
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (x === 0) return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
  if (y === 0) return x > 0 ? 0 : Math.PI;
  const a = arctanUp(Math.abs(y) / Math.abs(x));
  const folded = x > 0 ? a : Math.PI - a;
  return y > 0 ? folded : -folded;
}

/** The length of the vector (`x`, `y`). */
export function length(x        , y        )         {
  if (builtin) return Math.hypot(x, y);
  return Math.sqrt(x * x + y * y);
}
