// Comparing the GPU top-down renderer with the reference, scene by scene (R-08).
//
// The measure is D-02's (docs/DECISIONS.md): a GPU frame matches the reference when at least `D02.share` of the pixels differ by no
// more than `D02.near` on every channel and none by more than `D02.worst`. The scenes are written for any game: places and fields
// are chosen from the map's size and spawn, never from a map's own coordinates. The comparison page (tools/gl-compare.html) and the
// tests (tests/gl-compare.test.ts) use the same scenes and the same measure; the page runs them on a real GPU, the tests on the
// shader's text in Node.

import { hash } from '../core/rng.ts';
import { type Frame, type View, type ViewOptions, createFrame } from '../render/frame.ts';
import { drawTopDown } from '../render/topdown.ts';
import type { GameState } from '../sim/state.ts';
import { viewInfo } from '../sim/view.ts';
import type { GlFrameReport } from './topdown.ts';

/** D-02: what a GPU frame must meet against the reference frame. */
export const D02 = { near: 2, share: 0.995, worst: 16 } as const;

export interface FrameStats {
  /** How many pixels were compared. */
  readonly pixels: number;
  /** The largest difference of any channel of any pixel (0 to 255). */
  readonly max: number;
  /** The share of pixels whose every channel is within `D02.near`. */
  readonly within: number;
  /** Where the largest difference lies, or null when the frames are equal. */
  readonly at: { readonly x: number; readonly y: number } | null;
}

/** Compares the pixels at every `stride`th column and row from `offset` (all of them with the defaults). */
export function compareFrames(reference: Frame, drawn: Frame, stride = 1, offset = 0, near: number = D02.near): FrameStats {
  if (reference.width !== drawn.width || reference.height !== drawn.height) throw new RangeError('The two frames are not the same size.');
  let pixels = 0;
  let max = 0;
  let ok = 0;
  let at: { x: number; y: number } | null = null;
  for (let y = offset; y < reference.height; y += stride) {
    for (let x = offset; x < reference.width; x += stride) {
      const o = (y * reference.width + x) * 4;
      let worst = 0;
      for (let k = 0; k < 4; k++) worst = Math.max(worst, Math.abs(reference.data[o + k]! - drawn.data[o + k]!));
      pixels++;
      if (worst <= near) ok++;
      if (worst > max) { max = worst; at = { x, y }; }
    }
  }
  return { pixels, max, within: pixels === 0 ? 1 : ok / pixels, at };
}

/** True when the stats meet D-02. */
export const meetsD02 = (s: FrameStats): boolean => s.within >= D02.share && s.max <= D02.worst;

/** The frame, in amplified absolute differences, for a person to look at: gray where equal, brighter the more the frames differ. */
export function differenceFrame(reference: Frame, drawn: Frame, gain = 16): Frame {
  const out = createFrame(reference.width, reference.height);
  for (let i = 0; i < reference.data.length; i += 4) {
    let worst = 0;
    for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(reference.data[i + k]! - drawn.data[i + k]!));
    const v = Math.min(255, worst * gain);
    out.data[i] = v;
    out.data[i + 1] = worst > 0 ? v * 0.5 : 0;
    out.data[i + 2] = 0;
    out.data[i + 3] = 255;
  }
  return out;
}

/** One scene of the comparison: how to set a freshly booted state up, the view options to draw with, and the frame size. */
export interface CompareScene {
  readonly id: string;
  /** What the scene shows, in a sentence. */
  readonly label: string;
  /** What a difference here would mean, in a sentence: where to look. */
  readonly why: string;
  readonly width: number;
  readonly height: number;
  /** Sets the state up (the field, the clock, the place, the tuning) and returns the options to draw with. */
  setup(state: GameState): ViewOptions;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const topdownSize = () => viewInfo('topdown').size;

function setField(state: GameState, f: (x: number, y: number) => number): void {
  const { width, values } = state.field;
  for (let i = 0; i < values.length; i++) values[i] = f(i % width, Math.floor(i / width));
}

/** Where the player stands: the tile centre nearest (x, y) inside the map. */
function placeAt(state: GameState, x: number, y: number): void {
  state.player.x = Math.min(state.map.width - 0.5, Math.max(0.5, Math.floor(x) + 0.5));
  state.player.y = Math.min(state.map.height - 0.5, Math.max(0.5, Math.floor(y) + 0.5));
}

/** A field that is rough from tile to tile but the same every time, so a frame can be drawn again and compared. */
const rough = (x: number, y: number): number => hash(x, y, 4242) ** 1.6;

const LEVELS = [0, 0.3, 0.5, 0.7, 1] as const;

/** The scenes of the comparison, in the order the page lists them. The size of the top-down frame is the registry's. */
export function compareScenes(): CompareScene[] {
  const { width, height } = topdownSize();
  const out: CompareScene[] = [];
  for (const level of LEVELS) {
    out.push({
      id: `level-${String(Math.round(level * 100)).padStart(3, '0')}`,
      label: `Everything explored to ${level}, at the start.`,
      why: level < 0.4 ? 'Gray and coarse ground: texels, mist and the drift of the veil.' : level < 0.6 ? 'One colour at full detail: the signature hue, saturation and the art.' : level < 0.85 ? 'The hues opening: the hue range and the order the hues open in.' : 'Metal: the glint that sweeps across the ground.',
      width, height,
      setup(state) { state.field.values.fill(level); state.time = 12.5; placeAt(state, state.map.spawn.x, state.map.spawn.y); return {}; },
    });
  }
  out.push(
    { id: 'gradient', label: 'Exploration rising from the west edge to the east edge, at the middle of the map.', why: 'Every stage on screen at once; the soft change between neighbouring tiles.', width, height,
      setup(state) { setField(state, x => clamp01((x + 0.5) / state.field.width)); state.time = 12.5; placeAt(state, state.map.width / 2, state.map.height / 2); return {}; } },
    { id: 'rough', label: 'Rough exploration, tile to tile, at the start.', why: 'Smoothing between tile centres, rounded to 1/1024; a wrong edge shows as a seam along tile borders.', width, height,
      setup(state) { setField(state, rough); state.time = 123.4; placeAt(state, state.map.spawn.x, state.map.spawn.y); return {}; } },
    { id: 'late-clock', label: 'Rough exploration after a long session (the clock at 5000 seconds).', why: 'The glint and the mist at a large clock, where 32-bit floats lose precision; the veil should still drift, not jitter.', width, height,
      setup(state) { setField(state, rough); state.time = 5000.3; placeAt(state, state.map.spawn.x, state.map.spawn.y); return {}; } },
    { id: 'dither', label: 'Rough exploration with the dithered change of detail.', why: 'A hard-pixel pattern between levels of detail; it should match pixel for pixel.', width, height,
      setup(state) { setField(state, rough); Object.assign(state, { tuning: { ...state.tuning, detail: 'dither' } }); state.time = 33; placeAt(state, state.map.spawn.x, state.map.spawn.y); return {}; } },
    { id: 'thin-mist', label: 'Rough exploration with the high-contrast option (thin mist).', why: 'The veil at 0.45 of its strength.', width, height,
      setup(state) { setField(state, rough); state.time = 33; placeAt(state, state.map.spawn.x, state.map.spawn.y); return { access: { thinMist: true } }; } },
    { id: 'reduced-motion', label: 'Rough exploration with reduced motion.', why: 'The glint and the mist hold still.', width, height,
      setup(state) { setField(state, rough); state.time = 777; placeAt(state, state.map.spawn.x, state.map.spawn.y); return { reducedMotion: true }; } },
    { id: 'stage-marks', label: 'Rough exploration with the stage marks on.', why: 'The shader does not draw the marks: the page must say it fell back to the reference, and the frames must be equal.', width, height,
      setup(state) { setField(state, rough); state.time = 33; placeAt(state, state.map.spawn.x, state.map.spawn.y); return { access: { cues: true, thinMist: false } }; } },
    { id: 'wide', label: 'Rough exploration in a wide frame (the size of the chase and first-person frames).', why: 'Another frame size: the block of tiles and the camera.', width: 320, height: 200,
      setup(state) { setField(state, rough); state.time = 33; placeAt(state, state.map.spawn.x, state.map.spawn.y); return {}; } },
  );
  for (const [id, label, fx, fy] of [['corner-nw', 'The north-west corner of the map.', 0, 0], ['corner-ne', 'The north-east corner.', 1, 0], ['corner-sw', 'The south-west corner.', 0, 1], ['corner-se', 'The south-east corner.', 1, 1]] as const) {
    out.push({ id, label, why: 'The camera stops at the map edge: the block of tiles is cut there, and the field is read past the edge as the edge tile.', width, height,
      setup(state) { setField(state, rough); state.time = 90.25; placeAt(state, fx * state.map.width, fy * state.map.height); return {}; } });
  }
  return out;
}

export interface SceneResult {
  readonly scene: CompareScene;
  readonly reference: Frame;
  readonly drawn: Frame;
  readonly stats: FrameStats;
  readonly report: GlFrameReport | null;
  readonly meets: boolean;
}

/**
 * Draws one scene twice, with the reference and with `gpu`, and measures them. `boot` gives a fresh state each call. When the GPU view
 * fell back to the reference the frames are equal and `report` says why; the caller shows that, since an equal frame from the
 * reference proves nothing about the shader.
 */
export function runScene(scene: CompareScene, boot: () => GameState, gpu: { readonly view: View; readonly last: () => GlFrameReport | null }, stride = 1, offset = 0): SceneResult {
  const options = scene.setup(boot());
  const make = (): GameState => { const s = boot(); scene.setup(s); return s; };
  const reference = createFrame(scene.width, scene.height);
  drawTopDown(make(), reference, options);
  const drawn = createFrame(scene.width, scene.height);
  drawn.data.fill(7); // a pixel nothing wrote cannot pass for a match
  gpu.view(make(), drawn, options);
  const stats = compareFrames(reference, drawn, stride, offset);
  return { scene, reference, drawn, stats, report: gpu.last(), meets: meetsD02(stats) };
}
