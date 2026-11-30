// Cairnpost's three maps, painted from the layout beside this file. A map is a grid of cells; each cell holds a ground
// kind and maybe an object (a wall, the beacon). Nothing is random: the few scatters come from `hash`.
//
// Each map hides its answer from two of the three views:
//  - Lowpost buries the keeper's page at the heart of a ring of scree; the ring is a pattern in the ground, which
//    shows plainly from above and is only a stretch of gravel underfoot;
//  - the Terraces paint three walls with a bell, a star and a leaf; from above the three walls are one plaster top,
//    so which is which is read on the ground;
//  - the Lamp Stair cuts one, two and three bars in three posts behind a parapet three quarters of a tile tall: the
//    first-person eye (half a tile up) is stopped by the parapet, and the chase camera (nine tenths up) sees over it.

import { encodeMap } from '../../../src/content/map.ts';
import { hash } from '../../../src/core/rng.ts';
import { LOWPOST, STAIR, TERRACES, HEIGHT, WIDTH } from './layout.mjs';
import { KIND } from './tileset.mjs';
import { LOWPOST_MUSIC, STAIR_MUSIC } from './music.mjs';
import { T } from './text.mjs';

export const NONE = 255;
export { hash };

const say = (pages, speaker) => ({ do: 'say', pages, ...(speaker ? { speaker } : {}) });
const sign = (id, [x, y], text, facing = 'south') => ({ id, kind: 'sign', sprite: 'board', x, y, facing, interact: { text } });
const person = (id, sprite, [x, y], facing, script) => ({ id, kind: 'person', sprite, x, y, facing, script });
const flag = (id, value) => (value === undefined ? { flag: id } : { flag: id, value });
const cmp = (id, op, value) => ({ flag: id, op, value });

export class Canvas {
  constructor(name, regions) {
    Object.assign(this, { name, width: WIDTH, height: HEIGHT, regions });
    const n = WIDTH * HEIGHT;
    this.ground = new Uint8Array(n);
    this.objects = new Uint8Array(n).fill(NONE);
    this.collision = new Uint8Array(n);
    this.regionIds = new Uint8Array(n);
    this.encounters = new Uint8Array(n);
    this.wallHeights = new Uint8Array(n);
    this.entities = [];
    this.warps = [];
  }

  at(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) throw new Error(`${this.name}: (${x}, ${y}) is outside the map`);
    return y * this.width + x;
  }

  rect(x0, y0, x1, y1, kind) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.ground[this.at(x, y)] = kind; }
  wall(x, y, kind, quarters) {
    this.objects[this.at(x, y)] = kind;
    if (quarters !== undefined) this.wallHeights[this.at(x, y)] = quarters;
  }
  clear(x, y) { this.objects[this.at(x, y)] = NONE; }
  walls(x0, y0, x1, y1, kind, quarters) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.wall(x, y, kind, quarters); }

  /** The ring of crag round the edge. */
  border() {
    this.walls(0, 0, this.width - 1, 0, KIND.crag);
    this.walls(0, this.height - 1, this.width - 1, this.height - 1, KIND.crag);
    this.walls(0, 0, 0, this.height - 1, KIND.crag);
    this.walls(this.width - 1, 0, this.width - 1, this.height - 1, KIND.crag);
  }

  /** A gap in the border where a warp stands. */
  opening(x, y) {
    this.clear(x, y);
    this.ground[this.at(x, y)] = KIND.track;
  }

  /** A one-tile track along the points, corner to corner. */
  track(points) {
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      if (ax !== bx && ay !== by) throw new Error(`${this.name}: a track runs along one axis at a time`);
      for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) { this.ground[this.at(x, y)] = KIND.track; this.clear(x, y); }
    }
  }

  /** Crag outcrops scattered on `heath`, at a density from 0 to 1, where `ok(x, y)` allows. */
  scatter(density, seed, ok) {
    for (let y = 1; y < this.height - 1; y++) {
      for (let x = 1; x < this.width - 1; x++) {
        const i = this.at(x, y);
        if (this.objects[i] !== NONE || this.ground[i] !== KIND.heath || this.entities.some(e => e.x === x && e.y === y)) continue;
        if (hash(x, y, seed) < density && ok(x, y)) this.wall(x, y, KIND.crag);
      }
    }
  }

  entity(def) {
    if (this.entities.some(e => e.id === def.id)) throw new Error(`${this.name}: two entities are called '${def.id}'`);
    this.entities.push(def);
    return def;
  }

  warp(x, y, to) { this.warps.push({ x, y, to }); }

  file() {
    return encodeMap({
      name: this.name, width: this.width, height: this.height, tileset: 'cairnpost', regions: this.regions,
      ground: this.ground, objects: this.objects, collision: this.collision, regionIds: this.regionIds, encounters: this.encounters,
      entities: this.entities, warps: this.warps, wallHeights: this.wallHeights,
    });
  }
}

/** True when (x, y) lies within `r` tiles (box distance) of any of the points. */
const near = (points, r) => (x, y) => points.some(([px, py]) => Math.abs(px - x) <= r && Math.abs(py - y) <= r);

// ---- Lowpost -----------------------------------------------------------------------------------------------------

/** The tiles of Lowpost's ring of stones. */
export function ringTiles() {
  const [cx, cy] = LOWPOST.heart;
  const out = [];
  for (let dy = -LOWPOST.radius - 1; dy <= LOWPOST.radius + 1; dy++) {
    for (let dx = -LOWPOST.radius - 1; dx <= LOWPOST.radius + 1; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= LOWPOST.radius - 0.5 && d < LOWPOST.radius + 0.5 && !(cx + dx === LOWPOST.gap[0] && cy + dy === LOWPOST.gap[1])) out.push([cx + dx, cy + dy]);
    }
  }
  return out;
}

function lowpost() {
  const L = LOWPOST;
  const c = new Canvas('lowpost', [
    { name: T('Lowpost', 'Lowpost'), hue: 40, order: { mode: 'both' }, mist: { hue: 40, strength: 0.1 }, music: LOWPOST_MUSIC, sky: { top: [0.4, 0.5, 0.74], horizon: [0.96, 0.82, 0.6] } },
  ]);
  c.rect(0, 0, c.width - 1, c.height - 1, KIND.heath);
  c.border();
  c.track([[1, 13], [19, 13]]);
  c.track([[9, 13], [9, 8], [20, 8]]);
  c.track([[17, 8], [17, 4]]);
  c.opening(...L.warp);
  c.wall(L.lamp[0], L.lamp[1], KIND.beacon);
  for (const [x, y] of ringTiles()) c.ground[c.at(x, y)] = KIND.scree;
  // A small tarn, and a few outcrops away from every place that matters.
  for (const [x, y] of [[18, 11], [19, 11], [18, 12], [19, 12], [19, 13]]) { c.ground[c.at(x, y)] = KIND.tarn; c.clear(x, y); }
  c.scatter(0.06, 21, (x, y) => !near([L.start, L.haldis, L.wenn, L.odd, L.heart, L.lamp, L.gate, L.postSign, L.ringSign], 2)(x, y) && !(Math.abs(x - L.heart[0]) <= 4 && Math.abs(y - L.heart[1]) <= 4));

  c.entity(sign('post-sign', L.postSign, T('LOWPOST. The post office is the low house to the east of the track. Haldis keeps it, and keeps the key to the ridge gate.', 'LOWPOST. La oficina de correos es la casa baja al este del camino. La atiende Haldis, que guarda la llave de la puerta de la cresta.'), 'east'));
  c.entity(sign('ring-sign', L.ringSign, T('THE OLD COUNT. Where the stones close in a ring, the last keeper buried her book. Walk to the heart of it. From the ground it is only gravel; the ring shows best from above.', 'EL CONTEO VIEJO. Donde las piedras se cierran en un anillo, la última guardiana enterró su libro. Camina hasta el corazón. Desde el suelo solo es grava; el anillo se ve mejor desde arriba.'), 'north'));
  c.entity(person('haldis', 'keeper', L.haldis, 'south', [
    {
      when: flag('bag-given', false),
      steps: [
        say([T('The lamp-chain is dark from here to the summit, and the post cannot run until it is lit. I need a runner who walks, not one who fights.', 'La cadena de lámparas está apagada de aquí a la cumbre, y el correo no puede salir hasta que se encienda. Necesito una corredora que camine, no una que pelee.'), T('Take the bag. Two things are in it: a letter for Wenn at the signal hut and a parcel for Odd at the south shed. Then light the lamp on the east track, and bring me the keeper\'s last page. It is buried at the heart of the old count, the ring of stones north-west of here.', 'Toma la bolsa. Lleva dos cosas: una carta para Wenn, en la caseta de señales, y un paquete para Odd, en el cobertizo del sur. Luego enciende la lámpara del camino del este y tráeme la última hoja de la guardiana. Está enterrada en el corazón del conteo viejo, el anillo de piedras al noroeste de aquí.')], T('Haldis', 'Haldis')),
        { do: 'give', item: 'post-bag' },
        { do: 'give', item: 'letter-wenn' },
        { do: 'give', item: 'parcel-odd' },
        { do: 'set', flag: 'bag-given' },
      ],
    },
    { when: flag('task:settle-lowpost'), steps: [say([T('Go on up. The ridge is yours to light.', 'Sube. La cresta es tuya para encenderla.')], T('Haldis', 'Haldis'))] },
    { steps: [say([T('Wenn, Odd, the lamp, the page: all four, and the gate opens. I do not give it for less.', 'Wenn, Odd, la lámpara, la hoja: las cuatro cosas, y la puerta se abre. No la abro por menos.')], T('Haldis', 'Haldis'))] },
  ]));
  const NAME = { wenn: T('Wenn', 'Wenn'), odd: T('Odd', 'Odd') };
  const deliver = (id, spot, item, served, before, thanks, after) => person(id, 'keeper', spot, 'south', [
    { when: flag(served), steps: [say([after], NAME[id])] },
    { when: cmp(`item:${item}`, '>=', 1), steps: [{ do: 'take', item }, { do: 'set', flag: served }, say([thanks], NAME[id])] },
    { steps: [say([before])] },
  ]);
  c.entity(deliver('wenn', L.wenn, 'letter-wenn', 'wenn-served', T('A hut with nobody at its window. Wenn is waiting for the post.', 'Una caseta sin nadie en la ventana. Wenn espera el correo.'), T('Green wax! That will be from the south shed. Thank you, runner. Tell Haldis the signal hut is dry and the shutters are sound.', '¡Lacre verde! Eso será del cobertizo del sur. Gracias, corredora. Dile a Haldis que la caseta de señales está seca y que los postigos están firmes.'), T('The shutters are sound and the glass is clean. Whenever a lamp is lit up the ridge, I will see it.', 'Los postigos están firmes y el cristal limpio. Cuando se encienda una lámpara en la cresta, la veré.')));
  c.entity(deliver('odd', L.odd, 'parcel-odd', 'odd-served', T('A shed with nobody at its door. Odd is waiting for the post.', 'Un cobertizo con nadie en la puerta. Odd espera el correo.'), T('Wicks, at last. I was down to the last inch. Here, say I said thank you, and say the oil here is the best on the ridge.', 'Mechas, por fin. Me quedaba la última pulgada. Toma, di que te di las gracias, y di que el aceite de aquí es el mejor de la cresta.'), T('Mind the third lamp on the Stair. It likes to be last.', 'Cuidado con la tercera lámpara de la Escalera. Le gusta ser la última.')));
  c.entity({ id: 'ridge-gate', kind: 'gate', sprite: 'gate', x: L.gate[0], y: L.gate[1], facing: 'east', interact: { text: T('The ridge gate is barred. Haldis keeps the bar.', 'La puerta de la cresta está atrancada. Haldis guarda la barra.') } });
  c.warp(L.warp[0], L.warp[1], { map: 'terraces', x: 1, y: TERRACES.warp[1], facing: 'east' });
  return c;
}

// ---- The Terraces ------------------------------------------------------------------------------------------------

function terraces() {
  const R = TERRACES;
  const c = new Canvas('terraces', [
    { name: T('The Terraces', 'Las Terrazas'), hue: 205, order: { mode: 'clockwise' }, mist: { hue: 205, strength: 0.12 }, sky: { top: [0.3, 0.46, 0.7], horizon: [0.74, 0.86, 0.92] } },
  ]);
  c.rect(0, 0, c.width - 1, c.height - 1, KIND.heath);
  c.border();
  c.rect(R.hall.x0, R.hall.y0, R.hall.x1, R.hall.y1, KIND.slate);
  // The hall's walls: the painted north wall with three murals in a row of crag, the side walls with gaps, and a south wall.
  c.walls(R.hall.x0 - 1, R.wallY, R.hall.x1 + 1, R.wallY, KIND.crag);
  const muralKind = { bell: KIND['mural-bell'], star: KIND['mural-star'], leaf: KIND['mural-leaf'] };
  for (const m of R.murals) c.wall(m.x, R.wallY, muralKind[m.id]);
  c.walls(R.hall.x0 - 1, R.wallY, R.hall.x0 - 1, R.hall.y1 + 1, KIND.crag);
  // The east wall runs the whole height of the map, so the only way to the lamp and the stair is the gap the gate fills.
  c.walls(R.hall.x1 + 1, 1, R.hall.x1 + 1, c.height - 2, KIND.crag);
  c.walls(R.hall.x0 - 1, R.hall.y1 + 1, R.hall.x1 + 1, R.hall.y1 + 1, KIND.crag);
  c.track([[1, 8], [R.hall.x0 - 1, 8]]);
  c.track([[R.hall.x1 + 1, 8], [20, 8]]);
  c.track([[19, 8], [19, 4]]);
  c.track([[19, 12], [20, 12]]);
  c.track([[20, 8], [20, 12]]);
  c.opening(...R.warp);
  c.opening(...R.eastWarp);
  c.wall(R.lamp[0], R.lamp[1], KIND.beacon);
  for (const [x, y] of [[6, 12], [7, 12], [8, 12], [6, 13], [7, 13], [8, 13], [9, 13]]) c.ground[c.at(x, y)] = KIND.tarn;
  const reserved = [[1, 8], [R.lamp[0], R.lamp[1]], [20, 12], [19, 8]];
  c.scatter(0.07, 33, (x, y) => !near(reserved, 1)(x, y) && !(x >= R.hall.x0 - 2 && x <= R.hall.x1 + 2 && y >= R.wallY - 1 && y <= R.hall.y1 + 2) && !(x >= 18 && y <= 13 && y >= 3));

  c.entity(sign('hall-sign', R.hallSign, T('THE LISTENING HALL. Strike the plates in the old order: star, then bell, then leaf. Each plate answers to the picture painted on the wall behind it. A wrong note and the hall forgets what it has heard.', 'EL SALÓN DE ESCUCHA. Golpea las placas en el orden antiguo: estrella, luego campana, luego hoja. Cada placa responde a la imagen pintada en la pared de detrás. Una nota falsa y el salón olvida lo que ha oído.'), 'east'));
  const plate = (id, x, script) => ({ id: `plate-${id}`, kind: 'plate', sprite: 'plate', x, y: R.plateY, facing: 'south', script });
  const done = { when: flag('murals-done'), steps: [say([T('The plate is still warm from its note. The gate to the east stands open.', 'La placa sigue tibia de su nota. La puerta del este está abierta.')])] };
  const sour = { steps: [{ do: 'set', flag: 'seq', value: 0 }, say([T('A sour note. The hall falls silent and forgets.', 'Una nota falsa. El salón calla y olvida.')])] };
  const ring = (from, to, text) => ({ when: cmp('seq', '==', from), steps: [{ do: 'set', flag: 'seq', value: to }, say([text])] });
  const X = Object.fromEntries(R.murals.map(m => [m.id, m.x]));
  c.entity(plate('star', X.star, [done, ring(0, 1, T('A clear, high note. The hall remembers it.', 'Una nota clara y aguda. El salón la recuerda.')), sour]));
  c.entity(plate('bell', X.bell, [done, ring(1, 2, T('A round, low note. The hall holds it with the first.', 'Una nota redonda y grave. El salón la guarda con la primera.')), sour]));
  c.entity(plate('leaf', X.leaf, [
    done,
    {
      when: cmp('seq', '==', 2),
      steps: [
        { do: 'set', flag: 'seq', value: 3 },
        { do: 'set', flag: 'murals-done' },
        { do: 'hide', entity: 'terrace-gate' },
        { do: 'deed', kind: 'glimpse', place: { x: R.lamp[0], y: R.lamp[1] }, radius: 4, amount: 0.5 },
        say([T('A soft, green note, and the three sound together. Somewhere east a bar slides back, and the lamp at the terrace head shows through the gap.', 'Una nota suave y verde, y las tres suenan juntas. En algún lugar al este corre una barra, y la lámpara de lo alto de la terraza se ve por el hueco.')]),
      ],
    },
    sour,
  ]));
  c.entity({ id: 'terrace-gate', kind: 'gate', sprite: 'gate', x: R.gate[0], y: R.gate[1], facing: 'east', interact: { text: T('A gate of old planks across the hall\'s east gap. It will not move for a hand, only for a sound.', 'Una puerta de tablas viejas en el hueco este del salón. No cede a una mano, solo a un sonido.') } });
  c.warp(R.warp[0], R.warp[1], { map: 'lowpost', x: LOWPOST.gate[0] - 1, y: LOWPOST.gate[1], facing: 'west' });
  c.warp(R.eastWarp[0], R.eastWarp[1], { map: 'stair', x: 1, y: STAIR.warp[1], facing: 'east' });
  return c;
}

// ---- The Lamp Stair ----------------------------------------------------------------------------------------------

function stair() {
  const S = STAIR;
  const c = new Canvas('stair', [
    { name: T('The Lamp Stair', 'La Escalera de Lámparas'), hue: 305, order: { mode: 'counter' }, sky: { top: [0.22, 0.2, 0.46], horizon: [0.84, 0.64, 0.8] }, music: STAIR_MUSIC },
  ]);
  c.rect(0, 0, c.width - 1, c.height - 1, KIND.scree);
  for (let y = 1; y < c.height - 1; y++) for (let x = 1; x < c.width - 1; x++) if (hash(x, y, 55) < 0.45) c.ground[c.at(x, y)] = KIND.heath;
  c.border();
  c.track([[1, 12], [20, 12]]);
  c.track([[10, 12], [10, 9]]);
  c.track([[S.gate[0], 6], [S.gate[0], S.parapetY]]);
  c.track([[8, 6], [S.gate[0], 6]]);
  c.track([[8, 6], [8, S.summit[1]]]);
  c.track([[8, S.summit[1]], [S.summit[0], S.summit[1]]]);
  c.opening(...S.warp);
  // The parapet: three quarters of a tile tall, from the west wall to the summit gate.
  c.walls(1, S.parapetY, S.gate[0] - 1, S.parapetY, KIND.parapet, 3);
  const postKind = { 1: KIND['post-i'], 2: KIND['post-ii'], 3: KIND['post-iii'] };
  for (const lamp of S.lamps) c.wall(lamp.x, S.postY, postKind[lamp.bars], S.postHeight);
  c.wall(S.summit[0], S.summit[1], KIND.beacon);
  c.ground[c.at(S.summit[0], S.summit[1])] = KIND.track;
  c.ground[c.at(S.gate[0], S.parapetY)] = KIND.track;
  for (const [x, y] of [[3, 13], [4, 13], [3, 14], [14, 13], [15, 13], [15, 14]]) c.ground[c.at(x, y)] = KIND.tarn;

  c.entity(sign('stair-sign', S.sign, T('THE LAMP STAIR. Three lamps, one order. The posts stand behind the low parapet and are cut with bars: the lamp before the post with the fewest bars burns first. Light them out of order and every lamp goes dark again.', 'LA ESCALERA DE LÁMPARAS. Tres lámparas, un orden. Los postes están detrás del parapeto bajo y llevan barras talladas: arde primero la lámpara que está ante el poste con menos barras. Enciéndelas desordenadas y todas se apagan otra vez.'), 'east'));
  // Each lamp: the number of bars on its post is the place it takes in the order.
  const burning = { when: cmp('lamps', '==', 3), steps: [say([T('The lamp burns steadily with the others.', 'La lámpara arde firme con las demás.')])] };
  for (const lamp of S.lamps) {
    c.entity({
      id: lamp.id, kind: 'lamp', sprite: 'lantern', x: lamp.x, y: S.lampY, facing: 'south',
      script: [
        burning,
        { when: cmp('lamps', '==', lamp.bars - 1), steps: [{ do: 'set', flag: 'lamps', value: lamp.bars }, say([T('The wick takes. The lamp burns.', 'La mecha prende. La lámpara arde.')])] },
        { steps: [{ do: 'set', flag: 'lamps', value: 0 }, say([T('The lamp gutters, and every lamp on the Stair goes dark.', 'La lámpara chisporrotea y todas las lámparas de la Escalera se apagan.')])] },
      ],
    });
  }
  c.entity({ id: 'summit-gate', kind: 'gate', sprite: 'gate', x: S.gate[0], y: S.gate[1], facing: 'south', interact: { text: T('A gate of old planks at the stair-head. It opens when the three lamps burn together.', 'Una puerta de tablas viejas al final de la escalera. Se abre cuando arden las tres lámparas juntas.') } });
  c.warp(S.warp[0], S.warp[1], { map: 'terraces', x: TERRACES.eastWarp[0] - 1, y: TERRACES.eastWarp[1], facing: 'west' });
  return c;
}

/** The three maps by name. */
export function buildMaps() {
  return { lowpost: lowpost(), terraces: terraces(), stair: stair() };
}
