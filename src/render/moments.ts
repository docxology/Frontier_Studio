// The overlay that shows a stage change: a spreading ring in the top-down view, a sweeping band on
// the ground in first person and, from the chase camera, in the chase view, and a soft lift of the whole frame scaled by nearness. It is drawn
// onto a frame after the view and before the heads-up display, and reads the state without
// changing it. The pulses themselves (when one is earned, how long it lasts) are src/reveal/moments.ts.
//
// Colour follows the reveal. A pulse is a glow of white, so ground that is gray stays
// exactly gray; it is tinted with the region's hue only where both the pulse (its stage is Mono or
// later) and the tile it passes over (that tile's own stage is Mono or later) carry colour. An
// unexplored frame therefore has no colour at all while a pulse passes.
//
// Reduced motion replaces the moving ring with a gentle change of brightness over the same
// area: the same pixels at every moment of the pulse, only the amount rises and falls.

import { hslToRgb, type Rgb } from '../core/color.ts';
import { activePulses, advanceMoments, carriesColour, createMoments, noteCrossing, noteStrong, progress, ringRadius, settleMoments, stageStrength, type Moments, type Pulse } from '../reveal/moments.ts';
import { stageOf } from '../reveal/reveal.ts';
import type { EventBus } from '../sim/events.ts';
import type { GameState } from '../sim/state.ts';
import { viewInfo } from '../sim/view.ts';
import { valueAt } from '../world/exploration.ts';
import { eyeZ, groundZ, stopsSight } from '../world/heights.ts';
import { hueAt } from '../world/regions.ts';
import { type ChaseCamera, chaseCamera } from './chase.ts';
import { type Eye, eyeAt, isOwnHeight } from './eye.ts';
import { PLANE } from './firstperson.ts';
import { cameraOrigin } from './camera.ts';
import type { Frame, ViewOptions } from './frame.ts';
import { TILE_PX } from './topdown.ts';

/** Half the width of the ring, in tiles. */
const BAND = 0.9;
/** The most glow a pixel gains, as a share of the target colour, 0 to 1. */
const MAX_MIX = 0.55;
const MAX_STEPS = 64;

const tileCarriesColour = (state: GameState, tx: number, ty: number): boolean => {
  const stage = stageOf(valueAt(state.field, tx, ty), state.tuning);
  return stage !== 'unseen' && stage !== 'sketch';
};

/** Add a glow of `target` scaled by `k`. Never darkens, and equal channels stay equal when the target's are, so gray stays gray. */
function toward(data: Uint8ClampedArray, i: number, target: Rgb, k: number): void {
  data[i] = data[i]! + target[0] * 255 * k;
  data[i + 1] = data[i + 1]! + target[1] * 255 * k;
  data[i + 2] = data[i + 2]! + target[2] * 255 * k;
}

const WHITE: Rgb = [1, 1, 1];
const tintOf = (p: Pulse): Rgb => hslToRgb([p.hue, 0.9, 0.65]);

/** How much a pixel at distance `d` from the origin changes, 0 to MAX_MIX. */
function weight(p: Pulse, now: number, d: number, reduced: boolean): number {
  const t = progress(p, now);
  const strength = stageStrength(p.stage) * (p.kind === 'walk' ? 1 : 1.25);
  if (reduced) {
    // No motion: a soft disc over the whole area, rising and falling once.
    const area = Math.max(0, 1 - d / p.radius);
    return Math.min(MAX_MIX, 0.22 * strength * Math.sin(Math.PI * t) * area * area);
  }
  const band = Math.max(0, 1 - Math.abs(d - ringRadius(p, now)) / BAND);
  return Math.min(MAX_MIX, strength * (1 - t * t) * band);
}

/** The outer reach of a pulse in tiles, for skipping pixels that cannot change. */
const reach = (p: Pulse, reduced: boolean): number => (reduced ? p.radius : p.radius + BAND);

function drawTopDownMoments(state: GameState, frame: Frame, pulses: readonly Pulse[], now: number, reduced: boolean): void {
  const { left, top } = cameraOrigin(state, frame.width, frame.height, TILE_PX);
  for (const p of pulses) {
    const r = reach(p, reduced);
    const x0 = Math.max(0, Math.floor((p.x - r - left) * TILE_PX));
    const x1 = Math.min(frame.width - 1, Math.ceil((p.x + r - left) * TILE_PX));
    const y0 = Math.max(0, Math.floor((p.y - r - top) * TILE_PX));
    const y1 = Math.min(frame.height - 1, Math.ceil((p.y + r - top) * TILE_PX));
    const coloured = carriesColour(p.stage);
    const tint = tintOf(p);
    for (let py = y0; py <= y1; py++) {
      const wy = top + (py + 0.5) / TILE_PX;
      for (let px = x0; px <= x1; px++) {
        const wx = left + (px + 0.5) / TILE_PX;
        const k = weight(p, now, Math.hypot(wx - p.x, wy - p.y), reduced);
        if (k <= 0) continue;
        const target = coloured && tileCarriesColour(state, Math.floor(wx), Math.floor(wy)) ? tint : WHITE;
        toward(frame.data, (py * frame.width + px) * 4, target, k);
      }
    }
  }
}

/** Perpendicular distance to the first wall along a ray, or Infinity. Must stay equal to the wall search in drawFirstPerson (src/render/firstperson.ts). */
function wallDistance(state: GameState, rayX: number, rayY: number, from: Eye): number {
  const { map } = state;
  const player = from;
  const eye = isOwnHeight(from) ? eyeZ(map, Math.floor(player.x), Math.floor(player.y)) : groundZ(map, Math.floor(player.x), Math.floor(player.y)) + from.height;
  let mapX = Math.floor(player.x);
  let mapY = Math.floor(player.y);
  const deltaX = Math.abs(1 / rayX);
  const deltaY = Math.abs(1 / rayY);
  const stepX = rayX < 0 ? -1 : 1;
  const stepY = rayY < 0 ? -1 : 1;
  let sideX = (rayX < 0 ? player.x - mapX : mapX + 1 - player.x) * deltaX;
  let sideY = (rayY < 0 ? player.y - mapY : mapY + 1 - player.y) * deltaY;
  let side = 0;
  for (let i = 0; i < MAX_STEPS; i++) {
    if (sideX < sideY) {
      sideX += deltaX;
      mapX += stepX;
      side = 0;
    } else {
      sideY += deltaY;
      mapY += stepY;
      side = 1;
    }
    if (stopsSight(map, mapX, mapY, eye)) return Math.max(0.05, side === 0 ? sideX - deltaX : sideY - deltaY);
  }
  return Infinity;
}

function drawFirstPersonMoments(state: GameState, frame: Frame, pulses: readonly Pulse[], now: number, reduced: boolean, options: ViewOptions, camera?: ChaseCamera): void {
  const { player } = state;
  const { width: w, height: h } = frame;
  // The camera: the player's own eye, or the chase camera's. The plane, horizon and ground scale below must stay equal to drawFromEye's.
  const eye: Eye = camera?.eye ?? eyeAt(player.x, player.y, player.angle);
  const dirX = Math.cos(eye.angle);
  const dirY = Math.sin(eye.angle);
  const plane = options.plane ?? PLANE;
  const planeX = -dirY * plane;
  const planeY = dirX * plane;
  const camHeight = eye.height * h;
  const horizon = h / 2 + (camera === undefined ? options.horizonShift ?? 0 : camera.shift);

  // The soft lift of the whole frame: neutral, so gray stays gray, scaled by how near the origin is.
  for (const p of pulses) {
    const near = Math.max(0, 1 - Math.hypot(p.x - player.x, p.y - player.y) / (p.radius * 1.5));
    const k = 0.14 * near * stageStrength(p.stage) * Math.sin(Math.PI * progress(p, now));
    if (k <= 0) continue;
    for (let i = 0; i < frame.data.length; i += 4) toward(frame.data, i, WHITE, k);
  }

  // The band on the ground, only for an origin in front of the camera.
  const ahead = pulses.filter(p => (p.x - eye.x) * dirX + (p.y - eye.y) * dirY > 0);
  if (ahead.length === 0) return;
  const depth = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const cam = (2 * (x + 0.5)) / w - 1;
    depth[x] = options.wallDepth ? options.wallDepth[x]! : wallDistance(state, dirX + planeX * cam, dirY + planeY * cam, eye);
  }
  for (const p of ahead) {
    const coloured = carriesColour(p.stage);
    const tint = tintOf(p);
    for (let x = 0; x < w; x++) {
      const cam = (2 * (x + 0.5)) / w - 1;
      const rayX = dirX + planeX * cam;
      const rayY = dirY + planeY * cam;
      for (let y = Math.floor(horizon) + 1; y < h; y++) {
        const rowDist = camHeight / (y + 0.5 - horizon); // the view's floor projection
        if (rowDist >= depth[x]!) continue; // a wall stands here
        const fx = eye.x + rowDist * rayX;
        const fy = eye.y + rowDist * rayY;
        const k = weight(p, now, Math.hypot(fx - p.x, fy - p.y), reduced);
        if (k <= 0) continue;
        const target = coloured && tileCarriesColour(state, Math.floor(fx), Math.floor(fy)) ? tint : WHITE;
        toward(frame.data, (y * w + x) * 4, target, k);
      }
    }
  }
}

/** Draw the live pulses of `moments` onto a frame already drawn by the view. Changes nothing but the frame. */
export function drawMoments(state: GameState, frame: Frame, moments: Moments, options: ViewOptions = {}): void {
  const pulses = activePulses(moments);
  if (pulses.length === 0) return;
  const reduced = options.reducedMotion === true;
  const family = viewInfo(state.view).family;
  if (family === 'map') drawTopDownMoments(state, frame, pulses, moments.now, reduced);
  else if (family !== 'other') drawFirstPersonMoments(state, frame, pulses, moments.now, reduced, options, family === 'behind' ? chaseCamera(state, { reducedMotion: reduced, fixedHorizon: options.fixedHorizon }, frame.height) : undefined);
}

export interface MomentsOverlay {
  readonly moments: Moments;
  /** Follow the bus: stage crossings are collected, a lit beacon and a completed task earn a pulse at once. Returns a function that stops. */
  attach(bus: EventBus, current: () => GameState | null): () => void;
  /** Move the presentation clock on by the frame's time in seconds. */
  advance(dt: number): void;
  /** Settle what crossed since the last frame, then draw the live pulses. */
  draw(state: GameState, frame: Frame, options?: ViewOptions): void;
  /** The pulses alive now, for checking without watching. */
  active(): Pulse[];
}

export function createMomentsOverlay(): MomentsOverlay {
  const moments = createMoments();
  return {
    moments,
    attach(bus, current) {
      const stops = [
        bus.on('stage-reached', e => noteCrossing(moments, { x: e.x, y: e.y, stage: e.stage })),
        bus.on('beacon-lit', e => {
          const state = current();
          if (state) noteStrong(moments, { x: e.x + 0.5, y: e.y + 0.5, hue: state.map.regionTable[e.region]?.hue ?? 0, kind: 'beacon' });
        }),
        bus.on('task-completed', () => {
          const state = current();
          if (state) noteStrong(moments, { x: state.player.x, y: state.player.y, hue: hueAt(state.map, state.player.x, state.player.y), kind: 'task' });
        }),
      ];
      return () => stops.forEach(stop => stop());
    },
    advance: dt => advanceMoments(moments, Math.min(dt, 0.25)),
    draw(state, frame, options = {}) {
      settleMoments(moments, (x, y) => hueAt(state.map, x, y));
      drawMoments(state, frame, moments, options);
    },
    active: () => activePulses(moments),
  };
}
