// The sprite part of the Creatures workshop's page: choose which atlas sprite draws the species, start one, and draw it pixel by pixel,
// front and back and two frames each, beside the same picture across the reveal. Every change goes through the command stack and the
// Art workshop's own pixel operations, so it undoes like any edit and the Playtest reboots with the new pixels. The rules are in
// sprite.ts (tested in Node); this file is the part that touches the page.

import {                   } from '../commands.js';
import { PROVENANCE_FIELDS, canSave } from '../art/files.js';
import {
                         CLEAR, clearCommand, copyCellCommand, extractPalette, fillCommand, fromHex, mirrorCommand, paintPixels, pixelAt,
  provenanceFieldCommand, shiftCommand, strokeCommand, strokePoints, toHex,
} from '../art/model.js';
                                                
                                              
import {            SIDES, SLOT_FRAMES, atlasSprites, newSlotCommands, setSprite, slotCell, slotOf } from './sprite.js';

const ZOOM = 16;

                                                        
const TOOLS                            = [['pencil', 'Pencil'], ['erase', 'Erase'], ['fill', 'Fill'], ['pick', 'Pick colour']];

/** What the sprite editor remembers while the workshop is switched away from and back. */
                           
             
                
             
              
 

export const newSpriteUi = ()           => ({ side: 'front', frame: 0, tool: 'pencil', color: [200, 60, 60, 255] });

                             
                               
                               
                        
                                                                                             
                                                              
                                        
                                       
                                                                               
                              
 

function el                                       (tag   , className = '', text         )                           {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(label        , onClick            , title         )                    {
  const b = el('button', '', label);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

/** The sprite section of one species' form. */
export function spriteSection(host            , s             )              {
  const { store, stack } = host;
  const box = el('fieldset', 'cr-sprite');
  box.append(el('legend', '', 'Sprite'));
  box.append(el('p', 'dim', 'The picture the index, the party page and the battle draw. Without a sprite of its own a species is drawn as a shape generated from its id. A sprite is a sprite of a tileset’s atlas: its south cells are the front and its north cells the back.'));

  const sprites = atlasSprites(store.value);
  const pick = el('select');
  pick.setAttribute('data-path', `species[${s.index}].sprite`);
  const none = el('option', '', '(generated placeholder)');
  none.value = '';
  pick.append(none);
  for (const a of sprites) {
    const o = el('option', '', `${a.id} (${a.file})`);
    o.value = a.id;
    pick.append(o);
  }
  if (s.sprite !== null && !sprites.some(a => a.id === s.sprite)) {
    const missing = el('option', '', `${s.sprite} (missing)`);
    missing.value = s.sprite;
    pick.append(missing);
  }
  pick.value = s.sprite ?? '';
  pick.addEventListener('change', () => host.edit(setSprite(store.value, s.id, pick.value === '' ? null : pick.value)));
  const row = el('div', 'cr-row');
  row.append(el('span', 'dim', 'drawn with'), pick, button(s.sprite === null ? 'Draw a sprite' : 'Draw another sprite', () => {
    const plan = newSlotCommands(store.value, store.art, store.provenance, s.id);
    if (!plan.ok) return host.say(plan.reason);
    host.say('');
    stack.group(`Start a sprite for ${s.name}`, () => { for (const c of plan.commands) stack.run(c); });
  }, 'Adds four cells to the first atlas and starts them from the generated shape'));
  box.append(row);

  const slot = slotOf(store.value, s.id);
  if (!slot) {
    if (s.sprite !== null) box.append(el('p', 'cr-error', `The project names the sprite '${s.sprite}', which no atlas describes. Choose one, or go back to the placeholder.`));
    return box;
  }
  const image = store.art[slot.file];
  if (!image) {
    box.append(el('p', 'dim', `The image art/${slot.file} is not open in the studio, so the sprite cannot be drawn here. Open the folder that holds it.`));
    return box;
  }
  box.append(editor(host, s, slot.file));
  return box;
}

function editor(host            , s             , file        )              {
  const { store, stack, ui } = host;
  const slot = slotOf(store.value, s.id) ;
  const at = slotCell(store.value, slot, ui.side, ui.frame);
  const wrap = el('div', 'cr-sprite-editor');
  if (!at) {
    wrap.append(el('p', 'cr-error', `The sprite '${slot.id}' names a cell its atlas does not describe for the ${ui.side}, frame ${ui.frame + 1}.`));
    return wrap;
  }
  const image = store.art[file] ;
  const { cell, size } = at;

  const tabs = el('div', 'cr-tabs');
  for (const side of SIDES) {
    for (let f = 0; f < SLOT_FRAMES; f++) {
      const b = button(`${side === 'front' ? 'Front' : 'Back'} ${f + 1}`, () => { ui.side = side; ui.frame = f; host.render(); });
      b.setAttribute('aria-pressed', String(side === ui.side && f === ui.frame));
      tabs.append(b);
    }
  }
  wrap.append(tabs);

  const canvas = el('canvas', 'cr-grid');
  canvas.width = size * ZOOM;
  canvas.height = size * ZOOM;
  canvas.setAttribute('aria-label', `Pixels of the ${ui.side} of ${s.name}, frame ${ui.frame + 1}`);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser gave no 2D canvas context for the pixel grid.');
  const paintGrid = (points                  ) => {
    const shown = points.length > 0 ? paintPixels(image, cell, points, ui.tool === 'erase' ? CLEAR : ui.color, size) : image;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const c = pixelAt(shown, cell, x, y, size);
      g.fillStyle = (x + y) % 2 === 0 ? '#3a3d45' : '#2e3138';
      g.fillRect(x * ZOOM, y * ZOOM, ZOOM, ZOOM);
      if (c[3] > 0) {
        g.fillStyle = `rgb(${c[0]} ${c[1]} ${c[2]})`;
        g.fillRect(x * ZOOM, y * ZOOM, ZOOM, ZOOM);
      }
      g.strokeStyle = 'rgba(0,0,0,0.3)';
      g.strokeRect(x * ZOOM + 0.5, y * ZOOM + 0.5, ZOOM, ZOOM);
    }
  };
  paintGrid([]);
  const where = (e              )        => {
    const r = canvas.getBoundingClientRect();
    return { x: Math.max(0, Math.min(size - 1, Math.floor(((e.clientX - r.left) / r.width) * size))), y: Math.max(0, Math.min(size - 1, Math.floor(((e.clientY - r.top) / r.height) * size))) };
  };
  let stroke                 = null;
  const attempt = (action            ) => {
    try {
      host.say('');
      action();
    } catch (error) {
      host.say(error instanceof Error ? error.message : String(error));
    }
  };
  canvas.addEventListener('pointerdown', e => attempt(() => {
    const p = where(e);
    if (ui.tool === 'fill') stack.run(fillCommand(file, cell, p, ui.color, size));
    else if (ui.tool === 'pick') {
      const c = pixelAt(image, cell, p.x, p.y, size);
      if (c[3] > 0) { ui.color = [c[0], c[1], c[2], 255]; host.render(); }
    } else {
      canvas.setPointerCapture(e.pointerId);
      stroke = [p];
      paintGrid(strokePoints(stroke));
    }
  }));
  canvas.addEventListener('pointermove', e => {
    if (!stroke) return;
    stroke.push(where(e));
    paintGrid(strokePoints(stroke));
  });
  canvas.addEventListener('pointerup', () => attempt(() => {
    if (!stroke) return;
    const points = stroke;
    stroke = null;
    stack.run(strokeCommand(file, cell, ui.tool === 'erase' ? 'erase' : 'pencil', points, ui.color, size));
  }));
  canvas.addEventListener('pointercancel', () => { stroke = null; paintGrid([]); });
  wrap.append(canvas);

  const tools = el('div', 'cr-tools');
  for (const [id, label] of TOOLS) {
    const b = button(label, () => { ui.tool = id; host.render(); });
    b.setAttribute('aria-pressed', String(ui.tool === id));
    tools.append(b);
  }
  wrap.append(tools);
  const other = slotCell(store.value, slot, ui.side, ui.frame + 1);
  const opposite = slotCell(store.value, slot, ui.side === 'front' ? 'back' : 'front', ui.frame);
  const ops = el('div', 'cr-tools');
  ops.append(
    button('Mirror left-right', () => attempt(() => stack.run(mirrorCommand(file, cell, 'horizontal', size)))),
    button('Shift left', () => attempt(() => stack.run(shiftCommand(file, cell, -1, 0, size)))),
    button('Shift right', () => attempt(() => stack.run(shiftCommand(file, cell, 1, 0, size)))),
    button('Shift up', () => attempt(() => stack.run(shiftCommand(file, cell, 0, -1, size)))),
    button('Shift down', () => attempt(() => stack.run(shiftCommand(file, cell, 0, 1, size)))),
    button('Clear', () => attempt(() => stack.run(clearCommand(file, cell, size)))),
    button('Copy to the other frame', () => attempt(() => { if (other && other.name !== at.name) stack.run(copyCellCommand(file, cell, other.cell, size)); })),
    button(`Copy to the ${ui.side === 'front' ? 'back' : 'front'}, mirrored`, () => attempt(() => {
      if (!opposite) return;
      stack.group('Copy to the other side', () => { stack.run(copyCellCommand(file, cell, opposite.cell, size)); stack.run(mirrorCommand(file, opposite.cell, 'horizontal', size)); });
    })),
  );
  wrap.append(ops);

  const picker = el('input');
  picker.type = 'color';
  picker.value = toHex(ui.color);
  picker.setAttribute('aria-label', 'Drawing colour');
  picker.addEventListener('input', () => { ui.color = fromHex(picker.value); });
  const swatches = el('div', 'cr-palette');
  const shown = new Set        ();
  for (const entry of [...extractPalette(image, cell, size, 16), ...extractPalette(image, undefined, size, 24)]) {
    const hex = toHex(entry.color);
    if (shown.has(hex)) continue;
    shown.add(hex);
    const sw = button('', () => { ui.color = [entry.color[0], entry.color[1], entry.color[2], 255]; host.render(); }, `${hex} (${entry.count} pixels)`);
    sw.style.background = hex;
    sw.setAttribute('aria-label', hex);
    swatches.append(sw);
  }
  wrap.append(picker, swatches);

  // The four frames at once, as drawn.
  const thumbs = el('div', 'cr-thumbs');
  for (const side of SIDES) {
    for (let f = 0; f < SLOT_FRAMES; f++) {
      const c = slotCell(store.value, slot, side, f);
      if (!c) continue;
      const cv = el('canvas');
      cv.width = size;
      cv.height = size;
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', `${side} ${f + 1}`);
      const data = new Uint8ClampedArray(size * size * 4);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(pixelAt(image, c.cell, x, y, size), (y * size + x) * 4);
      cv.getContext('2d')?.putImageData(new ImageData(data, size, size), 0, 0);
      thumbs.append(cv);
    }
  }
  wrap.append(thumbs);

  // The provenance of the image the sprite lives in: the file cannot be saved until it is complete.
  const record = store.provenance[file];
  const missing = canSave(record);
  const prov = el('div', 'cr-provenance');
  prov.append(el('p', 'dim', `Provenance of art/${file}, the image this sprite is drawn into:`));
  for (const f of PROVENANCE_FIELDS) {
    const input = el('input');
    input.type = 'text';
    input.value = record?.[f] ?? '';
    input.placeholder = f === 'origin' ? 'where the art came from' : f === 'author' ? 'who made it' : 'the terms it is used under';
    input.setAttribute('aria-label', f);
    input.addEventListener('change', () => attempt(() => stack.run(provenanceFieldCommand(file, f, input.value))));
    const label = el('label', 'cr-field');
    label.append(el('span', '', f), input);
    prov.append(label);
  }
  prov.append(el('p', missing.length === 0 ? 'ok' : 'cr-error', missing.length === 0 ? 'The record is complete.' : `Missing: ${missing.join(', ')}. The image cannot be saved without them.`));
  wrap.append(prov);
  return wrap;
}
