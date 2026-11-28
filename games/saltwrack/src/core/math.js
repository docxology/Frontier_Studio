export const clamp = (x        , lo        , hi        )         => (x < lo ? lo : x > hi ? hi : x);

export const lerp = (a        , b        , t        )         => a + (b - a) * t;

/** Hermite ramp: 0 at or below `edge0`, 1 at or above `edge1`. */
export function smoothstep(edge0        , edge1        , x        )         {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
