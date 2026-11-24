import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { measure, renderCue } from '../src/audio/check.ts';
import { createAudioEngine, type AudioContextLike, type FilterLike, type GainLike, type OscillatorLike } from '../src/audio/engine.ts';
import { installAudio, readSound } from '../src/audio/hookup.ts';
import { createRateLimiter, cueForEvent } from '../src/audio/mapping.ts';
import { CUES, CUE_NAMES, TUNES, cueByName, expandCue, expandTune, expandTunePass, noteFrequency, tuneForRegion, worstOverlap, type Tune } from '../src/audio/score.ts';
import { ALL_VOICES, CUTOFF_FOG, CUTOFF_OPEN, RAMP_SECONDS, soundFor } from '../src/audio/reveal.ts';
import { DEFAULT_TUNING, REVEAL_STAGES } from '../src/reveal/reveal.ts';
import { createEventBus } from '../src/sim/events.ts';
import type { SimEvent } from '../src/sim/state.ts';

interface Call { readonly node: string; readonly op: string; readonly args: readonly unknown[] }

/** A context that records every call instead of making sound. */
function fakeContext() {
  const calls: Call[] = [];
  const oscillators: Array<{ type: string; freq: number; start: number; stop: number }> = [];
  const sources: Array<{ start: number; stop: number }> = [];
  const gainValues: number[] = [];
  const masterValues: number[] = [];
  let id = 0;
  const makeParam = (node: string, name: string, sink?: number[]) => ({
    value: 0,
    setValueAtTime(v: number, t: number) { sink?.push(v); gainValues.push(...(name === 'gain' ? [v] : [])); calls.push({ node, op: `${name}.set`, args: [v, t] }); },
    linearRampToValueAtTime(v: number, t: number) { sink?.push(v); gainValues.push(...(name === 'gain' ? [v] : [])); calls.push({ node, op: `${name}.ramp`, args: [v, t] }); },
  });
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: 'suspended',
    destination: { name: 'destination' },
    resumed: 0,
    resume() { this.resumed++; this.state = 'running'; },
    createOscillator(): OscillatorLike {
      const node = `osc${id++}`;
      const rec = { type: '', freq: 0, start: -1, stop: -1 };
      oscillators.push(rec);
      const frequency = makeParam(node, 'freq');
      return {
        set type(v: string) { rec.type = v; }, get type() { return rec.type; },
        frequency: { get value() { return rec.freq; }, set value(v: number) { rec.freq = v; }, setValueAtTime: frequency.setValueAtTime, linearRampToValueAtTime: frequency.linearRampToValueAtTime },
        connect() { calls.push({ node, op: 'connect', args: [] }); },
        start(t: number) { rec.start = t; }, stop(t: number) { rec.stop = t; },
      };
    },
    createBiquadFilter(): FilterLike {
      const node = `filter${id++}`;
      calls.push({ node, op: 'createFilter', args: [] });
      const rec = { type: '' };
      return { set type(v: string) { rec.type = v; }, get type() { return rec.type; }, frequency: makeParam(node, 'cutoff'), connect() { calls.push({ node, op: 'connect', args: [] }); } };
    },
    createGain(): GainLike {
      const node = `gain${id++}`;
      const sink = calls.filter(c => c.op === 'createGain').length === 0 ? masterValues : undefined;
      calls.push({ node, op: 'createGain', args: [] });
      return { gain: makeParam(node, 'gain', sink), connect() { calls.push({ node, op: 'connect', args: [] }); } };
    },
    createBuffer(_c: number, length: number) { const data = new Float32Array(length); return { getChannelData: () => data }; },
    createBufferSource() {
      const rec = { start: -1, stop: -1 };
      sources.push(rec);
      return { buffer: null, loop: false, connect() {}, start(t: number) { rec.start = t; }, stop(t: number) { rec.stop = t; } };
    },
  };
  return { ctx: ctx as unknown as AudioContextLike & { currentTime: number; resumed: number }, oscillators, sources, gainValues, masterValues, calls };
}

test('note names and hertz both give frequencies', () => {
  assert.equal(noteFrequency('A4'), 440);
  assert.ok(Math.abs(noteFrequency('C4') - 261.6256) < 0.001);
  assert.equal(noteFrequency('Bb3'), noteFrequency('A#3'));
  assert.equal(noteFrequency(300), 300);
  assert.throws(() => noteFrequency('H2'), /not a note name/);
  assert.throws(() => noteFrequency(-3), /positive/);
});

test('a cue expands into a time-sorted flat list whose length includes the release', () => {
  for (const name of CUE_NAMES) {
    const { events, length } = expandCue(cueByName(name));
    assert.ok(events.length > 0, name);
    assert.deepEqual([...events].sort((a, b) => a.time - b.time).map(e => e.time), events.map(e => e.time), `${name} is sorted`);
    const end = Math.max(...events.map(e => e.time + e.duration + e.release));
    assert.equal(length, end, name);
    assert.ok(length > 0.03 && length < 1.5, `${name} is short (${length}s)`);
    for (const e of events) assert.ok(e.peak > 0 && e.peak <= 1 && e.sustain <= 1, name);
  }
  assert.throws(() => cueByName('nope'), /no sound cue named 'nope'/);
});

test('the stage cues rise: later stages are higher and longer', () => {
  const stages = REVEAL_STAGES.filter(s => s.name !== 'unseen').map(s => expandCue(cueByName(`stage-${s.name}`)));
  for (let i = 1; i < stages.length; i++) {
    assert.ok(Math.max(...stages[i]!.events.map(e => e.freq)) > Math.max(...stages[i - 1]!.events.map(e => e.freq)), `stage ${i} reaches higher`);
    assert.ok(stages[i]!.events.length > stages[i - 1]!.events.length - 1, `stage ${i} has at least as many notes`);
    assert.ok(stages[i]!.length >= stages[i - 1]!.length, `stage ${i} is no shorter`);
  }
});

test('every tune is valid, loops, and has voices added one at a time', () => {
  assert.ok(TUNES.length >= 3);
  assert.equal(new Set(TUNES.map(t => t.name)).size, TUNES.length);
  for (const tune of TUNES) {
    const spb = 60 / tune.tempo;
    const first = expandTunePass(tune, 0);
    const again = expandTunePass(tune, 1);
    assert.equal(first.span, tune.beats * spb, `${tune.name} first pass spans every beat`);
    assert.equal(again.span, (tune.beats - tune.loopStart) * spb, `${tune.name} later passes start at the loop point`);
    assert.ok(first.events.length >= again.events.length);
    assert.equal(expandTunePass(tune, 2).events.length, again.events.length);
    assert.ok(tune.voices.length >= 3, `${tune.name} has voices to add one by one`);
    let previous = 0;
    for (let n = 1; n <= tune.voices.length; n++) {
      const count = expandTunePass(tune, 0, n).events.length;
      assert.ok(count > previous, `${tune.name}: voice ${n} adds notes`);
      previous = count;
      assert.ok(expandTunePass(tune, 0, n).events.every(e => e.voice < n));
    }
    assert.equal(expandTunePass(tune, 0, 0).events.length, 0);
    assert.ok(first.span > 5 && first.span < 40, `${tune.name} is a few bars (${first.span}s)`);
  }
});

test('an intro plays once; the loop point is where passes after the first begin', () => {
  const tune: Tune = {
    name: 'probe', tempo: 120, beats: 8, loopStart: 4,
    voices: [{ name: 'v', wave: 'square', volume: 0.5, envelope: { attack: 0.01, decay: 0.01, sustain: 0.5, release: 0.01 }, notes: [{ at: 0, length: 1, pitch: 'C4' }, { at: 4, length: 1, pitch: 'E4' }, { at: 6, length: 2, pitch: 'G4' }] }],
  };
  assert.deepEqual(expandTunePass(tune, 0).events.map(e => e.time), [0, 2, 3]);
  assert.deepEqual(expandTunePass(tune, 1).events.map(e => e.time), [0, 1]);
  const flat = expandTune(tune, 3);
  assert.deepEqual(flat.events.map(e => e.time), [0, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(flat.events.map(e => Math.round(e.freq)), [262, 330, 392, 330, 392, 330, 392]);
  const crossing = { ...tune, voices: [{ ...tune.voices[0]!, notes: [{ at: 3, length: 2, pitch: 'C4' }] }] };
  assert.throws(() => expandTunePass(crossing, 0), /crosses the loop point/);
  assert.throws(() => expandTunePass({ ...tune, loopStart: 8 }, 0), /loop point/);
  assert.throws(() => expandTunePass({ ...tune, voices: [{ ...tune.voices[0]!, notes: [{ at: 7, length: 2, pitch: 'C4' }] }] }, 0), /runs past the end/);
  assert.throws(() => expandTunePass({ ...tune, voices: [{ ...tune.voices[0]!, volume: 1.5 }] }, 0), /volume/);
});

test('nothing in the score can be louder than 1, even all at once', () => {
  for (const name of CUE_NAMES) assert.ok(worstOverlap(expandCue(cueByName(name)).events) * 0.8 <= 1, name);
  for (const tune of TUNES) assert.ok(worstOverlap(expandTune(tune, 2).events) * 0.5 <= 1, tune.name);
});

test('regions take tunes in turn', () => {
  assert.equal(tuneForRegion(0), TUNES[0]);
  assert.equal(tuneForRegion(1), TUNES[1]);
  assert.equal(tuneForRegion(TUNES.length), TUNES[0]);
  assert.throws(() => tuneForRegion(-1), /whole number/);
});

test('the engine plays a cue as one oscillator per note, at the right times, on a gain each', () => {
  const { ctx, oscillators, gainValues } = fakeContext();
  const engine = createAudioEngine(ctx);
  ctx.currentTime = 5;
  assert.equal(engine.cue('beacon-lit'), true);
  const expected = expandCue(CUES['beacon-lit']!).events;
  assert.equal(oscillators.length, expected.length);
  oscillators.forEach((o, i) => {
    assert.ok(Math.abs(o.start - (5 + 0.02 + expected[i]!.time)) < 1e-9, `note ${i} starts on time`);
    assert.ok(o.stop > o.start);
    assert.ok(Math.abs(o.freq - expected[i]!.freq) < 1e-9);
  });
  assert.ok(gainValues.length > 0 && gainValues.every(v => v >= 0 && v <= 1), 'no gain above 1');
  assert.deepEqual([...new Set(oscillators.map(o => o.type))].sort(), ['sawtooth', 'square', 'triangle'].filter(t => oscillators.some(o => o.type === t)));
});

test('noise voices use a looped buffer, saws are named sawtooth', () => {
  const { ctx, oscillators, sources } = fakeContext();
  const engine = createAudioEngine(ctx);
  engine.enterRegion(2);
  assert.ok(sources.length > 0, 'the drums are noise');
  assert.ok(oscillators.some(o => o.type === 'sawtooth'));
  assert.ok(sources.every(s => s.start >= 0 && s.stop > s.start));
});

test('mute gives silence: the master is 0, no new sound is made, and unmuting brings the music back', () => {
  const { ctx, oscillators, masterValues } = fakeContext();
  const engine = createAudioEngine(ctx);
  engine.enterRegion(0);
  const playing = oscillators.length;
  assert.ok(playing > 0);
  engine.setMuted(true);
  assert.equal(masterValues.at(-1), 0);
  assert.equal(engine.cue('view-switch'), false);
  ctx.currentTime = 30;
  engine.update();
  engine.enterRegion(1);
  assert.equal(oscillators.length, playing, 'no oscillator is created while muted');
  engine.setMuted(false);
  assert.equal(masterValues.at(-1), 1);
  assert.ok(oscillators.length > playing, 'music resumes for the current region');
});

test('volume sets the master and must be 0 to 1', () => {
  const { ctx, masterValues } = fakeContext();
  const engine = createAudioEngine(ctx);
  engine.setVolume(0.25);
  assert.equal(masterValues.at(-1), 0.25);
  assert.throws(() => engine.setVolume(1.2), /0 to 1/);
  assert.ok(masterValues.every(v => v >= 0 && v <= 1));
});

test('music loops: update schedules passes as the clock advances, from the loop point after the first', () => {
  const { ctx, oscillators: osc, sources } = fakeContext();
  const oscillators = { get length() { return osc.length + sources.length; } };
  const engine = createAudioEngine(ctx, { lookahead: 1 });
  engine.enterRegion(2);
  const tune = tuneForRegion(2);
  const first = expandTunePass(tune, 0).events.length;
  assert.equal(oscillators.length, first, 'only the first pass is scheduled at the start');
  ctx.currentTime = expandTunePass(tune, 0).span - 0.5;
  engine.update();
  assert.equal(oscillators.length, first + expandTunePass(tune, 1).events.length, 'the second pass, with the intro left out');
  const count = oscillators.length;
  engine.update();
  assert.equal(oscillators.length, count, 'nothing is scheduled twice');
});

test('entering another region cross-fades; entering one with the same tune does nothing', () => {
  const { ctx, oscillators, calls } = fakeContext();
  const engine = createAudioEngine(ctx, { fade: 2 });
  engine.enterRegion(0);
  const before = oscillators.length;
  engine.enterRegion(0 + TUNES.length);
  assert.equal(oscillators.length, before, 'same tune keeps playing');
  ctx.currentTime = 10;
  engine.enterRegion(1);
  assert.ok(oscillators.length > before);
  const ramps = calls.filter(c => c.op === 'gain.ramp' && c.args[1] === 12);
  assert.equal(ramps.length, 2, 'the old bus ramps to 0 and the new one up, both over the fade');
  assert.deepEqual(ramps.map(r => r.args[0]).sort(), [0, 0.5]);
});

test('setMusicVoices limits the voices of passes scheduled afterwards', () => {
  const a = fakeContext();
  const one = createAudioEngine(a.ctx);
  one.setMusicVoices(1);
  one.enterRegion(0);
  const b = fakeContext();
  const all = createAudioEngine(b.ctx);
  all.enterRegion(0);
  assert.equal(a.oscillators.length, expandTunePass(TUNES[0]!, 0, 1).events.length);
  assert.ok(a.oscillators.length < b.oscillators.length);
});

test('unlock resumes a suspended context once', () => {
  const { ctx } = fakeContext();
  const engine = createAudioEngine(ctx);
  engine.unlock();
  engine.unlock();
  assert.equal(ctx.resumed, 1);
});

test('stage cues are rate limited so walking does not fire one per tile', () => {
  const limiter = createRateLimiter();
  assert.equal(limiter.allow('stage-sketch', 0), true);
  assert.equal(limiter.allow('stage-mono', 0.1), false, 'a different stage cue is the same family');
  assert.equal(limiter.allow('stage-sketch', 0.3), false);
  assert.equal(limiter.allow('stage-sketch', 0.36), true);
  assert.equal(limiter.allow('beacon-lit', 0.36), true, 'other cues are not held by stage cues');

  const { ctx, oscillators } = fakeContext();
  const engine = createAudioEngine(ctx);
  const event: SimEvent = { type: 'stage-reached', x: 1, y: 1, stage: 'sketch' };
  let sounded = 0;
  for (let i = 0; i < 100; i++) {
    ctx.currentTime = i * 0.01;
    const before = oscillators.length;
    engine.handle(event);
    if (oscillators.length > before) sounded++;
  }
  assert.ok(sounded >= 2 && sounded <= 3, `one second of stage events sounded ${sounded} times`);
});

test('every cue the event mapping can name exists, and every event type is accounted for', () => {
  const events: SimEvent[] = [
    { type: 'view-changed', view: 'topdown' },
    { type: 'view-changed', view: 'firstperson' },
    { type: 'beacon-lit', x: 0, y: 0, region: 0 },
    { type: 'tile-entered', x: 0, y: 0 },
    { type: 'region-entered', region: 1, from: 0 },
    ...REVEAL_STAGES.map(s => ({ type: 'stage-reached', x: 0, y: 0, stage: s.name }) as SimEvent),
  ];
  const named = new Set<string>();
  for (const e of events) {
    const cue = cueForEvent(e);
    if (cue !== null) {
      cueByName(cue);
      named.add(cue);
    }
  }
  assert.equal(cueForEvent({ type: 'tile-entered', x: 0, y: 0 }), null);
  assert.equal(cueForEvent({ type: 'stage-reached', x: 0, y: 0, stage: 'unseen' }), null);
  for (const required of ['view-switch', 'beacon-lit', 'region-enter', 'stage-sketch', 'stage-mono', 'stage-spectrum', 'stage-metallic']) assert.ok(named.has(required), required);
  assert.ok(CUE_NAMES.includes('dialogue-tick'));
});

test('the engine reacts only to bus events: cues, region music, nothing for steps', () => {
  const { ctx, oscillators } = fakeContext();
  const engine = createAudioEngine(ctx);
  const bus = createEventBus();
  const stop = engine.subscribe(bus);
  bus.drain([{ type: 'tile-entered', x: 1, y: 1 }]);
  assert.equal(oscillators.length, 0, 'walking alone is silent');
  bus.drain([{ type: 'view-changed', view: 'firstperson' }]);
  const afterView = oscillators.length;
  assert.equal(afterView, expandCue(CUES['view-switch']!).events.length);
  bus.drain([{ type: 'region-entered', region: 1, from: 0 }]);
  assert.ok(oscillators.length > afterView + expandCue(CUES['region-enter']!).events.length - 1, 'the cue and the new music');
  stop();
  const n = oscillators.length;
  bus.drain([{ type: 'view-changed', view: 'topdown' }]);
  assert.equal(oscillators.length, n, 'unsubscribed');
});

test('measure and renderCue report level and length from samples', async () => {
  const samples = new Float32Array(1000);
  samples[10] = 0.5;
  samples[499] = -0.25;
  const m = measure(samples, 1000);
  assert.equal(m.peak, 0.5);
  assert.equal(m.seconds, 0.5);
  assert.ok(m.rms > 0 && m.rms < 0.5);
  assert.deepEqual(measure(new Float32Array(10), 10), { peak: 0, rms: 0, seconds: 0 });

  const { ctx } = fakeContext();
  const offline = Object.assign(ctx, {
    async startRendering() {
      const data = new Float32Array(Math.ceil(0.6 * 8000));
      data[3000] = 0.7;
      return { length: data.length, sampleRate: 8000, getChannelData: () => data };
    },
  });
  const r = await renderCue('view-switch', () => offline as never);
  assert.equal(r.cue, 'view-switch');
  assert.equal(r.peak, Math.fround(0.7));
  assert.equal(r.seconds, 3001 / 8000);
  assert.equal(r.scored, expandCue(CUES['view-switch']!).length);
  await assert.rejects(renderCue('nope', () => offline as never), /no sound cue/);
});

test('the page hook-up makes the engine on the first input only, then follows settings', () => {
  const { ctx, oscillators } = fakeContext();
  const bus = createEventBus();
  const handlers = new Map<string, () => void>();
  let created = 0;
  let timers = 0;
  const changes: Array<() => void> = [];
  let sound: unknown = { volume: 0.5, muted: false };
  const hook = installAudio({
    bus,
    settings: { get: () => sound, onChange: l => changes.push(l) },
    region: () => 1,
    listen: (type, h) => handlers.set(type, h),
    createContext: () => { created++; return ctx; },
    createOffline: () => { throw new Error('not used'); },
    every: () => { timers++; },
  });
  assert.equal(hook.engine(), null);
  assert.equal(created, 0, 'nothing is made before an input');
  handlers.get('keydown')!();
  handlers.get('pointerdown')!();
  assert.equal(created, 1);
  assert.equal(timers, 1);
  assert.equal(ctx.resumed, 1, 'the first input unlocks audio');
  assert.ok(oscillators.length > 0, 'the music of the current region starts');
  bus.drain([{ type: 'beacon-lit', x: 0, y: 0, region: 1 }]);
  const n = oscillators.length;
  sound = { volume: 0.5, muted: true };
  changes.forEach(l => l());
  bus.drain([{ type: 'beacon-lit', x: 0, y: 0, region: 1 }]);
  assert.equal(oscillators.length, n, 'muted in the settings means silent');
  assert.deepEqual(readSound({}), { volume: 1, muted: false });
  assert.throws(() => readSound({ volume: 3 }), /volume setting/);
  assert.throws(() => readSound({ muted: 'yes' }), /mute setting/);
});

test('score, mapping and engine name no browser global', () => {
  for (const file of ['score', 'mapping', 'engine', 'check', 'reveal']) {
    const code = readFileSync(new URL(`../src/audio/${file}.ts`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    assert.doesNotMatch(code, /\b(document|window|navigator|AudioContext|OfflineAudioContext|setInterval|setTimeout|Math\.random)\b/, file);
  }
});

test('following the reveal ramps the filters and the shimmer, never jumps, never schedules in the past', () => {
  const { ctx, oscillators, calls } = fakeContext();
  const engine = createAudioEngine(ctx);
  engine.unlock();
  engine.enterRegion(0);
  const fogNow = soundFor(0);
  ctx.currentTime = 2;
  engine.follow(fogNow);
  const cutoffs = () => calls.filter(c => c.op.startsWith('cutoff.'));
  const afterFog = cutoffs().filter(c => c.op === 'cutoff.ramp').map(c => c.args[0]);
  assert.ok(afterFog.includes(CUTOFF_FOG), 'the music filter ramps to the fog cutoff');
  for (const c of cutoffs().filter(c => c.op === 'cutoff.ramp')) assert.ok((c.args[1] as number) >= 2 + RAMP_SECONDS - 1e-9, 'every cutoff change ramps over the ramp time');
  assert.deepEqual(engine.soundState(), { cutoff: CUTOFF_FOG, cueCutoff: fogNow.cueCutoff, voices: 1, shimmer: 0 });

  // Halfway through the ramp a new target starts from the halfway value, not from the old target.
  ctx.currentTime = 2 + RAMP_SECONDS / 2;
  engine.follow(soundFor(1));
  const starts = calls.filter(c => c.op === 'cutoff.set').map(c => c.args[0] as number);
  const halfway = starts.at(-2)!;
  assert.ok(halfway > CUTOFF_FOG && halfway < CUTOFF_OPEN, `the ramp restarts from where it stands (${halfway})`);
  assert.equal(engine.soundState().voices, ALL_VOICES);
  assert.equal(engine.soundState().shimmer, 1);

  // The shimmer sounds from the next update on, and nothing is scheduled before the clock.
  const before = oscillators.length;
  ctx.currentTime = 10;
  engine.update();
  assert.ok(oscillators.length > before, 'shimmer notes are scheduled');
  for (const o of oscillators.slice(before)) assert.ok(o.start >= 10, `a note starts at ${o.start}, not in the past`);
  const shimmerGain = calls.filter(c => c.op === 'gain.ramp' && c.args[0] === 0.6);
  assert.ok(shimmerGain.length > 0, 'the shimmer bus ramps up to its level');
});

test('follow uses voices from the next pass and rejects nonsense', () => {
  const { ctx } = fakeContext();
  const engine = createAudioEngine(ctx);
  assert.throws(() => engine.follow({ cutoff: 100, cueCutoff: 100, voices: -1, shimmer: 0 }), /voice count/);
  engine.enterRegion(0);
  engine.follow(soundFor(0));
  assert.equal(engine.soundState().voices, 1);
});

test('muted or silent: following the reveal makes no sound', () => {
  const { ctx, oscillators, masterValues } = fakeContext();
  const engine = createAudioEngine(ctx);
  engine.enterRegion(0);
  engine.setMuted(true);
  const n = oscillators.length;
  ctx.currentTime = 5;
  engine.follow(soundFor(1));
  engine.update();
  assert.equal(oscillators.length, n, 'no shimmer and no music while muted');
  assert.equal(masterValues.at(-1), 0, 'the master is at zero');
  engine.setMuted(false);
  engine.setVolume(0);
  assert.equal(masterValues.at(-1), 0, 'volume 0 puts the master at zero');
});

test('the hookup drives the engine from the exploration under the player', () => {
  const { ctx } = fakeContext();
  const bus = createEventBus();
  const handlers = new Map<string, () => void>();
  let e = 0;
  const ticks: Array<() => void> = [];
  const hook = installAudio({
    bus,
    settings: { get: () => ({ volume: 1, muted: false }), onChange: () => {} },
    region: () => 0,
    reveal: () => ({ exploration: e, tuning: DEFAULT_TUNING }),
    listen: (type, h) => handlers.set(type, h),
    createContext: () => ctx,
    createOffline: () => { throw new Error('not used'); },
    every: fn => void ticks.push(fn),
  });
  assert.equal(hook.state(), null, 'nothing before the first input');
  handlers.get('keydown')!();
  assert.equal(hook.state()!.voices, 1);
  assert.equal(hook.state()!.cutoff, CUTOFF_FOG);
  e = 0.9;
  ctx.currentTime = 1;
  ticks[0]!();
  assert.equal(hook.state()!.voices, ALL_VOICES);
  assert.equal(hook.state()!.cutoff, CUTOFF_OPEN);
  assert.ok(hook.state()!.shimmer > 0);
});

test('arriving on another map sounds the region cue and starts that region\'s music; leaving is silent', () => {
  const { ctx, oscillators } = fakeContext();
  const engine = createAudioEngine(ctx);
  const bus = createEventBus();
  engine.subscribe(bus);
  bus.drain([{ type: 'map-left', map: 'meadow', to: 'hut' }]);
  assert.equal(oscillators.length, 0, 'leaving makes no sound');
  bus.drain([{ type: 'map-entered', map: 'hut', from: 'meadow', x: 7, y: 9, region: 0 }]);
  assert.ok(oscillators.length > expandCue(CUES['region-enter']!).events.length - 1, 'the cue and the music of the new map\'s region');
});
