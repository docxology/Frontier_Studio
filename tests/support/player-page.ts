// A page for the exported player to run in, made of stand-ins for the few browser calls it makes: no browser, no
// network, no files but the ones handed in. Used by the package test, the site test and `site --check`, so "the game
// boots and draws a first frame" means the same thing everywhere. It is not a browser: it shows that the player's own
// code, run against these stand-ins, asks for what it should, draws, and responds to a tap, a key and a touch.

import { runInThisContext } from 'node:vm';
import { pathToFileURL } from 'node:url';
import { FakeElement } from './fakedom.ts';
import { decodePng, type Pixels } from './png.ts';

/** Where the stand-in page claims to live: a sub-path of a host, like a project page on GitHub Pages. */
export const PAGE_HOST = 'https://example.github.io';
export const PAGE_MOUNT = '/repo/';

/** An element that has been laid out: the stage knows the room it has. */
export class FakeBox extends FakeElement {
  clientWidth = 0;
  clientHeight = 0;
}

export class FakeCanvas extends FakeElement {
  locked = 0;
  readonly drawn: { width: number; height: number; lit: number; hash: number }[] = [];
  constructor() {
    super('canvas');
    this.width = 240;
    this.height = 160;
  }
  override getContext(): unknown {
    return {
      putImageData: (image: { width: number; height: number; data: Uint8ClampedArray }) => {
        let hash = 2166136261;
        let lit = 0;
        const words = new Uint32Array(image.data.buffer, image.data.byteOffset, image.data.byteLength >>> 2);
        for (let i = 0; i < words.length; i++) {
          const v = words[i]!;
          if (v) lit++;
          hash = Math.imul(hash ^ v, 16777619) >>> 0;
        }
        this.drawn.push({ width: image.width, height: image.height, lit, hash });
      },
    };
  }
  requestPointerLock(): void {
    this.locked++;
  }
}

/** What the page needs from the files it fetches: the bytes at a path relative to the served folder, or null. */
export type FileSource = (path: string) => Uint8Array | null;

export interface PlayerPageOptions {
  /** The bytes of each served file, by path relative to the served folder; the page is `page` inside it. */
  readonly files: FileSource;
  /** The page's own path inside the served folder; its folder is what `./` means to the player. Default `index.html`. */
  readonly page?: string;
  /** The module that starts the player (`src/player/main.js`, as a path in the served folder), or a classic script (the desktop folder's single file). */
  readonly entry: { readonly module: string } | { readonly script: string };
  /** The window. Default 960 by 640 at one device pixel per CSS pixel. */
  readonly width?: number;
  readonly height?: number;
  readonly pixelRatio?: number;
  /** Whether the primary pointer is coarse, as a phone's is. */
  readonly coarse?: boolean;
  readonly query?: string;
  /** The browser's storage, kept by the caller so a second page opened later sees what the first stored (closing and reopening the page). Default: a new, empty one. */
  readonly storage?: Map<string, string>;
  /** The languages the browser offers, in order. Default `['en-US']`. */
  readonly languages?: readonly string[];
}

/** A gamepad as the browser reports it: axes and buttons. */
export interface StandInPad {
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean }[];
}

export interface PlayerPage {
  readonly canvas: FakeCanvas;
  readonly stage: FakeBox;
  readonly pad: FakeElement;
  readonly start: FakeElement;
  readonly credits: FakeElement;
  readonly failure: FakeElement;
  /** The "New game" button of the start card. */
  readonly newGame: FakeElement;
  /** The page's root element (`<html>`): its `lang` and `data-contrast` attributes are what a reader and the stylesheet see. */
  readonly root: FakeElement;
  /** The page's live text region, for a screen reader: what the game said, as text. */
  readonly live: FakeElement;
  /** What the live region says, one entry per message, oldest first. */
  liveLines(): string[];
  /** The browser's storage: the keys and values the page wrote. */
  readonly storage: Map<string, string>;
  /** The pads the browser reports now (none at first). */
  setPads(pads: readonly (StandInPad | null)[]): void;
  /** Every address the page asked `fetch` for, as the player wrote it. */
  readonly fetched: string[];
  /** Addresses that resolve outside the served folder or to another host, each with the reason. */
  readonly escapes: string[];
  /** The frames the page's loop has scheduled and not yet run. */
  readonly frames: ((now: number) => void)[];
  /** Run `count` frames of `ms` milliseconds each. */
  run(count: number, ms?: number): void;
  /** Send an event of `type` to the window (keydown, keyup, blur). */
  key(type: 'keydown' | 'keyup', code: string, extra?: Record<string, unknown>): void;
  /** Send an event to the window that is not a key (pagehide, blur). */
  window(type: string, extra?: Record<string, unknown>): void;
  /** Send an event to the document (visibilitychange). */
  document(type: string, extra?: Record<string, unknown>): void;
  setHidden(hidden: boolean): void;
  /** What `document.elementFromPoint` answers from now on (the element under a sliding finger). */
  setUnderFinger(element: FakeElement | null): void;
  /** The window's size and pixel ratio, changed as turning a phone would. */
  resize(width: number, height: number, pixelRatio?: number): void;
  /** Wait until the page has drawn something or shown a failure. */
  ready(): Promise<void>;
}

type Listener = (event: any) => void;
let runs = 0;

const GLOBALS = [
  'window', 'document', 'navigator', 'location', 'performance', 'fetch', 'matchMedia', 'localStorage', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'HTMLCanvasElement', 'HTMLInputElement',
  'HTMLTextAreaElement', 'ImageData', 'OffscreenCanvas', 'createImageBitmap', 'requestAnimationFrame', 'addEventListener', 'removeEventListener',
] as const;

/** Runs `body` against a page that has booted the player, then puts every global back. */
export async function withPlayerPage<T>(options: PlayerPageOptions, body: (page: PlayerPage) => Promise<T> | T): Promise<T> {
  const g = globalThis as Record<string, unknown>;
  const saved = new Map<string, PropertyDescriptor | undefined>(GLOBALS.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const define = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });

  const pagePath = options.page ?? 'index.html';
  const pageUrl = new URL(PAGE_MOUNT + pagePath, PAGE_HOST);
  const fetched: string[] = [];
  const escapes: string[] = [];
  const frames: ((now: number) => void)[] = [];
  let clock = 1000;
  let under: FakeElement | null = null;
  const hit = (_x: number, _y: number): FakeElement | null => under;
  const state = { width: options.width ?? 960, height: options.height ?? 640 };
  const windowListeners = new Map<string, Listener[]>();
  const documentListeners = new Map<string, Listener[]>();
  const hub = (map: Map<string, Listener[]>) => ({
    addEventListener: (type: string, fn: Listener) => { map.set(type, [...(map.get(type) ?? []), fn]); },
    removeEventListener: (type: string, fn: Listener) => { map.set(type, (map.get(type) ?? []).filter(f => f !== fn)); },
  });
  const fire = (map: Map<string, Listener[]>, type: string, event: Record<string, unknown>) => {
    for (const fn of map.get(type) ?? []) fn({ preventDefault() {}, repeat: false, ...event });
  };

  const canvas = new FakeCanvas();
  const stage = new FakeBox('div');
  const pad = new FakeElement('div');
  const start = new FakeElement('button');
  const credits = new FakeElement('a');
  const newGame = new FakeElement('button');
  newGame.hidden = true;
  const live = new FakeElement('div');
  const root = new FakeElement('html');
  const failure = new FakeElement('pre');
  failure.hidden = true;
  const sizeStage = () => {
    stage.clientWidth = state.width;
    stage.clientHeight = state.height;
  };
  sizeStage();
  const byId: Record<string, FakeElement> = { view: canvas, stage, pad, start, credits, failure, newgame: newGame, live };
  let pads: readonly (StandInPad | null)[] = [];
  const documentState = { hidden: false };
  const doc = {
    ...hub(documentListeners),
    getElementById: (id: string) => byId[id] ?? null,
    documentElement: root,
    elementFromPoint: (x: number, y: number) => hit(x, y),
    createElement: (tag: string) => new FakeElement(tag),
    get hidden() { return documentState.hidden; },
    pointerLockElement: null,
    exitPointerLock() {},
  };

  const served: FileSource = path => options.files(path);
  const fakeFetch = async (input: unknown): Promise<Response> => {
    const raw = String(input);
    fetched.push(raw);
    const url = new URL(raw, pageUrl);
    if (url.origin !== PAGE_HOST) {
      escapes.push(`${raw} goes to ${url.origin}, another host`);
      throw new Error(`the page reached for ${raw}, which is not on the page's own host`);
    }
    if (!url.pathname.startsWith(PAGE_MOUNT)) {
      escapes.push(`${raw} resolves to ${url.pathname}, outside ${PAGE_MOUNT}`);
      throw new Error(`the page reached for ${raw}, which is outside the folder it is served from`);
    }
    const bytes = served(decodeURIComponent(url.pathname.slice(PAGE_MOUNT.length)));
    if (bytes === null) return new Response('not found', { status: 404 });
    return new Response(bytes as BodyInit, { status: 200 });
  };

  const stored = options.storage ?? new Map<string, string>();
  define('window', globalThis);
  define('document', doc);
  define('navigator', { getGamepads: () => pads, languages: options.languages ?? ['en-US'], maxTouchPoints: options.coarse ? 5 : 0 });
  define('location', { search: options.query ?? '', href: pageUrl.href });
  define('performance', { now: () => clock });
  define('fetch', fakeFetch);
  define('matchMedia', (query: string) => ({ matches: /pointer:\s*coarse/.test(query) ? options.coarse === true : false }));
  define('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => { stored.set(k, v); }, removeItem: (k: string) => { stored.delete(k); } });
  define('innerWidth', state.width);
  define('innerHeight', state.height);
  define('devicePixelRatio', options.pixelRatio ?? 1);
  define('HTMLCanvasElement', FakeCanvas);
  define('HTMLInputElement', class {});
  define('HTMLTextAreaElement', class {});
  define('ImageData', class { data: Uint8ClampedArray; width: number; height: number; constructor(data: Uint8ClampedArray, width: number, height: number) { this.data = data; this.width = width; this.height = height; } });
  define('createImageBitmap', async (blob: Blob) => ({ pixels: decodePng(Buffer.from(await blob.arrayBuffer())) }));
  define('OffscreenCanvas', class {
    pixels: Pixels | null = null;
    getContext() {
      return { drawImage: (bitmap: { pixels: Pixels }) => { this.pixels = bitmap.pixels; }, getImageData: () => this.pixels };
    }
  });
  define('requestAnimationFrame', (f: (now: number) => void) => frames.push(f));
  const windowHub = hub(windowListeners);
  define('addEventListener', windowHub.addEventListener);
  define('removeEventListener', windowHub.removeEventListener);

  const page: PlayerPage = {
    canvas, stage, pad, start, credits, failure, newGame, live, root, storage: stored, fetched, escapes, frames,
    liveLines: () => live.children.map(c => (typeof c === 'string' ? c : c.textContent)),
    setPads(next) { pads = next; },
    setUnderFinger(element) { under = element; },
    window: (type, extra = {}) => fire(windowListeners, type, extra),
    run(count, ms = 1000 / 60) {
      for (let i = 0; i < count; i++) {
        clock += ms;
        for (const f of frames.splice(0)) f(clock);
      }
    },
    key: (type, code, extra = {}) => fire(windowListeners, type, { code, ...extra }),
    document: (type, extra = {}) => fire(documentListeners, type, extra),
    setHidden(hidden) { documentState.hidden = hidden; fire(documentListeners, 'visibilitychange', {}); },
    resize(width, height, pixelRatio) {
      state.width = width;
      state.height = height;
      define('innerWidth', width);
      define('innerHeight', height);
      if (pixelRatio !== undefined) define('devicePixelRatio', pixelRatio);
      sizeStage();
    },
    async ready() {
      for (let i = 0; i < 5000 && canvas.drawn.length === 0 && failure.textContent === ''; i++) await new Promise(r => setTimeout(r, 1));
    },
  };

  try {
    if ('module' in options.entry) {
      const file = pathToFileURL(options.entry.module);
      await import(`${file.href}?run=${++runs}`); // a fresh evaluation of the entry each time, so each boot is its own
    } else runInThisContext(options.entry.script);
    await page.ready();
    return await body(page);
  } finally {
    for (const [k, d] of saved) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete g[k];
    }
  }
}
