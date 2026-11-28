// The settings screen of the pause menu: the view a new game starts in, comfort, stage marks, language and sound. It
// holds no storage and no rule: the page hands it a `SettingsEnv` (the exported player builds one from its settings
// store, src/player/settings-env.ts), and every row reads and writes through it. Rows are drawn from the live values, so a
// change shows at once. Left and right change a row; confirm toggles or steps it on.

import { FOV_MAX, FOV_MIN, TURN_MAX, TURN_MIN, clampFov, clampTurnSpeed } from '../../render/comfort.js';
import { VIEW_ORDER,               } from '../../sim/state.js';
import { createScreen, POP, STAY,                                } from '../menu.js';
import { languageLabel, t, viewLabel } from '../strings.js';

/** The settings this screen changes, as plain values. */
                                 
                                 
                                  
                              
                
                          
                          
                                                                                                      
                       
                             
                            
                                 
 

                              
                                            
                                        
                                                 
                                                            
                                                                                                       
                                        
                                                      
                                  
                                                  
                                                                                                                                           
                                           
 

/** How far one press moves a stepped row. */
export const FOV_STEP = 5;
export const TURN_STEP = 0.25;
export const VOLUME_STEP = 0.1;

/** The field of view one step from `fov` (negative `direction` narrows), kept in range. */
export const stepFov = (fov        , direction        )         => clampFov(Math.round(fov / FOV_STEP) * FOV_STEP + direction * FOV_STEP);
/** The turn speed one step from `speed`, kept in range and on a quarter. */
export const stepTurn = (speed        , direction        )         => clampTurnSpeed(Math.round(speed / TURN_STEP) * TURN_STEP + direction * TURN_STEP);
/** The volume one step from `volume`, kept from 0 to 1 and on a tenth. */
export const stepVolume = (volume        , direction        )         => Math.min(1, Math.max(0, Math.round((volume + direction * VOLUME_STEP) * 10) / 10));

const onOff = (on         )         => t(on ? 'settings.on' : 'settings.off');

/** The settings screen for `env`. Its rows are the live values; nothing is cached. */
export function createSettingsScreen(env             )             {
  const row = (name        , value              , detail        , adjust                             )           => ({
    get label() { return `${t(name)}: ${value()}`; },
    get detail() { return t(detail); },
    onConfirm: () => { adjust(1); return STAY; },
    onAdjust: adjust,
  });
  const toggle = (name        , detail        , key                                                                      )           =>
    row(name, () => onOff(env.values()[key]), detail, () => env.change({ [key]: !env.values()[key] }));
  const cycle =     (list              , current   , direction        )    => list[(list.indexOf(current) + direction + list.length) % list.length] ;

  const items             = [
    row('settings.view', () => viewLabel(env.values().defaultView), 'settings.viewDetail', d => env.change({ defaultView: cycle(VIEW_ORDER, env.values().defaultView, d) })),
    row('settings.fov', () => `${Math.round(env.values().fov)}`, 'settings.fovDetail', d => env.change({ fov: stepFov(env.values().fov, d) })),
    row('settings.turn', () => `${env.values().turnSpeed.toFixed(2)}`, 'settings.turnDetail', d => env.change({ turnSpeed: stepTurn(env.values().turnSpeed, d) })),
    toggle('settings.bob', 'settings.bobDetail', 'headBob'),
    toggle('settings.horizon', 'settings.horizonDetail', 'fixedHorizon'),
    toggle('settings.motion', 'settings.motionDetail', 'reducedMotion'),
    toggle('settings.cues', 'settings.cuesDetail', 'stageCues'),
  ];
  if (env.languages.length >= 2) items.push(row('settings.language', () => languageLabel(env.language()), 'settings.languageDetail', d => env.chooseLanguage(cycle(env.languages, env.language(), d))));
  items.push(
    row('settings.volume', () => `${Math.round(env.values().volume * 100)}%`, 'settings.volumeDetail', d => env.change({ volume: stepVolume(env.values().volume, d) })),
    toggle('settings.muted', 'settings.mutedDetail', 'muted'),
    { label: t('common.back'), onConfirm: () => POP },
  );
  const notes = env.notes?.() ?? [];
  return createScreen({ title: t('settings.title'), ...(notes.length > 0 ? { body: notes.join(' ') } : {}), items, rows: 8 });
}

/** The ranges the stepped rows keep to, for a page that shows them. */
export const SETTINGS_RANGES = { fov: [FOV_MIN, FOV_MAX], turnSpeed: [TURN_MIN, TURN_MAX], volume: [0, 1] }         ;
