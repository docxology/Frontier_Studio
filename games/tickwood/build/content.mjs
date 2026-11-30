// What Tickwood says, fights with and counts: moves, creatures, items, flags, encounter tables, tasks, the events that
// tie the maps together, and the dials and gongs of the three shrines. Every line of text goes through `T` (text.mjs),
// so every line carries its Spanish and French, and the build fails for one without.

import { T } from './text.mjs';
import { ESCAPEMENT, EYE, HOLLOW, PLAN, SHOULDER } from './layout.mjs';

const beacon = ([x, y]) => `beacon:${x},${y}`;
const say = (pages, speaker) => ({ do: 'say', pages, ...(speaker ? { speaker } : {}) });
const flag = (id, value) => (value === undefined ? { flag: id } : { flag: id, value });
const cmp = (id, op, value) => ({ flag: id, op, value });
const fill = ([x, y]) => ({ do: 'deed', kind: 'task', place: { x, y }, radius: 1, amount: 1 });

// ---- Moves: one for each hue the creatures carry, and two with no hue -------------------------------

export const MOVES = [
  { id: 'scuff', name: T('Scuff', 'Rasguño', 'Éraflure'), hue: null, power: 35, accuracy: 100, category: 'strike', uses: 35 },
  { id: 'idle-whir', name: T('Idle Whir', 'Zumbido ocioso', 'Ronronnement'), hue: null, power: 0, category: 'support', uses: 12, effects: [{ kind: 'raise', stat: 'guard', amount: 1, target: 'self' }] },
  { id: 'rust-bite', name: T('Rust Bite', 'Mordisco de óxido', 'Morsure de rouille'), hue: 20, power: 50, accuracy: 95, category: 'strike', uses: 25, effects: [{ kind: 'lower', stat: 'guard', amount: 1, target: 'foe' }] },
  { id: 'overclock', name: T('Overclock', 'Sobrecarga', 'Surrégime'), hue: 20, power: 0, accuracy: 100, category: 'support', uses: 8, effects: [{ kind: 'raise', stat: 'force', amount: 2, target: 'self' }, { kind: 'lower', stat: 'guard', amount: 1, target: 'self' }] },
  { id: 'flicker-sting', name: T('Flicker Sting', 'Aguijón titilante', 'Piqûre vacillante'), hue: 45, power: 45, accuracy: 100, category: 'surge', uses: 25, effects: [{ kind: 'raise', stat: 'pace', amount: 1, target: 'self' }] },
  { id: 'lichen-lash', name: T('Lichen Lash', 'Latigazo de liquen', 'Coup de lichen'), hue: 95, power: 45, accuracy: 95, category: 'strike', uses: 25, effects: [{ kind: 'lower', stat: 'force', amount: 1, target: 'foe' }] },
  { id: 'cog-whirl', name: T('Cog Whirl', 'Remolino de engranaje', "Tourbillon d'engrenage"), hue: 140, power: 50, accuracy: 90, category: 'surge', uses: 20 },
  { id: 'sprout-mend', name: T('Sprout Mend', 'Remedio de brote', 'Soin de pousse'), hue: 140, power: 0, category: 'support', uses: 10, effects: [{ kind: 'mend', amount: 40, target: 'self' }] },
  { id: 'oil-slick', name: T('Oil Slick', 'Mancha de aceite', "Nappe d'huile"), hue: 195, power: 40, accuracy: 90, category: 'surge', uses: 25, effects: [{ kind: 'lower', stat: 'pace', amount: 2, target: 'foe' }] },
  { id: 'tide-shear', name: T('Tide Shear', 'Cizalla de marea', 'Cisaille de marée'), hue: 225, power: 55, accuracy: 85, category: 'strike', uses: 18, effects: [{ kind: 'recoil', amount: 20 }] },
  { id: 'pylon-hum', name: T('Pylon Hum', 'Zumbido de pilón', 'Bourdonnement de pylône'), hue: 275, power: 0, category: 'support', uses: 15, effects: [{ kind: 'raise', stat: 'guard', amount: 2, target: 'self' }, { kind: 'lower', stat: 'pace', amount: 1, target: 'self' }] },
  { id: 'plum-pulse', name: T('Plum Pulse', 'Pulso ciruela', 'Pulsation prune'), hue: 320, power: 55, accuracy: 90, category: 'surge', uses: 20, effects: [{ kind: 'lower', stat: 'force', amount: 1, target: 'foe' }] },
  { id: 'ember-spring', name: T('Ember Spring', 'Muelle de brasa', 'Ressort de braise'), hue: 350, power: 60, accuracy: 85, category: 'strike', uses: 15, effects: [{ kind: 'recoil', amount: 25 }] },
];

// ---- Creatures: twelve round the hue wheel, one with no hue, and a line of three forms ------------------

const sp = (id, name, hue, stats, moves, extra = {}) => ({ id, name: T(name, name, name), hue, stats, moves, ...extra });

export const SPECIES = [
  sp('paletick', 'Paletick', null, { vigor: 42, force: 36, guard: 38, pace: 48 }, ['scuff', 'idle-whir'], { learnset: [{ level: 6, move: 'rust-bite' }], yield: 30 }),
  sp('rustnib', 'Rustnib', 20, { vigor: 40, force: 54, guard: 40, pace: 56 }, ['scuff', 'rust-bite', 'overclock'], { learnset: [{ level: 12, move: 'flicker-sting' }], yield: 45 }),
  sp('brassmoth', 'Brassmoth', 45, { vigor: 38, force: 46, guard: 36, pace: 64 }, ['scuff', 'flicker-sting'], { learnset: [{ level: 11, move: 'lichen-lash' }], yield: 45 }),
  sp('lichwhirl', 'Lichwhirl', 95, { vigor: 44, force: 46, guard: 46, pace: 52 }, ['scuff', 'lichen-lash'], { learnset: [{ level: 8, move: 'flicker-sting' }], yield: 45 }),
  sp('cogsprout', 'Cogsprout', 140, { vigor: 44, force: 44, guard: 48, pace: 46 }, ['scuff', 'cog-whirl', 'sprout-mend'], { learnset: [{ level: 9, move: 'lichen-lash' }], yield: 45, becomes: { species: 'cogbloom', level: 14, attunement: { stage: 'mono', share: 0.5 } } }),
  sp('cogbloom', 'Cogbloom', 140, { vigor: 58, force: 56, guard: 60, pace: 52 }, ['scuff', 'cog-whirl', 'sprout-mend'], { learnset: [{ level: 18, move: 'oil-slick' }], yield: 70, becomes: { species: 'cogcrown', level: 26, attunement: { stage: 'spectrum', share: 0.4 } } }),
  sp('cogcrown', 'Cogcrown', 140, { vigor: 74, force: 70, guard: 74, pace: 60 }, ['cog-whirl', 'sprout-mend', 'overclock'], { learnset: [{ level: 30, move: 'tide-shear' }], yield: 110 }),
  sp('oilskink', 'Oilskink', 195, { vigor: 42, force: 44, guard: 50, pace: 54 }, ['scuff', 'oil-slick'], { learnset: [{ level: 10, move: 'ember-spring' }], yield: 50, becomes: { species: 'tidevane', level: 12, attunement: { stage: 'sketch', share: 0.5 } } }),
  sp('tidevane', 'Tidevane', 225, { vigor: 56, force: 58, guard: 54, pace: 58 }, ['oil-slick', 'tide-shear'], { learnset: [{ level: 20, move: 'plum-pulse' }], yield: 75 }),
  sp('pyloncap', 'Pyloncap', 275, { vigor: 52, force: 50, guard: 58, pace: 34 }, ['scuff', 'pylon-hum'], { learnset: [{ level: 13, move: 'plum-pulse' }], yield: 55, becomes: { species: 'plumdyne', attunement: { stage: 'metallic', share: 0.3 } } }),
  sp('plumdyne', 'Plumdyne', 320, { vigor: 50, force: 54, guard: 48, pace: 56 }, ['scuff', 'plum-pulse'], { learnset: [{ level: 15, move: 'pylon-hum' }], yield: 55 }),
  sp('embergear', 'Embergear', 350, { vigor: 50, force: 62, guard: 52, pace: 36 }, ['scuff', 'ember-spring'], { learnset: [{ level: 16, move: 'rust-bite' }], yield: 60 }),
];

// ---- Items: one of every kind ---------------------------------------------------------------------------

export const ITEMS = [
  { id: 'oil-cup', name: T('Oil Cup', 'Taza de aceite', "Tasse d'huile"), kind: 'tonic', amount: 30, description: T('Clean oil in a tin cup. Restores 30 vigor.', 'Aceite limpio en una taza de lata. Restaura 30 de vigor.', "De l'huile propre dans une tasse en fer-blanc. Rend 30 de vigueur.") },
  { id: 'bright-oil', name: T('Bright Oil', 'Aceite brillante', 'Huile claire'), kind: 'tonic', amount: 60, description: T('Oil that has seen a plateau lamp. Restores 60 vigor.', 'Aceite que ha visto la lámpara de una meseta. Restaura 60 de vigor.', "Une huile qui a vu la lampe d'un plateau. Rend 60 de vigueur.") },
  { id: 'grip-wedge', name: T('Grip Wedge', 'Cuña de agarre', "Cale d'adhérence"), kind: 'whetstone', stat: 'guard', amount: 1, description: T('A brass wedge for a claw. Guard up one step for the battle.', 'Una cuña de latón para una garra. La guardia sube un escalón durante el combate.', "Une cale de laiton pour une griffe. La garde monte d'un cran pendant le combat.") },
  { id: 'spark-wedge', name: T('Spark Wedge', 'Cuña de chispas', "Cale d'étincelles"), kind: 'whetstone', stat: 'force', amount: 2, description: T('Strikes sparks off a claw. Force up two steps for the battle.', 'Saca chispas de una garra. La fuerza sube dos escalones durante el combate.', "Fait jaillir des étincelles d'une griffe. La force monte de deux crans pendant le combat.") },
  { id: 'clear-lens', name: T('Clear Lens', 'Lente clara', 'Verre clair'), kind: 'lens-filter', amount: 10, description: T('A spare pane for the lens. Wild creatures settle a little easier under it.', 'Un cristal de repuesto para la lente. Las criaturas salvajes se calman un poco más bajo él.', "Un verre de rechange pour la lentille. Les créatures sauvages se calment un peu mieux dessous.") },
  { id: 'winding-key', name: T('Winding Key', 'Llave de cuerda', 'Clé de remontage'), kind: 'key', description: T("A winder's key. It opens nothing by itself, but people ask to see it.", 'La llave de un remontador. No abre nada por sí sola, pero la gente pide verla.', "La clé d'un remonteur. Elle n'ouvre rien seule, mais on demande à la voir.") },
  { id: 'plan-seal', name: T('Plan Seal', 'Sello del Plano', 'Sceau du Plan'), kind: 'key', description: T('A violet seal, warm from the court that gave it.', 'Un sello violeta, tibio de la corte que lo dio.', 'Un sceau violet, encore tiède de la cour qui le donna.') },
  { id: 'shoulder-seal', name: T('Shoulder Seal', 'Sello del Hombro', "Sceau de l'Épaule"), kind: 'key', description: T('A teal seal, cool from the garden that gave it.', 'Un sello turquesa, fresco del jardín que lo dio.', 'Un sceau turquoise, frais du jardin qui le donna.') },
  { id: 'eye-seal', name: T('Eye Seal', 'Sello del Ojo', 'Sceau du Regard'), kind: 'key', description: T('A rose seal, bright from the halls that gave it.', 'Un sello rosa, brillante de las salas que lo dieron.', 'Un sceau rose, brillant des salles qui le donnèrent.') },
];

// ---- Encounters: a table for each patch of fern ----------------------------------------------------------

const entry = (species, weight, min, max) => ({ species, weight, level: { min, max } });

export const ENCOUNTERS = [
  { zone: 1, chance: 0.14, entries: [entry('cogsprout', 6, 2, 5), entry('paletick', 4, 2, 4), entry('lichwhirl', 3, 3, 5)] },
  { zone: 2, chance: 0.12, entries: [entry('brassmoth', 6, 4, 7), entry('rustnib', 4, 4, 7), entry('paletick', 1, 3, 5)] },
  { zone: 3, chance: 0.1, entries: [entry('oilskink', 6, 5, 8), entry('embergear', 2, 6, 8), entry('tidevane', 1, 8, 10)] },
  { zone: 4, chance: 0.2, entries: [entry('pyloncap', 6, 6, 9), entry('plumdyne', 2, 7, 9), entry('paletick', 1, 5, 7)] },
  { zone: 5, chance: 0.16, entries: [entry('plumdyne', 5, 6, 9), entry('cogbloom', 2, 10, 12), entry('lichwhirl', 3, 6, 8)] },
];

// ---- Flags and counters -----------------------------------------------------------------------------------

const SHRINES = ['plan', 'shoulder', 'eye'];

export const FLAGS = [
  ...['met-elder', 'mossgear-lit', 'gantry-lit', 'mere-lit', 'last-lit', 'ferrier-beaten', 'tallyman-beaten', 'drover-beaten', 'plate-stirred', 'plan-seen', 'shoulder-seen', 'gate-open', 'journey-complete', ...SHRINES.map(s => `${s}-solved`)].map(id => ({ id, kind: 'flag' })),
  { id: 'talks', kind: 'counter' },
  ...SHRINES.flatMap(s => [1, 2, 3].map(i => ({ id: `${s}-d${i}`, kind: 'counter', initial: 1 }))),
  ...SHRINES.map(s => ({ id: `${s}-hits`, kind: 'counter', initial: 0 })),
];

// ---- The dials and the gong of a shrine -----------------------------------------------------------------

const marks = n => [T('The dial turns to one mark.', 'El dial gira a una marca.', 'Le cadran tourne sur une marque.'), T('The dial turns to two marks.', 'El dial gira a dos marcas.', 'Le cadran tourne sur deux marques.'), T('The dial turns to three marks.', 'El dial gira a tres marcas.', 'Le cadran tourne sur trois marques.')][n - 1];

/** The script of dial `i` (1 to 3) of a shrine: it cycles through one, two and three marks and goes still once the seal has opened. */
export function dialScript(shrine, i) {
  const d = `${shrine}-d${i}`;
  return [
    { when: flag(`${shrine}-solved`), steps: [say([T('The dial is still. The seal has opened.', 'El dial está quieto. El sello se ha abierto.', 'Le cadran est immobile. Le sceau s\'est ouvert.')])] },
    { when: cmp(d, '>=', 3), steps: [{ do: 'set', flag: d, value: 1 }, say([marks(1)])] },
    { when: cmp(d, '==', 2), steps: [{ do: 'set', flag: d, value: 3 }, say([marks(3)])] },
    { when: cmp(d, '<', 2), steps: [{ do: 'set', flag: d, value: 2 }, say([marks(2)])] },
  ];
}

/** The script of the gong of a shrine: it counts the dials that show the right number of marks and says how many. */
export function gongScript(shrine, code) {
  const hits = `${shrine}-hits`;
  return [
    { when: flag(`${shrine}-solved`), steps: [say([T('The gong hums softly. Its work is done.', 'El gong zumba suavemente. Su trabajo está hecho.', 'Le gong bourdonne doucement. Sa tâche est faite.')])] },
    {
      steps: [
        { do: 'set', flag: hits, value: 0 },
        ...code.map((n, i) => ({ do: 'add', flag: hits, amount: 1, when: cmp(`${shrine}-d${i + 1}`, '==', n) })),
        { do: 'say', pages: [T('No note rings true.', 'Ninguna nota suena afinada.', "Aucune note ne sonne juste.")], when: cmp(hits, '<=', 0) },
        { do: 'say', pages: [T('One note rings true.', 'Una nota suena afinada.', 'Une note sonne juste.')], when: cmp(hits, '==', 1) },
        { do: 'say', pages: [T('Two notes ring true.', 'Dos notas suenan afinadas.', 'Deux notes sonnent juste.')], when: cmp(hits, '==', 2) },
        { do: 'set', flag: `${shrine}-solved`, when: cmp(hits, '>', 2) },
        { do: 'say', pages: [T('All three notes ring true, and the gong sings.', 'Las tres notas suenan afinadas, y el gong canta.', 'Les trois notes sonnent juste, et le gong chante.')], when: cmp(hits, '>', 2) },
      ],
    },
  ];
}

// ---- Tasks: one for each region of every map; the Escapement's is the ending ---------------------------------

const task = (id, name, region, when, where, line, give) => ({ id, name, region, when, done: [fill(where), ...(give ? [{ do: 'give', item: give }] : []), say([line])] });

const RAW_TASKS = [
  { id: 'first-words', name: T('Meet the elder', 'Conocer a la anciana', "Rencontrer l'ancienne"), region: null, when: flag('met-elder'), done: [say([T('The elder nods. You are a winder now, or near enough.', 'La anciana asiente. Ya casi eres de los nuestros.', "L'ancienne acquiesce. Tu es des nôtres, ou presque.")])] },
  task('wake-mossgear', T('Wake Mossgear', 'Despertar Mossgear', 'Réveiller Mossgear'), T('Mossgear', 'Mossgear', 'Mossgear'), { all: [flag('ferrier-beaten'), flag('mossgear-lit')] }, HOLLOW.mossBeacon,
    T('Mossgear stirs, cushion by cushion, and every tuft remembers its green.', 'Mossgear se agita, cojín a cojín, y cada mata recuerda su verde.', 'Mossgear s\'éveille, coussin après coussin, et chaque touffe se souvient de son vert.')),
  task('wake-brassfall', T('Wake Brassfall', 'Despertar Brassfall', 'Réveiller Brassfall'), T('Brassfall', 'Brassfall', 'Brassfall'), { all: [flag('tallyman-beaten'), flag('gantry-lit')] }, HOLLOW.gantryBeacon,
    T('Brassfall rings from plate to plate, gold under every boot.', 'Brassfall resuena de placa en placa, oro bajo cada bota.', 'Brassfall résonne de plaque en plaque, de l\'or sous chaque botte.')),
  task('wake-oilmere', T('Wake Oilmere', 'Despertar Oilmere', 'Réveiller Oilmere'), T('Oilmere', 'Oilmere', 'Oilmere'), { all: [flag('drover-beaten'), flag('mere-lit')] }, HOLLOW.mereBeacon,
    T('The Oilmere clears, and every dark pool turns the colour of the sky.', 'El Oilmere se aclara, y cada charco oscuro toma el color del cielo.', 'L\'Oilmere s\'éclaircit, et chaque mare sombre prend la couleur du ciel.')),
  task('seal-plan', T('Open the Plan Seal', 'Abrir el sello del Plano', 'Ouvrir le sceau du Plan'), T('Plan Court', 'Patio del Plano', 'Cour du Plan'), flag('plan-solved'), [PLAN.arrive[0], PLAN.arrive[1]],
    T('The court lets out its breath. Violet runs up every wall, and a seal drops into your hand.', 'El patio suelta el aliento. El violeta sube por cada muro, y un sello cae en tu mano.', 'La cour souffle. Le violet monte le long de chaque mur, et un sceau tombe dans ta main.'), 'plan-seal'),
  task('seal-shoulder', T('Open the Shoulder Seal', 'Abrir el sello del Hombro', "Ouvrir le sceau de l'Épaule"), T('Shoulder Garden', 'Jardín del Hombro', "Jardin de l'Épaule"), flag('shoulder-solved'), [SHOULDER.arrive[0], SHOULDER.arrive[1]],
    T('The garden shivers into colour, tablet by tablet, and a seal settles in your palm.', 'El jardín se estremece en color, tablilla a tablilla, y un sello se asienta en tu palma.', 'Le jardin frissonne de couleurs, tablette après tablette, et un sceau se pose dans ta paume.'), 'shoulder-seal'),
  task('seal-eye', T('Open the Eye Seal', 'Abrir el sello del Ojo', 'Ouvrir le sceau du Regard'), T('Eye Halls', 'Salas del Ojo', 'Salles du Regard'), flag('eye-solved'), [EYE.arrive[0], EYE.arrive[1]],
    T('Rose light floods the halls from their far ends, and a seal glows in your hand.', 'La luz rosa inunda las salas desde sus extremos, y un sello brilla en tu mano.', 'Une lumière rose inonde les salles depuis leurs bouts, et un sceau luit dans ta main.'), 'eye-seal'),
];

/** What the journal says to do next for each task. */
const HINTS = {
  'first-words': T('Talk to the elder in the hollow.', 'Habla con la anciana del hueco.', "Parle à l'ancienne dans le creux."),
  'wake-mossgear': T('Beat the ferrier, then light the Mossgear lamp.', 'Vence al herrador y enciende la lámpara de Mossgear.', 'Bats le maréchal, puis allume la lampe de Mossgear.'),
  'wake-brassfall': T('Beat the tallyman, then light the gantry lamp.', 'Vence al contador y enciende la lámpara de la pasarela.', 'Bats le pointeur, puis allume la lampe du portique.'),
  'wake-oilmere': T('Beat the drover, then light the mere lamp.', 'Vence al arriero y enciende la lámpara del lago.', 'Bats le meneur, puis allume la lampe de la mare.'),
  'seal-plan': T('Solve the Plan Court from above and take its seal.', 'Resuelve el patio del Plano desde arriba y toma su sello.', 'Résous la cour du Plan vue de dessus et prends son sceau.'),
  'seal-shoulder': T('Solve the Shoulder Garden from behind and take its seal.', 'Resuelve el jardín del Hombro desde atrás y toma su sello.', "Résous le jardin de l'Épaule vu de derrière et prends son sceau."),
  'seal-eye': T('Solve the Eye Halls with your own eyes and take the seal.', 'Resuelve las salas del Ojo con tus propios ojos y toma el sello.', 'Résous les salles du Regard avec tes propres yeux et prends le sceau.'),
};

export const TASKS = RAW_TASKS.map(t => ({ ...t, hint: HINTS[t.id] }));

/** The tasks the ending asks for. */
export const MAIN_TASKS = TASKS.map(t => t.id);

// ---- Events --------------------------------------------------------------------------------------------------

const lit = (id, map, at, flagId, line, extra = []) => ({ id, map, trigger: { kind: 'flag', flag: beacon(at) }, steps: [{ do: 'set', flag: flagId }, say([line]), ...extra] });
const gift = (id, flagId, speaker, line, items) => ({ id, map: 'hollow', trigger: { kind: 'flag', flag: flagId }, steps: [say([line], speaker), ...items.map(item => ({ do: 'give', item }))] });

export const EVENTS = [
  {
    id: 'opening', map: 'hollow', trigger: { kind: 'start' },
    steps: [
      { do: 'hide', entity: 'gate-lamp' },
      say([
        T('Tickwood has been silent since the Escapement stopped. Its trees are pylons and valves, and only the moss still grows.', 'Tickwood está en silencio desde que el Escapement se detuvo. Sus árboles son pilones y válvulas, y solo el musgo sigue creciendo.', "Tickwood est silencieux depuis que l'Escapement s'est arrêté. Ses arbres sont des pylônes et des vannes, et seule la mousse pousse encore."),
        T('You are a winder\'s apprentice, and you carry a tuning lens: look through it and a place remembers its colour.', 'Aprendes el oficio de remontador, y llevas una lente de afinar: mira a través de ella y un lugar recuerda su color.', "Tu apprends le métier de remonteur, et tu portes une lentille d'accord : regarde au travers et un lieu se souvient de sa couleur."),
      ]),
    ],
  },
  { id: 'elder-notes', map: 'hollow', trigger: { kind: 'interact', entity: 'elder' }, steps: [{ do: 'add', flag: 'talks', amount: 1 }, { do: 'set', flag: 'met-elder', when: { flag: 'met-elder', op: '!=', value: true } }] },
  {
    id: 'talkative', map: 'hollow', trigger: { kind: 'flag', flag: 'talks', is: 3 }, when: { any: [{ not: flag('journey-complete') }, flag('gate-open')] },
    steps: [say([T('The elder smiles. "You ask the same question three ways, apprentice. The answer is still the seals."', 'La anciana sonríe. "Preguntas lo mismo de tres maneras. La respuesta siguen siendo los sellos."', 'L\'ancienne sourit. « Tu poses la même question de trois façons. La réponse reste les sceaux. »')])],
  },
  lit('moss-lamp', 'hollow', HOLLOW.mossBeacon, 'mossgear-lit', T('The Mossgear lamp catches, and the moss around it breathes out, green and slow.', 'La lámpara de Mossgear prende, y el musgo a su alrededor exhala, verde y lento.', 'La lampe de Mossgear prend, et la mousse autour souffle, verte et lente.')),
  lit('gantry-lamp', 'hollow', HOLLOW.gantryBeacon, 'gantry-lit', T('The gantry lamp catches, and gold runs down the plateau to the plates below.', 'La lámpara de la pasarela prende, y el oro baja por la meseta hasta las placas.', 'La lampe du portique prend, et l\'or descend du plateau jusqu\'aux plaques.'),
    [{ do: 'deed', kind: 'bloom', place: { x: HOLLOW.gantryBeacon[0], y: HOLLOW.gantryBeacon[1] }, radius: 7, amount: 0.5 }]),
  lit('mere-lamp', 'hollow', HOLLOW.mereBeacon, 'mere-lit', T('The mere lamp catches, and a long violet shimmer crosses the oil.', 'La lámpara del lago prende, y un largo destello violeta cruza el aceite.', 'La lampe de la mare prend, et un long reflet violet traverse l\'huile.')),
  lit('escapement-lamp', 'escapement', ESCAPEMENT.beacon, 'last-lit', T('The last lamp catches, and the road to the Escapement glows under your feet.', 'La última lámpara prende, y el camino al Escapement brilla bajo tus pies.', 'La dernière lampe prend, et la route vers l\'Escapement luit sous tes pieds.')),
  gift('ferrier-gift', 'ferrier-beaten', T('Ferrier', 'Herrador', 'Maréchal'), T('"Fair fight. Take this wedge. A claw with a grip does not slip in the oil."', '"Buena pelea. Toma esta cuña. Una garra con agarre no resbala en el aceite."', '« Beau combat. Prends cette cale. Une griffe qui accroche ne glisse pas dans l\'huile. »'), ['grip-wedge']),
  gift('tallyman-gift', 'tallyman-beaten', T('Tallyman', 'Contador', 'Pointeur'), T('"Counted and beaten. Here, a wedge that strikes sparks. Spend it on someone who deserves it."', '"Contado y vencido. Toma, una cuña que saca chispas. Gástala con quien la merezca."', '« Compté et battu. Tiens, une cale qui fait des étincelles. Dépense-la pour quelqu\'un qui la mérite. »'), ['spark-wedge']),
  gift('drover-gift', 'drover-beaten', T('Drover', 'Arriero', 'Meneur'), T('"The herd is yours to walk past. Take a cup of bright oil from my pack."', '"La manada es tuya para pasar. Toma una taza de aceite brillante de mi alforja."', '« Le troupeau te laisse passer. Prends une tasse d\'huile claire dans mon sac. »'), ['bright-oil']),
  {
    id: 'lens-glints', map: 'hollow', trigger: { kind: 'flag', flag: 'item:clear-lens', is: 1 },
    steps: [say([T('The spare pane clicks into the lens, and the ground nearby glints, a little remembered.', 'El cristal de repuesto encaja en la lente, y el suelo cercano brilla, un poco recordado.', 'Le verre de rechange s\'enclenche dans la lentille, et le sol proche scintille, un peu retrouvé.')]), { do: 'deed', kind: 'capture', place: { x: HOLLOW.lens[0], y: HOLLOW.lens[1] }, radius: 3, amount: 0.25 }],
  },
  {
    id: 'stirred-plate', map: 'hollow', trigger: { kind: 'enter', x: HOLLOW.stirPlate[0], y: HOLLOW.stirPlate[1] }, when: { flag: 'plate-stirred', op: '!=', value: true },
    steps: [
      { do: 'set', flag: 'plate-stirred' },
      say([T('The plate clicks under your boot, and something small bolts upright out of the moss.', 'La placa hace clic bajo tu bota, y algo pequeño salta del musgo.', 'La plaque cliquette sous ta botte, et quelque chose de petit jaillit de la mousse.')]),
      { do: 'wait', seconds: 0.5 },
      { do: 'battle', opponent: { species: 'cogsprout', level: 5 }, wait: true },
      say([T('The plate settles back with a sigh.', 'La placa vuelve a su sitio con un suspiro.', 'La plaque se rassoit avec un soupir.')]),
    ],
  },
  {
    id: 'gate-opens', map: 'hollow', trigger: { kind: 'flag', flag: 'gate-open' },
    steps: [{ do: 'show', entity: 'gate-lamp' }, { do: 'deed', kind: 'bloom', place: { x: HOLLOW.gateLamp[0], y: HOLLOW.gateLamp[1] }, radius: 4, amount: 0.3 }, say([T('A lamp by the gate wakes, and the way east stands open.', 'Una lámpara junto a la puerta despierta, y el camino al este queda abierto.', 'Une lampe près de la porte s\'éveille, et le chemin vers l\'est reste ouvert.')])],
  },
  {
    id: 'court-glints', map: 'plan-court', trigger: { kind: 'enter', x: PLAN.doorway[0], y: PLAN.doorway[1] }, when: { flag: 'plan-seen', op: '!=', value: true },
    steps: [
      { do: 'set', flag: 'plan-seen' },
      { do: 'deed', kind: 'glow', place: { x: 14, y: 7 }, radius: 12, amount: 0.8 },
      say([T('A hum runs through the court, and the three rooms of bramble glow faintly, whole and flat, as a plan does.', 'Un zumbido recorre el patio, y las tres salas de zarzas brillan débilmente, enteras y planas, como un plano.', 'Un bourdonnement parcourt la cour, et les trois salles de ronces luisent faiblement, entières et à plat, comme un plan.')]),
    ],
  },
  {
    id: 'garden-glints', map: 'shoulder-garden', trigger: { kind: 'enter', x: SHOULDER.stone[0], y: SHOULDER.stone[1] }, when: { flag: 'shoulder-seen', op: '!=', value: true },
    steps: [
      { do: 'set', flag: 'shoulder-seen' },
      { do: 'deed', kind: 'glow', place: { x: 18, y: 5 }, radius: 10, amount: 0.8 },
      say([T('The plate hums under your boots, and the far tablets glow faintly through the haze.', 'La placa zumba bajo tus botas, y las tablillas lejanas brillan débilmente entre la neblina.', 'La plaque ronronne sous tes bottes, et les tablettes lointaines luisent faiblement dans la brume.')]),
    ],
  },
  {
    id: 'journey-end', map: 'escapement', trigger: { kind: 'interact', entity: 'escapement' }, when: { all: MAIN_TASKS.map(id => flag(`task:${id}`)) },
    steps: [
      say([
        T('You lay both hands on the Escapement. It is cold as deep water, and then it is not.', 'Pones ambas manos sobre el Escapement. Está frío como agua profunda, y luego ya no.', 'Tu poses les deux mains sur l\'Escapement. Il est froid comme l\'eau profonde, puis il ne l\'est plus.'),
        T('One by one the places you woke answer it: the moss, the gold plates, the oil, and the three shrines that keep their counts from above, over a shoulder and with open eyes.', 'Uno a uno responden los lugares que despertaste: el musgo, las placas de oro, el aceite, y los tres santuarios que guardan sus cuentas desde arriba, por encima del hombro y con los ojos abiertos.', 'Un à un répondent les lieux que tu as réveillés : la mousse, les plaques d\'or, l\'huile, et les trois sanctuaires qui gardent leurs comptes d\'en haut, par-dessus l\'épaule et les yeux ouverts.'),
      ]),
      // The ending is staged: the camera settles on the machine, the wood goes dark, the machine ticks behind the dark, and the light comes back.
      { do: 'look-at', entity: 'escapement' },
      { do: 'fade', to: 'black', seconds: 1 },
      { do: 'wait', seconds: 1 },
      { do: 'set', flag: 'journey-complete' },
      fill(ESCAPEMENT.machine),
      { do: 'fade', to: 'clear', seconds: 1 },
      say([
        T('The Escapement ticks once, and the whole wood ticks with it. Every colour you carried comes back at once.', 'El Escapement hace tic una vez, y todo el bosque hace tic con él. Todos los colores que cargaste vuelven de golpe.', 'L\'Escapement fait tic une fois, et tout le bois fait tic avec lui. Toutes les couleurs que tu portais reviennent d\'un coup.'),
        T('The road home is yours. Walk it from above, from behind, or in your own two eyes. It is the same road.', 'El camino a casa es tuyo. Recórrelo desde arriba, desde atrás o con tus propios ojos. Es el mismo camino.', 'Le chemin du retour est à toi. Parcours-le d\'en haut, de derrière ou de tes propres yeux. C\'est le même chemin.'),
      ]),
      { do: 'look-at' },
    ],
  },
];
