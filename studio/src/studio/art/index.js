// The Art workshop: pick a tileset's atlas, draw a 16-pixel cell, assign cells to tile kinds,
// import or start an atlas, see the cell across the reveal ramp, and fill in its provenance.
// Everything it changes goes through the command stack (art images and records are command
// targets), and the store tells the Playtest, so a tile drawn here is the tile all three views draw.
// Saving the files is the shell's Save (see `artFilesToSave` in files.ts). The logic is in
// model.ts and is tested in Node; this file is the page.

import { regionHues } from '../identity.js';
import { decodeImage } from '../../web/imageCodec.js';
import { commandsFor } from '../commands.js';
                                                                
import { readRoster } from '../creatures/model.js';
import { atlasSprites, cellUses, setSprite } from '../creatures/sprite.js';
import { artFilesToSave, canSave } from './files.js';
import {
  CELL,            CLEAR,                                         addCellCommand, assignCommand, atlasOf, blankImage, cellProblem, clearCommand, copyCellCommand,
  extractPalette, fillCommand, fromHex, kindsUsing, mirrorCommand, newAtlasCommands, paintPixels, parseFocus, pixelAt, previewFrames, provenanceFieldCommand, regionPalette,
  shiftCommand, strokeCommand, strokePoints, toHex,
} from './model.js';

const ZOOM = 20;
                                                 
const TOOLS                            = [['pencil', 'Pencil'], ['erase', 'Erase'], ['fill', 'Fill'], ['pick', 'Pick colour']];

                
                  
                      
             
              
                     
                                
 

function el                                       (tag   , props                                                        = {}, ...children                   )                           {
  const e = document.createElement(tag);
  if (props.className) e.className = props.className;
  if (props.text !== undefined) e.textContent = props.text;
  if (props.title) e.title = props.title;
  e.append(...children);
  return e;
}

const button = (text        , onClick            , title         ) => {
  const b = el('button', title ? { text, title } : { text });
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

const field = (label        , input             ) => el('label', { className: 'art-field' }, el('span', { text: label }), input);

function textInput(value        , onChange                        , placeholder = '') {
  const i = el('input');
  i.type = 'text';
  i.value = value;
  i.placeholder = placeholder;
  i.addEventListener('change', () => onChange(i.value));
  return i;
}

function select(options                             , value        , onChange                     ) {
  const s = el('select');
  for (const [v, text] of options) {
    const o = el('option', { text });
    o.value = v;
    s.append(o);
  }
  s.value = value;
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

const tilesetsOf = (value         )                                                                 => {
  const list = typeof value === 'object' && value !== null ? (value                          ).tilesets : undefined;
  return Array.isArray(list) ? (list         ) : [];
};

const sanitize = (name        )         => {
  const base = name.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, '');
  return `${base === '' ? 'art' : base}.png`;
};

export const art           = {
  id: 'art',
  title: 'Art',
  blurb: 'Tiles and sprites, with a provenance record.',
  status: 'live',
  mount(host, ctx) {
    const { store } = ctx;
    const s = ctx.keep      ('art', () => ({ tileset: 0, cell: null, tool: 'pencil', color: [200, 60, 60, 255], hue: null, focusDone: undefined }));
    const stack = commandsFor(store);
    const root = el('div', { className: 'art' });
    host.append(root);
    let message = '';
    // A stroke in progress is drawn on the grid only; it becomes one command when the pointer lifts.
    let stroke                 = null;
    let gridCtx                                  = null;
    let gridCell                                                                            = null;

    const run = (action            ) => {
      try {
        message = '';
        action();
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
        render();
      }
    };

    const drawGrid = (preview          ) => {
      if (!gridCtx || !gridCell) return;
      const { cell, size } = gridCell;
      const image = preview && preview.length > 0 ? paintPixels(gridCell.image, cell, preview, s.tool === 'erase' ? CLEAR : s.color, size) : gridCell.image;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const c = pixelAt(image, cell, x, y, size);
        const px = x * ZOOM;
        const py = y * ZOOM;
        gridCtx.fillStyle = (x + y) % 2 === 0 ? '#3a3d45' : '#2e3138';
        gridCtx.fillRect(px, py, ZOOM, ZOOM);
        if (c[3] > 0) {
          gridCtx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${c[3] / 255})`;
          gridCtx.fillRect(px, py, ZOOM, ZOOM);
        }
        gridCtx.strokeStyle = 'rgba(0,0,0,0.35)';
        gridCtx.strokeRect(px + 0.5, py + 0.5, ZOOM, ZOOM);
      }
    };

    function render() {
      stroke = null;
      root.replaceChildren();
      const sets = tilesetsOf(store.value);
      if (sets.length === 0) {
        root.append(el('p', { className: 'dim', text: 'The open project has no tilesets, so there is no art to draw. Fix the problems listed in the header.' }));
        return;
      }
      const focus = parseFocus(ctx.focus);
      if (focus && ctx.focus !== s.focusDone) {
        s.focusDone = ctx.focus;
        s.tileset = Math.min(focus.tileset, sets.length - 1);
      }
      s.tileset = Math.min(s.tileset, sets.length - 1);
      const ts = sets[s.tileset] ;
      const atlas = atlasOf(store.value, s.tileset);
      const image = atlas ? store.art[atlas.file] : undefined;

      root.append(el('h2', { text: 'Art' }));
      if (message) root.append(Object.assign(el('p', { className: 'art-error', text: message }), { role: 'alert' }));

      const bar = el('div', { className: 'art-bar' });
      bar.append(field('Tileset', select(sets.map((t, i) => [String(i), `${t.id}${t.atlas ? ` (${t.atlas.file})` : ' (no art)'}`]                    ), String(s.tileset), v => { s.tileset = Number(v); s.cell = null; render(); })));
      root.append(bar);
      root.append(newAtlasForms(atlas === undefined));

      if (!atlas) {
        root.append(el('p', { className: 'dim', text: `The tileset '${ts.id}' draws procedural textures. Start a blank atlas or import an image to draw its tiles.` }));
        root.append(savePanel());
        return;
      }
      if (!image) {
        root.append(el('p', { className: 'dim', text: `The image art/${atlas.file} is not open in the studio, so this tileset is drawn with procedural textures. Open the folder that holds it, or start a blank atlas or import an image.` }));
        return;
      }
      if (!s.cell || !atlas.cells.some(c => c.name === s.cell)) s.cell = focusCell(ts, atlas) ?? atlas.cells[0]?.name ?? null;
      const cellDef = atlas.cells.find(c => c.name === s.cell);
      const body = el('div', { className: 'art-body' });
      root.append(body);

      // The cell list.
      const list = el('section', { className: 'art-cells' }, el('h3', { text: 'Cells' }));
      const ul = el('ul');
      for (const c of atlas.cells) {
        const kindsText = kindsUsing(atlas, c.name).map(k => `${k.key}${k.slot === 'face' ? ' face' : ''}`);
        // A sprite that lists the cell (a person, or a species' own picture) is named with its facing, and the species that wear it.
        const spritesText = cellUses(store.value, atlas.file, c.name).map(u => `sprite ${u.sprite} ${u.parts.join(', ')}${u.species.length > 0 ? ` (${u.species.join(', ')})` : ''}`);
        const used = [...kindsText, ...spritesText].join(', ');
        const b = el('button', { text: c.name, title: `column ${c.col}, row ${c.row}` });
        b.type = 'button';
        b.setAttribute('aria-pressed', String(c.name === s.cell));
        b.addEventListener('click', () => { s.cell = c.name; render(); });
        const li = el('li', {}, b, el('span', { className: 'dim', text: used }));
        ul.append(li);
      }
      list.append(ul, addCellForm(atlas, image), spritesPanel(atlas));
      body.append(list);

      if (!cellDef) {
        body.append(el('p', { className: 'dim', text: 'This atlas names no cells yet. Add one.' }));
        root.append(savePanel());
        return;
      }
      const cell       = { col: cellDef.col, row: cellDef.row };
      const size = atlas.size;
      const file = atlas.file;

      // The drawing board.
      const board = el('section', { className: 'art-board' }, el('h3', { text: `${cellDef.name}  (column ${cell.col}, row ${cell.row})` }));
      const canvas = el('canvas', { className: 'art-grid' });
      canvas.width = size * ZOOM;
      canvas.height = size * ZOOM;
      canvas.setAttribute('aria-label', `Pixels of the cell ${cellDef.name}`);
      const c2d = canvas.getContext('2d');
      if (!c2d) throw new Error('This browser gave no 2D canvas context for the pixel grid.');
      gridCtx = c2d;
      gridCell = { image: image         , cell, size };
      const where = (e              )        => {
        const r = canvas.getBoundingClientRect();
        return { x: Math.max(0, Math.min(size - 1, Math.floor(((e.clientX - r.left) / r.width) * size))), y: Math.max(0, Math.min(size - 1, Math.floor(((e.clientY - r.top) / r.height) * size))) };
      };
      canvas.addEventListener('pointerdown', e => run(() => {
        const p = where(e);
        if (s.tool === 'fill') stack.run(fillCommand(file, cell, p, s.color, size));
        else if (s.tool === 'pick') {
          const c = pixelAt(image, cell, p.x, p.y, size);
          if (c[3] > 0) { s.color = [c[0], c[1], c[2], 255]; render(); }
        } else {
          canvas.setPointerCapture(e.pointerId);
          stroke = [p];
          drawGrid(strokePoints(stroke));
        }
      }));
      canvas.addEventListener('pointermove', e => {
        if (!stroke) return;
        stroke.push(where(e));
        drawGrid(strokePoints(stroke));
      });
      const finish = () => run(() => {
        if (!stroke) return;
        const points = stroke;
        stroke = null;
        stack.run(strokeCommand(file, cell, s.tool === 'erase' ? 'erase' : 'pencil', points, s.color, size));
      });
      canvas.addEventListener('pointerup', finish);
      canvas.addEventListener('pointercancel', () => { stroke = null; drawGrid(); });
      board.append(canvas);
      drawGrid();

      const tools = el('div', { className: 'art-tools', title: 'Tools' });
      for (const [id, label] of TOOLS) {
        const b = button(label, () => { s.tool = id; render(); });
        b.setAttribute('aria-pressed', String(s.tool === id));
        tools.append(b);
      }
      board.append(tools);
      board.append(el('div', { className: 'art-tools' },
        button('Mirror left-right', () => run(() => stack.run(mirrorCommand(file, cell, 'horizontal', size)))),
        button('Mirror up-down', () => run(() => stack.run(mirrorCommand(file, cell, 'vertical', size)))),
        button('Shift left', () => run(() => stack.run(shiftCommand(file, cell, -1, 0, size)))),
        button('Shift right', () => run(() => stack.run(shiftCommand(file, cell, 1, 0, size)))),
        button('Shift up', () => run(() => stack.run(shiftCommand(file, cell, 0, -1, size)))),
        button('Shift down', () => run(() => stack.run(shiftCommand(file, cell, 0, 1, size)))),
        button('Clear cell', () => run(() => stack.run(clearCommand(file, cell, size))))));
      const copyTo = select(atlas.cells.filter(c => c.name !== s.cell).map(c => [c.name, c.name]                    ), atlas.cells.find(c => c.name !== s.cell)?.name ?? '', () => undefined);
      board.append(el('div', { className: 'art-tools' }, el('span', { text: 'Copy this cell onto' }), copyTo, button('Copy', () => run(() => {
        const to = atlas.cells.find(c => c.name === copyTo.value);
        if (!to) throw new Error('Choose a cell to copy onto.');
        stack.run(copyCellCommand(file, cell, to, size));
      }))));

      // Colour and palette.
      const picker = el('input');
      picker.type = 'color';
      picker.value = toHex(s.color);
      picker.setAttribute('aria-label', 'Drawing colour');
      picker.addEventListener('input', () => { s.color = fromHex(picker.value); });
      const swatches = el('div', { className: 'art-palette', title: 'Palette: the colours this cell uses, then the rest of the atlas' });
      const shown = new Set        ();
      for (const entry of [...extractPalette(image, cell, size, 16), ...extractPalette(image, undefined, size, 24)]) {
        const hex = toHex(entry.color);
        if (shown.has(hex)) continue;
        shown.add(hex);
        const sw = button('', () => { s.color = [entry.color[0], entry.color[1], entry.color[2], 255]; render(); }, `${hex} (${entry.count} pixels)`);
        sw.style.background = hex;
        sw.setAttribute('aria-label', hex);
        swatches.append(sw);
      }
      board.append(el('div', { className: 'art-colour' }, field('Colour', picker), swatches));
      board.append(el('p', { className: 'dim', text: 'A creature\u2019s sprite is started in the Creatures workshop; its cells are drawn here like any other.' }));
      body.append(board);

      // Kinds, the reveal strip and the record.
      const side = el('section', { className: 'art-side' });
      side.append(el('h3', { text: 'Which cell draws which tile' }));
      const table = el('div', { className: 'art-kinds' });
      const names = atlas.cells.map(c => [c.name, c.name]                    );
      ts.kinds.forEach((k, i) => {
        const entry = atlas.kinds.find(e => e.key === k.key);
        const row = el('div', { className: focus?.kind === i ? 'focus' : '' }, el('strong', { text: k.key }));
        row.append(field('top', select([['', '(procedural)'], ...names], entry?.cell ?? '', v => run(() => { if (v !== '') stack.run(assignCommand(store.value, s.tileset, k.key, 'cell', v)); else render(); }))));
        if (entry) row.append(field('face', select([['', '(same as top)'], ...names], entry.face ?? '', v => run(() => stack.run(assignCommand(store.value, s.tileset, k.key, 'face', v === '' ? null : v))))));
        table.append(row);
      });
      side.append(table);

      side.append(el('h3', { text: 'Across the reveal' }));
      const hue = s.hue ?? regionHues(store.value, store.maps)[0] ?? 120;
      const hueInput = el('input');
      hueInput.type = 'range';
      hueInput.min = '0';
      hueInput.max = '359';
      hueInput.value = String(Math.round(hue));
      hueInput.setAttribute('aria-label', 'Signature hue in degrees');
      hueInput.addEventListener('change', () => { s.hue = Number(hueInput.value); render(); });
      side.append(field(`Signature hue ${Math.round(hue)}`, hueInput));
      const strip = el('div', { className: 'art-strip' });
      const kindColor = ts.kinds.find(k => k.key === atlas.kinds.find(e => e.cell === cellDef.name)?.key)                                                    ;
      for (const f of previewFrames(image, cell, hue, kindColor?.color ?? [0.5, 0.5, 0.5], size, undefined, undefined, regionPalette(store.value, store.maps, hue))) {
        const cv = el('canvas');
        cv.width = f.width;
        cv.height = f.height;
        cv.getContext('2d')?.putImageData(new ImageData(f.data                                  , f.width, f.height), 0, 0);
        strip.append(el('figure', {}, cv, el('figcaption', { text: `${f.exploration} ${f.stage}` })));
      }
      side.append(strip, el('p', { className: 'dim', text: 'Art has to read in gray (unseen), in one colour (mono) and in full colour.' }));

      side.append(el('h3', { text: `Provenance of ${file}` }));
      const record = store.provenance[file];
      const missing = canSave(record);
      for (const f of ['origin', 'author', 'terms']         ) side.append(field(f, textInput(record?.[f] ?? '', v => run(() => stack.run(provenanceFieldCommand(file, f, v))), f === 'origin' ? 'where the art came from' : f === 'author' ? 'who made it' : 'the terms it is used under')));
      side.append(el('p', { className: missing.length === 0 ? 'ok' : 'art-error', text: missing.length === 0 ? 'The record is complete.' : `Missing: ${missing.join(', ')}. The file cannot be saved without them.` }));
      body.append(side);
      root.append(savePanel());
    }

    const focusCell = (ts                              , atlas            )                => {
      const f = parseFocus(ctx.focus);
      const key = f?.kind == null ? undefined : ts.kinds[f.kind]?.key;
      return atlas.kinds.find(k => k.key === key)?.cell ?? null;
    };

    function addCellForm(atlas            , image                                                                         ) {
      const name = textInput('', () => undefined, 'cell-name');
      const col = el('input');
      col.type = 'number';
      col.min = '0';
      col.value = '0';
      const row = el('input');
      row.type = 'number';
      row.min = '0';
      row.value = '0';
      const note = el('span', { className: 'dim' });
      const check = () => { note.textContent = cellProblem(atlas, image, name.value, Number(col.value), Number(row.value)) ?? ''; };
      for (const i of [name, col, row]) i.addEventListener('input', check);
      return el('form', { className: 'art-add' }, field('New cell', name), field('column', col), field('row', row),
        button('Add cell', () => run(() => { stack.run(addCellCommand(store.value, s.tileset, image, name.value, Number(col.value), Number(row.value))); s.cell = name.value; render(); })), note);
    }

    /** The sprites this atlas holds, which species wear each, and a way to give one to a species (the Creatures workshop draws and starts them). */
    function spritesPanel(atlas            ) {
      const box = el('section', { className: 'art-sprites' }, el('h3', { text: 'Sprites' }));
      const mine = atlasSprites(store.value).filter(a => a.tileset === s.tileset);
      const species = readRoster(store.value);
      if (mine.length === 0) box.append(el('p', { className: 'dim', text: 'This atlas holds no sprites.' }));
      for (const sprite of mine) {
        const wearers = species.filter(r => r.sprite === sprite.id).map(r => r.name || r.id);
        const who = select([['', '(choose a species)'], ...species.map(r => [r.id, r.name || r.id]                    )], '', () => undefined);
        box.append(el('div', { className: 'art-sprite' },
          el('strong', { text: sprite.id }),
          el('span', { className: 'dim', text: ` front ${sprite.front.join(', ')}; back ${sprite.back.join(', ')}; ${wearers.length === 0 ? 'no species draws it' : `drawn for ${wearers.join(', ')}`}` }),
          who,
          button('Draw species with it', () => run(() => {
            if (who.value === '') throw new Error('Choose a species to draw with this sprite.');
            const edit = setSprite(store.value, who.value, sprite.id);
            if (!edit.ok) throw new Error(edit.reason);
            stack.run(edit.command);
          }), `Gives the species this sprite as its picture in the ${atlas.file} atlas`)));
      }
      return box;
    }

    function newAtlasForms(open         ) {
      const box = el('details', { className: 'art-new' }, el('summary', { text: 'New or imported atlas' }));
      (box                      ).open = open;
      const file = textInput('tiles.png', () => undefined);
      const cols = el('input');
      cols.type = 'number';
      cols.min = '1';
      cols.max = '64';
      cols.value = '8';
      const rows = el('input');
      rows.type = 'number';
      rows.min = '1';
      rows.max = '64';
      rows.value = '4';
      const pick = el('input');
      pick.type = 'file';
      pick.accept = 'image/*';
      pick.addEventListener('change', () => { const f = pick.files?.[0]; if (f) file.value = sanitize(f.name); });
      const add = (image                               , label        ) => {
        const commands = newAtlasCommands(store.value, s.tileset, file.value, image, CELL, new Set(Object.keys(store.art)));
        stack.group(label, () => { for (const c of commands) stack.run(c); });
        s.cell = null;
        message = `Fill in the provenance of ${file.value} before it can be saved.`;
        render();
      };
      box.append(
        el('p', { className: 'dim', text: 'A new atlas replaces the tileset’s art and needs an origin, an author and terms before it can be saved. The first tile kind draws the first cell until you assign the others.' }),
        field('File name', file),
        el('div', { className: 'art-tools' }, field('columns', cols), field('rows', rows), button('Start blank atlas', () => run(() => add(blankImage(Number(cols.value), Number(rows.value)), `Blank atlas ${file.value}`)))),
        el('div', { className: 'art-tools' }, field('Image', pick), button('Import image', () => run(() => {
          const f = pick.files?.[0];
          if (!f) throw new Error('Choose an image file to import.');
          void decodeImage(f).then(image => run(() => add(image, `Import ${file.value}`)), error => ctx.fail(error));
        }))));
      return box;
    }

    function savePanel() {
      const plan = artFilesToSave(store);
      const box = el('section', { className: 'art-save' }, el('h3', { text: 'Unsaved art' }));
      if (plan.files.length === 0) box.append(el('p', { className: 'dim', text: 'No art has changed since the project was opened or saved.' }));
      else {
        const ul = el('ul');
        for (const f of plan.files) ul.append(el('li', { text: f.missing.length === 0 ? `${f.file}: ready to save` : `${f.file}: cannot be saved, missing ${f.missing.join(', ')}` }));
        box.append(ul);
      }
      return box;
    }

    render();
    const stop = store.subscribe(() => { if (!stroke) render(); });
    return () => {
      stop();
      root.remove();
    };
  },
};
