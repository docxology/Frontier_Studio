// A species' own sprite (C-11): the format field and its check, the binding to every map, the picture cut from the atlas at each size
// the screens ask for, and the index, the party page and the battle drawing it (and still drawing the placeholder for a species without one).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject } from '../src/content/project.ts';
import { creatureSprite, creatureFrames, grayOut, scaleSprite } from '../src/render/creature.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { figureSprite } from '../src/render/figures.ts';
import { createSprite } from '../src/render/sprite.ts';
import { drawStagedBattle } from '../src/render/battle3d.ts';
import { createCreature, type MoveData } from '../src/rules/creature.ts';
import { MASTERY_LEVEL, recordCapture, recordMastery } from '../src/rules/party.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { beginBattle } from '../src/sim/battles.ts';
import { battleScene, openBattleScreen } from '../src/ui/battle.ts';
import { drawMenu, menuRect, openMenu, stepMenu, topScreen, NO_MENU_INPUT, type MenuStack } from '../src/ui/menu.ts';
import { LINE_HEIGHT } from '../src/render/font.ts';
import { placeholderBlob, speciesPicture } from '../src/ui/screens/blob.ts';
import { rowSpriteAt } from '../src/ui/screens/index.ts';
import { ROW_SPRITE, rowPictureAt } from '../src/ui/screens/party.ts';
import { setLanguage } from '../src/ui/strings.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { creatureArt, spritesFor } from '../src/world/art.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { readProject } from './support/project.ts';

const disk = readProject();

/** The starter, with `sprite` on the species named. The picture is the starter's own traveler, cut from its real atlas. */
function boot(sprites: Record<string, string>) {
  const stored = structuredClone(disk.stored);
  for (const [id, sprite] of Object.entries(sprites)) stored.species.find((s: { id: string }) => s.id === id).sprite = sprite;
  return bootProject(stored, { maps: disk.maps, atlases: disk.atlases, strings: disk.stringTables });
}

const pixelsOf = (f: Frame, x: number, y: number, w: number, h: number): number[] => {
  const out: number[] = [];
  for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) out.push(...f.data.subarray((py * f.width + px) * 4, (py * f.width + px) * 4 + 3));
  return out;
};

test('the sprite field names an atlas sprite and the project is invalid otherwise', () => {
  const stored = structuredClone(disk.stored);
  stored.species[1].sprite = 'traveler';
  assert.deepEqual(validateProject(stored, generatorNames(), disk.maps), []);
  stored.species[1].sprite = 'nobody';
  const problems = validateProject(stored, generatorNames(), disk.maps);
  assert.deepEqual(problems.map(p => p.path), ['species[1].sprite']);
  assert.match(problems[0]!.message, /^no sprite has the id 'nobody'/);
  stored.species[1].sprite = 'Not An Id';
  assert.deepEqual(validateProject(stored, generatorNames(), disk.maps).map(p => p.path), ['species[1].sprite']);
  delete stored.species[1].sprite;
  assert.deepEqual(validateProject(stored, generatorNames(), disk.maps), [], 'the field is optional');
});

test('boot binds a species sprite on the map and leaves a species without one bare', () => {
  const { state } = boot({ fernwick: 'traveler' });
  assert.ok(creatureArt(state.map, 'fernwick'));
  assert.equal(creatureArt(state.map, 'brookit'), undefined, 'a species with no sprite has no art');
  assert.ok(spritesFor(state.map)!.sprites.has('traveler'), 'the sprite stays a figure of the map as well');
});

test('every map the game loads holds the species art, not only the first', async () => {
  const { mapsOf } = await import('../src/sim/maps.ts');
  const { state } = boot({ fernwick: 'traveler', cindrel: 'signpost' });
  const all = mapsOf(state.map);
  assert.ok(all.length >= 2);
  for (const { map } of all) {
    assert.ok(creatureArt(map, 'fernwick'));
    assert.ok(creatureArt(map, 'cindrel'));
  }
});

test('the front is the south cells and the back the north cells, at each frame, scaled to the size asked', () => {
  const { state } = boot({ fernwick: 'traveler' });
  const art = creatureArt(state.map, 'fernwick')!;
  assert.equal(creatureFrames(art, 'front'), 2);
  assert.equal(creatureFrames(art, 'back'), 2);
  for (const [side, facing] of [['front', 'south'], ['back', 'north']] as const) {
    for (const frame of [0, 1]) {
      const cut = figureSprite(art, facing, frame);
      assert.deepEqual([...creatureSprite(state.map, 'fernwick', side, 16, frame)!.data], [...cut.data], `${side} frame ${frame} at the cell's own size is the cell`);
    }
  }
  const small = creatureSprite(state.map, 'fernwick', 'front', 8)!;
  const big = creatureSprite(state.map, 'fernwick', 'front', 32)!;
  assert.deepEqual([small.width, small.height, big.width, big.height], [8, 8, 32, 32]);
  assert.notDeepEqual([...creatureSprite(state.map, 'fernwick', 'front', 16, 0)!.data], [...creatureSprite(state.map, 'fernwick', 'front', 16, 1)!.data], 'the two frames differ');
  assert.notDeepEqual([...creatureSprite(state.map, 'fernwick', 'front', 16)!.data], [...creatureSprite(state.map, 'fernwick', 'back', 16)!.data], 'front and back differ');
  assert.equal(creatureSprite(state.map, 'fernwick', 'front', 16, 2)!.data.join(), creatureSprite(state.map, 'fernwick', 'front', 16, 0)!.data.join(), 'frames wrap');
  assert.equal(creatureSprite(state.map, 'brookit', 'front', 16), undefined);
});

test('scaling repeats pixels upward and averages them downward, and is deterministic', () => {
  const two = createSprite(2, 2, Uint8ClampedArray.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0]));
  const up = scaleSprite(two, 4);
  assert.deepEqual([...up.data.subarray(0, 8)], [255, 0, 0, 255, 255, 0, 0, 255]);
  assert.equal(up.data[(3 * 4 + 3) * 4 + 3], 0, 'a see-through pixel stays see-through');
  const down = scaleSprite(up, 1);
  assert.equal(down.data[3], 255, 'three quarters opaque is opaque');
  assert.deepEqual([...scaleSprite(two, 4).data], [...up.data]);
  assert.throws(() => scaleSprite(two, 0), /whole number of pixels/);
  const gray = grayOut(two);
  for (let i = 0; i < 12; i += 4) assert.equal(gray.data[i], gray.data[i + 1]);
  assert.equal(gray.data[3], 255);
});

test('a species not yet met is drawn in gray, a met one in the sprite\'s own colour', () => {
  const { state } = boot({ fernwick: 'traveler' });
  const met = speciesPicture(state.map, 'fernwick', 128, 16, true);
  const unmet = speciesPicture(state.map, 'fernwick', 128, 16, false);
  const coloured = (s: { data: Uint8ClampedArray }): boolean => { for (let i = 0; i < s.data.length; i += 4) if (s.data[i + 3] !== 0 && (s.data[i] !== s.data[i + 1] || s.data[i + 1] !== s.data[i + 2])) return true; return false; };
  assert.ok(coloured(met));
  assert.ok(!coloured(unmet));
  assert.deepEqual([...speciesPicture(state.map, 'brookit', 208, 16, true).data], [...placeholderBlob('brookit', 208, 16).data], 'no sprite: the placeholder, byte for byte');
  assert.deepEqual([...speciesPicture(state.map, 'brookit', 208, 16, false).data], [...placeholderBlob('brookit', null, 16).data]);
});

// ---- The index ----

const FRAME = { w: 240, h: 160 };
/** Moves the cursor to the first row whose label starts with `label` and confirms it, as the player would, then lets go of the button. */
function choose(stack: MenuStack, label: string): void {
  const top = topScreen(stack)!;
  const at = top.items.findIndex(i => i.label.startsWith(label));
  assert.ok(at >= 0, `'${label}' is on '${top.title}': ${top.items.map(i => i.label).join(', ')}`);
  top.cursor = at;
  stepMenu(stack, { ...NO_MENU_INPUT, confirm: true }, 1 / 60);
  stepMenu(stack, NO_MENU_INPUT, 1 / 60);
}
function openScreen(game: ReturnType<typeof boot>, destination: string): MenuStack {
  const stack = openMenu(createPauseMenu(pauseEnv(game.project, () => game.state)));
  choose(stack, destination);
  return stack;
}
const known = (game: ReturnType<typeof boot>, id: string): void => {
  game.state.knowledge = recordMastery(recordCapture(game.state.knowledge, id), id, MASTERY_LEVEL);
};
function indexFrame(game: ReturnType<typeof boot>): { frame: Frame; row: (id: string) => { x: number; y: number } } {
  const stack = openScreen(game, 'Index');
  const screen = topScreen(stack)!;
  const frame = createFrame(FRAME.w, FRAME.h);
  const rect = menuRect(frame.width, frame.height, screen);
  assert.ok(drawMenu(frame, stack));
  return { frame, row: id => rowSpriteAt({ ...rect, bodyTop: 0, listTop: 0 }, rect.y + 4 + LINE_HEIGHT + 2 + game.project.species.findIndex(s => s.id === id) * LINE_HEIGHT) };
}

test('the index draws a species with a sprite from it, and one without exactly as before', () => {
  const plain = boot({});
  const drawn = boot({ fernwick: 'traveler' });
  for (const g of [plain, drawn]) { known(g, 'fernwick'); known(g, 'brookit'); }
  const a = indexFrame(plain);
  const b = indexFrame(drawn);
  const at = a.row('fernwick');
  assert.notDeepEqual(pixelsOf(a.frame, at.x, at.y, 8, 8), pixelsOf(b.frame, at.x, at.y, 8, 8), 'the sprite replaces the blob in its row');
  const other = a.row('brookit');
  assert.deepEqual(pixelsOf(a.frame, other.x, other.y, 8, 8), pixelsOf(b.frame, other.x, other.y, 8, 8), 'a species with no sprite keeps its placeholder');
  assert.deepEqual([...a.frame.data].length, [...b.frame.data].length);
  // Every pixel outside the one row's picture is the same.
  const same = [...a.frame.data].every((v, i) => {
    const px = (i >> 2) % a.frame.width;
    const py = Math.floor(i / 4 / a.frame.width);
    return (px >= at.x && px < at.x + 8 && py >= at.y && py < at.y + 8) || v === b.frame.data[i];
  });
  assert.ok(same);
});

test('the index page of a known species draws the sprite large', () => {
  const plain = boot({});
  const drawn = boot({ fernwick: 'traveler' });
  const frames: Frame[] = [];
  for (const g of [plain, drawn]) {
    known(g, 'fernwick');
    const stack = openScreen(g, 'Index');
    choose(stack, 'Fernwick');
    assert.equal(topScreen(stack)!.title, 'Fernwick');
    const frame = createFrame(FRAME.w, FRAME.h);
    assert.ok(drawMenu(frame, stack));
    frames.push(frame);
  }
  assert.notDeepEqual([...frames[0]!.data], [...frames[1]!.data]);
});

// ---- The party screen ----

/** The party list with one creature of `species`, drawn; `rect` is where its row's picture goes. */
function partyList(game: ReturnType<typeof boot>, species: string, destination = 'Party', level = 50): { frame: Frame; rect: { x: number; y: number } } {
  const kit = game.state.battleData!;
  game.state.party = [createCreature(kit.species[species]!, level, 1, kit.moves as Record<string, MoveData>)];
  const stack = openScreen(game, destination);
  const screen = topScreen(stack)!;
  const frame = createFrame(FRAME.w, FRAME.h);
  const r = menuRect(frame.width, frame.height, screen);
  assert.ok(drawMenu(frame, stack));
  // The first row's top is the title, a gap and then the row: the same arithmetic the index test uses.
  const panel = { ...r, bodyTop: 0, listTop: r.y + 4 + LINE_HEIGHT + 2 };
  return { frame, rect: { x: rowPictureAt(panel), y: panel.listTop } };
}

test('the party list shows a species\' own picture in its row, beside the swatch and clear of the name, and shows nothing more for one without', () => {
  for (const language of ['en', 'es']) {
    setLanguage(language);
    try {
      const plain = boot({});
      for (const species of plain.project.species.map(s => s.id)) {
        const drawn = boot({ [species]: 'traveler' });
        const a = partyList(plain, species, language === 'es' ? 'Grupo' : 'Party');
        const b = partyList(drawn, species, language === 'es' ? 'Grupo' : 'Party');
        const box = pixelsOf(a.frame, a.rect.x, a.rect.y, ROW_SPRITE, ROW_SPRITE);
        // Nothing of the row (name, level, swatch, bar) is in the place the picture goes: every pixel is the one colour of the panel or the cursor's bar.
        for (let i = 3; i < box.length; i += 3) assert.deepEqual(box.slice(i, i + 3), box.slice(0, 3), `${language} ${species}: the picture's place is clear`);
        assert.notDeepEqual(pixelsOf(b.frame, a.rect.x, a.rect.y, ROW_SPRITE, ROW_SPRITE), box, `${language} ${species}: the sprite is drawn there`);
        // Outside that place the two frames are the same.
        const same = [...a.frame.data].every((v, i) => {
          const px = (i >> 2) % a.frame.width;
          const py = Math.floor(i / 4 / a.frame.width);
          return (px >= a.rect.x && px < a.rect.x + ROW_SPRITE && py >= a.rect.y && py < a.rect.y + ROW_SPRITE) || v === b.frame.data[i];
        });
        assert.ok(same, `${language} ${species}: only the picture's place differs`);
      }
    } finally {
      setLanguage('en');
    }
  }
});

test('the party list of a game with no sprites is what it was: the placeholder is not drawn there', () => {
  const plain = boot({});
  const other = boot({ cindrel: 'traveler' });
  const a = partyList(plain, 'fernwick');
  const b = partyList(other, 'fernwick');
  assert.deepEqual([...a.frame.data], [...b.frame.data]);
});

// ---- The battle ----

function battleOf(game: ReturnType<typeof boot>, own: string, foe: string) {
  const kit = game.state.battleData!;
  game.state.party = [createCreature(kit.species[own]!, 5, 1, kit.moves as Record<string, MoveData>)];
  assert.ok(beginBattle(game.state, { species: foe, level: 5 }, 'wild'));
  game.state.events.length = 0;
  game.state.field.values.fill(0.8);
  const screen = openBattleScreen(game.state);
  return { screen, scene: battleScene(screen, game.state, FRAME.w, FRAME.h) };
}

test('a battle draws the foe from the front and the player\'s creature from the back, from their sprites', () => {
  const g = boot({ fernwick: 'traveler', cindrel: 'traveler' });
  known(g, 'cindrel');
  known(g, 'fernwick');
  const { scene } = battleOf(g, 'fernwick', 'cindrel');
  const foe = scene.foe!.sprite;
  const own = scene.own!.sprite;
  assert.deepEqual([...foe.data], [...speciesPicture(g.state.map, 'cindrel', 0, foe.width, true, 'front').data]);
  assert.deepEqual([...own.data], [...speciesPicture(g.state.map, 'fernwick', 0, own.width, true, 'back').data]);
  assert.notDeepEqual([...foe.data], [...own.data], 'front and back are different pictures');
});

test('a battle with no sprites draws the placeholders it drew before', () => {
  const g = boot({});
  known(g, 'fernwick');
  const { scene } = battleOf(g, 'fernwick', 'cindrel');
  assert.deepEqual([...scene.own!.sprite.data], [...placeholderBlob('fernwick', 128, scene.own!.sprite.width).data]);
  assert.deepEqual([...scene.foe!.sprite.data], [...placeholderBlob('cindrel', null, scene.foe!.sprite.width).data], 'the foe is not met, so it is gray');
});

test('the staged battle of each ground view draws the sprite too', () => {
  for (const view of ['chase', 'firstperson'] as const) {
    const frames = [{} as Record<string, string>, { cindrel: 'traveler' }].map(sprites => {
      const g = boot(sprites);
      g.state.view = view;
      known(g, 'cindrel');
      const { screen, scene } = battleOf(g, 'fernwick', 'cindrel');
      void screen;
      const frame = createFrame(FRAME.w, FRAME.h);
      drawStagedBattle(frame, scene, g.state);
      return frame;
    });
    assert.notDeepEqual([...frames[0]!.data], [...frames[1]!.data], `${view}: the board shows the sprite`);
  }
});
