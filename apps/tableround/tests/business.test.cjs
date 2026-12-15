'use strict';

// App-only business tests. Every workflow acceptance check from
// examples/checks runs here against the in-memory harness (checks that need
// several real runs or process restarts run only in examples/replay.cjs), plus
// consistency checks for the delivered fixtures, history and dataset files.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const {createHarness} = require('./harness.cjs');
const {createSession} = require('../examples/lib/session.cjs');
const {checks} = require('../examples/checks/index.cjs');
const U = require('../src/util.cjs');
const D = require('../src/desk.cjs');

const ROOT = path.join(__dirname, '..');

for (const c of checks) {
  test(`${c.id}: ${c.title}`, {skip: c.mcpOnly ? 'needs separate real runs and process restarts; covered by examples/replay.cjs --suite workflows' : false}, async () => {
    const h = createHarness();
    const s = createSession({agent: h.agent, infra: h.infra}, {label: c.id});
    await c.run(s);
    assert.ok(s.assertions.length > 0);
  });
}

test('draw table: four positions meet once each, one match per team per round', () => {
  const positions = [1, 2, 3, 4].map(p => ({position: p, seat: p, team_id: 't' + p}));
  const {matches, byes} = D.fixtures(positions);
  assert.equal(matches.length, 6);
  assert.equal(byes.length, 0);
  assert.equal(new Set(matches.map(m => [m.home.position, m.away.position].sort().join('-'))).size, 6);
  for (const r of ['r1', 'r2', 'r3']) {
    const teams = matches.filter(m => m.round_id === r).flatMap(m => [m.home.team_id, m.away.team_id]);
    assert.equal(new Set(teams).size, 4);
  }
  assert.deepEqual(D.fixtures(positions.slice(0, 3)).byes.map(b => b.position), [1, 2, 3]);
});

test('Los Angeles offsets across both DST changes', () => {
  assert.equal(U.local('2025-03-08', '14:00'), '2025-03-08T14:00:00-08:00');
  assert.equal(U.local('2025-03-09', '14:00'), '2025-03-09T14:00:00-07:00');
  assert.equal(U.local('2026-11-01', '12:00'), '2026-11-01T12:00:00-08:00');
  assert.equal(U.iso(Date.parse('2026-11-04T09:00:00-08:00') + 12 * 3600000), '2026-11-04T21:00:00-08:00');
  assert.equal(U.localDate('2026-11-08T07:30:00Z'), '2026-11-07');
});

test('scenario fixtures match their builder', () => {
  const {spawnSync} = require('node:child_process');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'fixtures/build-scenarios.cjs'), '--check'], {encoding: 'utf8'});
  assert.equal(r.status, 0, r.stderr);
});

test('history partitions, manifest and task export reproduce from the seed', () => {
  const {build} = require('../fixtures/history/build.cjs');
  const {files} = build();
  for (const [file, text] of Object.entries(files)) assert.equal(fs.readFileSync(file, 'utf8'), text, path.relative(ROOT, file));
});

test('coverage: 24 of 24 months, no duplicates, exclusions or manifest problems', () => {
  const r = require('../fixtures/history/coverage.cjs').report();
  assert.deepEqual([r.passed, r.uncovered_months, r.duplicate_ids, r.problems, r.exclusions], [true, [], [], [], []]);
  assert.deepEqual(Object.keys(r.by_status).sort(), ['real', 'synthetic']);
  const pub = require('../fixtures/history/public-events.json');
  assert.equal(r.real_records.length, pub.records.length);
  assert.deepEqual(Object.keys(r.real_by_source).sort(), ['bpa-wbc', 'wof-ratings']);
  assert.ok(r.real_records.every(x => x.kind === 'public_event' && x.status === 'real' && /^https:\/\//.test(x.source_url)));
  assert.ok(r.real_records.some(x => x.record_id === 'public/wof-7918-2026-11-15' && x.date === '2026-11-15'), 'the November 2026 WOF anchor is kept');
  assert.equal(r.share.real + r.share.mixed + r.share.synthetic, r.counted_records);
  assert.deepEqual(r.undeclared_real_sources, []);
});

test('task export loads only history completed before the first session', () => {
  const task = JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures/history/tasks/mei-first-session.json'), 'utf8'));
  const cutoff = Date.parse(task.first_session);
  const ids = task.data.editions.map(e => e.edition_id);
  assert.ok(ids.includes('lantern-nov') && !ids.includes('lt-2026-11') && !ids.includes('lt-2026-12'));
  for (const ed of task.data.editions.filter(e => e.edition_id !== 'lantern-nov')) {
    for (const m of ed.matches) assert.ok(Date.parse(m.result.finalized_at) < cutoff, ed.edition_id);
  }
  assert.ok(task.data.public_events.every(p => p.event_date < U.localDate(task.first_session)));
});

test('the declaration is current: synthetic shop history, real public_event facts from declared sources only', () => {
  const text = JSON.stringify(require('../fixtures/history/dataset.cjs').build(), null, 2) + '\n';
  assert.equal(fs.readFileSync(path.join(ROOT, 'contribution/dataset.json'), 'utf8'), text);
  const sources = new Map(JSON.parse(text).sources.map(s => [s.source_id, s]));
  const publicFacts = require('../fixtures/history/public-events.json');
  for (const s of publicFacts.sources) {
    const declared = sources.get(s.source_id);
    assert.ok(declared && declared.kind === 'collected' && declared.uri === s.url && declared.collection.collected_at === s.retrieved_to, s.source_id);
    assert.ok(/Reuse basis: /.test(declared.description) && /Attribution: /.test(declared.description), s.source_id);
  }
  for (const s of sources.values()) if (s.kind === 'synthetic') assert.equal(s.uri, null, s.source_id);
  const loaded = [];
  for (const p of require('../fixtures/history/manifest.json').partitions) {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, p.file), 'utf8')).data;
    for (const e of data.editions) assert.equal(e.provenance.status, 'synthetic', e.edition_id);
    for (const pe of data.public_events) {
      assert.ok(pe.provenance === 'real' && sources.has(pe.source_id) && pe.event_date.slice(0, 7) >= p.window.from && pe.event_date.slice(0, 7) <= p.window.to, pe.record_id);
      loaded.push(pe);
    }
  }
  assert.deepEqual(loaded, require('../fixtures/history/build.cjs').publicEvents());
});

test('every public_event keeps its source page, retrieval time and page SHA-256, and carries no personal data', () => {
  const pub = require('../fixtures/history/public-events.json');
  const seedKeys = ['record_id', 'name', 'event_date', 'country', 'city', 'field_size', 'field_unit', 'format', 'system', 'source_id', 'source_url', 'dataset_id', 'provenance'];
  const evidenceKeys = {
    'wof-ratings': ['retrieved_at', 'http', 'page_bytes', 'page_sha256', 'title_line', 'category_line', 'players_line', 'games_listed', 'play_dates'],
    'bpa-wbc': ['history_page', 'schedule_page', 'date_basis', 'final_session', 'competitive_sessions', 'format_code']
  };
  const collected = U.localDate(pub.sources.map(s => s.retrieved_to).sort().pop());
  const seen = new Set();
  for (const p of pub.records) {
    assert.deepEqual(Object.keys(p), [...seedKeys, 'evidence'], p.record_id);
    assert.deepEqual(Object.keys(p.evidence), evidenceKeys[p.source_id], p.record_id);
    assert.ok(!seen.has(p.record_id), p.record_id);
    seen.add(p.record_id);
    assert.ok(p.provenance === 'real' && p.event_date >= '2025-01-01' && p.event_date <= collected && /^https:\/\//.test(p.source_url), p.record_id);
    const pages = p.source_id === 'wof-ratings' ? [p.evidence] : [p.evidence.history_page, p.evidence.schedule_page];
    for (const page of pages) assert.ok(/^[0-9a-f]{64}$/.test(page.page_sha256) && Number.isFinite(Date.parse(page.retrieved_at)), p.record_id);
    if (p.source_id === 'wof-ratings') assert.ok(p.evidence.games_listed > 0 && p.evidence.players_line === `${p.field_size} players`, p.record_id);
    if (p.source_id === 'bpa-wbc') assert.ok(p.evidence.history_page.row.includes('(winner not copied)') && p.evidence.final_session.date === p.event_date &&
      /^(World Boardgaming Championships|WBC Tournament Winners)$/.test(p.evidence.history_page.table), p.record_id);
  }
});

test('BPA event history: field sizes come only from the WBC table, up to the next section heading', () => {
  const {bpaHistory} = require('../fixtures/history/sources/collect.cjs');
  const head = (text, cls = true) => `<TR><TD colspan="3"${cls ? ' class="laurelistheader center"' : ''}>${text}</TD></TR>`;
  const header = '<TR class="bold"><TD>Year</TD><TD><a href="#">Winner</a></TD><TD>Players</TD></TR>';
  const row = (year, count) => `<TR><TD><A HREF="#">${year}</A></TD><TD>(winner)</TD><TD>${count}</TD></TR>`;
  const page = (...parts) => `<TABLE>${parts.join('\n')}</TABLE><table>${head('BPA Laurels')}<tr><td>Rank</td><td>Name</td><td>Last</td></tr></table>`;
  const wbc = (years, name = 'World Boardgaming  Championships') => ({table: name.replace(/\s+/g, ' '), unit: 'players', years, repeated_years: []});
  // PBEM rows for both years below the WBC rows, under a classed heading.
  assert.deepEqual(bpaHistory(page(head('World Boardgaming  Championships'), header, row(2024, 25), row(2025, 25), row(2026, 37),
    head('BPA <a href="#">PBEM</a> Tournaments'), row(2025, 35), row(2026, 34))), wbc({2025: 25, 2026: 37}));
  // No WBC 2026 row: the WAM and PBEM rows (including 2026) are other tournaments and are not read.
  assert.deepEqual(bpaHistory(page(head('World Boardgaming Championships'), header, row(2025, 36), head('WAM Event History'), row(2013, 20),
    head('BPA PBEM Tournaments'), row(2025, 62), row(2026, 68))), wbc({2025: 36}));
  // A heading without the class ends the section; footnote rows and an empty heading cell do not.
  assert.deepEqual(bpaHistory(page(head('World Boardgaming Championships'), header, row(2025, 27), row(2026, 33), head('* Saratoga', false),
    head('** Brandywine', false), head('Formerly Monsters Ravage America (MRA)', false), head(''), head('BPA PBeM Event History', false), row(2025, 31))), wbc({2025: 27, 2026: 33}));
  assert.deepEqual(bpaHistory(page(head('World Boardgaming Championships'), header, row(2025, 102), head('BPA PBeM Tournaments', false), row(2025, 81))), wbc({2025: 102}));
  // A classed heading written without an opening <tr> still ends the section.
  assert.deepEqual(bpaHistory(page(head('World Boardgaming Championships'), header, row(2024, 170), row(2026, 171), head('&nbsp;', false),
    '<TD colspan="3"><span class="laurelistheader center">BPA <a href="#">PBEM</a> Tournaments</span></TD></TR>', row(2026, 52))), wbc({2026: 171}));
  // The one page headed "WBC Tournament Winners".
  assert.deepEqual(bpaHistory(page(head('WBC Tournament Winners'), header, row(2025, 159), head('BPA EuroQuest'), header, row(2021, 12))), wbc({2025: 159}, 'WBC Tournament Winners'));
  // A year listed twice in the WBC section is not used; a page without a WBC table gives no year.
  assert.deepEqual(bpaHistory(page(head('World Boardgaming Championships'), header, row(2025, 20), row(2025, 16), row(2026, 18))),
    {...wbc({2026: 18}), repeated_years: ['2025']});
  assert.deepEqual(bpaHistory(page(head('BPA PBEM Tournaments'), header, row(2025, 35))), {table: null, unit: null, years: {}, repeated_years: []});
});

// The GUI's wording helpers (gui/src/format.js) are pure functions; they are loaded here without a browser.
function guiFormat() {
  const src = fs.readFileSync(path.join(ROOT, 'gui/src/format.js'), 'utf8');
  const names = [...src.matchAll(/^export (?:const|function) (\w+)/gm)].map(m => m[1]);
  return new Function(src.replace(/^export /gm, '') + '\nreturn {' + names.join(', ') + '};')();
}

test('GUI: one plain label per notice kind, used by the Kind filter and the badges', () => {
  const F = guiFormat();
  const kinds = new Set();
  for (const p of require('../fixtures/history/manifest.json').partitions) {
    for (const e of JSON.parse(fs.readFileSync(path.join(ROOT, p.file), 'utf8')).data.editions) for (const n of e.notices) kinds.add(n.kind);
  }
  // Every kind the App can write: the kind named in each addNotice(...) call in src/.
  for (const f of fs.readdirSync(path.join(ROOT, 'src'))) {
    const code = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    for (const at of code.matchAll(/addNotice\(/g)) {
      const call = code.slice(at.index, at.index + 400).match(/kind: (?:'([a-z_]+)'|outcome === 'final' \? '([a-z_]+)' : '([a-z_]+)')/);
      if (call) [call[1], call[2], call[3]].filter(Boolean).forEach(k => kinds.add(k));
    }
  }
  assert.ok(kinds.size >= 21, [...kinds].join(' '));
  for (const k of kinds) assert.ok(F.NOTICE_KIND[k], 'no label for notice kind ' + k);
  const labels = Object.values(F.NOTICE_KIND);
  assert.equal(new Set(labels).size, labels.length, 'labels are unique: ' + labels.join(', '));
  for (const l of labels) assert.ok(!/_|Edition|Pairings published|Released from lineup/.test(l), l);
  assert.equal(F.NOTICE_KIND.edition_cancelled, 'Cancellation');
  const page = fs.readFileSync(path.join(ROOT, 'gui/src/pages/account.js'), 'utf8');
  assert.ok(page.includes("[['', 'All kinds'], ...Object.entries(NOTICE_KIND)]"), 'the Kind filter uses the badge labels');
});

test('GUI: refusals and failures never show internal IDs or raw schema errors', () => {
  const F = guiFormat();
  const ed = {schedule_history: [{revision: 1, event_id: 'lantern-nov-published', change: null},
    {revision: 2, event_id: 'nov-r3-to-sunday', change: {round_id: 'r3', old_start: '2026-11-21T14:00:00-08:00', new_start: '2026-11-22T14:00:00-08:00'}}]};
  const names = F.makeNames({names: {people: {inez: 'Inez', mei: 'Mei', bo: 'Bo'}, teams: {copper: 'Copper'}}});
  Object.assign(names.events, F.scheduleEvents(ed));
  const text = F.reasonText('already_invited', 'mei was already invited for copper under nov-r3-to-sunday.', names);
  assert.equal(text, 'Mei was already invited for Copper for the Round 3 change (moved to Sun, Nov 22, 2:00 PM PST). A player is invited once per schedule change: invite someone else or reconfirm your pair.');
  assert.ok(!/nov-r3|under /.test(F.reasonText('already_invited', 'mei was already invited for copper under some-other-change.', names)), 'an unknown event is not shown by ID');
  // A merged names object keeps the page's people when the preview's names lack them.
  const merged = F.makeNames(names, {names: {people: {sofia: 'Sofia'}, teams: {}}});
  assert.equal(merged.pair(['inez', 'bo']), 'Inez & Bo');
  assert.equal(merged.pair(['inez', 'sofia']), 'Inez & Sofia');
  assert.equal(merged.events['nov-r3-to-sunday'], 'the Round 3 change (moved to Sun, Nov 22, 2:00 PM PST)');
  // Core statuses and App refusals in plain words.
  assert.ok(!/inputSchema/.test(F.errorText({code: 'invalid_arguments', message: 'Arguments do not match inputSchema'})));
  assert.equal(F.errorText({code: 'stale_version'}), 'Something changed in the league since you opened this review. Nothing was saved. Refresh and review again.');
  assert.equal(F.errorText({code: 'offer_expired', result: {message: 'Offer offer-1 is expired (its hold ended at Wed, Nov 4, 9:00 PM PST).'}}), 'This seat offer has expired.');
  assert.equal(F.errorText({code: 'host_error', message: 'TableRound did not answer.'}), 'TableRound did not answer.');
  assert.ok(!/URI malformed/.test(F.errorText({code: 'host_error', http: 400, host: 'URI malformed', message: 'x'})));
  assert.equal(F.humanize('copper has no r9 match.', names), 'Copper has no Round 9 match.');
  assert.equal(F.humanize('entry-3 is not copper\'s current seat entry (queue-2).', names), 'The seat entry is not Copper\'s current seat entry (the waitlist entry).');
});

test('notice subjects name people and teams, never internal IDs', () => {
  const ids = /\b(?:lt-\d{4}-\d{2}|lantern-[a-z]+|offer-\d+|invite-\d+|[a-z0-9-]+:r\d:\d+v\d+)\b/;
  let checked = 0;
  for (const p of require('../fixtures/history/manifest.json').partitions) {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, p.file), 'utf8')).data;
    const lower = new Set([...data.members.map(m => m.person_id), ...data.teams.map(t => t.team_id)]);
    for (const e of data.editions) for (const n of e.notices) {
      checked++;
      assert.ok(!ids.test(n.subject), n.subject);
      const leaked = n.subject.split(/[^a-z0-9]+/).filter(word => lower.has(word));
      assert.deepEqual(leaked, [], n.subject);
    }
  }
  assert.ok(checked > 1000, String(checked));
});
