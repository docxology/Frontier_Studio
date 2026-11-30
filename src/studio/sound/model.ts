// The Sound workshop's model: the regions of the project and the music each carries, every edit to that music as a command on the shared
// stack, the notes of a voice as text and back, the built-in tunes as data a creator can start from, what the reveal lets a listener
// hear at an exploration value, and the cues. Headless on purpose (no browser globals), so tests drive it in Node. A refused edit throws
// one sentence and changes nothing; every edit is checked with `musicProblems` (src/core/music.ts), the validator the project itself
// uses, before it is made, so the music in the store is always music the engine will play.

import { CUE_NAMES, cueByName, expandCue, tuneForRegion, tuneFromMusic, type Tune } from '../../audio/score.ts';
import { renderTunePcm, type Rendered, type RenderOptions } from '../../audio/render.ts';
import { soundFor, type RevealSound } from '../../audio/reveal.ts';
import {
  DEFAULT_ENVELOPE, MUSIC_LIMITS, MUSIC_WAVES, SCALES, musicProblems, pitchClass, scaleClasses,
  type MusicEnvelope, type MusicNote, type MusicVoice, type RegionMusic,
} from '../../core/music.ts';
import { REVEAL_STAGES, stageOf, type RevealTuning } from '../../reveal/reveal.ts';
import { type Command, type CommandTarget, type Path, commandsFor } from '../commands.ts';
import { type RegionRef, keyCommand, readRegions, regionKey } from '../reveal/model.ts';
import type { ProjectStore } from '../store.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// ---- regions and their music ----

/** A region as the Sound workshop lists it: where it is stored, what it is called and the music it carries (undefined: the built-in tune plays). */
export interface MusicRegion {
  readonly ref: RegionRef;
  /** `world.regions[1]` or `maps/<name>.json#regions[0]`, the validation path of the region. */
  readonly key: string;
  /** "world" or the map's name. */
  readonly source: string;
  readonly name: string;
  readonly hue: number;
  readonly music: RegionMusic | undefined;
}

/** The raw region a ref points at, or undefined. */
function rawRegion(value: unknown, maps: Readonly<Record<string, unknown>>, ref: RegionRef): unknown {
  if (ref.kind === 'world') return isRecord(value) && isRecord(value.world) && Array.isArray(value.world.regions) ? value.world.regions[ref.index] : undefined;
  const file = maps[ref.map];
  return isRecord(file) && Array.isArray(file.regions) ? file.regions[ref.index] : undefined;
}

/** Every region of the project (a generated world's list, or each listed map file's), with its music as stored. The music may be broken: the validation panel says so. */
export function readMusicRegions(value: unknown, maps: Readonly<Record<string, unknown>>): MusicRegion[] {
  return readRegions(value, maps).map(r => {
    const raw = rawRegion(value, maps, r.ref);
    const music = isRecord(raw) && isRecord(raw.music) ? (raw.music as unknown as RegionMusic) : undefined;
    return { ref: r.ref, key: r.key, source: r.source, name: r.name, hue: r.hue, music };
  });
}

function existing(store: ProjectStore, ref: RegionRef): MusicRegion {
  const row = readMusicRegions(store.value, store.maps).find(r => r.key === regionKey(ref));
  if (!row) throw new Error(`There is no region at ${regionKey(ref)}.`);
  return row;
}

/** Where a region's `music` key is: the path in its holder, and which file holds it. */
function place(ref: RegionRef): { target: CommandTarget | undefined; path: Path } {
  return ref.kind === 'world' ? { target: undefined, path: ['world', 'regions', ref.index, 'music'] } : { target: { map: ref.map }, path: ['regions', ref.index, 'music'] };
}

/** Every problem music has, as sentences with their paths (none when the engine will play it). */
export function problemsOf(music: unknown): string[] {
  return musicProblems(music, 'music').map(p => `${p.path}: ${p.message}`);
}

/** The tune a region plays now: its own music when it has some, else the built-in tune for its place in its list (`tuneForRegionMusic` of src/audio/score.ts). */
export function tuneOf(region: MusicRegion): Tune {
  return region.music === undefined ? tuneForRegion(region.ref.index) : tuneFromMusic(region.music, region.name);
}

// ---- edits ----

const run = (store: ProjectStore, command: Command): void => commandsFor(store).run(command);

/** Set the music of a region, or (`undefined`) take it away so the built-in tune plays. Refused, with the validator's first sentence, when the engine could not play it. */
export function setMusic(store: ProjectStore, ref: RegionRef, music: RegionMusic | undefined, label?: string): void {
  const row = existing(store, ref);
  if (music !== undefined) {
    const problems = problemsOf(music);
    if (problems.length > 0) throw new Error(`${problems[0]}.`);
  }
  const at = place(ref);
  run(store, keyCommand(label ?? (music === undefined ? `Take the music out of ${row.name}` : `Change the music of ${row.name}`), at.path, music, at.target));
}

/** Change the music a region has: `change` gets it and returns the next. Refuses when the region has none, naming what to do. */
export function editMusic(store: ProjectStore, ref: RegionRef, label: string, change: (music: RegionMusic) => RegionMusic): void {
  const row = existing(store, ref);
  if (row.music === undefined) throw new Error(`${row.name} has no music of its own yet. Start some, from the built-in tune or from a blank loop.`);
  setMusic(store, ref, change(row.music), `${label} (${row.name})`);
}

/** A first loop to build on: a bass of four notes over eight beats in C major. Original, and plain on purpose. */
export function blankMusic(): RegionMusic {
  return {
    tempo: 100,
    beats: 8,
    scale: 'C major',
    voices: [{ name: 'bass', wave: 'triangle', volume: 0.5, envelope: DEFAULT_ENVELOPE, sequence: [['C3', 2], ['G2', 2], ['A2', 2], ['F2', 2]] }],
  };
}

/** The notation of a built-in tune (or any tune) as a region's music, so a creator can start from it and change it. */
export function musicFromTune(tune: Tune): RegionMusic {
  return {
    tempo: tune.tempo,
    beats: tune.beats,
    ...(tune.loopStart > 0 ? { loopStart: tune.loopStart } : {}),
    voices: tune.voices.map(v => ({
      name: v.name,
      wave: v.wave,
      volume: v.volume,
      envelope: { attack: v.envelope.attack, decay: v.envelope.decay, sustain: v.envelope.sustain, release: v.envelope.release },
      notes: v.notes.map(n => ({ at: n.at, length: n.length, ...(n.pitch === undefined ? {} : { pitch: n.pitch }), ...(n.volume === undefined ? {} : { volume: n.volume }) })),
    })),
  };
}

/** Give a region music of its own: a copy of the built-in tune it plays now, or a blank loop. */
export function startMusic(store: ProjectStore, ref: RegionRef, from: 'builtin' | 'blank'): void {
  const row = existing(store, ref);
  if (row.music !== undefined) throw new Error(`${row.name} already has music of its own.`);
  const music = from === 'builtin' ? musicFromTune(tuneForRegion(ref.index)) : blankMusic();
  setMusic(store, ref, music, from === 'builtin' ? `Start ${row.name}'s music from its built-in tune` : `Start ${row.name}'s music from a blank loop`);
}

export const removeMusic = (store: ProjectStore, ref: RegionRef): void => {
  if (existing(store, ref).music === undefined) throw new Error('This region has no music of its own to take out.');
  setMusic(store, ref, undefined);
};

const number = (v: unknown, what: string): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${what} is a number.`);
  return v;
};

export const setTempo = (store: ProjectStore, ref: RegionRef, tempo: number): void =>
  editMusic(store, ref, `Set the tempo to ${number(tempo, 'The tempo')}`, m => ({ ...m, tempo }));

export const setBeats = (store: ProjectStore, ref: RegionRef, beats: number): void =>
  editMusic(store, ref, `Set the length to ${number(beats, 'The length')} beats`, m => ({ ...m, beats }));

/** Set where the loop returns to (beats), or `undefined` for the start. */
export function setLoopStart(store: ProjectStore, ref: RegionRef, loopStart: number | undefined): void {
  editMusic(store, ref, loopStart === undefined ? 'Loop from the start' : `Loop from beat ${number(loopStart, 'The loop point')}`, m => {
    const { loopStart: _old, ...rest } = m;
    return loopStart === undefined || loopStart === 0 ? rest : { ...rest, loopStart };
  });
}

/** Set the scale every pitched note must belong to (such as 'D phrygian'), or `undefined` for none. Refused when a note is outside it. */
export function setScale(store: ProjectStore, ref: RegionRef, scale: string | undefined): void {
  editMusic(store, ref, scale === undefined ? 'Allow any pitch' : `Keep to ${scale}`, m => {
    const { scale: _old, ...rest } = m;
    return scale === undefined ? rest : { ...rest, scale };
  });
}

const voiceAt = (m: RegionMusic, i: number): MusicVoice => {
  const v = m.voices[i];
  if (!v) throw new Error(`There is no voice ${i + 1}; the music has ${m.voices.length}.`);
  return v;
};

const replaceVoice = (m: RegionMusic, i: number, next: MusicVoice): RegionMusic => ({ ...m, voices: m.voices.map((v, k) => (k === i ? next : v)) });

/** Add a voice at the end (the last to join as the player explores). A pitched voice starts with one note; a noise voice with a short tick. */
export function addVoice(store: ProjectStore, ref: RegionRef, wave: MusicVoice['wave']): void {
  if (!MUSIC_WAVES.includes(wave)) throw new Error(`A voice is one of ${MUSIC_WAVES.join(', ')}.`);
  editMusic(store, ref, `Add a ${wave} voice`, m => {
    if (m.voices.length >= MUSIC_LIMITS.maxVoices) throw new Error(`Music has at most ${MUSIC_LIMITS.maxVoices} voices.`);
    let n = m.voices.length + 1;
    while (m.voices.some(v => v.name === `voice-${n}`)) n++;
    const tonic = m.scale === undefined ? 'C' : m.scale.split(' ')[0]!;
    const notes: MusicNote[] = wave === 'noise' ? [{ at: 0, length: 0.1 }] : [{ at: 0, length: 1, pitch: `${tonic}4` }];
    return { ...m, voices: [...m.voices, { name: `voice-${n}`, wave, volume: 0.3, envelope: DEFAULT_ENVELOPE, notes }] };
  });
}

export function removeVoice(store: ProjectStore, ref: RegionRef, index: number): void {
  editMusic(store, ref, `Remove voice ${index + 1}`, m => {
    voiceAt(m, index);
    if (m.voices.length === 1) throw new Error('Music needs at least one voice.');
    return { ...m, voices: m.voices.filter((_, k) => k !== index) };
  });
}

/** Move a voice to a new place in the order they join: the first is the foundation that always plays. */
export function moveVoice(store: ProjectStore, ref: RegionRef, from: number, to: number): void {
  editMusic(store, ref, `Move voice ${from + 1} to place ${to + 1}`, m => {
    voiceAt(m, from);
    if (!Number.isInteger(to) || to < 0 || to >= m.voices.length) throw new Error(`There is no place ${to + 1}; the music has ${m.voices.length} voices.`);
    const voices = m.voices.slice();
    voices.splice(to, 0, ...voices.splice(from, 1));
    return { ...m, voices };
  });
}

export interface VoiceChange {
  readonly name?: string;
  readonly wave?: MusicVoice['wave'];
  readonly volume?: number;
  readonly envelope?: Partial<MusicEnvelope>;
}

/** Change a voice's name, wave, volume or envelope. A pitched voice made noise loses its pitches, and a noise voice made pitched takes middle C, so the voice stays valid. */
export function updateVoice(store: ProjectStore, ref: RegionRef, index: number, change: VoiceChange): void {
  editMusic(store, ref, `Change voice ${index + 1}`, m => {
    const v = voiceAt(m, index);
    let next: MusicVoice = { ...v, ...(change.name === undefined ? {} : { name: change.name }), ...(change.volume === undefined ? {} : { volume: change.volume }) };
    if (change.envelope !== undefined) next = { ...next, envelope: { ...(v.envelope ?? DEFAULT_ENVELOPE), ...change.envelope } };
    if (change.wave !== undefined && change.wave !== v.wave) {
      const notes = voiceNotes(v);
      const toNoise = change.wave === 'noise';
      const { sequence: _s, start: _t, ...rest } = next;
      next = { ...rest, wave: change.wave, notes: notes.map(n => (toNoise ? { at: n.at, length: n.length, ...(n.volume === undefined ? {} : { volume: n.volume }) } : { ...n, pitch: n.pitch ?? 'C4' })) };
    }
    return replaceVoice(m, index, next);
  });
}

/** Replace a voice's notes, whether it keeps them as notes or as a sequence (it becomes a list of notes). */
export function setVoiceNotes(store: ProjectStore, ref: RegionRef, index: number, notes: readonly MusicNote[]): void {
  editMusic(store, ref, `Change the notes of voice ${index + 1}`, m => {
    const v = voiceAt(m, index);
    const { sequence: _s, start: _t, ...rest } = v;
    return replaceVoice(m, index, { ...rest, notes: sortNotes(notes) });
  });
}

/** Add a note to a voice. */
export function addNote(store: ProjectStore, ref: RegionRef, index: number, note: MusicNote): void {
  const row = existing(store, ref);
  if (row.music === undefined) throw new Error(`${row.name} has no music of its own yet.`);
  setVoiceNotes(store, ref, index, [...voiceNotes(voiceAt(row.music, index)), note]);
}

/** Remove the note at `at` beats with the pitch `pitch` from a voice (the first that matches). */
export function removeNoteAt(store: ProjectStore, ref: RegionRef, index: number, at: number, pitch?: string | number): void {
  const row = existing(store, ref);
  if (row.music === undefined) throw new Error(`${row.name} has no music of its own yet.`);
  const notes = voiceNotes(voiceAt(row.music, index));
  const hit = notes.findIndex(n => n.at === at && (pitch === undefined || n.pitch === pitch));
  if (hit < 0) throw new Error(`Voice ${index + 1} has no note at beat ${at}.`);
  setVoiceNotes(store, ref, index, notes.filter((_, k) => k !== hit));
}

// ---- notes ----

const sortNotes = (notes: readonly MusicNote[]): MusicNote[] => notes.slice().sort((a, b) => a.at - b.at || compare(a.pitch, b.pitch));
const compare = (a: string | number | undefined, b: string | number | undefined): number => (midiOf(a) ?? 0) - (midiOf(b) ?? 0);

/** The notes of a voice, whichever way it keeps them: a sequence is laid out from its start, rests skipped. */
export function voiceNotes(voice: MusicVoice): MusicNote[] {
  if (voice.sequence === undefined) return (voice.notes ?? []).map(n => ({ ...n }));
  const out: MusicNote[] = [];
  let at = voice.start ?? 0;
  for (const [pitch, length] of voice.sequence) {
    if (pitch !== null) out.push({ at, length, pitch });
    at += length;
  }
  return out;
}

const SEMITONE: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The MIDI number of a note name (C4 is 60) or of a frequency (the nearest note); null for anything else. */
export function midiOf(pitch: string | number | undefined): number | null {
  if (typeof pitch === 'number') return pitch > 0 ? Math.round(69 + 12 * Math.log2(pitch / 440)) : null;
  const m = typeof pitch === 'string' ? /^([A-G])([#b]?)(-?\d)$/.exec(pitch) : null;
  return m ? 12 * (Number(m[3]) + 1) + SEMITONE[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : null;
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/** The name of a MIDI number, with sharps (60 is C4). */
export const noteName = (midi: number): string => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

/** The scales the validator knows, as `<root> <name>` choices for a picker, for every root. */
export const SCALE_NAMES: readonly string[] = Object.keys(SCALES);
export const ROOTS: readonly string[] = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** The MIDI numbers from `low` to `high` that belong to the scale (all of them when it is undefined): the rows of a piano roll. */
export function rollRows(scale: string | undefined, low: number, high: number): number[] {
  const classes = scale === undefined ? null : scaleClasses(scale);
  const out: number[] = [];
  for (let midi = high; midi >= low; midi--) if (classes === null || classes.has(((midi % 12) + 12) % 12)) out.push(midi);
  return out;
}

/** The pitch range of a voice's notes as whole octaves from C (at least two), with a default for a voice with no pitched notes: the rows a piano roll shows. */
export function voiceRange(notes: readonly MusicNote[]): { low: number; high: number } {
  const midis = notes.map(n => midiOf(n.pitch)).filter((m): m is number => m !== null);
  if (midis.length === 0) return { low: 48, high: 71 };
  const low = Math.max(12, Math.floor(Math.min(...midis) / 12) * 12);
  const high = Math.min(119, Math.max(Math.floor(Math.max(...midis) / 12) * 12 + 11, low + 23));
  return { low, high };
}

/** The notes of a voice as one line each, `beat length pitch [volume]`, for editing as text; a noise note has no pitch. */
export function notesText(notes: readonly MusicNote[]): string {
  return notes.map(n => [n.at, n.length, ...(n.pitch === undefined ? [] : [n.pitch]), ...(n.volume === undefined ? [] : [`x${n.volume}`])].join(' ')).join('\n');
}

/**
 * The notes written by `notesText`: a line is `beat length pitch` (a note name such as `C4` or `Eb2`, or hertz) with an optional `x0.5` for
 * the note's own volume, and a noise note leaves the pitch out. Blank lines and anything after `#` are ignored. Throws a sentence naming the line.
 */
export function parseNotes(text: string, noise = false): MusicNote[] {
  const out: MusicNote[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim();
    if (line === '') return;
    const where = `Line ${i + 1}`;
    const words = line.split(/\s+/);
    const volume = words.length > 2 && /^x/.test(words[words.length - 1]!) ? words.pop()!.slice(1) : undefined;
    const [at, length, pitch, extra] = words;
    if (at === undefined || length === undefined || extra !== undefined) throw new Error(`${where}: write a note as the beat, the length${noise ? '' : ', the pitch'} and, if it differs, x and its volume: '${noise ? '2 0.25' : '2 0.5 C4 x0.8'}'.`);
    const num = (s: string, what: string): number => {
      const n = Number(s);
      if (!Number.isFinite(n)) throw new Error(`${where}: ${what} '${s}' is not a number.`);
      return n;
    };
    const note: { at: number; length: number; pitch?: string | number; volume?: number } = { at: num(at, 'the beat'), length: num(length, 'the length') };
    if (noise) {
      if (pitch !== undefined) throw new Error(`${where}: a noise voice has no pitch.`);
    } else {
      if (pitch === undefined) throw new Error(`${where}: this voice needs a pitch, such as C4 or Eb2.`);
      note.pitch = pitchClass(pitch) !== null ? pitch : num(pitch, 'the pitch');
    }
    if (volume !== undefined) note.volume = num(volume, 'the volume');
    out.push(note);
  });
  return out;
}

// ---- what is heard ----

/** What a listener hears at an exploration value: the reveal's stage and the sound it asks for, and which voices of the music are playing. */
export interface Hearing {
  readonly stage: string;
  readonly sound: RevealSound;
  /** Names of the voices that play, in the order they joined. */
  readonly playing: readonly string[];
  /** Names of the voices still waiting to join as the player explores. */
  readonly waiting: readonly string[];
}

export function hearingAt(tune: Tune, exploration: number, tuning?: RevealTuning): Hearing {
  const sound = soundFor(exploration, tuning);
  const names = tune.voices.map(v => v.name);
  return { stage: stageOf(exploration, tuning), sound, playing: names.slice(0, sound.voices), waiting: names.slice(sound.voices) };
}

/** The exploration at which each voice joins, from the stages' voice counts: the foundation at 0, the others at the first stage that lets their number in. */
export function joinPoints(tune: Tune, tuning?: RevealTuning): { name: string; exploration: number }[] {
  return tune.voices.map((v, i) => {
    for (let e = 0; e <= 1.0001; e += 0.005) if (soundFor(Math.min(1, e), tuning).voices > i) return { name: v.name, exploration: Math.round(Math.min(1, e) * 1000) / 1000 };
    return { name: v.name, exploration: 1 };
  });
}

/** The stage names in order, for the slider's labels. */
export const STAGE_NAMES: readonly string[] = REVEAL_STAGES.map(s => s.name);

// ---- cues ----

export interface CueSummary {
  readonly name: string;
  readonly voices: number;
  readonly notes: number;
  /** Seconds until the last note has finished sounding, release included. */
  readonly seconds: number;
  readonly waves: readonly string[];
}

/** Every built-in cue with what it holds, for the list the workshop lets a creator play. */
export function cueSummaries(): CueSummary[] {
  return CUE_NAMES.map(name => {
    const cue = cueByName(name);
    const x = expandCue(cue);
    return { name, voices: cue.voices.length, notes: x.events.length, seconds: Math.round(x.length * 1000) / 1000, waves: [...new Set(cue.voices.map(v => v.wave))] };
  });
}

// ---- checking without speakers ----

export interface MusicReport {
  readonly rendered: Rendered;
  /** The loudest sample; above 1 is clipping. */
  readonly peak: number;
  readonly clipped: number;
  readonly seconds: number;
  readonly voices: number;
  /** Seconds of one pass of the loop, which is when the next pass begins. */
  readonly loopSeconds: number;
}

/** Renders a tune to samples at an exploration value and reports what a person would check by ear: how long, how loud, whether it clips, how many voices. */
export function checkMusic(tune: Tune, options: RenderOptions = {}): MusicReport {
  const rendered = renderTunePcm(tune, options);
  return { rendered, peak: rendered.peak, clipped: rendered.clipped, seconds: rendered.seconds, voices: rendered.sound.voices, loopSeconds: ((tune.beats - tune.loopStart) * 60) / tune.tempo };
}
