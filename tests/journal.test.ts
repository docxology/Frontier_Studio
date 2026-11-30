// C-13: the journal of tasks in the pause menu. Every task of a game is listed, the open ones first with their hint, the
// finished ones below, in each language the game has; a task may carry a hint line that is translated like other text.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Project, validateProject } from '../src/content/project.ts';
import { checkStrings, missingStrings, stringKeys } from '../src/content/strings.ts';
import { taskHintKey, taskNameKey } from '../src/core/textkeys.ts';
import { pauseEnv as runtimePauseEnv } from '../src/runtime/pause-env.ts';
import type { GameState } from '../src/sim/state.ts';
import { setTaskField } from '../src/studio/story/model.ts';
import { createProjectStore } from '../src/studio/store.ts';
import { pauseEnv } from '../src/studio/playtest/pause-env.ts';
import { NO_MENU_INPUT, openMenu, stepMenu, topScreen, type MenuInput, type MenuStack } from '../src/ui/menu.ts';
import { createJournalScreen, journalOrder } from '../src/ui/screens/journal.ts';
import { createPauseMenu } from '../src/ui/screens/pause.ts';
import { setLanguage, setProjectStrings, tr, t } from '../src/ui/strings.ts';
import { generatorNames } from '../src/world/generators/index.ts';
import { bootFromDisk, readProject } from './support/project.ts';

const GAMES = ['starter', 'tickwood', 'saltwrack'];
const DT = 1 / 60;

const press = (stack: MenuStack, ...buttons: (keyof MenuInput)[]): void => {
  const input = { ...NO_MENU_INPUT } as Record<string, boolean>;
  for (const b of buttons) input[b] = true;
  stepMenu(stack, input as unknown as MenuInput, DT);
  stepMenu(stack, NO_MENU_INPUT, DT);
};
const labels = (s: MenuStack): string[] => topScreen(s)!.items.map(i => i.label);
const goTo = (s: MenuStack, prefix: string): void => {
  const screen = topScreen(s)!;
  for (let i = 0; i < screen.items.length && !screen.items[screen.cursor]!.label.startsWith(prefix); i++) press(s, 'down');
  assert.ok(screen.items[screen.cursor]!.label.startsWith(prefix), `the cursor reached '${prefix}': ${labels(s).join(' | ')}`);
};

/** Run `body` with the game shown in `code`, then put English back. */
function inLanguage<T>(code: string, tables: Record<string, Record<string, string>>, body: () => T): T {
  setProjectStrings(tables);
  setLanguage(code);
  try {
    return body();
  } finally {
    setLanguage('en');
    setProjectStrings({});
  }
}

const journalOf = (project: Project, state: GameState): MenuStack => {
  const stack = openMenu(createPauseMenu(runtimePauseEnv(project, () => state, tr)));
  goTo(stack, t('pause.Journal'));
  press(stack, 'confirm');
  return stack;
};

test('the journal lists every task of each shipped game, in each of its languages', () => {
  for (const id of GAMES) {
    const { project, state } = bootFromDisk(id);
    const disk = readProject(id);
    const tasks = project.tasks ?? [];
    assert.ok(tasks.length > 0, `${id} has tasks`);
    const tables = disk.stringTables as Record<string, Record<string, string>>;
    const languages = [project.languages?.default ?? 'en', ...(project.languages?.others ?? [])];
    for (const code of languages) {
      inLanguage(code, tables, () => {
        const stack = journalOf(project, state);
        assert.equal(topScreen(stack)!.title, t('journal.title'), `${id} ${code}`);
        const shown = labels(stack);
        assert.equal(shown.length, tasks.length, `${id} ${code}: one row for each task`);
        tasks.forEach(task => {
          const name = code === (project.languages?.default ?? 'en') ? task.name : tables[code]![taskNameKey(task.id)];
          assert.ok(name !== undefined && name !== '', `${id} ${code}: ${task.id} has a name`);
          assert.ok(shown.includes(name!), `${id} ${code}: the journal lists '${name}'`);
        });
        assert.match(topScreen(stack)!.body!, new RegExp(`^${tasks.length} `), `${id} ${code}: all open at the start`);
      });
    }
  }
});

test('a task\'s hint is shown with it while it is open, in the language in use, and never invented', () => {
  const { project, state } = bootFromDisk('tickwood');
  const disk = readProject('tickwood');
  const tables = disk.stringTables as Record<string, Record<string, string>>;
  const first = (project.tasks ?? [])[0]!;
  assert.ok(first.hint !== undefined);
  for (const code of ['en', 'es', 'fr']) {
    inLanguage(code, tables, () => {
      const stack = journalOf(project, state);
      const screen = topScreen(stack)!;
      const want = code === 'en' ? first.hint! : tables[code]![taskHintKey(first.id)]!;
      assert.ok(want.length > 0 && (code === 'en' || want !== first.hint), `${code}: translated`);
      assert.equal(screen.items[0]!.detail, want, `${code}: the hint is the line under the row`);
      press(stack, 'confirm');
      assert.equal(topScreen(stack)!.body, want, `${code}: and the body of its page`);
    });
  }
  const without = { ...structuredClone(project), tasks: [{ ...first, hint: undefined }] } as Project;
  delete (without.tasks![0] as { hint?: string }).hint;
  const stack = journalOf(without, state);
  assert.equal(topScreen(stack)!.items[0]!.detail, t('journal.noHint'));
});

test('finished tasks are listed below the open ones, marked, and the summary counts both', () => {
  const { project, state } = bootFromDisk('starter');
  const tasks = project.tasks ?? [];
  const finished = [tasks[1]!.id, tasks[4]!.id];
  state.progress.done.push(...finished);
  const stack = journalOf(project, state);
  const shown = labels(stack);
  const open = tasks.filter(x => !finished.includes(x.id));
  assert.deepEqual(shown.slice(0, open.length), open.map(x => x.name), 'the open ones first, in the project\'s order');
  assert.deepEqual(shown.slice(open.length), finished.map(id => `Done: ${tasks.find(x => x.id === id)!.name}`), 'the finished ones below');
  assert.equal(topScreen(stack)!.body, `${open.length} to do, ${finished.length} finished.`);
  goTo(stack, 'Done: ');
  assert.equal(topScreen(stack)!.items[topScreen(stack)!.cursor]!.detail, 'You finished this one.');
  assert.deepEqual(journalOrder([{ id: 'a', name: 'A', hint: null, done: true }, { id: 'b', name: 'B', hint: null, done: false }]).map(e => e.id), ['b', 'a']);
});

test('a game with no tasks has an empty journal, and the pause menu has the entry in the Playtest and the exported player', () => {
  const { project, state } = bootFromDisk('starter');
  const bare = { ...structuredClone(project), tasks: undefined } as Project;
  delete (bare as { tasks?: unknown }).tasks;
  const stack = journalOf(bare, state);
  assert.deepEqual(labels(stack), ['(no tasks)']);
  assert.equal(createJournalScreen({ state: () => state, entries: () => [] }).items[0]!.enabled, false);
  const playtest = createPauseMenu(pauseEnv(project, () => state));
  assert.ok(playtest.items.some(i => i.label === 'Journal'));
  const exported = createPauseMenu({ ...runtimePauseEnv(project, () => state, tr), onlyReal: true });
  assert.ok(exported.items.some(i => i.label === 'Journal'), 'the exported player lists it too');
});

test('the hint is a field of the project: checked, listed among the text to translate, and edited in the Story workshop', () => {
  const disk = readProject('starter');
  const project = disk.stored as Project;
  const problems = (p: unknown): string[] => validateProject(p, generatorNames(), disk.maps).map(x => `${x.path}: ${x.message}`);
  assert.deepEqual(problems(project), []);
  const bad = structuredClone(project) as any;
  bad.tasks[0].hint = '';
  assert.ok(problems(bad).some(p => /^tasks\[0\]\.hint: a non-empty hint/.test(p)));
  bad.tasks[0].hint = 7;
  assert.ok(problems(bad).some(p => /^tasks\[0\]\.hint/.test(p)));
  const keys = stringKeys(project, disk.maps).map(e => e.key);
  for (const task of project.tasks ?? []) assert.ok(keys.includes(taskHintKey(task.id)), `${task.id} hint is a string to translate`);
  const tables = disk.stringTables as Record<string, Record<string, string>>;
  assert.deepEqual(missingStrings(project, disk.maps, tables).map(m => m.missing.map(e => e.key)), [[]], 'the Spanish table translates every hint');
  assert.deepEqual(checkStrings(project, disk.maps, tables), [], 'every key of the Spanish table matches text in the project');
  const stale = checkStrings(project, disk.maps, { es: { ...tables.es!, 'tasks.nothing.hint': 'x' } });
  assert.ok(stale.some(p => /stale translation/.test(p.message) && p.path.endsWith('#tasks.nothing.hint')));
  const store = createProjectStore(structuredClone(disk.stored), generatorNames(), disk.maps);
  setTaskField(store, 'tend-hearth', 'hint', '  Warm the hut.  ');
  assert.equal((store.value as Project).tasks!.find(x => x.id === 'tend-hearth')!.hint, 'Warm the hut.');
  setTaskField(store, 'tend-hearth', 'hint', '');
  assert.equal('hint' in (store.value as Project).tasks!.find(x => x.id === 'tend-hearth')!, false, 'blank takes it away');
});
