// Plays cues and music on a Web Audio context. The context is passed in (a real one in the
// browser, an offline one for checks, a recording fake in tests), so this file names no
// browser global. Notes become an oscillator (or looped noise) through a gain node that
// carries the envelope; buses carry volume, mute and the cross-fade between regions.

import type { EventBus } from '../sim/events.ts';
import type { SimEvent } from '../sim/state.ts';
import { cueForEvent, createRateLimiter } from './mapping.ts';
import { cueByName, expandCue, expandTunePass, tuneForRegion, type Expansion, type ScheduledNote, type Tune } from './score.ts';

export interface ParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
}
export interface NodeLike {
  connect(destination: never): unknown;
}
export interface OscillatorLike extends NodeLike {
  type: string;
  readonly frequency: ParamLike;
  start(time: number): void;
  stop(time: number): void;
}
export interface GainLike extends NodeLike {
  readonly gain: ParamLike;
}
export interface BufferSourceLike extends NodeLike {
  buffer: unknown;
  loop: boolean;
  start(time: number): void;
  stop(time: number): void;
}
export interface BufferLike {
  getChannelData(channel: number): Float32Array;
}
/** The part of AudioContext the engine uses. */
export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: string;
  readonly destination: unknown;
  resume(): unknown;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
  createBuffer(channels: number, length: number, sampleRate: number): BufferLike;
  createBufferSource(): BufferSourceLike;
}

export interface EngineOptions {
  /** Seconds between asking for a sound and its start; 0 for offline renders. Default 0.02. */
  readonly leadIn?: number;
  /** Seconds of music to keep scheduled ahead of the clock. Default 1.5. */
  readonly lookahead?: number;
  /** Seconds the old region's music takes to fade out as the new one fades in. Default 1. */
  readonly fade?: number;
}

export interface AudioEngine {
  /** Ask the browser to let sound play. Call from a key or pointer event. */
  unlock(): void;
  /** 0 to 1. */
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  /** Play a cue by name. Returns whether it sounded (false when muted or rate limited). Unknown names throw. */
  cue(name: string): boolean;
  /** Start (or cross-fade to) the music of a region. */
  enterRegion(region: number): void;
  /** How many of the music's voices play, from the next pass on. Default all. */
  setMusicVoices(count: number): void;
  /** React to one simulation event. */
  handle(event: SimEvent): void;
  /** Subscribe to every event type on the bus. Returns a function that stops it. */
  subscribe(bus: EventBus): () => void;
  /** Schedule the next stretch of music. Call a few times a second. */
  update(): void;
  /** Stop the music with a fade. */
  stopMusic(): void;
}

const SFX_LEVEL = 0.8;
const MUSIC_LEVEL = 0.5;

interface Music {
  readonly tune: Tune;
  readonly bus: GainLike;
  nextPass: number;
  nextTime: number;
}

export function createAudioEngine(ctx: AudioContextLike, options: EngineOptions = {}): AudioEngine {
  const leadIn = options.leadIn ?? 0.02;
  const lookahead = options.lookahead ?? 1.5;
  const fade = options.fade ?? 1;
  const limiter = createRateLimiter();

  const master = ctx.createGain();
  master.gain.setValueAtTime(1, ctx.currentTime);
  master.connect(ctx.destination as never);
  const sfx = ctx.createGain();
  sfx.gain.setValueAtTime(SFX_LEVEL, ctx.currentTime);
  sfx.connect(master as never);

  let volume = 1;
  let muted = false;
  let musicVoices = Infinity;
  let region: number | null = null;
  let music: Music | null = null;
  let noise: BufferLike | null = null;

  const level = () => (muted ? 0 : volume);
  const applyMaster = () => master.gain.setValueAtTime(level(), ctx.currentTime);

  const noiseBuffer = (): BufferLike => {
    if (noise) return noise;
    // One second of white noise from a fixed generator, so every run sounds the same.
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2545f491;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 0x80000000 - 1;
    }
    return (noise = buffer);
  };

  /** Put one note on `bus`, `base` seconds after the start of its expansion. */
  const play = (ev: ScheduledNote, base: number, bus: GainLike): void => {
    const start = base + ev.time;
    const hold = start + ev.duration;
    const end = hold + ev.release;
    const env = ctx.createGain();
    const sustained = ev.peak * ev.sustain;
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(ev.peak, start + ev.attack);
    env.gain.linearRampToValueAtTime(sustained, start + ev.attack + ev.decay);
    env.gain.setValueAtTime(sustained, hold);
    env.gain.linearRampToValueAtTime(0, end);
    env.connect(bus as never);
    if (ev.wave === 'noise') {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer();
      source.loop = true;
      source.connect(env as never);
      source.start(start);
      source.stop(end + 0.01);
    } else {
      const osc = ctx.createOscillator();
      osc.type = ev.wave === 'saw' ? 'sawtooth' : ev.wave;
      osc.frequency.value = ev.freq;
      osc.connect(env as never);
      osc.start(start);
      osc.stop(end + 0.01);
    }
  };

  const playAll = (expansion: Expansion, base: number, bus: GainLike) => {
    for (const ev of expansion.events) play(ev, base, bus);
  };

  const schedule = () => {
    if (!music || muted) return;
    while (music.nextTime < ctx.currentTime + lookahead) {
      const pass = expandTunePass(music.tune, music.nextPass, musicVoices);
      playAll(pass, music.nextTime, music.bus);
      music.nextTime += pass.span;
      music.nextPass += 1;
    }
  };

  const fadeOut = (m: Music) => {
    const now = ctx.currentTime;
    m.bus.gain.setValueAtTime(MUSIC_LEVEL, now);
    m.bus.gain.linearRampToValueAtTime(0, now + fade);
  };

  const startMusic = (tune: Tune) => {
    const bus = ctx.createGain();
    const now = ctx.currentTime;
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(MUSIC_LEVEL, now + fade);
    bus.connect(master as never);
    music = { tune, bus, nextPass: 0, nextTime: now + leadIn };
    schedule();
  };

  const engine: AudioEngine = {
    unlock() {
      if (ctx.state === 'suspended') ctx.resume();
    },
    setVolume(v) {
      if (!(v >= 0 && v <= 1)) throw new Error(`Volume is 0 to 1, not ${v}.`);
      volume = v;
      applyMaster();
    },
    setMuted(m) {
      if (m === muted) return;
      muted = m;
      applyMaster();
      if (m) {
        if (music) fadeOut(music);
        music = null;
      } else if (region !== null) startMusic(tuneForRegion(region));
    },
    cue(name) {
      const cue = cueByName(name);
      if (muted || !limiter.allow(name, ctx.currentTime)) return false;
      playAll(expandCue(cue), ctx.currentTime + leadIn, sfx);
      return true;
    },
    enterRegion(next) {
      region = next;
      if (muted) return;
      const tune = tuneForRegion(next);
      if (music?.tune === tune) return;
      if (music) fadeOut(music);
      startMusic(tune);
    },
    setMusicVoices(count) {
      if (!(count >= 0)) throw new Error(`A voice count is 0 or more, not ${count}.`);
      musicVoices = count;
    },
    handle(event) {
      const name = cueForEvent(event);
      if (name) engine.cue(name);
      if (event.type === 'region-entered') engine.enterRegion(event.region);
    },
    subscribe(bus) {
      const h = (event: SimEvent) => engine.handle(event);
      return bus.onAll({ 'view-changed': h, 'beacon-lit': h, 'tile-entered': h, 'region-entered': h, 'stage-reached': h, 'encounter': h, 'entity-interacted': h });
    },
    update: schedule,
    stopMusic() {
      region = null;
      if (music) fadeOut(music);
      music = null;
    },
  };
  return engine;
}
