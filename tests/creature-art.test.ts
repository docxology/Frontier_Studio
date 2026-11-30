// The creature art workshop's model (C-11 and S-19): the sprites an atlas holds, choosing one for a species, starting one in the
// atlas (room, cells, sprite, first pixels, provenance) as one undo step, drawing it with the Art workshop's operations, and that
// a creature drawn here reaches the index, the party page, the battle and the three views.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createFrame } from '../src/render/frame.ts';
import { drawChase } from '../src/render/chase.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { createCreature, type MoveData } from '../src/rules/creature.ts';
import { MASTERY_LEVEL, recordCapture, recordMastery } from '../src/rules/party.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { canSave } from '../src/studio/art/files.ts';
import { type Rgba, pixelAt, strokeCommand } from '../src/studio/art/model.ts';
import { commandsFor } from '../src/studio/commands.ts';
import { readRoster } from '../src/studio/creatures/model.ts';
import { SIDES, SLOT_FRAMES, cellUses, atlasSprites, freePlaces, growImage, newSlotCommands, setSprite, slotCell, slotCellNames, slotOf, slotPicture, spriteProvenance } from '../src/studio/creatures/sprite.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { newSpriteUi, spriteSection } from '../src/studio/creatures/sprite-editor.ts';
import { installFakeDom, type FakeElement } from './support/fakedom.ts';
import { battleScene, openBattleScreen } from '../src/ui/battle.ts';
import { drawMenu, menuRect, NO_MENU_INPUT, openMenu, stepMenu, topScreen, type MenuStack } from '../src/ui/menu.ts';
import { LINE_HEIGHT } from '../src/render/font.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { rowSpriteAt } from '../src/ui/screens/index.ts';
import { ROW_SPRITE, rowPictureAt } from '../src/ui/screens/party.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { projectDir, readProject } from './support/project.ts';

const MAGENTA: Rgba = [255, 0, 255, 255];
const CYAN: Rgba = [0, 255, 255, 255];

function openStarter() {
  const { stored, maps, atlases, stringTables } = readProject();
  const store = createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
  const provenance = JSON.parse(readFileSync(`${projectDir()}/art/PROVENANCE.json`, 'utf8')).files;
  store.setArt(structuredClone(atlases) as never, provenance);
  return { store, stored, maps, stringTables };
}

type Open = ReturnType<typeof openStarter>;

/** Gives `fernwick` a sprite of its own in the store, as one undo step, and returns its id. */
function draw(open: Open, species = 'fernwick'): string {
  const plan = newSlotCommands(open.store.value, open.store.art, open.store.provenance, species);
  assert.ok(plan.ok, plan.ok ? '' : plan.reason);
  const stack = commandsFor(open.store);
  stack.group('New sprite', () => { for (const c of plan.commands) stack.run(c); });
  return plan.spriteId;
}

/** Draws the front's two cells all magenta and the back's all cyan, with the Art workshop's own pencil. */
function paint(open: Open, spriteId: string): void {
  const sprite = atlasSprites(open.store.value).find(s => s.id === spriteId)!;
  const stack = commandsFor(open.store);
  for (const side of SIDES) for (let f = 0; f < SLOT_FRAMES; f++) {
    const at = slotCell(open.store.value, sprite, side, f)!;
    stack.run(strokeCommand(at.file, at.cell, 'pencil', Array.from({ length: 256 }, (_, i) => ({ x: i % 16, y: Math.floor(i / 16) })), side === 'front' ? MAGENTA : CYAN, at.size));
  }
}

test('the Creatures workshop reads the atlas sprites and the species that use them', () => {
  const { store } = openStarter();
  assert.deepEqual(atlasSprites(store.value).map(s => s.id), ['traveler', 'signpost']);
  const traveler = atlasSprites(store.value)[0]!;
  assert.deepEqual([traveler.file, traveler.size, traveler.front, traveler.back], ['frontier-tiles.png', 16, ['traveler-south-0', 'traveler-south-1'], ['traveler-north-0', 'traveler-north-1']]);
  assert.equal(slotOf(store.value, 'fernwick'), null);
  assert.equal(readRoster(store.value)[1]!.sprite, null);
  assert.deepEqual(atlasSprites({}), []);
  assert.deepEqual(atlasSprites({ tilesets: [{ id: 'x' }, null, { atlas: { file: 'a.png', size: 16, sprites: [{ id: 'ok' }, 3] } }] }).map(s => s.id), ['ok']);
});

test('choosing a sprite for a species is one undoable edit, refused for a sprite no atlas has, and clearing it leaves no key', () => {
  const { store } = openStarter();
  const stack = commandsFor(store);
  const before = store.value;
  const none = setSprite(store.value, 'fernwick', 'nobody');
  assert.ok(!none.ok && /No atlas describes a sprite 'nobody'/.test(none.reason));
  assert.ok(!setSprite(store.value, 'ghost', 'traveler').ok);
  const set = setSprite(store.value, 'fernwick', 'traveler');
  assert.ok(set.ok);
  if (set.ok) stack.run(set.command);
  assert.equal(readRoster(store.value)[1]!.sprite, 'traveler');
  assert.equal(slotOf(store.value, 'fernwick')!.id, 'traveler');
  assert.ok(store.valid, store.problems.map(p => `${p.path} ${p.message}`).join('; '));
  const clear = setSprite(store.value, 'fernwick', null);
  assert.ok(clear.ok);
  if (clear.ok) stack.run(clear.command);
  assert.ok(!Object.hasOwn((store.value as { species: object[] }).species[1]!, 'sprite'), 'the key is removed, not left undefined');
  stack.undo();
  assert.equal(readRoster(store.value)[1]!.sprite, 'traveler', 'undo puts the sprite back');
  stack.undo();
  assert.equal(JSON.stringify(store.value), JSON.stringify(before));
});

test('the Art workshop is told which sprite and species draw from a cell', () => {
  const open = openStarter();
  assert.deepEqual(cellUses(open.store.value, 'frontier-tiles.png', 'traveler-south-1'), [{ sprite: 'traveler', parts: ['front 2'], species: [] }]);
  assert.deepEqual(cellUses(open.store.value, 'frontier-tiles.png', 'grass'), []);
  draw(open);
  assert.deepEqual(cellUses(open.store.value, 'frontier-tiles.png', 'fernwick-back-0'), [{ sprite: 'fernwick', parts: ['back 1'], species: ['Fernwick'] }]);
  assert.deepEqual(cellUses(open.store.value, 'frontier-tiles.png', 'fernwick-front-1'), [{ sprite: 'fernwick', parts: ['front 2', 'east 2'], species: ['Fernwick'] }], 'the east cells are the front cells');
  assert.deepEqual(cellUses(open.store.value, 'other.png', 'fernwick-back-0'), [], 'another file has other cells');
});

test('free places are the empty cells in reading order, and the image grows by the rows that are short', () => {
  const taken = [{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 0, row: 1 }];
  assert.deepEqual(freePlaces(32, 32, 16, taken, 1), { places: [{ col: 1, row: 1 }], growBy: 0 });
  assert.deepEqual(freePlaces(32, 32, 16, taken, 4), { places: [{ col: 1, row: 1 }, { col: 0, row: 2 }, { col: 1, row: 2 }, { col: 0, row: 3 }], growBy: 2 });
  const img = { width: 16, height: 16, data: new Uint8ClampedArray(16 * 16 * 4).fill(7) };
  const grown = growImage(img, 2, 16);
  assert.deepEqual([grown.width, grown.height, grown.data.length], [16, 48, 16 * 48 * 4]);
  assert.equal(grown.data[0], 7);
  assert.equal(grown.data[16 * 16 * 4], 0, 'the new rows are see-through');
});

test('starting a sprite adds room, four cells, the sprite, the species\' field and a provenance note, as one undo step', () => {
  const open = openStarter();
  const { store } = open;
  const stack = commandsFor(store);
  const cellsBefore = (store.value as { tilesets: { atlas: { cells: unknown[] } }[] }).tilesets[0]!.atlas.cells.length;
  const imageBefore = store.art['frontier-tiles.png']!;
  const valueBefore = JSON.stringify(store.value);
  const provenanceBefore = JSON.stringify(store.provenance);
  const id = draw(open);
  assert.equal(id, 'fernwick');
  const atlas = (store.value as { tilesets: { atlas: { cells: { name: string; col: number; row: number }[]; size: number } }[] }).tilesets[0]!.atlas;
  assert.equal(atlas.cells.length, cellsBefore + 4);
  const image = store.art['frontier-tiles.png']!;
  assert.equal(image.width, imageBefore.width);
  for (const name of slotCellNames('fernwick')) {
    const c = atlas.cells.find(x => x.name === name)!;
    assert.ok(c, `cell ${name}`);
    assert.ok((c.col + 1) * atlas.size <= image.width && (c.row + 1) * atlas.size <= image.height, `${name} lies inside the image`);
  }
  assert.equal(new Set(atlas.cells.map(c => `${c.col},${c.row}`)).size, atlas.cells.length, 'no two cells share a place');
  const slot = slotOf(store.value, 'fernwick')!;
  assert.deepEqual([slot.front, slot.back], [['fernwick-front-0', 'fernwick-front-1'], ['fernwick-back-0', 'fernwick-back-1']]);
  assert.ok(store.valid, store.problems.map(p => `${p.path} ${p.message}`).join('; '));
  // The record names the sprite and is still complete, so the file may be saved.
  assert.match(store.provenance['frontier-tiles.png']!.origin, /sprite 'fernwick' drawn by hand in the studio's Creatures workshop/);
  assert.deepEqual(canSave(store.provenance['frontier-tiles.png']), []);
  // The first pixels are the generated shape, so the creature is not invisible.
  const start = slotPicture(store.value, store.art, slot, 'front', 0)!;
  assert.ok([...start.data].some((v, i) => i % 4 === 3 && v === 255));
  // One undo gives back the project, the image and the record exactly.
  assert.ok(stack.undo());
  assert.equal(JSON.stringify(store.value), valueBefore);
  assert.equal(JSON.stringify(store.provenance), provenanceBefore);
  assert.equal(store.art['frontier-tiles.png'], imageBefore);
  assert.ok(stack.redo());
  assert.equal(slotOf(store.value, 'fernwick')!.id, 'fernwick');
});

test('a second creature gets its own cells, and a sprite id that is taken is not reused', () => {
  const open = openStarter();
  draw(open, 'fernwick');
  draw(open, 'brookit');
  assert.deepEqual(atlasSprites(open.store.value).map(s => s.id), ['traveler', 'signpost', 'fernwick', 'brookit']);
  const cells = (open.store.value as { tilesets: { atlas: { cells: { col: number; row: number }[] } }[] }).tilesets[0]!.atlas.cells;
  assert.equal(new Set(cells.map(c => `${c.col},${c.row}`)).size, cells.length);
  const taken = structuredClone(open.store.value) as { species: { id: string }[] };
  taken.species[2]!.id = 'signpost';
  const plan = newSlotCommands(taken, open.store.art, open.store.provenance, 'signpost');
  assert.ok(plan.ok && plan.spriteId === 'signpost-sprite');
});

test('a project with no atlas, or whose image is not open, says what to do instead of starting a sprite', () => {
  const { store } = openStarter();
  const noImage = newSlotCommands(store.value, {}, {}, 'fernwick');
  assert.ok(!noImage.ok && /No tileset has an atlas to hold a sprite/.test(noImage.reason));
  const plain = structuredClone(store.value) as { tilesets: { atlas?: unknown }[] };
  delete plain.tilesets[0]!.atlas;
  const none = newSlotCommands(plain, store.art, store.provenance, 'fernwick');
  assert.ok(!none.ok && /Start or import an atlas in the Art workshop/.test(none.reason));
  assert.ok(!newSlotCommands(store.value, store.art, store.provenance, 'ghost').ok);
  const named = newSlotCommands(store.value, store.art, store.provenance, 'fernwick', 5);
  assert.ok(!named.ok);
});

test('the provenance note is added once per sprite and leaves the author and terms alone', () => {
  const blank = spriteProvenance(undefined, 'fernwick');
  assert.match(blank.origin, /^Drawn in Frontier Studio: sprite 'fernwick'/);
  assert.deepEqual([blank.author, blank.terms], ['', '']);
  assert.deepEqual(canSave(blank), ['author', 'terms']);
  const kept = spriteProvenance({ origin: 'Hand-drawn tiles.', author: 'Someone', terms: 'CC0' }, 'fernwick');
  assert.match(kept.origin, /^Hand-drawn tiles; sprite 'fernwick' drawn by hand/);
  assert.deepEqual([kept.author, kept.terms], ['Someone', 'CC0']);
  assert.equal(spriteProvenance(kept, 'fernwick').origin, kept.origin, 'asking again adds nothing');
});

test('drawing a frame changes only that frame, as the Art workshop would, and the picture follows', () => {
  const open = openStarter();
  const id = draw(open);
  const sprite = atlasSprites(open.store.value).find(s => s.id === id)!;
  const stack = commandsFor(open.store);
  const back = slotCell(open.store.value, sprite, 'back', 1)!;
  const frontBefore = slotPicture(open.store.value, open.store.art, sprite, 'front', 0)!;
  stack.run(strokeCommand(back.file, back.cell, 'pencil', [{ x: 3, y: 3 }, { x: 8, y: 3 }], MAGENTA, back.size));
  assert.deepEqual(pixelAt(open.store.art[back.file]!, back.cell, 5, 3, back.size), MAGENTA);
  assert.deepEqual([...slotPicture(open.store.value, open.store.art, sprite, 'front', 0)!.data], [...frontBefore.data], 'the front is unchanged');
  assert.equal(slotPicture(open.store.value, open.store.art, sprite, 'back', 1)!.data[(3 * 16 + 5) * 4], 255);
  // Frames wrap, so a third frame is the first.
  assert.deepEqual([...slotPicture(open.store.value, open.store.art, sprite, 'back', 3)!.data], [...slotPicture(open.store.value, open.store.art, sprite, 'back', 1)!.data]);
  assert.equal(slotPicture(open.store.value, {}, sprite, 'front', 0), null, 'an image that is not open gives no picture');
});

// ---- Done when: a creature drawn in the studio appears everywhere a creature is drawn ----

const boot = (open: Open) => bootProject(structuredClone(open.store.value), { maps: open.store.maps, atlases: open.store.art, strings: open.stringTables });

function choose(stack: MenuStack, label: string): void {
  const top = topScreen(stack)!;
  const at = top.items.findIndex(i => i.label.startsWith(label));
  assert.ok(at >= 0, `'${label}' is on '${top.title}'`);
  top.cursor = at;
  stepMenu(stack, { ...NO_MENU_INPUT, confirm: true }, 1 / 60);
  stepMenu(stack, NO_MENU_INPUT, 1 / 60);
}

test('a creature drawn in the studio is the picture in the index, the party list, a battle and the three views', () => {
  const open = openStarter();
  const id = draw(open);
  paint(open, id);
  const game = boot(open);
  const own = (g: ReturnType<typeof boot>, species: string) => {
    g.state.knowledge = recordMastery(recordCapture(g.state.knowledge, species), species, MASTERY_LEVEL);
  };
  own(game, 'fernwick');
  own(game, 'cindrel');

  // The index row and the party page.
  const menu = (destination: string): MenuStack => {
    const stack = openMenu(createPauseMenu(pauseEnv(game.project, () => game.state)));
    choose(stack, destination);
    return stack;
  };
  const kit = game.state.battleData!;
  game.state.party = [createCreature(kit.species['fernwick']!, 5, 1, kit.moves as Record<string, MoveData>)];
  const index = menu('Index');
  const frame = createFrame(240, 160);
  const rect = menuRect(frame.width, frame.height, topScreen(index)!);
  assert.ok(drawMenu(frame, index));
  const row = rowSpriteAt({ ...rect, bodyTop: 0, listTop: 0 }, rect.y + 4 + LINE_HEIGHT + 2 + game.project.species.findIndex(s => s.id === 'fernwick') * LINE_HEIGHT);
  let hits = 0;
  for (let y = row.y; y < row.y + 8; y++) for (let x = row.x; x < row.x + 8; x++) if (frame.data[(y * 240 + x) * 4 + 1]! < 80 && frame.data[(y * 240 + x) * 4]! > 120) hits++;
  assert.ok(hits > 10, `the index row shows the magenta sprite (${hits} pixels)`);
  const party = menu('Party');
  const list = createFrame(240, 160);
  const partyRect = menuRect(list.width, list.height, topScreen(party)!);
  assert.ok(drawMenu(list, party));
  const at = { x: rowPictureAt({ ...partyRect, bodyTop: 0, listTop: 0 }), y: partyRect.y + 4 + LINE_HEIGHT + 2 };
  let partyHits = 0;
  for (let y = at.y; y < at.y + ROW_SPRITE; y++) for (let x = at.x; x < at.x + ROW_SPRITE; x++) if (list.data[(y * 240 + x) * 4 + 1]! < 80 && list.data[(y * 240 + x) * 4]! > 120) partyHits++;
  assert.ok(partyHits > 6, `the party list shows the sprite in its row (${partyHits} pixels)`);

  // The battle: the player's creature from the back (cyan), the foe from the front (magenta).
  game.state.field.values.fill(1);
  assert.ok(beginBattle(game.state, { species: 'fernwick', level: 5 }, 'wild'));
  game.state.events.length = 0;
  const scene = battleScene(openBattleScreen(game.state), game.state, 240, 160);
  const opaque = (s: { data: Uint8ClampedArray }): number[][] => [...Array(s.data.length / 4).keys()].filter(i => s.data[i * 4 + 3] === 255).map(i => [s.data[i * 4]!, s.data[i * 4 + 1]!, s.data[i * 4 + 2]!]);
  assert.ok(opaque(scene.foe!.sprite).every(([r, g, b]) => r === 255 && g === 0 && b === 255), 'the foe shows its front');
  assert.ok(opaque(scene.own!.sprite).length > 0 && opaque(scene.own!.sprite).every(([r, g, b]) => r === 0 && g === 255 && b === 255), 'the player\'s creature shows its back');
});

test('an entity that names the new sprite is drawn by all three views', () => {
  const open = openStarter();
  const id = draw(open);
  paint(open, id);
  const base = boot(openStarter());
  const maps = structuredClone(open.store.maps) as Record<string, { entities: { id: string; sprite?: string }[] }>;
  maps.meadow!.entities.find(e => e.id === 'road-sign')!.sprite = id;
  const drawn = bootProject(structuredClone(open.store.value), { maps, atlases: open.store.art, strings: open.stringTables });
  const views = { topdown: drawTopDown, chase: drawChase, firstperson: drawFirstPerson } as const;
  for (const [view, render] of Object.entries(views)) {
    const frames = [base, drawn].map(g => {
      g.state.field.values.fill(1);
      // South of the sign, looking north at it.
      Object.assign(g.state.player, { x: 11.5, y: 20.5, angle: -Math.PI / 2 });
      const frame = createFrame(240, 160);
      render(g.state, frame);
      return frame;
    });
    assert.notDeepEqual([...frames[0]!.data], [...frames[1]!.data], `${view} draws the sign as the new creature`);
  }
});

// ---- The page, driven in a stand-in page ----

/** The sprite part of the Creatures page for one species, in a stand-in page: the host redraws it whenever the store changes, as the workshop does. */
function mount(species = 'fernwick') {
  const dom = installFakeDom();
  const open = openStarter();
  const stack = commandsFor(open.store);
  const ui = newSpriteUi();
  const failures: unknown[] = [];
  const notices: string[] = [];
  const host = document.createElement('div') as unknown as FakeElement;
  const render = (): void => {
    host.replaceChildren(spriteSection({
      store: open.store, stack, ui,
      edit: e => { if (e.ok) stack.run(e.command); else notices.push(e.reason); },
      say: text => void notices.push(text),
      render,
    }, readRoster(open.store.value).find(r => r.id === species)!) as unknown as FakeElement);
  };
  const stop = open.store.subscribe(render);
  render();
  return { open, host, failures, notices, done: () => { stop(); dom.restore(); } };
}

test('the page: choose a sprite, start one, switch to the back and draw on it, give the species the placeholder again', () => {
  const t = mount();
  try {
    const { store } = t.open;
    const pick = t.host.find(e => e.tag === 'select' && e.attributes.get('data-path') === 'species[1].sprite')[0]!;
    assert.equal(pick.value, '');
    pick.value = 'traveler';
    pick.dispatch('change');
    assert.equal(readRoster(store.value)[1]!.sprite, 'traveler');
    // The editor is on the sprite: a 16-pixel grid and the four frames.
    assert.ok(t.host.find(e => e.className === 'cr-grid').length === 1);
    const again = t.host.find(e => e.tag === 'select' && e.attributes.get('data-path') === 'species[1].sprite')[0]!;
    again.value = '';
    again.dispatch('change');
    assert.equal(readRoster(store.value)[1]!.sprite, null);
    t.host.byText('Draw a sprite').click();
    assert.equal(readRoster(store.value)[1]!.sprite, 'fernwick');
    assert.deepEqual(t.failures, []);
    // Back, second frame.
    t.host.byText('Back 2').click();
    const grid = t.host.find(e => e.className === 'cr-grid')[0]!;
    const sprite = atlasSprites(store.value).find(s => s.id === 'fernwick')!;
    const cell = slotCell(store.value, sprite, 'back', 1)!;
    const before = pixelAt(store.art[cell.file]!, cell.cell, 2, 2, cell.size);
    t.host.find(e => e.tag === 'input' && e.attributes.get('aria-label') === 'Drawing colour')[0]!.value = '#ff00ff';
    t.host.find(e => e.tag === 'input' && e.attributes.get('aria-label') === 'Drawing colour')[0]!.dispatch('input');
    grid.dispatch('pointerdown', { clientX: 2 * 16 + 1, clientY: 2 * 16 + 1, pointerId: 1 });
    grid.dispatch('pointerup');
    const after = pixelAt(store.art[cell.file]!, cell.cell, 2, 2, cell.size);
    assert.notDeepEqual(after, before);
    assert.deepEqual(after, MAGENTA);
    // The image's record is complete, and the page says so.
    assert.match(t.host.textContent, /The record is complete/);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('the page: a project with no open atlas image says what to do instead of drawing', () => {
  const t = mount();
  try {
    t.open.store.setArt({}, {});
    t.host.byText('Draw a sprite').click();
    assert.match(t.notices.join(' '), /No tileset has an atlas to hold a sprite/);
    assert.equal(readRoster(t.open.store.value)[1]!.sprite, null);
  } finally {
    t.done();
  }
});
