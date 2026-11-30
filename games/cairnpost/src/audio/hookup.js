// Wires the engine to a page: create it on the first key or pointer input (browsers hold
// sound until a gesture), subscribe it to the event bus, follow the volume and mute
// settings, keep the music scheduled, and offer an offline check of any cue. Everything the
// page supplies comes in through `env`, so a Node test can drive it.

                                                    
                                                        
                                                 
import { renderCue, renderTune,                                                            } from './check.js';
import { soundFor } from './reveal.js';
import { createAudioEngine,                                         } from './engine.js';
import { tuneForRegionMusic } from './score.js';

                           
                         
                                                                                          
                                                                              
                                                                        
                                       
                                                                                                                                                                                                                    
                                                                     
                                                                                                                                   
                                                                                                 
                                                  
                                                                                  
                                                 
                                                                                                       
                                                      
                                                       
 

                            
                                                                  
                               
                                                              
                                               
                                                                                                                                                        
                                                         
                                                                                                          
                                                                                         
 

/** Volume and mute from a settings value. Missing fields mean full volume and not muted; wrong types throw. */
export function readSound(value         )                                     {
  const s = (value ?? {})                           ;
  const volume = s.volume ?? 1;
  const muted = s.muted ?? false;
  if (typeof volume !== 'number' || !(volume >= 0 && volume <= 1)) throw new Error(`The volume setting must be a number from 0 to 1, not ${String(volume)}.`);
  if (typeof muted !== 'boolean') throw new Error(`The mute setting must be true or false, not ${String(muted)}.`);
  return { volume, muted };
}

export function installAudio(env          )            {
  let engine                     = null;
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
