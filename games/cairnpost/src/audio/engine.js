// Plays cues and music on a Web Audio context. The context is passed in (a real one in the
// browser, an offline one for checks, a recording fake in tests), so this file names no
// browser global. Notes become an oscillator (or looped noise) through a gain node that
// carries the envelope; buses carry volume, mute and the cross-fade between regions.

                                                 
                                                
import { cueForEvent, createRateLimiter } from './mapping.js';
import { ALL_VOICES, CUTOFF_OPEN, RAMP_SECONDS,                  } from './reveal.js';
import { SHIMMER, cueByName, expandCue, expandTunePass, tuneForRegion,                                               } from './score.js';

                            
                
                                                       
                                                                
 
                           
                                       
 
                                                  
               
                                
                            
                           
 
                                              
               
                                
 
                                            
                           
 
                                                    
                  
                
                            
                           
 
                             
                                                
 
/** The part of AudioContext the engine uses. */
                                   
                               
                              
                         
                                
                    
                                     
                         
                                   
                                                                                 
                                         
 

                                
                                                                                               
                           
                                                                            
                              
                                                                                             
                         
                                                                                                                                                                                                           
                                              
 

                              
                                                                             
                 
                
                                  
                                 
                                                                                                                
                             
                                                        
                                    
                                                                                 
                                      
     
                                                                                                   
                                                                   
     
                                   
                                                                                                                                       
                                                                                       
                                       
                                
                                                                                    
                                       
                                                                       
                 
                                    
                    
 

export const SFX_LEVEL = 0.8;
export const MUSIC_LEVEL = 0.5;
export const SHIMMER_LEVEL = 0.6;
/** The seed of the one second of white noise every noise voice reads, so every run (and every render to a file) sounds the same. */
export const NOISE_SEED = 0x2545f491;

/** A parameter that moves in straight lines to its targets, and knows where it is on the way. */
                                                                                           
const glide = (value        )        => ({ value, target: value, from: value, start: 0, end: 0 });
const glideNow = (g       , now        )         => (now >= g.end || g.end <= g.start ? g.target : g.from + (g.target - g.from) * ((now - g.start) / (g.end - g.start)));

                 
                      
                         
                   
                   
 

export function createAudioEngine(ctx                  , options                = {})              {
  const leadIn = options.leadIn ?? 0.02;
  const lookahead = options.lookahead ?? 1.5;
  const fade = options.fade ?? 1;
  const tuneFor = options.tuneFor ?? tuneForRegion;
  const limiter = createRateLimiter();

  const master = ctx.createGain();
  master.gain.setValueAtTime(1, ctx.currentTime);
  master.connect(ctx.destination         );
  const lowpass = (initial        )             => {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(initial, ctx.currentTime);
    filter.connect(master         );
    return filter;
  };
  const musicFilter = lowpass(CUTOFF_OPEN);
  const cueFilter = lowpass(CUTOFF_OPEN);
  const sfx = ctx.createGain();
  sfx.gain.setValueAtTime(SFX_LEVEL, ctx.currentTime);
  sfx.connect(cueFilter         );
  const cutoff = glide(CUTOFF_OPEN);
  const cueCutoff = glide(CUTOFF_OPEN);
  const shimmerLevel = glide(0);
  let shimmer               = null;

  let volume = 1;
  let muted = false;
  let musicVoices = ALL_VOICES;
  let region                = null;
  let music               = null;
  let noise                    = null;

  const level = () => (muted ? 0 : volume);
  const applyMaster = () => master.gain.setValueAtTime(level(), ctx.currentTime);

  const noiseBuffer = ()             => {
    if (noise) return noise;
    // One second of white noise from a fixed generator, so every run sounds the same.
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = NOISE_SEED;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 0x80000000 - 1;
    }
    return (noise = buffer);
  };

  /** Put one note on `bus`, `base` seconds after the start of its expansion. */
  const play = (ev               , base        , bus          )       => {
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
    env.connect(bus         );
    if (ev.wave === 'noise') {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer();
      source.loop = true;
      source.connect(env         );
      source.start(start);
      source.stop(end + 0.01);
    } else {
      const osc = ctx.createOscillator();
      osc.type = ev.wave === 'saw' ? 'sawtooth' : ev.wave;
      osc.frequency.value = ev.freq;
      osc.connect(env         );
      osc.start(start);
      osc.stop(end + 0.01);
    }
  };

  const playAll = (expansion           , base        , bus          ) => {
    for (const ev of expansion.events) play(ev, base, bus);
  };

  const schedule = () => {
    scheduleShimmer();
    if (!music || muted) return;
    while (music.nextTime < ctx.currentTime + lookahead) {
      const pass = expandTunePass(music.tune, music.nextPass, musicVoices);
      playAll(pass, music.nextTime, music.bus);
      music.nextTime += pass.span;
      music.nextPass += 1;
    }
  };

  const scheduleShimmer = () => {
    if (muted || shimmerLevel.target <= 0) return;
    if (!shimmer) {
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0, ctx.currentTime);
      bus.connect(master         );
      shimmer = { tune: SHIMMER, bus, nextPass: 0, nextTime: ctx.currentTime + leadIn };
      moveGain();
    }
    // Never schedule in the past: if the shimmer sat idle, its next pass starts now.
    shimmer.nextTime = Math.max(shimmer.nextTime, ctx.currentTime + leadIn);
    while (shimmer.nextTime < ctx.currentTime + lookahead) {
      const pass = expandTunePass(SHIMMER, shimmer.nextPass, Infinity);
      playAll(pass, shimmer.nextTime, shimmer.bus);
      shimmer.nextTime += pass.span;
      shimmer.nextPass += 1;
    }
  };

  /** Send a glide to a new target over RAMP_SECONDS from where it stands now. */
  const aim = (g       , param           , target        , scale = 1) => {
    if (target === g.target) return;
    const now = ctx.currentTime;
    g.from = glideNow(g, now);
    g.start = now;
    g.end = now + RAMP_SECONDS;
    g.target = target;
    param.setValueAtTime(g.from * scale, now);
    param.linearRampToValueAtTime(target * scale, g.end);
  };
  const moveGain = () => {
    if (shimmer) {
      const now = ctx.currentTime;
      shimmer.bus.gain.setValueAtTime(glideNow(shimmerLevel, now) * SHIMMER_LEVEL, now);
      shimmer.bus.gain.linearRampToValueAtTime(shimmerLevel.target * SHIMMER_LEVEL, Math.max(now, shimmerLevel.end));
    }
  };

  const fadeOut = (m       ) => {
    const now = ctx.currentTime;
    m.bus.gain.setValueAtTime(MUSIC_LEVEL, now);
    m.bus.gain.linearRampToValueAtTime(0, now + fade);
  };

  const startMusic = (tune      ) => {
    const bus = ctx.createGain();
    const now = ctx.currentTime;
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(MUSIC_LEVEL, now + fade);
    bus.connect(musicFilter         );
    music = { tune, bus, nextPass: 0, nextTime: now + leadIn };
    schedule();
  };

  const engine              = {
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
      } else if (region !== null) startMusic(tuneFor(region));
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
      const tune = tuneFor(next);
      if (music?.tune === tune) return;
      if (music) fadeOut(music);
      startMusic(tune);
    },
    setMusicVoices(count) {
      if (!(count >= 0)) throw new Error(`A voice count is 0 or more, not ${count}.`);
      musicVoices = count;
    },
    follow(sound) {
      if (!(sound.voices >= 0)) throw new Error(`A voice count is 0 or more, not ${sound.voices}.`);
      aim(cutoff, musicFilter.frequency, sound.cutoff);
      aim(cueCutoff, cueFilter.frequency, sound.cueCutoff);
      musicVoices = sound.voices;
      if (sound.shimmer !== shimmerLevel.target) {
        const now = ctx.currentTime;
        shimmerLevel.from = glideNow(shimmerLevel, now);
        shimmerLevel.start = now;
        shimmerLevel.end = now + RAMP_SECONDS;
        shimmerLevel.target = sound.shimmer;
        scheduleShimmer();
        moveGain();
      }
    },
    soundState: () => ({ cutoff: cutoff.target, cueCutoff: cueCutoff.target, voices: musicVoices, shimmer: shimmerLevel.target }),
    handle(event) {
      const name = cueForEvent(event);
      if (name) engine.cue(name);
      if (event.type === 'region-entered' || event.type === 'map-entered') engine.enterRegion(event.region);
    },
    subscribe(bus) {
      const h = (event          ) => engine.handle(event);
      return bus.onAll({ 'view-changed': h, 'beacon-lit': h, 'tile-entered': h, 'region-entered': h, 'stage-reached': h, 'encounter': h, 'entity-interacted': h, 'dialogue-requested': h, 'battle-requested': h, 'battle-started': h, 'battle-turn': h, 'battle-ended': h, 'deed-requested': h, 'task-completed': h, 'map-left': h, 'map-entered': h, 'party-recovered': h, 'creature-changed': h });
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
