// Tickwood's five maps, painted from a compact description. Every map is a function that takes nothing and returns a
// `Canvas` (paint.mjs); `buildMaps()` returns them by name. Nothing is random: scatters come from `hash`.
//
// The three shrines use the three views on purpose, and each one's answer is a code of three numbers that three dials
// are set to and a gong checks (content.mjs: dialScript, gongScript):
//  - the Plan Court keeps its counts in three sealed rooms of tall bramble: only the plan view sees into them;
//  - the Shoulder Garden keeps its counts on tablets behind a half-tile rail: only the chase camera, which stands
//    higher than a first-person eye, sees their faces over it;
//  - the Eye Halls keep their counts low on the end walls of three halls: first person reads them close; the chase
//    camera's own figure stands in front of them, and from above a stone has no face.
// The numbers can also be found by trying: the gong says how many dials are right.

import { MOSSGEAR_MUSIC, SHOULDER_GARDEN_MUSIC } from './music.mjs';
import { T } from './text.mjs';
import { ESCAPEMENT, EYE, HOLLOW, PLAN, SHOULDER } from './layout.mjs';
import { dialScript, gongScript } from './content.mjs';
import { Canvas, hash } from './paint.mjs';
import { KIND } from './tileset.mjs';

const say = (pages, speaker) => ({ do: 'say', pages, ...(speaker ? { speaker } : {}) });
const sign = (id, [x, y], text, facing = 'south') => ({ id, kind: 'sign', sprite: 'plaque', x, y, facing, interact: { text } });
const person = (id, sprite, [x, y], facing, script) => ({ id, kind: 'person', sprite, x, y, facing, script });
const bench = (id, [x, y], intro, outro, facing = 'south') => ({ id, kind: 'sign', sprite: 'plaque', x, y, facing, script: [{ steps: [say([intro]), { do: 'rest' }, say([outro])] }] });
const challenger = (id, sprite, [x, y], facing, flagId, sight, skill, party, before, after) => ({ id, kind: 'person', sprite, x, y, facing, challenger: { sight, party, skill, before, after, flag: flagId } });
const dial = (shrine, i, [x, y]) => ({ id: `${shrine}-dial-${i}`, kind: 'dial', sprite: 'dial', x, y, facing: 'south', script: dialScript(shrine, i) });
const gong = (shrine, [x, y], code, facing = 'south') => ({ id: `${shrine}-gong`, kind: 'gong', sprite: 'bell', x, y, facing, script: gongScript(shrine, code) });
const RESTED = T('You rest a while. Your party is whole again, and this is where you will wake if a battle goes badly.', 'Descansas un rato. Tu grupo está entero otra vez, y aquí despertarás si un combate sale mal.', 'Tu te reposes un moment. Ton groupe est de nouveau entier, et c\'est ici que tu te réveilleras si un combat tourne mal.');

/** Scatter `kind` objects over cells `ok` allows, at a density from 0 to 1. */
function scatter(c, kind, density, seed, ok) {
  for (let y = 1; y < c.height - 1; y++) {
    for (let x = 1; x < c.width - 1; x++) {
      if (c.objects[c.at(x, y)] !== 255 || c.encounters[c.at(x, y)] !== 0 || c.entityAt(x, y) || c.warps.some(w => w.x === x && w.y === y)) continue;
      if (hash(x, y, seed) < density && ok(x, y, c.ground[c.at(x, y)])) c.object(x, y, kind);
    }
  }
}

/** True when (x, y) is within `r` tiles (box distance) of any of the points. */
const near = (points, r) => (x, y) => points.some(([px, py]) => Math.abs(px - x) <= r && Math.abs(py - y) <= r);

// ---- Hollow: the hub --------------------------------------------------------------------------------------

function hollow() {
  const H = HOLLOW;
  const c = new Canvas('hollow', H.width, H.height, [
    { name: T('Mossgear', 'Mossgear', 'Mossgear'), hue: 175, order: { mode: 'clockwise' }, mist: { hue: 175, strength: 0.12 }, music: MOSSGEAR_MUSIC },
    { name: T('Brassfall', 'Brassfall', 'Brassfall'), hue: 35, order: { mode: 'counter' }, mist: { hue: 30, strength: 0.1 } },
    { name: T('Oilmere', 'Oilmere', 'Oilmere'), hue: 275, order: { mode: 'both' }, sky: { top: [0.2, 0.28, 0.5], horizon: [0.62, 0.52, 0.8] } },
  ]);
  c.fill(KIND.moss);
  c.region(0, 0, H.brassX - 1, H.height - 1, 0);
  c.region(H.brassX, 0, H.oilX - 1, H.height - 1, 1);
  c.region(H.oilX, 0, H.width - 1, H.height - 1, 2);
  c.rect(H.brassX, 1, H.oilX - 1, H.height - 2, KIND.grit);
  c.border(KIND.geartree);
  c.rectObjects(H.width - 2, 0, H.width - 2, H.height - 1, KIND.geartree);

  // The plateau: ground two levels up, with a crown five levels up that no one can climb (a cliff).
  const P = H.plateau;
  c.rect(P.x0, P.y0, P.x1, P.y1, KIND.plate);
  for (const [x, y] of c.cells(P.x0, P.y0, P.x1, P.y1)) c.level(x, y, P.level);
  const K = H.crown;
  c.rect(K.x0, K.y0, K.x1, K.y1, KIND.plate);
  for (const [x, y] of c.cells(K.x0, K.y0, K.x1, K.y1)) c.level(x, y, K.level);

  // Patches of fern, one table for each region; the roads that cross them clear the zone.
  c.zone(3, 12, 9, 16, 1);
  c.zone(3, 27, 10, 31, 1);
  c.zone(21, 27, 26, 31, 2);
  c.zone(31, 27, 36, 31, 2);
  c.zone(39, 16, 43, 20, 3);
  c.zone(49, 16, 52, 20, 3);
  c.pool(41, 30, 3.4, 2.2);
  c.pool(41, 9, 3, 2.2);
  c.pool(52, 12, 2.2, 1.8);

  // Roads: the spine, and a path to each lamp, door and the gate.
  c.road([[1, H.roadY], [H.gatekeeper[0], H.roadY]]);
  c.road([[H.mossBeacon[0], H.mossBeacon[1]], [H.mossBeacon[0], H.roadY]]);
  c.road([[H.planDoor[0], H.planDoor[1] + 1], [H.planDoor[0], H.roadY]]);
  c.road([[H.ladder[0], H.ladder[1] + 1], [H.ladder[0], H.roadY]]);
  c.road([[H.shoulderDoor[0], H.roadY + 1], [H.shoulderDoor[0], H.shoulderDoor[1] - 1]]);
  c.road([[H.mereBeacon[0], H.eyeDoor[1]], [H.mereBeacon[0], H.roadY]]);
  c.road([[H.mereBeacon[0], H.eyeDoor[1]], [H.eyeDoor[0] - 1, H.eyeDoor[1]]]);
  c.object(...H.mossBeacon, KIND.beacon);
  c.object(...H.gantryBeacon, KIND.beacon);
  c.object(...H.mereBeacon, KIND.beacon);
  for (const door of [H.planDoor, H.ladder, H.shoulderDoor, H.eyeDoor, H.escapeDoor]) c.ground_(...door, KIND.hatch);
  // The gate: a hatch at the end of the road, walled on three sides, so that the only way to it is past the gatekeeper.
  c.object(H.escapeDoor[0], H.escapeDoor[1] - 1, KIND.girder);
  c.object(H.escapeDoor[0], H.escapeDoor[1] + 1, KIND.girder);

  // A rail along the weigh-yard, half a tile tall: the eye sees over it. A gap lets the plateau's path through.
  for (let x = 20; x <= 36; x++) if (x !== H.ladder[0]) c.wall(x, 21, KIND.rail, 2);
  // A windbreak behind the cot, three quarters of a tile tall: higher than a first-person eye, lower than the chase camera's.
  for (let x = H.cot[0] - 1; x <= H.cot[0] + 1; x++) c.wall(x, H.cot[1] - 1, KIND.girder, 3);
  // A few pylons, two tiles tall, that no eye sees over.
  for (const [x, y] of [[10, 10], [18, 19], [34, 6], [40, 26], [31, 30], [22, 5]]) c.wall(x, y, KIND.geartree, 6);
  // A plate that is blocked in the collision layer though its kind is open, and a girder that is open in it though its kind is a wall (a curtain: it hides what is behind, and can be walked through).
  c.ground_(16, 20, KIND.plate);
  c.collision[c.at(16, 20)] = 1;
  c.object(15, 26, KIND.girder);
  c.collision[c.at(15, 26)] = 2;

  c.entity(person('elder', 'winder', H.elder, 'south', [
    {
      when: cmpLessThan('winding-key'),
      steps: [
        say([T('Ah, the new apprentice. Take this key and this oil. Every winder carries both.', 'Ah, llega alguien nuevo al oficio. Toma esta llave y este aceite. Todo remontador lleva ambos.', 'Ah, voilà la relève. Prends cette clé et cette huile. Tout remonteur porte les deux.'), T('The Escapement is east, past a gate that wants three seals. Three shrines keep them: one is read from above, one over your own shoulder, one with your own eyes.', 'El Escapement está al este, tras una puerta que pide tres sellos. Tres santuarios los guardan: uno se lee desde arriba, otro por encima del hombro, otro con tus propios ojos.', 'L\'Escapement est à l\'est, derrière une porte qui veut trois sceaux. Trois sanctuaires les gardent : l\'un se lit d\'en haut, un autre par-dessus l\'épaule, un autre de tes propres yeux.')], T('Elder', 'Anciana', 'Ancienne')),
        { do: 'give', item: 'winding-key' },
        { do: 'give', item: 'oil-cup', count: 2 },
        say([T('If a shrine will not read in one view, try another. The dials will tell you when you are close.', 'Si un santuario no se lee en una vista, prueba otra. Los diales te dirán cuándo estás cerca.', 'Si un sanctuaire ne se lit pas dans une vue, essaie-en une autre. Les cadrans te diront quand tu es près.')], T('Elder', 'Anciana', 'Ancienne')),
      ],
    },
    { when: { flag: 'journey-complete' }, steps: [{ do: 'face', entity: 'elder', facing: 'player' }, say([T('The wood is ticking again. I never doubted you. Much.', 'El bosque vuelve a hacer tic. Nunca dudé de ti. Mucho.', 'Le bois refait tic. Je n\'ai jamais douté de toi. Beaucoup.')], T('Elder', 'Anciana', 'Ancienne'))] },
    { when: { flag: `beacon:${H.mossBeacon[0]},${H.mossBeacon[1]}` }, steps: [{ do: 'face', entity: 'elder', facing: 'player' }, say([T('I saw the Mossgear lamp catch from here. Good. Now the shrines.', 'Vi prender la lámpara de Mossgear desde aquí. Bien. Ahora, los santuarios.', 'J\'ai vu prendre la lampe de Mossgear d\'ici. Bien. Maintenant, les sanctuaires.')], T('Elder', 'Anciana', 'Ancienne'))] },
    { steps: [{ do: 'face', entity: 'elder', facing: 'player' }, say([T('East for the gate, and a seal from each shrine first. Rest on the cot if you are weary.', 'Al este está la puerta, pero antes un sello de cada santuario. Descansa en el catre si el camino pesa.', 'La porte est à l\'est, mais d\'abord un sceau de chaque sanctuaire. Repose-toi sur la couchette si la route est longue.')], T('Elder', 'Anciana', 'Ancienne'))] },
  ]));
  c.entity(bench('winders-cot', H.cot, T('A cot of canvas and brass, warm from someone else\'s sleep. You sit a while.', 'Un catre de lona y latón, tibio del sueño de otro. Te sientas un rato.', 'Une couchette de toile et de laiton, tiède du sommeil d\'un autre. Tu t\'assois un moment.'), RESTED));
  c.entity(sign('road-sign', H.roadSign, T('Tickwood. West is Mossgear, the middle is Brassfall, east is Oilmere and the gate. Three doors lead to the three shrines.', 'Tickwood. Al oeste está Mossgear, en el centro Brassfall, al este Oilmere y la puerta. Tres puertas llevan a los tres santuarios.', 'Tickwood. À l\'ouest Mossgear, au milieu Brassfall, à l\'est Oilmere et la porte. Trois portes mènent aux trois sanctuaires.'), 'north'));
  c.entity({ id: 'sleeping-paletick', kind: 'creature', sprite: 'tick', x: H.cot[0] - 7, y: H.cot[1] + 1, facing: 'east', blocks: false, interact: { text: T('A Paletick sleeps curled on a warm plate, ticking very slowly.', 'Un Paletick duerme enroscado sobre una placa tibia, haciendo tic muy despacio.', 'Un Paletick dort enroulé sur une plaque tiède, en faisant tic très lentement.') } });
  c.entity({
    id: 'lens-pane', kind: 'item', sprite: 'can', x: H.lens[0], y: H.lens[1],
    script: [{ steps: [{ do: 'give', item: 'clear-lens' }, say([T('You find a spare lens pane wrapped in a rag, tucked into the moss.', 'Encuentras un cristal de lente de repuesto envuelto en un trapo, entre el musgo.', 'Tu trouves un verre de lentille de rechange enveloppé dans un chiffon, glissé dans la mousse.')]), { do: 'hide', entity: 'lens-pane' }] }],
  });
  c.entity(challenger('ferrier', 'winder', H.ferrier, 'east', 'ferrier-beaten', 3, 'novice', [{ species: 'rustnib', level: 4 }],
    T('A ferrier looks up from a hoof of brass. "Nobody climbs to the Mossgear lamp unshod. Show me your creature."', 'Un herrador levanta la vista de un casco de latón. "Nadie sube a la lámpara de Mossgear sin herrar. Enséñame a tu criatura."', 'Un maréchal lève les yeux d\'un sabot de laiton. « Personne ne monte à la lampe de Mossgear sans fer. Montre-moi ta créature. »'),
    T('"Well shod. The lamp is yours to light."', '"Bien herrado. La lámpara es tuya para encender."', '« Bien ferré. La lampe est à toi, allume-la. »')));
  c.entity(person('plateau-reader', 'reader', [H.plateau.x0 + 1, H.plateau.y0 + 3], 'east', [{ steps: [{ do: 'face', entity: 'plateau-reader', facing: 'player' }, say([T('Up here the beacon reads like a page. Down there it reads like a smudge. Jump down anywhere; the ladder will bring you back.', 'Aquí arriba la baliza se lee como una página. Allá abajo, como una mancha. Salta por donde quieras; la escalera te devolverá.', 'Ici, la balise se lit comme une page. En bas, comme une tache. Saute où tu veux ; l\'échelle te ramènera.')], T('Reader', 'Lectora', 'Lectrice'))] }]));
  c.entity(challenger('tallyman', 'reader', H.tallyman, 'south', 'tallyman-beaten', 2, 'steady', [{ species: 'brassmoth', level: 7 }, { species: 'lichwhirl', level: 6 }],
    T('A tallyman taps a ledger. "Everything that crosses the yard is counted. Count yourself against my pair."', 'Un contador golpea un libro de cuentas. "Todo lo que cruza el patio se cuenta. Cuéntate contra mi pareja."', 'Un pointeur tapote un registre. « Tout ce qui traverse la cour est compté. Compte-toi contre ma paire. »'),
    T('"Counted and beaten. The yard is open to you."', '"Contado y vencido. El patio está abierto para ti."', '« Compté et battu. La cour t\'est ouverte. »')));
  c.entity(sign('stir-note', [H.stirPlate[0], H.stirPlate[1] + 1], T('Loose plates in the road, here and there. They have been known to bite.', 'Placas sueltas en el camino, aquí y allá. Se sabe que muerden.', 'Des plaques branlantes sur la route, ici et là. On les dit mordantes.')));
  c.entity(bench('stove', H.stove, T('A stove of riveted iron, still glowing. You warm your hands a while.', 'Una estufa de hierro remachado, aún brillante. Te calientas las manos un rato.', 'Un poêle de fer riveté, encore rougeoyant. Tu te réchauffes les mains un moment.'), RESTED));
  c.entity(challenger('drover', 'winder', H.drover, 'south', 'drover-beaten', 2, 'keen', [{ species: 'oilskink', level: 8 }, { species: 'tidevane', level: 8 }, { species: 'embergear', level: 8 }],
    T('A drover leans on a crook of copper pipe. "My three do not like strangers on the mere road. Convince them."', 'Un arriero se apoya en un cayado de tubo de cobre. "A mis tres no les gustan los extraños en el camino del lago. Convéncelos."', 'Un meneur s\'appuie sur une houlette de tuyau de cuivre. « Mes trois n\'aiment pas les inconnus sur la route de la mare. Convaincs-les. »'),
    T('"My three know you now. Walk on."', '"Mis animales ya te conocen. Sigue."', '« Mes bêtes te connaissent, maintenant. Avance. »')));
  c.entity(person('gatekeeper', 'reader', H.gatekeeper, 'west', [
    { when: { flag: 'gate-open' }, steps: [say([T('The gate is open. Mind the ticking.', 'La puerta está abierta. Cuidado con el tic.', 'La porte est ouverte. Attention au tic.')], T('Gatekeeper', 'Portera', 'Portière'))] },
    {
      when: { all: [{ flag: 'item:plan-seal', op: '>=', value: 1 }, { flag: 'item:shoulder-seal', op: '>=', value: 1 }, { flag: 'item:eye-seal', op: '>=', value: 1 }, { flag: 'item:winding-key', op: '>=', value: 1 }] },
      steps: [
        say([T('A winder\'s key, and three seals, one from each view. The gate remembers you.', 'La llave de un remontador, y tres sellos, uno de cada vista. La puerta te recuerda.', 'La clé d\'un remonteur, et trois sceaux, un de chaque vue. La porte se souvient de toi.')], T('Gatekeeper', 'Portera', 'Portière')),
        { do: 'take', item: 'plan-seal' },
        { do: 'take', item: 'shoulder-seal' },
        { do: 'take', item: 'eye-seal' },
        { do: 'set', flag: 'gate-open' },
        // She shuffles one tile at once and walks the rest of the way aside, a staged moment (docs/SCRIPTS.md, "Staging").
        { do: 'move', entity: 'gatekeeper', x: H.gateAside[0], y: H.gateAside[1] + 1 },
        { do: 'walk-to', entity: 'gatekeeper', x: H.gateAside[0], y: H.gateAside[1], speed: 1.5 },
        { do: 'face', entity: 'gatekeeper', facing: 'south' },
        { do: 'say', pages: [T('She steps aside. "Go on, then. It has been waiting a long time."', 'Se hace a un lado. "Adelante, entonces. Hace mucho que espera."', 'Elle s\'écarte. « Vas-y, alors. Il attend depuis longtemps. »')], speaker: T('Gatekeeper', 'Portera', 'Portière') },
        { do: 'end' },
      ],
    },
    { steps: [{ do: 'face', entity: 'gatekeeper', facing: 'player' }, say([T('The gate wants your winding key and three seals: Plan, Shoulder and Eye. Not two. Not almost.', 'La puerta pide tu llave de cuerda y tres sellos: Plano, Hombro y Ojo. No dos. No casi.', 'La porte veut ta clé de remontage et trois sceaux : Plan, Épaule et Regard. Pas deux. Pas presque.')], T('Gatekeeper', 'Portera', 'Portière'))] },
  ]));
  c.entity({ id: 'gate-lamp', kind: 'door', sprite: 'bell', x: H.gateLamp[0], y: H.gateLamp[1], facing: 'west', blocks: false, interact: { text: T('A lamp by the gate, burning steady.', 'Una lámpara junto a la puerta, ardiendo firme.', 'Une lampe près de la porte, brûlant d\'une flamme régulière.') } });
  c.entity(sign('plan-note', [H.planDoor[0] + 1, H.planDoor[1]], T('The Plan Court. A plan is read from above.', 'El Patio del Plano. Un plano se lee desde arriba.', 'La Cour du Plan. Un plan se lit d\'en haut.'), 'west'));
  c.entity(sign('shoulder-note', [H.shoulderDoor[0] + 1, H.shoulderDoor[1] - 1], T('The Shoulder Garden. Some things are seen over a shoulder.', 'El Jardín del Hombro. Algunas cosas se ven por encima del hombro.', 'Le Jardin de l\'Épaule. Certaines choses se voient par-dessus l\'épaule.'), 'west'));
  c.entity(sign('eye-note', [H.eyeDoor[0], H.eyeDoor[1] + 1], T('The Eye Halls. Read what they say with your own eyes.', 'Las Salas del Ojo. Lee lo que dicen con tus propios ojos.', 'Les Salles du Regard. Lis ce qu\'elles disent de tes propres yeux.'), 'north'));

  const keep = near([[H.mossBeacon[0], H.roadY], [H.planDoor[0], H.roadY], [H.ladder[0], H.roadY], [H.shoulderDoor[0], H.roadY], [H.mereBeacon[0], H.roadY], [H.mereBeacon[0], 8], H.gatekeeper, H.start], 2);
  scatter(c, KIND.geartree, 0.045, 17, (x, y, g) => g === KIND.moss && Math.abs(y - H.roadY) >= 3 && !keep(x, y) && y > 2 && y < H.height - 2 && x < H.width - 3);
  scatter(c, KIND.girder, 0.012, 29, (x, y, g) => (g === KIND.moss || g === KIND.grit) && Math.abs(y - H.roadY) >= 3 && !keep(x, y) && !(x >= P.x0 - 1 && x <= P.x1 + 1 && y >= K.y0 - 1 && y <= P.y1 + 3) && y > 2 && y < H.height - 2 && x < H.width - 3);

  c.warp(...H.planDoor, { map: 'plan-court', x: PLAN.arrive[0], y: PLAN.arrive[1], facing: 'north' });
  c.warp(...H.ladder, { map: 'hollow', x: H.ladderTop[0], y: H.ladderTop[1], facing: 'north' });
  c.warp(...H.shoulderDoor, { map: 'shoulder-garden', x: SHOULDER.arrive[0], y: SHOULDER.arrive[1], facing: 'north' });
  c.warp(...H.eyeDoor, { map: 'eye-halls', x: EYE.arrive[0], y: EYE.arrive[1], facing: 'north' });
  c.warp(...H.escapeDoor, { map: 'escapement', x: ESCAPEMENT.arrive[0], y: ESCAPEMENT.arrive[1], facing: 'east' });
  return c;
}

/** A script case condition: fewer than one of an item held. */
const cmpLessThan = item => ({ flag: `item:${item}`, op: '<', value: 1 });

// ---- Plan Court: counts kept in sealed rooms, readable only from above ---------------------------------------------

function planCourt() {
  const P = PLAN;
  const c = new Canvas('plan-court', P.width, P.height, [
    { name: T('Plan Court', 'Patio del Plano', 'Cour du Plan'), hue: 285, order: { mode: 'bands', bands: [{ from: 255, to: 315 }, { from: 45, to: 105 }] }, mist: { hue: 285, strength: 0.14 }, sky: { top: [0.34, 0.3, 0.6], horizon: [0.8, 0.7, 0.9] } },
  ]);
  c.fill(KIND.grit);
  c.border(KIND.geartree);
  c.zone(2, 14, 6, 18, 4);
  c.zone(24, 14, 27, 18, 4);
  // The block of rooms: bramble walls two tiles tall, interiors of grit and cairns, no door anywhere.
  const B = P.block;
  for (const [x, y] of c.cells(B.x0, B.y0, B.x1, B.y1)) c.wall(x, y, KIND.bramble, 8);
  P.rooms.forEach((room, i) => {
    for (const y of P.roomRows) for (let x = room.x0; x <= room.x1; x++) {
      c.clear(x, y);
      c.wallHeights[c.at(x, y)] = 0;
      c.ground_(x, y, KIND.moss);
    }
    for (const [x, y] of P.cairns[i]) c.object(x, y, KIND.cairn);
  });
  c.road([[P.arrive[0], P.arrive[1]], [P.arrive[0], P.walkY]]);
  c.road([[7, P.walkY], [23, P.walkY]]);
  c.ground_(...P.hatch, KIND.hatch);
  for (const [x, y] of [[P.arrive[0] - 1, P.arrive[1]], [P.arrive[0] + 1, P.arrive[1]], [P.hatch[0] - 1, P.hatch[1]], [P.hatch[0] + 1, P.hatch[1]]]) c.object(x, y, KIND.geartree);
  P.dials.forEach((at, i) => c.entity(dial('plan', i + 1, at)));
  c.entity(gong('plan', P.gong, P.code));
  c.entity(sign('plan-plaque', P.plaque, T('The three rooms keep their counts, and a roof of bramble keeps the rooms. From the ground they are walls. From above, a plan is plain. Set the dials, left to right, to the cairns in each room, west to east, then strike the gong.', 'Las tres salas guardan sus cuentas, y un techo de zarzas guarda las salas. Desde el suelo son muros. Desde arriba, un plano es claro. Ajusta los diales, de izquierda a derecha, a los montones de cada sala, de oeste a este, y golpea el gong.', 'Les trois salles gardent leurs comptes, et un toit de ronces garde les salles. Du sol, ce sont des murs. D\'en haut, un plan est clair. Règle les cadrans, de gauche à droite, sur les cairns de chaque salle, d\'ouest en est, puis frappe le gong.'), 'east'));
  scatter(c, KIND.geartree, 0.03, 41, (x, y, g) => g === KIND.grit && (y > B.y1 + 5 || y < B.y0 - 3) && Math.abs(x - P.arrive[0]) > 2 && y > 1 && y < P.height - 2);
  c.warp(...P.hatch, { map: 'hollow', x: HOLLOW.planDoor[0], y: HOLLOW.planDoor[1] + 1, facing: 'south' });
  return c;
}

// ---- Shoulder Garden: tablets behind a half-tile rail, readable only from the chase camera -------------------------

function shoulderGarden() {
  const S = SHOULDER;
  const c = new Canvas('shoulder-garden', S.width, S.height, [
    { name: T('Shoulder Garden', 'Jardín del Hombro', "Jardin de l'Épaule"), hue: 170, order: { mode: 'counter' }, mist: { hue: 170, strength: 0.15 }, sky: { top: [0.2, 0.5, 0.55], horizon: [0.75, 0.9, 0.88] }, music: SHOULDER_GARDEN_MUSIC },
  ]);
  c.fill(KIND.moss);
  c.border(KIND.geartree);
  c.zone(2, 3, 8, 8, 5);
  c.zone(26, 3, 31, 8, 5);
  // The ring of rail, three quarters of a tile tall: higher than a first-person eye (half a tile), which it stops, and lower than the
  // chase camera's (nine tenths of a tile), which sees over it to the tablets, a full tile tall, whose faces carry the bars.
  const R = S.ring;
  for (const [x, y] of c.cells(R.x0, R.y0, R.x1, R.y1)) if (x === R.x0 || x === R.x1 || y === R.y0 || y === R.y1) c.wall(x, y, KIND.rail, 3);
  for (const [x, y] of c.cells(R.x0 + 1, R.y0 + 1, R.x1 - 1, R.y1 - 1)) c.ground_(x, y, KIND.grit);
  for (const [x, y, bars] of S.tablets) c.object(x, y, KIND[`tablet-${['i', 'ii', 'iii'][bars - 1]}`]);
  // The way to the stone, and the stone itself: clear, level ground for six tiles behind it, so the camera has room to stand back.
  c.road([[S.arrive[0], S.arrive[1]], [S.stone[0], S.stone[1]]]);
  c.ground_(...S.stone, KIND.hatch);
  c.ground_(...S.hatch, KIND.hatch);
  S.dials.forEach((at, i) => c.entity(dial('shoulder', i + 1, at)));
  c.entity(gong('shoulder', S.gong, S.code));
  c.entity(sign('shoulder-plaque', S.plaque, T('Three tablets stand in the ring, behind a rail too high for your own eye. Stand on the plate and look over it from behind your own shoulders, where the camera stands higher. Set the dials, left to right, to the bars on the tablets, west to east, then strike the gong.', 'Tres tablillas se alzan en el anillo, tras una barandilla demasiado alta para tu propio ojo. Ponte en la placa y mira por encima desde detrás de tus hombros. Ajusta los diales, de izquierda a derecha, a las barras de las tablillas, de oeste a este, y golpea el gong.', 'Trois tablettes se dressent dans l\'anneau, derrière une rambarde trop haute pour ton propre regard. Tiens-toi sur la plaque et regarde par-dessus, de derrière tes épaules. Règle les cadrans, de gauche à droite, sur les barres des tablettes, d\'ouest en est, puis frappe le gong.'), 'north'));
  const keep = (x, y) => x >= 10 && x <= 22 && y >= 12 && y <= 19;
  scatter(c, KIND.geartree, 0.04, 53, (x, y, g) => g === KIND.moss && !keep(x, y) && !(x >= R.x0 - 1 && x <= R.x1 + 1 && y <= R.y1 + 1) && Math.abs(x - S.arrive[0]) > 1 && y > 1 && y < S.height - 2);
  c.warp(...S.hatch, { map: 'hollow', x: HOLLOW.shoulderDoor[0], y: HOLLOW.shoulderDoor[1] - 1, facing: 'north' });
  return c;
}

// ---- Eye Halls: notches low on the end walls of three roofed halls, read close in first person -----------------------

function eyeHalls() {
  const E = EYE;
  const c = new Canvas('eye-halls', E.width, E.height, [
    { name: T('Eye Halls', 'Salas del Ojo', 'Salles du Regard'), hue: 330, order: { mode: 'clockwise' }, mist: { hue: 330, strength: 0.12 }, sky: { top: [0.5, 0.3, 0.5], horizon: [0.92, 0.7, 0.78] } },
  ]);
  c.fill(KIND.moss);
  c.border(KIND.girder);
  const R = E.rotunda;
  // The rotunda, its stem and its three halls are roofed deck inside walls of girder. Rings first, then the insides, so a
  // room's ring never covers the room beside it; the mouths are the cells where a hall's inside meets the rotunda's wall.
  const [west, north, east] = E.halls;
  const rooms = [
    [R.x0, R.y0, R.x1, R.y1],
    [E.stem.x, E.stem.y0, E.stem.x, E.stem.y1],
    [north.end[0], north.end[1] + 1, north.end[0], R.y0 - 1],
    [west.end[0] + 1, west.end[1], R.x0 - 1, west.end[1]],
    [R.x1 + 1, east.end[1], east.end[0] - 1, east.end[1]],
  ];
  for (const [x0, y0, x1, y1] of rooms) for (const [x, y] of c.cells(x0 - 1, y0 - 1, x1 + 1, y1 + 1)) c.object(x, y, KIND.girder);
  for (const [x0, y0, x1, y1] of rooms) {
    for (const [x, y] of c.cells(x0, y0, x1, y1)) {
      c.clear(x, y);
      c.ground_(x, y, KIND.deck);
    }
  }
  for (const hall of E.halls) c.object(hall.end[0], hall.end[1], KIND[`sigil-${['i', 'ii', 'iii'][hall.notches - 1]}`]);
  c.clear(...E.hatch);
  c.ground_(...E.hatch, KIND.hatch);
  c.entity(sign('eye-plaque', E.plaque, T('Three halls end in three stones, and each stone has notches cut low on its face. Walk to the end of each hall and read them close, with your own eyes. Each dial answers the hall in its direction: left, west; middle, north; right, east. Then strike the gong.', 'Tres salas terminan en tres piedras, y cada piedra tiene muescas talladas abajo en su cara. Camina hasta el final de cada sala y léelas de cerca, con tus propios ojos. Cada dial responde a la sala de su dirección: izquierda, oeste; centro, norte; derecha, este. Luego golpea el gong.', 'Trois salles se terminent par trois pierres, et chaque pierre porte des encoches taillées bas sur sa face. Va jusqu\'au bout de chaque salle et lis-les de près, de tes propres yeux. Chaque cadran répond à la salle de sa direction : gauche, ouest ; milieu, nord ; droite, est. Puis frappe le gong.'), 'north'));
  E.dials.forEach((at, i) => c.entity(dial('eye', i + 1, at)));
  c.entity(gong('eye', E.gong, E.code, 'west'));
  c.warp(...E.hatch, { map: 'hollow', x: HOLLOW.eyeDoor[0] - 1, y: HOLLOW.eyeDoor[1], facing: 'west' });
  return c;
}

// ---- Escapement: the end of the road ----------------------------------------------------------------------------

function escapement() {
  const X = ESCAPEMENT;
  const c = new Canvas('escapement', X.width, X.height, [
    { name: T('Escapement', 'Escapement', 'Escapement'), hue: 350, order: { mode: 'bands', bands: [{ from: 320, to: 20 }, { from: 170, to: 230 }] }, mist: { hue: 350, strength: 0.1 }, sky: { top: [0.26, 0.28, 0.5], horizon: [0.9, 0.62, 0.6] } },
  ]);
  c.fill(KIND.plate);
  c.border(KIND.girder);
  c.road([[X.hatch[0], X.hatch[1]], [X.machine[0] - 1, X.machine[1]]]);
  c.ground_(...X.hatch, KIND.hatch);
  c.object(...X.beacon, KIND.beacon);
  c.entity(sign('escapement-plaque', X.plaque, T('The Escapement. A great wheel that keeps the time of the wood. It wakes for someone who has brought colour back to every region.', 'El Escapement. Una gran rueda que lleva la hora del bosque. Despierta para quien haya devuelto el color a cada región.', 'L\'Escapement. Une grande roue qui garde l\'heure du bois. Elle s\'éveille pour qui a rendu la couleur à chaque région.'), 'east'));
  c.entity({ id: 'escapement', kind: 'machine', sprite: 'bell', x: X.machine[0], y: X.machine[1], facing: 'west', interact: { text: T('The Escapement is silent and clouded. Something in the places behind you still sleeps: the moss, the plates, the oil, and the three shrines.', 'El Escapement está en silencio y nublado. Algo en los lugares que dejaste atrás aún duerme: el musgo, las placas, el aceite y los tres santuarios.', 'L\'Escapement est silencieux et voilé. Quelque chose dans les lieux derrière toi dort encore : la mousse, les plaques, l\'huile et les trois sanctuaires.') } });
  c.entity({
    id: 'homeward-cable', kind: 'sign', sprite: 'plaque', x: X.cable[0], y: X.cable[1], facing: 'west',
    script: [{ steps: [say([T('A cable hums in the floor. It runs back to the hollow, and you can ride it.', 'Un cable zumba en el suelo. Vuelve al hueco, y puedes montarlo.', 'Un câble ronronne dans le sol. Il retourne au creux, et tu peux le prendre.')]), { do: 'warp', map: 'hollow', x: HOLLOW.gateAside[0], y: HOLLOW.gateAside[1] + 1, facing: 'west' }] }],
  });
  scatter(c, KIND.girder, 0.06, 71, (x, y, g) => g === KIND.plate && Math.abs(y - X.machine[1]) >= 2 && !near([X.arrive, X.plaque, X.cable, X.beacon, X.machine], 2)(x, y));
  c.warp(...X.hatch, { map: 'hollow', x: HOLLOW.gateAside[0], y: HOLLOW.gateAside[1] + 1, facing: 'west' });
  return c;
}

/** Every map, painted, by name. */
export function buildMaps() {
  return { hollow: hollow(), 'plan-court': planCourt(), 'shoulder-garden': shoulderGarden(), 'eye-halls': eyeHalls(), escapement: escapement() };
}
