// The studio shell: header (project, dirty marker, validation, open, save, settings), the rail
// of workshops, and the host the active workshop is mounted into. The page supplies the
// elements (index.html); the shell fills them and never creates a second copy of the layout.

import { commandsFor, historyKey } from './commands.ts';
import { createFolderSession } from './folder.ts';
import { identityFor } from './identity.ts';
import { openProjectFile, saveProjectFile, type FileHandleLike } from './files.ts';
import { renderProblems as renderPanel, warnings } from './problems.ts';
import type { StringTables } from '../content/strings.ts';
import { parseProject, type ProjectStore } from './store.ts';
import type { StudioSettings, Workshop, WorkshopContext } from './workshop.ts';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html has no element with the id '${id}'`);
  return el as T;
};

/** Show an error in the page's failure banner. Used by the shell and by the app's start-up. */
export function showFailure(error: unknown): void {
  const box = $('failure');
  box.hidden = false;
  box.textContent = error instanceof Error ? error.message : String(error);
}

export interface ShellOptions {
  readonly store: ProjectStore;
  readonly workshops: readonly Workshop[];
  readonly settings: StudioSettings;
  /** Fill the settings drawer. The studio cannot import the app, so the app supplies this. */
  mountSettings(host: HTMLElement): void;
  /** The workshop to show first; defaults to the first in the list. */
  readonly initial?: string;
}

export interface Shell {
  select(id: string): void;
  readonly current: string;
}

export function mountShell(options: ShellOptions): Shell {
  const { store, workshops, settings } = options;
  if (workshops.length === 0) throw new Error('The studio needs at least one workshop.');
  const ids = new Set<string>();
  for (const w of workshops) {
    if (ids.has(w.id)) throw new Error(`Two workshops share the id '${w.id}'.`);
    ids.add(w.id);
  }

  const kept = new Map<string, unknown>();
  const context: WorkshopContext = {
    store,
    settings,
    fail: showFailure,
    get focus() { return focus; },
    open: (id, to) => select(id, to),
    keep<T>(key: string, create: () => T): T {
      if (!kept.has(key)) kept.set(key, create());
      return kept.get(key) as T;
    },
  };

  const host = $('workshop');
  const rail = $('workshops');
  const nameEl = $('project-name');
  const dirtyEl = $('dirty');
  const validation = $<HTMLButtonElement>('validation');
  const problemsEl = $('problems');
  const header = $('studio-bar');

  // Workshop rail and switching.
  const buttons = new Map<string, HTMLButtonElement>();
  let current = '';
  let focus: string | undefined;
  let unmount: (() => void) | null = null;
  const select = (id: string, to?: string) => {
    const workshop = workshops.find(w => w.id === id);
    if (!workshop) throw new Error(`There is no workshop '${id}'.`);
    if (id === current && to === undefined) return;
    focus = to;
    unmount?.();
    unmount = null;
    host.replaceChildren();
    current = id;
    for (const [bid, b] of buttons) {
      b.classList.toggle('active', bid === id);
      b.setAttribute('aria-current', bid === id ? 'page' : 'false');
    }
    try {
      unmount = workshop.mount(host, context);
    } catch (error) {
      showFailure(error);
    }
  };
  for (const w of workshops) {
    const li = document.createElement('li');
    li.className = w.status;
    const b = document.createElement('button');
    b.type = 'button';
    const title = document.createElement('strong');
    title.textContent = w.title;
    const blurb = document.createElement('span');
    blurb.textContent = w.status === 'planned' ? `${w.blurb} Planned: ${w.backlog}.` : w.blurb;
    b.append(title, blurb);
    b.addEventListener('click', () => select(w.id));
    buttons.set(w.id, b);
    li.append(b);
    rail.append(li);
  }

  // Header: name, dirty marker, validation, colours from the project.
  const renderProblems = () => renderPanel(problemsEl, {
    problems: store.problems,
    warnings: store.valid ? warnings(store.project()!, store.maps, store.strings as StringTables) : [],
    titles: new Map(workshops.map(w => [w.id, w.title])),
    open: (id, to) => {
      select(id, to);
      setProblemsOpen(false);
    },
  });
  const renderHeader = () => {
    nameEl.textContent = store.name;
    dirtyEl.hidden = !store.dirty;
    const n = store.problems.length;
    validation.textContent = n === 0 ? 'Valid' : `${n} problem${n === 1 ? '' : 's'}`;
    validation.classList.toggle('bad', n > 0);
    validation.setAttribute('aria-label', n === 0 ? 'The project is valid' : `The project has ${n} problem${n === 1 ? '' : 's'}; show the list`);
    const identity = identityFor(store.value, store.maps);
    const root = document.documentElement.style;
    root.setProperty('--accent', identity.accent);
    root.setProperty('--rule', identity.rule);
    header.dataset.tinted = String(identity.hues.length > 0);
    renderProblems();
    if (store.valid) setProblemsOpen(false);
  };
  const setProblemsOpen = (open: boolean) => {
    problemsEl.hidden = !open;
    validation.setAttribute('aria-expanded', String(open));
  };
  validation.addEventListener('click', () => setProblemsOpen(problemsEl.hidden));
  store.subscribe(renderHeader);
  renderHeader();

  // Open and save.
  let handle: FileHandleLike | null = null;
  let fileName = 'project.json';
  const openButton = $<HTMLButtonElement>('open-project');
  const saveButton = $<HTMLButtonElement>('save-project');
  const guarded = (action: () => Promise<void>) => () => {
    action().catch(showFailure);
  };
  // A project with map files opens from, and saves to, its folder (src/studio/folder.ts).
  const folder = createFolderSession(store);
  const folderButton = document.createElement('button');
  folderButton.type = 'button';
  folderButton.id = 'open-folder';
  folderButton.textContent = 'Open folder';
  folderButton.title = 'Open a project folder: project.json, its maps and its art';
  openButton.after(folderButton);
  const fileNote = document.createElement('span');
  fileNote.className = 'dim';
  fileNote.id = 'file-note';
  fileNote.setAttribute('role', 'status');
  saveButton.after(fileNote);
  const open = async () => {
    if (store.dirty && !window.confirm('The open project has unsaved changes. Open another and lose them?')) return;
    const file = await openProjectFile();
    if (!file) return;
    const value = parseProject(file.text);
    $('failure').hidden = true;
    handle = file.handle;
    fileName = file.name;
    store.replace(value);
    folder.forget();
    fileNote.textContent = '';
    if (!store.valid) setProblemsOpen(true);
  };
  const openFolder = async () => {
    if (!await folder.openFolder(() => window.confirm('The open project has unsaved changes. Open another and lose them?'))) return;
    $('failure').hidden = true;
    handle = null;
    fileNote.textContent = '';
    if (!store.valid) setProblemsOpen(true);
  };
  const save = async () => {
    if (folder.handlesSave()) {
      const result = await folder.save();
      if (result === null) return;
      fileNote.textContent = result.message;
      // Refused art stays unsaved: marking it saved would hide the changes that were not written.
      if (result.complete) store.markSaved();
      return;
    }
    const saved = await saveProjectFile(store.serialise(), fileName, handle);
    if (!saved) return;
    handle = saved.handle;
    fileName = saved.name;
    store.markSaved();
  };
  openButton.addEventListener('click', guarded(open));
  saveButton.addEventListener('click', guarded(save));
  folderButton.addEventListener('click', guarded(openFolder));
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (e.code === 'KeyS') {
      e.preventDefault();
      guarded(save)();
    } else if (e.code === 'KeyO') {
      e.preventDefault();
      guarded(open)();
    }
  });
  // Undo and redo: the buttons say what they would do; the keys are ignored while typing.
  const history = commandsFor(store);
  const undoButton = $<HTMLButtonElement>('undo');
  const redoButton = $<HTMLButtonElement>('redo');
  const renderHistory = () => {
    for (const [button, name, label] of [[undoButton, 'Undo', history.undoLabel], [redoButton, 'Redo', history.redoLabel]] as const) {
      button.disabled = label === null;
      button.title = label === null ? `Nothing to ${name.toLowerCase()}` : `${name}: ${label}`;
      button.setAttribute('aria-label', button.title);
    }
  };
  history.subscribe(renderHistory);
  renderHistory();
  undoButton.addEventListener('click', () => history.undo());
  redoButton.addEventListener('click', () => history.redo());
  window.addEventListener('keydown', (e) => {
    const action = historyKey(e);
    const t = e.target;
    if (!action || (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
    e.preventDefault();
    if (action === 'undo') history.undo();
    else history.redo();
  });
  window.addEventListener('beforeunload', (e) => {
    if (store.dirty) e.preventDefault();
  });

  // Settings drawer: an overlay, so opening it never moves the page.
  const drawer = $('settings-drawer');
  const settingsButton = $<HTMLButtonElement>('open-settings');
  const setDrawer = (open: boolean) => {
    drawer.hidden = !open;
    settingsButton.setAttribute('aria-expanded', String(open));
  };
  options.mountSettings($('settings-panel'));
  settingsButton.addEventListener('click', () => {
    setDrawer(drawer.hidden);
    settingsButton.blur();
  });
  $('close-settings').addEventListener('click', () => setDrawer(false));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !drawer.hidden) setDrawer(false);
  });
  setDrawer(settings.notes().length > 0);

  select(options.initial ?? workshops[0]!.id);
  return { select, get current() { return current; } };
}
