// X-10: the frame size of each view, the colours of menus and dialogue, and the starting view come from the project.
// A game that sets none of it draws as the engine always has.

import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it, test } from 'node:test';
// @ts-expect-error the tools are plain .mjs without types
import { exportGame } from '../tools/export.mjs';
import { ACCENT_CONTRAST, FRAME_LIMITS, INK_CONTRAST, contrastRatio, contrastWarnings, presentationProblems } from '../src/content/presentation.ts';
import { validateProject, type Problem, type Project } from '../src/content/project.ts';
import { explain } from '../src/content/remedies.ts';
import { jsonSchema } from '../src/content/schema.ts';
import { PROJECT_FORMAT } from '../src/content/project.ts';
import { createFrame } from '../src/render/frame.ts';
import { createViewSet } from '../src/render/views.ts';
import { bootProject, viewProblems, ProjectError } from '../src/runtime/boot.ts';
import { digest } from '../src/sim/replay.ts';
import { warnings } from '../src/studio/problems.ts';
import { DEFAULT_LOOK, look, lookOf, setLook } from '../src/ui/look.ts';
import { drawDialogue, openDialogue } from '../src/ui/dialogue.ts';
import { drawMenu, openMenu } from '../src/ui/menu.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { pauseEnv } from '../src/runtime/pause-env.ts';
import { tr } from '../src/ui/strings.ts';
import { withPlayerPage } from './support/player-page.ts';
import { bootFromDisk, projectDir, readProject } from './support/project.ts';

const stored = (): Project => readProject().stored as Project;
const problemsOf = (presentation: unknown): Problem[] => validateProject({ ...stored(), presentation }, undefined, readProject().maps).filter(p => p.path.startsWith('presentation'));

const FRAMES = { topdown: { width: 200, height: 120 }, firstperson: { width: 256, height: 144 } };
const GOOD = { panel: [0.1, 0.05, 0.2], ink: [0.98, 0.95, 0.7], accent: [0.9, 0.5, 0.2] };

test('a project with no presentation is valid and every problem a bad one has is found, never just the first', () => {
  assert.deepEqual(presentationProblems(undefined), []);
  assert.deepEqual(problemsOf(undefined), []);
  assert.deepEqual(problemsOf({}), []);
  assert.deepEqual(problemsOf({ frames: FRAMES, palette: GOOD, startView: 'chase' }), []);
  const bad = presentationProblems({ frames: { topdown: { width: 100, height: 120 }, 'Chase Cam': { width: 300, height: 9000 }, chase: 'big' }, palette: { panel: [1, 2, 3], ink: 'white' }, startView: 'First Person', extra: 1 });
  const paths = bad.map(p => p.path).sort();
  assert.deepEqual(paths, [
    'presentation.extra', 'presentation.frames.Chase Cam', 'presentation.frames.Chase Cam.height', 'presentation.frames.chase', 'presentation.frames.topdown.width',
    'presentation.palette.accent', 'presentation.palette.ink', 'presentation.palette.panel', 'presentation.startView',
  ].sort());
  assert.match(bad.find(p => p.path === 'presentation.frames.topdown.width')!.message, new RegExp(`from ${FRAME_LIMITS.minWidth} to ${FRAME_LIMITS.maxWidth}`));
  assert.equal(presentationProblems('wide')[0]!.path, 'presentation');
  // Bounds are inclusive.
  assert.deepEqual(presentationProblems({ frames: { a: { width: FRAME_LIMITS.minWidth, height: FRAME_LIMITS.minHeight }, b: { width: FRAME_LIMITS.maxWidth, height: FRAME_LIMITS.maxHeight } } }), []);
  assert.equal(presentationProblems({ frames: { a: { width: 159.5, height: 100 } } }).length, 1, 'whole pixels');
});

test('every problem of a presentation has a code and a remedy of its own, and the JSON Schema describes the field', () => {
  for (const p of presentationProblems({ frames: { Bad: { width: 1, height: 1 } }, palette: 3, startView: 7, extra: true })) {
    const kind = explain(p);
    assert.equal(kind.area, 'presentation', `${p.path} is a presentation problem`);
    assert.notEqual(kind.rule, 'other', `${p.path}: ${p.message} has a rule of its own`);
  }
  const schema = jsonSchema(PROJECT_FORMAT, ['sample']) as { properties: Record<string, { properties: Record<string, unknown> }>; required: string[] };
  assert.ok(schema.properties.presentation, 'the schema lists presentation');
  assert.deepEqual(Object.keys(schema.properties.presentation!.properties).sort(), ['frames', 'palette', 'startView']);
  assert.equal(schema.required.includes('presentation'), false, 'optional');
});

test('the contrast of a palette is checked and a poor one warns, naming the ratio it needs', () => {
  assert.equal(contrastRatio([0, 0, 0], [1, 1, 1]).toFixed(1), '21.0');
  assert.equal(contrastRatio([0.5, 0.5, 0.5], [0.5, 0.5, 0.5]), 1);
  assert.ok(contrastRatio(DEFAULT_LOOK.ink, DEFAULT_LOOK.panel) > INK_CONTRAST, "the engine's own look passes its own rule");
  assert.ok(contrastRatio(DEFAULT_LOOK.edge, DEFAULT_LOOK.panel) > ACCENT_CONTRAST);
  assert.deepEqual(contrastWarnings(undefined), []);
  assert.deepEqual(contrastWarnings({}), []);
  assert.deepEqual(contrastWarnings({ palette: GOOD as never }), []);
  const poor = contrastWarnings({ palette: { panel: [0.5, 0.5, 0.5], ink: [0.55, 0.55, 0.55], accent: [0.52, 0.5, 0.5] } });
  assert.deepEqual(poor.map(p => p.path), ['presentation.palette.ink', 'presentation.palette.accent']);
  assert.match(poor[0]!.message, new RegExp(`below ${INK_CONTRAST} to 1`));
  assert.match(poor[1]!.message, new RegExp(`below ${ACCENT_CONTRAST} to 1`));
  // The studio's warnings carry it, with its own code and remedy; the shipped starter says nothing.
  const project = { ...stored(), presentation: { palette: { panel: [0.5, 0.5, 0.5], ink: [0.55, 0.55, 0.55], accent: [0.02, 0.02, 0.02] } } } as Project;
  const found = warnings(project, readProject().maps).filter(p => p.path.startsWith('presentation'));
  assert.equal(found.length, 1);
  assert.equal(explain(found[0]!).code, 'presentation/warn-contrast');
  assert.deepEqual(warnings(stored(), readProject().maps).filter(p => p.path.startsWith('presentation')), []);
});

test('the boot refuses a view name no view has, with a sentence naming the views', () => {
  const { stored: raw, maps } = readProject();
  assert.deepEqual(viewProblems({ ...raw, presentation: { frames: FRAMES } } as unknown as Project), []);
  assert.throws(() => bootProject({ ...raw, presentation: { frames: { sideways: { width: 200, height: 120 } } } }, { maps }), (e: unknown) => {
    assert.ok(e instanceof ProjectError);
    assert.equal(e.problems[0]!.path, 'presentation.frames.sideways');
    assert.match(e.problems[0]!.message, /no view is named 'sideways'; the views are topdown, chase, firstperson/);
    assert.equal(explain(e.problems[0]!).rule, 'unknown-reference');
    return true;
  });
  assert.throws(() => bootProject({ ...raw, presentation: { startView: 'overhead' } }, { maps }), /no view is named 'overhead'/);
});

test('a game that sets nothing is as it was: the same start, the same digest, and the engine look', () => {
  setLook(undefined);
  assert.equal(look(), DEFAULT_LOOK);
  assert.equal(lookOf(undefined), DEFAULT_LOOK);
  const plain = bootFromDisk();
  const { stored: raw, maps } = readProject();
  const same = bootProject({ ...raw, presentation: {} }, { maps });
  assert.equal(digest(same.state), digest(plain.state));
  assert.equal(plain.state.view, 'topdown');
  // The sizes of the frames are the shipped ones.
  const set = createViewSet();
  assert.deepEqual([set.slot('topdown').frame.width, set.slot('topdown').frame.height, set.slot('chase').frame.width, set.slot('firstperson').frame.height], [240, 160, 320, 200]);
});

test('the starting view comes from the project, and frames from the project replace the shipped sizes view by view', () => {
  const { stored: raw, maps } = readProject();
  const booted = bootProject({ ...raw, presentation: { startView: 'chase', frames: FRAMES } }, { maps });
  assert.equal(booted.state.view, 'chase');
  const set = createViewSet(booted.project.presentation?.frames);
  assert.deepEqual([set.slot('topdown').frame.width, set.slot('topdown').frame.height], [200, 120]);
  assert.deepEqual([set.slot('firstperson').frame.width, set.slot('firstperson').frame.height], [256, 144]);
  assert.equal(set.slot('chase').frame.width, 320, 'a view the project does not name keeps its own');
  // Every view draws at an odd size, as the game chooses, to the full frame.
  booted.state.field.values.fill(1);
  for (const [name, size] of [['topdown', FRAMES.topdown], ['chase', { width: 160, height: 100 }], ['firstperson', FRAMES.firstperson]] as const) {
    const slot = createViewSet({ [name]: size }).slot(name);
    slot.draw({ ...booted.state, view: name }, slot.frame);
    assert.equal(slot.frame.width, size.width);
    let lit = 0;
    for (let i = 3; i < slot.frame.data.length; i += 4) if (slot.frame.data[i] === 255) lit++;
    assert.equal(lit, size.width * size.height, `${name} fills its ${size.width} by ${size.height} frame`);
  }
});

test('the palette changes the colours of dialogue, menus and hints, and nothing else; no palette is the engine look to the byte', () => {
  const frameWith = (palette: Parameters<typeof setLook>[0]): { dialogue: Uint8ClampedArray; menu: Uint8ClampedArray } => {
    setLook(palette);
    const d = createFrame(240, 160);
    drawDialogue(d, openDialogue('Hello there, traveller.', 240));
    const m = createFrame(240, 160);
    const { stored: raw, maps } = readProject();
    const env = bootProject(raw, { maps });
    drawMenu(m, openMenu(createPauseMenu({ ...pauseEnv(env.project, () => env.state, tr), onlyReal: true } as never)));
    return { dialogue: d.data.slice(), menu: m.data.slice() };
  };
  try {
    const plain = frameWith(undefined);
    const again = frameWith({ panel: [...DEFAULT_LOOK.panel], ink: [...DEFAULT_LOOK.ink], accent: [...DEFAULT_LOOK.edge] } as never);
    const styled = frameWith(GOOD as never);
    const dialogueBox = (frame: Uint8ClampedArray): Set<string> => new Set([...Array(frame.length / 4).keys()].map(i => `${frame[i * 4]},${frame[i * 4 + 1]},${frame[i * 4 + 2]}`));
    assert.ok(dialogueBox(plain.dialogue).has('18,20,31'), 'the default panel is there'); // 0.07, 0.08, 0.12 of 255
    assert.ok(!dialogueBox(styled.dialogue).has('18,20,31'), 'a game palette replaces it');
    assert.ok(dialogueBox(styled.dialogue).has('26,13,51'), 'with its own panel'); // 0.1, 0.05, 0.2
    assert.notDeepEqual([...styled.dialogue], [...plain.dialogue]);
    assert.notDeepEqual([...styled.menu], [...plain.menu]);
    assert.deepEqual([...again.dialogue], [...plain.dialogue], 'a palette that says what the engine look is draws the dialogue box byte for byte as no palette does');
  } finally {
    setLook(undefined);
  }
  assert.equal(look(), DEFAULT_LOOK);
});

describe('the player and the studio show what the project sets', () => {
  let plain = '';
  let styled = '';
  const served = (out: string) => (path: string) => (existsSync(join(out, path)) ? readFileSync(join(out, path)) : null);
  before(() => {
    plain = mkdtempSync(join(tmpdir(), 'frontier-presentation-plain-'));
    styled = mkdtempSync(join(tmpdir(), 'frontier-presentation-styled-'));
    exportGame(projectDir(), plain);
    const copy = mkdtempSync(join(tmpdir(), 'frontier-presentation-game-'));
    cpSync(projectDir(), copy, { recursive: true });
    const project = JSON.parse(readFileSync(join(copy, 'project.json'), 'utf8')) as Record<string, unknown>;
    writeFileSync(join(copy, 'project.json'), JSON.stringify({ ...project, presentation: { frames: { topdown: { width: 200, height: 120 } }, palette: GOOD } }, null, 2));
    exportGame(copy, styled);
    rmSync(copy, { recursive: true, force: true });
  });
  after(() => {
    rmSync(plain, { recursive: true, force: true });
    rmSync(styled, { recursive: true, force: true });
  });
  const open = <T>(out: string, body: (page: Parameters<Parameters<typeof withPlayerPage>[1]>[0]) => T) =>
    withPlayerPage({ files: served(out), entry: { module: join(out, 'src/player/main.js') } }, page => {
      page.start.dispatch('click', {});
      page.run(5);
      return body(page);
    });

  it('the player draws the frame size the game sets, and the shipped one when it sets none', async () => {
    const first = await open(plain, page => page.canvas.drawn.at(-1)!);
    assert.deepEqual([first.width, first.height], [240, 160]);
    const own = await open(styled, page => page.canvas.drawn.at(-1)!);
    assert.deepEqual([own.width, own.height], [200, 120]);
  });

  it('the pause menu is drawn in the palette of the game, and in the engine look without one', async () => {
    const menuHash = (out: string) => open(out, page => {
      page.key('keydown', 'KeyP');
      page.key('keyup', 'KeyP');
      page.run(3);
      return page.canvas.drawn.at(-1)!;
    });
    const a = await menuHash(plain);
    const b = await menuHash(plain);
    const c = await menuHash(styled);
    assert.equal(a.hash, b.hash, 'the same game draws the same menu twice');
    assert.notEqual(c.hash, a.hash, 'the styled game draws a different one');
  });
});
