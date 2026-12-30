// The manuscripts' machinery (tools/manuscripts/): every token holds the value its source gives, the
// check passes on the two manuscripts and fails on a fixture that breaks each of its rules, the
// figures come out the same bytes twice, hydration leaves no token behind, and the build script
// parses and describes itself. The render itself needs LaTeX and the docxology/template checkout, so
// it is run by `python3 tools/manuscripts/build.py`, not here.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import ts from 'typescript';
// @ts-expect-error plain JavaScript tool module without declarations
import { BUDGET_MS, FAIL_FACTOR } from '../tools/bench.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { MANUSCRIPTS, bibKeys, configProblems, directoryProblems, franchiseProblems, hydrate, manuscriptProblems, names, patternDigest, phrases, projectDir, recordFile, sectionFiles, sourceDigest, sourceDir, table, tokens, wouldRelabel } from '../tools/manuscripts/facts.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { FIGURES, GAMES, countWord } from '../tools/manuscripts/figure-files.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { SPECIES, creature } from '../tools/manuscripts/art-handbook-chapters-cast.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { threeGames } from '../tools/manuscripts/art-handbook-chapters-plates.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { drawPlate3 } from '../tools/manuscripts/art-architecture-plate3.mjs';
import { gameIds } from '../tools/games.mjs';
// @ts-expect-error plain JavaScript tool module without declarations
import { drawFigures, figureDigests, writeFigures } from '../tools/manuscripts/figures.mjs';
import { decodePng } from '../tools/png.mjs';
import { DEFAULT_TUNING, REVEAL_STAGES, stageOf } from '../src/reveal/reveal.ts';
import { TILE_PX } from '../src/render/topdown.ts';
import { MAX_LEVEL, MAX_KNOWN_MOVES } from '../src/rules/creature.ts';
import { PARTY_SIZE, STORAGE_SIZE } from '../src/rules/party.ts';
import { WORKSHOPS } from '../src/studio/workshops.ts';
import { EXTRA_CHASE, FIXTURE_SCENES, VIEWS, scenes } from './golden/scenes.ts';
import { HINTS } from '../src/ui/notices.ts';
import { bootFromDisk } from './support/project.ts';

const ROOT = new URL('../', import.meta.url).pathname;
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const temp = (): string => mkdtempSync(join(tmpdir(), 'frontier-manuscripts-'));

/** Every .ts file under a folder, counted by walking it here and not by the tool's own helper. */
function countTs(dir: string): number {
  let n = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) n += countTs(join(dir, entry.name));
    else if (entry.name.endsWith('.ts')) n++;
  }
  return n;
}

const T: Record<string, string> = tokens();

test('the token map is a sorted map of non-empty strings with UPPER_SNAKE names', () => {
  const keys = Object.keys(T);
  assert.ok(keys.length > 50);
  assert.deepEqual(keys, [...keys].sort());
  for (const [k, v] of Object.entries(T)) {
    assert.match(k, /^[A-Z][A-Z0-9_]*$/);
    assert.equal(typeof v, 'string');
    assert.notEqual(v, '');
  }
  const rows = table().split('\n').slice(2);
  assert.equal(rows.length, keys.length, 'the table lists every token once');
});

test('the tokens equal what their sources give', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(T.VERSION, pkg.manuscriptVersion);
  for (const book of names()) {
    const stamp = JSON.parse(readFileSync(recordFile(book), 'utf8'));
    assert.equal(stamp.name, book);
    assert.equal(stamp.version, T.VERSION);
    const next = `${stamp.version}-next`;
    assert.equal(wouldRelabel(stamp, next, stamp.pdf), true);
    assert.equal(wouldRelabel(stamp, stamp.version, stamp.pdf), false);
    assert.equal(wouldRelabel(stamp, next, 'different bytes'), false);
  }
  assert.equal(T.STAGE_COUNT, String(REVEAL_STAGES.length));
  // Each stage start is where the stage function really changes its answer.
  for (const [token, stage, before] of [['STAGE_SKETCH', 'sketch', 'unseen'], ['STAGE_MONO', 'mono', 'sketch'], ['STAGE_SPECTRUM', 'spectrum', 'mono'], ['STAGE_METALLIC', 'metallic', 'spectrum']] as const) {
    const at = Number(T[token]);
    assert.equal(stageOf(at), stage, `${token} is where ${stage} begins`);
    assert.equal(stageOf(at - 1e-9), before, `${token} is not before ${stage} begins`);
  }
  assert.equal(Number(T.SIGHT_CAP).toFixed(3), (DEFAULT_TUNING.stages.spectrum - DEFAULT_TUNING.sightCapOffset).toFixed(3));
  assert.equal(T.LAYER_COUNT, String(readdirSync(join(ROOT, 'src'), { withFileTypes: true }).filter(d => d.isDirectory()).length), 'one layer per folder of src/');
  assert.equal(T.SRC_FILES, String(countTs(join(ROOT, 'src'))));
  assert.equal(Number(T.HEADLESS_LAYER_COUNT) + Number(T.BROWSER_LAYER_COUNT), Number(T.LAYER_COUNT));
  const perLayer = Object.entries(T).filter(([k]) => k.startsWith('LAYER_FILES_')).reduce((n, [, v]) => n + Number(v), 0);
  assert.equal(perLayer, Number(T.SRC_FILES), 'every file belongs to a layer');
  assert.equal(T.TEST_FILES, String(readdirSync(join(ROOT, 'tests')).filter(f => f.endsWith('.test.ts')).length));
  assert.ok(Number(T.TEST_CASES) >= Number(T.TEST_FILES));
  assert.equal(T.BENCH_BUDGET_MS, String(BUDGET_MS));
  assert.equal(T.BENCH_FAIL_FACTOR, String(FAIL_FACTOR));
  assert.equal(T.GOLDEN_FRAMES, String(scenes().length));
  assert.equal(T.TILE_PIXELS, String(TILE_PX));
  assert.equal(T.PARTY_SIZE, String(PARTY_SIZE));
  assert.equal(T.STORAGE_SIZE, String(STORAGE_SIZE));
  assert.equal(T.MAX_LEVEL, String(MAX_LEVEL));
  assert.equal(T.MAX_KNOWN_MOVES, String(MAX_KNOWN_MOVES));
  assert.equal(T.WORKSHOP_COUNT, String(WORKSHOPS.length));
  assert.equal(T.WORKSHOPS_LIVE, String(WORKSHOPS.filter(w => w.status !== 'planned').length));
  assert.equal(T.STARTER_SPECIES, String(bootFromDisk('starter').project.species.length));
  assert.equal(T.GOLDEN_CHASE_EXTRAS, String(EXTRA_CHASE.length), 'the chase view keeps scenes of its own');
  assert.equal(T.GOLDEN_FIXTURE_WORLDS, String(FIXTURE_SCENES.length));
  assert.equal(T.GOLDEN_FIXTURE_SCENES, String(FIXTURE_SCENES.length * VIEWS.length), 'each fixed world is drawn in every view');
  assert.equal(Number(T.GOLDEN_CHASE_EXTRAS) + Number(T.GOLDEN_FIXTURE_SCENES), Number(T.GOLDEN_EXTRA_SCENES), 'the extras are the chase scenes and the fixed worlds');
  const gateIds = spawnSync(process.execPath, ['tools/check.mjs', '--list'], { cwd: ROOT, encoding: 'utf8' }).stdout.split('\n').filter(l => l.trim() !== '');
  assert.equal(T.GATE_CHECKS, String(gateIds.length), 'the gate prints one line for each check it lists');
  assert.equal(T.HINT_COUNT, String(HINTS.length));
  // The imports, counted by TypeScript's own pre-processor and not by the tokenizer the gate uses (tests/layers.test.ts holds the two together).
  let imports = 0;
  const walkSrc = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walkSrc(join(dir, entry.name));
      else if (entry.name.endsWith('.ts')) imports += ts.preProcessFile(readFileSync(join(dir, entry.name), 'utf8'), true, true).importedFiles.length;
    }
  };
  walkSrc(join(ROOT, 'src'));
  assert.equal(T.IMPORT_STATEMENTS, String(imports));
  const schema = JSON.parse(read('docs/project.schema.json'));
  assert.equal(T.RULE_COUNT, String(Object.keys(schema.properties.rules.properties).length), 'the schema lists each rule a project may tune');
  assert.equal(T.DIFFICULTY_MAX, String(schema.properties.difficulties.maxItems));
  assert.equal(T.GENERATOR_COUNT, String(schema.properties.world.oneOf[1].properties.generator.enum.length), 'the schema names each world generator');
  assert.equal(T.STEP_TYPE_COUNT, String(schema.$defs.step.oneOf.length), 'the schema and the tokens agree on the step kinds');
  assert.equal(Number(T.EFFECTIVENESS_MAX) + Number(T.EFFECTIVENESS_MIN), 2, 'the two directions of a pairing sum to two');
});

test('the check passes on both manuscripts', () => {
  assert.deepEqual(names(), ['architecture', 'handbook']);
  for (const name of names()) assert.deepEqual(manuscriptProblems(name), [], name);
  assert.deepEqual(manuscriptProblems('nothing').length, 1);
});

test('every manuscript is a project the template can render: config, preamble, bibliography, numbered sections', () => {
  for (const name of names()) {
    const dir = sourceDir(name);
    const files = readdirSync(dir);
    for (const f of ['config.yaml', 'preamble.md', 'references.bib', 'README.md', 'AGENTS.md', 'MANUSCRIPT_STATUS.md', '99_references.md']) assert.ok(files.includes(f), `${name}: ${f}`);
    const sections = sectionFiles(dir);
    assert.ok(sections.length >= 3 && sections.at(-1) === '99_references.md', `${name}: sections end with the references`);
    assert.deepEqual(configProblems(name), []);
    assert.match(readFileSync(join(dir, 'config.yaml'), 'utf8'), /name: "Daniel Ari Friedman"/);
    assert.match(readFileSync(join(dir, 'preamble.md'), 'utf8'), /```latex[\s\S]*\\newtheorem\{theorem\}[\s\S]*\\usepackage\{listings\}/, `${name}: the preamble declares what the template expects`);
    assert.ok(MANUSCRIPTS[name].lane.startsWith('Frontier_Studio_'));
  }
});

/** A fixture manuscript directory with the given section texts and bibliography. */
function fixture(sections: Record<string, string>, bib = ''): string {
  const dir = temp();
  for (const [name, text] of Object.entries(sections)) writeFileSync(join(dir, name), text);
  writeFileSync(join(dir, 'references.bib'), bib);
  return dir;
}

test('the check accepts digits that are not prose: code spans, math notation, tokens, citations, labels, numbering', () => {
  const dir = fixture(
    {
      '00_ok.md': [
        '# 1 Intro {#sec:ok}',
        '',
        'The `texels` field holds {{TEXELS_MAX}} values; see [@key1] and [@sec:ok]. Write $x^2$ and $\\sqrt{2}$.',
        '',
        '1. an ordered list marker',
        '',
        '```js',
        'const n = 1234;',
        '```',
        '',
        '$$ y = x^{2} $$ {#eq:y}',
        '',
        '![A caption without numbers.](../../output/figures/fig_views.png){#fig:v width=50%}',
        '',
      ].join('\n'),
    },
    '@book{key1, author={A, B}, title={T}, year={2000}}\n',
  );
  try {
    assert.deepEqual(directoryProblems(dir, T, { rootLabel: 'fx' }), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the check fails on a typed number, an unknown token, a bad bibliography, an unknown figure and a bad file name', () => {
  const dir = fixture(
    {
      '00_bad.md': [
        '# Bad {#sec:bad}',
        '',
        'There are 12 layers and {{NOT_A_TOKEN}} more. A result $3.5$ and $42$ in math.',
        '',
        'Cited [@ghost] but not [@used].',
        '',
        '$$ z = 1 $$',
        '',
        '![A figure of 7 things.](../../output/figures/fig_missing.png)',
        '![Elsewhere.](images/x.png)',
        '',
      ].join('\n'),
      'BadName.md': '# Name\n',
      '01_no_heading.md': 'no heading first\n',
    },
    '@book{used, author={A, B}, title={T}, year={2000}}\n@book{orphan, author={A, B}, title={T}, year={2000}, doi={nonsense}}\n',
  );
  try {
    const problems: string[] = directoryProblems(dir, T, { rootLabel: 'fx' });
    const has = (re: RegExp, what: string): void => assert.ok(problems.some(p => re.test(p)), `${what}; got:\n${problems.join('\n')}`);
    has(/00_bad\.md:3: 12 is typed/, 'a typed number in prose');
    has(/unknown token \{\{NOT_A_TOKEN\}\}/, 'an unknown token');
    has(/3\.5 in math is a result/, 'a decimal in math');
    has(/42 in math is a result/, 'a two-digit number in math');
    has(/\[@ghost\] has no entry/, 'a citation without an entry');
    has(/orphan is never cited/, 'an uncited entry');
    has(/nonsense is not a DOI/, 'a malformed DOI');
    has(/display equation needs an \{#eq/, 'an unlabelled equation');
    has(/fig_missing\.png is not a figure/, 'an unknown figure');
    has(/7 is typed/, 'a digit in a caption');
    has(/images\/x\.png must live under/, 'an image outside the figures');
    has(/BadName\.md: a section file is named/, 'a bad section file name');
    has(/01_no_heading\.md: a section starts with a level-one heading/, 'a missing heading');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the franchise check works by digest and by pattern file, and names nothing itself', () => {
  assert.deepEqual([...phrases('Zörblax Quest!')].sort(), ['quest', 'zorblax', 'zorblax quest']);
  assert.equal(patternDigest('Zörblax  Quest'), patternDigest('zorblax quest'), 'case, accents and spacing do not matter');
  const dir = temp();
  try {
    const digestFile = join(dir, 'digests');
    writeFileSync(digestFile, `# a comment\n${patternDigest('zorblax quest')}\n`);
    const patterns = join(dir, 'patterns');
    writeFileSync(patterns, '# mine\nflibbertigibbet\n');
    const files = [
      ['a.md', 'a game called Zörblax-Quest appears'],
      ['b.md', 'nothing to see'],
      ['c.md', 'one Flibbertigibbet here'],
    ];
    const found = franchiseProblems(files, { digestFile, patternFile: patterns });
    assert.equal(found.length, 2);
    assert.match(found[0], /^a\.md:1:/);
    assert.match(found[1], /^c\.md:1:/);
    assert.deepEqual(franchiseProblems([['b.md', 'nothing to see']], { digestFile, patternFile: patterns }), []);
    // The committed digest file is only digests and comments.
    for (const line of read('tools/manuscripts/franchise.sha256').split('\n')) assert.match(line, /^(#.*|[0-9a-f]{64}|)$/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the bibliography reader finds every entry key and ignores comments and strings', () => {
  assert.deepEqual(bibKeys('% c\n@comment{x,}\n@string{s = "t"}\n@article{one, title={A}}\n@book { two ,\n}\n'), ['one', 'two']);
});

test('the figures are drawn, are real pictures, and come out the same bytes twice', async () => {
  // Run the second independent drawing in a worker thread while this thread draws and caches the shared copy.
  const freshPromise = new Promise<Map<string, Buffer>>((resolve, reject) => {
    const worker = new Worker(
      "import { parentPort, workerData } from 'node:worker_threads';\n" +
      "const { drawFigures } = await import(workerData.url);\n" +
      "const drawn = drawFigures({ fresh: true });\n" +
      "parentPort.postMessage([...drawn.entries()]);",
      { eval: true, workerData: { url: new URL('../tools/manuscripts/figures.mjs', import.meta.url).href } },
    );
    worker.once('message', (entries: [string, Uint8Array][]) => resolve(new Map(entries.map(([k, v]) => [k, Buffer.from(v)]))));
    worker.once('error', reject);
    worker.once('exit', code => { if (code !== 0) reject(new Error('figure worker exited ' + code)); });
  });
  const a: Map<string, Buffer> = drawFigures();
  const shared: Map<string, Buffer> = drawFigures();
  for (const [name, bytes] of a) assert.equal(shared.get(name), bytes, `${name} is drawn once per process and shared, not drawn again`);
  assert.deepEqual([...a.keys()].sort(), Object.keys(FIGURES).sort());
  const dir = temp();
  try {
    writeFigures(dir, a);
    const registry: { filename: string, label: string, alt_text: string }[] = JSON.parse(readFileSync(join(dir, 'figure_registry.json'), 'utf8'));
    assert.deepEqual(registry.map(entry => entry.filename).sort(), [...a.keys()].sort());
    for (const entry of registry) {
      assert.equal(entry.label, `fig:${entry.filename.slice('fig_'.length, -'.png'.length)}`);
      assert.ok(entry.alt_text);
      assert.ok(readFileSync(join(dir, entry.filename)).equals(a.get(entry.filename)!));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const digests: Record<string, string> = figureDigests();
  const b: Map<string, Buffer> = await freshPromise;
  for (const [name, bytes] of a) {
    assert.ok(bytes.equals(b.get(name)!), `${name} is byte-identical on a second run`);
    const png = decodePng(bytes);
    const digest = createHash('sha256').update(`${png.width}x${png.height}\0`).update(png.data).digest('hex');
    assert.equal(digests[name], digest, `${name}: the pixel fingerprint matches the encoded figure`);
    assert.ok(png.width >= 400 && png.height >= 300, `${name} is ${png.width} by ${png.height}`);
    const colours = new Set<number>();
    for (let i = 0; i < png.data.length && colours.size <= 20; i += 4) {
      colours.add((png.data[i]! << 16) | (png.data[i + 1]! << 8) | png.data[i + 2]!);
    }
    assert.ok(colours.size > 20, `${name} is not blank`);
  }
});

test('the pictures that count the games count the games on disk: captions, postcards and plate 3', () => {
  const ids: string[] = gameIds();
  assert.equal(GAMES, countWord(ids.length));
  assert.ok(FIGURES['fig_hb_three_games.png'].toLowerCase().startsWith(GAMES), 'the postcards caption starts with the number of games');
  assert.ok(FIGURES['fig_ar_plate3.png'].includes(`three views, ${GAMES} games`), 'the plate 3 caption names the number of games');
  for (const [name, caption] of Object.entries(FIGURES) as [string, string][]) assert.ok(!/\bthree games\b/i.test(caption) || ids.length === 3, `${name}: its caption says three games`);
  // The postcards make one for every game on disk (a hand-made card, else one from the game's own data) and skip a hand-made card whose game is not tracked; drawing them proves it is so.
  const postcards = threeGames();
  assert.equal(postcards.width, 1500);
  // Plate 3 throws when its rows do not fit above its footer; drawing it proves they do.
  const plate = drawPlate3();
  assert.equal(plate.height, 1650);
});

test('every creature has a second pose, glad, that differs from its calm one and keeps its silhouette', () => {
  for (const id of Object.keys(SPECIES)) {
    const calm = creature(id);
    const glad = creature(id, 'glad');
    assert.equal(glad.w, calm.w);
    assert.equal(glad.h, calm.h);
    assert.notDeepEqual(glad.cells, calm.cells, `${id}: the glad pose is the calm one`);
    // The body is the same: only the face and the sparks differ, so cells that are clear in the calm pose stay clear except the sparks' few.
    let moved = 0;
    glad.cells.forEach((c: unknown, i: number) => { if (Boolean(c) !== Boolean(calm.cells[i])) moved++; });
    assert.ok(moved <= 12, `${id}: ${moved} cells change between filled and clear`);
    assert.deepEqual(creature(id, 'glad').cells, glad.cells, `${id}: the glad pose is deterministic`);
  }
});

test('hydration replaces every token, including the version in the config, and refuses an unknown one', () => {
  const out = temp();
  try {
    for (const name of names()) {
      const target = join(out, name);
      hydrate(sourceDir(name), target);
      for (const f of readdirSync(target)) assert.ok(!/\{\{[A-Z][A-Z0-9_]*\}\}/.test(readFileSync(join(target, f), 'utf8')), `${name}/${f} has no token left`);
      assert.match(readFileSync(join(target, 'config.yaml'), 'utf8'), new RegExp(`version: "${T.VERSION!.replace(/\./g, '\\.')}"`));
      assert.ok(!readdirSync(target).includes('README.md'), 'guidance files are not rendered');
      assert.ok(readdirSync(target).includes('preamble.md'));
    }
    const bad = fixture({ '00_x.md': '# X\n\n{{NOT_A_TOKEN}}\n' });
    assert.throws(() => hydrate(bad, join(out, 'bad')), /unknown tokens/);
    rmSync(bad, { recursive: true, force: true });
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the digest needs no earlier build: it is the same with and without files in output/figures', () => {
  const project = temp();
  try {
    const source = join(project, 'manuscript');
    cpSync(sourceDir('architecture'), source, { recursive: true });
    const digest = () => sourceDigest('architecture', T, source);
    const before = sourceDigest('architecture', T);
    assert.deepEqual(digest(), before);

    const figures = join(project, 'output', 'figures');
    mkdirSync(figures, { recursive: true });
    writeFileSync(join(figures, 'fig_views.png'), 'not a picture');
    assert.deepEqual(digest(), before);

    writeFileSync(join(source, '00_digest_probe.md'), '# New source\n');
    assert.notEqual(digest().digest, before.digest);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});

test('hydration clears what an earlier run left behind', () => {
  const out = temp();
  try {
    writeFileSync(join(out, '05_old_section.md'), '# Old\n');
    hydrate(sourceDir('handbook'), out);
    assert.ok(!readdirSync(out).includes('05_old_section.md'));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the digest is stable and covers what a render depends on', () => {
  for (const name of names()) {
    const a = sourceDigest(name);
    assert.deepEqual(a, sourceDigest(name));
    assert.match(a.digest, /^[0-9a-f]{64}$/);
    assert.ok(a.files >= 5);
  }
  assert.notEqual(sourceDigest('architecture').digest, sourceDigest('handbook').digest);
});

test('build.py and the other Python parse, and build.py describes itself and rejects an unknown manuscript', () => {
  for (const file of ['build.py', 'hydrate.py']) {
    const parsed = spawnSync('python3', ['-c', 'import ast, sys; ast.parse(open(sys.argv[1]).read())', join(ROOT, 'tools', 'manuscripts', file)], { encoding: 'utf8' });
    assert.equal(parsed.status, 0, parsed.stderr);
  }
  for (const name of names()) {
    const parsed = spawnSync('python3', ['-c', 'import ast, sys; ast.parse(open(sys.argv[1]).read())', join(projectDir(name), 'scripts', 'z_generate_manuscript_variables.py')], { encoding: 'utf8' });
    assert.equal(parsed.status, 0, parsed.stderr);
  }
  const help = spawnSync('python3', [join(ROOT, 'tools', 'manuscripts', 'build.py'), '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--check/);
  assert.match(help.stdout, /architecture/);
  const bad = spawnSync('python3', [join(ROOT, 'tools', 'manuscripts', 'build.py'), 'nothing'], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /invalid choice/);
});

test('the facts command line prints tokens and checks', () => {
  const run = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'tools', 'manuscripts', 'facts.mjs'), ...args], { encoding: 'utf8' });
  const tok = run('--tokens');
  assert.equal(tok.status, 0, tok.stderr);
  assert.deepEqual(JSON.parse(tok.stdout), T);
  const ok = run('--check', 'all');
  assert.equal(ok.status, 0, ok.stderr);
  const unknown = run('--check', 'nothing');
  assert.equal(unknown.status, 2);
  assert.equal(run('--nonsense').status, 2);
});

test('a config is released only with a record, and unreleased only without one', () => {
  for (const name of names()) {
    const real = readFileSync(join(sourceDir(name), 'config.yaml'), 'utf8');
    const dir = temp();
    try {
      const problems = (cfg: string): string[] => { writeFileSync(join(dir, 'config.yaml'), cfg); return configProblems(name, dir); };
      assert.deepEqual(problems(real), [], 'the config as it stands');
      const drift = real.replace(/^([ \t]*last_published_version:) "[^"]*"/m, '$1 "other-edition"');
      assert.ok(problems(drift).some(p => p.includes('last_published_version')), name);
      const blank = real.replace(/^(\s*(?:last_published_version|doi|version_doi|version_record):\s*)"[^"]*"/gm, '$1""');
      assert.ok(problems(blank).some(p => /must be a DOI/.test(p)), 'released with no DOI is refused');
      assert.deepEqual(problems(blank.replace('release_status: "released"', 'release_status: "unreleased"')), [], 'unreleased with empty fields is fine');
      assert.ok(problems(real.replace('release_status: "released"', 'release_status: "unreleased"')).some(p => /must be empty/.test(p)), 'unreleased with a record is refused');
      assert.ok(problems(real.replace('release_status: "released"', 'release_status: "soon"')).some(p => /release_status is soon/.test(p)));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});
