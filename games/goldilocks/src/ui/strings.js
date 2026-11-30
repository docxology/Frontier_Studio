// The game's own words, in more than one language. Two kinds of text are shown in play:
//
//  - The engine's interface (menu labels, the party and index pages, the prompt's verbs, the
//    "something stirs" line). Their words are the built-in tables below, English and Spanish,
//    looked up by `t(key)` in the active language. A project may supply the interface words of
//    any language it declares in that language's string table (`strings/<code>.json`, under the
//    same keys), and they override the built-in words key by key (Q-08). A key neither has shows
//    English, and `missingInterfaceStrings` names it so the validator and the studio can say so.
//  - The project's own text (names, what people say, region names). The default language is
//    written in the project; `tr(key, fallback)` returns the active language's string table
//    entry for the key, else the fallback.
//
// Text is translated when it is about to be SHOWN, never in the simulation, so recordings and
// digests do not depend on the language. The studio's own interface (its workshops and buttons)
// is not translated.

import { lookup, pageKey,                   speakerKey } from '../core/textkeys.js';
import { setVerbText } from '../render/prompt.js';
                                              
                                                
import { viewInfo } from '../sim/view.js';

/** The interface text of one language: keys to text, with `{name}` marking a value filled in at use. */
                                                              

const EN                 = {
  'common.back': 'Back',
  'view.topdown': 'Top-down',
  'view.chase': 'Chase',
  'view.firstperson': 'First person',
  'view.switchTo': 'Switch to {view}',
  'pause.title': 'Paused',
  'pause.Party': 'Party',
  'pause.Bag': 'Bag',
  'pause.Index': 'Index',
  'pause.World map': 'World map',
  'pause.Storage': 'Storage',
  'pause.Save': 'Save',
  'pause.Settings': 'Settings',
  'pause.opens': 'Opens {name}.',
  'pause.placeholder': 'Opens a placeholder until {key} is done.',
  'pause.resume': 'Resume',
  'pause.resumeDetail': 'Back to the game.',
  'party.title': 'Party',
  'party.level': 'Lv',
  'party.levelShort': 'L',
  'stat.vigor': 'Vigor',
  'stat.force': 'Force',
  'stat.guard': 'Guard',
  'stat.pace': 'Pace',
  'party.notPossible': 'Not possible',
  'party.stays': '{name} stays where it is: {reason}.',
  'party.moveUp': 'Move up',
  'party.moveUpDetail': 'One place earlier in the party.',
  'party.moveDown': 'Move down',
  'party.moveDownDetail': 'One place later in the party.',
  'party.toStorage': 'To storage',
  'party.toStorageDetail': 'Leave it in storage; bring it back from there later.',
  'party.reallyRelease': 'Really release?',
  'party.reallyReleaseDetail': '{name} is gone for good. Confirm to release.',
  'party.release': 'Release',
  'party.releaseDetail': 'Asks once more before letting it go.',
  'party.rowDetail': 'Vigor {vigor}/{max}. {stored} in storage.',
  'party.none': '(no creatures)',
  'pause.Journal': 'Journal',
  'journal.title': 'Journal',
  'journal.summary': '{open} to do, {done} finished.',
  'journal.noHint': 'No hint for this one.',
  'journal.finished': 'Done: {name}',
  'journal.finishedDetail': 'You finished this one.',
  'journal.none': '(no tasks)',
  'party.learn': 'Learn {move}',
  'party.learnDetail': 'Choose a move to forget, or skip it.',
  'party.rowLearn': 'Can learn {move}.',
  'learn.title': '{name} can learn',
  'learn.body': '{name} knows four moves and can learn {move}. Forget one to make room, or skip it.',
  'learn.forget': 'Forget {move}',
  'learn.forgetDetail': 'It learns {move} in its place.',
  'learn.skip': 'Skip {move}',
  'learn.skipDetail': 'Keeps all four moves; {move} is not learned.',
  'storage.title': 'Storage',
  'storage.summary': 'Party {party}/{size}. Stored {stored}/{capacity}.',
  'storage.deposit': 'Deposit a creature',
  'storage.depositDetail': 'Leave a party member here. One able to act always stays.',
  'storage.depositTitle': 'Deposit which?',
  'storage.none': '(storage is empty)',
  'storage.withdraw': 'Withdraw',
  'storage.withdrawDetail': 'Bring it into the party.',
  'storage.notPossible': 'Not possible',
  'storage.stays': '{name} stays where it is: {reason}.',
  'index.title': 'Index',
  'index.none': '(no species)',
  'index.notMet': 'Not met yet.',
  'index.levelDetail': '{level}, {percent}% known.',
  'index.known': 'Known: {percent}%',
  'index.seen': 'You have seen it. Little else is known.',
  'index.hue': 'Hue {hue}',
  'index.hueNone': 'none (achromatic)',
  'index.base1': 'Base vigor {vigor}  force {force}',
  'index.base2': 'guard {guard}  pace {pace}',
  'index.startsWith': 'Starts with: {moves}',
  'level.unmet': 'unmet',
  'level.seen': 'seen',
  'level.captured': 'captured',
  'level.mastered': 'mastered',
  'verb.sign': 'Read',
  'verb.person': 'Talk',
  'verb.item': 'Take',
  'verb.door': 'Open',
  'verb.doorShut': 'Close',
  'verb.creature': 'Look',
  'verb.beacon': 'Look',
  'verb.use': 'Use',
  'battle.bag': 'Bag',
  'battle.bagDetail': 'Use an item from the bag.',
  'battle.bagEmpty': 'Nothing in the bag can be used now.',
  'battle.itemUsed': 'You used {name}.',
  'battle.lensSteadier': 'The lens grows steadier.',
  'playtest.stirs': 'Something stirs in the grass: {name}',
  'playtest.unknownShape': 'an unknown shape',
  'rest.recovered': 'You come to at the last place you rested. Your party is whole again.',
  'settings.title': 'Settings',
  'settings.view': 'View at start',
  'settings.viewDetail': 'Where a new game starts',
  'settings.fov': 'Field of view',
  'settings.fovDetail': 'Chase and first person',
  'settings.turn': 'Turn speed',
  'settings.turnDetail': '1 is the usual speed',
  'settings.bob': 'Head bob',
  'settings.bobDetail': 'Sway while walking',
  'settings.horizon': 'Fixed horizon',
  'settings.horizonDetail': 'Keeps the horizon still',
  'settings.motion': 'Reduced motion',
  'settings.motionDetail': 'Fewer moving effects',
  'settings.cues': 'Stage marks',
  'settings.cuesDetail': 'Marks without colour',
  'settings.language': 'Language',
  'settings.languageDetail': 'Language of the text',
  'settings.difficulty': 'Difficulty',
  'settings.difficultyDetail': 'Left and right change; it counts from now on',
  'settings.difficultyStandard': 'Standard',
  'settings.volume': 'Volume',
  'settings.volumeDetail': 'Left and right change',
  'settings.muted': 'Mute',
  'settings.mutedDetail': 'Turns all sound off',
  'settings.on': 'on',
  'settings.off': 'off',
  'growth.changed': 'Your {from} has grown attuned to its land. It becomes {into}!',
  'growth.learned': '{name} now knows {moves}.',
  'player.start': 'Tap or press any key to start',
  'player.continue': 'Tap or press any key to continue',
  'settings.contrast': 'High contrast',
  'settings.contrastDetail': 'Thinner mist, clearer shapes',
  'settings.prompt': 'Prompt',
  'settings.promptDetail': 'The key to press at a sign',
  'settings.display': 'Ground display',
  'settings.displayDetail': 'Compass, map and place name',
  'settings.gpu': 'GPU ground',
  'settings.gpuDetail': 'Top-down ground drawn with WebGL2',
  'settings.gpuFallback': 'Drawn without the GPU now: {reason}',
  'settings.hints': 'Hints',
  'settings.hintsValue': '{seen} of {total} shown',
  'settings.hintsDetail': 'Confirm to show them again',
  'settings.keys': 'Keys',
  'settings.keysDetail': 'See and change the keys',
  'keys.title': 'Keys',
  'keys.from': 'From above',
  'keys.ground': 'On the ground',
  'keys.press': 'press a key (Esc cancels)',
  'keys.reset': 'Reset keys',
  'keys.resetDetail': 'Back to the usual keys',
  'keys.rowDetail': 'Confirm, then press the new key',
  'keys.fixed': 'V steps through the views; 1, 2 and 3 choose one. Tab, P and Esc open and close the menu.',
  'keys.reserved': '{key} cannot be used for this.',
  'keys.bound': '{action} is now {key}.',
  'keys.tookFrom': '{key} was taken from {other}.',
  'action.up': 'Walk north',
  'action.down': 'Walk south',
  'action.left': 'Walk west',
  'action.right': 'Walk east',
  'action.interact': 'Interact',
  'action.forward': 'Walk forward',
  'action.back': 'Walk back',
  'action.strafeLeft': 'Strafe left',
  'action.strafeRight': 'Strafe right',
  'action.turnLeft': 'Turn left',
  'action.turnRight': 'Turn right',
  'action.lookUp': 'Look up',
  'action.lookDown': 'Look down',
  'save.title': 'Save',
  'save.now': 'Save now',
  'save.nowDetail': 'Keeps the game in this browser',
  'save.clear': 'Clear saved game',
  'save.clearDetail': 'Erases it; autosave stays off until you save',
  'save.reallyClear': 'Really clear it?',
  'save.reallyClearDetail': 'Confirm to erase the saved game',
  'save.saved': 'Game saved.',
  'save.cleared': 'The saved game is cleared. Autosave is off until you save again.',
  'save.nothing': 'There is no saved game.',
  'save.failed': 'The game could not be saved. {reason}',
  'player.startSaved': 'Tap or press any key to continue your game',
  'player.newGame': 'New game',
  'player.confirmNew': 'Start over? This erases your saved game. Choose New game again to start over, or tap to continue.',
  'player.blocked': '{reason} Choose New game to start over; it replaces the saved game.',
  'hint.walk.keys': 'Walk with {walk}. Stand still a moment: the ground wakes where you rest.',
  'hint.walk.pad': 'Walk with the left stick or the directional pad. Stand still a moment: the ground wakes where you rest.',
  'hint.walk.touch': 'Drag on the left half of the screen to walk. Stand still a moment: the ground wakes where you rest.',
  'hint.view.keys': 'Press {view} to see the world another way, or 1, 2 and 3 to choose a view.',
  'hint.view.pad': 'Press {view} to step through the views, or hold it and press {choose} to choose one.',
  'hint.view.touch': 'Tap {view} to step through the views; hold it to choose one.',
  'hint.interact.keys': 'Press {interact} to read, talk to or take what is in front of you.',
  'hint.interact.pad': 'Press {interact} to read, talk to or take what is in front of you.',
  'hint.interact.touch': 'Tap {interact} to read, talk to or take what is in front of you.',
  'hint.menu.keys': 'Press {menu} for the pause menu: party, bag, saving and settings.',
  'hint.menu.pad': 'Press {menu} for the pause menu: party, bag, saving and settings.',
  'hint.menu.touch': 'Tap {menu} for the pause menu: party, bag, saving and settings.',
  'touch.switchView': 'Switch view',
  'live.row': '{label}, {n} of {total}',
  'live.battleChoice': 'Choose what to do',
  'live.prompt': 'In front of you: {prompt}',
};

const ES                 = {
  'common.back': 'Volver',
  'view.topdown': 'Desde arriba',
  'view.chase': 'Cámara trasera',
  'view.firstperson': 'Primera persona',
  'view.switchTo': 'Cambiar a {view}',
  'pause.title': 'Pausa',
  'pause.Party': 'Grupo',
  'pause.Bag': 'Mochila',
  'pause.Index': 'Índice',
  'pause.World map': 'Mapa del mundo',
  'pause.Save': 'Guardar',
  'pause.Settings': 'Ajustes',
  'pause.opens': 'Abre: {name}.',
  'pause.placeholder': 'Muestra un marcador hasta que se haga {key}.',
  'pause.resume': 'Seguir',
  'pause.resumeDetail': 'Vuelve al juego.',
  'party.title': 'Grupo',
  'party.level': 'Nv',
  'party.levelShort': 'N',
  'stat.vigor': 'Vigor',
  'stat.force': 'Fuerza',
  'stat.guard': 'Defensa',
  'stat.pace': 'Ritmo',
  'party.notPossible': 'No es posible',
  'party.stays': '{name} se queda donde está: {reason}.',
  'party.moveUp': 'Subir',
  'party.moveUpDetail': 'Un puesto antes en el grupo.',
  'party.moveDown': 'Bajar',
  'party.moveDownDetail': 'Un puesto después en el grupo.',
  'party.toStorage': 'Al almacén',
  'party.toStorageDetail': 'Lo deja en el almacén; podrás traerlo de vuelta más tarde.',
  'party.reallyRelease': '¿Soltar de verdad?',
  'party.reallyReleaseDetail': '{name} se va para siempre. Confirma para soltarlo.',
  'party.release': 'Soltar',
  'party.releaseDetail': 'Pregunta una vez más antes de dejarlo ir.',
  'party.rowDetail': 'Vigor {vigor}/{max}. {stored} en el almacén.',
  'party.none': '(sin criaturas)',
  'pause.Journal': 'Diario',
  'journal.title': 'Diario',
  'journal.summary': '{open} por hacer, {done} hechas.',
  'journal.noHint': 'Sin pista para esta.',
  'journal.finished': 'Hecha: {name}',
  'journal.finishedDetail': 'Esta ya la terminaste.',
  'journal.none': '(sin tareas)',
  'pause.Storage': 'Almacén',
  'party.learn': 'Aprender {move}',
  'party.learnDetail': 'Elige un movimiento que olvidar, o déjalo pasar.',
  'party.rowLearn': 'Puede aprender {move}.',
  'learn.title': '{name} puede aprender',
  'learn.body': '{name} conoce cuatro movimientos y puede aprender {move}. Olvida uno para hacer sitio, o déjalo pasar.',
  'learn.forget': 'Olvidar {move}',
  'learn.forgetDetail': 'Aprende {move} en su lugar.',
  'learn.skip': 'Dejar pasar {move}',
  'learn.skipDetail': 'Conserva los cuatro movimientos; no aprende {move}.',
  'storage.title': 'Almacén',
  'storage.summary': 'Grupo {party}/{size}. Guardadas {stored}/{capacity}.',
  'storage.deposit': 'Guardar una criatura',
  'storage.depositDetail': 'Deja aquí a un miembro del grupo. Siempre se queda una que pueda actuar.',
  'storage.depositTitle': '¿Cuál guardar?',
  'storage.none': '(el almacén está vacío)',
  'storage.withdraw': 'Sacar',
  'storage.withdrawDetail': 'La trae de vuelta al grupo.',
  'storage.notPossible': 'No es posible',
  'storage.stays': '{name} se queda donde está: {reason}.',
  'index.title': 'Índice',
  'index.none': '(sin especies)',
  'index.notMet': 'Aún no lo has conocido.',
  'index.levelDetail': '{level}, {percent}% conocido.',
  'index.known': 'Conocido: {percent}%',
  'index.seen': 'Lo has visto. Se sabe poco más.',
  'index.hue': 'Tono {hue}',
  'index.hueNone': 'ninguno (acromático)',
  'index.base1': 'Vigor base {vigor}  fuerza {force}',
  'index.base2': 'defensa {guard}  ritmo {pace}',
  'index.startsWith': 'Empieza con: {moves}',
  'level.unmet': 'sin conocer',
  'level.seen': 'visto',
  'level.captured': 'capturado',
  'level.mastered': 'dominado',
  'verb.sign': 'Leer',
  'verb.person': 'Hablar',
  'verb.item': 'Tomar',
  'verb.door': 'Abrir',
  'verb.doorShut': 'Cerrar',
  'verb.creature': 'Mirar',
  'verb.beacon': 'Mirar',
  'verb.use': 'Usar',
  'battle.bag': 'Mochila',
  'battle.bagDetail': 'Usa un objeto de la mochila.',
  'battle.bagEmpty': 'Nada de la mochila se puede usar ahora.',
  'battle.itemUsed': 'Usaste {name}.',
  'battle.lensSteadier': 'La lente se vuelve más firme.',
  'playtest.stirs': 'Algo se mueve en la hierba: {name}',
  'playtest.unknownShape': 'una forma desconocida',
  'rest.recovered': 'Despiertas en el último lugar donde descansaste. Tu grupo está entero otra vez.',
  'settings.title': 'Ajustes',
  'settings.view': 'Vista al empezar',
  'settings.viewDetail': 'Dónde empieza el juego',
  'settings.fov': 'Campo de visión',
  'settings.fovDetail': 'Cámara y primera persona',
  'settings.turn': 'Velocidad de giro',
  'settings.turnDetail': '1 es la velocidad normal',
  'settings.bob': 'Vaivén de cabeza',
  'settings.bobDetail': 'Vaivén al caminar',
  'settings.horizon': 'Horizonte fijo',
  'settings.horizonDetail': 'Horizonte sin moverse',
  'settings.motion': 'Menos movimiento',
  'settings.motionDetail': 'Menos movimiento',
  'settings.cues': 'Marcas de etapa',
  'settings.cuesDetail': 'Marcas sin usar color',
  'settings.language': 'Idioma',
  'settings.languageDetail': 'Idioma del texto',
  'settings.difficulty': 'Dificultad',
  'settings.difficultyDetail': 'Izq. y der. la cambian; vale desde ahora',
  'settings.difficultyStandard': 'Estándar',
  'settings.volume': 'Volumen',
  'settings.volumeDetail': 'Izq. y der. lo cambian',
  'settings.muted': 'Silencio',
  'settings.mutedDetail': 'Apaga todo el sonido',
  'settings.on': 'sí',
  'settings.off': 'no',
  'growth.changed': 'Tu {from} se ha sintonizado con su tierra. ¡Ahora es {into}!',
  'growth.learned': '{name} ahora conoce {moves}.',
  'player.start': 'Toca o pulsa una tecla para empezar',
  'player.continue': 'Toca o pulsa una tecla para continuar',
  'settings.contrast': 'Alto contraste',
  'settings.contrastDetail': 'Niebla más fina, formas más claras',
  'settings.prompt': 'Aviso de acción',
  'settings.promptDetail': 'La tecla que pulsar junto a un cartel',
  'settings.display': 'Pantalla en el suelo',
  'settings.displayDetail': 'Brújula, mapa y nombre del lugar',
  'settings.gpu': 'Suelo con GPU',
  'settings.gpuDetail': 'El suelo desde arriba, dibujado con WebGL2',
  'settings.gpuFallback': 'Ahora sin la GPU: {reason}',
  'settings.hints': 'Consejos',
  'settings.hintsValue': '{seen} de {total} mostrados',
  'settings.hintsDetail': 'Confirma para verlos otra vez',
  'settings.keys': 'Teclas',
  'settings.keysDetail': 'Mira y cambia las teclas',
  'keys.title': 'Teclas',
  'keys.from': 'Desde arriba',
  'keys.ground': 'En el suelo',
  'keys.press': 'pulsa una tecla (Esc cancela)',
  'keys.reset': 'Restablecer teclas',
  'keys.resetDetail': 'Vuelve a las teclas de siempre',
  'keys.rowDetail': 'Confirma y pulsa la tecla nueva',
  'keys.fixed': 'V recorre las vistas; 1, 2 y 3 eligen una. Tab, P y Esc abren y cierran el menú.',
  'keys.reserved': '{key} no se puede usar para esto.',
  'keys.bound': '{action} ahora es {key}.',
  'keys.tookFrom': '{key} se quitó de {other}.',
  'action.up': 'Ir al norte',
  'action.down': 'Ir al sur',
  'action.left': 'Ir al oeste',
  'action.right': 'Ir al este',
  'action.interact': 'Interactuar',
  'action.forward': 'Avanzar',
  'action.back': 'Retroceder',
  'action.strafeLeft': 'Paso a la izquierda',
  'action.strafeRight': 'Paso a la derecha',
  'action.turnLeft': 'Girar a la izquierda',
  'action.turnRight': 'Girar a la derecha',
  'action.lookUp': 'Mirar arriba',
  'action.lookDown': 'Mirar abajo',
  'save.title': 'Guardar',
  'save.now': 'Guardar ahora',
  'save.nowDetail': 'Guarda la partida en este navegador',
  'save.clear': 'Borrar la partida',
  'save.clearDetail': 'La borra; no se guarda sola hasta que guardes',
  'save.reallyClear': '¿Borrarla de verdad?',
  'save.reallyClearDetail': 'Confirma para borrar la partida guardada',
  'save.saved': 'Partida guardada.',
  'save.cleared': 'La partida guardada se borró. No se guardará sola hasta que guardes otra vez.',
  'save.nothing': 'No hay partida guardada.',
  'save.failed': 'No se pudo guardar la partida. {reason}',
  'player.startSaved': 'Toca o pulsa una tecla para continuar tu partida',
  'player.newGame': 'Juego nuevo',
  'player.confirmNew': '¿Empezar de nuevo? Esto borra tu partida guardada. Elige Juego nuevo otra vez para empezar de nuevo, o toca para continuar.',
  'player.blocked': '{reason} Elige Juego nuevo para empezar de nuevo; reemplaza la partida guardada.',
  'hint.walk.keys': 'Camina con {walk}. Quédate quieto un momento: el suelo despierta donde descansas.',
  'hint.walk.pad': 'Camina con el stick izquierdo o la cruceta. Quédate quieto un momento: el suelo despierta donde descansas.',
  'hint.walk.touch': 'Arrastra en la mitad izquierda de la pantalla para caminar. Quédate quieto un momento: el suelo despierta donde descansas.',
  'hint.view.keys': 'Pulsa {view} para ver el mundo de otra manera, o 1, 2 y 3 para elegir una vista.',
  'hint.view.pad': 'Pulsa {view} para recorrer las vistas, o mantenlo y pulsa {choose} para elegir una.',
  'hint.view.touch': 'Toca {view} para recorrer las vistas; mantenlo para elegir una.',
  'hint.interact.keys': 'Pulsa {interact} para leer, hablar o tomar lo que tienes delante.',
  'hint.interact.pad': 'Pulsa {interact} para leer, hablar o tomar lo que tienes delante.',
  'hint.interact.touch': 'Toca {interact} para leer, hablar o tomar lo que tienes delante.',
  'hint.menu.keys': 'Pulsa {menu} para el menú de pausa: grupo, mochila, guardar y ajustes.',
  'hint.menu.pad': 'Pulsa {menu} para el menú de pausa: grupo, mochila, guardar y ajustes.',
  'hint.menu.touch': 'Toca {menu} para el menú de pausa: grupo, mochila, guardar y ajustes.',
  'touch.switchView': 'Cambiar vista',
  'live.row': '{label}, {n} de {total}',
  'live.battleChoice': 'Elige qué hacer',
  'live.prompt': 'Delante de ti: {prompt}',
};

/** The languages the engine's own interface is written in. Any other shows English. */
export const INTERFACE_TABLES                                           = { en: EN, es: ES };

/** The keys the interface uses; the English table is the list, and every other table must have exactly these. */
export const interfaceKeys = ()           => Object.keys(EN);

let language = 'en';
let projectTables                                        = {};
const listeners                    = [];

/** The language text is shown in now. */
export const getLanguage = ()         => language;

/** Show text in `code` from now on. Interface words without a table in that language stay English. Listeners run so a screen can rebuild what it baked. */
export function setLanguage(code        )       {
  if (code === language) return;
  language = code;
  // The prompt (src/render/prompt.ts) may not import this layer, so it is handed its words.
  setVerbText(key => t(`verb.${key}`));
  for (const listener of listeners) listener();
}

/** Run `listener` whenever the language changes; the returned function stops it. */
export function onLanguage(listener            )             {
  listeners.push(listener);
  return () => {
    const at = listeners.indexOf(listener);
    if (at >= 0) listeners.splice(at, 1);
  };
}

/** The string tables of the open project's other languages, by code. Replaced whole. Interface words in them override the built-in ones of that language. */
export function setProjectStrings(tables                                       )       {
  projectTables = tables;
}

const fill = (text        , values                                           )         => text.replace(/\{(\w+)\}/g, (whole, name        ) => (Object.hasOwn(values, name) ? String(values[name]) : whole));

/**
 * The engine's own text for `key` in the active language, with `{name}` replaced from `values`.
 * A key the active language lacks shows the English; a key English lacks is a mistake and throws.
 */
export function t(key        , values                                            = {})         {
  const text = lookup(projectTables[language], key, '') || INTERFACE_TABLES[language]?.[key] || EN[key];
  if (text === undefined) throw new RangeError(`There is no interface string '${key}'; add it to src/ui/strings.ts.`);
  return fill(text, values);
}

const LANGUAGE_LABELS                                   = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', 'pt-br': 'Português (Brasil)', it: 'Italiano' };

/** A language's own name for a menu of languages; the code itself when it is not one of the common ones. */
export const languageLabel = (code        )         => LANGUAGE_LABELS[code] ?? code;

/** The name of a view in the active language: `view.<name>` in the interface table, and the view's own English label when a registered view has no such line. */
export const viewLabel = (view          )         => (EN[`view.${view}`] === undefined ? viewInfo(view).label : t(`view.${view}`));

/** The text of a button that moves to `view`, in the active language. */
export const switchViewLabel = (view          )         => t('view.switchTo', { view: viewLabel(view).toLowerCase() });

const holesOf = (text        )         => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join();
const holeNames = (text        )         => (holesOf(text) === '' ? 'nothing' : holesOf(text).split(',').map(n => `{${n}}`).join(', '));

/**
 * For each language a project declares (`default` and `others`), the interface keys with no words in it: not in the
 * built-in table of that language, not in the project's table, or empty there. These show in English. English itself
 * lacks nothing. A project's default language takes no table of its own, so for it only the built-in words count.
 */
export function missingInterfaceStrings(languages                                                                  , tables                                       )                                                                       {
  const lacking = (code        , project                         )           => (code === 'en' ? [] : interfaceKeys().filter(key => !INTERFACE_TABLES[code]?.[key] && lookup(project, key, '') === ''));
  return [{ language: languages.default, missing: lacking(languages.default, undefined) }, ...languages.others.map(code => ({ language: code, missing: lacking(code, tables[code]) }))];
}

/**
 * Problems with the interface words in a project's string tables, as `{ path, message }` (`strings/fr.json#pause.title`):
 * words that fill in different values from the English ({name} dropped, or a name English does not have). A key that
 * is not an interface key is `checkStrings`' business, not this one's.
 */
export function checkInterfaceStrings(tables                                                             )                                      {
  const out                                      = [];
  for (const [code, table] of Object.entries(tables)) {
    for (const [key, text] of Object.entries(table)) {
      if (!hasInterfaceString(key) || typeof text !== 'string') continue;
      if (holesOf(text) !== holesOf(EN[key] )) out.push({ path: `strings/${code}.json#${key}`, message: `the words fill in ${holeNames(text)} but the English fills in ${holeNames(EN[key] )}; keep every {name} the English has` });
    }
  }
  return out;
}

/** True when the interface has words for `key` in English. */
export const hasInterfaceString = (key        )          => Object.hasOwn(EN, key);

/** The project's own text for `key` in the active language, else `fallback`, the default-language text written in the project. */
export const tr = (key        , fallback        )         => lookup(projectTables[language], key, fallback);

/** What a `dialogue-requested` event says, in the active language: the speaker and each page translated by the event's key. */
export function localizeSpeech(event                                                                                               )                                              {
  const { key } = event;
  if (key === undefined) return { speaker: event.speaker, pages: [...event.pages] };
  const speaker = speakerKey(key);
  return {
    speaker: event.speaker === null || speaker === null ? event.speaker : tr(speaker, event.speaker),
    pages: event.pages.map((page, i) => tr(pageKey(key, i), page)),
  };
}

/** A freshly built box that carries on where `old` was (same page, typed as far as before), so a change of language does not send the player back to the start. */
export function reopenDialogue(old          , fresh          )           {
  fresh.page = Math.min(old.page, fresh.pages.length - 1);
  fresh.shown = fresh.page === old.page ? old.shown : 0;
  fresh.time = old.time;
  return fresh;
}
