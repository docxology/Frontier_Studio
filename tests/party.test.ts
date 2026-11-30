// Party, storage, species knowledge, the screens that show them, saving, and the starting party.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chroma } from '../src/core/color.ts';
import { validateProject, type Project } from '../src/content/project.ts';
import { createFrame, type Frame } from '../src/render/frame.ts';
import { LINE_HEIGHT } from '../src/render/font.ts';
import { createCreature, type MoveData } from '../src/rules/creature.ts';
import {
  addCreature, CAPTURED_VALUE, EMPTY_ROSTER, knowledgeOf, MASTERED_VALUE, MASTERY_LEVEL, moveToParty, moveToStorage, noteHeld, PARTY_SIZE,
  recordCapture, recordMastery, recordSighting, release, reorder, rosterProblems, SEEN_CEILING, SEEN_VALUE, STORAGE_SIZE, summarize, type Roster,
} from '../src/rules/party.ts';
import { SaveError, loadGame, saveGame } from '../src/sim/save.ts';
import { drawMenu, menuRect, NO_MENU_INPUT, openMenu, stepMenu, topScreen, type MenuInput, type MenuStack } from '../src/ui/menu.ts';
import { placeholderBlob } from '../src/ui/screens/blob.ts';
import { rowLabel, rowSpriteAt } from '../src/ui/screens/index.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const { project, state } = bootFromDisk();
const moves: Record<string, MoveData> = Object.fromEntries(project.moves.map(m => [m.id, m]));
const make = (species: string, level: number, seed = 1) => createCreature(project.species.find(s => s.id === species)!, level, seed, moves);
const fainted = (species: string) => ({ ...make(species, 5), vigor: 0 });
const full = (): Roster => ({ party: Array.from({ length: PARTY_SIZE }, (_, i) => make('fernwick', 5, i)), storage: [] });

test('add: party first, then storage, then a refusal that says why', () => {
  let r: Roster = EMPTY_ROSTER;
  for (let i = 0; i < PARTY_SIZE; i++) {
    const a = addCreature(r, make('fernwick', 3, i));
    assert.ok(a.ok && a.placed === 'party');
    r = a.roster;
  }
  const b = addCreature(r, make('brookit', 3));
  assert.ok(b.ok && b.placed === 'storage' && b.roster.storage.length === 1 && b.roster.party.length === PARTY_SIZE);
  assert.equal(r.storage.length, 0, 'the input is not changed');
  const filled: Roster = { party: r.party, storage: Array.from({ length: STORAGE_SIZE }, () => make('brookit', 2)) };
  const c = addCreature(filled, make('brookit', 3));
  assert.ok(!c.ok && /both full/.test(c.reason));
});

test('reorder moves one member and shifts the rest; bad positions are refused', () => {
  const r: Roster = { party: ['mistling', 'fernwick', 'brookit'].map(s => make(s, 4)), storage: [] };
  const a = reorder(r, 2, 0);
  assert.ok(a.ok);
  assert.deepEqual(a.ok && a.roster.party.map(c => c.species), ['brookit', 'mistling', 'fernwick']);
  assert.deepEqual(r.party.map(c => c.species), ['mistling', 'fernwick', 'brookit']);
  assert.ok(!reorder(r, 3, 0).ok && !reorder(r, 0, -1).ok && !reorder(r, 0.5, 1).ok);
});

test('party and storage: moves respect the limits and never strand a party that cannot act', () => {
  const r = full();
  const out = moveToStorage(r, 0);
  assert.ok(out.ok && out.roster.party.length === PARTY_SIZE - 1 && out.roster.storage.length === 1);
  const back = out.ok ? moveToParty(out.roster, 0) : out;
  assert.ok(back.ok && back.roster.party.length === PARTY_SIZE && back.roster.storage.length === 0);
  assert.ok(!moveToParty({ party: r.party, storage: [make('brookit', 2)] }, 0).ok, 'a full party takes no more');
  assert.ok(!moveToStorage({ party: r.party, storage: Array.from({ length: STORAGE_SIZE }, () => make('brookit', 2)) }, 0).ok, 'full storage takes no more');
  const lone: Roster = { party: [make('mistling', 3)], storage: [] };
  const refused = moveToStorage(lone, 0);
  assert.ok(!refused.ok && /able to act/.test(refused.reason));
  const mixed: Roster = { party: [make('mistling', 3), fainted('fernwick')], storage: [] };
  assert.ok(!moveToStorage(mixed, 0).ok, 'the only able creature cannot leave');
  assert.ok(moveToStorage(mixed, 1).ok, 'a fainted one can');
});

test('release refuses the last creature and the last able one; storage can always be emptied', () => {
  const lone: Roster = { party: [make('mistling', 3)], storage: [make('brookit', 2)] };
  const a = release(lone, 'party', 0);
  assert.ok(!a.ok && /last creature/.test(a.reason));
  const mixed: Roster = { party: [make('mistling', 3), fainted('fernwick')], storage: [] };
  assert.ok(!release(mixed, 'party', 0).ok);
  const b = release(mixed, 'party', 1);
  assert.ok(b.ok && b.roster.party.length === 1);
  const c = release(lone, 'storage', 0);
  assert.ok(c.ok && c.roster.storage.length === 0 && c.roster.party.length === 1);
  assert.ok(!release(lone, 'storage', 5).ok);
});

test('summarize gives a row per party member and the counts', () => {
  const r: Roster = { party: [make('mistling', 3), fainted('fernwick')], storage: [make('brookit', 2)] };
  const s = summarize(r, c => ({ name: c.species.toUpperCase(), maxVigor: 30 }));
  assert.equal(s.party.length, 2);
  assert.deepEqual(s.party.map(row => [row.slot, row.name, row.fainted]), [[0, 'MISTLING', false], [1, 'FERNWICK', true]]);
  assert.deepEqual([s.partyFree, s.stored, s.storageFree, s.ableToAct], [PARTY_SIZE - 2, 1, STORAGE_SIZE - 1, 1]);
});

test('knowledge: unmet, seen, captured, mastered, and only upward', () => {
  let book = {};
  assert.deepEqual(knowledgeOf(book, 'fernwick'), { level: 'unmet', value: 0 });
  book = recordSighting(book, 'fernwick');
  assert.deepEqual(knowledgeOf(book, 'fernwick'), { level: 'seen', value: SEEN_VALUE });
  for (let i = 0; i < 20; i++) book = recordSighting(book, 'fernwick');
  assert.equal(knowledgeOf(book, 'fernwick').value, SEEN_CEILING);
  book = recordCapture(book, 'fernwick');
  assert.deepEqual(knowledgeOf(book, 'fernwick'), { level: 'captured', value: CAPTURED_VALUE });
  assert.equal(recordSighting(book, 'fernwick'), book, 'a sighting of a captured species changes nothing');
  assert.equal(recordMastery(book, 'fernwick', MASTERY_LEVEL - 1), book, 'too low a level does not master');
  assert.equal(recordMastery({}, 'fernwick', 50).fernwick, undefined, 'an uncaptured species is not mastered');
  book = recordMastery(book, 'fernwick', MASTERY_LEVEL);
  assert.deepEqual(knowledgeOf(book, 'fernwick'), { level: 'mastered', value: MASTERED_VALUE });
  assert.equal(recordCapture(book, 'fernwick'), book);
  const direct = recordCapture({}, 'brookit');
  assert.equal(knowledgeOf(direct, 'brookit').level, 'captured', 'a capture needs no earlier sighting');
  const held = noteHeld({}, [make('mistling', 3), make('cindrel', MASTERY_LEVEL)]);
  assert.deepEqual([knowledgeOf(held, 'mistling').level, knowledgeOf(held, 'cindrel').level], ['captured', 'mastered']);
});

test('the starter boots with its starting party and Mistling captured', () => {
  assert.equal(state.party.length, 1);
  assert.equal(state.party[0]!.species, 'mistling');
  assert.equal(state.party[0]!.level, 3);
  assert.equal(state.storage.length, 0);
  assert.equal(knowledgeOf(state.knowledge, 'mistling').level, 'captured');
  assert.equal(knowledgeOf(state.knowledge, 'fernwick').level, 'unmet');
  assert.deepEqual(bootFromDisk().state.party, state.party, 'the same project always starts the same');
});

test('start.party is validated: a species that exists, a level in range, at most six', () => {
  const { rules: _ownRules, ...stored } = readProject().stored as Record<string, unknown>;
  const bad = (party: unknown) => validateProject({ ...stored, start: { party } }, ['sample'], undefined).map(p => p.path);
  assert.deepEqual(bad([{ species: 'nothing', level: 3 }]), ['start.party[0].species']);
  assert.deepEqual(bad([{ species: 'mistling', level: 0 }]), ['start.party[0].level']);
  assert.deepEqual(bad(Array.from({ length: PARTY_SIZE + 1 }, () => ({ species: 'mistling', level: 2 }))), ['start.party']);
  assert.deepEqual(bad([{ species: 'mistling', level: 3 }]), []);
  assert.deepEqual(validateProject({ ...stored, start: undefined }, ['sample']).map(p => p.path), [], 'start is optional');
});

test('party, storage and knowledge save and load; an old save loads with the starting party', () => {
  const s = bootFromDisk().state;
  s.party = [...s.party, make('fernwick', 7, 9)];
  s.storage = [make('brookit', 4, 3)];
  s.knowledge = recordSighting(noteHeld(s.knowledge, s.party), 'cindrel');
  const wire = JSON.parse(JSON.stringify(saveGame(s, project)));
  const back = loadGame(wire, project, s.map);
  assert.deepEqual(back.party, s.party);
  assert.deepEqual(back.storage, s.storage);
  assert.deepEqual(back.knowledge, s.knowledge);
  const { party, storage, knowledge, ...old } = wire;
  void party; void storage; void knowledge;
  const legacy = loadGame(old, project, s.map);
  // A save from before creatures were carried begins with the project's starting party.
  assert.deepEqual([legacy.party.map(c => c.species), legacy.storage, Object.keys(legacy.knowledge)], [['mistling'], [], ['mistling']]);
  const broken = { ...wire, party: [{ species: 3 }], knowledge: { fernwick: { level: 'legendary', value: 2 } } };
  assert.throws(() => loadGame(broken, project, s.map), (e: unknown) => e instanceof SaveError && e.reasons.some(r => r.startsWith('party[0]')) && e.reasons.some(r => r.startsWith("knowledge['fernwick']")));
  assert.deepEqual(rosterProblems({ party: Array.from({ length: PARTY_SIZE + 1 }, () => make('mistling', 2)) }), [`party holds ${PARTY_SIZE + 1} creatures, but at most ${PARTY_SIZE} fit`]);
});

// ---- The screens -------------------------------------------------------------

const press = (stack: MenuStack, ...buttons: (keyof MenuInput)[]) => {
  const input = { ...NO_MENU_INPUT } as Record<string, boolean>;
  for (const b of buttons) input[b] = true;
  stepMenu(stack, input as unknown as MenuInput, 1 / 60);
  stepMenu(stack, NO_MENU_INPUT, 1 / 60);
};
const choose = (stack: MenuStack, label: string) => {
  const screen = topScreen(stack)!;
  const at = screen.items.findIndex(i => i.label === label);
  assert.ok(at >= 0, `'${label}' is on '${screen.title}': ${screen.items.map(i => i.label).join(', ')}`);
  while (screen.cursor < at) press(stack, 'down');
  while (screen.cursor > at) press(stack, 'up');
  press(stack, 'confirm');
};
const game = () => {
  const g = bootFromDisk();
  return { project: g.project as Project, state: g.state };
};
const open = (g: { project: Project; state: ReturnType<typeof bootFromDisk>['state'] }, destination: string): MenuStack => {
  const stack = openMenu(createPauseMenu(pauseEnv(g.project, () => g.state)));
  choose(stack, destination);
  return stack;
};

const region = (frame: Frame, x: number, y: number, w: number, h: number): number[][] => {
  const out: number[][] = [];
  for (let py = y; py < y + h; py++) for (let px = x; px < x + w; px++) { const o = (py * frame.width + px) * 4; out.push([frame.data[o]! / 255, frame.data[o + 1]! / 255, frame.data[o + 2]! / 255]); }
  return out;
};

/** Draws the index and returns the 8 by 8 picture pixels of one species' row, only where the blob has any. */
function indexRowPixels(g: ReturnType<typeof game>, id: string): { pixels: number[][]; label: string } {
  const stack = open(g, 'Index');
  const screen = topScreen(stack)!;
  const frame = createFrame(240, 160);
  const rect = menuRect(frame.width, frame.height, screen);
  assert.ok(drawMenu(frame, stack));
  const row = g.project.species.findIndex(s => s.id === id);
  assert.ok(row < screen.rows, 'the species is on the first page');
  const at = rowSpriteAt({ ...rect, bodyTop: 0, listTop: 0 }, rect.y + 4 + LINE_HEIGHT + 2 + row * LINE_HEIGHT);
  const mask = placeholderBlob(id, null, 8);
  const all = region(frame, at.x, at.y, 8, 8);
  return { pixels: all.filter((_, i) => mask.data[i * 4 + 3] !== 0), label: screen.items[row]!.label };
}

test('index: an unmet species shows no name and no colour on a real frame', () => {
  const g = game();
  g.state.knowledge = recordCapture(g.state.knowledge, 'fernwick');
  g.state.knowledge = recordSighting(g.state.knowledge, 'cindrel');
  const unmet = indexRowPixels(g, 'brookit');
  assert.equal(unmet.label, '???');
  assert.ok(unmet.pixels.length > 20, 'the silhouette is drawn');
  for (const p of unmet.pixels) assert.ok(chroma([p[0]!, p[1]!, p[2]!]) < 0.03, `gray, not ${p.map(v => v.toFixed(2))}`);
  const stack = open(g, 'Index');
  const screen = topScreen(stack)!;
  const texts = screen.items.map(i => `${i.label} ${i.detail ?? ''}`).join('\n');
  assert.ok(!/brookit/i.test(texts), 'no row or detail names the unmet species');
  assert.deepEqual(screen.items.map(i => i.label), ['Mistling +', 'Fernwick +', '???', 'Cindrel', ...Array(8).fill('???')], 'only the unmet species is hidden; the seen one shows its name');
});

test('index: the ramp is real. Unmet is gray, seen clears but stays gray, captured and mastered have colour', () => {
  const g = game();
  g.state.knowledge = recordCapture(g.state.knowledge, 'fernwick');
  g.state.knowledge = recordSighting(g.state.knowledge, 'brookit');
  g.state.knowledge = recordMastery(recordCapture(g.state.knowledge, 'cindrel'), 'cindrel', 30);
  const worst = (id: string) => Math.max(...indexRowPixels(g, id).pixels.map(p => chroma([p[0]!, p[1]!, p[2]!])));
  const seen = indexRowPixels(g, 'brookit');
  assert.equal(seen.label, 'Brookit');
  assert.ok(worst('brookit') < 0.03, 'seen is a silhouette without colour');
  assert.ok(worst('fernwick') > 0.25, 'captured has colour');
  assert.ok(worst('cindrel') > 0.25, 'mastered has colour');
  assert.equal(indexRowPixels(g, 'fernwick').label, 'Fernwick +');
  assert.equal(indexRowPixels(g, 'cindrel').label, 'Cindrel ++');
  assert.equal(rowLabel({ id: 'x', name: 'Longestnamehere', hue: 1, stats: { vigor: 1, force: 1, guard: 1, pace: 1 }, moves: [] }, 'seen'), 'Longestn.');
  const sizes = (id: string) => new Set(indexRowPixels(g, id).pixels.map(p => p.map(v => v.toFixed(2)).join()));
  assert.ok(sizes('brookit').size > 1 || sizes('fernwick').size > 1, 'the picture has shading');
});

test('index: confirm opens a page for a known species and does nothing for an unmet one', () => {
  const g = game();
  g.state.knowledge = recordCapture(g.state.knowledge, 'fernwick');
  const stack = open(g, 'Index');
  choose(stack, '???');
  assert.equal(topScreen(stack)!.title, 'Index', 'an unmet species opens nothing');
  choose(stack, 'Mistling +');
  assert.equal(topScreen(stack)!.title, 'Mistling');
  const frame = createFrame(240, 160);
  drawMenu(frame, stack);
  press(stack, 'cancel');
  assert.equal(topScreen(stack)!.title, 'Index');
});

test('party screen: rows, detail page, reorder, storage and a release that asks twice', () => {
  const g = game();
  g.state.party = [...g.state.party, make('fernwick', 6, 4), make('brookit', 5, 2)];
  const stack = open(g, 'Party');
  assert.equal(topScreen(stack)!.title, 'Party');
  assert.deepEqual(topScreen(stack)!.items.map(i => i.label), ['Mistling L3', 'Fernwick L6', 'Brookit L5']);
  const frame = createFrame(240, 160);
  assert.ok(drawMenu(frame, stack));
  choose(stack, 'Fernwick L6');
  const page = topScreen(stack)!;
  assert.equal(page.title, 'Fernwick');
  assert.match(page.body!, /Lv 6/);
  assert.match(page.body!, /frond-lash|nudge/i);
  assert.match(page.body!, /\d+\/\d+/);
  choose(stack, 'Move up');
  assert.equal(topScreen(stack)!.title, 'Party');
  assert.deepEqual(g.state.party.map(c => c.species), ['fernwick', 'mistling', 'brookit']);
  assert.deepEqual(topScreen(stack)!.items.map(i => i.label), ['Fernwick L6', 'Mistling L3', 'Brookit L5'], 'the list follows the party');
  assert.equal(topScreen(stack)!.cursor, 0, 'the cursor follows the creature');
  choose(stack, 'Brookit L5');
  choose(stack, 'To storage');
  assert.deepEqual([g.state.party.length, g.state.storage.map(c => c.species)], [2, ['brookit']]);
  choose(stack, 'Mistling L3');
  choose(stack, 'Release');
  assert.equal(g.state.party.length, 2, 'the first press only asks');
  assert.equal(topScreen(stack)!.items.some(i => i.label === 'Really release?'), true);
  choose(stack, 'Really release?');
  assert.deepEqual(g.state.party.map(c => c.species), ['fernwick']);
  choose(stack, 'Fernwick L6');
  choose(stack, 'Release');
  choose(stack, 'Really release?');
  assert.equal(topScreen(stack)!.title, 'Not possible', 'the last creature is refused with a reason');
  assert.match(topScreen(stack)!.body!, /last creature/);
  assert.equal(g.state.party.length, 1);
});

test('party screen: each row has a hue swatch and a vigor bar in the frame', () => {
  const g = game();
  g.state.party = [...g.state.party, make('fernwick', 6, 4), { ...make('cindrel', 6, 4), vigor: 1 }];
  const stack = open(g, 'Party');
  const frame = createFrame(240, 160);
  const rect = menuRect(frame.width, frame.height, topScreen(stack)!);
  drawMenu(frame, stack);
  const rowTop = (i: number) => rect.y + 4 + LINE_HEIGHT + 2 + i * LINE_HEIGHT;
  const swatchX = rect.x + rect.width - 12 - 28 - 9;
  const colorAt = (x: number, y: number) => region(frame, x, y, 1, 1)[0]!;
  const fern = colorAt(swatchX + 2, rowTop(1) + 3);
  assert.ok(chroma([fern[0]!, fern[1]!, fern[2]!]) > 0.3 && fern[1]! > fern[0]!, 'a green swatch for hue 128');
  const mist = colorAt(swatchX + 2, rowTop(0) + 3);
  assert.ok(chroma([mist[0]!, mist[1]!, mist[2]!]) < 0.05, 'gray for an achromatic species');
  const barX = rect.x + rect.width - 12 - 28;
  const full = colorAt(barX + 20, rowTop(0) + 4);
  const low = colorAt(barX + 20, rowTop(2) + 4);
  assert.ok(full[1]! > full[0]!, 'a full bar is green');
  assert.ok(low[0]! < 0.3 && low[1]! < 0.3, 'an empty bar shows its dark back');
});

test('the pause menu without an environment still opens placeholders for both screens', () => {
  const stack = openMenu(createPauseMenu());
  choose(stack, 'Party');
  assert.match(topScreen(stack)!.body!, /C-06/);
});

test('the placeholder blob is deterministic, differs between species, and is gray without a hue', () => {
  const a = placeholderBlob('fernwick', 128, 24);
  assert.deepEqual(a.data, placeholderBlob('fernwick', 128, 24).data);
  assert.notDeepEqual(a.data, placeholderBlob('brookit', 128, 24).data);
  const gray = placeholderBlob('fernwick', null, 24);
  for (let i = 0; i < gray.data.length; i += 4) if (gray.data[i + 3] !== 0) assert.equal(gray.data[i], gray.data[i + 1]);
});

test('a restart and a save from before creatures both begin with the starting party', async () => {
  const { restart } = await import('../src/sim/replay.ts');
  const { saveGame, loadGame } = await import('../src/sim/save.ts');
  const { bootFromDisk } = await import('./support/project.ts');
  const { project, state } = bootFromDisk();
  const start = JSON.stringify([state.party, state.knowledge]);
  assert.notEqual(state.party.length, 0);
  state.party = [];
  state.knowledge = {};
  restart(state, project);
  assert.equal(JSON.stringify([state.party, state.knowledge]), start);
  const { party: _p, storage: _s, knowledge: _k, ...old } = saveGame(state, project) as unknown as Record<string, unknown>;
  const loaded = loadGame(JSON.parse(JSON.stringify(old)), project, state.map, state.tuning);
  assert.equal(JSON.stringify([loaded.party, loaded.knowledge]), start);
});
