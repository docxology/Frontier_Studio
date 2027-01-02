// The command line for agents, run as a child process against the starter game.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { decodePng } from '../tools/png.mjs';
import { gamesIndex } from '../tools/games.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { exportGame } from '../tools/export.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { playerHandler, studioHandler } from '../tools/serve.mjs';
import { projectDir, skeletonDir } from './support/project.ts';

const TOOL = fileURLToPath(new URL('../tools/frontier.mjs', import.meta.url));
const STARTER = projectDir();
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'frontier-cli-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

function runIn(cwd: string, ...args: string[]): Promise<{ code: number | null; out: string; err: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [TOOL, ...args], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, out, err }));
  });
}

function run(...args: string[]): Promise<{ code: number | null; out: string; err: string }> {
  return runIn(process.cwd(), ...args);
}
const json = async (...args: string[]) => {
  const r = await run(...args, '--json');
  return { code: r.code, body: JSON.parse(r.out) as Record<string, any>, err: r.err };
};

describe('frontier CLI', { concurrency: true }, () => {
describe('frontier validate', { concurrency: true }, () => {
  it('passes the starter and prints one JSON object', async () => {
    const r = (await json('validate', STARTER));
    assert.equal(r.code, 0);
    assert.equal(r.body.ok, true);
    assert.equal(r.body.project, 'starter');
    const typeStrippingWarning = /^\(node:\d+\) ExperimentalWarning: Type Stripping is an experimental feature and might change at any time\r?\n\(Use `node --trace-warnings \.\.\.` to show where the warning was created\)\r?\n/;
    assert.equal(r.err.replace(typeStrippingWarning, ''), '');
  });

  it('lists every problem of a broken project and exits non-zero', async () => {
    const dir = join(scratch, 'broken');
    cpSync(STARTER, dir, { recursive: true });
    const file = join(dir, 'project.json');
    const project = JSON.parse(readFileSync(file, 'utf8'));
    project.name = 42;
    project.species[0].moves = ['no-such-move'];
    project.world.maps = [...project.world.maps, 'missing'];
    writeFileSync(file, JSON.stringify(project));
    const r = (await json('validate', dir));
    assert.equal(r.code, 1);
    assert.equal(r.body.ok, false);
    const problems = r.body.problems as { path: string; message: string }[];
    assert.ok(problems.length >= 3, JSON.stringify(problems));
    assert.ok(problems.every(p => typeof p.path === 'string' && p.message));
    assert.ok(problems.some(p => p.path === 'maps/missing.json'));
    assert.ok(problems.some(p => p.path.startsWith('name')));
  });

  it('fails on a folder with no project and on unknown commands and options', async () => {
    assert.equal((await json('validate', join(scratch, 'nothing'))).code, 1);
    assert.equal((await json('frobnicate')).code, 1);
    assert.equal((await json('validate', STARTER, '--bogus', '1')).code, 1);
    assert.equal((await run('validate', join(scratch, 'nothing'))).code, 1);
  });
});

describe('frontier render', { concurrency: true }, () => {
  it('writes a PNG of the right size', async () => {
    const out = join(scratch, 'sized.png');
    const r = (await json('render', STARTER, '--view', 'firstperson', '--size', '64x40', '--explore', '0.5', '--out', out));
    assert.equal(r.code, 0);
    assert.deepEqual([r.body.width, r.body.height], [64, 40]);
    const frame = decodePng(readFileSync(out));
    assert.deepEqual([frame.width, frame.height], [64, 40]);
  });

  it('matches the golden frame of the equivalent scene, byte for byte', async () => {
    const cases = [
      ['topdown', 'e030', 'west', '0.3', '10.5', '0'],
      ['firstperson', 'e100', 'middle', '1', '30.5', String(Math.PI / 2)],
      ['chase', 'e100', 'middle', '1', '30.5', String(Math.PI / 2)],
      ['chase', 'e050', 'east', '0.5', '49.5', String(Math.PI)],
    ] as const;
    await Promise.all(cases.map(async ([view, tag, place, level, x, angle], idx) => {
      const out = join(scratch, `${view}-${idx}.png`);
      const r = await json('render', STARTER, '--view', view, '--x', x, '--y', '18.5', '--angle', angle, '--explore', level, '--time', '12.5', '--out', out);
      assert.equal(r.code, 0);
      const golden = readFileSync(new URL(`./golden/${view}-${tag}-${place}.png`, import.meta.url));
      assert.ok(readFileSync(out).equals(golden), `${view}-${tag}-${place} differs from its golden frame`);
    }));
  });

  it('shows more with more exploration, and sight explores by idling', async () => {
    const bytes = async (explore: string) => {
      const out = join(scratch, `e-${explore}.png`);
      assert.equal((await json('render', STARTER, '--view', 'topdown', '--explore', explore, '--steps', '120', '--out', out)).code, 0);
      return readFileSync(out);
    };
    assert.ok(!(await bytes('0')).equals((await bytes('1'))));
    assert.ok(!(await bytes('0')).equals((await bytes('sight'))));
  });

  it('draws another map with --map, from its spawn tile or from --x and --y', async () => {
    const draw = async (...args: string[]) => {
      const out = join(scratch, `map-${args.join('-')}.png`);
      const r = (await json('render', STARTER, '--view', 'topdown', '--explore', '1', ...args, '--out', out));
      assert.equal(r.code, 0, JSON.stringify(r.body));
      return { body: r.body, bytes: readFileSync(out) };
    };
    const start = (await draw());
    const hut = (await draw('--map', 'hut'));
    const reed = (await draw('--map', 'reedway', '--x', '4.5', '--y', '5.5'));
    assert.equal(start.body.map, 'meadow');
    assert.equal(hut.body.map, 'hut');
    assert.deepEqual([hut.body.player.x, hut.body.player.y], [7.5, 9.5], 'the player is where the door into the hut arrives, not at a corner');
    assert.deepEqual([reed.body.map, reed.body.player.x, reed.body.player.y], ['reedway', 4.5, 5.5]);
    assert.ok(!hut.bytes.equals(start.bytes) && !reed.bytes.equals(hut.bytes), 'each map draws differently');
    const bad = (await json('render', STARTER, '--view', 'topdown', '--map', 'nowhere', '--out', join(scratch, 'bad.png')));
    assert.equal(bad.code, 1);
    assert.match(JSON.stringify(bad.body), /not a map of this game; the maps are meadow, hut, reedway/);
    const off = (await json('render', STARTER, '--view', 'topdown', '--map', 'hut', '--x', '40', '--out', join(scratch, 'bad.png')));
    assert.equal(off.code, 1);
    assert.match(JSON.stringify(off.body), /outside the map 'hut', which is 16 by 16/);
  });

  it('rejects bad arguments', async () => {
    const out = join(scratch, 'x.png');
    assert.equal((await json('render', STARTER, '--view', 'sideways', '--out', out)).code, 1);
    assert.equal((await json('render', STARTER, '--view', 'topdown')).code, 1);
    assert.equal((await json('render', STARTER, '--view', 'topdown', '--explore', '2', '--out', out)).code, 1);
    assert.equal((await json('render', STARTER, '--view', 'topdown', '--size', '10', '--out', out)).code, 1);
  });
});

describe('frontier play', { concurrency: true }, () => {
  it('replays the committed recording and reports the matching digest', async () => {
    const recording = JSON.parse(readFileSync(join(STARTER, 'recordings', 'walk.json'), 'utf8'));
    const r = (await json('play', STARTER, join(STARTER, 'recordings', 'walk.json')));
    assert.equal(r.code, 0);
    assert.equal(r.body.matches, true);
    assert.equal(r.body.digest, recording.digest);
    assert.ok(Array.isArray(r.body.checkpoints) && r.body.checkpoints.length > 0);
  });

  it('exits non-zero when the stored digest is wrong', async () => {
    const file = join(scratch, 'bad.json');
    const recording = JSON.parse(readFileSync(join(STARTER, 'recordings', 'walk.json'), 'utf8'));
    writeFileSync(file, JSON.stringify({ ...recording, digest: '0000000000000000' }));
    const r = (await json('play', STARTER, file));
    assert.equal(r.code, 1);
    assert.equal(r.body.matches, false);
    assert.equal(r.body.problems.length, 1);
  });
});

describe('frontier info', { concurrency: true }, () => {
  it('describes the starter', async () => {
    const r = (await json('info', STARTER));
    assert.equal(r.code, 0);
    assert.equal(r.body.name, 'Starter Frontier');
    assert.deepEqual(r.body.maps, [
      { name: 'meadow', width: 60, height: 36 }, { name: 'hut', width: 16, height: 16 }, { name: 'reedway', width: 56, height: 34 },
      { name: 'lanternford', width: 40, height: 28 }, { name: 'cinderstair', width: 52, height: 26 }, { name: 'glasswell', width: 24, height: 18 },
    ]);
    assert.deepEqual(r.body.regions.map((x: { hue: number }) => x.hue), [128, 208, 24, 36, 168, 300, 52, 350, 262]);
    assert.equal(r.body.species, 12);
    assert.equal(r.body.moves, 12);
  });
});

describe('a game is named by id or by folder', { concurrency: true }, () => {
  it('resolves an id to games/<id> and a folder to itself, and says which games exist when neither fits', async () => {
    assert.equal((await json('validate', 'starter')).body.project, 'starter');
    assert.equal((await json('validate', STARTER)).body.project, 'starter');
    const none = (await json('validate', 'no-such-game'));
    assert.equal(none.code, 1);
    assert.match(none.body.problems[0].message, /not a game folder or a game id\. The games are: .*starter/);
    const missing = (await json('validate'));
    assert.equal(missing.code, 1);
    assert.match(missing.body.problems[0].message, /a game is needed/);
  });

  it('opens the recordings of a game by name', async () => {
    assert.equal((await json('play', 'starter', 'walk')).body.matches, true);
    assert.equal((await json('play', 'starter', 'walk.json')).body.matches, true);
    const bad = (await json('play', 'starter', 'no-such-recording'));
    assert.equal(bad.code, 1);
    assert.match(bad.body.problems[0].message, /has no recordings\/no-such-recording\.json \(it has /);
    assert.match((await json('play', 'starter')).body.problems[0].message, /a recording is needed: .*walk\.json/);
  });
});

describe('frontier warnings, list and build', { concurrency: true }, () => {
  it('lists the studio warnings of a game (none for the starter)', async () => {
    const r = (await json('warnings', 'starter'));
    assert.equal(r.code, 0);
    assert.deepEqual(r.body.warnings, []);
    assert.equal((await run('warnings', 'starter')).out.trim(), 'no warnings');
  });

  it('lists every game with one line of status', async () => {
    const r = (await json('list'));
    assert.equal(r.code, 0);
    const starter = (r.body.games as { id: string; name: string; ok: boolean; recordings: number; readme: boolean }[]).find(g => g.id === 'starter')!;
    assert.deepEqual([starter.name, starter.ok, starter.recordings, starter.readme], ['Starter Frontier', true, 4, true]);
    assert.match((await run('list')).out, /^starter +Starter Frontier: valid, 6 maps, 12 species, 4 recordings$/m);
  });

  it('runs the build of a game that has one (checking only, here), and says plainly when a game has none', async () => {
    const r = (await json('build', 'starter', '--check')); // --check writes nothing, so the fixture is never touched
    assert.equal(r.code, 0);
    assert.match(r.body.output.join('\n'), /the starter matches a fresh build/);
    const dir = join(scratch, 'no-build');
    cpSync(STARTER, dir, { recursive: true });
    rmSync(join(dir, 'build'), { recursive: true });
    assert.match((await json('build', dir)).body.problems[0].message, /has no build\/build\.mjs/);
  });
});

describe('frontier test', { concurrency: true }, () => {
  it('runs every check on the starter: project, strings, art, every recording, the playthrough and the declared build checks', async () => {
    const r = (await json('test', 'starter'));
    assert.equal(r.code, 0, JSON.stringify(r.body.problems));
    const names = (r.body.checks as { name: string; ok: boolean }[]).map(c => c.name);
    assert.ok((r.body.checks as { ok: boolean }[]).every(c => c.ok));
    for (const part of ['project:', 'strings:', 'art:', 'recordings/walk.json', 'recordings/playthrough.json', 'recordings/playthrough-firstperson.json', 'playthrough:', 'declared: build:', 'declared: art:']) {
      assert.ok(names.some(n => n.includes(part)), `no check mentions ${part}`);
    }
    // The plain-text summary line is the same code for every game; a skeleton with nothing to replay says it in a fraction of the starter's replays.
    assert.match((await run('test', skeletonDir('blank'))).out, /^blank: \d+ checks, all ok$/m);
  });

  it('fails, naming the recording, when a stored digest is wrong, and names every broken part', async () => {
    const dir = join(scratch, 'tampered');
    cpSync(STARTER, dir, { recursive: true });
    const file = join(dir, 'recordings', 'walk.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), digest: '0000000000000000' }));
    const r = (await json('test', dir));
    assert.equal(r.code, 1);
    // The copy's declared checks run the copy's build, which reaches the studio by a relative path that a folder outside the repository lacks.
    const failed = (r.body.checks as { name: string; ok: boolean }[]).filter(c => !c.ok && !c.name.startsWith('declared:')).map(c => c.name);
    assert.equal(failed.length, 1, failed.join('\n'));
    assert.ok(failed[0]!.includes('recordings/walk.json'), failed.join('\n'));
    assert.match(r.body.problems[0].message, /differs from the stored 0000000000000000/);
  });

  it('fails the project, and replays nothing, when a string table is missing', async () => {
    const dir = join(scratch, 'no-strings');
    cpSync(STARTER, dir, { recursive: true });
    rmSync(join(dir, 'strings', 'es.json'));
    const r = (await json('test', dir));
    assert.equal(r.code, 1);
    const checks = r.body.checks as { name: string; ok: boolean; problems: string[] }[];
    assert.ok(checks.find(c => c.name.startsWith('project:'))!.problems.some(p => p.includes('strings/es.json')));
    assert.ok(checks.filter(c => c.name.startsWith('recording:')).every(c => !c.ok && /does not boot/.test(c.problems[0]!)));
  });

  it('runs the checks a folder declares, and a failing one fails the game', async () => {
    const dir = join(scratch, 'declared');
    cpSync(skeletonDir('blank'), dir, { recursive: true });
    writeFileSync(join(dir, 'checks.mjs'), "export const checks = [{ name: 'always fine', run: () => [] }, { name: 'never fine', run: async () => ['a sentence about it'] }];\n");
    const r = (await json('test', dir));
    assert.equal(r.code, 1);
    const never = (r.body.checks as { name: string; ok: boolean; problems: string[] }[]).find(c => c.name === 'declared: never fine')!;
    assert.deepEqual([never.ok, never.problems], [false, ['a sentence about it']]);
    assert.equal((r.body.checks as { name: string; ok: boolean }[]).find(c => c.name === 'declared: always fine')!.ok, true);
    assert.ok((r.body.checks as { name: string }[]).some(c => c.name.startsWith('recordings: none')), 'a game with no recording says so');
  });
});

describe('frontier playthrough', { concurrency: true }, () => {
  it('plays the starter again and finds every stored recording byte for byte the same', async () => {
    const r = (await json('playthrough', 'starter', '--check'));
    assert.equal(r.code, 0, JSON.stringify(r.body.problems));
    assert.deepEqual((r.body.recordings as { view: string; matches: boolean }[]).map(x => [x.view, x.matches]), [['topdown', true], ['chase', true], ['firstperson', true]]);
    const one = (await json('playthrough', 'starter', '--check', '--view', 'firstperson'));
    assert.equal((one.body.recordings as unknown[]).length, 1);
  });

  it('writes a recording into the game folder, and refuses a game with no plan or a view it does not list', async () => {
    const dir = join(scratch, 'played');
    cpSync(STARTER, dir, { recursive: true });
    const file = join(dir, 'recordings', 'playthrough-firstperson.json');
    const stored = readFileSync(file, 'utf8');
    writeFileSync(file, '{}\n');
    const r = (await json('playthrough', dir, '--view', 'firstperson'));
    assert.equal(r.code, 0, JSON.stringify(r.body));
    assert.equal(readFileSync(file, 'utf8'), stored, 'regenerated byte for byte');
    assert.match((await json('playthrough', skeletonDir('blank'))).body.problems[0].message, /has no playthrough\.mjs/);
    assert.match((await json('playthrough', dir, '--view', 'sideways')).body.problems[0].message, /topdown, chase or firstperson/);
  });
});

describe('frontier playthrough in a game with no recordings folder', { concurrency: true }, () => {
  it('creates recordings/ on the first write, and the test then finds the recording identical', async () => {
    const dir = join(scratch, 'fresh-plan');
    cpSync(STARTER, dir, { recursive: true });
    rmSync(join(dir, 'recordings'), { recursive: true });
    const r = (await json('playthrough', dir, '--view', 'firstperson'));
    assert.equal(r.code, 0, JSON.stringify(r.body));
    assert.equal(readFileSync(join(dir, 'recordings', 'playthrough-firstperson.json'), 'utf8'), readFileSync(join(STARTER, 'recordings', 'playthrough-firstperson.json'), 'utf8'));
    assert.equal((await json('playthrough', dir, '--check', '--view', 'firstperson')).code, 0);
  });
});

describe('frontier new and fork', { concurrency: true }, () => {
  it('makes a game from a skeleton, and forks one with a new id, into --out', async () => {
    const out = join(scratch, 'made');
    const made = (await json('new', 'blank', 'fresh', '--name', 'Fresh', '--out', out));
    assert.equal(made.code, 0, JSON.stringify(made.body));
    assert.equal(JSON.parse(readFileSync(join(out, 'fresh', 'project.json'), 'utf8')).name, 'Fresh');
    const forked = (await json('new', '--from', 'starter', 'forked', '--out', out));
    assert.equal(forked.code, 0, JSON.stringify(forked.body));
    const fork2 = (await json('fork', 'starter', 'forked-two', '--name', 'Forked Two', '--out', out));
    assert.equal(fork2.code, 0, JSON.stringify(fork2.body));
    assert.equal(JSON.parse(readFileSync(join(out, 'forked-two', 'project.json'), 'utf8')).id, 'forked-two');
    assert.equal((await json('validate', join(out, 'forked'))).code, 0);
    assert.equal((await json('test', join(out, 'forked'))).code, 0, 'a fork passes its own tests');
    assert.equal((await json('new', 'blank', 'fresh', '--out', out)).code, 1, 'an existing folder is never overwritten');
    assert.equal((await json('new', 'nope', 'x', '--out', out)).code, 1);
    assert.match((await json('new', 'blank')).body.problems[0].message, /usage: new <template> <id>/);
  });

  it('refuses another option as the value of --out and creates no files', async () => {
    const cwd = mkdtempSync(join(scratch, 'new-missing-value-'));
    const r = await runIn(cwd, 'new', 'blank', 'fresh', '--out', '--json');
    assert.equal(r.code, 1, r.out);
    assert.equal(JSON.parse(r.out).problems[0].message, '--out needs a value');
    assert.equal(existsSync(join(cwd, '--json')), false);
    assert.deepEqual(readdirSync(cwd), []);
  });
});

describe('frontier export and package', { concurrency: true }, () => {
  it('exports a game by id and packages it, and refuses to export a game with a missing record', async () => {
    const out = join(scratch, 'exported');
    const r = (await json('export', 'starter', out));
    assert.equal(r.code, 0, JSON.stringify(r.body));
    assert.ok(existsSync(join(out, 'index.html')) && existsSync(join(out, 'CREDITS.md')));
    const packed = join(scratch, 'packed');
    const p = (await json('package', 'starter', packed));
    assert.equal(p.code, 0, JSON.stringify(p.body));
    assert.ok(existsSync(join(packed, 'game.html')));
    const dir = join(scratch, 'unrecorded');
    cpSync(STARTER, dir, { recursive: true });
    writeFileSync(join(dir, 'art', 'PROVENANCE.json'), JSON.stringify({ files: {} }));
    const bad = (await json('export', dir, join(scratch, 'never')));
    assert.equal(bad.code, 1);
    assert.match(bad.body.problems[0].message, /frontier-tiles\.png is not listed/);
    assert.equal(existsSync(join(scratch, 'never')), false);
  });
});

/** Asks a request handler for a path without a socket: a stand-in request and response, so the test needs no open port. */
async function ask(handler: (req: unknown, res: unknown) => Promise<void>, path: string, headers: Record<string, string> = {}): Promise<{ status: number; type: string | undefined; body: string }> {
  let out = { status: 0, type: undefined as string | undefined, body: '' };
  const res = {
    writeHead(status: number, headers: Record<string, string>) {
      out = { ...out, status, type: headers['content-type'] };
    },
    end(body: string | Uint8Array) {
      out = { ...out, body: Buffer.from(body).toString('utf8') };
    },
  };
  await handler({ url: path, headers }, res);
  return out;
}

describe('frontier serve and studio', { concurrency: true }, () => {
  // The two commands start a server on 127.0.0.1:<port> and keep running, which a sandbox that forbids listening
  // refuses. So what they serve is tested through the request handlers of tools/serve.mjs, asked here directly,
  // and the commands themselves up to the point where they would listen.
  it('serve and studio name an unknown game plainly, before any port is opened', async () => {
    for (const command of ['serve', 'studio']) {
      const r = (await json(command, 'no-such-game'));
      assert.equal(r.code, 1);
      assert.match(r.body.problems[0].message, /not a game folder or a game id/);
      assert.equal((await json(command)).code, 1);
    }
  });

  it('the studio answers the index of games from the folders, strips types and keeps to the repository', async () => {
    const studio = studioHandler();
    const index = await ask(studio, '/games/index.json');
    assert.equal(index.status, 200);
    assert.match(index.type!, /application\/json/);
    // The studio's picker lists every game that is there, an incubated one included; the static build lists the tracked games (games.test.ts).
    assert.deepEqual(JSON.parse(index.body), gamesIndex(undefined, { incubated: true }));
    assert.equal((await ask(studio, '/games/starter/project.json')).status, 200);
    const main = await ask(studio, '/src/app/main.ts');
    assert.equal(main.status, 200);
    assert.match(main.type!, /javascript/);
    assert.ok(!/: Promise<void>/.test(main.body), 'types are stripped on the way out');
    assert.equal((await ask(studio, '/games/no-such/project.json')).status, 404);
    assert.equal((await ask(studio, '/..%2f..%2fetc%2fpasswd')).status, 403);
    assert.match((await ask(studio, '/')).body, /id="game-picker"/);
  });

  it('the studio answers 404 for the names every object inherits', async () => {
    const studio = studioHandler();
    for (const path of ['/constructor', '/toString', '/hasOwnProperty', '/__proto__']) assert.equal((await ask(studio, path)).status, 404, path);
  });

  it('serves a static file only to a loopback Host, and never .git/ or node_modules/', async () => {
    const studio = studioHandler();
    assert.equal((await ask(studio, '/package.json')).status, 200, 'a test request with no Host at all');
    for (const host of ['127.0.0.1:5173', 'localhost:5173', '[::1]:5173']) assert.equal((await ask(studio, '/package.json', { host })).status, 200, host);
    for (const host of ['evil.example', 'evil.example:5173', '192.168.1.5:5173']) assert.equal((await ask(studio, '/package.json', { host })).status, 403, host);
    assert.equal((await ask(studio, '/package.json', { host: '127.0.0.1:5173', origin: 'https://evil.example' })).status, 403);
    for (const path of ['/.git/config', '/.git/HEAD', '/node_modules/pako/package.json', '/games/starter/.git/config']) assert.equal((await ask(studio, path, { host: '127.0.0.1:5173' })).status, 403, path);
    const out = join(scratch, 'served-host');
    exportGame(STARTER, out);
    const player = playerHandler(out);
    assert.equal((await ask(player, '/', { host: '127.0.0.1:5174' })).status, 200);
    assert.equal((await ask(player, '/', { host: 'evil.example' })).status, 403);
  });

  it('the studio command refuses a folder outside games/, before any port is opened', async () => {
    const r = (await json('studio', skeletonDir('blank')));
    assert.equal(r.code, 1);
    assert.match(r.body.problems[0].message, /only the games under games\//);
  });

  it('the player serves the files of an export and nothing of the studio', async () => {
    const out = join(scratch, 'served');
    exportGame(STARTER, out);
    const player = playerHandler(out);
    const page = await ask(player, '/');
    assert.equal(page.status, 200);
    assert.match(page.body, /src\/player\/main\.js/);
    assert.equal(JSON.parse((await ask(player, '/project.json')).body).id, 'starter');
    assert.equal((await ask(player, '/src/studio/shell.js')).status, 404, 'nothing of the studio is exported');
    assert.equal((await ask(player, '/games/index.json')).status, 404, 'the index of games is the studio\'s');
    assert.equal((await ask(player, '/..%2fpackage.json')).status, 403);
  });
});

});
