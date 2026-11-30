// What the starter adds to project.json beyond the hand-made part: moves, creatures, items, flags,
// encounter tables, tasks and the events that tie the maps together. The ids listed in OWNED are the
// generator's: `games/starter/build/build.mjs` replaces exactly those entries and leaves every other entry of
// project.json where the hand-made project has it. Text goes through `T` (spanish.mjs) so every
// line carries its Spanish.

import { T } from './spanish.mjs';
import { CINDERSTAIR, GLASSWELL, LANTERNFORD, MEADOW, REEDWAY } from './layout.mjs';

const beacon = ([x, y]) => `beacon:${x},${y}`;
const say = (pages, speaker) => ({ do: 'say', pages, ...(speaker ? { speaker } : {}) });
const deed = ([x, y]) => ({ do: 'deed', kind: 'task', place: { x, y }, radius: 1, amount: 1 });

// ---- Moves: one for each hue the creatures carry ----------------------------------

export const MOVES = [
  { id: 'glint-dart', name: T('Glint Dart', 'Dardo de destello'), hue: 56, power: 45, accuracy: 95, category: 'surge', uses: 25 },
  { id: 'sedge-snap', name: T('Sedge Snap', 'Chasquido de juncia'), hue: 92, power: 45, accuracy: 95, category: 'strike', uses: 25 },
  { id: 'mire-wash', name: T('Mire Wash', 'Lavado de cieno'), hue: 170, power: 45, accuracy: 90, category: 'surge', uses: 25, effects: [{ kind: 'lower', stat: 'force', amount: 1 }] },
  { id: 'dusk-flutter', name: T('Dusk Flutter', 'Aleteo crepuscular'), hue: 252, power: 40, accuracy: 100, category: 'surge', uses: 25, effects: [{ kind: 'raise', stat: 'pace', amount: 1 }] },
  { id: 'thorn-snarl', name: T('Thorn Snarl', 'Gruñido de espinas'), hue: 300, power: 50, accuracy: 90, category: 'strike', uses: 20, effects: [{ kind: 'lower', stat: 'guard', amount: 1 }] },
  { id: 'slag-slam', name: T('Slag Slam', 'Golpe de escoria'), hue: 350, power: 60, accuracy: 85, category: 'strike', uses: 15, effects: [{ kind: 'recoil', amount: 25 }] },
  { id: 'hedge-brace', name: T('Hedge Brace', 'Defensa de seto'), hue: 300, power: 0, accuracy: 100, category: 'support', uses: 15, effects: [{ kind: 'raise', stat: 'guard', amount: 2 }] },
  { id: 'sun-mend', name: T('Sun Mend', 'Remedio solar'), hue: 56, power: 0, accuracy: 100, category: 'support', uses: 10, effects: [{ kind: 'mend', amount: 40 }] },
];

// ---- Creatures, round the hue wheel with the hand-made five --------------------------
// Hues: mistling none, cindrel 24, sunnet 56, sedgewren 92, fernwick and canopant 128, reedling and waderon 170,
// brookit 208, duskmoth 252, thistlemaw 300, kilnback 350.

export const SPECIES = [
  { id: 'sunnet', name: T('Sunnet', 'Sunnet'), hue: 56, stats: { vigor: 41, force: 50, guard: 38, pace: 60 }, moves: ['nudge', 'glint-dart', 'sun-mend'], learnset: [{ level: 14, move: 'frond-lash' }], yield: 45 },
  { id: 'sedgewren', name: T('Sedgewren', 'Sedgewren'), hue: 92, stats: { vigor: 38, force: 46, guard: 42, pace: 62 }, moves: ['nudge', 'sedge-snap'], learnset: [{ level: 7, move: 'dusk-flutter' }, { level: 13, move: 'glint-dart' }], yield: 45 },
  {
    id: 'reedling', name: T('Reedling', 'Reedling'), hue: 170, stats: { vigor: 43, force: 44, guard: 46, pace: 50 }, moves: ['nudge', 'mire-wash'], learnset: [{ level: 8, move: 'cold-spill' }, { level: 12, move: 'sedge-snap' }], yield: 50,
    becomes: { species: 'waderon', level: 16, attunement: { stage: 'mono', share: 0.6 } },
  },
  { id: 'waderon', name: T('Waderon', 'Waderon'), hue: 170, stats: { vigor: 66, force: 62, guard: 66, pace: 58 }, moves: ['nudge', 'mire-wash'], learnset: [{ level: 20, move: 'thorn-snarl' }], yield: 90 },
  { id: 'duskmoth', name: T('Duskmoth', 'Duskmoth'), hue: 252, stats: { vigor: 36, force: 44, guard: 36, pace: 70 }, moves: ['nudge', 'dusk-flutter'], learnset: [{ level: 10, move: 'thorn-snarl' }], yield: 50 },
  { id: 'thistlemaw', name: T('Thistlemaw', 'Thistlemaw'), hue: 300, stats: { vigor: 52, force: 55, guard: 55, pace: 35 }, moves: ['nudge', 'thorn-snarl', 'hedge-brace'], learnset: [{ level: 15, move: 'slag-slam' }], yield: 55 },
  { id: 'kilnback', name: T('Kilnback', 'Kilnback'), hue: 350, stats: { vigor: 50, force: 60, guard: 60, pace: 30 }, moves: ['nudge', 'slag-slam'], learnset: [{ level: 9, move: 'coal-breath' }, { level: 16, move: 'hedge-brace' }], yield: 60 },
];

export const ITEMS = [
  { id: 'sun-tonic', name: T('Sun Tonic', 'Tónico de sol'), kind: 'tonic', amount: 45, description: T('Warm honey-water in a clay cup. Restores 45 vigor.', 'Agua de miel tibia en una taza de barro. Restaura 45 de vigor.') },
  { id: 'thorn-stone', name: T('Thorn Stone', 'Piedra de espino'), kind: 'whetstone', stat: 'guard', amount: 1, description: T('A hedge thorn set in pitch. Guard up one step for the battle.', 'Una espina de seto engastada en pez. La guardia sube un escalón durante el combate.') },
];

// ---- Rules: the balance of the first hours --------------------------------------------------------
// The party begins at level 3 with one creature, and the first meadow's wild creatures reach level 5, so a plain
// walk lost thirteen battles to them. Foes hit for four fifths of their damage (`foeDamage`, a rule of
// docs/PROJECT_FORMAT.md#rules), which keeps the start at level 3 and a loss possible.
export const RULES = { foeDamage: 80 };

// ---- Encounters: one table for each patch of tall grass the new maps paint -----------

export const ENCOUNTERS = [
  { zone: 4, chance: 0.12, entries: [{ species: 'reedling', weight: 6, level: { min: 3, max: 6 } }, { species: 'sedgewren', weight: 3, level: { min: 3, max: 5 } }, { species: 'mistling', weight: 2, level: { min: 3, max: 5 } }] },
  { zone: 5, chance: 0.2, entries: [{ species: 'thistlemaw', weight: 6, level: { min: 5, max: 8 } }, { species: 'duskmoth', weight: 3, level: { min: 5, max: 7 } }, { species: 'sedgewren', weight: 1, level: { min: 4, max: 6 } }] },
  { zone: 6, chance: 0.12, entries: [{ species: 'sunnet', weight: 6, level: { min: 4, max: 7 } }, { species: 'sedgewren', weight: 3, level: { min: 4, max: 6 } }, { species: 'mistling', weight: 2, level: { min: 4, max: 6 } }] },
  { zone: 7, chance: 0.12, entries: [{ species: 'kilnback', weight: 6, level: { min: 7, max: 10 } }, { species: 'cindrel', weight: 3, level: { min: 6, max: 9 } }, { species: 'duskmoth', weight: 2, level: { min: 6, max: 8 } }] },
];

// ---- Flags -------------------------------------------------------------------------------

export const FLAGS = [
  ...['hearth-tended', 'tarn-lit', 'ember-lit', 'reed-lit', 'hedge-lit', 'lamps-lit', 'stair-lit', 'heron-beaten', 'gardener-beaten', 'hawker-beaten', 'scout-beaten', 'kiln-beaten', 'gate-open', 'pillars-solved', 'journey-complete'].map(id => ({ id, kind: 'flag' })),
  { id: 'pillar-step', kind: 'counter' },
];

// ---- Tasks: one for each region of every map (the ending is the last map's) ----------------

const task = (id, name, region, when, where, line) => ({ id, name, region, when, done: [deed(where), say([line])] });
const flag = id => ({ flag: id });

const RAW_TASKS = [
  task('tend-hearth', T('Tend the hearth', 'Atender el hogar'), 'Hearth', flag('hearth-tended'), [7, 7], T('The hut warms through, wall by wall, and the hearth glows.', 'La cabaña se calienta pared por pared, y el hogar brilla.')),
  task('still-the-tarn', T('Still the Tarnwater', 'Aquietar Tarnwater'), 'Tarnwater', { all: [flag('tarn-angler-beaten'), flag('tarn-lit')] }, MEADOW.tarnBeacon, T('Tarnwater settles. Its colours rise like a held breath let go.', 'Tarnwater se aquieta. Sus colores suben como un aliento contenido que se suelta.')),
  task('kindle-emberlow', T('Kindle the Emberlow lamp', 'Encender la lámpara de Emberlow'), 'Emberlow', flag('ember-lit'), MEADOW.emberBeacon, T('Emberlow glows from edge to edge, like a coal blown on.', 'Emberlow brilla de borde a borde, como una brasa avivada.')),
  task('ford-reedway', T('Ford the Reedway', 'Cruzar el Reedway'), 'Reedway', { all: [flag('heron-beaten'), flag('reed-lit')] }, REEDWAY.beacon, T('The Reedway is crossed, and every reed in it remembers its colour.', 'El Reedway está cruzado, y cada junco recuerda su color.')),
  task('heart-of-the-hedge', T('Reach the heart of the hedge', 'Llegar al corazón del seto'), 'Hedgeknot', flag('hedge-lit'), REEDWAY.mazeBeacon, T('The hedge knot unfolds in colour, from its heart to its last leaf.', 'El nudo de setos se despliega en color, desde su corazón hasta su última hoja.')),
  task('light-the-lanterns', T('Light the Lanternford lamps', 'Encender los faroles de Lanternford'), 'Lanternford', flag('lamps-lit'), LANTERNFORD.beacon, T('Lanternford shines from its street corners to its garden walls.', 'Lanternford brilla desde sus esquinas hasta los muros de sus huertos.')),
  task('climb-the-stair', T('Walk the Cinderstair', 'Recorrer la Cinderstair'), 'Cinderstair', { all: [flag('kiln-beaten'), flag('stair-lit')] }, CINDERSTAIR.beacon, T('The Cinderstair glows from its first step to its last.', 'La Cinderstair brilla desde su primer escalón hasta el último.')),
];

/** What the journal says to do next for each task, in both languages. */
const HINTS = {
  'tend-hearth': T('Go into the hut and tend the hearth.', 'Entra en la cabaña y atiende el hogar.'),
  'still-the-tarn': T('Beat the angler by the water, then light the Tarnwater lamp.', 'Vence al pescador junto al agua y enciende la lámpara de Tarnwater.'),
  'kindle-emberlow': T('Light the lamp in Emberlow.', 'Enciende la lámpara de Emberlow.'),
  'ford-reedway': T('Beat the heron-keeper, then light the reed lamp.', 'Vence al guardián de las garzas y enciende la lámpara de caña.'),
  'heart-of-the-hedge': T('Find the lamp at the heart of the hedge maze.', 'Busca la lámpara en el corazón del laberinto de setos.'),
  'light-the-lanterns': T('Light every lamp along the lamp row of Lanternford.', 'Enciende todas las lámparas de la hilera de Lanternford.'),
  'climb-the-stair': T('Beat the kiln warden, then light the lamp at the top of the stair.', 'Vence al guardián del horno y enciende la lámpara de lo alto de la escalera.'),
};

export const TASKS = RAW_TASKS.map(t => ({ ...t, ...(HINTS[t.id] === undefined ? {} : { hint: HINTS[t.id] }) }));

/** The tasks the ending asks for: the hand-made Fernreach task and every task above. */
export const MAIN_TASKS = ['light-fernreach', ...TASKS.map(t => t.id)];

// ---- Events ------------------------------------------------------------------------------

const lit = (id, map, at, flagId, line) => ({ id, map, trigger: { kind: 'flag', flag: beacon(at) }, steps: [{ do: 'set', flag: flagId }, say([line])] });

/** The three worn stones of Lamp Row, in the order they must be stepped on: each is the tile south of its pillar. */
export const DISCS = LANTERNFORD.pillarOrder.map(id => {
  const pillar = LANTERNFORD.pillars.find(p => p.id === id);
  return { id, disc: [pillar.x, pillar.y + 1] };
});

const [first, second, third] = DISCS;

export const EVENTS = [
  // Fernreach's task only opens a circle; this makes the whole region gleam, as every other region's task does.
  { id: 'fernreach-gleams', trigger: { kind: 'flag', flag: 'fernreach-awake' }, steps: [deed(MEADOW.fernBeacon)] },
  { id: 'hearth-tended-event', map: 'hut', trigger: { kind: 'interact', entity: 'hearth-note' }, steps: [{ do: 'set', flag: 'hearth-tended' }] },
  lit('tarn-lamp', 'meadow', MEADOW.tarnBeacon, 'tarn-lit', T('The Tarnwater lamp catches, and the water answers with a long blue shimmer.', 'La lámpara de Tarnwater prende, y el agua responde con un largo destello azul.')),
  lit('ember-lamp', 'meadow', MEADOW.emberBeacon, 'ember-lit', T('The Emberlow lamp catches, and the far ridge glows like a coal.', 'La lámpara de Emberlow prende, y la cresta lejana brilla como una brasa.')),
  lit('reed-lamp-lit', 'reedway', REEDWAY.beacon, 'reed-lit', T('The reed lamp wakes. The marsh breathes out, green and slow.', 'La lámpara de caña despierta. El pantano exhala, verde y lento.')),
  lit('hedge-lamp', 'reedway', REEDWAY.mazeBeacon, 'hedge-lit', T('The lamp at the heart of the hedge wakes, and the whole knot turns violet round you.', 'La lámpara del corazón del seto despierta, y todo el nudo se vuelve violeta a tu alrededor.')),
  lit('stair-lamp', 'cinderstair', CINDERSTAIR.beacon, 'stair-lit', T('The stair lamp wakes, and the ash glows red along the whole climb.', 'La lámpara de la escalera despierta, y la ceniza brilla roja a lo largo de toda la subida.')),
  {
    id: 'heron-gift', map: 'reedway', trigger: { kind: 'flag', flag: 'heron-beaten' },
    steps: [say([T('The watcher presses a burr stone into your hand. "Rub it on a claw before a hard fight. The hedge south of here bites."', 'La vigilante te pone una piedra de abrojo en la mano. "Frótala en una garra antes de un combate duro. El seto del sur muerde."')], T('Watcher', 'Vigilante')), { do: 'give', item: 'burr-stone' }],
  },
  // Lamp Row: the stones must be stepped on lowest pillar first. Any wrong stone sets the count back to nothing.
  { id: 'row-first-stone', map: 'lanternford', trigger: { kind: 'enter', x: first.disc[0], y: first.disc[1] }, steps: [{ do: 'set', flag: 'pillar-step', value: 1 }] },
  {
    id: 'row-second-stone', map: 'lanternford', trigger: { kind: 'enter', x: second.disc[0], y: second.disc[1] },
    steps: [{ do: 'set', flag: 'pillar-step', value: 2, when: { flag: 'pillar-step', op: '==', value: 1 } }, { do: 'end', when: { flag: 'pillar-step', op: '==', value: 2 } }, { do: 'set', flag: 'pillar-step', value: 0 }],
  },
  {
    id: 'row-third-stone', map: 'lanternford', trigger: { kind: 'enter', x: third.disc[0], y: third.disc[1] }, when: { flag: 'pillars-solved', value: false },
    steps: [
      { do: 'set', flag: 'pillar-step', value: 0, when: { flag: 'pillar-step', op: '!=', value: 2 } },
      { do: 'end', when: { flag: 'pillar-step', op: '==', value: 0 } },
      { do: 'set', flag: 'pillar-step', value: 3 },
      { do: 'set', flag: 'pillars-solved' },
      say([T('The three pillars hum in turn, lowest to highest. A stone drawer slides out at the foot of the tallest one, with a thorn stone and two sun tonics in it.', 'Los tres pilares zumban uno tras otro, del más bajo al más alto. Al pie del más alto se desliza un cajón de piedra con una piedra de espino y dos tónicos de sol.')]),
      { do: 'give', item: 'thorn-stone' },
      { do: 'give', item: 'sun-tonic', count: 2 },
    ],
  },
  {
    id: 'journey-end', map: 'glasswell', trigger: { kind: 'interact', entity: 'great-lens' }, when: { all: MAIN_TASKS.map(id => flag(`task:${id}`)) },
    steps: [
      say([
        T('You lay both hands on the great lens, and it is cold as deep water.', 'Pones ambas manos sobre la gran lente, y está fría como agua profunda.'),
        T('A pale light climbs the glass. One by one the places you lit answer it: the hearth, the three basins of the meadow, the marsh and its hedge, the lamps of Lanternford, the kiln road.', 'Una luz pálida sube por el cristal. Una a una responden los lugares que encendiste: el hogar, las tres cuencas del prado, el pantano y su seto, los faroles de Lanternford, el camino del horno.'),
      ]),
      { do: 'set', flag: 'journey-complete' },
      deed(GLASSWELL.lens),
      say([
        T('The lens clears. Every colour you carried through the fog comes back at once, and the whole land gleams.', 'La lente se aclara. Todos los colores que cargaste a través de la niebla vuelven de golpe, y toda la tierra reluce.'),
        T('The road home is yours now. Walk it from above or on the ground; it is the same road.', 'El camino a casa ya es tuyo. Recórrelo desde arriba o a ras de suelo; es el mismo camino.'),
      ]),
    ],
  },
];

// ---- What the generator owns ------------------------------------------------------------------

/** Ids of the project.json entries this generator writes; every other entry is the hand-made project's. */
export const OWNED = {
  moves: MOVES.map(m => m.id),
  species: SPECIES.map(s => s.id),
  items: ITEMS.map(i => i.id),
  encounters: ENCOUNTERS.map(e => e.zone),
  flags: FLAGS.map(f => f.id),
  tasks: TASKS.map(t => t.id),
  events: EVENTS.map(e => e.id),
};
