// P-11: a recording filmed. The animated PNG encoder and decoder (tools/png.mjs) round-trip exactly and write the same bytes
// twice; a film (tools/film.mjs) is the game's own replay drawn as it goes, the same file for the same recording, refused for a
// recording that no longer ends in its digest; `frontier film` writes the film and a strip of stills.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createFrame } from '../src/render/frame.ts';
import { drawTopDown } from '../src/render/topdown.ts';
import { bootFromDisk, gameFile, projectDir, readProject } from './support/project.ts';
import { decodeApng, decodePng, encodeApng, encodePng } from '../tools/png.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { FilmError, filmFiles, filmRecording, stripName, stripOf, writeFilm } from '../tools/film.mjs';
// @ts-expect-error the tools are plain .mjs without types
import { main } from '../tools/frontier.mjs';

const scratch = (): string => mkdtempSync(join(tmpdir(), 'film-'));
const frame = (w: number, h: number, paint: (x: number, y: number) => [number, number, number, number]) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(paint(x, y), (y * w + x) * 4);
  return { width: w, height: h, data };
};

const game = () => {
  const { project, state } = bootFromDisk();
  const { maps, atlases } = readProject();
  return { project, maps, atlases, state };
};
/** Whether two pictures are the same, compared as bytes: a failed comparison of a hundred thousand numbers would take minutes to print. */
const same = (a: { data: Uint8ClampedArray }, b: { data: Uint8ClampedArray }): boolean => Buffer.from(a.data.buffer, a.data.byteOffset, a.data.byteLength).equals(Buffer.from(b.data.buffer, b.data.byteOffset, b.data.byteLength));
const recording = (name = 'walk.json') => JSON.parse(readFileSync(gameFile(`recordings/${name}`), 'utf8'));

test('an animated PNG reads back exactly: every frame whole, each later frame only the box that changed', () => {
  const frames = [
    frame(8, 6, (x, y) => [x * 30, y * 40, 7, 255]),
    frame(8, 6, (x, y) => (x === 3 && y === 2 ? [255, 0, 0, 255] : [x * 30, y * 40, 7, 255])), // one pixel moves
    frame(8, 6, (x, y) => (x === 3 && y === 2 ? [255, 0, 0, 255] : [x * 30, y * 40, 7, 255])), // nothing moves
    frame(8, 6, (x, y) => [255 - x * 30, 9, y * 40, 200]),
  ];
  const apng = encodeApng(frames, { delayMs: 80 });
  const back = decodeApng(apng);
  assert.deepEqual([back.width, back.height, back.plays, back.frames.length], [8, 6, 0, 4]);
  back.frames.forEach((f, i) => {
    assert.ok(same(f, frames[i]!), `frame ${i} is as drawn`);
    assert.equal(f.delayMs, 80);
  });
  // A viewer that cannot animate shows the first frame, as an ordinary PNG.
  assert.ok(same(decodePng(apng), frames[0]!));
  assert.deepEqual(encodeApng(frames, { delayMs: 80 }), apng, 'the same frames, the same bytes');
  assert.ok(encodeApng(frames.slice(0, 2)).length < encodePng(frames[0]!).length * 2, 'a one-pixel change costs far less than a frame');
  assert.deepEqual(decodeApng(encodeApng(frames, { plays: 3 })).plays, 3);
});

test('the encoder refuses what it cannot write, and the decoder what it did not write', () => {
  assert.throws(() => encodeApng([]), /at least one frame/);
  assert.throws(() => encodeApng([frame(2, 2, () => [0, 0, 0, 255]), frame(3, 2, () => [0, 0, 0, 255])]), /same size/);
  assert.throws(() => encodeApng([frame(2, 2, () => [0, 0, 0, 255])], { delayMs: 0 }), /milliseconds/);
  assert.throws(() => decodeApng(encodePng(frame(2, 2, () => [0, 0, 0, 255]))), /not an animated PNG/);
  assert.throws(() => decodeApng(Buffer.from('not a png at all')), /not a PNG/);
});

test('a film is the replay drawn as it goes: the first frame is the game before a step, and the picture changes as the player explores', () => {
  const g = game();
  const film = filmRecording(g, recording(), { from: 0, to: 480, every: 60 });
  assert.equal(film.matches, true, 'the whole recording still ends in its digest');
  assert.deepEqual(film.at, [0, 60, 120, 180, 240, 300, 360, 420, 480]);
  const first = createFrame(240, 160);
  drawTopDown(g.state, first);
  assert.ok(same(film.frames[0]!, first), 'frame 0 is what render draws of the booted game');
  assert.ok(!same(film.frames.at(-1)!, film.frames[0]!), 'the picture moves');
  assert.equal(film.total, 552);
});

test('the same recording gives the same file twice, and the file reads back as the frames drawn', () => {
  const opts = { from: 0, to: 480, every: 80, size: [120, 80] as [number, number] };
  const a = filmFiles(filmRecording(game(), recording(), opts), { stills: 4 });
  const b = filmFiles(filmRecording(game(), recording(), opts), { stills: 4 });
  assert.deepEqual(a.film, b.film);
  assert.deepEqual(a.strip, b.strip);
  const film = filmRecording(game(), recording(), opts);
  const back = decodeApng(a.film);
  assert.equal(back.frames.length, film.frames.length);
  back.frames.forEach((f, i) => assert.ok(same(f, film.frames[i]!), `frame ${i}`));
  assert.equal(back.width, 120);
  assert.equal(back.frames[0]!.delayMs, 100, 'ten frames a second');
});

test('a strip of stills: evenly spaced, side by side, the first and last of the film at its ends', () => {
  const film = filmRecording(game(), recording(), { from: 0, to: 300, every: 30, size: [60, 40] });
  const png = stripOf(film.frames, 4);
  const strip = decodePng(png);
  assert.equal(strip.width, 4 * 60 + 3 * 2);
  assert.equal(strip.height, 40);
  const still = (i: number) => {
    const data = new Uint8ClampedArray(60 * 40 * 4);
    for (let y = 0; y < 40; y++) data.set(strip.data.subarray((y * strip.width + i * 62) * 4, (y * strip.width + i * 62 + 60) * 4), y * 60 * 4);
    return { data };
  };
  assert.ok(same(still(0), film.frames[0]!));
  assert.ok(same(still(3), film.frames.at(-1)!));
  assert.equal(decodePng(stripOf(film.frames, 99)).width, film.frames.length * 62 - 2, 'no more stills than frames');
  assert.equal(stripName('a/b/film.png'), 'a/b/film-strip.png');
  assert.equal(stripName('film'), 'film-strip.png');
});

test('--from, --to and --every choose the frames, and --view draws a view of its own without changing the game', () => {
  const g = game();
  const some = filmRecording(g, recording(), { from: 100, to: 400, every: 100 });
  assert.deepEqual(some.at, [100, 200, 300, 400]);
  const chase = filmRecording(g, recording(), { view: 'firstperson', from: 0, to: 300, every: 150 });
  assert.deepEqual([chase.frames[0]!.width, chase.frames[0]!.height], [160, 100]);
  assert.equal(chase.digest, some.digest, 'drawing another view does not change what is replayed');
  assert.equal(chase.matches, true);
  const auto = filmRecording(g, recording('playthrough.json'), { size: [32, 20] });
  assert.ok(auto.frames.length <= 122 && auto.frames.length >= 100, `a long recording is taken at most 120 times: ${auto.frames.length}`);
  assert.ok(auto.every > 6);
  const short = filmRecording(g, recording(), {});
  assert.equal(short.every, 6, 'a short recording is taken in real time: a frame every six steps');
});

test('a film of a recording that no longer replays to its digest is refused, and writes nothing', () => {
  const dir = scratch();
  try {
    const bad = { ...recording(), digest: '0000000000000000' };
    assert.throws(() => writeFilm(game(), bad, join(dir, 'x.png'), { to: 60 }), /does not replay to its stored digest/);
    assert.equal(existsSync(join(dir, 'x.png')), false);
    assert.throws(() => filmRecording(game(), { ...recording(), project: 'other' }), /not 'starter'/);
    assert.throws(() => filmRecording(game(), recording(), { from: 50, to: 10 }), /steps of the recording/);
    assert.throws(() => filmRecording(game(), recording(), { to: 99_999_999 }), /steps of the recording/);
    assert.throws(() => filmRecording(game(), recording(), { view: 'sideways' }), /--view/);
    assert.throws(() => filmRecording(game(), recording(), { every: 0 }), /whole number of steps/);
    assert.throws(() => filmRecording(game(), { format: 3 }), FilmError);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a recording made when there were two views (format 1) can be filmed too', () => {
  assert.equal(recording().format, 1);
  const film = filmRecording(game(), recording(), { every: 12 });
  assert.equal(film.matches, true);
  assert.ok(film.frames.length > 10);
});

test('frontier film writes the film and the strip, says what it wrote, and refuses a bad option or recording', async () => {
  const dir = scratch();
  try {
    const out = join(dir, 'deep', 'walk.png');
    const lines: string[] = [];
    assert.equal(await main(['film', 'starter', 'walk', '--out', out, '--stills', '3', '--every', '24'], (l: string) => lines.push(l)), 0);
    assert.match(lines[0]!, /^wrote .*walk\.png \(\d+ frames of 240x160, steps 0 to 552 of 552, one frame every 24, \d+ bytes\) and .*walk-strip\.png$/);
    assert.ok(statSync(out).size > 1000);
    assert.equal(decodeApng(readFileSync(out)).width, 240);
    assert.equal(decodePng(readFileSync(join(dir, 'deep', 'walk-strip.png'))).width, 3 * 240 + 2 * 2);
    const first = readFileSync(out);
    assert.equal(await main(['film', projectDir(), 'walk.json', '--out', out, '--stills', '3', '--every', '24'], () => undefined), 0);
    assert.deepEqual(readFileSync(out), first, 'the same recording, the same bytes: a game named by folder, a recording with its extension');

    const json: string[] = [];
    assert.equal(await main(['film', 'starter', 'walk', '--json', '--out', join(dir, 'j.png'), '--stills', '0', '--from', '12', '--to', '120', '--size', '60x40'], (l: string) => json.push(l)), 0);
    const result = JSON.parse(json[0]!);
    assert.equal(result.command, 'film');
    assert.deepEqual([result.frames, result.width, result.height, result.from, result.to, result.strip], [19, 60, 40, 12, 120, null]);
    assert.equal(existsSync(join(dir, 'j-strip.png')), false, '--stills 0 writes no strip');

    assert.equal(await main(['film', 'starter', 'walk', '--out', join(dir, 'x.png'), '--size', 'big'], () => undefined), 1);
    assert.equal(await main(['film', 'starter', 'walk', '--out', join(dir, 'x.png'), '--view', 'sideways'], () => undefined), 1);
    assert.equal(await main(['film', 'starter', 'no-such-recording', '--out', join(dir, 'x.png')], () => undefined), 1);
    assert.equal(await main(['film', 'starter', 'walk', '--stills', '-1', '--out', join(dir, 'x.png')], () => undefined), 1);
    assert.equal(existsSync(join(dir, 'x.png')), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
