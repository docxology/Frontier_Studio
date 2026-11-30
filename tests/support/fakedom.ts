// Just enough of a page for a workshop's mount function to run in Node: elements that keep their
// children, text and listeners, a canvas context that accepts every call, and the globals a
// workshop reads. It is not a browser; it lets tests drive a workshop's own event handlers.

type Listener = (event: any) => void;

const kebab = (name: string): string => name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);

/** One compound selector (no combinators) as a test; a selector it does not understand throws, so a test never passes by matching nothing. */
function compound(selector: string): (e: FakeElement) => boolean {
  const checks: ((e: FakeElement) => boolean)[] = [];
  const pattern = /^([a-zA-Z][a-zA-Z0-9-]*)|^\.([\w-]+)|^\[([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'))?\]/;
  let rest = selector;
  if (rest === '') throw new Error('an empty selector');
  while (rest !== '') {
    const m = pattern.exec(rest);
    if (!m) throw new Error(`the stand-in page does not understand the selector '${selector}'`);
    const [whole, tag, cls, attr, dq, sq] = m;
    if (tag) checks.push(e => e.tag === tag);
    else if (cls) checks.push(e => e.className.split(/\s+/).includes(cls));
    else if (attr) {
      const wanted = dq ?? sq;
      checks.push(e => (wanted === undefined ? e.attributes.has(attr) : e.attributes.get(attr) === wanted));
    }
    rest = rest.slice(whole.length);
  }
  return e => checks.every(c => c(e));
}

export class FakeElement {
  readonly children: (FakeElement | string)[] = [];
  readonly listeners = new Map<string, Listener[]>();
  readonly attributes = new Map<string, string>();
  readonly style: Record<string, string> = {};
  readonly classList = { toggle: () => undefined, add: () => undefined, remove: () => undefined };
  className = '';
  id = '';
  title = '';
  type = '';
  value = '';
  checked = false;
  disabled = false;
  hidden = false;
  open = false;
  min = '';
  max = '';
  placeholder = '';
  width = 0;
  height = 0;
  parent: FakeElement | null = null;
  /** The element that last had `focus()` called on it, for a test that asks where focus went. */
  static focused: FakeElement | null = null;
  /** `data-*` attributes under their camelCase names, kept in the attribute map as a page keeps them. */
  readonly dataset: Record<string, string | undefined> = new Proxy({} as Record<string, string | undefined>, {
    get: (_t, key) => (typeof key === 'string' ? this.attributes.get(`data-${kebab(key)}`) : undefined),
    set: (_t, key, value) => {
      if (typeof key === 'string') this.attributes.set(`data-${kebab(key)}`, String(value));
      return true;
    },
    has: (_t, key) => typeof key === 'string' && this.attributes.has(`data-${kebab(key)}`),
    deleteProperty: (_t, key) => (typeof key === 'string' && this.attributes.delete(`data-${kebab(key)}`), true),
  });
  private own = '';
  readonly tag: string;
  constructor(tag: string) {
    this.tag = tag;
  }

  get textContent(): string {
    return this.own + this.children.map(c => (typeof c === 'string' ? c : c.textContent)).join('');
  }
  set textContent(text: string) {
    this.own = text;
    this.detachChildren();
  }
  /** In a tree: it has a parent (the stand-in has no document to be attached to, so the top of a tree is not "connected"). */
  get isConnected(): boolean {
    return this.parent !== null;
  }
  private detachChildren(): void {
    for (const c of this.children) if (typeof c !== 'string') c.parent = null;
    this.children.length = 0;
  }
  get firstChild(): FakeElement | string | undefined {
    return this.children[0];
  }
  append(...nodes: (FakeElement | string)[]): void {
    for (const n of nodes) {
      if (typeof n !== 'string') n.parent = this;
      this.children.push(n);
    }
  }
  after(...nodes: (FakeElement | string)[]): void {
    this.parent?.append(...nodes);
  }
  replaceChildren(...nodes: (FakeElement | string)[]): void {
    this.detachChildren();
    this.own = '';
    this.append(...nodes);
  }
  remove(): void {
    const siblings = this.parent?.children;
    const at = siblings ? siblings.indexOf(this) : -1;
    if (siblings && at >= 0) siblings.splice(at, 1);
    this.parent = null;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  addEventListener(type: string, fn: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  /** Run the listeners for `type` with a plain event object. */
  dispatch(type: string, event: Record<string, unknown> = {}): void {
    for (const fn of this.listeners.get(type) ?? []) fn({ preventDefault() {}, ...event });
  }
  click(): void {
    if (!this.disabled) this.dispatch('click');
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 640, height: this.height || 448 };
  }
  scrollIntoView(): void {}
  focus(): void {
    FakeElement.focused = this;
  }
  /** The descendants a simple selector matches: `tag`, `.class`, `[attr]` or `[attr="value"]`, joined to one compound, or several separated by commas. */
  querySelectorAll<T = FakeElement>(selector: string): T[] {
    const tests = selector.split(',').map(part => compound(part.trim()));
    return this.find(e => tests.some(test => test(e))) as unknown as T[];
  }
  querySelector<T = FakeElement>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
  setPointerCapture(): void {}
  releasePointerCapture(): void {}
  hasPointerCapture(): boolean {
    return true;
  }
  getContext(): unknown {
    return new Proxy({}, { get: (t, key) => (key in t ? (t as any)[key] : () => undefined), set: (t, key, v) => ((t as any)[key] = v, true) });
  }
  /** Every descendant, depth first. */
  find(test: (e: FakeElement) => boolean): FakeElement[] {
    const out: FakeElement[] = [];
    for (const c of this.children) {
      if (typeof c === 'string') continue;
      if (test(c)) out.push(c);
      out.push(...c.find(test));
    }
    return out;
  }
  byText(text: string, tag = 'button'): FakeElement {
    const hit = this.find(e => e.tag === tag && e.textContent === text)[0];
    if (!hit) throw new Error(`no <${tag}> with the text '${text}'`);
    return hit;
  }
}

class FakeOption extends FakeElement {
  constructor(text = '', value = '') {
    super('option');
    this.textContent = text;
    this.value = value;
  }
}

/** Install the globals; returns what the test needs to look at and a function that removes them again. */
export function installFakeDom() {
  const g = globalThis as any;
  const saved = { document: g.document, window: g.window, Option: g.Option, ImageData: g.ImageData, raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame };
  const window: Record<string, unknown> = {};
  g.document = { createElement: (tag: string) => new FakeElement(tag), createElementNS: (_ns: string, tag: string) => new FakeElement(tag) };
  g.window = window;
  g.Option = FakeOption;
  g.ImageData = class {
    data: unknown;
    width: number;
    height: number;
    constructor(data: unknown, width: number, height: number) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
  g.requestAnimationFrame = () => 1;
  g.cancelAnimationFrame = () => undefined;
  return {
    window,
    restore() {
      Object.assign(g, { document: saved.document, window: saved.window, Option: saved.Option, ImageData: saved.ImageData, requestAnimationFrame: saved.raf, cancelAnimationFrame: saved.caf });
    },
  };
}
