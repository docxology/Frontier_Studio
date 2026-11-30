// Just enough of a page for a workshop's mount function to run in Node: elements that keep their
// children, text and listeners, a canvas context that accepts every call, and the globals a
// workshop reads. It is not a browser; it lets tests drive a workshop's own event handlers.

type Listener = (event: any) => void;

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
    this.children.length = 0;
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
