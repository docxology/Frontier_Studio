// The new-game wizard's page: a panel over the studio with four choices (a name, what to start from, the other languages, a
// signature hue), then Create makes the folder through the studio's local server and opens it. The logic is newGame.ts.

import { regionTint } from '../studio/map/draw.ts';
import { type StartOptions, type WizardForm, createNewGameClient, formProblems, idOf, requestOf, startChoices } from './newGame.ts';
import { gameHref } from './games.ts';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/**
 * Wire the wizard into `panel` (an element of the page, hidden until opened). Returns `open`, which shows it and asks the
 * server what to start from. `go` opens the new game; the page reloads on it, and the shell asks first about unsaved changes.
 */
export function mountNewGame(panel: HTMLElement, go: (href: string) => void = href => { window.location.href = href; }): { open(): void } {
  const client = createNewGameClient((url, init) => fetch(url, init));
  let options: StartOptions | null = null;
  let form: WizardForm = { name: '', id: '', start: '', languages: '', hue: null };
  let problems: string[] = [];
  let failure = '';
  let busy = false;

  const close = () => { panel.hidden = true; panel.replaceChildren(); };

  const draw = () => {
    const kids: HTMLElement[] = [];
    const bar = el('div', 'drawer-bar');
    const cancel = el('button', '', 'Close');
    cancel.type = 'button';
    cancel.addEventListener('click', close);
    bar.append(cancel);
    kids.push(bar, el('h2', '', 'New game'));
    if (failure !== '') {
      const box = el('div', 'newgame-failure');
      box.setAttribute('role', 'alert');
      for (const line of failure.split('\n')) box.append(el('p', '', line));
      kids.push(box);
    }
    if (options === null) {
      if (failure === '') kids.push(el('p', 'dim', 'Asking the studio what to start from…'));
      panel.replaceChildren(...kids);
      return;
    }
    const opts = options;
    const field = (label: string, control: HTMLElement, hint?: string) => {
      const wrap = el('label', 'newgame-field');
      wrap.append(el('span', '', label), control);
      if (hint) wrap.append(el('small', 'dim', hint));
      return wrap;
    };
    const text = (value: string, label: string, placeholder: string, change: (v: string) => void) => {
      const input = el('input');
      input.type = 'text';
      input.value = value;
      input.placeholder = placeholder;
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => { change(input.value); refreshPreview(); });
      return input;
    };
    const idPreview = el('small', 'dim');
    const refreshPreview = () => { idPreview.textContent = idOf(form) === '' ? 'The folder name comes from the name.' : `Folder: games/${idOf(form)}`; };

    const start = el('select');
    start.setAttribute('aria-label', 'Start from');
    for (const c of startChoices(opts)) start.append(new Option(c.label, c.value, false, c.value === form.start));
    start.value = form.start;
    start.addEventListener('change', () => { form = { ...form, start: start.value }; });

    const hueOn = el('input');
    hueOn.type = 'checkbox';
    hueOn.checked = form.hue !== null;
    hueOn.setAttribute('aria-label', 'Set a signature hue');
    const hue = el('input');
    hue.type = 'range';
    hue.min = '0';
    hue.max = '359';
    hue.value = String(form.hue ?? 200);
    hue.disabled = form.hue === null;
    hue.setAttribute('aria-label', 'Signature hue');
    const swatch = el('span', 'newgame-swatch');
    const paintSwatch = () => {
      const [r, g, b] = regionTint(Number(hue.value));
      swatch.style.background = `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;
      swatch.title = `${hue.value} degrees`;
      swatch.hidden = !hueOn.checked;
    };
    hueOn.addEventListener('change', () => { hue.disabled = !hueOn.checked; form = { ...form, hue: hueOn.checked ? Number(hue.value) : null }; paintSwatch(); });
    hue.addEventListener('input', () => { form = { ...form, hue: Number(hue.value) }; paintSwatch(); });
    paintSwatch();
    const hueRow = el('span', 'newgame-hue');
    hueRow.append(hueOn, hue, swatch);

    const create = el('button', '', busy ? 'Making it…' : 'Create and open');
    create.type = 'button';
    create.disabled = busy;
    create.addEventListener('click', () => void submit());

    const issues = el('ul', 'newgame-problems');
    for (const p of problems) issues.append(el('li', '', p));
    kids.push(
      el('p', 'dim', 'Makes a new folder under games/ and opens it. The same folder node tools/frontier.mjs new makes.'),
      field('Name', text(form.name, 'Name of the game', 'My Game', v => { form = { ...form, name: v }; })),
      field('Folder name', text(form.id, 'Folder name (id)', 'from the name', v => { form = { ...form, id: v }; }), undefined),
      idPreview,
      field('Start from', start),
      field('Other languages', text(form.languages, 'Other languages', 'es, fr', v => { form = { ...form, languages: v }; }), 'Codes such as es or pt-br, separated by commas; English is the default. Blank keeps the skeleton’s or the game’s own.'),
      field('Signature hue', hueRow, 'The hue of the first region of the start map, the colour the first place opens in.'),
      issues,
      create,
    );
    refreshPreview();
    panel.replaceChildren(...kids);
  };

  async function submit(): Promise<void> {
    if (options === null) return;
    problems = formProblems(form, options);
    failure = '';
    if (problems.length > 0) return draw();
    busy = true;
    draw();
    try {
      const made = await client.create(requestOf(form));
      close();
      go(gameHref(made.id));
      return;
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    busy = false;
    draw();
  }

  return {
    open() {
      panel.hidden = false;
      options = null;
      failure = '';
      problems = [];
      busy = false;
      draw();
      client.options().then(
        got => {
          options = got;
          const first = startChoices(got)[0];
          form = { name: '', id: '', start: first?.value ?? '', languages: '', hue: null };
          draw();
        },
        error => {
          failure = error instanceof Error ? error.message : String(error);
          draw();
        },
      );
    },
  };
}
