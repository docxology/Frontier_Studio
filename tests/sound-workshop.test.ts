// The Sound workshop's model (S-20): the regions and the music they carry, every edit as one undoable command that the project's own
// validator has accepted, the built-in tunes as data to start from, notes as text, what is heard at an exploration value, the cues, and
// the check without speakers. Nothing is heard here: what needs ears is listed in docs/handbook/sound.md.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expandTune, tuneForRegionMusic, tuneFromMusic, TUNES, CUE_NAMES } from '../src/audio/score.ts';
import { decodeWav, encodeWav } from '../src/audio/render.ts';
import { musicProblems, type RegionMusic } from '../src/core/music.ts';
import { bootProject } from '../src/runtime/boot.ts';
import { commandsFor } from '../src/studio/commands.ts';
import {
  addNote, addVoice, blankMusic, checkMusic, cueSummaries, editMusic, hearingAt, joinPoints, midiOf, moveVoice, musicFromTune, noteName, notesText, parseNotes,
  problemsOf, readMusicRegions, removeMusic, removeNoteAt, removeVoice, rollRows, setBeats, setLoopStart, setMusic, setScale, setTempo, setVoiceNotes, startMusic, tuneOf,
  updateVoice, voiceNotes, voiceRange,
} from '../src/studio/sound/model.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { classify } from '../src/studio/problems.ts';
import { focusKey, sound } from '../src/studio/sound/index.ts';
import { installFakeDom, type FakeElement } from './support/fakedom.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { generatedStarter, readProject } from './support/project.ts';

const generated = () => createProjectStore(structuredClone(generatedStarter()), generatorNames());
const authored = (id?: string) => {
  const { stored, maps } = readProject(id);
  return createProjectStore(structuredClone(stored), generatorNames(), structuredClone(maps));
};
const first = (store: ReturnType<typeof generated>) => readMusicRegions(store.value, store.maps)[0]!.ref;
const musicOf = (store: ReturnType<typeof generated>, at = 0): RegionMusic | undefined => readMusicRegions(store.value, store.maps)[at]!.music;

test('the Sound workshop is live in the registry', () => {
  const w = WORKSHOPS.find(x => x.id === 'sound');
  assert.equal(w?.status, 'live');
  assert.equal(w?.title, 'Sound');
});

test('the regions of a generated world, an authored one and a game with music of its own are read, with the music each carries', () => {
  const g = readMusicRegions(generated().value, {});
  assert.deepEqual(g.map(r => r.source), ['world', 'world', 'world']);
  assert.ok(g.every(r => r.music === undefined));
  const a = authored();
  const regions = readMusicRegions(a.value, a.maps);
  assert.ok(regions.length >= 3);
  assert.ok(regions.every(r => r.key.startsWith('maps/')));
  const t = authored('tickwood');
  const withMusic = readMusicRegions(t.value, t.maps).filter(r => r.music !== undefined);
  assert.ok(withMusic.length > 0, 'a game whose regions have music is read as having it');
  for (const r of withMusic) assert.deepEqual(problemsOf(r.music), []);
});

test('the built-in tunes are valid music, and music made from them plays the same notes', () => {
  for (const tune of TUNES) {
    const music = musicFromTune(tune);
    assert.deepEqual(problemsOf(music), [], tune.name);
    const back = tuneFromMusic(music, tune.name);
    assert.deepEqual(expandTune(back, 3).events, expandTune(tune, 3).events, `${tune.name} sounds as it did`);
  }
});

test('starting music copies the built-in tune of the region or a blank loop, as one undo step, and undo takes the key away', () => {
  const store = generated();
  const stack = commandsFor(store);
  const ref = first(store);
  startMusic(store, ref, 'builtin');
  assert.ok(store.valid, store.problems.map(p => `${p.path} ${p.message}`).join('; '));
  assert.deepEqual(expandTune(tuneOf(readMusicRegions(store.value, store.maps)[0]!), 2).events, expandTune(TUNES[0]!, 2).events);
  assert.throws(() => startMusic(store, ref, 'blank'), /already has music of its own/);
  assert.ok(stack.undo());
  assert.ok(!Object.hasOwn((store.value as { world: { regions: object[] } }).world.regions[0]!, 'music'), 'no key is left behind');
  startMusic(store, readMusicRegions(store.value, store.maps)[1]!.ref, 'blank');
  assert.deepEqual(musicOf(store, 1), blankMusic());
  assert.ok(store.valid);
  assert.equal(stack.undoLabel, "Start Tarnwater's music from a blank loop");
});

test('music in a map file is written to that file and not to the project', () => {
  const store = authored();
  const ref = readMusicRegions(store.value, store.maps)[0]!.ref;
  assert.equal(ref.kind, 'map');
  const before = store.value;
  startMusic(store, ref, 'blank');
  assert.equal(store.value, before, 'the project value is untouched');
  const file = store.maps[(ref as { map: string }).map] as { regions: { music?: unknown }[] };
  assert.deepEqual(file.regions[ref.index]!.music, blankMusic());
  assert.ok(store.valid, store.problems.map(p => `${p.path} ${p.message}`).join('; '));
  commandsFor(store).undo();
  assert.ok(!Object.hasOwn((store.maps[(ref as { map: string }).map] as { regions: object[] }).regions[ref.index]!, 'music'));
});

test('an edit the validator would refuse is refused with its sentence and changes nothing', () => {
  const store = generated();
  const ref = first(store);
  assert.throws(() => setTempo(store, ref, 10), /No music|has no music of its own yet/, 'a region without music is told what to do');
  startMusic(store, ref, 'blank');
  const before = JSON.stringify(store.value);
  assert.throws(() => setTempo(store, ref, 10), /music\.tempo: a tempo from 30 to 300/);
  assert.throws(() => setBeats(store, ref, 4), /runs past the end/);
  assert.throws(() => setLoopStart(store, ref, 1), /crosses the loop point/);
  assert.throws(() => setScale(store, ref, 'F# major'), /is not in F# major/);
  assert.throws(() => setScale(store, ref, 'nonsense'), /a scale such as 'C major'/);
  assert.throws(() => setTempo(store, ref, Number.NaN), /The tempo is a number/);
  assert.equal(JSON.stringify(store.value), before);
  setTempo(store, ref, 140);
  setBeats(store, ref, 16);
  setLoopStart(store, ref, 8);
  setScale(store, ref, 'D dorian');
  assert.equal(musicOf(store)!.tempo, 140);
  assert.equal(musicOf(store)!.loopStart, 8);
  assert.equal(musicOf(store)!.scale, 'D dorian');
  setLoopStart(store, ref, undefined);
  assert.ok(!Object.hasOwn(musicOf(store)!, 'loopStart'));
  setScale(store, ref, undefined);
  assert.ok(!Object.hasOwn(musicOf(store)!, 'scale'));
  assert.ok(store.valid);
});

test('voices are added, renamed, retuned, reordered and removed, and the music stays valid', () => {
  const store = generated();
  const ref = first(store);
  startMusic(store, ref, 'blank');
  addVoice(store, ref, 'square');
  addVoice(store, ref, 'noise');
  assert.deepEqual(musicOf(store)!.voices.map(v => [v.name, v.wave]), [['bass', 'triangle'], ['voice-2', 'square'], ['voice-3', 'noise']]);
  assert.deepEqual(problemsOf(musicOf(store)), []);
  moveVoice(store, ref, 2, 0);
  assert.deepEqual(musicOf(store)!.voices.map(v => v.name), ['voice-3', 'bass', 'voice-2'], 'the order is the order they join');
  assert.throws(() => moveVoice(store, ref, 0, 5), /There is no place 6/);
  updateVoice(store, ref, 1, { name: 'low', volume: 0.7, envelope: { release: 0.5 } });
  assert.deepEqual([musicOf(store)!.voices[1]!.name, musicOf(store)!.voices[1]!.volume, musicOf(store)!.voices[1]!.envelope!.release, musicOf(store)!.voices[1]!.envelope!.attack], ['low', 0.7, 0.5, 0.01]);
  assert.throws(() => updateVoice(store, ref, 1, { name: 'voice-2' }), /used by two voices/);
  assert.throws(() => updateVoice(store, ref, 1, { volume: 3 }), /volume from 0 to 1/);
  assert.throws(() => updateVoice(store, ref, 1, { envelope: { attack: 0 } }), /attack of at least 0.002/);
  // A pitched voice made noise loses its pitches; a noise voice made pitched takes middle C.
  updateVoice(store, ref, 1, { wave: 'noise' });
  assert.equal(musicOf(store)!.voices[1]!.wave, 'noise');
  assert.ok(musicOf(store)!.voices[1]!.sequence === undefined && musicOf(store)!.voices[1]!.notes!.every(n => n.pitch === undefined));
  updateVoice(store, ref, 0, { wave: 'saw' });
  assert.ok(musicOf(store)!.voices[0]!.notes!.every(n => n.pitch === 'C4'));
  assert.deepEqual(problemsOf(musicOf(store)), []);
  for (let i = 0; i < 2; i++) removeVoice(store, ref, 2 - i);
  assert.throws(() => removeVoice(store, ref, 0), /at least one voice/);
  while (musicOf(store)!.voices.length < 8) addVoice(store, ref, 'square');
  assert.throws(() => addVoice(store, ref, 'square'), /at most 8 voices/);
  assert.throws(() => addVoice(store, ref, 'wobble' as never), /one of square, triangle, saw, noise/);
  assert.ok(store.valid);
});

test('notes are text: written one to a line, read back, refused with the line that is wrong', () => {
  const notes = parseNotes('0 1 C4\n1 0.5 Eb4 x0.8\n# a rest\n2 1 440');
  assert.deepEqual(notes, [{ at: 0, length: 1, pitch: 'C4' }, { at: 1, length: 0.5, pitch: 'Eb4', volume: 0.8 }, { at: 2, length: 1, pitch: 440 }]);
  assert.deepEqual(parseNotes(notesText(notes)), notes);
  assert.deepEqual(parseNotes('0 0.1\n2 0.25 x0.4', true), [{ at: 0, length: 0.1 }, { at: 2, length: 0.25, volume: 0.4 }]);
  assert.throws(() => parseNotes('0 1 C4\nfour 1 C4'), /Line 2: the beat 'four' is not a number/);
  assert.throws(() => parseNotes('0 1'), /Line 1: this voice needs a pitch/);
  assert.throws(() => parseNotes('0 1 C4 D4 E4'), /Line 1: write a note as/);
  assert.throws(() => parseNotes('0 1 C4', true), /Line 1: a noise voice has no pitch/);
  assert.throws(() => parseNotes('0 1 H4'), /the pitch 'H4' is not a number/);
});

test('a voice kept as a sequence is read as notes, and writing notes replaces the sequence', () => {
  const store = generated();
  const ref = first(store);
  startMusic(store, ref, 'blank');
  const bass = musicOf(store)!.voices[0]!;
  assert.ok(bass.sequence !== undefined);
  assert.deepEqual(voiceNotes(bass).map(n => [n.at, n.length, n.pitch]), [[0, 2, 'C3'], [2, 2, 'G2'], [4, 2, 'A2'], [6, 2, 'F2']]);
  addNote(store, ref, 0, { at: 7, length: 1, pitch: 'C4' });
  const after = musicOf(store)!.voices[0]!;
  assert.ok(after.sequence === undefined && after.notes!.length === 5);
  assert.deepEqual(after.notes!.map(n => n.at), [0, 2, 4, 6, 7], 'notes stay in time order');
  assert.throws(() => addNote(store, ref, 0, { at: 8, length: 1, pitch: 'C4' }), /runs past the end/);
  assert.throws(() => addNote(store, ref, 0, { at: 1, length: 1, pitch: 'C#4' }), /is not in C major/);
  removeNoteAt(store, ref, 0, 7, 'C4');
  assert.equal(musicOf(store)!.voices[0]!.notes!.length, 4);
  assert.throws(() => removeNoteAt(store, ref, 0, 7), /no note at beat 7/);
  setVoiceNotes(store, ref, 0, parseNotes('0 4 C3\n4 4 G2'));
  assert.deepEqual(voiceNotes(musicOf(store)!.voices[0]!).map(n => n.pitch), ['C3', 'G2']);
  editMusic(store, ref, 'Check', m => m);
  assert.equal(commandsFor(store).undoLabel, 'Check (Fernreach)');
});

test('every edit is one undo step, and music taken out leaves the built-in tune', () => {
  const store = generated();
  const stack = commandsFor(store);
  const ref = first(store);
  startMusic(store, ref, 'builtin');
  const started = JSON.stringify(store.value);
  setTempo(store, ref, 150);
  assert.ok(stack.undo());
  assert.equal(JSON.stringify(store.value), started);
  removeMusic(store, ref);
  assert.equal(musicOf(store), undefined);
  assert.throws(() => removeMusic(store, ref), /no music of its own to take out/);
  assert.ok(stack.undo());
  assert.equal(JSON.stringify(store.value), started);
  setMusic(store, ref, undefined, 'Take it out');
  assert.equal(stack.undoLabel, 'Take it out');
  assert.throws(() => setMusic(store, { kind: 'world', index: 9 }, blankMusic()), /There is no region at world.regions\[9\]/);
});

test('what is heard follows exploration: the foundation alone at first, every voice later, each voice with the point it joins', () => {
  const tune = TUNES[2]!;
  const none = hearingAt(tune, 0);
  assert.deepEqual([none.stage, none.playing, none.sound.voices], ['unseen', ['bass'], 1]);
  assert.equal(none.waiting.length, tune.voices.length - 1);
  const all = hearingAt(tune, 1);
  assert.deepEqual(all.playing, tune.voices.map(v => v.name));
  assert.deepEqual(all.waiting, []);
  assert.ok(all.sound.shimmer > 0 && all.sound.cutoff > none.sound.cutoff);
  const joins = joinPoints(tune);
  assert.equal(joins[0]!.exploration, 0);
  for (let i = 1; i < joins.length; i++) assert.ok(joins[i]!.exploration >= joins[i - 1]!.exploration, 'later voices never join earlier');
  assert.ok(joins.at(-1)!.exploration <= 1);
});

test('the cues are listed with what they hold', () => {
  const cues = cueSummaries();
  assert.deepEqual(cues.map(c => c.name), [...CUE_NAMES]);
  for (const c of cues) assert.ok(c.voices > 0 && c.notes > 0 && c.seconds > 0, c.name);
});

test('the piano roll: note names, scale rows and the range of a voice', () => {
  assert.equal(midiOf('C4'), 60);
  assert.equal(midiOf('Eb2'), 39);
  assert.equal(midiOf(440), 69);
  assert.equal(midiOf('nope'), null);
  assert.equal(noteName(60), 'C4');
  assert.equal(noteName(66), 'F#4');
  assert.deepEqual(rollRows('C major', 60, 71), [71, 69, 67, 65, 64, 62, 60]);
  assert.equal(rollRows(undefined, 60, 71).length, 12);
  assert.deepEqual(voiceRange([]), { low: 48, high: 71 });
  const r = voiceRange([{ at: 0, length: 1, pitch: 'C3' }, { at: 1, length: 1, pitch: 'E5' }]);
  assert.deepEqual(r, { low: 48, high: 83 });
});

test('music made in the workshop reaches the game: the project boots, and the region plays the tune the data describes', () => {
  const store = authored();
  const regions = readMusicRegions(store.value, store.maps);
  const ref = regions[0]!.ref;
  startMusic(store, ref, 'blank');
  addVoice(store, ref, 'square');
  const { project } = bootProject(structuredClone(store.value), { maps: store.maps, atlases: readProject().atlases, strings: readProject().stringTables });
  assert.ok(project);
  assert.equal(project.id, 'starter');
  const music = musicOf(store)!;
  const tune = tuneForRegionMusic(ref.index, music);
  assert.deepEqual(tune.voices.map(v => v.name), ['bass', 'voice-2']);
  assert.deepEqual(musicProblems(music, 'music'), []);
});

test('the check without speakers: a render says how long, how loud, whether it clips and how many voices, and the file reads back', () => {
  const report = checkMusic(TUNES[0]!, { exploration: 0.7 });
  assert.ok(report.peak > 0 && Number.isFinite(report.peak));
  assert.equal(report.clipped, 0, 'the built-in music does not clip at this exploration');
  assert.ok(report.seconds > 10);
  assert.equal(report.voices, 8, 'at this exploration every voice plays');
  assert.equal(hearingAt(TUNES[0]!, 0.7).playing.length, 4, 'the tune has four');
  assert.equal(report.loopSeconds, (16 * 60) / 96);
  const wav = encodeWav(report.rendered.samples, report.rendered.sampleRate);
  assert.equal(decodeWav(wav).samples.length, report.rendered.samples.length);
  const quiet = checkMusic(TUNES[0]!, { exploration: 0 });
  assert.equal(quiet.voices, 1);
  assert.ok(quiet.peak < report.peak);
});

// ---- The page, driven in a stand-in page (no sound card, no browser) ----

test('problems in a region\'s music are sent to the Sound workshop, and the workshop opens on that region', () => {
  assert.equal(classify({ path: 'world.regions[1].music.voices[0].volume', message: '' }).workshop, 'sound');
  assert.equal(classify({ path: 'maps/hollow.json#regions[0].music.tempo', message: '' }).workshop, 'sound');
  assert.equal(classify({ path: 'world.regions[1].hue', message: '' }).workshop, 'palette', 'the hue is still the regions workshop\'s');
  assert.equal(focusKey('world.regions[1].music.voices[0].volume'), 'world.regions[1]');
  assert.equal(focusKey('maps/hollow.json#regions[0].music.tempo'), 'maps/hollow.json#regions[0]');
  assert.equal(focusKey('moves[0]'), null);
  assert.equal(focusKey(undefined), null);
});

function mount(focus?: string) {
  const dom = installFakeDom();
  const store = generated();
  const kept = new Map<string, unknown>();
  const failures: unknown[] = [];
  const host = document.createElement('div') as unknown as FakeElement;
  const unmount = sound.mount(host as unknown as HTMLElement, {
    store, settings: undefined as never, fail: e => void failures.push(e),
    keep: <T,>(k: string, c: () => T): T => { if (!kept.has(k)) kept.set(k, c()); return kept.get(k) as T; },
    ...(focus === undefined ? {} : { focus }),
  });
  return { store, host, failures, done: () => { unmount(); dom.restore(); } };
}
const labelled = (host: FakeElement, label: string): FakeElement => host.find(e => e.attributes.get('aria-label') === label)[0]!;

test('the page: start music, change the tempo, add a note by clicking the roll and by text; a refused edit is told and changes nothing', () => {
  const t = mount();
  try {
    assert.match(t.host.textContent, /plays the engine.s built-in tune "open"/);
    t.host.byText('Start from a blank loop').click();
    assert.equal((t.store.value as any).world.regions[0].music.tempo, 100);
    assert.match(t.host.textContent, /1\. bass \(the foundation: always plays\)/);
    const tempo = labelled(t.host, 'Tempo');
    tempo.value = '140';
    tempo.dispatch('change');
    assert.equal((t.store.value as any).world.regions[0].music.tempo, 140);
    tempo.value = '5';
    tempo.dispatch('change');
    assert.equal((t.store.value as any).world.regions[0].music.tempo, 140);
    assert.match(t.host.find(e => e.className === 'sd-error')[0]!.textContent, /a tempo from 30 to 300/);
    // A click on the roll adds a note at the clicked beat and row; a second click on it takes it away.
    const roll = t.host.find(e => e.className === 'sd-roll')[0]!;
    roll.dispatch('click', { clientX: 10, clientY: 5 });
    assert.equal((t.store.value as any).world.regions[0].music.voices[0].notes.length, 5);
    t.host.find(e => e.className === 'sd-roll')[0]!.dispatch('click', { clientX: 10, clientY: 5 });
    assert.equal((t.store.value as any).world.regions[0].music.voices[0].notes.length, 4);
    // Notes as text.
    const text = t.host.find(e => e.tag === 'textarea')[0]!;
    text.value = '0 4 C3\n4 4 G2';
    t.host.byText('Apply notes').click();
    assert.equal((t.store.value as any).world.regions[0].music.voices[0].notes.length, 2);
    t.host.find(e => e.tag === 'textarea')[0]!.value = 'oops';
    t.host.byText('Apply notes').click();
    assert.match(t.host.find(e => e.className === 'sd-error')[0]!.textContent, /Line 1/);
    t.host.byText('Add a square voice').click();
    assert.equal((t.store.value as any).world.regions[0].music.voices.length, 2);
    assert.equal(commandsFor(t.store).undoLabel, 'Add a square voice (Fernreach)');
    t.host.byText('Take the music out').click();
    assert.equal((t.store.value as any).world.regions[0].music, undefined);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

test('the page: the exploration slider says what is heard, the cues are listed, and a focus path opens its region', () => {
  const t = mount('world.regions[2].music.tempo');
  try {
    assert.ok(t.host.find(e => e.tag === 'h3' && e.textContent === 'Fernreach').length + t.host.find(e => e.tag === 'h3' && e.textContent === 'Emberlow').length === 1);
    assert.ok(t.host.find(e => e.tag === 'h3' && e.textContent === 'Emberlow').length === 1, 'the third region is the one shown');
    const slider = labelled(t.host, 'Exploration');
    slider.value = '0';
    slider.dispatch('input');
    assert.match(t.host.textContent, /unseen stage: 1 of 4 voices play \(bass\)/);
    slider.value = '1';
    slider.dispatch('input');
    assert.match(t.host.textContent, /metallic stage: 4 of 4 voices play/);
    assert.equal(t.host.find(e => e.className === 'sd-cue-list')[0]!.find(e => e.tag === 'li').length, CUE_NAMES.length);
    assert.deepEqual(t.failures, []);
  } finally {
    t.done();
  }
});

// ---- Playing: a context that records, and the Playtest kept quiet meanwhile ----

/** A context that accepts every call and makes no sound, as tests/audio.test.ts uses; it counts the oscillators started. */
function recordingContext() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({ connect() {}, gain: param(), frequency: param(), type: '', buffer: null as unknown, loop: false, start() { started++; }, stop() {} });
  let started = 0;
  const closed: boolean[] = [];
  class Context {
    currentTime = 0;
    sampleRate = 8000;
    state = 'running';
    destination = {};
    resume() {}
    close() { closed.push(true); return Promise.resolve(); }
    createOscillator() { return node(); }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createBuffer(_c: number, length: number) { const data = new Float32Array(length); return { getChannelData: () => data }; }
    createBufferSource() { return node(); }
  }
  return { Context, started: () => started, closed };
}

test('the page: Play starts the music and mutes the Playtest, Stop puts the mute back, and a mute that was already on is left alone', async () => {
  const { createSettingsStore } = await import('../src/settings/store.ts');
  const dom = installFakeDom();
  const g = globalThis as any;
  const rec = recordingContext();
  const timers: number[] = [];
  const listeners: string[] = [];
  g.AudioContext = rec.Context;
  Object.assign(g.window, { setInterval: () => timers.push(1), clearInterval: () => undefined, addEventListener: (t: string) => listeners.push(t), removeEventListener: () => undefined });
  const memory = new Map<string, string>();
  const settings = createSettingsStore(() => ({ getItem: k => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) }), () => false);
  const store = generated();
  const host = document.createElement('div') as unknown as FakeElement;
  const kept = new Map<string, unknown>();
  const unmount = sound.mount(host as unknown as HTMLElement, { store, settings, fail: e => { throw e; }, keep: <T,>(k: string, c: () => T): T => { if (!kept.has(k)) kept.set(k, c()); return kept.get(k) as T; } });
  try {
    assert.equal(settings.get().muted, false);
    host.byText('Play').click();
    assert.equal(settings.get().muted, true, 'the Playtest is quiet while this workshop plays');
    assert.ok(rec.started() > 0, 'the engine started the music on the context');
    assert.deepEqual(listeners, ['pagehide']);
    host.byText('Stop').click();
    assert.equal(settings.get().muted, false, 'and is put back');
    host.byText('Play').click();
    unmount();
    assert.equal(settings.get().muted, false, 'leaving the workshop puts it back too');
    assert.deepEqual(rec.closed, [true], 'the context is closed');
    // A mute the creator set stays theirs.
    settings.update({ muted: true });
    const again = document.createElement('div') as unknown as FakeElement;
    const off = sound.mount(again as unknown as HTMLElement, { store, settings, fail: e => { throw e; }, keep: <T,>(k: string, c: () => T): T => (kept.has(k) ? kept.get(k) as T : c()) });
    again.byText('Play').click();
    off();
    assert.equal(settings.get().muted, true);
  } finally {
    delete g.AudioContext;
    dom.restore();
  }
});
