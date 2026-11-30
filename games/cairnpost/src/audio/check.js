// Checking a cue without hearing it: render it offline and measure the samples.

import { createAudioEngine,                       } from './engine.js';
import { cueByName, expandCue, expandTunePass,           } from './score.js';

                                                              
                                                                                                                                     
 

                             
                       
                                                                  
                        
                                                
                       
                                                           
                           
                                                         
                          
 

const AUDIBLE = 1e-4;

/** Peak, RMS and audible length of one channel of samples. */
export function measure(samples              , sampleRate        )                                                 {
  let peak = 0;
  let last = -1;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i] );
    if (a > peak) peak = a;
    if (a > AUDIBLE) last = i;
  }
  let sum = 0;
  for (let i = 0; i <= last; i++) sum += samples[i]  * samples[i] ;
  return { peak, rms: last < 0 ? 0 : Math.sqrt(sum / (last + 1)), seconds: (last + 1) / sampleRate };
}

/** Render a cue on an offline context made by `create(channels, length, sampleRate)` and measure it. */
export async function renderCue(name        , create                                                                              , sampleRate = 44100)                      {
  const scored = expandCue(cueByName(name)).length;
  const ctx = create(1, Math.ceil((scored + 0.25) * sampleRate), sampleRate);
  if (!createAudioEngine(ctx, { leadIn: 0 }).cue(name)) throw new Error(`The cue '${name}' did not sound on the offline context.`);
  const rendered = await ctx.startRendering();
  return { cue: name, ...measure(rendered.getChannelData(0), rendered.sampleRate), scored };
}

                              
                         
                        
                                                                                                          
                        
                       
                                                           
                           
                                                                            
                          
 

/**
 * Render the first pass of a tune (a region's own music, or a built-in one) offline through the engine, with every voice playing, and
 * measure the samples: the way to check a piece of region music without hearing it. The cross-fade is made nearly instant so the whole
 * pass is at the music's level.
 */
export async function renderTune(tune      , create                                                                              , sampleRate = 44100)                       {
  const pass = expandTunePass(tune, 0);
  const scored = pass.length;
  const ctx = create(1, Math.ceil((scored + 0.25) * sampleRate), sampleRate);
  createAudioEngine(ctx, { leadIn: 0, fade: 0.01, lookahead: 0.01, tuneFor: () => tune }).enterRegion(0);
  const rendered = await ctx.startRendering();
  return { tune: tune.name, ...measure(rendered.getChannelData(0), rendered.sampleRate), scored };
}
