// Wires the engine to a page: create it on the first key or pointer input (browsers hold
// sound until a gesture), subscribe it to the event bus, follow the volume and mute
// settings, keep the music scheduled, and offer an offline check of any cue. Everything the
// page supplies comes in through `env`, so a Node test can drive it.

import type { RegionMusic } from '../core/music.ts';
import type { RevealTuning } from '../reveal/reveal.ts';
import type { EventBus } from '../sim/events.ts';
import { renderCue, renderTune, type CueMeasure, type OfflineContextLike, type TuneMeasure } from './check.ts';
import { soundFor } from './reveal.ts';
import { createAudioEngine, type AudioContextLike, type AudioEngine } from './engine.ts';
import { tuneForRegionMusic } from './score.ts';

export interface AudioEnv {
  readonly bus: EventBus;
  /** The settings store: `volume` (0 to 1) and `muted` are read when they are present. */
  readonly settings: { get(): unknown; onChange(listener: () => void): void };
  /** The region the player is in now, or null when there is no game. */
  readonly region: () => number | null;
  /** The music of a region of the map the player is on, or undefined when it has none and the built-in tune for its place in the list plays. Asked each time a region is entered, so a new map's music is heard. */
  readonly regionMusic?: (region: number) => RegionMusic | undefined;
  /** The exploration under the player and the active reveal tuning, or null when there is no game. Sound follows it when given. */
  readonly reveal?: () => { readonly exploration: number; readonly tuning: RevealTuning } | null;
  /** Listen for one kind of input on the page. */
  readonly listen: (type: 'keydown' | 'pointerdown', handler: () => void) => void;
  readonly createContext: () => AudioContextLike;
  readonly createOffline: (channels: number, length: number, sampleRate: number) => OfflineContextLike;
  /** Call `fn` repeatedly every `ms` milliseconds. */
  readonly every: (fn: () => void, ms: number) => void;
}

export interface AudioHook {
  /** The engine once the first input has made it; null before. */
  engine(): AudioEngine | null;
  /** Render a cue offline and report its level and length. */
  audioCheck(cue: string): Promise<CueMeasure>;
  /** Render the first pass of the music a region of the current map plays (its own, else the built-in tune) offline and report its level and length. */
  audioCheckRegion(region: number): Promise<TuneMeasure>;
  /** What the engine was last asked to play (cutoff, voices, shimmer), or null before the first input. */
  state(): { cutoff: number; cueCutoff: number; voices: number; shimmer: number } | null;
}

/** Volume and mute from a settings value. Missing fields mean full volume and not muted; wrong types throw. */
export function readSound(value: unknown): { volume: number; muted: boolean } {
  const s = (value ?? {}) as Record<string, unknown>;
  const volume = s.volume ?? 1;
  const muted = s.muted ?? false;
  if (typeof volume !== 'number' || !(volume >= 0 && volume <= 1)) throw new Error(`The volume setting must be a number from 0 to 1, not ${String(volume)}.`);
  if (typeof muted !== 'boolean') throw new Error(`The mute setting must be true or false, not ${String(muted)}.`);
  return { volume, muted };
}

export function installAudio(env: AudioEnv): AudioHook {
  let engine: AudioEngine | null = null;
  const apply = () => {
    if (!engine) return;
    const { volume, muted } = readSound(env.settings.get());
    engine.setVolume(volume);
    engine.setMuted(muted);
  };
  const follow = () => {
    const at = env.reveal?.();
    if (engine && at) engine.follow(soundFor(at.exploration, at.tuning));
  };
  const wake = () => {
    if (engine) return engine.unlock();
    engine = createAudioEngine(env.createContext(), { tuneFor: region => tuneForRegionMusic(region, env.regionMusic?.(region)) });
    engine.unlock();
    apply();
    engine.subscribe(env.bus);
    const region = env.region();
    follow();
    if (region !== null) engine.enterRegion(region);
    env.every(() => {
      follow();
      engine?.update();
    }, 250);
  };
  env.settings.onChange(apply);
  env.listen('keydown', wake);
  env.listen('pointerdown', wake);
  return {
    engine: () => engine,
    state: () => engine?.soundState() ?? null,
    audioCheck: cue => renderCue(cue, env.createOffline),
    audioCheckRegion: region => renderTune(tuneForRegionMusic(region, env.regionMusic?.(region)), env.createOffline),
  };
}
