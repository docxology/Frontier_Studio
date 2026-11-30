// The Spanish of the starter, kept beside its English. `T(english, spanish)` returns the English (what the
// project file holds) and remembers the pair, so the string table is made from the text that is actually
// used: a line cannot be added to the game without its Spanish, and a Spanish line cannot go stale.
// The table is keyed by the English text; `games/starter/build/build.mjs` turns it into `strings/es.json` with
// the keys `stringKeys` lists.

const PAIRS = new Map();

/** The English text, with its Spanish remembered. The same English with two Spanish renderings is a mistake. */
export function T(english, spanish) {
  const known = PAIRS.get(english);
  if (known !== undefined && known !== spanish) throw new Error(`'${english}' is translated two ways: '${known}' and '${spanish}'`);
  PAIRS.set(english, spanish);
  return english;
}

/** The Spanish for an English text, or undefined. */
export const spanishFor = english => PAIRS.get(english);

// What the hand-made part of the starter says: the hut, the meadow's keeper, signs and the first items.
// Text that no longer appears in the project is harmless here; text missing from here fails the build.
for (const [en, es] of [
  ['Mistling', 'Mistling'],
  ['Fernwick', 'Fernwick'],
  ['Brookit', 'Brookit'],
  ['Cindrel', 'Cindrel'],
  ['Canopant', 'Canopant'],
  ['Nudge', 'Empujón'],
  ['Frond Lash', 'Latigazo de fronda'],
  ['Cold Spill', 'Derrame frío'],
  ['Coal Breath', 'Aliento de brasa'],
  ['Mist Tonic', 'Tónico de bruma'],
  ['Cool fernwater in a reed flask. Restores 20 vigor.', 'Agua fresca de helecho en un frasco de caña. Restaura 20 de vigor.'],
  ['Burr Stone', 'Piedra de abrojo'],
  ['Rub it on a claw before a fight: force up one step for the battle.', 'Frótala en una garra antes de pelear: la fuerza sube un escalón durante el combate.'],
  ['Clear Pane', 'Cristal claro'],
  ['A sliver of lamp glass. Wild creatures settle a little easier under it.', 'Una esquirla de vidrio de lámpara. Las criaturas salvajes se calman un poco más bajo ella.'],
  ['Reed Lamp', 'Lámpara de caña'],
  ["The keeper's lamp. Reeds burn slowly.", 'La lámpara del guardián. Las cañas arden despacio.'],
  ['Light the Fernreach basin', 'Encender la cuenca de Fernreach'],
  ['Follow the path north and step on the lamp.', 'Sigue el camino al norte y pisa la lámpara.'],
  ['The Fernreach basin is alight. Far to the east, Tarnwater is waiting.', 'La cuenca de Fernreach está encendida. Lejos, al este, Tarnwater espera.'],
  ['Fernreach', 'Fernreach'],
  ['Tarnwater', 'Tarnwater'],
  ['Emberlow', 'Emberlow'],
  ["Fernreach. The road runs east through Tarnwater to Emberlow. Stand on a beacon to open a region's full colour.", 'Fernreach. El camino va hacia el este, por Tarnwater, hasta Emberlow. Párate sobre una baliza para abrir todo el color de una región.'],
  ['Keeper', 'Guardián'],
  ['The basin is burning. I have not seen the meadow so loud with colour since I was small.', 'La cuenca arde. No veía el prado tan ruidoso de color desde que era pequeño.'],
  ['Back already? The basin is still dark. Follow the causeway north and stand in it.', '¿Ya de vuelta? La cuenca sigue a oscuras. Sigue la calzada hacia el norte y párate en ella.'],
  ['I keep the old signal basin at the end of this causeway. Nothing has burned in it for years.', 'Cuido la vieja cuenca de señales al final de esta calzada. Hace años que nada arde en ella.'],
  ['Light it, and the whole of Fernreach remembers its colours. Take this lamp; reeds burn slowly.', 'Enciéndela y todo Fernreach recordará sus colores. Toma esta lámpara; las cañas arden despacio.'],
  ['You walk the shore as if no one had ever bested you. Let the tarn judge that.', 'Caminas por la orilla como si nadie te hubiera vencido nunca. Que el lago lo juzgue.'],
  ['Fair fishing. The tarn keeps its colours for those who earn them.', 'Buena pesca. El lago guarda sus colores para quien los gana.'],
  ['Hearth', 'Hogar'],
  ['Pinned to a roof beam: "Trim the wick short and a reed lamp burns the whole night. Latch the door when you leave."', 'Clavado en una viga del techo: "Corta la mecha y una lámpara de junco arde toda la noche. Echa el cerrojo al salir."'],
  ['You trim the wick and sit by the lamp a while. Your party is whole again, and this is where you will wake if a battle goes badly.', 'Cortas la mecha y te sientas un rato junto a la lámpara. Tu grupo está entero otra vez, y aquí despertarás si una batalla sale mal.'],
]) T(en, es);
