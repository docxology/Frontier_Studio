// The Story workshop: the project's flags, tasks and events and the scripts on map entities,
// edited as lists of steps with a form per step kind, a nested editor for conditions, and a
// table of where every name is set and read. Every edit goes through the command stack (see
// model.ts), so undo covers it; the Playtest reboots on its own when the project changes.
// This file is the browser part; the logic, and the table that describes each step's form, is
// in model.ts, tested in Node.

import type { Workshop, WorkshopContext } from '../workshop.ts';
import { type GraphNode, graphCounts, storyGraph } from './graph.ts';
import { graphLegend, renderGraph } from './graphView.ts';
import {
  COMPARES, STEP_KINDS, STEP_ORDER, TRIGGER_KINDS, TRIGGER_ORDER,
  type CrossRef, type FieldSpec, type Loc, type Selection, type StepName, type StoryContext, type TriggerName,
  addCase, addCondition, addStep, baseOf, createEntityScript, createEvent, createFlag, createTask, crossReferences, deleteEntityScript, deleteEvent, deleteFlag, deleteTask,
  eventLoc, isLeaf, moveCase, moveStep, optionsFor, parseLoc, pathText, problemLines, readEntities, readEvents, readFlags, readTasks, removeCase, removeCondition,
  removeStep, renameEvent, renameFlag, sameSelection, scriptLoc, selectionFor, setBeaconPart, beaconParts, beaconLeaf, setCondition, setEventMap, setFlagInitial, setFlagKind, setLeaf, setStepField,
  setStepKind, setTaskField, setTriggerField, setTriggerKind, startMapOf, storyContext, storyWarnings, taskLoc, unwrapCondition, wrapCondition,
} from './model.ts';

interface StoryUi {
  selected: Selection | null;
  /** What the middle shows: the editor of the selected thing, or the story drawn as a graph (S-21). */
  view?: 'editor' | 'graph';
  /** The last thing the Playtest said about a run, shown when the workshop is shown again. */
  note: string;
}

/** The hooks the Playtest installs on `window.__frontier` that this workshop calls. */
interface PlaytestHooks {
  runEvent?(id: string): void;
  runEntityScript?(entityId: string): boolean;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', content?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (content !== undefined) e.textContent = content;
  return e;
}

const button = (label: string, onClick: () => void, className = '', title?: string): HTMLButtonElement => {
  const b = el('button', className, label);
  b.type = 'button';
  if (title) {
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  b.addEventListener('click', onClick);
  return b;
};

const STEP_LABELS: Readonly<Record<string, string>> = Object.fromEntries(STEP_ORDER.map(k => [k, STEP_KINDS[k].label]));
const TRIGGER_LABELS: Readonly<Record<string, string>> = Object.fromEntries(TRIGGER_ORDER.map(k => [k, TRIGGER_KINDS[k].label]));

const getIn = (from: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((at, part) => (typeof at === 'object' && at !== null ? (at as Record<string, unknown>)[part] : undefined), from);

function mountStory(host: HTMLElement, ctx: WorkshopContext): () => void {
  const { store } = ctx;
  const ui = ctx.keep<StoryUi>('story', () => ({ selected: null, note: '' }));
  const root = el('div', 'story');
  host.append(root);
  let refocus: string | null = null;
  let reveal: string | undefined = ctx.focus;
  let listCounter = 0;

  const message = el('p', 'story-message');
  message.setAttribute('role', 'status');
  const say = (content: string) => { message.textContent = content; };

  // Run an edit; a refusal is shown in the page, not thrown past the form.
  const attempt = (path: string | null, edit: () => void) => {
    refocus = path;
    try {
      edit();
      say('');
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      render();
    }
  };

  const names = el('datalist');
  names.id = 'story-names';

  const nav = el('section', 'story-nav');
  nav.setAttribute('aria-label', 'Scripts');
  const main = el('section', 'story-main');
  main.setAttribute('aria-label', 'Selected script');
  const side = el('section', 'story-side');
  side.setAttribute('aria-label', 'Flags and warnings');
  root.append(names, nav, main, side);

  const context = (loc?: Loc): StoryContext => storyContext(store.value, store.maps, loc);

  // ---- Form pieces ----------------------------------------------------------------

  const field = (label: string, control: HTMLElement, hint?: string): HTMLElement => {
    const wrap = el('label', 'story-field');
    wrap.append(el('span', '', label), control);
    if (hint) wrap.title = hint;
    return wrap;
  };

  const textInput = (value: string, commit: (v: string) => void, path: string, placeholder = '', list?: string): HTMLInputElement => {
    const input = el('input');
    input.value = value;
    input.placeholder = placeholder;
    input.dataset.path = path;
    if (list) input.setAttribute('list', list);
    input.addEventListener('change', () => commit(input.value));
    return input;
  };

  const selectOf = (options: readonly string[], value: string, commit: (v: string) => void, path: string, blank?: string, labels: Readonly<Record<string, string>> = {}): HTMLSelectElement => {
    const s = el('select');
    s.dataset.path = path;
    if (blank !== undefined) s.append(new Option(blank, ''));
    const all = value !== '' && !options.includes(value) ? [...options, value] : options;
    for (const o of all) s.append(new Option(labels[o] ?? o, o));
    s.value = value;
    s.addEventListener('change', () => commit(s.value));
    return s;
  };

  /** One control for one field of a step or trigger, built from its description alone. */
  const control = (spec: FieldSpec, value: unknown, c: StoryContext, path: string, commit: (v: unknown) => void): HTMLElement => {
    const current = value === undefined ? '' : String(value);
    switch (spec.type) {
      case 'pages': {
        const pages = Array.isArray(value) ? (value as unknown[]).map(String) : [];
        const box = el('div', 'story-pages');
        pages.forEach((page, i) => {
          const row = el('div', 'story-page');
          const area = el('textarea');
          area.rows = 3;
          area.value = page;
          area.dataset.path = `${path}[${i}]`;
          area.setAttribute('aria-label', `Page ${i + 1}`);
          area.addEventListener('change', () => commit(pages.map((p, j) => (j === i ? area.value : p))));
          row.append(area);
          if (pages.length > 1) row.append(button('Remove', () => commit(pages.filter((_, j) => j !== i)), 'story-small', `Remove page ${i + 1}`));
          box.append(row);
        });
        box.append(button('Add a page', () => commit([...pages, 'Another page.']), 'story-small'));
        return box;
      }
      case 'boolean': {
        const box = el('input');
        box.type = 'checkbox';
        box.checked = value === true;
        box.dataset.path = path;
        box.addEventListener('change', () => commit(box.checked));
        return box;
      }
      case 'choice': return selectOf(spec.choices ?? [], current, commit, path, spec.optional ? '(none)' : undefined);
      case 'entity':
      case 'species':
      case 'map': return selectOf(optionsFor(spec.type, c), current, commit, path, spec.optional ? (spec.type === 'map' ? '(the map being played)' : '(none)') : '', current !== '' && !c.maps.includes(current) ? { [current]: `${current} (no such map)` } : {});
      case 'integer':
      case 'number': {
        const input = el('input');
        input.type = 'number';
        input.step = spec.type === 'integer' ? '1' : 'any';
        input.value = current;
        input.dataset.path = path;
        input.addEventListener('change', () => commit(input.value));
        return input;
      }
      case 'flag':
      case 'counter':
      case 'item': {
        const id = `story-options-${listCounter++}`;
        const options = el('datalist');
        options.id = id;
        for (const o of optionsFor(spec.type, c)) options.append(new Option(o, o));
        const wrap = el('span', 'story-inline');
        wrap.append(textInput(current, commit, path, '', id), options);
        return wrap;
      }
      case 'value': return textInput(current, commit, path, 'true, false or a number');
      default: return textInput(current, commit, path, '');
    }
  };

  // ---- Conditions -------------------------------------------------------------------

  const conditionEditor = (loc: Loc, condition: unknown, required: boolean, title: string): HTMLElement => {
    const box = el('div', 'story-conditions');
    box.append(el('h4', '', title));
    const at = pathText(loc);
    if (condition === undefined) {
      const none = el('div', 'story-cond');
      none.dataset.path = at;
      none.tabIndex = -1;
      none.append(el('span', 'dim', required ? 'No condition: this is required.' : 'No condition: it always holds.'), button('Add a condition', () => attempt(at, () => addCondition(store, loc)), 'story-small'), button('Add a beacon condition', () => attempt(at, () => addCondition(store, loc, beaconLeaf())), 'story-small', 'A condition that holds once a beacon is lit, on a map you choose'));
      box.append(none);
      return box;
    }
    const node = (nodeLoc: Loc, c: unknown, top: boolean): HTMLElement => {
      const where = pathText(nodeLoc);
      const wrap = el('div', 'story-cond');
      wrap.dataset.path = where;
      wrap.tabIndex = -1;
      const row = el('div', 'story-cond-row');
      const tools = el('span', 'story-tools');
      const remove = () => attempt(where, () => (top && !required ? setCondition(store, nodeLoc, undefined) : removeCondition(store, nodeLoc)));
      const wrapTools = (list: ('all' | 'any' | 'not')[]) => list.map(k => button(k === 'not' ? 'not' : k === 'all' ? 'all of' : 'any of', () => attempt(where, () => wrapCondition(store, nodeLoc, k)), 'story-small', `Wrap in ${k}`));
      const removable = !(top && required);
      if (isLeaf(c)) {
        const flag = textInput(c.flag, (v) => attempt(`${where}.flag`, () => setLeaf(store, nodeLoc, { flag: v })), `${where}.flag`, 'flag, counter, beacon:x,y, task:id or item:id', 'story-names');
        const op = selectOf(COMPARES, c.op ?? '==', (v) => attempt(`${where}.op`, () => setLeaf(store, nodeLoc, { op: v })), `${where}.op`);
        const value = textInput(c.value === undefined ? '' : String(c.value), (v) => attempt(`${where}.value`, () => setLeaf(store, nodeLoc, { value: v })), `${where}.value`, 'true');
        value.size = 6;
        row.append(flag, op, value);
        const beacon = beaconParts(c.flag);
        if (beacon) {
          // A beacon of a tile, on a map: its column, row and map as fields (they rewrite the name above).
          const known = context(nodeLoc).maps;
          const num = (key: 'x' | 'y', label: string) => {
            const input = textInput(String(beacon[key]), (v) => attempt(`${where}.${key}`, () => setBeaconPart(store, nodeLoc, { [key]: v })), `${where}.${key}`, label);
            input.size = 3;
            return input;
          };
          const mapSelect = selectOf(known, beacon.map ?? '', (v) => attempt(`${where}.map`, () => setBeaconPart(store, nodeLoc, { map: v === '' ? null : v })), `${where}.map`, '(the map being played)', beacon.map !== null && !known.includes(beacon.map) ? { [beacon.map]: `${beacon.map} (no such map)` } : {});
          const beaconRow = el('div', 'story-cond-row story-beacon');
          beaconRow.append(el('span', 'dim', 'Beacon at'), field('Column', num('x', 'column')), field('Row', num('y', 'row')), field('Map', mapSelect));
          row.append(beaconRow);
        }
        tools.append(...wrapTools(['all', 'any', 'not']));
        if (removable) tools.append(button('Remove', remove, 'story-small', 'Remove this condition'));
      } else if (typeof c === 'object' && c !== null && 'not' in c) {
        row.append(el('strong', '', 'Not'));
        tools.append(button('Unwrap', () => attempt(where, () => unwrapCondition(store, nodeLoc)), 'story-small', 'Replace the not by its condition'), ...wrapTools(['all', 'any']));
        if (removable) tools.append(button('Remove', remove, 'story-small', 'Remove this condition'));
        row.append(tools);
        wrap.append(row);
        wrap.append(node({ ...nodeLoc, path: [...nodeLoc.path, 'not'] }, (c as { not: unknown }).not, false));
        return wrap;
      } else {
        const key = typeof c === 'object' && c !== null && 'any' in c ? 'any' : 'all';
        const children = Array.isArray((c as Record<string, unknown>)[key]) ? ((c as Record<string, unknown[]>)[key] as unknown[]) : [];
        row.append(el('strong', '', key === 'all' ? 'All of these' : 'Any of these'));
        tools.append(button('Unwrap', () => attempt(where, () => unwrapCondition(store, nodeLoc)), 'story-small', 'Replace the group by its only condition'), ...wrapTools(key === 'all' ? ['any', 'not'] : ['all', 'not']));
        if (removable) tools.append(button('Remove', remove, 'story-small', 'Remove this group'));
        row.append(tools);
        wrap.append(row);
        const kids = el('div', 'story-cond-kids');
        children.forEach((child, i) => kids.append(node({ ...nodeLoc, path: [...nodeLoc.path, key, i] }, child, false)));
        kids.append(button('Add a condition', () => attempt(where, () => addCondition(store, nodeLoc)), 'story-small'), button('Add a beacon condition', () => attempt(where, () => addCondition(store, nodeLoc, beaconLeaf())), 'story-small', 'A condition that holds once a beacon is lit, on a map you choose'));
        wrap.append(kids);
        return wrap;
      }
      row.append(tools);
      wrap.append(row);
      return wrap;
    };
    box.append(node(loc, condition, true));
    return box;
  };

  // ---- Steps ------------------------------------------------------------------------

  const stepsEditor = (loc: Loc, steps: unknown[], title: string, problems: readonly { path: string; message: string }[]): HTMLElement => {
    const box = el('div', 'story-steps');
    const at = pathText(loc);
    box.append(el('h3', '', title));
    const c = context(loc);
    const ol = el('ol');
    steps.forEach((step, i) => {
      const stepLoc: Loc = { ...loc, path: [...loc.path, i] };
      const where = pathText(stepLoc);
      const kind = (typeof step === 'object' && step !== null ? (step as { do?: unknown }).do : undefined) as StepName | undefined;
      const spec = kind !== undefined && Object.hasOwn(STEP_KINDS, kind) ? STEP_KINDS[kind] : null;
      const li = el('li', 'story-step');
      li.dataset.path = where;
      li.tabIndex = -1;
      const head = el('div', 'story-step-head');
      head.append(el('span', 'story-num', String(i + 1)));
      head.append(selectOf(STEP_ORDER, kind ?? '', (v) => attempt(`${where}.do`, () => setStepKind(store, loc, i, v as StepName)), `${where}.do`, undefined, STEP_LABELS));
      const tools = el('span', 'story-tools');
      if (i > 0) tools.append(button('Up', () => attempt(where, () => moveStep(store, loc, i, i - 1)), 'story-small', `Move step ${i + 1} up`));
      if (i < steps.length - 1) tools.append(button('Down', () => attempt(where, () => moveStep(store, loc, i, i + 1)), 'story-small', `Move step ${i + 1} down`));
      tools.append(button('Remove', () => attempt(null, () => removeStep(store, loc, i)), 'story-small', `Remove step ${i + 1}`));
      head.append(tools);
      li.append(head);
      if (spec) {
        li.append(el('p', 'dim story-blurb', spec.blurb));
        for (const f of spec.fields) {
          const path = pathText({ ...stepLoc, path: [...stepLoc.path, ...f.key.split('.')] });
          li.append(field(f.label + (f.optional ? '' : ' *'), control(f, getIn(step, f.key), c, path, (v) => attempt(path, () => setStepField(store, loc, i, f.key, v))), f.hint));
        }
        const when = (step as { when?: unknown }).when;
        const details = el('details', 'story-when');
        details.open = when !== undefined;
        details.append(el('summary', '', when === undefined ? 'Only when… (always)' : 'Only when…'));
        details.append(conditionEditor({ ...stepLoc, path: [...stepLoc.path, 'when'] }, when, false, 'Skipped unless this holds'));
        li.append(details);
      }
      const lines = problemLines(problems as never, where);
      if (lines.length > 0) {
        const ul = el('ul', 'story-problems');
        ul.append(...lines.map(l => el('li', '', l)));
        li.append(ul);
      }
      ol.append(li);
    });
    box.append(ol);
    if (steps.length === 0) box.append(el('p', 'dim', 'No steps yet.'));
    const kind = selectOf(STEP_ORDER, 'say', () => undefined, `${at}.add`, undefined, STEP_LABELS);
    kind.setAttribute('aria-label', 'Kind of step to add');
    const add = el('div', 'story-add');
    add.append(kind, button('Add a step', () => attempt(null, () => void addStep(store, loc, kind.value as StepName)), 'story-small'));
    box.append(add);
    return box;
  };

  // ---- The selected item ------------------------------------------------------------

  const problemsFor = (sel: Selection): readonly { path: string; message: string }[] => {
    const base = baseOf(store.value, store.maps, sel);
    return base === null ? [] : store.problems.filter(p => p.path === base || p.path.startsWith(`${base}.`) || p.path.startsWith(`${base}[`));
  };

  const runInPlaytest = (call: (hooks: PlaytestHooks) => void) => {
    if (!store.valid) return say('The project has problems, so there is no game to run. See the list in the header.');
    if (!ctx.open) return ctx.fail(new Error('This studio shell cannot switch workshops, so there is nowhere to run it.'));
    try {
      ctx.open('playtest');
      const hooks = (window as unknown as { __frontier?: PlaytestHooks }).__frontier;
      if (!hooks?.runEvent || !hooks.runEntityScript) throw new Error('The Playtest has not started, so there is no game to run this in.');
      call(hooks);
    } catch (error) {
      ctx.fail(error);
    }
  };

  const problemBox = (sel: Selection): HTMLElement => {
    const base = baseOf(store.value, store.maps, sel);
    const lines = base === null ? [] : problemLines(store.problems, base);
    const box = el('div', 'story-validation');
    box.append(el('h3', '', lines.length === 0 ? 'No problems' : `${lines.length} problem${lines.length === 1 ? '' : 's'} here`));
    if (lines.length > 0) {
      const ul = el('ul');
      ul.append(...lines.map(l => el('li', '', l)));
      box.append(ul);
    }
    return box;
  };

  const eventPanel = (id: string): HTMLElement => {
    const row = readEvents(store.value).find(e => e.id === id)!;
    const loc = eventLoc(store, id);
    const base = pathText(loc);
    const c = context(loc);
    const panel = el('div', 'story-panel');
    panel.append(el('h2', '', `Event: ${id}`));
    panel.append(field('Id', textInput(id, (v) => attempt(`${base}.id`, () => { renameEvent(store, id, v); ui.selected = { kind: 'event', id: v.trim() }; }), `${base}.id`)));
    panel.append(field('Map', selectOf(c.maps, row.map ?? '', (v) => attempt(`${base}.map`, () => setEventMap(store, id, v === '' ? undefined : v)), `${base}.map`, '(the start map)'), 'The map whose entities and tiles the event speaks of.'));
    const kind = typeof row.trigger.kind === 'string' && Object.hasOwn(TRIGGER_KINDS, row.trigger.kind) ? (row.trigger.kind as TriggerName) : null;
    const trig = el('div', 'story-trigger');
    trig.dataset.path = `${base}.trigger`;
    trig.tabIndex = -1;
    trig.append(field('Runs', selectOf(TRIGGER_ORDER, kind ?? '', (v) => attempt(`${base}.trigger.kind`, () => setTriggerKind(store, id, v as TriggerName)), `${base}.trigger.kind`, undefined, TRIGGER_LABELS)));
    if (kind) {
      for (const f of TRIGGER_KINDS[kind].fields) {
        const path = `${base}.trigger.${f.key}`;
        trig.append(field(f.label + (f.optional ? '' : ' *'), control(f, row.trigger[f.key], c, path, (v) => attempt(path, () => setTriggerField(store, id, f.key, v))), f.hint));
      }
    }
    panel.append(trig);
    const event = (store.value as { events: { when?: unknown; steps?: unknown }[] }).events[row.index]!;
    panel.append(conditionEditor({ path: [...loc.path, 'when'] }, event.when, false, 'Runs only when'));
    panel.append(stepsEditor({ path: [...loc.path, 'steps'] }, Array.isArray(event.steps) ? event.steps : [], 'Steps', store.problems));
    const actions = el('div', 'story-actions');
    actions.append(
      button('Run in the playtest', () => runInPlaytest(h => { h.runEvent!(id); ui.note = `Ran event '${id}' in the Playtest.`; }), 'story-run'),
      button('Delete event', () => attempt(null, () => { deleteEvent(store, id); ui.selected = null; })),
    );
    panel.append(actions, problemBox({ kind: 'event', id }));
    return panel;
  };

  const taskPanel = (id: string): HTMLElement => {
    const row = readTasks(store.value).find(t => t.id === id)!;
    const loc = taskLoc(store, id);
    const base = pathText(loc);
    const task = (store.value as { tasks: { when?: unknown; done?: unknown }[] }).tasks[row.index]!;
    const regions = new Set<string>();
    for (const file of Object.values(store.maps)) for (const r of (typeof file === 'object' && file !== null && Array.isArray((file as { regions?: unknown }).regions) ? (file as { regions: unknown[] }).regions : []) as { name?: unknown }[]) if (typeof r?.name === 'string') regions.add(r.name);
    const panel = el('div', 'story-panel');
    panel.append(el('h2', '', `Task: ${row.name || id}`), el('p', 'dim', `id ${id}. Done once, the first time its condition holds; then its steps run.`));
    panel.append(field('Name', textInput(row.name, (v) => attempt(`${base}.name`, () => setTaskField(store, id, 'name', v)), `${base}.name`)));
    panel.append(field('Hint', textInput(row.hint ?? '', (v) => attempt(`${base}.hint`, () => setTaskField(store, id, 'hint', v)), `${base}.hint`, '(none)'), 'One line the journal shows while the task is open, to say what to do next.'));
    const listId = `story-regions-${listCounter++}`;
    const dl = el('datalist');
    dl.id = listId;
    for (const r of regions) dl.append(new Option(r, r));
    const region = el('span', 'story-inline');
    region.append(textInput(row.region ?? '', (v) => attempt(`${base}.region`, () => setTaskField(store, id, 'region', v)), `${base}.region`, '(none)', listId), dl);
    panel.append(field('Region', region));
    const known = context(loc).maps;
    panel.append(field('Map', selectOf(known, row.map ?? '', (v) => attempt(`${base}.map`, () => setTaskField(store, id, 'map', v === '' ? null : v)), `${base}.map`, '(the map being played)', row.map !== null && !known.includes(row.map) ? { [row.map]: `${row.map} (no such map)` } : {}), 'The map a beacon in the condition belongs to and the steps act on, whichever map the player is on when the task is done.'));
    panel.append(conditionEditor({ path: [...loc.path, 'when'] }, task.when, true, 'Done when'));
    panel.append(stepsEditor({ path: [...loc.path, 'done'] }, Array.isArray(task.done) ? task.done : [], 'When done, run', store.problems));
    const actions = el('div', 'story-actions');
    actions.append(button('Delete task', () => attempt(null, () => {
      const result = deleteTask(store, id);
      if (result.ok) ui.selected = null;
      else throw new Error(result.message);
    })));
    panel.append(actions, problemBox({ kind: 'task', id }));
    return panel;
  };

  const entityPanel = (map: string, id: string): HTMLElement => {
    const row = readEntities(store.value, store.maps).find(e => e.map === map && e.id === id)!;
    const panel = el('div', 'story-panel');
    panel.append(el('h2', '', `${id} (${row.kind}, map ${map})`));
    const loc = scriptLoc(store, map, id);
    const cases = (store.maps[map] as { entities: { script?: unknown; interact?: { text?: string } }[] }).entities[row.index]!;
    if (!Array.isArray(cases.script)) {
      panel.append(el('p', 'dim', cases.interact?.text ? 'No script: it says its own text when talked to.' : 'No script and no text: talking to it does nothing.'));
      panel.append(button('Give it a script', () => attempt(null, () => createEntityScript(store, map, id))));
      return panel;
    }
    panel.append(el('p', 'dim', 'When the player talks to it, the first case whose condition holds runs. Put the most specific case first.'));
    cases.script.forEach((c: unknown, i: number) => {
      const caseLoc: Loc = { map, path: [...loc.path, i] };
      const where = pathText(caseLoc);
      const box = el('div', 'story-case');
      box.dataset.path = where;
      box.tabIndex = -1;
      const head = el('div', 'story-case-head');
      head.append(el('h3', '', `Case ${i + 1}`));
      const tools = el('span', 'story-tools');
      if (i > 0) tools.append(button('Up', () => attempt(where, () => moveCase(store, map, id, i, i - 1)), 'story-small', `Move case ${i + 1} up`));
      if (i < (cases.script as unknown[]).length - 1) tools.append(button('Down', () => attempt(where, () => moveCase(store, map, id, i, i + 1)), 'story-small', `Move case ${i + 1} down`));
      tools.append(button('Remove', () => attempt(null, () => removeCase(store, map, id, i)), 'story-small', `Remove case ${i + 1}`));
      head.append(tools);
      box.append(head);
      const body = c as { when?: unknown; steps?: unknown };
      box.append(conditionEditor({ map, path: [...caseLoc.path, 'when'] }, body.when, false, 'Runs when'));
      box.append(stepsEditor({ map, path: [...caseLoc.path, 'steps'] }, Array.isArray(body.steps) ? body.steps : [], 'Steps', store.problems));
      panel.append(box);
    });
    const actions = el('div', 'story-actions');
    actions.append(
      button('Add a case', () => attempt(null, () => void addCase(store, map, id, 0)), '', 'Adds a case at the top, where it is tried first'),
      button('Run in the playtest', () => runInPlaytest(h => {
        ui.note = h.runEntityScript!(id) ? `Ran the script of '${id}' in the Playtest.` : `Nothing ran: no case of '${id}' holds in the game as it stands.`;
      }), 'story-run'),
      button('Remove the script', () => attempt(null, () => deleteEntityScript(store, map, id))),
    );
    panel.append(actions, problemBox({ kind: 'entity', map, id }));
    return panel;
  };

  const flagPanel = (id: string, index: CrossRef[]): HTMLElement => {
    const row = readFlags(store.value).find(f => f.id === id)!;
    const refs = index.find(r => r.name === id);
    const base = `flags[${row.index}]`;
    const panel = el('div', 'story-panel');
    panel.append(el('h2', '', `${row.kind === 'counter' ? 'Counter' : 'Flag'}: ${id}`));
    panel.append(field('Id', textInput(id, (v) => attempt(`${base}.id`, () => { renameFlag(store, id, v); ui.selected = { kind: 'flag', id: v.trim() }; }), `${base}.id`), 'Renaming changes every place that sets or reads it.'));
    panel.append(field('Kind', selectOf(['flag', 'counter'], row.kind, (v) => attempt(`${base}.kind`, () => setFlagKind(store, id, v as 'flag' | 'counter')), `${base}.kind`)));
    panel.append(field('Starts as', textInput(row.initial === undefined ? '' : String(row.initial), (v) => attempt(`${base}.initial`, () => {
      const t = v.trim();
      setFlagInitial(store, id, t === '' ? undefined : t === 'true' ? true : t === 'false' ? false : Number(t));
    }), `${base}.initial`, row.kind === 'flag' ? 'false' : '0')));
    const refList = (title: string, items: CrossRef['setBy']) => {
      const box = el('div', 'story-refs');
      box.append(el('h3', '', title));
      if (items.length === 0) box.append(el('p', 'dim', 'Nowhere.'));
      else {
        const ul = el('ul');
        ul.append(...items.map(r => { const li = el('li'); li.append(button(r.label, () => goTo(r.focus), 'story-link')); return li; }));
        box.append(ul);
      }
      return box;
    };
    panel.append(refList('Set by', refs?.setBy ?? []), refList('Read by', refs?.readBy ?? []));
    panel.append(button('Delete flag', () => attempt(null, () => {
      const result = deleteFlag(store, id);
      if (result.ok) ui.selected = null;
      else throw new Error(result.message);
    })));
    return panel;
  };

  // ---- The three lists and the flags table ----------------------------------------------

  const listItem = (label: string, detail: string, sel: Selection): HTMLElement => {
    const li = el('li');
    const b = button('', () => { ui.selected = sel; render(); }, sameSelection(ui.selected, sel) ? 'active' : '');
    b.append(el('strong', '', label), el('span', 'dim', ` ${detail}`));
    li.append(b);
    return li;
  };

  const askName = (title: string, fallback: string): string | null => window.prompt(title, fallback);

  const renderNav = () => {
    const entities = readEntities(store.value, store.maps);
    const byMap = new Map<string, typeof entities>();
    for (const e of entities) byMap.set(e.map, [...(byMap.get(e.map) ?? []), e]);
    const kids: HTMLElement[] = [el('h2', '', 'Entities')];
    if (entities.length === 0) kids.push(el('p', 'dim', 'No map has an entity. Place one in the Map workshop first.'));
    for (const [map, rows] of byMap) {
      kids.push(el('h3', 'story-map', `Map ${map}`));
      const ul = el('ul');
      for (const e of rows) ul.append(listItem(e.id, e.cases > 0 ? `${e.kind}, ${e.cases} case${e.cases === 1 ? '' : 's'}` : `${e.kind}, no script`, { kind: 'entity', map, id: e.id }));
      kids.push(ul);
    }
    const events = readEvents(store.value);
    kids.push(el('h2', '', 'Events'));
    const eul = el('ul');
    for (const e of events) eul.append(listItem(e.id, `${String(e.trigger.kind ?? '?')}, ${e.steps} step${e.steps === 1 ? '' : 's'}`, { kind: 'event', id: e.id }));
    kids.push(eul);
    if (events.length === 0) kids.push(el('p', 'dim', 'No events yet.'));
    kids.push(button('Add an event', () => attempt(null, () => {
      const name = askName('Name of the event', 'New event');
      if (name !== null) ui.selected = { kind: 'event', id: createEvent(store, name) };
    })));
    const tasks = readTasks(store.value);
    kids.push(el('h2', '', 'Tasks'));
    const tul = el('ul');
    for (const t of tasks) tul.append(listItem(t.name || t.id, t.region ?? 'no region', { kind: 'task', id: t.id }));
    kids.push(tul);
    if (tasks.length === 0) kids.push(el('p', 'dim', 'No tasks yet.'));
    kids.push(button('Add a task', () => attempt(null, () => {
      const name = askName('Name of the task', 'New task');
      if (name !== null) ui.selected = { kind: 'task', id: createTask(store, name) };
    })));
    nav.replaceChildren(...kids);
  };

  const renderSide = (index: CrossRef[]) => {
    const kids: HTMLElement[] = [el('h2', '', 'Flags and counters')];
    const flags = readFlags(store.value);
    const table = el('table', 'story-table');
    table.createCaption().textContent = 'Where each name is set and read';
    const head = table.createTHead().insertRow();
    for (const h of ['Name', 'Kind', 'Starts', 'Set', 'Read']) head.append(Object.assign(el('th'), { textContent: h, scope: 'col' }));
    const body = table.createTBody();
    for (const f of flags) {
      const refs = index.find(r => r.name === f.id);
      const tr = body.insertRow();
      tr.className = sameSelection(ui.selected, { kind: 'flag', id: f.id }) ? 'active' : '';
      tr.insertCell().append(button(f.id, () => { ui.selected = { kind: 'flag', id: f.id }; render(); }, 'story-link'));
      tr.insertCell().textContent = f.kind;
      tr.insertCell().textContent = f.initial === undefined ? '' : String(f.initial);
      const set = tr.insertCell();
      set.textContent = String(refs?.setBy.length ?? 0);
      if ((refs?.setBy.length ?? 0) === 0) set.className = 'story-zero';
      const read = tr.insertCell();
      read.textContent = String(refs?.readBy.length ?? 0);
      if ((refs?.readBy.length ?? 0) === 0) read.className = 'story-zero';
    }
    kids.push(table);
    if (flags.length === 0) kids.push(el('p', 'dim', 'No flags declared.'));
    const add = el('form', 'story-newflag');
    const nameBox = el('input');
    nameBox.placeholder = 'new-flag-id';
    nameBox.setAttribute('aria-label', 'Id of the new flag');
    const kind = selectOf(['flag', 'counter'], 'flag', () => undefined, 'new-flag-kind');
    add.append(nameBox, kind, Object.assign(el('button', '', 'Declare'), { type: 'submit' }));
    add.addEventListener('submit', (e) => {
      e.preventDefault();
      attempt(null, () => {
        ui.selected = { kind: 'flag', id: createFlag(store, nameBox.value, kind.value as 'flag' | 'counter') };
      });
    });
    kids.push(add);

    const others = index.filter(r => r.subject !== 'flag' && r.subject !== 'counter');
    kids.push(el('h2', '', 'Tasks, items and built-in names'));
    const list = el('ul', 'story-others');
    for (const r of others) {
      const li = el('li');
      li.append(el('strong', '', r.name), el('span', 'dim', ` ${r.subject === 'undeclared' ? 'not declared' : r.subject}: set ${r.setBy.length}, read ${r.readBy.length}`));
      const first = [...r.setBy, ...r.readBy][0];
      if (first) li.append(' ', button('Go', () => goTo(first.focus), 'story-small', `Go to the first place ${r.name} is used`));
      list.append(li);
    }
    kids.push(list);
    if (others.length === 0) kids.push(el('p', 'dim', 'No scripts use tasks, items or beacons yet.'));

    const warnings = storyWarnings(store.value, store.maps);
    kids.push(el('h2', '', `Warnings (${warnings.length})`));
    const wl = el('ul', 'story-warnings');
    for (const w of warnings) {
      const li = el('li');
      li.append(button(w.message, () => goTo(w.path), 'story-link'));
      wl.append(li);
    }
    kids.push(wl);
    if (warnings.length === 0) kids.push(el('p', 'dim', 'Nothing looks wrong.'));
    side.replaceChildren(...kids);
  };

  // ---- The graph ------------------------------------------------------------------------

  /** Open the editor of what a node stands for; a node with no editor of its own (an item, a beacon) goes to the first place it is used. */
  const chooseNode = (node: GraphNode): void => {
    ui.view = 'editor';
    if (node.select) {
      ui.selected = node.select;
      render();
    } else if (node.focus !== null) goTo(node.focus);
    else render();
  };

  const viewTabs = (): HTMLElement => {
    const tabs = el('div', 'story-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'What to show');
    for (const [id, label] of [['editor', 'Editor'], ['graph', 'Graph']] as const) {
      const b = button(label, () => { ui.view = id; render(); }, (ui.view ?? 'editor') === id ? 'active' : '');
      b.setAttribute('aria-pressed', String((ui.view ?? 'editor') === id));
      tabs.append(b);
    }
    return tabs;
  };

  const graphPanel = (): HTMLElement => {
    const panel = el('div', 'story-graph-panel');
    const graph = storyGraph(store.value, store.maps);
    const counts = graphCounts(graph);
    const stuck = graph.nodes.filter(n => n.stuck).length;
    panel.append(el('h2', '', 'The story as a graph'));
    panel.append(el('p', 'story-blurb dim', `${counts.flag + counts.counter} flags and counters, ${counts.task} tasks, ${counts.event} events and ${counts.entity} people or things with scripts, joined by what sets and reads them. An arrow runs from what sets a name to the name, and from the name to what reads it. Choose a box to open its editor.`));
    panel.append(el('p', stuck > 0 ? 'story-message' : 'dim', stuck > 0 ? `${stuck} ${stuck === 1 ? 'box is' : 'boxes are'} marked: the story doctor found ${stuck === 1 ? 'it' : 'them'} can never happen. \`node tools/frontier.mjs doctor\` says why.` : 'The story doctor found nothing that can never happen.'));
    const legend = el('ul', 'story-legend');
    for (const k of graphLegend()) {
      const li = el('li');
      li.append(el('span', `story-swatch story-swatch-${k.kind}`), ` ${k.text}`);
      legend.append(li);
    }
    panel.append(legend);
    const host = el('div', 'story-graph-host');
    renderGraph(host, graph, { select: chooseNode, current: ui.selected === null ? null : ui.selected.kind === 'entity' ? `entity:${ui.selected.map}/${ui.selected.id}` : ui.selected.kind === 'flag' ? `flag:${ui.selected.id}` : `${ui.selected.kind}:${ui.selected.id}` });
    panel.append(host);
    return panel;
  };

  // ---- Putting it together --------------------------------------------------------------

  /** Select what a focus path belongs to and bring the part it names into view. */
  function goTo(focus: string) {
    const sel = selectionFor(store.value, store.maps, focus);
    if (sel) ui.selected = sel;
    reveal = focus;
    render();
  }

  const bringIntoView = (focus: string) => {
    let loc = parseLoc(focus);
    while (loc) {
      const target = root.querySelector<HTMLElement>(`[data-path="${pathText(loc)}"]`);
      if (target) {
        target.scrollIntoView?.({ block: 'center' });
        target.focus();
        target.classList.add('story-target');
        return;
      }
      loc = loc.path.length > 1 ? { ...loc, path: loc.path.slice(0, -1) } : null;
    }
  };

  function render() {
    const c = context();
    names.replaceChildren(
      ...c.flags.map(f => new Option(f.id, f.id)),
      ...c.tasks.map(t => new Option(`task:${t}`, `task:${t}`)),
      ...c.items.map(i => new Option(`item:${i}`, `item:${i}`)),
    );
    // Keep the selection on something that exists; start on the first event, task or scripted entity.
    const events = readEvents(store.value);
    const tasks = readTasks(store.value);
    const entities = readEntities(store.value, store.maps);
    const exists = (s: Selection): boolean => {
      if (s.kind === 'event') return events.some(e => e.id === s.id);
      if (s.kind === 'task') return tasks.some(t => t.id === s.id);
      if (s.kind === 'flag') return readFlags(store.value).some(f => f.id === s.id);
      return entities.some(e => e.map === s.map && e.id === s.id);
    };
    if (reveal !== undefined) {
      const wanted = selectionFor(store.value, store.maps, reveal);
      if (wanted) ui.selected = wanted;
      ui.view = 'editor';
    }
    if (ui.selected === null || !exists(ui.selected)) {
      const first = events[0] ? ({ kind: 'event', id: events[0].id } as const) : tasks[0] ? ({ kind: 'task', id: tasks[0].id } as const) : null;
      const scripted = entities.find(e => e.cases > 0);
      ui.selected = first ?? (scripted ? { kind: 'entity', map: scripted.map, id: scripted.id } : null);
    }
    const index = crossReferences(store.value, store.maps);
    renderNav();
    renderSide(index);
    const sel = ui.selected;
    const panel = !sel ? el('p', 'dim', 'Pick an entity, event or task on the left, or add one.')
      : sel.kind === 'event' ? eventPanel(sel.id)
        : sel.kind === 'task' ? taskPanel(sel.id)
          : sel.kind === 'flag' ? flagPanel(sel.id, index)
            : entityPanel(sel.map, sel.id);
    if (ui.note !== '') {
      message.textContent = ui.note;
      ui.note = '';
    }
    main.replaceChildren(viewTabs(), ...(ui.view === 'graph' ? [graphPanel()] : [panel]), message);
    if (reveal !== undefined) {
      const focus = reveal;
      reveal = undefined;
      bringIntoView(focus);
    } else if (refocus !== null) {
      root.querySelector<HTMLElement>(`[data-path="${refocus}"]`)?.focus();
    }
    refocus = null;
  }

  const world = startMapOf(store.value);
  if (world === null && Object.keys(store.maps).length === 0) say('This project has no map files, so entity scripts are not available; flags, tasks and events still are.');
  render();
  const stop = store.subscribe(render);
  return () => {
    stop();
    root.remove();
  };
}

export const story: Workshop = {
  id: 'story',
  title: 'Dialogue and events',
  blurb: 'People, signs, scripts and flags.',
  status: 'live',
  mount: mountStory,
};
