// Creatures carry a hue instead of a named element, so the combat chart is the
// colour wheel itself. Recommended default of decision D-05; see docs/DECISIONS.md.

import * as trig from '../core/trig.js';

const RAD = Math.PI / 180;

/**
 * Damage multiplier for an attack of one hue against a defender of another.
 * An attack is strongest against a hue a quarter of the wheel behind its own
 * and weakest against one a quarter ahead; equal and opposite hues are even.
 * The two directions of any pairing always sum to 2. `null` is an achromatic
 * creature: always even.
 */
export function effectiveness(attackHue               , defendHue               )         {
  if (attackHue === null || defendHue === null) return 1;
  return 1 + 0.5 * trig.sin((attackHue - defendHue) * RAD);
}
