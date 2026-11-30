// Asking the studio's local server (tools/studio-api.mjs) from a page: one `fetch`, one way to read its answers, one sentence
// for a studio that has no such server behind it (the static copy of the site, or a page opened from a file). Headless: the page
// passes in `fetch`, so Node tests wire it to the real routes. The Export workshop and the new-game wizard both use it.

/** The part of `fetch` this needs, so a test can stand in for it. */
export type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; text(): Promise<string> }>;

/** The sentence for a studio that has no local server behind it. */
export const NO_SERVER = 'This copy of the studio has no local server behind it, so it cannot write files. Start the studio with node tools/frontier.mjs studio <game> (or npm run dev) and open the address it prints; or use the command line (docs/CLI.md).';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Ask a route (a GET, or a POST of `body` as JSON) and read its answer, an object with `ok: true`. Failures are thrown as one
 * sentence per line: the server's own sentences when it sent some (a refused game, a project that does not validate), and
 * `NO_SERVER` when what answered was not the studio's server.
 */
export async function callStudio(fetchFn: Fetch, path: string, body?: unknown): Promise<Record<string, unknown>> {
  let response;
  try {
    response = await fetchFn(path, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch (error) {
    throw new Error(`The studio's local server could not be reached (${error instanceof Error ? error.message : String(error)}). ${NO_SERVER}`);
  }
  const text = await response.text();
  let answer: unknown;
  try {
    answer = JSON.parse(text);
  } catch {
    throw new Error(NO_SERVER);
  }
  if (!isObject(answer) || typeof answer.ok !== 'boolean') throw new Error(NO_SERVER);
  if (!answer.ok || !response.ok) {
    const problems = Array.isArray(answer.problems) ? answer.problems.filter((p): p is string => typeof p === 'string') : [];
    throw new Error(problems.length > 0 ? problems.join('\n') : `The studio's local server refused the request (HTTP ${response.status}).`);
  }
  return answer;
}
