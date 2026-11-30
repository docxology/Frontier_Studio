// Music for a region in the project format (Q-10): the field and its checks, the tune it becomes, the engine playing it on
// entering the region with the cross-fade, the built-in tune when a region has none, and the music following the reveal as
// the built-in score does. Nothing is heard: a context that records every call stands in for the sound card.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEFAULT_ENVELOPE, MUSIC_LIMITS, SCALES, musicProblems, pitchClass, regionMusicProblems, scaleClasses, type RegionMusic } from '../src/core/music.ts';
import { validateMap, type MapFile } from '../src/content/map.ts';
import { validateProject } from '../src/content/project.ts';
import { createAudioEngine, type AudioContextLike, type FilterLike, type GainLike, type OscillatorLike } from '../src/audio/engine.ts';
import { renderTune, type OfflineContextLike } from '../src/audio/check.ts';
import { installAudio } from '../src/audio/hookup.ts';
import { ALL_VOICES, soundFor } from '../src/audio/reveal.ts';
import { TUNES, expandTune, expandTunePass, tuneForRegion, tuneForRegionMusic, tuneFromMusic, worstOverlap, type Tune } from '../src/audio/score.ts';
import { DEFAULT_TUNING } from '../src/reveal/reveal.ts';
import { createEventBus } from '../src/sim/events.ts';
import { generateWorld } from '../src/world/generators/index.ts';
import { bootFromDisk } from './support/project.ts';
import { generatedStarter, gamesRoot, readProject } from './support/project.ts';

/** A context that records the oscillators it is asked for and the gain ramps, instead of making sound. */
function fakeContext() {
  const oscillators: Array<{ type: string; freq: number; start: number }> = [];
  const sources: Array<{ start: number }> = [];
  const ramps: Array<{ node: string; value: number; time: number }> = [];
  const filters: Array<{ type: string; freq: number[] }> = [];
  let id = 0;
  const param = (node: string, sink?: number[]) => ({
    value: 0,
    setValueAtTime(v: number) { sink?.push(v); },
    linearRampToValueAtTime(v: number, t: number) { sink?.push(v); ramps.push({ node, value: v, time: t }); },
  });
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: 'running',
    destination: {},
    resume() {},
    createOscillator(): OscillatorLike {
      const rec = { type: '', freq: 0, start: -1 };
      oscillators.push(rec);
      return { set type(v: string) { rec.type = v; }, get type() { return rec.type; }, frequency: { get value() { return rec.freq; }, set value(v: number) { rec.freq = v; }, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, start(t: number) { rec.start = t; }, stop() {} };
    },
    createBiquadFilter(): FilterLike {
      const rec = { type: '', freq: [] as number[] };
      filters.push(rec);
      return { set type(v: string) { rec.type = v; }, get type() { return rec.type; }, frequency: param(`filter${id++}`, rec.freq), connect() {} };
    },
    createGain(): GainLike {
      return { gain: param(`gain${id++}`), connect() {} };
    },
    createBuffer(_c: number, length: number) { const data = new Float32Array(length); return { getChannelData: () => data }; },
    createBufferSource() {
      const rec = { start: -1 };
      sources.push(rec);
      return { buffer: null, loop: false, connect() {}, start(t: number) { rec.start = t; }, stop() {} };
    },
  };
  return { ctx: ctx as unknown as AudioContextLike & { currentTime: number }, oscillators, sources, ramps, filters };
}

/** A tune of two pitched voices and a noise voice that no built-in tune plays: C4 and E4 held, G4 in the second voice. */
const music = (): RegionMusic => ({
  tempo: 120,
  beats: 8,
  loopStart: 0,
  scale: 'C major',
  voices: [
    { name: 'low', wave: 'triangle', volume: 0.5, sequence: [['C4', 4], ['E4', 4]] },
    { name: 'high', wave: 'square', volume: 0.2, envelope: { attack: 0.01, decay: 0.05, sustain: 0.5, release: 0.05 }, notes: [{ at: 0, length: 2, pitch: 'G4' }, { at: 4, length: 2, pitch: 'G4', volume: 0.5 }] },
    { name: 'tick', wave: 'noise', volume: 0.1, notes: [{ at: 1, length: 0.1 }, { at: 3, length: 0.1 }] },
  ],
});

// ---- The field -------------------------------------------------------------------------------

test('good music has no problems, and a region with none has none to check', () => {
  assert.deepEqual(musicProblems(music(), 'music'), []);
  assert.deepEqual(regionMusicProblems({ name: 'A', hue: 3 }, 'regions[0]'), []);
  assert.deepEqual(regionMusicProblems(null, 'regions[0]'), []);
  assert.deepEqual(musicProblems({ tempo: 90, beats: 4, voices: [{ name: 'v', wave: 'saw', volume: 1, notes: [{ at: 0, length: 1, pitch: 440 }] }] }, 'm'), [], 'no scale, no envelope, a pitch in hertz');
});

test('each thing wrong with music is named by its path, and every problem is reported, never only the first', () => {
  const cases: Array<[string, (m: any) => void, RegExp, string]> = [
    ['a tempo that is not a number', m => { m.tempo = 'fast'; }, /tempo from 30 to 300/, 'x.tempo'],
    ['a tempo below the least', m => { m.tempo = 10; }, /tempo from 30 to 300/, 'x.tempo'],
    ['no beats', m => { delete m.beats; }, /length above 0/, 'x.beats'],
    ['a loop point at the end', m => { m.loopStart = 8; }, /loop point|from 0 up to/, 'x.loopStart'],
    ['a scale that is not one', m => { m.scale = 'C blues'; }, /a scale such as 'C major'/, 'x.scale'],
    ['no voices', m => { m.voices = []; }, /between 1 and 8 voices/, 'x.voices'],
    ['too many voices', m => { m.voices = Array.from({ length: 9 }, (_, i) => ({ name: `v${i}`, wave: 'square', volume: 0.1, notes: [] })); }, /between 1 and 8 voices/, 'x.voices'],
    ['a voice with no name', m => { m.voices[0].name = ''; }, /non-empty name/, 'x.voices[0].name'],
    ['two voices with one name', m => { m.voices[1].name = 'low'; }, /used by two voices/, 'x.voices[1].name'],
    ['a wave that is not one', m => { m.voices[0].wave = 'sine'; }, /one of square, triangle, saw, noise/, 'x.voices[0].wave'],
    ['a volume above 1', m => { m.voices[0].volume = 1.5; }, /volume from 0 to 1/, 'x.voices[0].volume'],
    ['an attack that would click', m => { m.voices[1].envelope.attack = 0; }, /at least 0.002/, 'x.voices[1].envelope.attack'],
    ['a release too short', m => { m.voices[1].envelope.release = 0; }, /at least 0.005/, 'x.voices[1].envelope.release'],
    ['both notes and a sequence', m => { m.voices[0].notes = []; }, /either as a list of notes or as a sequence/, 'x.voices[0]'],
    ['neither notes nor a sequence', m => { delete m.voices[0].sequence; }, /either as a list of notes or as a sequence/, 'x.voices[0]'],
    ['a note past the end', m => { m.voices[1].notes[1].at = 7; }, /runs past the end \(8 beats\)/, 'x.voices[1].notes[1]'],
    ['a sequence past the end', m => { m.voices[0].sequence.push(['G4', 1]); }, /runs past the end/, 'x.voices[0].sequence[2]'],
    ['a note across the loop point', m => { m.loopStart = 1; m.voices[1].notes[0].length = 2; }, /crosses the loop point/, 'x.voices[1].notes[0]'],
    ['a pitch that is not a note name', m => { m.voices[1].notes[0].pitch = 'H2'; }, /a note name such as 'C4'/, 'x.voices[1].notes[0].pitch'],
    ['a pitch outside the scale', m => { m.voices[1].notes[0].pitch = 'F#4'; }, /'F#4' is not in C major/, 'x.voices[1].notes[0].pitch'],
    ['a sequence pitch outside the scale', m => { m.voices[0].sequence[0][0] = 'Db4'; }, /'Db4' is not in C major/, 'x.voices[0].sequence[0].pitch'],
    ['a note with no length', m => { m.voices[1].notes[0].length = 0; }, /length above 0/, 'x.voices[1].notes[0].length'],
    ['a note volume above 1', m => { m.voices[1].notes[1].volume = 2; }, /note volume from 0 to 1/, 'x.voices[1].notes[1].volume'],
    ['a pitch on a noise voice', m => { m.voices[2].notes[0].pitch = 'C4'; }, /noise voice has no pitch/, 'x.voices[2].notes[0].pitch'],
    ['a pair of the wrong shape', m => { m.voices[0].sequence[1] = ['E4']; }, /a pair \[pitch, length\]/, 'x.voices[0].sequence[1]'],
  ];
  for (const [what, edit, message, path] of cases) {
    const bad = structuredClone(music());
    edit(bad);
    const found = musicProblems(bad, 'x');
    assert.ok(found.some(p => p.path === path && message.test(p.message)), `${what}: ${JSON.stringify(found)}`);
    if (what !== 'a note across the loop point') assert.throws(() => tuneFromMusic(bad), /problem/, `${what}: the engine refuses what the validator refuses`);
  }
  const twice = structuredClone(music()) as any;
  twice.tempo = 1;
  twice.voices[0].wave = 'sine';
  assert.equal(musicProblems(twice, 'x').length, 2, 'two faults, two problems');
  assert.deepEqual(musicProblems(7, 'x'), [{ path: 'x', message: 'music is an object with a tempo, beats and voices' }]);
  assert.ok(MUSIC_LIMITS.maxNotes > 0);
});

test('scales and pitch classes', () => {
  assert.equal(pitchClass('C4'), 0);
  assert.equal(pitchClass('Bb3'), 10);
  assert.equal(pitchClass('Cb4'), 11);
  assert.equal(pitchClass('H4'), null);
  assert.deepEqual([...scaleClasses('C major')!].sort((a, b) => a - b), [0, 2, 4, 5, 7, 9, 11]);
  assert.deepEqual([...scaleClasses('A minor-pentatonic')!].sort((a, b) => a - b), [0, 2, 4, 7, 9]);
  assert.equal(scaleClasses('C blues'), null);
  assert.equal(scaleClasses('major'), null);
  for (const name of Object.keys(SCALES)) assert.ok(scaleClasses(`D ${name}`), name);
});

test('a generated world carries a region\'s music through the project check, and a bad one is refused with its path', () => {
  const project = generatedStarter();
  const withMusic = (m: unknown) => ({ ...project, world: { ...project.world, regions: project.world.regions.map((r: object, i: number) => (i === 1 ? { ...r, music: m } : r)) } });
  assert.deepEqual(validateProject(withMusic(music())), []);
  const bad = { ...music(), tempo: 5 };
  assert.deepEqual(validateProject(withMusic(bad)).map(p => p.path), ['world.regions[1].music.tempo']);
});

test('a map file carries a region\'s music through its check, and a bad one is refused with its path', () => {
  const map = structuredClone(readProject().maps.meadow) as unknown as MapFile;
  const withMusic = (m: unknown) => ({ ...map, regions: map.regions.map((r, i) => (i === 0 ? { ...r, music: m } : r)) });
  assert.deepEqual(validateMap(withMusic(music())), []);
  assert.deepEqual(validateMap(withMusic({ ...music(), scale: 'C blues' })).map(p => p.path), ['regions[0].music.scale']);
  assert.deepEqual(validateMap(map), [], 'the meadow has none');
});

test('every generator keeps the music a region carries into the world it makes', () => {
  const regions = [{ name: 'A', hue: 10, music: music() }, { name: 'B', hue: 120 }, { name: 'C', hue: 240 }];
  for (const name of ['sample', 'cave', 'islands', 'town']) {
    const map = generateWorld(name, 3, { width: 40, height: 30, regions });
    assert.deepEqual(map.regionTable[0]!.music, music(), name);
    assert.equal(map.regionTable[1]!.music, undefined, name);
  }
});

// ---- The tune ---------------------------------------------------------------------------------

test('music becomes a tune in the score\'s own notation, voices in order, with the default envelope for a voice with none', () => {
  const m = music();
  const tune = tuneFromMusic(m, 'region 0');
  assert.equal(tune.tempo, 120);
  assert.equal(tune.beats, 8);
  assert.equal(tune.loopStart, 0);
  assert.deepEqual(tune.voices.map(v => v.name), ['low', 'high', 'tick']);
  assert.deepEqual(tune.voices[0]!.envelope, DEFAULT_ENVELOPE);
  assert.deepEqual(tune.voices[0]!.notes, [{ at: 0, length: 4, pitch: 'C4' }, { at: 4, length: 4, pitch: 'E4' }]);
  assert.deepEqual(tune.voices[1]!.notes[1], { at: 4, length: 2, pitch: 'G4', volume: 0.5 });
  assert.equal(tuneFromMusic(m), tune, 'the same music is the same tune object, so the engine can tell it is already playing');
  const pass = expandTunePass(tune, 0);
  assert.deepEqual(pass.events.filter(e => e.voice === 0).map(e => Math.round(e.freq)), [262, 330]);
  assert.equal(pass.span, 8 * (60 / 120));
  assert.equal(expandTunePass(tune, 0, 1).events.every(e => e.voice === 0), true, 'the first voice is the foundation');
  const sequenced = tuneFromMusic({ tempo: 60, beats: 4, voices: [{ name: 'v', wave: 'triangle', volume: 0.3, start: 1, sequence: [['C4', 1], [null, 1], ['D4', 1]] }] });
  assert.deepEqual(sequenced.voices[0]!.notes, [{ at: 1, length: 1, pitch: 'C4' }, { at: 3, length: 1, pitch: 'D4' }]);
  assert.throws(() => tuneFromMusic({ ...m, tempo: 0 }, 'region 4'), /The music of region 4 has 1 problem:\n {2}music\.tempo:/);
  assert.equal(tuneForRegionMusic(1, undefined), tuneForRegion(1), 'no music: the built-in tune for the region\'s place');
  assert.equal(tuneForRegionMusic(1, m), tuneFromMusic(m, 'region 1'));
});

// ---- Playing it -------------------------------------------------------------------------------

test('the engine plays a region\'s own music on entering it, and the built-in tune when it has none', () => {
  const own = music();
  const tuneFor = (region: number): Tune => tuneForRegionMusic(region, region === 0 ? own : undefined);
  const a = fakeContext();
  const engine = createAudioEngine(a.ctx, { tuneFor });
  engine.enterRegion(0);
  const mine = expandTunePass(tuneFromMusic(own), 0);
  assert.equal(a.oscillators.length + a.sources.length, mine.events.length, 'every note of the music, noise included');
  assert.deepEqual(a.oscillators.map(o => Math.round(o.freq)).sort(), mine.events.filter(e => e.freq > 0).map(e => Math.round(e.freq)).sort());
  a.ctx.currentTime = 10;
  const before = a.oscillators.length + a.sources.length;
  engine.enterRegion(1);
  const builtIn = expandTunePass(tuneForRegion(1), 0, ALL_VOICES);
  assert.equal(a.oscillators.length + a.sources.length, before + builtIn.events.length, 'a region without music plays what it plays today');
  // The same region numbers with no music for any of them play exactly the built-in tunes, as before music existed.
  const b = fakeContext();
  const plain = createAudioEngine(b.ctx);
  plain.enterRegion(1);
  const c = fakeContext();
  const same = createAudioEngine(c.ctx, { tuneFor: region => tuneForRegionMusic(region, undefined) });
  same.enterRegion(1);
  assert.deepEqual(b.oscillators, c.oscillators);
});

test('entering a region with music cross-fades from the old music; the same music again does nothing', () => {
  const own = music();
  const { ctx, oscillators, sources, ramps } = fakeContext();
  const engine = createAudioEngine(ctx, { fade: 2, tuneFor: region => tuneForRegionMusic(region, region === 0 || region === 3 ? own : undefined) });
  engine.enterRegion(1);
  const first = oscillators.length + sources.length;
  ctx.currentTime = 10;
  engine.enterRegion(0);
  assert.ok(oscillators.length + sources.length > first);
  const fades = ramps.filter(r => r.time === 12);
  assert.deepEqual(fades.map(r => r.value).sort(), [0, 0.5], 'the old music ramps to silence and the new one up, both over the fade');
  const playing = oscillators.length + sources.length;
  engine.enterRegion(3);
  assert.equal(oscillators.length + sources.length, playing, 'another region with the same music keeps it playing');
});

test('music loops with the engine\'s own scheduling: later passes start at the loop point', () => {
  const own = { ...music(), beats: 8, loopStart: 4, voices: [{ name: 'v', wave: 'square' as const, volume: 0.3, notes: [{ at: 0, length: 1, pitch: 'C4' }, { at: 4, length: 1, pitch: 'E4' }, { at: 6, length: 2, pitch: 'G4' }] }] };
  const { ctx, oscillators } = fakeContext();
  const engine = createAudioEngine(ctx, { lookahead: 1, tuneFor: () => tuneFromMusic(own) });
  engine.enterRegion(0);
  assert.equal(oscillators.length, 3);
  ctx.currentTime = 3.5;
  engine.update();
  assert.equal(oscillators.length, 5, 'the second pass leaves the intro out');
});

test('the music follows the reveal as the score does: voices join and the filter opens as exploration rises, and none are lost', () => {
  const own = music();
  const counts: number[] = [];
  const cutoffs: number[] = [];
  for (const exploration of [0, 0.2, 0.45, 0.7, 0.95, 1]) {
    const sound = soundFor(exploration, DEFAULT_TUNING);
    // The shimmer of a well-explored place is the engine's own and plays over any music, so it is counted apart.
    const apart = fakeContext();
    createAudioEngine(apart.ctx).follow(sound);
    const f = fakeContext();
    const engine = createAudioEngine(f.ctx, { tuneFor: () => tuneFromMusic(own) });
    engine.follow(sound);
    engine.enterRegion(0);
    const played = f.oscillators.length + f.sources.length - (apart.oscillators.length + apart.sources.length);
    counts.push(played);
    cutoffs.push(engine.soundState().cutoff);
    assert.equal(engine.soundState().voices, sound.voices);
    // The same voices a built-in tune would have taken at this exploration.
    assert.equal(played, expandTunePass(tuneFromMusic(own), 0, sound.voices).events.length, `exploration ${exploration}`);
  }
  for (let i = 1; i < counts.length; i++) {
    assert.ok(counts[i]! >= counts[i - 1]!, `voices never fall as exploration rises (${counts.join(', ')})`);
    assert.ok(cutoffs[i]! >= cutoffs[i - 1]!, `the cutoff never falls (${cutoffs.join(', ')})`);
  }
  assert.ok(counts[0]! < counts.at(-1)!, 'a fully explored place plays more of the music than an unexplored one');
  assert.ok(counts[0]! > 0, 'an unexplored place still plays the foundation');
});

test('the page hook-up asks for the music of the map the player is on each time a region is entered', () => {
  const first = music();
  const second = { ...music(), tempo: 100 };
  let current: RegionMusic | undefined = first;
  const { ctx, oscillators, sources } = fakeContext();
  const bus = createEventBus();
  const handlers = new Map<string, () => void>();
  installAudio({
    bus,
    settings: { get: () => ({ volume: 1, muted: false }), onChange: () => {} },
    region: () => 0,
    regionMusic: region => (region === 0 ? current : undefined),
    listen: (type, h) => handlers.set(type, h),
    createContext: () => ctx,
    createOffline: () => { throw new Error('not used'); },
    every: () => {},
  });
  handlers.get('keydown')!();
  assert.equal(oscillators.length + sources.length, expandTunePass(tuneFromMusic(first), 0).events.length, 'the music of the region the player stands in starts at once');
  current = second;
  ctx.currentTime = 20;
  const n = oscillators.length + sources.length;
  bus.drain([{ type: 'map-entered', map: 'elsewhere', from: 'here', x: 1, y: 1, region: 0 }]);
  assert.ok(oscillators.length + sources.length > n + 1, 'a new map\'s region 0 has other music, so it cross-fades to it');
});

// ---- The offline check ------------------------------------------------------------------------

/** A stand-in for an OfflineAudioContext: the recording context, with a rendering that returns a short buffer with one loud sample, as the cue check's test does. */
function offlineContext(peak: number) {
  const f = fakeContext();
  const made: Array<{ channels: number; length: number; sampleRate: number }> = [];
  const create = (channels: number, length: number, sampleRate: number): OfflineContextLike => {
    made.push({ channels, length, sampleRate });
    return Object.assign(f.ctx, {
      async startRendering() {
        const data = new Float32Array(8000);
        data[2000] = peak;
        return { length: data.length, sampleRate: 8000, getChannelData: () => data };
      },
    }) as unknown as OfflineContextLike;
  };
  return { f, made, create };
}

test('renderTune plays the first pass of a tune on an offline context and measures the samples it is given back', async () => {
  const tune = tuneFromMusic(music(), 'region 0');
  const { f, made, create } = offlineContext(0.6);
  const measured = await renderTune(tune, create, 8000);
  const pass = expandTunePass(tune, 0);
  assert.deepEqual(made, [{ channels: 1, length: Math.ceil((pass.length + 0.25) * 8000), sampleRate: 8000 }]);
  assert.equal(f.oscillators.length + f.sources.length, pass.events.length, 'every note of the first pass, every voice');
  assert.equal(f.oscillators.every(o => o.start >= 0 && o.start < pass.length), true);
  assert.equal(measured.tune, 'region 0');
  assert.equal(measured.peak, Math.fround(0.6));
  assert.equal(measured.seconds, 2001 / 8000);
  assert.equal(measured.scored, pass.length);
});

test('the page hook-up checks the music of a region offline: its own, else the built-in tune it plays', async () => {
  const own = music();
  const { f, create } = offlineContext(0.4);
  const hook = installAudio({
    bus: createEventBus(),
    settings: { get: () => ({}), onChange: () => {} },
    region: () => 0,
    regionMusic: region => (region === 0 ? own : undefined),
    listen: () => {},
    createContext: () => { throw new Error('no sound is made by a check'); },
    createOffline: create,
    every: () => {},
  });
  const mine = await hook.audioCheckRegion(0);
  assert.equal(mine.tune, 'region 0');
  assert.equal(mine.scored, expandTunePass(tuneFromMusic(own), 0).length);
  const before = f.oscillators.length + f.sources.length;
  const builtIn = await hook.audioCheckRegion(1);
  assert.equal(builtIn.tune, tuneForRegion(1).name, 'a region with none reports the built-in tune it plays');
  assert.equal(builtIn.scored, expandTunePass(tuneForRegion(1), 0).length);
  assert.equal(f.oscillators.length + f.sources.length - before, expandTunePass(tuneForRegion(1), 0).events.length);
  assert.equal(hook.engine(), null, 'a check makes no engine and so no sound');
});

// ---- The shipped games ------------------------------------------------------------------------

test('every shipped game gives at least one region music, it is valid, and nothing in it can clip', () => {
  const games = readdirSync(gamesRoot, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
  assert.ok(games.length >= 3, games.join(', '));
  for (const game of games) {
    let found = 0;
    for (const file of readdirSync(join(gamesRoot, game, 'maps'))) {
      const map = JSON.parse(readFileSync(join(gamesRoot, game, 'maps', file), 'utf8')) as MapFile;
      map.regions.forEach((region, i) => {
        if (region.music === undefined) return;
        found++;
        assert.deepEqual(musicProblems(region.music, `${game}/${file}#regions[${i}].music`), []);
        assert.deepEqual(validateMap(map), [], `${game}/${file}`);
        const tune = tuneFromMusic(region.music, region.name);
        assert.ok(worstOverlap(expandTune(tune, 2).events) * 0.5 <= 1, `${game}: ${region.name} could clip`);
        assert.ok(tune.voices.length >= 2, `${region.name} has voices to add as the place is explored`);
        const span = expandTunePass(tune, 0).span;
        assert.ok(span > 5 && span < 40, `${region.name} is a few bars (${span}s)`);
      });
    }
    assert.ok(found >= 1, `${game} gives no region music`);
  }
});

test('a shipped game boots with its music in the regions of the world, and a region without music has none', () => {
  const { state } = bootFromDisk('starter');
  assert.equal(state.map.regionTable.every(r => r.music === undefined), true, 'the meadow, where the game starts, uses the engine\'s own tunes');
  const { stored, maps } = readProject('starter');
  assert.ok(stored.world.maps.includes('lanternford'));
  assert.equal((maps.lanternford as MapFile).regions[0]!.music !== undefined, true);
  assert.equal(TUNES.length >= 3, true);
});
