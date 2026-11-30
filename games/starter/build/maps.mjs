// The starter's new maps, painted from a compact description. Every map is built by a function that takes
// nothing and returns a `Canvas` (paint.mjs); `buildMaps()` returns them by name. Nothing is
// random: scatters come from `hash`, the maze from a seeded generator.
//
// The pair of views is used on purpose:
//  - the Reedway's hedge maze reads from above (its shape, its way in and its heart are on the map) and is a
//    walk of dead ends on the ground;
//  - Lamp Row in Lanternford reads only on the ground: three pillars of different heights, none taller than a
//    tile, so from above they are three identical stones with no shadow, while on the ground one can see
//    which stands lowest.

import { LANTERNFORD_MUSIC, REEDWAY_MUSIC } from './music.mjs';
import { T } from './spanish.mjs';
import { CINDERSTAIR, GLASSWELL, LANTERNFORD, MEADOW, REEDWAY, mazeTile } from './layout.mjs';
import { Canvas, KIND, carveMaze, facingToward, hash, mazeNeighbours, mazeRoute } from './paint.mjs';

const sign = (id, [x, y], text, facing = 'south') => ({ id, kind: 'sign', sprite: 'signpost', x, y, facing, interact: { text } });
const say = (pages, speaker) => ({ do: 'say', pages, ...(speaker ? { speaker } : {}) });
const person = (id, [x, y], facing, script) => ({ id, kind: 'person', x, y, facing, script });

/** A bench that heals the party and becomes the rest point. */
const bench = (id, at, intro, outro, facing = 'south') => ({ id, kind: 'sign', sprite: 'signpost', x: at[0], y: at[1], facing, script: [{ steps: [say([intro]), { do: 'rest' }, say([outro])] }] });

const challenger = (id, [x, y], facing, flag, sight, skill, party, before, after) => ({ id, kind: 'person', x, y, facing, challenger: { sight, party, skill, before, after, flag } });

/** Scatter `kind` objects over cells that `ok` allows, at a density from 0 to 1. */
function scatter(c, kind, density, seed, ok) {
  for (let y = 1; y < c.height - 1; y++) {
    for (let x = 1; x < c.width - 1; x++) {
      if (c.objects[c.at(x, y)] !== 255 || c.encounters[c.at(x, y)] !== 0 || c.entityAt(x, y)) continue;
      if (hash(x, y, seed) < density && ok(x, y, c.ground[c.at(x, y)])) c.setObject(x, y, kind);
    }
  }
}

/** True when (x, y) is within `r` tiles (box distance) of any of the points. */
const near = (points, r) => (x, y) => points.some(([px, py]) => Math.abs(px - x) <= r && Math.abs(py - y) <= r);

// ---- Reedway: the route west from the meadow, a marsh with a hedge maze to the south -------------------

function reedway() {
  const R = REEDWAY;
  const c = new Canvas('reedway', R.width, R.height, [
    { name: T('Reedway', 'Reedway'), hue: 168, mist: { hue: 168, strength: 0.18 }, music: REEDWAY_MUSIC },
    { name: T('Hedgeknot', 'Hedgeknot'), hue: 300, order: { mode: 'clockwise' } },
  ]);
  c.fillGround(KIND.grass);
  c.border();
  c.pool(12, 7, 5, 2);
  c.pool(40, 6, 6, 2.5);
  c.pool(8, 17, 3, 1);
  c.pool(48, 17, 3, 1);
  // The reed lamp stands on a sand island north of the road, joined to it by a causeway.
  for (const [x, y] of c.cells(20, 2, 28, 8)) if ((x - R.beacon[0]) ** 2 + (y - R.beacon[1]) ** 2 <= 6) c.setGround(x, y, KIND.sand);
  c.road([[R.beacon[0], R.beacon[1]], [R.beacon[0], R.roadY]]);
  c.setObject(...R.beacon, KIND.beacon);
  // Tall grass along the road, where the marsh creatures live (zone 4).
  c.rectZone(3, 10, 9, 12, 4);
  c.rectZone(40, 10, 47, 12, 4);
  c.rectZone(30, 16, 36, 18, 4);
  c.rectZone(14, 16, 19, 18, 4);
  c.road([[1, R.roadY], [R.width - 2, R.roadY]]);

  // The hedge maze.
  const m = R.maze;
  const maze = carveMaze(m.cols, m.rows, m.seed);
  const cell = (col, row) => row * m.cols + col;
  const wallX1 = m.x + 2 * m.cols;
  const wallY1 = m.y + 2 * m.rows;
  c.rectRegion(m.x, m.y - 1, wallX1, wallY1, 1);
  c.rectGround(m.x, m.y, wallX1, wallY1, KIND.grass);
  c.rectObject(m.x, m.y, wallX1, wallY1, KIND.tree);
  for (const [x, y] of c.cells(m.x, m.y, wallX1, wallY1)) c.setWallHeight(x, y, 6);
  const open = (x, y) => {
    c.clearObject(x, y);
    c.setGround(x, y, KIND.path);
    c.setWallHeight(x, y, 0);
  };
  for (let row = 0; row < m.rows; row++) {
    for (let col = 0; col < m.cols; col++) {
      const [x, y] = mazeTile(m, col, row);
      open(x, y);
      if (col + 1 < m.cols && maze.linked(cell(col, row), cell(col + 1, row))) open(x + 1, y);
      if (row + 1 < m.rows && maze.linked(cell(col, row), cell(col, row + 1))) open(x, y + 1);
    }
  }
  const [gateX] = mazeTile(m, m.entranceCol, 0);
  open(gateX, m.y);
  c.road([[gateX, R.roadY + 1], [gateX, m.y - 1]]);
  c.setObject(...R.mazeBeacon, KIND.beacon);

  // The way through, the dead ends, and who and what stands in them.
  const entrance = cell(m.entranceCol, 0);
  const centre = cell(m.centreCol, m.centreRow);
  const route = new Set(mazeRoute(maze, entrance, centre));
  const leaves = [];
  for (let i = 0; i < m.cols * m.rows; i++) if (i !== entrance && i !== centre && !route.has(i) && mazeNeighbours(maze, i).length === 1) leaves.push(i);
  const guard = leaves.find(i => route.has(mazeNeighbours(maze, i)[0]));
  if (guard === undefined) throw new Error('reedway: no dead end opens onto the way through, so the gardener has nowhere to stand');
  const tile = i => mazeTile(m, i % m.cols, Math.floor(i / m.cols));
  const [gx, gy] = tile(guard);
  const [nx, ny] = tile(mazeNeighbours(maze, guard)[0]);
  const between = [(gx + nx) / 2, (gy + ny) / 2];
  c.entity(challenger('gardener', [gx, gy], facingToward(gx, gy, between[0], between[1]), 'gardener-beaten', 2, 'novice',
    [{ species: 'thistlemaw', level: 7 }],
    T('A gardener\'s shears stop in mid-snip. "Lost? Everyone is, in here. Win a round and I will point you on."', 'Las tijeras de un jardinero se detienen a media poda. "¿Perdido? Todos lo están aquí dentro. Gana una ronda y te indicaré el camino."'),
    T('"Hm. Left, right, left again, and the hedge opens at its heart. You did not hear it from me."', '"Hm. Izquierda, derecha, izquierda otra vez, y el seto se abre en su corazón. No lo oíste de mí."')));
  for (const i of leaves.filter(l => l !== guard && l % 2 === 0).slice(0, 6)) {
    const [x, y] = tile(i);
    const [px, py] = tile(mazeNeighbours(maze, i)[0]);
    for (const [tx, ty] of [[x, y], [(x + px) / 2, (y + py) / 2]]) {
      c.setGround(tx, ty, KIND.tall);
      c.encounters[c.at(tx, ty)] = 5;
    }
  }

  c.entity(sign('reedway-sign', R.sign, T('Reedway. The road runs west through the marsh to Lanternford. A hedge maze lies to the south, and a sand causeway leads to an old reed lamp.', 'Reedway. El camino va al oeste, por el pantano, hasta Lanternford. Al sur hay un laberinto de setos, y una calzada de arena lleva a una vieja lámpara de caña.')));
  c.entity(sign('causeway-sign', R.causewaySign, T('Causeway to the reed lamp. Mind the tall grass either side: something small and quick lives in it.', 'Calzada a la lámpara de caña. Cuidado con la hierba alta a ambos lados: algo pequeño y rápido vive en ella.')));
  c.entity(sign('maze-sign', R.mazeSign, T('The Hedgeknot. Its lamp stands at the heart, and the way in is not the way you think. Some say the knot reads easier from above.', 'El Hedgeknot. Su lámpara está en el corazón, y la entrada no es la que crees. Dicen que el nudo se lee mejor desde arriba.')));
  c.entity(bench('wayside-bench', R.bench, T('A bench of split reeds, warm from the sun. You sit a while.', 'Un banco de juncos partidos, tibio por el sol. Te sientas un rato.'), T('You rest on the bench. Your party is whole again, and this is where you will wake if a battle goes badly.', 'Descansas en el banco. Tu grupo está entero otra vez, y aquí despertarás si una batalla sale mal.')));
  c.entity(challenger('heron-keeper', R.heron, 'south', 'heron-beaten', 2, 'steady',
    [{ species: 'reedling', level: 6 }, { species: 'sedgewren', level: 5 }],
    T('A tall figure stands in the reeds, one leg up like a heron. "Nobody crosses the marsh unwatched," she says. "Show me what you carry."', 'Una figura alta está entre los juncos, con una pierna en alto como una garza. "Nadie cruza el pantano sin que lo vigilen", dice. "Muéstrame lo que llevas."'),
    T('"Well waded. The marsh will let you pass, and I will tell it so."', '"Bien vadeado. El pantano te dejará pasar, y yo se lo diré."')));
  c.entity({ id: 'bank-tonic', kind: 'item', sprite: 'item', x: R.tonic[0], y: R.tonic[1], script: [{ steps: [{ do: 'give', item: 'mist-tonic' }, say([T('You find a flask of fernwater tucked in the reeds.', 'Encuentras un frasco de agua de helecho escondido entre los juncos.')]), { do: 'hide', entity: 'bank-tonic' }] }] });

  // Scattered trees and rocks in the marsh, clear of the road, the causeway, the maze and its way in.
  const keep = near([[R.beacon[0], R.roadY], [gateX, R.roadY], [gateX, 17]], 2);
  scatter(c, KIND.tree, 0.1, 17, (x, y, g) => g === KIND.grass && Math.abs(y - R.roadY) >= 3 && !keep(x, y) && !(y >= m.y - 2 && x >= m.x - 1 && x <= wallX1 + 1) && y > 1 && y < R.height - 2);
  scatter(c, KIND.rock, 0.02, 29, (x, y, g) => g === KIND.grass && Math.abs(y - R.roadY) >= 3 && !keep(x, y) && !(y >= m.y - 2) && y > 1);

  c.warp(...R.eastWarp, { map: 'meadow', x: MEADOW.westWarp[0] + 1, y: MEADOW.westWarp[1], facing: 'east' });
  c.warp(...R.westWarp, { map: 'lanternford', x: LANTERNFORD.eastWarp[0] - 1, y: LANTERNFORD.eastWarp[1], facing: 'west' });
  return c;
}

// ---- Lanternford: the town ------------------------------------------------------------------

function lanternford() {
  const L = LANTERNFORD;
  const c = new Canvas('lanternford', L.width, L.height, [{ name: T('Lanternford', 'Lanternford'), hue: 52, sky: { top: [0.5, 0.66, 0.92], horizon: [1, 0.88, 0.68] }, music: LANTERNFORD_MUSIC }]);
  c.fillGround(KIND.grass);
  c.border();
  c.road([[1, L.roadY], [L.width - 2, L.roadY]]);
  c.rectGround(15, 11, 24, 17, KIND.sand);
  c.road([[1, L.roadY], [L.width - 2, L.roadY]]);
  c.setObject(...L.beacon, KIND.beacon);
  // Houses: blocks of stone with a worn door in front.
  for (const [x0, x1, y0, y1, doorX, doorY] of [[4, 8, 8, 10, 6, 11], [10, 13, 8, 10, 11, 11], [16, 20, 8, 10, 18, 11], [5, 9, 17, 19, 7, 16], [28, 32, 17, 19, 30, 16], [34, 37, 17, 19, 35, 16]]) {
    c.rectObject(x0, y0, x1, y1, KIND.rock);
    c.setGround(doorX, doorY, KIND.door);
  }
  // Lamp Row: a courtyard behind low walls, three pillars of different heights and a worn stone at the foot of each.
  const gap = 30;
  for (let x = 24; x <= 36; x++) if (x !== gap) c.lowWall(x, 7);
  for (let y = 1; y <= 6; y++) {
    c.lowWall(24, y);
    c.lowWall(36, y);
  }
  c.rectGround(25, 1, 35, 6, KIND.sand);
  c.road([[gap, 7], [gap, L.roadY]]);
  for (const p of L.pillars) {
    c.setObject(p.x, p.y, KIND.rock);
    c.setWallHeight(p.x, p.y, p.height);
    c.setGround(p.x, p.y + 1, KIND.door);
  }
  // The gardens, behind a low wall, where Lanternford's small creatures live (zone 6).
  c.rectZone(3, 22, 12, 26, 6);
  for (let x = 1; x <= 11; x++) c.lowWall(x, 21);
  c.road([[12, 15], [12, 21]]);

  c.entity(sign('town-sign', L.sign, T('Lanternford. The lamps here are lit by hand, every dusk. Mind Lamp Row to the north: its pillars keep their own order.', 'Lanternford. Aquí los faroles se encienden a mano, cada anochecer. Cuidado con la Hilera de Lámparas al norte: sus pilares guardan su propio orden.'), 'east'));
  c.entity(person('innkeeper', L.innkeeper, 'south', [{ steps: [say([T('Come in off the road. The beds are warm and the soup is thin.', 'Pasa, sal del camino. Las camas están tibias y la sopa es aguada.')], T('Innkeeper', 'Posadera')), { do: 'rest' }, say([T('You sleep soundly. Your party is whole again, and this is where you will wake if a battle goes badly.', 'Duermes de un tirón. Tu grupo está entero otra vez, y aquí despertarás si una batalla sale mal.')])] }]));
  c.entity(person('lamplighter', L.lamplighter, 'south', [
    { when: { flag: 'lamps-lit' }, steps: [{ do: 'face', entity: 'lamplighter', facing: 'player' }, say([T('The lamps burn by themselves tonight. That is your doing.', 'Los faroles arden solos esta noche. Es obra tuya.')], T('Lamplighter', 'Farolero'))] },
    {
      when: { flag: 'item:reed-lamp', op: '>=', value: 1 },
      steps: [
        { do: 'face', entity: 'lamplighter', facing: 'player' },
        say([T('Lanternford has no light tonight. My taper drowned in the marsh fog.', 'Lanternford no tiene luz esta noche. Mi mecha se ahogó en la niebla del pantano.'), T('Is that a reed lamp? Slow and steady. May I borrow its flame for the lanterns?', '¿Eso es una lámpara de caña? Lenta y firme. ¿Puedo tomar prestada su llama para los faroles?')], T('Lamplighter', 'Farolero')),
        { do: 'take', item: 'reed-lamp' },
        { do: 'set', flag: 'lamps-lit' },
        { do: 'give', item: 'clear-pane' },
        say([T('Every lantern lit! Take this pane of lamp glass for your trouble. Wild creatures settle easier under it.', '¡Todos los faroles encendidos! Toma este cristal de lámpara por las molestias. Las criaturas salvajes se calman más bajo él.')], T('Lamplighter', 'Farolero')),
      ],
    },
    { steps: [{ do: 'face', entity: 'lamplighter', facing: 'player' }, say([T('Lanternford has no light tonight; my taper drowned in the marsh fog. They say the keeper at the meadow basin has a reed lamp that never goes out.', 'Lanternford no tiene luz esta noche; mi mecha se ahogó en la niebla del pantano. Dicen que el guardián de la cuenca del prado tiene una lámpara de caña que nunca se apaga.')], T('Lamplighter', 'Farolero'))] },
  ]));
  c.entity(challenger('hawker', L.hawker, 'south', 'hawker-beaten', 2, 'steady',
    [{ species: 'sunnet', level: 7 }, { species: 'sedgewren', level: 6 }],
    T('A hawker slaps a crate of glassware. "Everything I sell is clear as lamp glass! Beat me and I will say so."', 'Un vendedor ambulante golpea una caja de cristalería. "¡Todo lo que vendo es claro como vidrio de lámpara! Si me ganas, lo diré."'),
    T('"Clear as glass, you fight. Go on; my crates are in your debt."', '"Peleas claro como el cristal. Sigue; mis cajas te deben un favor."')));
  c.entity(sign('lamp-row-sign', L.lampRowSign, T('Lamp Row. Three pillars, each of its own height. Step to the foot of the lowest, then the next, then the highest, and the row wakes. From above they look alike; judge them from the ground.', 'Hilera de Lámparas. Tres pilares, cada uno de su altura. Pisa el pie del más bajo, luego el siguiente, luego el más alto, y la hilera despierta. Desde arriba parecen iguales; júzgalos desde el suelo.'), 'west'));
  c.entity({ id: 'garden-tonic', kind: 'item', sprite: 'item', x: L.gardenTonic[0], y: L.gardenTonic[1], script: [{ steps: [{ do: 'give', item: 'sun-tonic' }, say([T('A clay cup of honey-water sits on the garden wall, still warm.', 'Una taza de barro con agua de miel reposa sobre el muro del huerto, todavía tibia.')]), { do: 'hide', entity: 'garden-tonic' }] }] });

  scatter(c, KIND.tree, 0.06, 41, (x, y, g) => g === KIND.grass && Math.abs(y - L.roadY) >= 4 && !(x >= 23 && x <= 37 && y <= 8) && !(x >= 1 && x <= 14 && y >= 20) && y < L.height - 2 && x > 1 && x < L.width - 2);
  c.warp(...L.eastWarp, { map: 'reedway', x: REEDWAY.westWarp[0] + 1, y: REEDWAY.westWarp[1], facing: 'east' });
  return c;
}

// ---- Cinderstair: the route east, an ash road to the glassworks ------------------------------------

function cinderstair() {
  const S = CINDERSTAIR;
  const c = new Canvas('cinderstair', S.width, S.height, [{ name: T('Cinderstair', 'Cinderstair'), hue: 350, order: { mode: 'counter' }, mist: { hue: 20, strength: 0.15 } }]);
  c.fillGround(KIND.sand);
  c.border(KIND.rock);
  // Cliffs along the north and south edges: ground two tiles up, which cannot be climbed and stops the view.
  for (const [x, y] of [...c.cells(8, 1, S.width - 2, 3), ...c.cells(8, S.height - 4, S.width - 2, S.height - 2)]) c.setLevel(x, y, 4);
  // The gatehouse: a wall of stone across the road with one gap, where the warden stands.
  for (let y = 1; y < S.height - 1; y++) if (y !== S.warden[1]) c.setObject(S.warden[0], y, KIND.rock);
  c.road(S.road);
  c.rectZone(20, 8, 24, 10, 7);
  c.rectZone(36, 8, 40, 13, 7);
  c.rectZone(40, 18, 46, 20, 7);
  c.setObject(...S.beacon, KIND.beacon);

  c.entity(sign('stair-sign', S.sign, T('Cinderstair. The old kiln road climbs to the glassworks. A warden keeps the gate until the lamps of Lanternford burn.', 'Cinderstair. El viejo camino del horno sube a la vidriería. Una guardiana vigila la puerta hasta que ardan los faroles de Lanternford.'), 'east'));
  c.entity({
    id: 'gate-warden', kind: 'person', x: S.warden[0], y: S.warden[1], facing: 'west',
    script: [
      { when: { flag: 'lamps-lit' }, steps: [{ do: 'face', entity: 'gate-warden', facing: 'player' }, say([T('The lamps of Lanternford are lit; I saw the glow from the wall. Pass, and mind the ash.', 'Los faroles de Lanternford están encendidos; vi el resplandor desde el muro. Pasa, y cuidado con la ceniza.')], T('Warden', 'Guardiana')), { do: 'set', flag: 'gate-open' }, { do: 'hide', entity: 'gate-warden' }] },
      { steps: [{ do: 'face', entity: 'gate-warden', facing: 'player' }, say([T('The gate stays shut until the lamps of Lanternford burn. West of the meadow, past the marsh. Come back then.', 'La puerta sigue cerrada hasta que ardan los faroles de Lanternford. Al oeste del prado, pasado el pantano. Vuelve entonces.')], T('Warden', 'Guardiana'))] },
    ],
  });
  c.entity(challenger('cinder-scout', S.scout, 'south', 'scout-beaten', 1, 'steady',
    [{ species: 'cindrel', level: 8 }, { species: 'duskmoth', level: 7 }],
    T('A scout in a soot-grey cloak steps out of the ash. "Glassworks business is for those who can hold their own. Hold yours."', 'Un explorador con capa gris de hollín sale de la ceniza. "Los asuntos de la vidriería son para quien sabe defenderse. Defiéndete."'),
    T('"You hold. The road is yours, as far as the kiln."', '"Aguantas. El camino es tuyo, hasta el horno."')));
  c.entity(bench('kiln-bench', S.bench, T('A bench of fired brick, still warm from some old fire. You sit a while.', 'Un banco de ladrillo cocido, aún tibio de algún viejo fuego. Te sientas un rato.'), T('You rest on the bench. Your party is whole again, and this is where you will wake if a battle goes badly.', 'Descansas en el banco. Tu grupo está entero otra vez, y aquí despertarás si una batalla sale mal.')));
  c.entity(challenger('kiln-warden', S.kilnWarden, 'south', 'kiln-beaten', 1, 'keen',
    [{ species: 'kilnback', level: 10 }, { species: 'thistlemaw', level: 9 }, { species: 'cindrel', level: 9 }],
    T('The kiln-warden raises a blackened ladle. "Nobody reaches the glasswell without getting past me first."', 'La guardiana del horno alza un cucharón ennegrecido. "Nadie llega al pozo de cristal sin pasar antes por mí."'),
    T('"The fire in me is out, and the way is clear. Go and wake the lens."', '"El fuego en mí se apagó y el camino está libre. Ve a despertar la lente."')));
  const keep = near([...S.road, S.sign, S.bench, S.scout, S.kilnWarden, S.warden], 1);
  scatter(c, KIND.rock, 0.07, 53, (x, y, g) => g === KIND.sand && !keep(x, y) && x > 7 && y > 3 && y < S.height - 4);
  // Road tiles stay clear whatever the scatter did (it skips cells with objects, but the road was drawn first).
  c.warp(...S.westWarp, { map: 'meadow', x: MEADOW.eastWarp[0] - 1, y: MEADOW.eastWarp[1], facing: 'west' });
  c.warp(...S.eastWarp, { map: 'glasswell', x: GLASSWELL.westWarp[0] + 1, y: GLASSWELL.westWarp[1], facing: 'east' });
  return c;
}

// ---- Glasswell: the end of the road ----------------------------------------------------------

function glasswell() {
  const G = GLASSWELL;
  const c = new Canvas('glasswell', G.width, G.height, [{ name: T('Glasswell', 'Glasswell'), hue: 262, order: { mode: 'bands', bands: [{ from: 240, to: 300 }, { from: 60, to: 120 }] }, sky: { top: [0.3, 0.32, 0.62], horizon: [0.78, 0.7, 0.92] } }]);
  c.fillGround(KIND.sand);
  c.border(KIND.rock);
  c.road([[1, G.lens[1]], [G.lens[0] - 1, G.lens[1]]]);
  c.setObject(...G.beacon, KIND.beacon);
  c.entity(sign('well-sign', G.sign, T('Glasswell. The great lens has been clouded since the last lamp went out. It wakes for someone who has brought colour back to every region.', 'Glasswell. La gran lente está nublada desde que se apagó la última lámpara. Despierta para quien haya devuelto el color a cada región.'), 'east'));
  c.entity({ id: 'great-lens', kind: 'lens', x: G.lens[0], y: G.lens[1], facing: 'west', interact: { text: T('The great lens is clouded. Something in the lands behind you still sleeps: the hearth, the three basins of the meadow, the marsh and its hedge, the town, the stair.', 'La gran lente está nublada. Algo en las tierras que dejaste atrás aún duerme: el hogar, las tres cuencas del prado, el pantano y su seto, el pueblo, la escalera.') } });
  const keep = near([[G.westWarp[0], G.westWarp[1]], G.sign, G.lens, G.beacon], 2);
  scatter(c, KIND.rock, 0.12, 71, (x, y, g) => g === KIND.sand && !keep(x, y) && Math.abs(y - G.lens[1]) >= 2);
  c.warp(...G.westWarp, { map: 'cinderstair', x: CINDERSTAIR.eastWarp[0] - 1, y: CINDERSTAIR.eastWarp[1], facing: 'west' });
  return c;
}

/** Every new map, painted, by name. */
export function buildMaps() {
  const maps = { reedway: reedway(), lanternford: lanternford(), cinderstair: cinderstair(), glasswell: glasswell() };
  return maps;
}

/** The warps the meadow gains, at the two ends of its road. */
export const MEADOW_WARPS = [
  { x: MEADOW.westWarp[0], y: MEADOW.westWarp[1], to: { map: 'reedway', x: REEDWAY.eastWarp[0] - 1, y: REEDWAY.eastWarp[1], facing: 'west' } },
  { x: MEADOW.eastWarp[0], y: MEADOW.eastWarp[1], to: { map: 'cinderstair', x: CINDERSTAIR.westWarp[0] + 1, y: CINDERSTAIR.westWarp[1], facing: 'east' } },
];
