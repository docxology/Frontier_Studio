// The species' sprite slot, as the Creatures workshop edits it. A species may name one sprite of a tileset's atlas (`species[].sprite`):
// its south cells are its front, its north cells its back, one cell for each frame (docs/DECISIONS.md, "A species' sprite is an atlas
// sprite"). This file reads the sprites an atlas holds, picks one for a species (or takes it away), cuts a picture out of the images the
// studio holds, and makes the edits that start a new sprite: room in the image, four named cells, the sprite, its first pixels, the
// species' field and the provenance record, all as commands that run as one undo step. Drawing the pixels uses the Art workshop's own
// operations (src/studio/art/model.ts). Pure and headless, so it is tested in Node.

import { type Sprite, createSprite } from '../../render/sprite.ts';
import { scaleSprite } from '../../render/creature.ts';
import { type Command, insertItemCommand, setValueCommand } from '../commands.ts';
import { type ArtImages, type ProvenanceRecord, type ProvenanceRecords } from '../art/files.ts';
import { type Cell, cellOrigin, imageCommand, provenanceCommand } from '../art/model.ts';
import { keyCommand } from '../reveal/model.ts';
import { type Edit, readRoster } from './model.ts';
import { placeholderSprite } from './placeholder.ts';

/** The two sides of a creature the slot holds, and how many frames each has. */
export type Side = 'front' | 'back';
export const SIDES: readonly Side[] = ['front', 'back'];
export const SLOT_FRAMES = 2;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);

/** One sprite of an atlas, as the workshop reads it. */
export interface AtlasSprite {
  /** The tileset that holds the atlas, by position. */
  readonly tileset: number;
  readonly file: string;
  /** Pixels per cell side. */
  readonly size: number;
  readonly id: string;
  /** The cell names of the front (south) and the back (north), one for each frame. */
  readonly front: readonly string[];
  readonly back: readonly string[];
}

/** Every sprite of every atlas of the project, in order. A malformed entry is left out; the validation panel reports it. */
export function atlasSprites(project: unknown): AtlasSprite[] {
  const sets = isObject(project) && Array.isArray(project.tilesets) ? project.tilesets : [];
  const out: AtlasSprite[] = [];
  sets.forEach((t, tileset) => {
    const atlas = isObject(t) && isObject(t.atlas) ? t.atlas : null;
    if (!atlas || typeof atlas.file !== 'string' || typeof atlas.size !== 'number' || !Array.isArray(atlas.sprites)) return;
    for (const s of atlas.sprites) if (isObject(s) && typeof s.id === 'string') out.push({ tileset, file: atlas.file, size: atlas.size, id: s.id, front: strings(s.south), back: strings(s.north) });
  });
  return out;
}

/** The sprite a species names, or null when it names none or the atlas does not describe it. */
export function slotOf(project: unknown, speciesId: string): AtlasSprite | null {
  const species = readRoster(project).find(s => s.id === speciesId);
  return species?.sprite == null ? null : (atlasSprites(project).find(s => s.id === species.sprite) ?? null);
}

/** The place of a named cell in an atlas, or null. */
export function cellOf(project: unknown, tileset: number, name: string): Cell | null {
  const t = isObject(project) && Array.isArray(project.tilesets) ? project.tilesets[tileset] : undefined;
  const cells = isObject(t) && isObject(t.atlas) && Array.isArray(t.atlas.cells) ? t.atlas.cells : [];
  const found = cells.find(c => isObject(c) && c.name === name);
  return isObject(found) && typeof found.col === 'number' && typeof found.row === 'number' ? { col: found.col, row: found.row } : null;
}

/** The cell a side and frame of a sprite draw from (frames wrap), with the file and size it lies in. Null when the atlas lacks the cell. */
export function slotCell(project: unknown, sprite: AtlasSprite, side: Side, frame: number): { readonly file: string; readonly size: number; readonly name: string; readonly cell: Cell } | null {
  const names = side === 'front' ? sprite.front : sprite.back;
  if (names.length === 0) return null;
  const name = names[((frame % names.length) + names.length) % names.length]!;
  const cell = cellOf(project, sprite.tileset, name);
  return cell ? { file: sprite.file, size: sprite.size, name, cell } : null;
}

/** The picture of one side and frame, cut from the open images (not from a map): null when the image is not open or lacks the cell. */
export function slotPicture(project: unknown, art: ArtImages, sprite: AtlasSprite, side: Side, frame: number): Sprite | null {
  const at = slotCell(project, sprite, side, frame);
  const image = at ? art[at.file] : undefined;
  if (!at || !image) return null;
  const o = cellOrigin(image, at.cell, at.size);
  const out = createSprite(at.size, at.size);
  for (let y = 0; y < at.size; y++) out.data.set(image.data.subarray(((o.y + y) * image.width + o.x) * 4, ((o.y + y) * image.width + o.x + at.size) * 4), y * at.size * 4);
  return out;
}

/** What draws from a cell: the sprites that list it (and the facing and frame) and the species that use each. For the Art workshop's list of cells. */
export function cellUses(project: unknown, file: string, cell: string): { sprite: string; parts: string[]; species: string[] }[] {
  const sets = isObject(project) && Array.isArray(project.tilesets) ? project.tilesets : [];
  const roster = readRoster(project);
  const out: { sprite: string; parts: string[]; species: string[] }[] = [];
  for (const t of sets) {
    const atlas = isObject(t) && isObject(t.atlas) ? t.atlas : null;
    if (!atlas || atlas.file !== file || !Array.isArray(atlas.sprites)) continue;
    for (const s of atlas.sprites) {
      if (!isObject(s) || typeof s.id !== 'string') continue;
      const parts: string[] = [];
      for (const [key, label] of [['south', 'front'], ['north', 'back'], ['east', 'east'], ['west', 'west']] as const) strings(s[key]).forEach((name, i) => { if (name === cell) parts.push(`${label} ${i + 1}`); });
      if (parts.length > 0) out.push({ sprite: s.id, parts, species: roster.filter(r => r.sprite === s.id).map(r => r.name || r.id) });
    }
  }
  return out;
}

// ---- Choosing a sprite for a species -------------------------------------------------------

const speciesPath = (index: number, ...rest: (string | number)[]) => ['species', index, ...rest];

/** Make a species use an atlas sprite, or (`null`) go back to the generated placeholder. The sprite must be one an atlas describes. */
export function setSprite(project: unknown, speciesId: string, spriteId: string | null): Edit {
  const s = readRoster(project).find(r => r.id === speciesId);
  if (!s) return { ok: false, reason: `There is no species '${speciesId}'.` };
  if (spriteId === null) return { ok: true, id: speciesId, command: keyCommand(`Give ${s.name} the generated placeholder again`, speciesPath(s.index, 'sprite'), undefined) };
  if (!atlasSprites(project).some(a => a.id === spriteId)) return { ok: false, reason: `No atlas describes a sprite '${spriteId}'. Draw one for ${s.name}, or add it in the Art workshop.` };
  return { ok: true, id: speciesId, command: setValueCommand(`Draw ${s.name} with the sprite ${spriteId}`, speciesPath(s.index, 'sprite'), spriteId) };
}

// ---- Starting a sprite ---------------------------------------------------------------------

/** The names of the four cells of a new sprite, in the order front 0, front 1, back 0, back 1. */
export const slotCellNames = (id: string): string[] => SIDES.flatMap(side => Array.from({ length: SLOT_FRAMES }, (_, f) => `${id}-${side}-${f}`));

type Image = { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray | Uint8Array };

/** The image with `rows` more rows of see-through cells under it. */
export function growImage(image: Image, rows: number, size: number): { width: number; height: number; data: Uint8ClampedArray } {
  if (!Number.isInteger(rows) || rows < 0) throw new Error('An image grows by a whole number of rows of cells.');
  const data = new Uint8ClampedArray(image.width * (image.height + rows * size) * 4);
  data.set(image.data);
  return { width: image.width, height: image.height + rows * size, data };
}

/** Where `count` new cells go: the empty places of the grid in reading order, and the rows the image must grow by to hold them. */
export function freePlaces(width: number, height: number, size: number, taken: readonly Cell[], count: number): { places: Cell[]; growBy: number } {
  const cols = Math.floor(width / size);
  const rows = Math.floor(height / size);
  const used = new Set(taken.map(c => `${c.col},${c.row}`));
  const places: Cell[] = [];
  for (let row = 0; places.length < count; row++) {
    for (let col = 0; col < cols && places.length < count; col++) if (!used.has(`${col},${row}`)) places.push({ col, row });
  }
  const last = places.reduce((m, p) => Math.max(m, p.row), -1);
  return { places, growBy: Math.max(0, last + 1 - rows) };
}

/** The provenance a sprite drawn here adds to its image's record: what the studio knows (how it was made) is written, and the author and terms are left to the creator. */
export function spriteProvenance(existing: ProvenanceRecord | undefined, spriteId: string): ProvenanceRecord {
  const note = `sprite '${spriteId}' drawn by hand in the studio's Creatures workshop, starting from its generated placeholder shape`;
  const before = existing ?? { origin: '', author: '', terms: '' };
  const origin = before.origin.trim() === '' ? `Drawn in Frontier Studio: ${note}.` : before.origin.includes(`sprite '${spriteId}'`) ? before.origin : `${before.origin.replace(/\.?\s*$/, '')}; ${note}.`;
  return { ...before, origin };
}

export type NewSlot =
  | { readonly ok: true; readonly spriteId: string; readonly commands: readonly Command[] }
  | { readonly ok: false; readonly reason: string };

/**
 * The commands that give a species a sprite of its own, to run as one undo step: room in the atlas image when it is full, four named
 * cells (the front and the back, two frames each), the sprite, the species' field, and the provenance note. The first pixels are the
 * species' generated placeholder (front on the front cells, the same shape on the back cells) for the creator to redraw. `tileset`
 * is the tileset whose atlas holds the cells; left out, the first whose image is open.
 */
export function newSlotCommands(project: unknown, art: ArtImages, provenance: ProvenanceRecords, speciesId: string, tileset?: number): NewSlot {
  const species = readRoster(project).find(s => s.id === speciesId);
  if (!species) return { ok: false, reason: `There is no species '${speciesId}'.` };
  const sets = isObject(project) && Array.isArray(project.tilesets) ? project.tilesets : [];
  const holder = (i: number): { file: string; size: number; cells: Cell[] } | null => {
    const t = sets[i];
    const atlas = isObject(t) && isObject(t.atlas) ? t.atlas : null;
    if (!atlas || typeof atlas.file !== 'string' || typeof atlas.size !== 'number' || !Array.isArray(atlas.cells)) return null;
    return { file: atlas.file, size: atlas.size, cells: atlas.cells.filter(isObject).filter(c => typeof c.col === 'number' && typeof c.row === 'number').map(c => ({ col: c.col as number, row: c.row as number })) };
  };
  const at = tileset ?? sets.findIndex((_, i) => { const h = holder(i); return h !== null && art[h.file] !== undefined; });
  const atlas = at >= 0 ? holder(at) : null;
  if (!atlas) return { ok: false, reason: 'No tileset has an atlas to hold a sprite. Start or import an atlas in the Art workshop first.' };
  const image = art[atlas.file];
  if (!image) return { ok: false, reason: `The image art/${atlas.file} is not open in the studio, so a sprite cannot be drawn into it. Open the folder that holds it.` };
  let id = species.id;
  const taken = atlasSprites(project);
  if (taken.some(s => s.id === id)) id = `${species.id}-sprite`;
  for (let n = 2; taken.some(s => s.id === id); n++) id = `${species.id}-sprite-${n}`;
  const names = slotCellNames(id);
  const clash = names.find(n => cellOf(project, at, n) !== null);
  if (clash) return { ok: false, reason: `The atlas already has a cell named '${clash}'.` };
  const { places, growBy } = freePlaces(image.width, image.height, atlas.size, atlas.cells, names.length);
  if ((image.height / atlas.size + growBy) > 64) return { ok: false, reason: 'The atlas has no room: an atlas holds at most 64 rows of cells.' };

  const seed = scaleSprite(placeholderSprite(species.id, species.hue), atlas.size);
  const commands: Command[] = [];
  if (growBy > 0) commands.push(imageCommand(`Make room for ${growBy} row${growBy === 1 ? '' : 's'} of cells in ${atlas.file}`, atlas.file, img => growImage(img, growBy, atlas.size)));
  const base = ['tilesets', at, 'atlas'];
  names.forEach((name, i) => commands.push(insertItemCommand(`Add cell ${name}`, [...base, 'cells'], { name, col: places[i]!.col, row: places[i]!.row })));
  const entry = { id, south: names.slice(0, SLOT_FRAMES), north: names.slice(SLOT_FRAMES), east: names.slice(0, SLOT_FRAMES), mirrorWest: true };
  const hasList = Array.isArray(((sets[at] as { atlas: { sprites?: unknown } }).atlas).sprites);
  commands.push(hasList ? insertItemCommand(`Add sprite ${id}`, [...base, 'sprites'], entry) : setValueCommand(`Add sprite ${id}`, [...base, 'sprites'], [entry]));
  names.forEach((name, i) => commands.push(imageCommand(`Start ${name} from the placeholder`, atlas.file, img => putSprite(img, places[i]!, atlas.size, seed))));
  commands.push(setValueCommand(`Draw ${species.name} with the sprite ${id}`, speciesPath(species.index, 'sprite'), id));
  commands.push(provenanceCommand(atlas.file, spriteProvenance(provenance[atlas.file], id)));
  return { ok: true, spriteId: id, commands };
}

/** The image with a picture put into one cell (see-through pixels of the picture clear the cell's). */
export function putSprite(image: Image, cell: Cell, size: number, sprite: Sprite): { width: number; height: number; data: Uint8ClampedArray } {
  if (sprite.width !== size || sprite.height !== size) throw new Error(`A ${sprite.width} by ${sprite.height} picture does not fit a ${size} by ${size} cell.`);
  const out = { width: image.width, height: image.height, data: Uint8ClampedArray.from(image.data) };
  const o = cellOrigin(out, cell, size);
  for (let y = 0; y < size; y++) out.data.set(sprite.data.subarray(y * size * 4, (y + 1) * size * 4), ((o.y + y) * out.width + o.x) * 4);
  return out;
}
