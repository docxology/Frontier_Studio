// The Map workshop: paint tiles, collision, regions and encounter zones; create, resize and delete
// maps; set the start; preview the reveal; jump into the playtest at a clicked tile. This file is
// the page: it builds the controls, keeps what the pointer is doing, and hands every edit to
// model.ts as a command. Nothing here touches the page at module scope, so the workshop list can
// be loaded in Node. State that should survive switching workshops (the chosen map, layer, tool and
// view) is kept with context.keep.

import { HEIGHT_LIMITS, type LayerName, LAYER_NAMES, type MapFile, MapError, NO_OBJECT } from '../../content/map.ts';
import type { TilesetDef } from '../../content/project.ts';
import { createFrame } from '../../render/frame.ts';
import { pageAtlasImages } from '../../runtime/boot.ts';
import { commandsFor } from '../commands.ts';
import { getArtNote } from '../folder.ts';
import type { Workshop, WorkshopContext } from '../workshop.ts';
import { type Overlays, type Scene, buildScene, drawScene, levelTint, patchCells, regionTint, wallTint } from './draw.ts';
import {
  type Cell, COLLISION_LABELS, HEIGHT_MAX, HEIGHT_MODES, MAX_SIZE, MIN_SIZE, type PaintLayer, type Tool, authoredWorld, blockedAt, brushCells, cellValue, createMap, deleteMap, fillCells, isHeightMode, paintCells, parseFocus,
  generateProblem, generateTerrain, generatorChoices, readHeights, readLayer, readPaintLayer, rectCells, resizeCommand, resizeProblem, setStart, tilesetOf, valueProblem,
} from './model.ts';
import { type Viewport, canvasPoint, centreOn, fitView, nearestTile, panBy, tileAt, zoomAt } from './view.ts';

const CANVAS = { width: 640, height: 448 } as const;
const LAYER_TITLES: Record<PaintLayer, string> = { ground: 'Ground', objects: 'Objects', collision: 'Collision', regions: 'Regions', encounters: 'Encounters', walls: 'Wall height', levels: 'Ground level' };
/** What each height mode is, for the palette and the hint under it. */
const HEIGHT_HINTS: Record<(typeof HEIGHT_MODES)[number], string> = {
  walls: `How tall a wall stands, in quarter tiles, 0 to ${HEIGHT_LIMITS.maxWall}. 0 follows the tile kind: a wall kind is one tile tall, anything else has no wall.`,
  levels: `The level the ground stands at, 0 to ${HEIGHT_LIMITS.maxLevel}, in steps of half a tile.`,
};
const TOOL_TITLES: Record<Tool | 'start' | 'playtest', string> = { brush: 'Brush', fill: 'Fill', rect: 'Rectangle', pick: 'Picker', start: 'Set start', playtest: 'Playtest here' };
const TOOL_HINTS: Record<Tool | 'start' | 'playtest', string> = {
  brush: 'Drag to paint.', fill: 'Click to fill the joined cells that hold the same value.', rect: 'Drag a rectangle.', pick: 'Click a cell to take its value.',
  start: 'Click a cell the player can stand on to start the game there.', playtest: 'Click a cell to switch to the Playtest and stand there.',
};

type ToolName = Tool | 'start' | 'playtest';

/** What survives switching to another workshop and back. */
interface Kept {
  map: string | null;
  layer: PaintLayer;
  tool: ToolName;
  brush: number;
  value: Record<PaintLayer, number>;
  views: Record<string, Viewport>;
  preview: boolean;
  exploration: number;
  overlays: Overlays;
  /** The generator and seed the Generate form shows. */
  generator: string;
  seed: number;
}

const freshState = (): Kept => ({
  map: null,
  layer: 'ground',
  tool: 'brush',
  brush: 1,
  value: { ground: 0, objects: NO_OBJECT, collision: 1, regions: 0, encounters: 1, walls: 4, levels: 1 },
  views: {},
  preview: false,
  exploration: 0.5,
  overlays: { collision: false, regions: false, encounters: false, entities: true, grid: true, heights: null },
  generator: 'islands',
  seed: 1,
});

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: { className?: string; text?: string; id?: string } = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.className) e.className = props.className;
  if (props.id) e.id = props.id;
  if (props.text !== undefined) e.textContent = props.text;
  e.append(...children);
  return e;
}

const button = (text: string, onClick: () => void, title?: string): HTMLButtonElement => {
  const b = el('button', { text });
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
};

const cssRgb = (c: readonly number[]): string => `rgb(${Math.round(c[0]! * 255)} ${Math.round(c[1]! * 255)} ${Math.round(c[2]! * 255)})`;

interface Stroke {
  readonly tool: Tool;
  readonly layer: PaintLayer;
  readonly value: number;
  readonly anchor: Cell;
  last: Cell;
  readonly points: Cell[];
  /** The cells the draft has changed so far (brush). */
  readonly touched: Set<number>;
  /** The far corner of the rectangle so far. */
  corner: Cell;
}

function mountMap(host: HTMLElement, context: WorkshopContext): () => void {
  const { store } = context;
  const history = commandsFor(store);
  const state = context.keep<Kept>('map-workshop', freshState);

  // ---- The page ----
  const root = el('div', { className: 'mapshop' });
  const side = el('aside', { className: 'map-side' });
  const stage = el('section', { className: 'map-stage' });
  stage.setAttribute('aria-label', 'Map');
  const message = el('p', { className: 'map-message' });
  message.setAttribute('role', 'status');
  const notice = el('p', { className: 'notice' });
  notice.hidden = true;
  const wrap = el('div', { className: 'map-canvas' });
  const base = el('canvas');
  base.width = CANVAS.width;
  base.height = CANVAS.height;
  base.setAttribute('aria-label', 'The map');
  const overlayCanvas = el('canvas', { className: 'map-over' });
  overlayCanvas.width = CANVAS.width;
  overlayCanvas.height = CANVAS.height;
  overlayCanvas.setAttribute('aria-hidden', 'true');
  wrap.append(base, overlayCanvas);
  const status = el('p', { className: 'map-status dim' });
  status.setAttribute('aria-live', 'off');
  const zoomRow = el('div', { className: 'map-row' });
  stage.append(notice, message, wrap, status, zoomRow);
  root.append(side, stage);
  host.append(root);

  const baseCtx = base.getContext('2d');
  const overCtx = overlayCanvas.getContext('2d');
  if (!baseCtx || !overCtx) throw new Error('This browser gave no 2D canvas context for the map.');
  const frame = createFrame(CANVAS.width, CANVAS.height);
  const image = new ImageData(frame.data as Uint8ClampedArray<ArrayBuffer>, CANVAS.width, CANVAS.height);

  // ---- What is open ----
  let scene: Scene | null = null;
  let sceneFile: unknown = null;
  let sceneValue: unknown = null;
  let sceneProblem = '';
  let stroke: Stroke | null = null;
  let panning: { x: number; y: number } | null = null;
  let hover: Cell | null = null;
  let highlight: { row?: number; start?: boolean } = {};
  let frameRequest = 0;
  let disposed = false;
  // Which of the collapsible forms are open, so repainting the controls does not close them.
  const formOpen = { create: false, resize: false, generate: false };
  const remember = (details: HTMLDetailsElement, key: keyof typeof formOpen) => {
    details.open = formOpen[key];
    details.addEventListener('toggle', () => {
      formOpen[key] = details.open;
    });
  };

  const say = (text: string) => {
    message.textContent = text;
  };
  const fileNow = (): MapFile | null => (state.map !== null && Object.hasOwn(store.maps, state.map) ? (store.maps[state.map] as MapFile) : null);
  const viewNow = (): Viewport => {
    const file = fileNow();
    const size = file ? { width: file.width, height: file.height } : { width: 1, height: 1 };
    let v = state.map === null ? undefined : state.views[state.map];
    if (!v) {
      v = fitView(size, CANVAS);
      if (state.map !== null) state.views[state.map] = v;
    }
    return v;
  };
  const setView = (v: Viewport) => {
    if (state.map !== null) state.views[state.map] = v;
  };
  const sceneNow = (): Scene | null => scene;
  const sizeNow = () => (scene ? { width: scene.file.width, height: scene.file.height } : { width: 1, height: 1 });

  // ---- Drawing ----
  const drawOptions = () => ({ preview: state.preview ? state.exploration : null, overlays: state.overlays });
  const present = () => baseCtx.putImageData(image, 0, 0);
  const drawAll = () => {
    frameRequest = 0;
    if (disposed) return;
    if (!scene) {
      baseCtx.clearRect(0, 0, CANVAS.width, CANVAS.height);
      drawOverlay();
      return;
    }
    drawScene(frame, scene, viewNow(), drawOptions());
    present();
    drawOverlay();
  };
  const later = () => {
    if (!frameRequest) frameRequest = requestAnimationFrame(drawAll);
  };
  const drawCells = (cells: readonly number[]) => {
    if (!scene) return;
    drawScene(frame, scene, viewNow(), drawOptions(), cells);
    present();
  };

  const tileRect = (v: Viewport, x: number, y: number, w = 1, h = 1) => [v.ox + x * v.zoom, v.oy + y * v.zoom, w * v.zoom, h * v.zoom] as const;
  function drawOverlay(): void {
    overCtx!.clearRect(0, 0, CANVAS.width, CANVAS.height);
    if (!scene) return;
    const v = viewNow();
    const ctx = overCtx!;
    const world = authoredWorld(store.value);
    if (world && world.start.map === scene.file.name) {
      const [x, y, w, h] = tileRect(v, world.start.x, world.start.y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, Math.max(4, w * 0.45), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (highlight.row !== undefined && highlight.row < scene.file.height) {
      const [x, y, w, h] = tileRect(v, 0, highlight.row, scene.file.width, 1);
      ctx.fillStyle = 'rgba(255, 230, 90, 0.28)';
      ctx.fillRect(x, y, w, Math.max(2, h));
    }
    if (highlight.start && world && world.start.map === scene.file.name) {
      const [x, y, w, h] = tileRect(v, world.start.x, world.start.y);
      ctx.fillStyle = 'rgba(255, 230, 90, 0.5)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#fff';
    if (stroke && stroke.tool === 'rect') {
      const x0 = Math.min(stroke.anchor.x, stroke.corner.x);
      const y0 = Math.min(stroke.anchor.y, stroke.corner.y);
      const [x, y, w, h] = tileRect(v, x0, y0, Math.abs(stroke.corner.x - stroke.anchor.x) + 1, Math.abs(stroke.corner.y - stroke.anchor.y) + 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    } else if (hover) {
      const size = state.tool === 'brush' ? state.brush : 1;
      const back = Math.floor((size - 1) / 2);
      const [x, y, w, h] = tileRect(v, hover.x - back, hover.y - back, size, size);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }

  // ---- Which map, and what is wrong with it ----
  const tilesetDef = (file: MapFile): TilesetDef | null => {
    const sets = (store.value as { tilesets?: unknown }).tilesets;
    return Array.isArray(sets) ? ((sets.find(t => (t as { id?: unknown }).id === file.tileset) as TilesetDef | undefined) ?? null) : null;
  };

  const ensureScene = (): void => {
    const file = fileNow();
    if (file === sceneFile && store.value === sceneValue && (scene !== null || file === null)) return;
    sceneFile = file;
    sceneValue = store.value;
    scene = null;
    sceneProblem = '';
    notice.hidden = true;
    if (!file) return;
    const set = tilesetDef(file);
    if (!set) {
      sceneProblem = `The map '${file.name}' names the tileset '${file.tileset}', which the project does not have. See the problems list in the header.`;
      return;
    }
    try {
      scene = buildScene(file, set, set.atlas ? pageAtlasImages()[set.atlas.file] : undefined);
    } catch (error) {
      sceneProblem = error instanceof MapError ? `The map file '${file.name}' has problems, so it cannot be drawn. ${error.problems.slice(0, 3).map(p => `${p.path || '(root)'}: ${p.message}`).join('; ')}${error.problems.length > 3 ? `; and ${error.problems.length - 3} more` : ''}. See the problems list in the header.` : String(error);
      return;
    }
    if (scene.artNote) {
      notice.textContent = [scene.artNote, getArtNote()].filter(Boolean).join(' ');
      notice.hidden = false;
    }
  };

  const chooseMap = (name: string) => {
    state.map = name;
    highlight = {};
    refresh();
  };

  // ---- Controls ----
  const refreshSide = () => {
    side.replaceChildren();
    const world = authoredWorld(store.value);
    if (!world) {
      side.append(el('p', { text: 'This project’s world is generated from a seed, so it has no map files to paint. Bake one into a map file with node tools/bake-map.mjs, then open its folder here.', className: 'dim' }));
      return;
    }
    // Maps
    side.append(el('h2', { text: 'Maps' }));
    const list = el('ul', { className: 'map-list' });
    for (const name of world.maps) {
      const b = el('button', { text: name });
      b.type = 'button';
      b.setAttribute('aria-pressed', String(name === state.map));
      if (!Object.hasOwn(store.maps, name)) b.title = 'The file for this map is missing; see the problems list.';
      b.addEventListener('click', () => chooseMap(name));
      const li = el('li', {}, b);
      if (world.start.map === name) li.append(el('span', { className: 'dim', text: ' start' }));
      list.append(li);
    }
    side.append(list);
    const actions = el('div', { className: 'map-row' });
    const del = button('Delete map', () => attempt(() => {
      const name = state.map!;
      deleteMap(store, history, name);
      say(`Deleted '${name}'. Undo brings it back.`);
    }));
    del.disabled = state.map === null || state.map === world.start.map;
    del.title = del.disabled && state.map !== null ? 'The start map cannot be deleted; set the start on another map first.' : 'Delete the selected map (undoable)';
    actions.append(del);
    side.append(actions);

    const file = fileNow();
    const kinds = file ? tilesetOf(store.value, file)?.kinds ?? [] : [];

    // New map
    const create = el('details', { className: 'map-form' });
    remember(create, 'create');
    create.append(el('summary', { text: 'New map' }));
    const nameIn = el('input');
    nameIn.type = 'text';
    nameIn.placeholder = 'cave-mouth';
    nameIn.setAttribute('aria-label', 'Name of the new map');
    const widthIn = numberInput(32, 'Width of the new map');
    const heightIn = numberInput(24, 'Height of the new map');
    const groundSel = kindSelect(kinds.map(k => k.key), 0, 'Ground tile of the new map');
    create.append(labelled('Name', nameIn), labelled('Width', widthIn), labelled('Height', heightIn), labelled('Ground', groundSel), button('Create', () => attempt(() => {
      const name = nameIn.value.trim();
      createMap(store, history, { name, width: Number(widthIn.value), height: Number(heightIn.value), ground: Number(groundSel.value), ...(file ? { regions: file.regions } : {}) });
      state.map = name;
      say(`Created '${name}'. It is not yet reachable in the game: set the start on it to walk there.`);
    })));
    side.append(create);

    // Resize
    if (file) {
      const resize = el('details', { className: 'map-form' });
      remember(resize, 'resize');
      resize.append(el('summary', { text: 'Resize this map' }));
      const w = numberInput(file.width, 'New width');
      const h = numberInput(file.height, 'New height');
      const pad = kindSelect(kinds.map(k => k.key), 0, 'Ground tile for new cells');
      resize.append(
        el('p', { className: 'dim', text: `Keeps what is there from the top left. Sizes run ${MIN_SIZE} to ${MAX_SIZE}.` }),
        labelled('Width', w), labelled('Height', h), labelled('New cells', pad),
        button('Resize', () => attempt(() => {
          const nw = Number(w.value);
          const nh = Number(h.value);
          const why = resizeProblem(store.value, file, nw, nh);
          if (why) throw new Error(why);
          history.group(`Resize ${file.name} to ${nw} by ${nh}`, () => history.run(resizeCommand(file.name, nw, nh, Number(pad.value))));
          if (state.map !== null) delete state.views[state.map];
          say(`Resized '${file.name}' to ${nw} by ${nh}.`);
        })),
      );
      side.append(resize);
    }

    // Generate terrain (W-11): a seeded generator fills the whole map; Redo tries the next seed.
    if (file) {
      const generate = el('details', { className: 'map-form' });
      remember(generate, 'generate');
      generate.append(el('summary', { text: 'Generate terrain' }));
      const kind = el('select');
      kind.setAttribute('aria-label', 'Kind of terrain to generate');
      for (const g of generatorChoices()) kind.append(new Option(g.title, g.name, false, g.name === state.generator));
      kind.addEventListener('change', () => {
        state.generator = kind.value;
      });
      const seedIn = numberInput(state.seed, 'Seed', 0, 4294967295);
      seedIn.addEventListener('change', () => {
        state.seed = Number(seedIn.value);
      });
      const run = (seed: number) => attempt(() => {
        const result = generateTerrain(store, history, file.name, state.generator, seed);
        state.seed = seed;
        say(`Generated ${state.generator} terrain on '${file.name}' from seed ${seed}${result.movedStart ? ' and moved the start onto it' : ''}. Undo brings the old map back.`);
      });
      const why = generateProblem(store.value, file);
      const go = button('Generate', () => run(Number(seedIn.value)), 'Replace the ground, objects, collision and regions of this map (undoable)');
      const redo = button('Redo', () => run(Number(seedIn.value) + 1), 'The same kind with the next seed (undoable)');
      go.disabled = redo.disabled = why !== null;
      generate.append(
        el('p', { className: 'dim', text: 'Replaces this map’s ground, objects, collision and regions with a new world of its own size and regions: one beacon in each region, every one reachable from the start. Entities, warps and encounter zones stay where they are.' }),
        labelled('Kind', kind), labelled('Seed', seedIn), el('div', { className: 'map-row' }, go, redo),
        ...(why ? [el('p', { className: 'dim', text: why })] : []),
      );
      side.append(generate);
    }

    // Layer and tool
    side.append(el('h2', { text: 'Layer' }));
    const layers = el('div', { className: 'map-row wrap' });
    for (const layer of [...LAYER_NAMES, ...HEIGHT_MODES] as PaintLayer[]) {
      const b = button(LAYER_TITLES[layer], () => {
        state.layer = layer;
        // Painting heights shows them: the view of that mode goes over the map.
        if (isHeightMode(layer)) state.overlays = { ...state.overlays, heights: layer };
        refreshSide();
        later();
      }, isHeightMode(layer) ? HEIGHT_HINTS[layer] : undefined);
      b.setAttribute('aria-pressed', String(state.layer === layer));
      layers.append(b);
    }
    side.append(layers);
    side.append(el('h2', { text: 'Tool' }));
    const tools = el('div', { className: 'map-row wrap' });
    for (const tool of Object.keys(TOOL_TITLES) as ToolName[]) {
      const b = button(TOOL_TITLES[tool], () => {
        state.tool = tool;
        say(TOOL_HINTS[tool]);
        refreshSide();
      }, TOOL_HINTS[tool]);
      b.setAttribute('aria-pressed', String(state.tool === tool));
      tools.append(b);
    }
    side.append(tools);
    if (state.tool === 'brush') {
      const size = el('select');
      size.setAttribute('aria-label', 'Brush size');
      for (const n of [1, 2, 3, 4, 6, 8]) size.append(new Option(`${n} by ${n}`, String(n), false, n === state.brush));
      size.addEventListener('change', () => {
        state.brush = Number(size.value);
      });
      side.append(labelled('Brush', size));
    }

    // Palette
    side.append(el('h2', { text: `${LAYER_TITLES[state.layer]} value` }));
    side.append(palette(file, kinds));

    // View
    side.append(el('h2', { text: 'Show' }));
    const shown = el('div', { className: 'map-checks' });
    for (const key of ['collision', 'regions', 'encounters', 'entities', 'grid'] as const) {
      shown.append(checkbox(key[0]!.toUpperCase() + key.slice(1), state.overlays[key], (on) => {
        state.overlays = { ...state.overlays, [key]: on };
        later();
      }));
    }
    side.append(shown);
    const heightsSel = el('select');
    heightsSel.setAttribute('aria-label', 'Heights shown over the map');
    for (const [value, text] of [['', 'No heights'], ['walls', 'Wall heights'], ['levels', 'Ground levels']] as const) heightsSel.append(new Option(text, value, false, (state.overlays.heights ?? '') === value));
    heightsSel.addEventListener('change', () => {
      state.overlays = { ...state.overlays, heights: heightsSel.value === '' ? null : (heightsSel.value as 'walls' | 'levels') };
      later();
    });
    side.append(labelled('Heights', heightsSel));
    const range = el('input');
    range.type = 'range';
    range.min = '0';
    range.max = '100';
    range.value = String(Math.round(state.exploration * 100));
    range.disabled = !state.preview;
    range.setAttribute('aria-label', 'Exploration value to preview');
    const readout = el('span', { className: 'dim', text: state.exploration.toFixed(2) });
    range.addEventListener('input', () => {
      state.exploration = Number(range.value) / 100;
      readout.textContent = state.exploration.toFixed(2);
      later();
    });
    side.append(checkbox('Preview the reveal', state.preview, (on) => {
      state.preview = on;
      range.disabled = !on;
      later();
    }), el('div', { className: 'map-row' }, range, readout));
  };

  const attempt = (action: () => void) => {
    try {
      action();
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
    }
    refresh();
  };

  function palette(file: MapFile | null, kinds: readonly { key: string; color: readonly number[]; solid: boolean }[]): HTMLElement {
    const box = el('div', { className: 'map-palette' });
    const choose = (value: number) => {
      state.value[state.layer] = value;
      refreshSide();
    };
    const swatch = (label: string, value: number, color: string, title?: string) => {
      const b = el('button', {}, el('i', {}), label);
      b.type = 'button';
      (b.firstChild as HTMLElement).style.background = color;
      b.setAttribute('aria-pressed', String(state.value[state.layer] === value));
      if (title) b.title = title;
      b.addEventListener('click', () => choose(value));
      box.append(b);
    };
    switch (state.layer) {
      case 'ground':
      case 'objects':
        if (state.layer === 'objects') swatch('None', NO_OBJECT, 'transparent', 'Take the object away');
        kinds.forEach((k, i) => swatch(`${i} ${k.key}`, i, cssRgb(k.color), k.solid ? 'Blocks walking' : 'Walkable'));
        break;
      case 'collision':
        COLLISION_LABELS.forEach((label, i) => swatch(`${i} ${label}`, i, ['#888', '#e24', '#3d6'][i]!));
        break;
      case 'regions':
        file?.regions.forEach((r, i) => swatch(`${i} ${r.name}`, i, cssRgb(regionTint(r.hue))));
        break;
      case 'walls':
      case 'levels': {
        const mode = state.layer;
        const max = HEIGHT_MAX[mode];
        const tint = mode === 'walls' ? wallTint : levelTint;
        const presets = mode === 'walls' ? [0, 2, 4, 8, 16, HEIGHT_LIMITS.maxWall] : Array.from({ length: max + 1 }, (_, n) => n);
        for (const n of presets) swatch(String(n), n, cssRgb(tint(n)), n === 0 ? 'Clear: the tile kind decides' : undefined);
        const n = numberInput(state.value[mode], mode === 'walls' ? 'Wall height' : 'Ground level', 0, max);
        n.addEventListener('change', () => {
          state.value[mode] = Math.min(max, Math.max(0, Math.round(Number(n.value))));
          refreshSide();
        });
        box.append(labelled('Value', n), el('p', { className: 'dim', text: HEIGHT_HINTS[mode] }));
        break;
      }
      case 'encounters': {
        swatch('None', 0, 'transparent', 'No encounter zone');
        const n = numberInput(state.value.encounters, 'Encounter zone number', 0, 255);
        n.addEventListener('change', () => {
          const v = Math.min(255, Math.max(0, Math.round(Number(n.value))));
          state.value.encounters = v;
          refreshSide();
        });
        box.append(labelled('Zone', n));
        break;
      }
    }
    return box;
  }

  // ---- Acting on the map ----
  const describe = (c: Cell): string => {
    const file = fileNow();
    if (!file) return '';
    const kinds = tilesetOf(store.value, file)?.kinds ?? [];
    const name = (i: number) => (i === NO_OBJECT ? 'none' : (kinds[i]?.key ?? `kind ${i}`));
    try {
      const col = cellValue(file, 'collision', c.x, c.y);
      return `(${c.x}, ${c.y})  ground ${name(cellValue(file, 'ground', c.x, c.y))}  object ${name(cellValue(file, 'objects', c.x, c.y))}  collision ${COLLISION_LABELS[col]?.toLowerCase() ?? col}  region ${file.regions[cellValue(file, 'regions', c.x, c.y)]?.name ?? '?'}  zone ${cellValue(file, 'encounters', c.x, c.y)}  wall height ${readHeights(file, 'walls')[c.y * file.width + c.x]}  ground level ${readHeights(file, 'levels')[c.y * file.width + c.x]}`;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };

  const commit = () => {
    const s = stroke;
    stroke = null;
    const file = fileNow();
    if (!s || !scene || !file) return;
    try {
      let cells: number[] = [];
      if (s.tool === 'brush') cells = [...s.touched];
      else if (s.tool === 'rect') cells = rectCells(file, s.anchor, s.corner);
      const bad = valueProblem(s.layer, s.value, { kinds: tilesetOf(store.value, file)?.kinds.length ?? 0, regions: file.regions.length });
      if (bad) throw new Error(bad);
      const done = paintCells(history, file, s.layer, cells, s.value, s.tool === 'rect' ? 'Rectangle of' : 'Paint');
      say(done.changed === 0 ? 'Nothing changed.' : `Painted ${done.changed} ${s.layer} cell${done.changed === 1 ? '' : 's'}. One undo takes them back.`);
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      sceneFile = null; // the draft never reached the store; draw what the store holds
    }
    refresh();
  };

  const cancelStroke = () => {
    stroke = null;
    sceneFile = null;
    refresh();
  };

  const playtestAt = (c: Cell) => {
    const file = fileNow();
    const world = authoredWorld(store.value);
    if (!file || !world) return;
    if (world.start.map !== file.name) return say(`Only the start map is played so far, and that is '${world.start.map}'. Use Set start here to make '${file.name}' the start, then try again.`);
    const kinds = tilesetOf(store.value, file)?.kinds ?? [];
    if (blockedAt(file, kinds, c.x, c.y)) return say(`(${c.x}, ${c.y}) is blocked; the player could not stand there.`);
    if (!store.valid) return say('The project has problems, so there is no game to play. See the list in the header.');
    if (!context.open) return context.fail(new Error('This studio shell cannot switch workshops, so Playtest here has nowhere to go.'));
    try {
      context.open('playtest');
      const hooks = (window as unknown as { __frontier?: { teleport(x: number, y: number): void } }).__frontier;
      if (!hooks) throw new Error('The Playtest has not started, so there is no game to move the player in.');
      hooks.teleport(c.x + 0.5, c.y + 0.5);
    } catch (error) {
      context.fail(error);
    }
  };

  const pointAt = (e: PointerEvent): { px: number; py: number } => {
    const p = canvasPoint(overlayCanvas.getBoundingClientRect(), e.clientX, e.clientY, CANVAS);
    return { px: p.x, py: p.y };
  };

  overlayCanvas.addEventListener('contextmenu', e => e.preventDefault());
  overlayCanvas.addEventListener('pointerdown', (e) => {
    if (!scene) return;
    const { px, py } = pointAt(e);
    overlayCanvas.setPointerCapture(e.pointerId);
    if (e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey)) {
      panning = { x: px, y: py };
      return;
    }
    if (e.button !== 0) return;
    const c = tileAt(viewNow(), sizeNow(), px, py);
    if (!c) return;
    highlight = {};
    const file = scene.file;
    if (state.tool === 'pick') {
      state.value[state.layer] = readPaintLayer(file, state.layer)[c.y * file.width + c.x]!;
      state.tool = 'brush';
      say(`Took ${LAYER_TITLES[state.layer].toLowerCase()} value ${state.value[state.layer]}.`);
      refreshSide();
    } else if (state.tool === 'start') {
      attempt(() => {
        setStart(store, history, file.name, c.x, c.y);
        say(`The game now starts on '${file.name}' at (${c.x}, ${c.y}).`);
      });
    } else if (state.tool === 'playtest') {
      playtestAt(c);
    } else if (state.tool === 'fill') {
      attempt(() => {
        const bad = valueProblem(state.layer, state.value[state.layer], { kinds: tilesetOf(store.value, file)?.kinds.length ?? 0, regions: file.regions.length });
        if (bad) throw new Error(bad);
        const done = paintCells(history, file, state.layer, fillCells(file, readPaintLayer(file, state.layer), c.x, c.y), state.value[state.layer], 'Fill');
        say(done.changed === 0 ? 'Nothing changed.' : `Filled ${done.changed} cell${done.changed === 1 ? '' : 's'}.`);
      });
    } else {
      stroke = { tool: state.tool, layer: state.layer, value: state.value[state.layer], anchor: c, last: c, points: [c], touched: new Set(), corner: c };
      if (stroke.tool === 'brush') paintDraft(c, c);
      else drawOverlay();
    }
  });

  /** Paint the cells from `a` to `b` into the draft: visible at once, a command only when the stroke ends. */
  const paintDraft = (a: Cell, b: Cell) => {
    if (!stroke || !scene) return;
    const bad = valueProblem(stroke.layer, stroke.value, { kinds: tilesetOf(store.value, scene.file)?.kinds.length ?? 0, regions: scene.file.regions.length });
    if (bad) {
      say(bad);
      return;
    }
    const current = layerArray(scene, stroke.layer);
    const cells = brushCells(scene.file, a === b ? [a] : [a, b], state.brush).filter(i => current[i] !== stroke!.value);
    if (cells.length === 0) return;
    patchCells(scene, stroke.layer, cells, stroke.value);
    for (const i of cells) stroke.touched.add(i);
    drawCells(cells);
  };
  const layerArray = (s: Scene, layer: PaintLayer): Uint8Array => (layer === 'walls' ? s.world.heights! : layer === 'levels' ? s.world.levels! : layer === 'ground' ? s.decoded.ground : layer === 'objects' ? s.decoded.objects : layer === 'collision' ? s.decoded.collision : layer === 'regions' ? s.decoded.regionIds : s.decoded.encounters);

  overlayCanvas.addEventListener('pointermove', (e) => {
    if (!scene) return;
    const { px, py } = pointAt(e);
    if (panning) {
      setView(panBy(viewNow(), px - panning.x, py - panning.y, sizeNow(), CANVAS));
      panning = { x: px, y: py };
      later();
      return;
    }
    const v = viewNow();
    hover = tileAt(v, sizeNow(), px, py);
    status.textContent = hover ? describe(hover) : '';
    if (stroke) {
      const c = nearestTile(v, sizeNow(), px, py);
      if (stroke.tool === 'brush') {
        paintDraft(stroke.last, c);
        stroke.last = c;
      } else if (stroke.tool === 'rect') stroke.corner = c;
    }
    drawOverlay();
  });
  overlayCanvas.addEventListener('pointerup', (e) => {
    panning = null;
    if (overlayCanvas.hasPointerCapture(e.pointerId)) overlayCanvas.releasePointerCapture(e.pointerId);
    commit();
  });
  overlayCanvas.addEventListener('lostpointercapture', () => {
    panning = null;
    commit();
  });
  overlayCanvas.addEventListener('pointercancel', () => {
    panning = null;
    cancelStroke();
  });
  overlayCanvas.addEventListener('pointerleave', () => {
    hover = null;
    drawOverlay();
  });
  overlayCanvas.addEventListener('wheel', (e) => {
    if (!scene) return;
    e.preventDefault();
    const { x, y } = canvasPoint(overlayCanvas.getBoundingClientRect(), e.clientX, e.clientY, CANVAS);
    const v = viewNow();
    setView(zoomAt(v, v.zoom + (e.deltaY < 0 ? 1 : -1), x, y, sizeNow(), CANVAS));
    refreshZoom();
    later();
  }, { passive: false });

  const refreshZoom = () => {
    zoomRow.replaceChildren();
    if (!scene) return;
    const step = (d: number) => {
      const v = viewNow();
      setView(zoomAt(v, v.zoom + d, CANVAS.width / 2, CANVAS.height / 2, sizeNow(), CANVAS));
      refreshZoom();
      later();
    };
    zoomRow.append(
      button('Zoom out', () => step(-1)),
      el('span', { className: 'dim', text: `${viewNow().zoom}x` }),
      button('Zoom in', () => step(1)),
      button('Fit', () => {
        setView(fitView(sizeNow(), CANVAS));
        refreshZoom();
        later();
      }),
      el('span', { className: 'dim', text: 'Wheel zooms; right-drag, middle-drag or Shift-drag pans.' }),
    );
  };

  // ---- Putting it together ----
  function refresh(): void {
    if (disposed) return;
    const world = authoredWorld(store.value);
    if (world && (state.map === null || !world.maps.includes(state.map))) state.map = world.start.map;
    ensureScene();
    refreshSide();
    refreshZoom();
    if (!world) say('');
    else if (sceneProblem) say(sceneProblem);
    else if (!message.textContent) say(TOOL_HINTS[state.tool]);
    drawAll();
  }

  // A validation path asks for a map, a layer, a row or the start.
  const focus = parseFocus(context.focus);
  {
    const world = authoredWorld(store.value);
    if (world) {
      const name = focus.map ?? (focus.mapIndex !== undefined ? world.maps[focus.mapIndex] : undefined) ?? (focus.start ? world.start.map : undefined);
      if (name !== undefined) state.map = name;
      if (focus.layer) state.layer = focus.layer;
      if (focus.row !== undefined) highlight = { row: focus.row };
      if (focus.start) highlight = { start: true };
    }
  }
  const unsubscribe = store.subscribe(() => {
    // A stroke in progress is a draft; the store is read again when it ends.
    if (!stroke) refresh();
  });
  refresh();
  {
    // Scroll the asked-for row or start into view.
    const world = authoredWorld(store.value);
    if (sceneNow()) {
      if (highlight.row !== undefined) setView(centreOn(viewNow(), Math.floor(sceneNow()!.file.width / 2), highlight.row, sizeNow(), CANVAS));
      else if (highlight.start && world) setView(centreOn(viewNow(), world.start.x, world.start.y, sizeNow(), CANVAS));
      drawAll();
    }
  }

  return () => {
    if (stroke) commit();
    disposed = true;
    if (frameRequest) cancelAnimationFrame(frameRequest);
    unsubscribe();
    root.remove();
  };
}

// ---- Small form pieces ----

function labelled(text: string, input: HTMLElement): HTMLLabelElement {
  const label = el('label', { className: 'map-field' }, el('span', { text }), input);
  return label;
}

function numberInput(value: number, label: string, min = MIN_SIZE, max = MAX_SIZE): HTMLInputElement {
  const input = el('input');
  input.type = 'number';
  input.min = String(min);
  input.max = String(max);
  input.value = String(value);
  input.setAttribute('aria-label', label);
  return input;
}

function kindSelect(keys: readonly string[], selected: number, label: string): HTMLSelectElement {
  const select = el('select');
  select.setAttribute('aria-label', label);
  keys.forEach((key, i) => select.append(new Option(`${i} ${key}`, String(i), false, i === selected)));
  return select;
}

function checkbox(text: string, checked: boolean, onChange: (on: boolean) => void): HTMLLabelElement {
  const input = el('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', { className: 'map-check' }, input, el('span', { text }));
}

export const mapWorkshop: Workshop = {
  id: 'map',
  title: 'Maps',
  blurb: 'Paint tiles, regions and collisions.',
  status: 'live',
  mount: mountMap,
};
