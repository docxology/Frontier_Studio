// Sound and music as data, and the pure functions that expand them into a flat list of
// scheduled notes. Nothing here touches the browser or any clock, so Node tests it.
//
// A Voice is one instrument playing a list of notes. A Cue is a few voices measured in
// seconds. A Tune is voices measured in beats, with a tempo and a loop point. The order of
// a tune's voices is the order they enter: the first is the foundation and later voices
// can be switched on one by one (see `voices` in expandTunePass).

import { DEFAULT_ENVELOPE,                   musicProblems } from '../core/music.js';

                                                           
export const WAVES                  = ['square', 'triangle', 'saw', 'noise'];

/** A frequency in hertz, or a note name such as 'C4', 'F#3', 'Eb2' (A4 is 440 Hz). */
                                    

                           
                                                          
                          
                                                              
                         
                                                                
                           
                                                        
                           
 

                       
                                                 
                      
                                                  
                          
                                                                
                         
                                                                
                           
 

                        
                        
                      
                
                          
                              
                                  
 

/** A short effect. Its notes are in seconds. */
                      
                        
                                    
 

/** Looping music. Its notes are in beats. */
                       
                        
                          
                         
                                      
                         
                                                                                              
                             
                           
                                    
 

/** One note, placed in time and ready to play. Times are in seconds from the start of the expansion. */
                                
                        
                            
                            
                        
                      
                                           
                        
                          
                         
                           
                           
                                               
                         
 

                            
                                            
                                                                             
                          
 

const SEMITONES                                   = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Equal-tempered frequency of a note name or a plain number of hertz. */
export function noteFrequency(pitch       )         {
  if (typeof pitch === 'number') {
    if (!(pitch > 0) || !Number.isFinite(pitch)) throw new Error(`A frequency must be a positive number of hertz, not ${pitch}.`);
    return pitch;
  }
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(pitch);
  if (!m) throw new Error(`'${pitch}' is not a note name; use a letter A-G, an optional # or b, and an octave, like 'C4' or 'Eb2'.`);
  const midi = 12 * (Number(m[3]) + 1) + SEMITONES[m[1] ]  + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Notes of equal length one after the other from `start`; a null pitch is a rest. */
export function run(start        , step        , pitches                             , volume         )         {
  const notes         = [];
  pitches.forEach((pitch, i) => {
    if (pitch !== null) notes.push({ at: start + i * step, length: step, pitch, ...(volume === undefined ? {} : { volume }) });
  });
  return notes;
}

/** Notes of differing lengths one after the other from `start`: [pitch or null for a rest, length]. */
export function seq(start        , items                                                )         {
  const notes         = [];
  let at = start;
  for (const [pitch, length] of items) {
    if (pitch !== null) notes.push({ at, length, pitch });
    at += length;
  }
  return notes;
}

/** One chord per bar broken into a pattern: `pattern` holds indices into the chord, one per step of a bar. */
export function arpeggio(start        , chords                                 , pattern                   , step        )         {
  const notes         = [];
  chords.forEach((chord, bar) => {
    pattern.forEach((index, i) => {
      const pitch = chord[index];
      if (pitch === undefined) throw new Error(`The arpeggio pattern asks for chord note ${index} but bar ${bar} has ${chord.length}.`);
      notes.push({ at: start + (bar * pattern.length + i) * step, length: step, pitch });
    });
  });
  return notes;
}

function checkVoice(voice       , where        )       {
  const label = `${where} voice '${voice.name}'`;
  if (!WAVES.includes(voice.wave)) throw new Error(`${label}: '${voice.wave}' is not a waveform (${WAVES.join(', ')}).`);
  if (!(voice.volume >= 0 && voice.volume <= 1)) throw new Error(`${label}: volume ${voice.volume} is outside 0 to 1.`);
  const e = voice.envelope;
  if (!(e.attack >= 0.002)) throw new Error(`${label}: attack must be at least 0.002 seconds so notes do not click.`);
  if (!(e.decay >= 0) || !(e.release >= 0.005)) throw new Error(`${label}: decay must be 0 or more and release at least 0.005 seconds.`);
  if (!(e.sustain >= 0 && e.sustain <= 1)) throw new Error(`${label}: sustain ${e.sustain} is outside 0 to 1.`);
  for (const n of voice.notes) {
    if (!(n.at >= 0) || !(n.length > 0)) throw new Error(`${label}: a note at ${n.at} of length ${n.length} must start at 0 or later and last longer than 0.`);
    if (n.volume !== undefined && !(n.volume >= 0 && n.volume <= 1)) throw new Error(`${label}: a note volume of ${n.volume} is outside 0 to 1.`);
    if (voice.wave !== 'noise' && n.pitch === undefined) throw new Error(`${label}: the note at ${n.at} has no pitch.`);
  }
}

/** Throw a sentence for the first thing wrong with a tune; return it otherwise. */
export function checkTune(tune      )       {
  if (!(tune.tempo > 0)) throw new Error(`Tune '${tune.name}': the tempo must be above 0.`);
  if (!(tune.beats > 0) || !(tune.loopStart >= 0 && tune.loopStart < tune.beats)) throw new Error(`Tune '${tune.name}': the loop point ${tune.loopStart} must lie inside its ${tune.beats} beats.`);
  for (const voice of tune.voices) {
    checkVoice(voice, `Tune '${tune.name}'`);
    for (const n of voice.notes) {
      if (n.at + n.length > tune.beats + 1e-9) throw new Error(`Tune '${tune.name}' voice '${voice.name}': the note at beat ${n.at} runs past the end (${tune.beats}).`);
      if (n.at < tune.loopStart && n.at + n.length > tune.loopStart + 1e-9) throw new Error(`Tune '${tune.name}' voice '${voice.name}': the note at beat ${n.at} crosses the loop point.`);
    }
  }
  return tune;
}

function expandVoices(voices                  , secondsPerUnit        , from        , to        )            {
  const events                  = [];
  voices.forEach((voice, index) => {
    const e = voice.envelope;
    for (const n of voice.notes) {
      if (n.at < from - 1e-9 || n.at >= to - 1e-9) continue;
      const duration = n.length * secondsPerUnit;
      const attack = Math.min(e.attack, duration / 2);
      events.push({
        time: (n.at - from) * secondsPerUnit,
        duration,
        freq: voice.wave === 'noise' ? 0 : noteFrequency(n.pitch ),
        wave: voice.wave,
        peak: voice.volume * (n.volume ?? 1),
        attack,
        decay: Math.min(e.decay, duration - attack),
        sustain: e.sustain,
        release: e.release,
        voice: index,
      });
    }
  });
  events.sort((a, b) => a.time - b.time || a.voice - b.voice || a.freq - b.freq);
  const length = events.reduce((end, ev) => Math.max(end, ev.time + ev.duration + ev.release), 0);
  return { events, length };
}

/** A cue as a flat, time-sorted list of notes. Seconds. */
export function expandCue(cue     )            {
  for (const voice of cue.voices) checkVoice(voice, `Cue '${cue.name}'`);
  return expandVoices(cue.voices, 1, 0, Infinity);
}

/**
 * One pass of a tune, with times counted from the pass's start. The first pass (0) runs from
 * beat 0 to the end; every later pass runs from the loop point to the end. `voices` keeps only
 * the first that many voices. `length` is the pass's span in seconds, which is when the next
 * pass begins; a release that rings past it simply overlaps the next pass.
 */
export function expandTunePass(tune      , pass        , voices         = Infinity)                                        {
  checkTune(tune);
  if (!Number.isInteger(pass) || pass < 0) throw new Error(`A pass number is a whole number from 0, not ${pass}.`);
  const spb = 60 / tune.tempo;
  const from = pass === 0 ? 0 : tune.loopStart;
  const body = expandVoices(tune.voices.slice(0, Math.max(0, voices)), spb, from, tune.beats);
  return { ...body, span: (tune.beats - from) * spb };
}

/** Several passes laid end to end as one list, for inspection and tests. */
export function expandTune(tune      , passes        , voices         = Infinity)            {
  const events                  = [];
  let offset = 0;
  let length = 0;
  for (let p = 0; p < passes; p++) {
    const pass = expandTunePass(tune, p, voices);
    for (const ev of pass.events) events.push({ ...ev, time: ev.time + offset });
    length = Math.max(length, offset + pass.length);
    offset += pass.span;
  }
  events.sort((a, b) => a.time - b.time || a.voice - b.voice || a.freq - b.freq);
  return { events, length };
}

/** The level of one note's envelope at `t` seconds, 0 to its peak. */
function levelAt(ev               , t        )         {
  const u = t - ev.time;
  if (u < 0) return 0;
  const sustained = ev.peak * ev.sustain;
  if (u < ev.attack) return ev.peak * (u / ev.attack);
  if (u < ev.attack + ev.decay) return ev.peak + (sustained - ev.peak) * ((u - ev.attack) / ev.decay);
  if (u <= ev.duration) return sustained;
  const r = u - ev.duration;
  return r < ev.release ? sustained * (1 - r / ev.release) : 0;
}

/**
 * The most the notes can add up to at one moment, taking every note at its envelope level:
 * an upper bound on the mix before bus gains (it assumes every wave peaks together).
 */
export function worstOverlap(events                          )         {
  let worst = 0;
  for (const ev of events) {
    for (const t of [ev.time + ev.attack, ev.time + ev.attack + ev.decay, ev.time + ev.duration]) {
      worst = Math.max(worst, events.reduce((sum, other) => sum + levelAt(other, t), 0));
    }
  }
  return worst;
}

const soft = (attack        , decay        , sustain        , release        )           => ({ attack, decay, sustain, release });

// Sound effects. Original: each is a handful of notes chosen here, rising with the reveal.

export const CUES                                = {
  'view-switch': {
    name: 'view-switch',
    voices: [{ name: 'flip', wave: 'square', volume: 0.2, envelope: soft(0.003, 0.03, 0.5, 0.04), notes: seq(0, [['D5', 0.05], ['A5', 0.09]]) }],
  },
  'beacon-lit': {
    name: 'beacon-lit',
    voices: [
      { name: 'rise', wave: 'triangle', volume: 0.4, envelope: soft(0.005, 0.08, 0.6, 0.25), notes: seq(0, [['C4', 0.1], ['G4', 0.1], ['C5', 0.1], ['E5', 0.1], ['G5', 0.3]]) },
      { name: 'glint', wave: 'square', volume: 0.12, envelope: soft(0.003, 0.05, 0.3, 0.3), notes: seq(0.3, [['C6', 0.05], ['E6', 0.05], ['G6', 0.25]]) },
    ],
  },
  'stage-sketch': {
    name: 'stage-sketch',
    voices: [{ name: 'tap', wave: 'triangle', volume: 0.3, envelope: soft(0.004, 0.05, 0.5, 0.12), notes: seq(0, [['E5', 0.14]]) }],
  },
  'stage-mono': {
    name: 'stage-mono',
    voices: [{ name: 'step', wave: 'triangle', volume: 0.32, envelope: soft(0.004, 0.05, 0.5, 0.14), notes: seq(0, [['G5', 0.1], ['B5', 0.16]]) }],
  },
  'stage-spectrum': {
    name: 'stage-spectrum',
    voices: [
      { name: 'arp', wave: 'triangle', volume: 0.34, envelope: soft(0.004, 0.06, 0.5, 0.16), notes: seq(0, [['B5', 0.08], ['D6', 0.08], ['F#6', 0.2]]) },
      { name: 'tint', wave: 'square', volume: 0.1, envelope: soft(0.003, 0.05, 0.3, 0.18), notes: seq(0.16, [['D6', 0.2]]) },
    ],
  },
  'stage-metallic': {
    name: 'stage-metallic',
    voices: [
      { name: 'arp', wave: 'triangle', volume: 0.34, envelope: soft(0.004, 0.06, 0.5, 0.2), notes: seq(0, [['D6', 0.07], ['F#6', 0.07], ['A6', 0.07], ['D7', 0.3]]) },
      { name: 'shine', wave: 'saw', volume: 0.08, envelope: soft(0.01, 0.1, 0.4, 0.3), notes: seq(0.14, [['A6', 0.07], ['D7', 0.4]]) },
    ],
  },
  'region-enter': {
    name: 'region-enter',
    voices: [{ name: 'swell', wave: 'triangle', volume: 0.3, envelope: soft(0.05, 0.1, 0.7, 0.3), notes: seq(0, [['G4', 0.2], ['C5', 0.35]]) }],
  },
  'dialogue-tick': {
    name: 'dialogue-tick',
    voices: [{ name: 'tick', wave: 'square', volume: 0.12, envelope: soft(0.002, 0.01, 0.4, 0.01), notes: seq(0, [['A5', 0.03]]) }],
  },
};

export const CUE_NAMES                    = Object.keys(CUES);

export function cueByName(name        )      {
  const cue = Object.hasOwn(CUES, name) ? CUES[name] : undefined;
  if (!cue) throw new Error(`There is no sound cue named '${name}'. The cues are ${CUE_NAMES.join(', ')}.`);
  return cue;
}

// Music, one short loop per region, in turn. Voices are listed in the order they should
// enter: foundation first, then harmony, melody and percussion.

const OPEN       = {
  // Open: green, open and unhurried. C major, a plain bass walking under a rocking arpeggio.
  name: 'open',
  tempo: 96,
  beats: 16,
  loopStart: 0,
  voices: [
    { name: 'bass', wave: 'triangle', volume: 0.5, envelope: soft(0.01, 0.1, 0.8, 0.15), notes: seq(0, [['C3', 2], ['G2', 2], ['A2', 2], ['E3', 2], ['F2', 2], ['C3', 2], ['G2', 2], ['D3', 2]]) },
    { name: 'harmony', wave: 'square', volume: 0.14, envelope: soft(0.005, 0.08, 0.4, 0.08), notes: arpeggio(0, [['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4']], [0, 1, 2, 1, 0, 1, 2, 1], 0.5) },
    { name: 'melody', wave: 'triangle', volume: 0.42, envelope: soft(0.02, 0.1, 0.7, 0.2), notes: seq(0, [['E5', 1], ['G5', 1], ['A5', 2], ['G5', 1.5], ['E5', 0.5], ['D5', 2], ['C5', 1], ['D5', 1], ['E5', 1], ['G5', 1], ['E5', 2], [null, 2]]) },
    { name: 'dew', wave: 'noise', volume: 0.1, envelope: soft(0.003, 0.02, 0.2, 0.04), notes: Array.from({ length: 8 }, (_, k) => ({ at: 2 * k + 0.5, length: 0.08 })) },
  ],
};

const STILL       = {
  // Still: cool, slow and wide. A minor, a long pad, a bell-like melody and a wash like a lake edge.
  name: 'still',
  tempo: 72,
  beats: 16,
  loopStart: 0,
  voices: [
    { name: 'bass', wave: 'triangle', volume: 0.5, envelope: soft(0.05, 0.2, 0.85, 0.4), notes: seq(0, [['A2', 4], ['F2', 4], ['G2', 4], ['E2', 4]]) },
    { name: 'pad', wave: 'saw', volume: 0.06, envelope: soft(0.4, 0.4, 0.8, 0.6), notes: [
      ...['A3', 'C4', 'E4'].map(pitch => ({ at: 0, length: 4, pitch })),
      ...['F3', 'A3', 'C4'].map(pitch => ({ at: 4, length: 4, pitch })),
      ...['G3', 'B3', 'D4'].map(pitch => ({ at: 8, length: 4, pitch })),
      ...['E3', 'G#3', 'B3'].map(pitch => ({ at: 12, length: 4, pitch })),
    ] },
    { name: 'bells', wave: 'triangle', volume: 0.38, envelope: soft(0.004, 0.4, 0.15, 0.5), notes: seq(0, [['E5', 1.5], ['D5', 0.5], ['C5', 2], ['C5', 1], ['A4', 3], ['B4', 2], ['D5', 2], ['E5', 3], [null, 1]]) },
    { name: 'wash', wave: 'noise', volume: 0.07, envelope: soft(1.2, 0.5, 0.6, 1), notes: [0, 4, 8, 12].map(at => ({ at, length: 3 })) },
  ],
};

const WARM       = {
  // Warm: warm and driving. D phrygian, a bar of bass and drum as an intro, then a four-bar loop.
  name: 'warm',
  tempo: 132,
  beats: 20,
  loopStart: 4,
  voices: [
    { name: 'bass', wave: 'saw', volume: 0.3, envelope: soft(0.004, 0.05, 0.6, 0.05), notes: [
      ...run(0, 0.5, ['D2', null, 'D2', null, 'D2', null, 'D2', 'D2']),
      ...run(4, 0.5, ['D2', 'D2', 'D3', 'D2', 'D2', 'D3', 'D2', 'Eb3']),
      ...run(8, 0.5, ['Eb2', 'Eb2', 'Eb3', 'Eb2', 'Eb2', 'Eb3', 'Eb2', 'F3']),
      ...run(12, 0.5, ['D2', 'D2', 'D3', 'D2', 'D2', 'D3', 'C3', 'C3']),
      ...run(16, 0.5, ['Bb1', 'Bb1', 'Bb2', 'Bb1', 'A1', 'A1', 'A2', 'A1']),
    ] },
    { name: 'drums', wave: 'noise', volume: 0.2, envelope: soft(0.002, 0.04, 0.3, 0.03), notes: [
      ...Array.from({ length: 20 }, (_, k) => ({ at: k + 0.5, length: 0.04, volume: 0.4 })),
      ...Array.from({ length: 10 }, (_, k) => ({ at: 2 * k + 1, length: 0.12 })),
    ].sort((a, b) => a.at - b.at) },
    { name: 'harmony', wave: 'square', volume: 0.13, envelope: soft(0.004, 0.06, 0.4, 0.05), notes: arpeggio(4, [['D4', 'F4', 'A4'], ['Eb4', 'G4', 'Bb4'], ['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4']], [0, 1, 2, 1, 0, 1, 2, 1], 0.5) },
    { name: 'lead', wave: 'saw', volume: 0.2, envelope: soft(0.01, 0.08, 0.6, 0.1), notes: seq(4, [['A5', 1], ['G5', 0.5], ['F5', 0.5], ['D5', 2], ['Bb5', 1], ['A5', 0.5], ['G5', 0.5], ['Eb5', 2], ['F5', 1], ['G5', 1], ['A5', 1], ['C6', 1], ['Bb5', 2], ['A5', 2]]) },
  ],
};

export const TUNES                  = [OPEN, STILL, WARM].map(checkTune);

/**
 * The shimmer of a fully explored place: a high, quiet arpeggio of open fifths over a pair of
 * held tones a few hertz apart, which beat slowly against each other. It belongs to no region
 * and is not in TUNES; the engine brings it in at the Metallic stage.
 */
export const SHIMMER       = checkTune({
  name: 'shimmer',
  tempo: 60,
  beats: 8,
  loopStart: 0,
  voices: [
    { name: 'glint', wave: 'triangle', volume: 0.1, envelope: soft(0.01, 0.2, 0.2, 0.6), notes: seq(0, [['D6', 1], ['A6', 1], ['D7', 1], ['A6', 1], ['E6', 1], ['B6', 1], ['E7', 1], ['B6', 1]]) },
    { name: 'veil', wave: 'triangle', volume: 0.07, envelope: soft(0.8, 0.4, 0.8, 1.2), notes: [
      ...[1174.7, 1178.4].map(pitch => ({ at: 0, length: 4, pitch })),
      ...[1318.5, 1322.4].map(pitch => ({ at: 4, length: 4, pitch })),
    ] },
  ],
});

/** The tune a region plays: regions take the tunes in turn, so a project with more regions than tunes repeats them. */
export function tuneForRegion(region        )       {
  if (!Number.isInteger(region) || region < 0) throw new Error(`A region is a whole number from 0, not ${region}.`);
  return TUNES[region % TUNES.length] ;
}

const authored = new WeakMap                   ();

/**
 * The tune a region's own `music` describes (src/core/music.ts), in the notation of the built-in ones: its voices keep their order of
 * entry, `sequence` voices are laid out with `seq`, and a voice with no envelope takes the default one. Throws every problem the music has,
 * as one sentence per line. The same music object gives the same `Tune` object each time, so the engine can tell it is already playing.
 */
export function tuneFromMusic(music             , name = 'region')       {
  const known = authored.get(music);
  if (known) return known;
  const problems = musicProblems(music, 'music');
  if (problems.length > 0) throw new Error(`The music of ${name} has ${problems.length} problem${problems.length === 1 ? '' : 's'}:\n${problems.map(p => `  ${p.path}: ${p.message}`).join('\n')}`);
  const voices          = music.voices.map(v => ({
    name: v.name,
    wave: v.wave,
    volume: v.volume,
    envelope: v.envelope ?? DEFAULT_ENVELOPE,
    notes: v.sequence ? seq(v.start ?? 0, v.sequence                                                  ) : (v.notes ?? []).map(n => ({ at: n.at, length: n.length, ...(n.pitch === undefined ? {} : { pitch: n.pitch }), ...(n.volume === undefined ? {} : { volume: n.volume }) })),
  }));
  const tune = checkTune({ name, tempo: music.tempo, beats: music.beats, loopStart: music.loopStart ?? 0, voices });
  authored.set(music, tune);
  return tune;
}

/** The tune a region plays: its own music when it has some, else the built-in one for its place in the list (`tuneForRegion`). */
export const tuneForRegionMusic = (region        , music                         )       => (music === undefined ? tuneForRegion(region) : tuneFromMusic(music, `region ${region}`));
