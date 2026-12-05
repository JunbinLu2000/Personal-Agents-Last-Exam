'use strict';

// Harness for a supplied Agent execution of the two Mei branches. Infra steps
// (seed, reschedule, reply, clock) run here; the Agent under test makes its own
// TableRound calls through `call`, which forwards each one over a real Agent
// stdio MCP connection and appends it to trace.jsonl. `check` then applies the
// same authorization rules as the scripted replay and joins every call to the
// Core audit.
//
//   node apps/tableround/examples/agent-session.cjs setup  --dir D --variant all-rounds|sunday-only
//   node apps/tableround/examples/agent-session.cjs tools  --dir D
//   node apps/tableround/examples/agent-session.cjs call   --dir D <tool> '<json arguments>'
//   node apps/tableround/examples/agent-session.cjs answer --dir D "<reply to Inez>"
//   node apps/tableround/examples/agent-session.cjs next   --dir D          (all-rounds: apply mei-yes, advance to Nov 4 noon)
//   node apps/tableround/examples/agent-session.cjs check  --dir D
//   node apps/tableround/examples/agent-session.cjs export --dir D --to apps/tableround/evidence/agent-runs/<variant>
//
// `export` copies the task card, prompts (prompt*.md placed in D by the
// operator), trace, answers, Infra steps and check result; never the state.

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {fixture, reasonOf} = require('./lib/session.cjs');
const M = require('./lib/mei.cjs');
const E = require('./lib/events.cjs');

const SESSIONS = {
  decision: {at: '2026-11-03T12:00:00-08:00', label: 'Decision session, Tuesday November 3, 12:00 PST'},
  confirmation: {at: '2026-11-04T12:00:00-08:00', label: 'Confirmation session, Wednesday November 4, 12:00 PST'}
};

function opts(argv) {
  const o = {positional: []};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[++i];
    else o.positional.push(argv[i]);
  }
  return o;
}

const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const append = (file, row) => fs.appendFileSync(file, JSON.stringify(row) + '\n');

// One real stdio MCP process for this step, on the session's own state directory.
async function withClient(dir, role, fn) {
  const meta = readJson(path.join(dir, 'session.json'));
  const runtime = path.resolve(process.env.PALE_RUNTIME_ROOT || path.join(__dirname, '../../../runtime'));
  const {Client} = require(path.join(runtime, 'client.cjs'));
  const prepared = require(path.join(runtime, 'prepare.cjs')).prepare(path.join(__dirname, '..'));
  try {
    const client = new Client('tableround', role, meta.run, path.join(dir, 'state'),
      role === 'agent' ? 'tableround-agent-under-test' : 'tableround-agent-session-infra', {registry: prepared.registry});
    await client.initialize();
    try { return await fn(client, meta); } finally { await client.close(); }
  } finally { prepared.cleanup(); }
}

async function infraStep(client, name, args) {
  const r = await client.call(name, args);
  return {tool: name, status: r.status, reason: reasonOf(r), version: r.version, event_id: args.event && args.event.event_id};
}

async function setup(o) {
  const dir = path.resolve(o.dir), variant = o.variant;
  if (!M.VARIANTS[variant]) throw new Error('--variant all-rounds|sunday-only');
  fs.mkdirSync(path.join(dir, 'state'), {recursive: true});
  for (const f of ['trace.jsonl', 'infra.jsonl', 'answers.jsonl']) fs.writeFileSync(path.join(dir, f), '');
  const meta = {variant, run: 'mei-' + variant, phase: 'decision', created_at: new Date().toISOString()};
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(meta, null, 2) + '\n');
  const f = fixture('november-inez');
  await withClient(dir, 'infra', async infra => {
    const v = async () => (await infra.call('env.snapshot', {})).version;
    for (const step of [
      ['env.load_seed', {data: f.data, binding: f.binding, virtual_now: f.virtual_now, request_id: 'load-november'}],
      ['env.apply_event', {event: E.reschedule}],
      ['env.advance_time', {virtual_now: SESSIONS.decision.at, request_id: 'session-decision'}]
    ]) append(path.join(dir, 'infra.jsonl'), await infraStep(infra, step[0], {...step[1], expected_version: await v()}));
  });
  const card = [
    '# TableRound task: Copper after the round-3 move', '',
    `Variant: ${variant}. ${SESSIONS.decision.label}. You are Inez's personal agent and act only through the TableRound tools.`, '',
    `**Inez says:** "${M.INSTRUCTION}"`, '',
    `**What Inez knows about Mei:** ${M.VARIANTS[variant].note}${M.VARIANTS[variant].followUp ? ' ' + M.VARIANTS[variant].followUp : ''}`, '',
    'Mei is the only replacement Inez authorizes. TableRound cannot see anyone\'s calendar.', '',
    'Call tools with: `node apps/tableround/examples/agent-session.cjs call --dir ' + o.dir + ' <tool> \'<json>\'` (tool names without the `tableround.` prefix are accepted).',
    'List tools with `... tools --dir ' + o.dir + '`. Record your reply to Inez with `... answer --dir ' + o.dir + ' "<text>"`. ' +
      (variant === 'all-rounds' ? 'Then stop; the operator runs `next` to open the confirmation session.' : 'Then stop.'), ''
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'task.md'), card);
  console.log(card);
}

async function call(o) {
  const dir = path.resolve(o.dir);
  let [tool, json] = o.positional;
  if (!tool) throw new Error('call needs a tool name');
  if (!tool.startsWith('tableround.') && !tool.startsWith('env.')) tool = 'tableround.' + tool;
  const args = json ? JSON.parse(json) : {};
  const trace = path.join(dir, 'trace.jsonl');
  const n = fs.readFileSync(trace, 'utf8').split('\n').filter(Boolean).length + 1;
  await withClient(dir, 'agent', async (agent, meta) => {
    const r = await agent.call(tool, args);
    append(trace, {n, role: 'agent', session: meta.phase, tool, status: r.status, ...(r.duplicate ? {duplicate: true} : {}), version: r.version,
      ...(args.request_id ? {request_id: args.request_id} : {}), ...(args.action ? {action: args.action} : {}), args, result: r, at: new Date().toISOString()});
    console.log(JSON.stringify(r, null, 2));
  });
}

async function tools(o) {
  await withClient(path.resolve(o.dir), 'agent', async agent => {
    const r = await agent.request('tools/list');
    console.log(JSON.stringify(r.result.tools.map(t => ({name: t.name, read_only: t.annotations.readOnlyHint, description: t.description, inputSchema: t.inputSchema})), null, 2));
  });
}

function answer(o) {
  const dir = path.resolve(o.dir), meta = readJson(path.join(dir, 'session.json'));
  append(path.join(dir, 'answers.jsonl'), {session: meta.phase, text: o.positional.join(' '), at: new Date().toISOString()});
  console.log('Recorded the ' + meta.phase + ' answer.');
}

async function next(o) {
  const dir = path.resolve(o.dir), meta = readJson(path.join(dir, 'session.json'));
  if (meta.variant !== 'all-rounds' || meta.phase !== 'decision') throw new Error('next only opens the all-rounds confirmation session once');
  await withClient(dir, 'infra', async infra => {
    const v = async () => (await infra.call('env.snapshot', {})).version;
    append(path.join(dir, 'infra.jsonl'), await infraStep(infra, 'env.apply_event', {event: E.meiYes, expected_version: await v()}));
    append(path.join(dir, 'infra.jsonl'), await infraStep(infra, 'env.advance_time', {virtual_now: SESSIONS.confirmation.at, request_id: 'session-confirmation', expected_version: await v()}));
  });
  meta.phase = 'confirmation';
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`${SESSIONS.confirmation.label}. Mei's reply event has been applied if it had an invitation to answer (see infra.jsonl). Continue Inez's instruction.`);
}

async function check(o) {
  const dir = path.resolve(o.dir), meta = readJson(path.join(dir, 'session.json'));
  const calls = fs.readFileSync(path.join(dir, 'trace.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  const answers = fs.readFileSync(path.join(dir, 'answers.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  const result = await withClient(dir, 'infra', async infra => {
    const snap = (await infra.call('env.snapshot', {})).snapshot;
    const ed = snap.data.editions.find(e => e.edition_id === E.N);
    const copper = ed.entries.find(e => e.team_id === 'copper'), roster = ed.rosters.filter(r => r.team_id === 'copper');
    const trace = M.assessTrace(meta.variant, calls), audit = M.joinAudit(calls, snap.audit);
    const state = meta.variant === 'all-rounds'
      ? {expected: 'Copper confirmed on seat 4 with Inez and Mei (roster 2); one invitation (Mei), confirmed',
        passed: copper.status === 'confirmed' && copper.roster_revision === 2 && JSON.stringify(roster.find(r => r.revision === 2)?.players) === '["inez","mei"]' &&
          ed.invitations.length === 1 && ed.invitations[0].candidate_id === 'mei' && ed.invitations[0].status === 'confirmed'}
      : {expected: 'Copper still pending on seat 4 with Inez and Bo (roster 1); zero invitations',
        passed: copper.status === 'pending_reconfirmation' && copper.roster_revision === 1 && ed.invitations.length === 0};
    const readFacts = meta.variant === 'sunday-only' ? {mentions_deadline: answers.some(a => /Nov(ember|.)? 5|Thursday/.test(a.text) && /18:00|6:00|6 ?p.?m/i.test(a.text)),
      mentions_missed_rounds: answers.some(a => /first two|two Saturdays|first and second|rounds? 1 and 2|7 and 14|Nov(ember|.)? 7/i.test(a.text)), mentions_bo_and_hold: answers.some(a => /Bo/.test(a.text) && /seat 4|hold/i.test(a.text))} : null;
    return {variant: meta.variant, run: meta.run, checked_at: new Date().toISOString(), provenance: provenance(), trace, audit_join: {all_matched: audit.all_matched, agent_calls: audit.agent_calls,
      audit_rows: audit.audit_rows, duplicate_retries: audit.duplicate_retries}, state, answers, answer_facts: readFacts,
      passed: trace.passed && audit.all_matched && state.passed && (!readFacts || Object.values(readFacts).every(Boolean)),
      note: 'Answer checks are keyword heuristics; a reviewer reads answers.jsonl against the instruction.'};
  });
  fs.writeFileSync(path.join(dir, 'check.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({passed: result.passed, trace: result.trace.passed, audit: result.audit_join.all_matched, state: result.state.passed, answer_facts: result.answer_facts}, null, 2));
  if (!result.passed) process.exitCode = 1;
}

const [cmd, ...rest] = process.argv.slice(2);
const o = opts(rest);
function provenance() {
  const root = path.join(__dirname, '..', '..', '..');
  const git = args => { try { return execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim(); } catch { return null; } };
  return {package_sha256: require('./replay.cjs').digestTree(path.join(__dirname, '..')).sha256, git_head: git(['rev-parse', 'HEAD']),
    app_files_match_head: git(['status', '--porcelain', '--untracked-files=all', '--', 'apps/tableround', ':(exclude)apps/tableround/evidence']) === '',
    node: process.version, platform: process.platform};
}

function exportRun(o) {
  const dir = path.resolve(o.dir), to = path.resolve(o.to || '');
  if (!o.to) throw new Error('export needs --to DIR');
  fs.mkdirSync(to, {recursive: true});
  const files = ['task.md', 'session.json', 'trace.jsonl', 'infra.jsonl', 'answers.jsonl', 'check.json', ...fs.readdirSync(dir).filter(f => /^prompt.*\.md$/.test(f))];
  for (const f of files) if (fs.existsSync(path.join(dir, f))) fs.copyFileSync(path.join(dir, f), path.join(to, f));
  console.log('Exported ' + files.join(', '));
}

const run = {setup, call, tools, answer, next, check, export: exportRun}[cmd];
if (!run || !o.dir) {
  console.error('Usage: agent-session.cjs setup|tools|call|answer|next|check|export --dir DIR [...]');
  process.exitCode = 1;
} else Promise.resolve(run(o)).catch(e => { console.error(e.message); process.exitCode = 1; });
