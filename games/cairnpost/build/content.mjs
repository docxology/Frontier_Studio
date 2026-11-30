// What Cairnpost says and counts: items, flags, tasks and the events that tie the maps together. Every line of text
// goes through `T` (text.mjs), so every line carries its Spanish and the build fails for one without. There is no
// creature, move or encounter table: nothing in the game fights.

import { LOWPOST, STAIR, TERRACES } from './layout.mjs';
import { T } from './text.mjs';

const beacon = ([x, y], map) => `beacon:${x},${y}${map ? `@${map}` : ''}`;
const say = (pages, speaker) => ({ do: 'say', pages, ...(speaker ? { speaker } : {}) });
const flag = (id, value) => (value === undefined ? { flag: id } : { flag: id, value });
const cmp = (id, op, value) => ({ flag: id, op, value });
const fill = ([x, y]) => ({ do: 'deed', kind: 'task', place: { x, y }, radius: 1, amount: 1 });

export const ITEMS = [
  { id: 'post-bag', name: T('Post Bag', 'Bolsa del correo'), kind: 'key', description: T('A canvas bag stamped with a cairn. It carries what the post carries.', 'Una bolsa de lona sellada con un mojón. Lleva lo que lleva el correo.') },
  { id: 'letter-wenn', name: T("Wenn's Letter", 'Carta de Wenn'), kind: 'key', description: T('A letter sealed with green wax, for Wenn at the signal hut.', 'Una carta con lacre verde, para Wenn, en la caseta de señales.') },
  { id: 'parcel-odd', name: T("Odd's Parcel", 'Paquete de Odd'), kind: 'key', description: T('A parcel tied with twine, for Odd at the south shed. It smells of lamp oil.', 'Un paquete atado con cordel, para Odd, en el cobertizo del sur. Huele a aceite de lámpara.') },
  { id: 'ledger-page', name: T('Ledger Page', 'Hoja del libro'), kind: 'key', description: T("The keeper's last page, in a hand that never wasted ink.", 'La última hoja de la guardiana, con una letra que nunca malgastó tinta.') },
];

export const FLAGS = [
  { id: 'bag-given', kind: 'flag' },
  { id: 'wenn-served', kind: 'flag' },
  { id: 'odd-served', kind: 'flag' },
  { id: 'ledger-found', kind: 'flag' },
  { id: 'seq', kind: 'counter', initial: 0 },
  { id: 'murals-done', kind: 'flag' },
  { id: 'lamps', kind: 'counter', initial: 0 },
  { id: 'ridge-awake', kind: 'flag' },
];

export const TASKS = [
  {
    id: 'settle-lowpost',
    name: T('Settle Lowpost', 'Asentar Lowpost'),
    region: T('Lowpost', 'Lowpost'),
    map: 'lowpost',
    when: { all: [flag('wenn-served'), flag('odd-served'), flag('ledger-found'), flag(beacon(LOWPOST.lamp))] },
    done: [fill([10, 8]), say([T('Lowpost warms from its doorsteps outward. The ridge gate is no longer barred.', 'Lowpost se calienta desde sus umbrales hacia fuera. La puerta de la cresta ya no está atrancada.')])],
  },
  {
    id: 'wake-the-terraces',
    name: T('Wake the Terraces', 'Despertar las Terrazas'),
    region: T('The Terraces', 'Las Terrazas'),
    map: 'terraces',
    when: { all: [flag('murals-done'), flag(beacon(TERRACES.lamp))] },
    done: [fill([10, 7]), say([T('The terraces take their colour in bands, step by step, up the hill.', 'Las terrazas toman su color en franjas, escalón a escalón, cuesta arriba.')])],
  },
  {
    id: 'kindle-the-stair',
    name: T('Kindle the Stair', 'Encender la Escalera'),
    region: T('The Lamp Stair', 'La Escalera de Lámparas'),
    map: 'stair',
    // The last task is also the ending, so it comes whichever order the lamps of the terraces and the stair were lit in.
    when: { all: [cmp('lamps', '==', 3), flag(beacon(STAIR.summit)), flag('task:settle-lowpost'), flag('task:wake-the-terraces')] },
    done: [
      fill([11, 9]),
      say([
        T('The Stair burns from its first lamp to its last, and the summit answers.', 'La Escalera arde desde su primera lámpara hasta la última, y la cumbre responde.'),
        T('Far below, the post bell rings once on its own, and then the signal hut answers it, and then the south shed.', 'Muy abajo, la campana del correo suena una vez sola, y luego le responde la caseta de señales, y luego el cobertizo del sur.'),
        T('The lamp-chain is whole again from Lowpost to the summit. The post will run tomorrow.', 'La cadena de lámparas vuelve a estar entera desde Lowpost hasta la cumbre. Mañana saldrá el correo.'),
      ]),
      { do: 'set', flag: 'ridge-awake' },
    ],
  },
];

export const EVENTS = [
  {
    id: 'ring-heart',
    map: 'lowpost',
    trigger: { kind: 'enter', x: LOWPOST.heart[0], y: LOWPOST.heart[1] },
    when: flag('ledger-found', false),
    steps: [
      { do: 'set', flag: 'ledger-found' },
      { do: 'give', item: 'ledger-page' },
      say([T('Under the turf at the heart of the ring, wrapped in oilcloth: the keeper\'s last page. It draws the Lamp Stair, and says the bars cut in its posts are the order of the lamps.', 'Bajo el césped, en el corazón del anillo, envuelta en tela encerada: la última hoja de la guardiana. Dibuja la Escalera de Lámparas y dice que las barras talladas en sus postes son el orden de las lámparas.')]),
      // The page draws the three posts: each opens to the Mono stage, so their bars can be read over the parapet.
      ...STAIR.lamps.map(lamp => ({ do: 'deed', kind: 'glimpse', map: 'stair', place: { x: lamp.x, y: STAIR.postY }, radius: 2, amount: 0.8 })),
    ],
  },
  {
    id: 'open-ridge-gate',
    map: 'lowpost',
    trigger: { kind: 'flag', flag: 'task:settle-lowpost' },
    steps: [{ do: 'hide', entity: 'ridge-gate' }, say([T('Haldis lifts the bar from the ridge gate herself, and waves you through.', 'Haldis levanta ella misma la barra de la puerta de la cresta y te hace señas para que pases.')])],
  },
  {
    id: 'lamps-lit',
    map: 'stair',
    trigger: { kind: 'flag', flag: 'lamps', is: 3 },
    steps: [{ do: 'hide', entity: 'summit-gate' }, say([T('The third lamp catches, and the lamps burn together. Up at the stair-head, the summit gate swings open.', 'La tercera lámpara prende y las lámparas arden juntas. Arriba, al final de la escalera, la puerta de la cumbre se abre.')])]
  },
];
