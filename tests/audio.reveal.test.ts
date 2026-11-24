import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ALL_VOICES, CUE_REACH, CUTOFF_FOG, CUTOFF_OPEN, RAMP_SECONDS, STAGE_VOICES, soundFor } from '../src/audio/reveal.ts';
import { SHIMMER, TUNES } from '../src/audio/score.ts';
import { DEFAULT_TUNING, REVEAL_STAGES, checkTuning, type RevealTuning } from '../src/reveal/reveal.ts';

const grid = Array.from({ length: 2001 }, (_, i) => i / 2000);

const tunings = (): RevealTuning[] => {
  const t = DEFAULT_TUNING;
  const list: RevealTuning[] = [t];
  const shifts = [-0.1, -0.05, 0.05, 0.1];
  for (const k of ['sketch', 'mono', 'spectrum', 'metallic'] as const) {
    for (const d of shifts) list.push({ ...t, stages: { ...t.stages, [k]: t.stages[k] + d } });
  }
  for (const d of shifts) list.push({ ...t, metallic: { from: t.metallic.from + d, to: 1 }, stages: { ...t.stages, metallic: t.stages.metallic + d } });
  return list;
};

test('sound never falls as exploration rises, for the default tuning and every accepted variant', () => {
  const accepted = tunings().filter(t => checkTuning(t).length === 0);
  assert.ok(accepted.length >= 5, `enough accepted tunings to mean something (${accepted.length})`);
  for (const t of accepted) {
    let prev = soundFor(0, t);
    for (const e of grid) {
      const s = soundFor(e, t);
      assert.ok(s.cutoff >= prev.cutoff, `cutoff falls at ${e}`);
      assert.ok(s.cueCutoff >= prev.cueCutoff, `cue cutoff falls at ${e}`);
      assert.ok(s.voices >= prev.voices, `voices fall at ${e}`);
      assert.ok(s.shimmer >= prev.shimmer, `shimmer falls at ${e}`);
      prev = s;
    }
  }
});

test('the ends: muffled and thin in fog, open, full and shimmering when mastered', () => {
  const lo = soundFor(0);
  assert.deepEqual(lo, { cutoff: CUTOFF_FOG, cueCutoff: Math.min(CUTOFF_OPEN, CUTOFF_FOG * CUE_REACH), voices: 1, shimmer: 0 });
  const hi = soundFor(1);
  assert.deepEqual(hi, { cutoff: CUTOFF_OPEN, cueCutoff: CUTOFF_OPEN, voices: ALL_VOICES, shimmer: 1 });
  assert.equal(soundFor(DEFAULT_TUNING.stages.mono).cutoff, CUTOFF_OPEN, 'fully open by the Mono start');
  assert.ok(soundFor(DEFAULT_TUNING.stages.mono - 0.05).cutoff < CUTOFF_OPEN);
  assert.equal(soundFor(DEFAULT_TUNING.stages.metallic - 1e-6).shimmer, 0, 'no shimmer before Metallic');
  assert.equal(soundFor(-3).voices, 1);
  assert.equal(soundFor(7).voices, ALL_VOICES);
  for (const s of REVEAL_STAGES) assert.equal(soundFor(s.from).voices, STAGE_VOICES[s.name], s.name);
});

test('every tune fits inside the voice count and the shimmer is a quiet tune of its own', () => {
  for (const t of TUNES) assert.ok(t.voices.length <= ALL_VOICES, t.name);
  assert.ok(SHIMMER.voices.every(v => v.volume <= 0.15));
  assert.ok(!TUNES.includes(SHIMMER));
});

test('docs/REVEAL.md Sound table matches the constants', () => {
  const doc = readFileSync(new URL('../docs/REVEAL.md', import.meta.url), 'utf8');
  const section = doc.slice(doc.indexOf('## Sound'));
  for (const text of [`${CUTOFF_FOG} Hz`, `${CUTOFF_OPEN} Hz`, `times ${CUE_REACH}`, `\`ALL_VOICES\`, ${ALL_VOICES}`, `(${RAMP_SECONDS} s)`, '`CUTOFF_FOG`', '`CUTOFF_OPEN`', '`CUE_REACH`', '`RAMP_SECONDS`']) {
    assert.ok(section.includes(text), `the Sound section names ${text}`);
  }
  const voices = Object.values(STAGE_VOICES);
  assert.ok(section.includes(`1 in Unseen, 2 in Sketch, 3 in Mono, all (\`ALL_VOICES\`, ${ALL_VOICES}) from Spectrum`));
  assert.deepEqual(voices, [1, 2, 3, ALL_VOICES, ALL_VOICES]);
});
