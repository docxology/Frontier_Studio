// Rendering music to samples and to a WAV file without a Web Audio context (S-20): the notes land where the score puts them, at the
// engine's level, through what the reveal asks of the sound at an exploration value, the same bytes every time.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { measure } from '../src/audio/check.ts';
import { MUSIC_LEVEL } from '../src/audio/engine.ts';
import { decodeWav, encodeWav, renderTunePcm } from '../src/audio/render.ts';
import { soundFor } from '../src/audio/reveal.ts';
import { TUNES, expandTune, type Tune, type Voice } from '../src/audio/score.ts';

const envelope = { attack: 0.01, decay: 0.05, sustain: 1, release: 0.05 };
const voice = (name: string, wave: Voice['wave'], pitch: string, volume = 0.5, beats = 4): Voice => ({ name, wave, volume, envelope, notes: [{ at: 0, length: beats, ...(wave === 'noise' ? {} : { pitch }) }] });
const tune = (voices: Voice[]): Tune => ({ name: 'test', tempo: 60, beats: 4, loopStart: 0, voices });
/** An exploration at which every voice plays and the low-pass is out of the audible way, with no shimmer. */
const OPEN_ONLY = ((): number => {
  for (let e = 0; e <= 1; e += 0.01) {
    const s = soundFor(e);
    if (s.voices >= 8 && s.cutoff >= 11025 && s.shimmer === 0) return e;
  }
  throw new Error('no exploration lets every voice play without the shimmer');
})();

const crossings = (s: Float32Array, from: number, to: number): number => {
  let n = 0;
  for (let i = from + 1; i < to; i++) if (s[i - 1]! <= 0 !== s[i]! <= 0) n++;
  return n;
};

test('a WAV file has its header, its length, and gives back the samples to within a step of 16 bits', () => {
  const samples = Float32Array.from([0, 0.5, -0.5, 1, -1, 2, -2]);
  const bytes = encodeWav(samples, 22050);
  assert.equal(bytes.length, 44 + samples.length * 2);
  assert.equal(String.fromCharCode(...bytes.subarray(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...bytes.subarray(8, 16)), 'WAVEfmt ');
  const back = decodeWav(bytes);
  assert.equal(back.sampleRate, 22050);
  assert.deepEqual([...back.samples].map(v => Math.round(v * 1000) / 1000), [0, 0.5, -0.5, 1, -1, 1, -1], 'full scale is the most a file holds');
  assert.throws(() => decodeWav(bytes.subarray(0, 10)), /not a WAV file made by the studio/);
});

test('a square voice sounds at its pitch: A4 for two seconds crosses zero about 1760 times, at the engine\'s music level', () => {
  const r = renderTunePcm(tune([voice('lead', 'square', 'A4', 0.5)]), { exploration: OPEN_ONLY, passes: 1, sampleRate: 22050 });
  const mid = r.samples.subarray(22050, 22050 * 3);
  const count = crossings(mid, 0, mid.length);
  assert.ok(Math.abs(count - 1760) <= 4, `${count} crossings`);
  assert.ok(Math.abs(r.peak - 0.5 * MUSIC_LEVEL) < 1e-6, `a square wave holds its level: ${r.peak}`);
  assert.equal(r.clipped, 0);
  assert.ok(Math.abs(r.seconds - 4.05) < 1e-9, 'four beats at 60 a minute and the release');
  assert.equal(r.samples.length, Math.ceil(4.05 * 22050) + 1);
});

test('the notes are the score\'s: a render of the first pass has silence before the first note and after the release', () => {
  const late: Tune = { name: 'late', tempo: 120, beats: 8, loopStart: 0, voices: [{ name: 'a', wave: 'triangle', volume: 0.5, envelope, notes: [{ at: 4, length: 2, pitch: 'C4' }] }] };
  const r = renderTunePcm(late, { exploration: OPEN_ONLY, passes: 1 });
  const m = measure(r.samples, r.sampleRate);
  assert.ok(r.samples.subarray(0, Math.floor(1.9 * r.sampleRate)).every(v => v === 0), 'nothing sounds before beat 4');
  assert.ok(m.seconds > 2.0 && m.seconds <= expandTune(late, 1).length + 0.01, `audible to ${m.seconds}`);
});

test('exploration decides the voices and the low-pass: at none, only the first voice, muffled; at the open value, all, bright', () => {
  const bright = tune([voice('a', 'saw', 'A5', 0.3), voice('b', 'square', 'E6', 0.3), voice('c', 'noise', 'C4', 0.2)]);
  const closed = renderTunePcm(bright, { exploration: 0, passes: 1 });
  const first = renderTunePcm(tune([voice('a', 'saw', 'A5', 0.3)]), { exploration: 0, passes: 1 });
  assert.deepEqual([...closed.samples], [...first.samples], 'only the first voice plays where nothing is known');
  assert.equal(closed.sound.voices, 1);
  const open = renderTunePcm(bright, { exploration: OPEN_ONLY, passes: 1 });
  assert.equal(open.sound.voices >= 3, true);
  const rough = (s: Float32Array): number => { let t = 0; for (let i = 1; i < s.length; i++) t += Math.abs(s[i]! - s[i - 1]!); return t / s.length; };
  const alone = renderTunePcm(tune([voice('a', 'saw', 'A5', 0.3)]), { exploration: OPEN_ONLY, passes: 1 });
  assert.ok(rough(closed.samples) < rough(alone.samples) * 0.6, 'the fog takes the brightness out of the same voice');
});

test('the shimmer joins a fully explored place and only that', () => {
  const plain = renderTunePcm(tune([voice('a', 'triangle', 'C4', 0.3)]), { exploration: 1, passes: 1 });
  assert.ok(plain.sound.shimmer > 0);
  const without = renderTunePcm(tune([voice('a', 'triangle', 'C4', 0.3)]), { exploration: OPEN_ONLY, passes: 1 });
  assert.equal(without.sound.shimmer, 0);
  assert.notDeepEqual([...plain.samples], [...without.samples]);
});

test('a render is the same bytes every time, noise included, and a pile of loud voices is reported as clipping', () => {
  const t = TUNES[2]!;
  const a = encodeWav(renderTunePcm(t, { exploration: 0.7 }).samples, 22050);
  const b = encodeWav(renderTunePcm(t, { exploration: 0.7 }).samples, 22050);
  assert.deepEqual(a, b);
  const loud = renderTunePcm(tune(Array.from({ length: 8 }, (_, i) => voice(`v${i}`, 'square', 'C4', 1))), { exploration: OPEN_ONLY, passes: 1 });
  assert.ok(loud.clipped > 0 && loud.peak > 1);
  assert.ok([...decodeWav(encodeWav(loud.samples, 22050)).samples].every(v => Math.abs(v) <= 1));
});

test('the built-in tunes render, audible and finite, longer with more passes', () => {
  for (const t of TUNES) {
    const one = renderTunePcm(t, { exploration: OPEN_ONLY, passes: 1 });
    const two = renderTunePcm(t, { exploration: OPEN_ONLY, passes: 2 });
    assert.ok(measure(one.samples, one.sampleRate).rms > 0.001, `${t.name} is audible`);
    assert.ok(one.samples.every(Number.isFinite));
    assert.ok(two.seconds > one.seconds);
  }
});

test('bad requests are sentences', () => {
  const t = tune([voice('a', 'square', 'C4')]);
  assert.throws(() => renderTunePcm(t, { sampleRate: 100 }), /sample rate is a whole number from 8000 to 96000/);
  assert.throws(() => renderTunePcm(t, { exploration: 2 }), /Exploration is a number from 0 to 1/);
  assert.throws(() => renderTunePcm(t, { passes: 0 }), /passes to render/);
});
