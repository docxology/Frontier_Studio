// A page's service worker run in Node, against stand-ins for what a browser gives it: the Cache API, a network that can be turned off
// and a registration with a scope. It is not a browser; it shows what the worker's own code keeps, serves and deletes, which is what
// tests/site-offline.test.ts asks. Everything it needs is handed in, and nothing outside the sandbox it runs in can be reached.

import { runInNewContext } from 'node:vm';

/** One cache: responses by absolute address, kept as bytes so each match is a new response. */
export class StandInCache {
  readonly entries = new Map<string, { bytes: Uint8Array; type: string }>();
  private readonly network: (url: string) => Promise<{ bytes: Uint8Array; type: string } | null>;
  constructor(network: (url: string) => Promise<{ bytes: Uint8Array; type: string } | null>) {
    this.network = network;
  }

  /** Fetches every request and keeps all the responses, or keeps none and rejects, as the real one does. */
  async addAll(requests: readonly Request[]): Promise<void> {
    const got: [string, { bytes: Uint8Array; type: string }][] = [];
    for (const request of requests) {
      const response = await this.network(request.url);
      if (response === null) throw new Error(`addAll: ${request.url} did not arrive`);
      got.push([request.url, response]);
    }
    for (const [url, response] of got) this.entries.set(url, response);
  }

  async match(request: Request, options: { ignoreSearch?: boolean } = {}): Promise<Response | undefined> {
    const strip = (u: string): string => (options.ignoreSearch ? u.split('?')[0]! : u);
    const wanted = strip(request.url);
    for (const [url, hit] of this.entries) if (strip(url) === wanted) return new Response(hit.bytes as BodyInit, { status: 200, headers: { 'content-type': hit.type } });
    return undefined;
  }
}

/** All the caches of an origin; the same object is handed to each version of a worker, as a browser keeps them between versions. */
export class StandInCaches {
  readonly stores = new Map<string, StandInCache>();
  readonly network: (url: string) => Promise<{ bytes: Uint8Array; type: string } | null>;
  constructor(network: (url: string) => Promise<{ bytes: Uint8Array; type: string } | null>) {
    this.network = network;
  }
  async open(name: string): Promise<StandInCache> {
    let store = this.stores.get(name);
    if (!store) this.stores.set(name, (store = new StandInCache(this.network)));
    return store;
  }
  async keys(): Promise<string[]> {
    return [...this.stores.keys()];
  }
  async delete(name: string): Promise<boolean> {
    return this.stores.delete(name);
  }
}

export interface Network {
  /** Whether a request can reach a server at all. */
  online: boolean;
  /** What the server holds, by absolute address; anything else is a 404. */
  readonly files: Map<string, { bytes: Uint8Array; type: string }>;
  /** Every address asked of the network, in order. */
  readonly asked: string[];
}

export const newNetwork = (): Network => ({ online: true, files: new Map(), asked: [] });

const reach = (net: Network) => async (url: string): Promise<{ bytes: Uint8Array; type: string } | null> => {
  net.asked.push(url);
  if (!net.online) throw new Error(`offline: ${url} cannot be reached`);
  return net.files.get(url.split('?')[0]!) ?? null;
};

export interface Worker {
  /** Fire `install` and wait for what the worker asked to wait for; rejects when it does. */
  install(): Promise<void>;
  activate(): Promise<void>;
  /** A request as the page makes it. `handled` is false when the worker did not answer it (the browser then asks the network itself). */
  request(url: string, method?: string): Promise<{ handled: boolean; status?: number; bytes?: Uint8Array }>;
  readonly skipped: () => boolean;
  readonly claimed: () => boolean;
}

/** Runs the worker `source` with the registration scope `scope`, using `caches` (shared between versions) and `net`. */
export function runWorker(source: string, scope: string, caches: StandInCaches, net: Network): Worker {
  const listeners = new Map<string, ((event: any) => void)[]>();
  let skipped = false;
  let claimed = false;
  const self = {
    registration: { scope },
    location: new URL(scope),
    clients: { claim: async () => { claimed = true; } },
    skipWaiting: async () => { skipped = true; },
    addEventListener: (type: string, fn: (event: any) => void) => { listeners.set(type, [...(listeners.get(type) ?? []), fn]); },
  };
  const fetchLike = async (input: Request | string): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.url;
    const hit = await reach(net)(url);
    return hit === null ? new Response('not found', { status: 404 }) : new Response(hit.bytes as BodyInit, { status: 200, headers: { 'content-type': hit.type } });
  };
  runInNewContext(source, { self, caches, fetch: fetchLike, Request, Response, URL, Promise, console, Error, Set, Map, Array });
  const dispatch = async (type: string, event: Record<string, unknown>): Promise<void> => {
    const waits: Promise<unknown>[] = [];
    for (const fn of listeners.get(type) ?? []) fn({ ...event, waitUntil: (p: Promise<unknown>) => void waits.push(p) });
    await Promise.all(waits);
  };
  return {
    install: () => dispatch('install', {}),
    activate: () => dispatch('activate', {}),
    async request(url, method = 'GET') {
      let answer = null as Promise<Response> | null;
      for (const fn of listeners.get('fetch') ?? []) fn({ request: new Request(url, { method }), respondWith: (p: Promise<Response>) => void (answer = p) });
      if (answer === null) return { handled: false };
      const response = await answer;
      return { handled: true, status: response.status, bytes: new Uint8Array(await response.arrayBuffer()) };
    },
    skipped: () => skipped,
    claimed: () => claimed,
  };
}

/** The caches of an origin with the network behind them, as a browser holds them. */
export const newOrigin = (net: Network): StandInCaches => new StandInCaches(reach(net));
