// docs/BACKLOG.md is the source of the GitHub issues. This reads it, checks it,
// and (with --apply) creates whatever GitHub does not have yet.
//
//   node tools/issues.mjs --check                   parse and check only
//   node tools/issues.mjs --apply [--repo O/R]      create what is missing; bring titles and bodies up to date
//   node tools/issues.mjs --map docs/ISSUES.md      write the key-to-number table from GitHub
//
// Applying twice is safe: every issue body starts with a hidden marker naming
// its backlog key, and a key that already has an issue is updated, never duplicated.
// Labels, milestones and open or closed state are set only at creation.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, isMain, requireNode } from './lib.mjs';

requireNode(); // first: a wrong Node should fail with a sentence, not a syntax error

const marker = key => `<!-- backlog:${key} -->`;

export function parseBacklog(file = join(ROOT, 'docs', 'BACKLOG.md')) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const backlog = { milestones: [], labels: [], issues: [] };
  let section = '';
  let issue = null;
  for (const line of lines) {
    if (line.startsWith('## ')) {
      section = line.slice(3).trim().toLowerCase();
      issue = null;
    } else if (section === 'milestones' && line.startsWith('- ')) {
      const m = line.match(/^- \*\*(\S+) (.+?)\*\*: (.+)$/);
      if (!m) throw new Error(`Unreadable milestone line: ${line}`);
      backlog.milestones.push({ code: m[1], title: `${m[1]} ${m[2]}`, description: m[3] });
    } else if (section === 'labels' && line.startsWith('- ')) {
      const m = line.match(/^- `([^`]+)` \(([0-9a-f]{6})\): (.+)$/);
      if (!m) throw new Error(`Unreadable label line: ${line}`);
      backlog.labels.push({ name: m[1], color: m[2], description: m[3] });
    } else if (section === 'issues' && line.startsWith('### ')) {
      const m = line.match(/^### ([A-Z]-\d\d): (.+)$/);
      if (!m) throw new Error(`Unreadable issue heading: ${line}`);
      issue = { key: m[1], title: m[2], meta: {}, body: [] };
      backlog.issues.push(issue);
    } else if (issue) {
      const m = issue.body.length === 0 && line.match(/^- (milestone|labels|blocked-by|parallel-safe|owns): (.+)$/);
      if (m) issue.meta[m[1]] = m[2].trim();
      else if (issue.body.length > 0 || line.trim() !== '') issue.body.push(line);
    }
  }
  for (const i of backlog.issues) {
    const list = v => (v && v !== 'none' ? v.split(',').map(s => s.trim()) : []);
    i.milestone = i.meta.milestone;
    i.labels = list(i.meta.labels);
    i.blockedBy = list(i.meta['blocked-by']);
    i.parallelSafe = i.meta['parallel-safe'];
    i.owns = i.meta.owns;
    i.body = i.body.join('\n').trim();
    i.paths = [...(i.owns || '').matchAll(/`([^`]+)`/g)].map(m => m[1]);
  }
  // Two issues share files when one owns a path the other owns, or a folder containing it.
  const within = (a, b) => a === b || a.startsWith(b.endsWith('/') ? b : `${b}/`);
  for (const i of backlog.issues) i.shares = backlog.issues.filter(o => o !== i && o.paths.some(a => i.paths.some(b => within(a, b) || within(b, a)))).map(o => o.key);
  return backlog;
}

/** Every problem with the backlog's own consistency. */
export function checkBacklog(backlog) {
  const problems = [];
  const codes = new Set(backlog.milestones.map(m => m.code));
  const labels = new Set(backlog.labels.map(l => l.name));
  const seen = new Set();
  if (backlog.issues.length === 0) problems.push('the backlog has no issues');
  for (const i of backlog.issues) {
    if (seen.has(i.key)) problems.push(`${i.key} appears twice`);
    if (!codes.has(i.milestone)) problems.push(`${i.key}: milestone '${i.milestone}' is not declared`);
    if (i.labels.length === 0) problems.push(`${i.key}: at least one label is required`);
    for (const l of i.labels) if (!labels.has(l)) problems.push(`${i.key}: label '${l}' is not declared`);
    for (const b of i.blockedBy) if (!seen.has(b)) problems.push(`${i.key}: blocked by '${b}', which must be an issue listed earlier`);
    if (!['yes', 'no'].includes(i.parallelSafe)) problems.push(`${i.key}: parallel-safe must be yes or no`);
    if (!i.paths || i.paths.length === 0) problems.push(`${i.key}: owns must name at least one path in backticks`);
    if (i.labels.includes('ready') !== (i.blockedBy.length === 0)) problems.push(`${i.key}: the ready label must be present exactly when nothing blocks the issue`);
    for (const part of ['**Why.**', '**Do.**', '**Done when.**']) if (!i.body.includes(part)) problems.push(`${i.key}: the body needs a ${part} part`);
    seen.add(i.key);
  }
  return problems;
}

function issueBody(issue, numbers) {
  const blocked = issue.blockedBy.length ? issue.blockedBy.map(k => `#${numbers.get(k)} (${k})`).join(', ') : 'nothing';
  return [
    marker(issue.key),
    issue.body,
    '',
    '---',
    `- **Owns:** ${issue.owns}`,
    `- **Blocked by:** ${blocked}`,
    `- **Shares files with:** ${issue.shares.length ? `${issue.shares.map(k => `#${numbers.get(k)} (${k})`).join(', ')}. Do not work on these at the same time as this one.` : 'no other issue.'}`,
    `- **Alongside other work:** ${issue.parallelSafe === 'yes' ? 'fine, apart from the issues it shares files with.' : 'land it on its own. It reshapes files that many issues build on.'}`,
    '- **Gate:** `npm ci` once, then `npm run check` prints no `FAIL` and no `skip` line. Add or extend a test for everything under "Done when".',
    `- **Read first:** \`AGENTS.md\`, \`docs/ARCHITECTURE.md\`, and this entry (\`${issue.key}\`) in \`docs/BACKLOG.md\`.`,
  ].join('\n');
}

function github(repo) {
  const gh = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
  const api = (method, path, payload) => JSON.parse(gh(['api', '--method', method, `repos/${repo}/${path}`, ...(payload ? ['--input', '-'] : [])], payload ? JSON.stringify(payload) : undefined) || 'null');
  const all = path => JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${repo}/${path}`])).flat();
  return { api, all };
}

const pause = ms => new Promise(r => setTimeout(r, ms));

function existingNumbers(all) {
  const numbers = new Map();
  for (const i of all('issues?state=all&per_page=100')) {
    const m = !i.pull_request && (i.body || '').match(/^<!-- backlog:([A-Z]-\d\d) -->/);
    if (m) numbers.set(m[1], i.number);
  }
  return numbers;
}

async function apply(backlog, repo) {
  const { api, all } = github(repo);
  const haveLabels = new Set(all('labels?per_page=100').map(l => l.name));
  for (const l of backlog.labels) {
    if (haveLabels.has(l.name)) continue;
    api('POST', 'labels', l);
    console.log(`label ${l.name}`);
  }
  const milestoneNumbers = new Map(all('milestones?state=all&per_page=100').map(m => [m.title, m.number]));
  for (const m of backlog.milestones) {
    if (milestoneNumbers.has(m.title)) continue;
    milestoneNumbers.set(m.title, api('POST', 'milestones', { title: m.title, description: m.description }).number);
    console.log(`milestone ${m.title}`);
  }
  const numbers = existingNumbers(all);
  let created = 0;
  for (const i of backlog.issues) {
    if (numbers.has(i.key)) continue;
    const milestone = milestoneNumbers.get(backlog.milestones.find(m => m.code === i.milestone).title);
    const made = api('POST', 'issues', { title: `[${i.key}] ${i.title}`, body: issueBody(i, numbers), labels: i.labels, milestone });
    numbers.set(i.key, made.number);
    created++;
    console.log(`#${made.number} [${i.key}] ${i.title}`);
    await pause(1500);
  }
  console.log(`${created} created, ${backlog.issues.length - created} already present`);
  // Bodies name other issues by number, so they are settled only once every issue exists.
  const live = new Map(all('issues?state=all&per_page=100').map(i => [i.number, i]));
  let updated = 0;
  for (const i of backlog.issues) {
    const number = numbers.get(i.key);
    const body = issueBody(i, numbers);
    const title = `[${i.key}] ${i.title}`;
    // An issue made a moment ago may not be in the listing yet; ask for it by number.
    const now = live.get(number) ?? api('GET', `issues/${number}`);
    if (now.body === body && now.title === title) continue;
    api('PATCH', `issues/${number}`, { title, body });
    updated++;
    console.log(`updated #${number} [${i.key}]`);
    await pause(800);
  }
  console.log(`${updated} updated to match the backlog`);
}

function writeMap(backlog, repo, file) {
  const numbers = existingNumbers(github(repo).all);
  const missing = backlog.issues.filter(i => !numbers.has(i.key)).map(i => i.key);
  if (missing.length) throw new Error(`GitHub has no issue for: ${missing.join(', ')}`);
  const rows = backlog.issues.map(i => `| ${i.key} | #${numbers.get(i.key)} | ${i.title} | ${i.milestone} | ${i.blockedBy.map(k => `#${numbers.get(k)}`).join(', ') || 'none'} | ${i.shares.map(k => `#${numbers.get(k)}`).join(', ') || 'none'} |`);
  writeFileSync(file, ['# Issue numbers', '', `Written by \`node tools/issues.mjs --map\` from the issues of ${repo}. The entries themselves are in [BACKLOG.md](BACKLOG.md).`, '', '| Key | Issue | Title | Milestone | Blocked by | Shares files with |', '|---|---|---|---|---|---|', ...rows, ''].join('\n'));
  console.log(`wrote ${rows.length} rows to ${file}`);
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const repo = opt('--repo') || 'docxology/Frontier_Studio';
  const backlog = parseBacklog();
  const problems = checkBacklog(backlog);
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log(`backlog: ${backlog.issues.length} issues, ${backlog.milestones.length} milestones, ${backlog.labels.length} labels`);
  if (args.includes('--apply')) await apply(backlog, repo);
  if (opt('--map')) writeMap(backlog, repo, resolve(opt('--map')));
}
