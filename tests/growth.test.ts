// Growth: levelling across several levels, change of form, items, and the bag screen.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateProject, type Project } from '../src/content/project.ts';
import { REVEAL_STAGES } from '../src/reveal/reveal.ts';
import { createCreature, experienceForLevel, gainExperience, statsOf, type MoveData } from '../src/rules/creature.ts';
import { HUE_REACH, STAGE_ORDER, change, checkForms, hueNear, readyToChange, shareAtLeast, type FormData } from '../src/rules/growth.ts';
import { captureShift, checkItems, useItem, usableInField, type ItemData } from '../src/rules/items.ts';
import { createFrame } from '../src/render/frame.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { attunementAll } from '../src/world/attunement.ts';
import { drawMenu, NO_MENU_INPUT, openMenu, stepMenu, topScreen, type MenuInput, type MenuStack } from '../src/ui/menu.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const { stored } = readProject();
const moves: Record<string, MoveData> = Object.fromEntries(stored.moves.map((m: MoveData) => [m.id, m]));
const forms = (id: string): FormData => stored.species.find((s: { id: string }) => s.id === id);
const fernwick = forms('fernwick');
const canopant = forms('canopant');
const items: ItemData[] = stored.items;
const item = (id: string): ItemData => items.find(i => i.id === id)!;
const fern = (level: number, seed = 3) => createCreature(fernwick, level, seed, moves);

// ---- Levelling ------------------------------------------------------------------------

test('one award can carry a creature across several levels and teach what it passes', () => {
  const c = fern(7);
  const g = gainExperience(c, fernwick, experienceForLevel(12) - c.experience, moves);
  assert.equal(g.levelsGained, 5);
  assert.equal(g.creature.level, 12);
  assert.deepEqual(g.learned, ['coal-breath'], 'the move at level 8 is learned on the way');
  assert.ok(g.creature.vigor > c.vigor);
});

// ---- Change of form -------------------------------------------------------------------

const all = (share: number) => [{ hue: 128, shares: [1 - share, 0, 0, share, 0] }];

test('the stage order mirrors the reveal stages, and shares add up from a stage onward', () => {
  assert.deepEqual([...STAGE_ORDER], REVEAL_STAGES.map(s => s.name));
  assert.ok(Math.abs(shareAtLeast([0.1, 0.2, 0.3, 0.4, 0], 'mono') - 0.7) < 1e-12);
  assert.equal(shareAtLeast([0.1, 0.2, 0.3, 0.4, 0], 'metallic'), 0);
  assert.ok(hueNear(350, 10) && hueNear(128, 128 + HUE_REACH) && !hueNear(128, 128 + HUE_REACH + 1));
});

test('a creature is refused before the threshold, with a reason, and ready at it', () => {
  const c = fern(16);
  const short = readyToChange(c, fernwick, all(0.5));
  assert.ok(!short.ready && /attuned/.test(short.reason) && /50 of 60/.test(short.reason), JSON.stringify(short));
  assert.deepEqual(readyToChange(c, fernwick, all(0.6)), { ready: true, into: 'canopant' });
  const young = readyToChange(fern(15), fernwick, all(1));
  assert.ok(!young.ready && /level 16/.test(young.reason));
  const wrongHue = readyToChange(c, fernwick, [{ hue: 208, shares: [0, 0, 0, 1, 0] }]);
  assert.ok(!wrongHue.ready && /no region has its hue/.test(wrongHue.reason));
  assert.ok(readyToChange(c, fernwick, [{ hue: 150, shares: [0, 0, 0, 1, 0] }]).ready, 'a near hue counts');
  const none = readyToChange({ ...c, species: 'canopant' }, canopant, all(1));
  assert.ok(!none.ready && /does not change/.test(none.reason));
  assert.ok(!readyToChange(c, forms('brookit'), all(1)).ready, 'the wrong species');
});

test('the figures come from the real attunement of the world', () => {
  const { state } = bootFromDisk();
  const c = fern(16);
  const figures = () => attunementAll(state.map, state.field, state.tuning).map((a, i) => ({ hue: state.map.regionTable[i]!.hue, shares: a.shares }));
  assert.ok(!readyToChange(c, fernwick, figures()).ready, 'nothing is explored yet');
  state.map.regions.forEach((r, i) => { if (state.map.regionTable[r]!.hue === 128) state.field.values[i] = 0.5; });
  assert.deepEqual(readyToChange(c, fernwick, figures()), { ready: true, into: 'canopant' });
});

test('changing keeps level, experience, variation, known moves and the share of vigor', () => {
  const c = { ...fern(16), vigor: 0 };
  const hurt = { ...c, vigor: Math.floor(statsOf(c, fernwick).vigor / 2) };
  const r = change(hurt, fernwick, canopant, moves);
  assert.ok(r.ok);
  if (!r.ok) return;
  const to = r.creature;
  assert.equal(to.species, 'canopant');
  assert.equal(to.level, 16);
  assert.equal(to.experience, hurt.experience);
  assert.deepEqual(to.variation, hurt.variation);
  assert.deepEqual(to.moves.slice(0, hurt.moves.length), hurt.moves, 'known moves keep their order and uses');
  assert.equal(Math.abs(to.vigor / statsOf(to, canopant).vigor - hurt.vigor / statsOf(hurt, fernwick).vigor) < 0.05, true);
  assert.ok(statsOf(to, canopant).vigor > statsOf(hurt, fernwick).vigor);
  assert.deepEqual(r.learned, ['cold-spill'], 'the new form teaches its own move when there is room');
  assert.equal(hurt.species, 'fernwick', 'the input is not changed');
});

test('a fainted creature stays fainted, a living one keeps at least 1, a full one stays full, and a full bag of moves leaves one pending', () => {
  const c = fern(16);
  const dead = change({ ...c, vigor: 0 }, fernwick, canopant, moves);
  assert.ok(dead.ok && dead.creature.vigor === 0);
  const low = change({ ...c, vigor: 1 }, fernwick, canopant, moves);
  assert.ok(low.ok && low.creature.vigor >= 1);
  const full = change({ ...c, vigor: statsOf(c, fernwick).vigor }, fernwick, canopant, moves);
  assert.ok(full.ok && full.creature.vigor === statsOf(full.creature, canopant).vigor);
  const four = { ...c, moves: ['nudge', 'frond-lash', 'coal-breath', 'cold-spill'].slice(0, 3).map(id => ({ id, uses: 5 })).concat([{ id: 'nudge2', uses: 1 }]) };
  const pending = change(four, fernwick, canopant, moves);
  assert.ok(pending.ok && pending.pending.includes('cold-spill') && pending.creature.moves.length === 4);
  assert.ok(!change(c, canopant, fernwick, moves).ok, 'the creature is not a canopant');
  assert.ok(!change(c, fernwick, fernwick, moves).ok);
});

test('forms cannot loop, name themselves, or hang on a missing hue; the starter has one', () => {
  assert.deepEqual(validateProject(stored), []);
  const p = (edit: (s: any[]) => void) => { const c = structuredClone(stored); edit(c.species); return validateProject(c); };
  const becomes = (species: string) => ({ species, attunement: { stage: 'mono', share: 0.5 } });
  assert.deepEqual(p(s => { s[2].becomes = becomes('fernwick'); s[1].becomes = becomes('brookit'); }).map(x => x.message).filter(m => /loop/.test(m)).length, 2, 'both ends of a two-form loop');
  assert.ok(p(s => { s[1].becomes = becomes('fernwick'); }).some(x => /itself/.test(x.message)));
  assert.ok(p(s => { s[1].becomes = becomes('nobody'); }).some(x => x.path === 'species[1].becomes.species' && /no species has the id 'nobody'/.test(x.message)));
  assert.ok(p(s => { s[0].becomes = becomes('fernwick'); }).some(x => x.path === 'species[0].becomes' && /achromatic/.test(x.message)));
  assert.ok(p(s => { s[1].becomes.attunement.stage = 'unseen'; }).some(x => x.path === 'species[1].becomes.attunement.stage'));
  assert.ok(p(s => { s[1].becomes.attunement.share = 0; }).some(x => x.path === 'species[1].becomes.attunement.share'));
  assert.deepEqual(checkForms('nothing'), []);
  const chain = p(s => { s[3].becomes = becomes('fernwick'); s[2].becomes = becomes('cindrel'); s[1].becomes = becomes('brookit'); });
  assert.ok(chain.some(x => /loop/.test(x.message)), 'a longer cycle is found too');
});

// ---- Items ----------------------------------------------------------------------------

const ctx = (where: 'field' | 'battle', species = fernwick) => ({ where, species, name: 'Fernwick' }) as const;

test('a tonic restores vigor up to the maximum and is refused at full vigor or when fainted', () => {
  const c = fern(5);
  const max = statsOf(c, fernwick).vigor;
  const hurt = { ...c, vigor: max - 30 };
  const r = useItem(item('mist-tonic'), hurt, ctx('field'));
  assert.ok(r.ok && r.creature.vigor === max - 10 && /20/.test(r.message));
  const top = useItem(item('mist-tonic'), { ...c, vigor: max - 5 }, ctx('battle'));
  assert.ok(top.ok && top.creature.vigor === max && /5 vigor/.test(top.message), 'it never restores past the maximum, and works in battle too');
  const full = useItem(item('mist-tonic'), c, ctx('field'));
  assert.ok(!full.ok && /full vigor/.test(full.reason));
  const out = useItem(item('mist-tonic'), { ...c, vigor: 0 }, ctx('field'));
  assert.ok(!out.ok && /fainted/.test(out.reason));
  assert.equal(hurt.vigor, max - 30, 'the input is not changed');
});

test('a whetstone helps only in battle, leaves the creature as it was and says what to raise', () => {
  const c = { ...fern(5) };
  const field = useItem(item('burr-stone'), c, ctx('field'));
  assert.ok(!field.ok && /battle/.test(field.reason));
  const r = useItem(item('burr-stone'), c, ctx('battle'));
  assert.ok(r.ok && r.creature === c && r.boost?.stat === 'force' && r.boost.steps === 1);
  assert.ok(!useItem(item('burr-stone'), { ...c, vigor: 0 }, ctx('battle')).ok);
});

test('a key item has no use, and a lens filter is not used on a creature but gives its odds to the capture rule', () => {
  const c = fern(5);
  const key = useItem(item('reed-lamp'), c, ctx('field'));
  assert.ok(!key.ok && /no use of its own/.test(key.reason));
  const lens = useItem(item('clear-pane'), c, ctx('battle'));
  assert.ok(!lens.ok && /win a creature over/.test(lens.reason));
  assert.equal(captureShift(item('clear-pane')), 10);
  assert.equal(captureShift(item('mist-tonic')), 0);
  assert.ok(usableInField(item('mist-tonic')) && !usableInField(item('burr-stone')) && !usableInField(item('reed-lamp')));
});

test('items are validated: kinds, the fields each kind needs, and script references when items are declared', () => {
  const edit = (f: (p: any) => void) => { const c = structuredClone(stored); f(c); return validateProject(c); };
  assert.deepEqual(edit(() => undefined), []);
  assert.ok(edit(p => { p.items[0].kind = 'potion'; }).some(x => x.path === 'items[0].kind'));
  assert.ok(edit(p => { p.items.push({ ...p.items[0] }); }).some(x => /used twice/.test(x.message)));
  assert.ok(edit(p => { delete p.items[0].amount; }).some(x => x.path === 'items[0].amount'));
  assert.ok(edit(p => { delete p.items[1].stat; }).some(x => x.path === 'items[1].stat'));
  assert.ok(edit(p => { p.items[1].amount = 4; }).some(x => /1 to 3/.test(x.message)));
  assert.ok(edit(p => { p.items[2].amount = 60; }).some(x => /1 to 50/.test(x.message)));
  assert.ok(edit(p => { p.items[3].amount = 1; }).some(x => x.path === 'items[3].amount'));
  assert.ok(edit(p => { p.items[0].stat = 'force'; }).some(x => x.path === 'items[0].stat'));
  assert.deepEqual(checkItems(undefined), []);
  const step = (p: any, steps: unknown[]) => { p.events.push({ id: 'x', trigger: { kind: 'start' }, steps }); };
  const bad = edit(p => step(p, [{ do: 'give', item: 'ghost' }, { do: 'take', item: 'mist-tonic' }, { do: 'say', pages: ['hi'], when: { flag: 'item:phantom', op: '>', value: 0 } }]));
  const added = stored.events.length;
  assert.deepEqual(bad.map(x => x.path).sort(), [`events[${added}].steps[0].item`, `events[${added}].steps[2].when.flag`]);
  assert.ok(bad.every(x => /no item has the id/.test(x.message)));
});

test('script references are checked in map scripts too, and a project without items accepts any item id', () => {
  const { stored: s, maps } = readProject();
  const files = structuredClone(maps) as any;
  files.meadow.entities.find((e: any) => e.id === 'keeper').script[2].steps.push({ do: 'give', item: 'ghost' });
  const bad = validateProject(s, ['sample'], files);
  assert.equal(bad.length, 1);
  assert.match(bad[0]!.path, /^maps\/meadow\.json#entities\[\d+\]\.script\[2\]\.steps\[\d+\]\.item$/);
  assert.match(bad[0]!.message, /no item has the id 'ghost'/);
  const plain = structuredClone(s) as any;
  delete plain.items;
  assert.deepEqual(validateProject(plain, ['sample'], files), [], 'no items list: any id is accepted');
  plain.items = [];
  assert.deepEqual(validateProject(plain, ['sample'], files), [], 'an empty list declares nothing');
});

// ---- The bag --------------------------------------------------------------------------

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

test('the bag lists what is held with counts and descriptions, and a tonic heals a chosen creature and is used up', () => {
  const g = bootFromDisk();
  const project = g.project as Project;
  const state = g.state;
  state.progress.inventory['mist-tonic'] = 2;
  state.progress.inventory['reed-lamp'] = 1;
  state.progress.inventory['mystery'] = 1;
  const max = statsOf(state.party[0]!, project.species.find(s => s.id === 'mistling')!).vigor;
  state.party = [{ ...state.party[0]!, vigor: 5 }];
  const stack = openMenu(createPauseMenu(pauseEnv(project, () => state)));
  choose(stack, 'Bag');
  const list = topScreen(stack)!;
  assert.equal(list.title, 'Bag');
  assert.deepEqual(list.items.map(i => i.label), ['Mist Tonic x2', 'Reed Lamp x1', 'mystery x1']);
  assert.match(list.items[0]!.detail!, /Restores 20 vigor/);

  const frame = createFrame(240, 160);
  const blank = createFrame(240, 160);
  assert.ok(drawMenu(frame, stack));
  assert.notDeepEqual([...frame.data], [...blank.data], 'the list is drawn on a real frame');

  choose(stack, 'Reed Lamp x1');
  assert.equal(topScreen(stack)!.title, 'Reed Lamp');
  assert.ok(topScreen(stack)!.items[0]!.enabled === false, 'a key item cannot be used on anyone');
  press(stack, 'cancel');

  choose(stack, 'Mist Tonic x2');
  const page = topScreen(stack)!;
  assert.match(page.body!, /fernwater/);
  const before = createFrame(240, 160);
  drawMenu(before, stack);
  choose(stack, 'Use on Mistling L3');
  assert.equal(state.party[0]!.vigor, Math.min(max, 25));
  assert.equal(state.progress.inventory['mist-tonic'], 1);
  assert.equal(topScreen(stack)!.title, 'Used');
  assert.match(topScreen(stack)!.body!, /regains 20 vigor/);
  press(stack, 'cancel');
  assert.equal(topScreen(stack)!.title, 'Mist Tonic');
  const after = createFrame(240, 160);
  drawMenu(after, stack);
  assert.notDeepEqual([...before.data], [...after.data], 'the vigor bar on the page moved');
  choose(stack, 'Use on Mistling L3');
  press(stack, 'cancel');
  assert.equal(state.progress.inventory['mist-tonic'], undefined, 'the last one is gone from the inventory');
  assert.equal(state.party[0]!.vigor, Math.min(max, 45));
  press(stack, 'cancel');
  assert.deepEqual(topScreen(stack)!.items.map(i => i.label), ['Reed Lamp x1', 'mystery x1'], 'and from the list');

  // At full vigor the tonic is refused with a sentence and nothing is used.
  state.progress.inventory['mist-tonic'] = 1;
  state.party = [{ ...state.party[0]!, vigor: max }];
  const again = openMenu(createPauseMenu(pauseEnv(project, () => state)));
  choose(again, 'Bag');
  choose(again, 'Mist Tonic x1');
  choose(again, 'Use on Mistling L3');
  assert.equal(topScreen(again)!.title, 'Not possible');
  assert.match(topScreen(again)!.body!, /full vigor/);
  assert.equal(state.progress.inventory['mist-tonic'], 1);
});

test('an empty bag says so, and the keeper hands over the starter items', () => {
  const g = bootFromDisk();
  const stack = openMenu(createPauseMenu(pauseEnv(g.project as Project, () => g.state)));
  choose(stack, 'Bag');
  assert.deepEqual(topScreen(stack)!.items.map(i => [i.label, i.enabled]), [['(empty)', false]]);
  assert.deepEqual(stored.items.map((i: ItemData) => i.kind).sort(), ['key', 'lens-filter', 'tonic', 'tonic', 'whetstone', 'whetstone']);
});
