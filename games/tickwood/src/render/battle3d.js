// A battle on the ground (decision D-04): the same battle the flat screen shows, staged in the world
// where the player stands. Both creatures are boards on the ground in front of the player, the
// first-person renderer draws the world behind them, and the plates, message box and menu are drawn
// over it with the flat screen's own functions. It reads the simulation and changes none of it: the
// camera is a copy of the player, and the boards live only in a copy of the state handed to the renderer.
//
// From the chase view the same staging is seen from the chase camera (src/render/chase.ts): the creatures
// stand where they would, the camera is behind and above the player, and the player's own figure is left
// out so the two creatures are the whole cast. The battle state and its events are the same in all three.

import { battleLayout, drawBattleHud,                                     } from './battle.js';
import {                   chaseCamera } from './chase.js';
import { drawFirstPerson, drawFromEye } from './firstperson.js';
                                                   
                                        
                                          
                                                   
import { HEIGHTS } from '../world/heights.js';
import { kindAt } from '../world/map.js';
                                                 
import { viewInfo } from '../sim/view.js';

/** Where the two boards stand, in the world, and how far in front of the camera. */
                        
                                                                                   
                                                                                   
 

/** Sideways offsets of the two boards from the line the player looks along, in tiles. */
const FOE_SIDE = 0.3;
const OWN_SIDE = -0.55;
/** The nearest a board may stand, and the gap kept between the boards. */
const NEAREST = 1.2;
const GAP = 1.1;
const FARTHEST = 6;
/** How far short of a wall a board stops. */
const WALL_MARGIN = 0.45;

/**
 * Where to stand the creatures for a frame of this height: the player's own side as near as it can
 * be and still clear the menu band at the bottom of the frame, the foe beyond it, both shortened
 * where a wall stands in the way (the camera never moves). Plain numbers, so a test can check them.
 */
export function stageOf(state           , width        , height        , camera              )        {
  const { player, map } = state;
  const layout = battleLayout(width, height);
  // A board's feet land at horizon + height / (2 * depth); keep them above the message box.
  // Seen from the chase camera, depth runs from the camera, `camera.back` tiles behind the player, and the eye is higher.
  const horizon = camera === undefined ? height / 2 : height / 2 + camera.shift;
  const room = layout.message.y - 2 - horizon;
  const fromCamera = camera === undefined || room <= 0 ? undefined : (camera.eye.height * height) / room - camera.back;
  // Nearest the player's creature may stand to be seen at about first person's distance: 2.2 tiles from the eye, so less from the player when the camera is behind them.
  const floor = camera === undefined ? 2.2 : Math.max(0, 2.2 - camera.back);
  const wanted = room > 0 ? Math.max(floor, fromCamera ?? height / (2 * room)) : 4.5;
  let ownDepth = Math.min(4.5, wanted);
  const dx = Math.cos(player.angle);
  const dy = Math.sin(player.angle);
  // The free run straight ahead.
  let free = FARTHEST;
  for (let d = 0.25; d <= FARTHEST; d += 0.25) {
    if (kindAt(map, Math.floor(player.x + dx * d), Math.floor(player.y + dy * d)).wall) {
      free = d - WALL_MARGIN;
      break;
    }
  }
  let foeDepth = Math.min(ownDepth + GAP, free);
  ownDepth = Math.max(NEAREST, Math.min(ownDepth, foeDepth - GAP));
  foeDepth = Math.max(foeDepth, ownDepth + 0.5);
  const at = (depth        , side        )                                          => {
    let x = player.x + dx * depth - dy * side;
    let y = player.y + dy * depth + dx * side;
    // Off the line only where the tile beside it is open.
    if (kindAt(map, Math.floor(x), Math.floor(y)).wall) {
      x = player.x + dx * depth;
      y = player.y + dy * depth;
    }
    return { x, y, depth };
  };
  return { foe: at(foeDepth, FOE_SIDE), own: at(ownDepth, OWN_SIDE) };
}

const board = (id        , at                          , angle        )         => ({
  id, kind: 'creature', x: at.x, y: at.y, facing: angle + Math.PI, blocks: false, sprite: id, interact: null,
});

/** The flat layout with the player's plate moved up beside the foe's, so neither plate hides a board standing in the world. */
export function stagedLayout(width        , height        )               {
  const l = battleLayout(width, height);
  return { ...l, own: { sprite: l.own.sprite, plate: { ...l.own.plate, y: l.foe.plate.y } } };
}

/** The screen row of the player's creature's feet for a stage: the horizon plus the eye's height over its distance from the camera. */
export function ownFeet(stage       , height        , camera              )         {
  return camera === undefined ? height / 2 + (HEIGHTS.eye * height) / stage.own.depth : height / 2 + camera.shift + (camera.eye.height * height) / (stage.own.depth + camera.back);
}

/** The directions the staging may look instead of the player's own, nearest to it first: a sixteenth of a turn at a time, left before right, then straight back. */
const TURNS                    = [0, ...Array.from({ length: 7 }, (_, i) => [(i + 1) * (Math.PI / 8), -(i + 1) * (Math.PI / 8)]).flat(), Math.PI];

/** Whether no wall tile lies on the straight line from (ax, ay) to (bx, by): the camera sees that point. Sampled every tenth of a tile. */
function sees(map                  , ax        , ay        , bx        , by        )          {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 10);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (kindAt(map, Math.floor(ax + (bx - ax) * t), Math.floor(ay + (by - ay) * t)).wall) return false;
  }
  return true;
}

/** Half the width of a board, in tiles: a creature is seen when the camera sees its middle and both edges. */
const HALF_BOARD = 0.45;

/**
 * How the battle is staged for a frame: the state the world is drawn from, with the camera that goes with it, and where the creatures stand.
 * The player's creature must stand clear of the message box (its feet no lower than the box's top). That needs a free run ahead, as long
 * as it takes to stand it that far from the camera; where a wall is nearer the creatures would be pulled in under the box, so the staging looks
 * the nearest way that has the run (and holds the player's own facing where it already has it). A way also has to show both creatures:
 * the camera sees the middle and the edges of each board, with no wall between. The copy's facing is the staging's alone: the
 * player's is untouched. Where no way does all that, the way that lets the creature stand highest and be seen is taken.
 */
export function staging(state           , width        , height        , options                                                                        = {})                                                                                                 {
  const boxTop = battleLayout(width, height).message.y;
  let best                                                                                               ;
  for (const turn of TURNS) {
    const looking = turn === 0 ? state : { ...state, player: { ...state.player, angle: state.player.angle + turn } };
    const camera = viewInfo(state.view).family === 'behind' ? chaseCamera(looking, options, height) : undefined;
    const stage = stageOf(looking, width, height, camera);
    const feet = ownFeet(stage, height, camera);
    const eye = camera?.eye ?? looking.player;
    const across = { x: -Math.sin(looking.player.angle) * HALF_BOARD, y: Math.cos(looking.player.angle) * HALF_BOARD };
    const hidden = [stage.own, stage.foe].some(b => [-1, 0, 1].some(k => !sees(state.map, eye.x, eye.y, b.x + across.x * k, b.y + across.y * k)));
    const cost = (hidden ? 1000 : 0) + Math.max(0, feet - boxTop - 1e-6);
    if (best === undefined || cost < best.cost) best = { state: looking, camera, stage, cost };
    if (cost === 0) break;
  }
  return { state: best .state, camera: best .camera, stage: best .stage };
}

/** The world of a staged battle with the creatures standing in it, and nothing drawn over it: `drawStagedBattle` without the plates, the message and the menu. */
export function drawStagedWorld(frame       , scene             , state           , options                                                                        = {})       {
  const staged = staging(state, frame.width, frame.height, options);
  const { camera, stage } = staged;
  const sprites = new Map                ();
  const entities           = [];
  if (scene.foe && scene.foe.vigor > 0) {
    sprites.set('battle-foe', scene.foe.sprite);
    entities.push(board('battle-foe', stage.foe, staged.state.player.angle));
  }
  if (scene.own && scene.own.vigor > 0) {
    sprites.set('battle-own', scene.own.sprite);
    entities.push(board('battle-own', stage.own, staged.state.player.angle));
  }
  const texel = (_s           , e        , u        , v        )                                  => {
    const sprite = sprites.get(e.id);
    if (!sprite) return null;
    const at = (Math.min(sprite.height - 1, Math.floor(v * sprite.height)) * sprite.width + Math.min(sprite.width - 1, Math.floor(u * sprite.width))) * 4;
    if (sprite.data[at + 3]  < 128) return null;
    return [sprite.data[at]  / 255, sprite.data[at + 1]  / 255, sprite.data[at + 2]  / 255];
  };
  // Only the two boards stand in this world; the renderer gets a copy of the state, the game's own is never touched.
  const boards               = { texel };
  if (camera === undefined) drawFirstPerson({ ...staged.state, entities }, frame, boards);
  else drawFromEye({ ...staged.state, entities }, frame, { ...boards, horizonShift: camera.shift, reducedMotion: options.reducedMotion }, camera.eye);
}

/** Draw the battle on the ground: the world behind, the creatures as boards, the plates, message and menu over it. Covers the frame. From the first-person view the camera is the player's eyes; from the chase view it is the chase camera. */
export function drawStagedBattle(frame       , scene             , state           , options                                                                        = {})       {
  drawStagedWorld(frame, scene, state, options);
  drawBattleHud(frame, scene, stagedLayout(frame.width, frame.height));
}
