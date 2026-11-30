// Text, the font and the dialogue box, drawn without a browser.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ADVANCE, GLYPHS, GLYPH_H, GLYPH_W, LINE_HEIGHT } from '../src/render/font.ts';
import { drawFirstPerson } from '../src/render/firstperson.ts';
import { createFrame, type Frame, type View } from '../src/render/frame.ts';
import { drawText, lineWidth, wrapText } from '../src/render/text.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { bootFromDisk } from './support/project.ts';
import { drawDialogue, dialogueRect, NO_INPUT, openDialogue, PAGE_LINES, pageDone, stepDialogue, TYPE_RATE } from '../src/ui/dialogue.ts';

const WHITE = [1, 1, 1] as const;
const newGame = () => bootFromDisk().state;

/** Bounding box of every pixel that differs from `base` (or is non-black when no base is given). */
function inked(frame: Frame, base?: Frame): { x0: number; y0: number; x1: number; y1: number; count: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      const i = (y * frame.width + x) * 4;
      const differs = base ? [0, 1, 2].some(k => frame.data[i + k] !== base.data[i + k]) : frame.data[i + 3] !== 0;
      if (!differs) continue;
      count++;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return count ? { x0, y0, x1, y1, count } : null;
}

test('font: every printable ASCII character has a well-formed glyph, and the asset record matches', () => {
  for (let c = 32; c < 127; c++) {
    const ch = String.fromCharCode(c);
    const g = GLYPHS[ch];
    assert.ok(g, `no glyph for ${JSON.stringify(ch)}`);
    assert.equal(g.length, GLYPH_H);
    for (const row of g) assert.match(row, new RegExp(`^[#.]{${GLYPH_W}}$`));
    if (ch !== ' ') assert.ok(g.some(r => r.includes('#')), `${ch} is blank`);
  }
  const seen = new Set(Object.values(GLYPHS).map(g => g.join('/')));
  assert.equal(seen.size, Object.keys(GLYPHS).length, 'every glyph is distinct, accented letters included');
  const asset = JSON.parse(readFileSync(new URL('../assets/fonts/frontier-5x8.json', import.meta.url), 'utf8'));
  assert.deepEqual(asset.glyphs, GLYPHS);
  assert.equal(asset.advance, ADVANCE);
  assert.equal(asset.lineHeight, LINE_HEIGHT);
});

test('font (Q-09): the oe and ae ligatures and every letter of French, Spanish, German, Portuguese and Italian draw without the missing-glyph mark', () => {
  const sentences = [
    'Mon cœur, ton œil et ma sœur: le bœuf, le nœud, l’œuvre, ŒIL, CŒUR, Œdipe, ÆON, Cæsar, æsthetic, ÿ, Ÿ.',
    'Élève, où, déjà, forêt, naïve, Noël, garçon, François, À bientôt, Ça va, île, être, ÉCOLE, ÀÂÈÊËÎÏÔÙÛÜÇ.',
    '¿Qué día? ¡Mañana, señor! Ñandú, pingüino, canción, ÁÉÍÓÚÜÑ.',
    'Grüße, Übung, Äpfel, Öl, Straße, schön, Mädchen, ÄÖÜ.',
    'Não, são, coração, ação, avô, Órfão, Ãõ, ÁÀÂÃÇÉÊÍÓÔÕÚ, 1º, 2ª, Nº 3.',
    'Perché, città, più, così, è, caffè, lì, ciò, ÀÈÌÒÙ, È.',
  ];
  for (const text of sentences) {
    const frame = createFrame(lineWidth(text) + 4, GLYPH_H + 2);
    assert.doesNotThrow(() => drawText(frame, text, 2, 1, WHITE, { strict: true }), text);
    for (const ch of text.normalize('NFC')) assert.ok(Object.hasOwn(GLYPHS, ch), `no glyph for ${ch} in ${text}`);
  }
  for (const ch of 'œŒæÆÿŸºª') {
    assert.ok(GLYPHS[ch], `${ch} is in the font`);
    assert.ok(GLYPHS[ch]!.some(r => r.includes('#')), `${ch} is not blank`);
  }
  // Placement: lowercase ligatures sit in the four-row x-height (rows 2 to 5), capitals fill rows 0 to 5, nothing hangs below.
  for (const ch of 'œæ') assert.deepEqual([GLYPHS[ch]![0], GLYPHS[ch]![1], GLYPHS[ch]![6], GLYPHS[ch]![7]], ['.....', '.....', '.....', '.....'], ch);
  for (const ch of 'ŒÆ') {
    assert.ok(GLYPHS[ch]![0]!.includes('#') && GLYPHS[ch]![5]!.includes('#'), `${ch} spans rows 0 to 5`);
    assert.ok(!GLYPHS[ch]![6]!.includes('#') && !GLYPHS[ch]![7]!.includes('#'), `${ch} does not hang`);
  }
  assert.ok(GLYPHS['ÿ']![6]!.includes('#'), 'ÿ descends like y');
  for (const [ligature, plain] of [['œ', 'o'], ['œ', 'e'], ['æ', 'a'], ['æ', 'e'], ['œ', 'æ'], ['Œ', 'Æ'], ['º', '°'], ['º', 'o'], ['ª', 'a']] as const) assert.notDeepEqual(GLYPHS[ligature], GLYPHS[plain], `${ligature} differs from ${plain}`);
});

test('wrapText: breaks at spaces, splits long words, keeps newlines, and never exceeds the width', () => {
  const width = 100;
  const lines = wrapText('The quick brown fox jumps over the lazy dog and keeps going\nnext paragraph supercalifragilisticexpialidocious', width);
  assert.ok(lines.length >= 5);
  for (const l of lines) assert.ok(lineWidth(l) <= width, `"${l}" is ${lineWidth(l)} wide`);
  assert.equal(lines.join(' ').replace(/ +/g, ' ').includes('next paragraph'), true);
  assert.deepEqual(wrapText('a\n\nb', 100), ['a', '', 'b']);
  assert.throws(() => wrapText('Привет', 100, 1, true), /no glyph/);
  assert.deepEqual(wrapText('héllo', 100), ['héllo'], 'accented Latin letters are in the font');
});

test('drawText: a wrapped paragraph is drawn inside the bounds it reports', () => {
  const frame = createFrame(120, 90);
  const text = 'Signs, people and battles all need words, drawn the same way in both views.';
  const b = drawText(frame, text, 10, 12, WHITE, { maxWidth: 100 });
  assert.ok(b.lines >= 4);
  assert.ok(b.width <= 100);
  assert.equal(b.height, (b.lines - 1) * LINE_HEIGHT + GLYPH_H);
  assert.equal(b.x, 10);
  assert.equal(b.y, 12);
  const ink = inked(frame)!;
  assert.ok(ink.x0 >= b.x && ink.x1 < b.x + b.width, `ink x ${ink.x0}..${ink.x1} within ${b.x}..${b.x + b.width}`);
  assert.ok(ink.y0 >= b.y && ink.y1 < b.y + b.height, `ink y ${ink.y0}..${ink.y1} within ${b.y}..${b.y + b.height}`);
  assert.equal(ink.y0, b.y, 'the first row of ink is at the top of the box');
  assert.equal(ink.x0, b.x);
});

test('drawText: scale multiplies the box, limit reveals a prefix, and drawing is clipped to the frame', () => {
  const a = createFrame(80, 40);
  const b = createFrame(80, 40);
  const one = drawText(a, 'Hi', 2, 2, WHITE);
  const two = drawText(b, 'Hi', 2, 2, WHITE, { scale: 2 });
  assert.equal(two.width, one.width * 2);
  assert.equal(two.height, one.height * 2);
  const half = createFrame(80, 40);
  drawText(half, 'Hi', 2, 2, WHITE, { limit: 1 });
  assert.ok(inked(half)!.x1 < 2 + GLYPH_W);
  assert.doesNotThrow(() => drawText(createFrame(8, 8), 'clipped off the edge', 4, 4, WHITE));
  assert.throws(() => drawText(a, 'x', 0, 0, WHITE, { scale: 1.5 }), /whole number/);
});

test('dialogue: pages type out, a press finishes the page, then turns it, then closes the box', () => {
  const d = openDialogue(['First page of the sign.', 'Second page.'], 240);
  assert.equal(d.pages.length, 2);
  stepDialogue(d, NO_INPUT, 0.25);
  assert.ok(d.shown > 0 && d.shown < 23 && !pageDone(d));
  assert.equal(Math.round(d.shown), Math.round(TYPE_RATE * 0.25));
  stepDialogue(d, { advance: true }, 0.01);
  assert.ok(pageDone(d) && d.page === 0, 'the first press finishes the typing');
  stepDialogue(d, { advance: true }, 0.01);
  assert.equal(d.page, 0, 'a held key counts once');
  stepDialogue(d, NO_INPUT, 0.01);
  stepDialogue(d, { advance: true }, 0.01);
  assert.equal(d.page, 1);
  assert.equal(d.shown, 0);
  stepDialogue(d, NO_INPUT, 5);
  assert.ok(pageDone(d) && !d.closed);
  stepDialogue(d, { advance: true }, 0.01);
  assert.ok(d.closed);
  assert.equal(drawDialogue(createFrame(240, 160), d), null);
});

test('dialogue: a long string is split into pages of at most three lines', () => {
  const d = openDialogue('word '.repeat(80), 240);
  assert.ok(d.pages.length > 1);
  for (const p of d.pages) assert.ok(p.length <= PAGE_LINES);
  assert.throws(() => openDialogue(['word '.repeat(80)], 240), /most is/);
  assert.throws(() => openDialogue([], 240), /at least one page/);
});

const VIEWS: [string, View, Frame][] = [
  ['top-down', drawTopDown, createFrame(240, 160)],
  ['first-person', drawFirstPerson, createFrame(320, 200)],
];
for (const [name, draw, frame] of VIEWS) {
  test(`dialogue: the box overlays the ${name} view and changes only its own rectangle`, () => {
    const state = newGame();
    draw(state, frame);
    const before = createFrame(frame.width, frame.height);
    before.data.set(frame.data);
    const d = openDialogue('The north beacon is dark. Light it to see what the mist hides.', frame.width);
    stepDialogue(d, NO_INPUT, 10);
    const box = drawDialogue(frame, d)!;
    const rect = dialogueRect(frame.width, frame.height);
    assert.deepEqual({ x: box.x, y: box.y, width: box.width, height: box.height }, { ...rect });
    const changed = inked(frame, before)!;
    assert.ok(changed.x0 >= rect.x && changed.x1 < rect.x + rect.width);
    assert.ok(changed.y0 >= rect.y && changed.y1 < rect.y + rect.height);
    assert.ok(rect.y + rect.height <= frame.height);
    // The text is bright against the dark panel inside the box.
    let bright = 0;
    for (let y = rect.y + 2; y < rect.y + rect.height - 2; y++) for (let x = rect.x + 2; x < rect.x + rect.width - 2; x++) if (frame.data[(y * frame.width + x) * 4]! > 220) bright++;
    assert.ok(bright > 100, `${bright} bright pixels of text`);
  });
}
