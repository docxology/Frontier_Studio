// Rendering music to samples without a Web Audio context, so it can be checked in Node and written to a file: the notes of a tune at an
// exploration value (the voices that value lets in, the low-pass it asks for, the shimmer of a fully explored place) become mono samples,
// and the samples become a WAV file's bytes. The notes, the envelopes, the music level and the noise are the engine's own (score.ts,
// engine.ts); what differs is the filter, which here is a one-pole low-pass at the same cutoff, not the browser's biquad, so a render is
// a faithful check of what is played and when, how loud and how bright, not a recording of what a browser would output. Pure: no clock,
// no random numbers, the same inputs give the same bytes.

import { DEFAULT_TUNING,                   } from '../reveal/reveal.js';
import { MUSIC_LEVEL, NOISE_SEED, SHIMMER_LEVEL } from './engine.js';
import { soundFor,                  } from './reveal.js';
import { SHIMMER, expandTune,                               } from './score.js';

                                
                                                                                                                  
                               
                                                                                                                         
                                
                                 
                                                                                                           
                           
 

                           
                                                                                                                                    
                                 
                              
                                                       
                              
                                            
                           
                                   
                           
                                                  
                        
 

/** The engine's second of white noise, at a sample rate. */
function noiseSecond(sampleRate        )               {
  const data = new Float32Array(sampleRate);
  let seed = NOISE_SEED;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed / 0x80000000 - 1;
  }
  return data;
}

/** The level of a note's envelope `u` seconds after it starts, 0 to its peak: the ramps the engine schedules. */
function level(ev               , u        )         {
  const sustained = ev.peak * ev.sustain;
  if (u < 0) return 0;
  if (u < ev.attack) return ev.attack === 0 ? ev.peak : ev.peak * (u / ev.attack);
  if (u < ev.attack + ev.decay) return ev.peak + (sustained - ev.peak) * ((u - ev.attack) / ev.decay);
  if (u <= ev.duration) return sustained;
  const r = u - ev.duration;
  return r < ev.release ? sustained * (1 - r / ev.release) : 0;
}

/** Adds one note into `out` at `gain`, from `offset` seconds. */
function mixNote(out              , ev               , offset        , gain        , sampleRate        , noise              )       {
  const first = Math.max(0, Math.floor((offset + ev.time) * sampleRate));
  const last = Math.min(out.length, Math.ceil((offset + ev.time + ev.duration + ev.release) * sampleRate));
  const step = ev.freq / sampleRate;
  for (let i = first; i < last; i++) {
    const n = i - Math.floor((offset + ev.time) * sampleRate);
    const amp = level(ev, n / sampleRate) * gain;
    if (amp === 0) continue;
    let wave        ;
    if (ev.wave === 'noise') wave = noise[n % noise.length] ;
    else {
      const phase = (n * step) % 1;
      wave = ev.wave === 'square' ? (phase < 0.5 ? 1 : -1) : ev.wave === 'saw' ? 2 * phase - 1 : 1 - 4 * Math.abs(phase - 0.5);
    }
    out[i]  += wave * amp;
  }
}

/** Renders `passes` passes of a tune at an exploration value to mono samples. The first voice always plays; the others, the low-pass and the shimmer follow `soundFor`. */
export function renderTunePcm(tune      , options                = {})           {
  const sampleRate = options.sampleRate ?? 22050;
  const exploration = options.exploration ?? 1;
  const passes = options.passes ?? 2;
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96000) throw new Error(`A sample rate is a whole number from 8000 to 96000, not ${sampleRate}.`);
  if (!(exploration >= 0 && exploration <= 1)) throw new Error(`Exploration is a number from 0 to 1, not ${exploration}.`);
  if (!Number.isInteger(passes) || passes < 1 || passes > 8) throw new Error(`The passes to render are a whole number from 1 to 8, not ${passes}.`);
  const sound = soundFor(exploration, options.tuning ?? DEFAULT_TUNING);
  const body = expandTune(tune, passes, sound.voices);
  const seconds = body.length;
  const out = new Float32Array(Math.ceil(seconds * sampleRate) + 1);
  const noise = noiseSecond(sampleRate);
  for (const ev of body.events) mixNote(out, ev, 0, MUSIC_LEVEL, sampleRate, noise);
  if (sound.shimmer > 0) {
    // The shimmer plays beside the music for as long as the music does, in whole passes of its own.
    const per = (60 / SHIMMER.tempo) * SHIMMER.beats;
    const shimmer = expandTune(SHIMMER, Math.max(1, Math.ceil(seconds / per)));
    for (const ev of shimmer.events) mixNote(out, ev, 0, SHIMMER_LEVEL * sound.shimmer, sampleRate, noise);
  }
  // The reveal's low-pass: one pole at the cutoff, unless it is out of the audible way.
  if (sound.cutoff < sampleRate / 2) {
    const a = 1 - Math.exp((-2 * Math.PI * sound.cutoff) / sampleRate);
    let y = 0;
    for (let i = 0; i < out.length; i++) out[i] = y += a * (out[i]  - y);
  }
  let peak = 0;
  let clipped = 0;
  for (const v of out) {
    const m = Math.abs(v);
    if (m > peak) peak = m;
    if (m > 1) clipped++;
  }
  return { samples: out, sampleRate, sound, seconds, clipped, peak };
}

/** A 16-bit mono PCM WAV file holding the samples, clamped to full scale. */
export function encodeWav(samples              , sampleRate        )             {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (at        , s        )       => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true));
  return bytes;
}

/** Reads a WAV file made by `encodeWav` back into samples; throws a sentence for any other file. */
export function decodeWav(bytes            )                                                {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at        )         => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data') throw new Error('This is not a WAV file made by the studio: 16-bit mono PCM with a 44-byte header is expected.');
  if (view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 1 || view.getUint16(34, true) !== 16) throw new Error('Only 16-bit mono PCM WAV files can be read here.');
  const count = view.getUint32(40, true) / 2;
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) samples[i] = view.getInt16(44 + i * 2, true) / 32767;
  return { samples, sampleRate: view.getUint32(24, true) };
}
