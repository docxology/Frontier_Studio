// The Export workshop: check the game that is saved on disk, see what an export of it holds and weighs and the credits it writes,
// then write a standalone game, a desktop folder or a site. The work is done by the studio's local server with the command
// line's own tools (tools/studio-api.mjs), so what is written is what `frontier export`, `package` and `site` write; this page asks
// and shows. It edits nothing in the project. The logic is in model.ts.

import { seenFor } from '../seen.js';
                                                                
import { EXPORT_KINDS, KIND_INFO,                              createExportClient, formatBytes, gameOfAddress, groupFiles, summary, writtenText } from './model.js';

function el                                       (tag   , className = '', text         )                           {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

const button = (label        , onClick            , title         ) => {
  const b = el('button', '', label);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
};

function mountExport(host             , ctx                 )             {
  const { store } = ctx;
  const client = createExportClient((url, init) => fetch(url, init));
  const root = el('div', 'export');
  host.append(root);
  let disposed = false;
  let game = '';
  let check               = null;
  let failure = '';
  let written = '';
  let busy = '';

  const draw = () => {
    if (disposed) return;
    const kids                = [];
    kids.push(el('h2', '', 'Export'));
    kids.push(el('p', 'dim', 'Writes what is saved in the game’s folder into the repository’s out/ folder, the same files the command line writes. It does not change the project.'));
    if (store.dirty) kids.push(el('p', 'notice', 'The open project has changes that are not saved. An export is made from the saved files: save first (Save in the header) to include them.'));
    if (failure !== '') {
      const box = el('div', 'export-failure');
      box.setAttribute('role', 'alert');
      for (const line of failure.split('\n')) box.append(el('p', '', line));
      kids.push(box);
    }
    if (check !== null) {
      kids.push(el('h3', '', `Game: ${check.game}`));
      kids.push(el('p', check.valid ? 'export-ok' : 'export-bad', summary(check)));
      if (check.problems.length > 0) {
        const list = el('ul', 'export-problems');
        for (const p of check.problems) list.append(el('li', '', p));
        kids.push(list);
      }
      if (check.valid) {
        const table = el('table', 'export-files');
        const head = el('tr');
        for (const h of ['Folder', 'Files', 'Size']) head.append(el('th', '', h));
        table.append(head);
        for (const g of groupFiles(check.files)) {
          const row = el('tr');
          row.append(el('td', '', g.name), el('td', '', String(g.files)), el('td', '', formatBytes(g.bytes)));
          table.append(row);
        }
        kids.push(el('h3', '', 'What an export holds'), table);
        const all = el('details', 'export-all');
        all.append(el('summary', '', `All ${check.files.length} files`));
        const names = el('ul');
        for (const f of check.files) names.append(el('li', '', `${f.path}  (${formatBytes(f.bytes)})`));
        all.append(names);
        kids.push(all);
        kids.push(el('h3', '', 'The credits it writes'));
        const credits = el('pre', 'export-credits', check.credits ?? '');
        credits.setAttribute('aria-label', 'CREDITS.md as it will be written');
        kids.push(credits);
        kids.push(el('h3', '', 'Write it'));
        const kinds = el('div', 'export-kinds');
        for (const kind of EXPORT_KINDS) {
          const card = el('div', 'export-kind');
          card.append(el('strong', '', KIND_INFO[kind].label), el('p', 'dim', KIND_INFO[kind].blurb), el('p', 'dim', `Goes to ${check.destinations[kind]}, which is emptied first.`));
          const b = button(busy === kind ? 'Writing…' : KIND_INFO[kind].button, () => void write(kind));
          b.disabled = busy !== '';
          card.append(b);
          kinds.append(card);
        }
        kids.push(kinds);
      }
    }
    if (written !== '') {
      const done = el('p', 'export-ok', written);
      done.setAttribute('role', 'status');
      kids.push(done);
    }
    const again = button(busy === 'check' ? 'Checking…' : 'Check again', () => void run());
    again.disabled = busy !== '';
    kids.push(again);
    root.replaceChildren(...kids);
  };

  /** Ask the server what an export of the game holds. A failure is shown in the page, in the server's own sentences. */
  async function run()                {
    busy = 'check';
    failure = '';
    written = '';
    draw();
    try {
      if (game === '') game = gameOfAddress(window.location.search, await client.defaultGame());
      check = await client.check(game);
    } catch (error) {
      check = null;
      failure = error instanceof Error ? error.message : String(error);
    }
    busy = '';
    draw();
  }

  async function write(kind            )                {
    busy = kind;
    failure = '';
    written = '';
    draw();
    try {
      written = writtenText(await client.write(game, kind));
      seenFor(store).exportWritten(kind); // Q-20: the guide reads it
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    busy = '';
    draw();
  }

  draw();
  void run();
  return () => {
    disposed = true;
    root.remove();
  };
}

export const exportWorkshop           = {
  id: 'export',
  title: 'Export',
  blurb: 'Build a standalone game.',
  status: 'live',
  mount: mountExport,
};
