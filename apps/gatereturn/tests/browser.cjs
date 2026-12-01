'use strict';

// Real-browser walkthrough of the GateReturn traveler pages on the public Web Host.
// Each step clicks actual controls, then records a full-page screenshot, the visible outcome,
// the persisted Core version, clock and last receipt, and an independent Agent MCP read of
// the same run. Desk and carrier actions arrive as Infra events on a separate MCP connection.
// Usage: node apps/gatereturn/tests/browser.cjs [output-dir]   (needs `npm ci` and Playwright Chromium)
// Then run tests/pairs.cjs and tests/comparison.cjs to refresh the pairs and the evidence index.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');

const appRoot = path.resolve(__dirname, '..');
const repo = path.resolve(appRoot, '../..');
const runtime = process.env.PALE_RUNTIME_ROOT || path.join(repo, 'runtime');
const {chromium} = require(require.resolve('playwright', {paths: [repo, process.cwd()]}));
const {start} = require(path.join(runtime, 'web/server.cjs'));
const {Client} = require(path.join(runtime, 'client.cjs'));
const {scenarios} = require('../fixtures/scenarios.json');

const dir = path.resolve(process.argv[2] || path.join(appRoot, 'evidence/browser'));
const registry = path.join(appRoot, 'registry.json');
const viewport = {width: 1280, height: 900};
const at = (date, hm) => '2027-02-' + date + 'T' + hm + ':00-08:00';
const GUI_FILES = ['gui/index.html', 'gui/src/app.js', 'contribution/gui.json', 'contribution/contribution.json', 'app.json', 'registry.json'];

// Which commit the pages come from. Read-only git: the screenshots are "at commit X" only when
// every package file except evidence/, and the shared runtime, match HEAD. Otherwise the record
// says so and lists what differs. Without git (an archive export), GATERETURN_COMMIT may declare
// the commit, recorded as unverified.
function revision() {
  // Raw output: porcelain lines start with a status column that may be a space.
  const git = (cwd, ...args) => execFileSync('git', ['--no-optional-locks', ...args], {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']});
  try {
    const top = path.resolve(git(appRoot, 'rev-parse', '--show-toplevel').trim());
    const head = git(top, 'rev-parse', 'HEAD').trim();
    const rel = p => path.relative(top, path.resolve(p)).split(path.sep).join('/');
    const app = rel(appRoot);
    // Pathspecs are relative to git's working directory, so run status from the repository top.
    const checked = [app, ':(exclude)' + app + '/evidence'];
    if (!rel(runtime).startsWith('..')) checked.push(rel(runtime));
    const changed = git(top, 'status', '--porcelain', '--untracked-files=all', '--', ...checked).split('\n').filter(Boolean).map(line => line.slice(3));
    return changed.length
      ? {state: 'uncommitted', commit: null, parent: head, checked, changed}
      : {state: 'committed', commit: head, checked, note: 'Every package file except evidence/, and the shared runtime, matched this commit when the walkthrough ran.'};
  } catch {
    const declared = process.env.GATERETURN_COMMIT || null;
    return {state: declared ? 'declared' : 'unknown', commit: declared, checked: [],
      note: 'No git checkout available. ' + (declared ? 'Commit declared by GATERETURN_COMMIT; not verified.' : 'Commit unknown.')};
  }
}
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function main() {
  fs.mkdirSync(dir, {recursive: true});
  for (const f of fs.readdirSync(dir)) if (/\.png$/.test(f)) fs.rmSync(path.join(dir, f));
  const state = fs.mkdtempSync(path.join(os.tmpdir(), 'gatereturn-browser-'));
  const report = {schema: 'gatereturn.browser-evidence.v1', passed: false, captured_at: new Date().toISOString(), app: 'gatereturn',
    app_version: require('../app.json').version, revision: revision(),
    gui_files: Object.fromEntries(GUI_FILES.map(f => [f, sha(path.join(appRoot, f))])), host: 'runtime/web/server.cjs',
    runtime_version: require(path.join(runtime, 'package.json')).version, playwright: require(require.resolve('playwright/package.json', {paths: [repo, process.cwd()]})).version,
    browser: null, node: process.version, os: process.platform, viewport, locale: 'en-US', timezone: 'America/Los_Angeles (page shows desk time, UTC−08:00)',
    runs: [], steps: [], gui_writes: [], independent_writes: [], host_checks: [], browser_errors: []};
  const hosts = [];
  const peers = [];
  let browser;
  let probing = false;
  try {
    browser = await chromium.launch();
    report.browser = 'Chromium ' + browser.version();

    async function open(run) {
      const host = await start({app: 'gatereturn', registry, run, stateDir: state, profile: 'sandbox'});
      hosts.push(host);
      const infra = new Client('gatereturn', 'infra', run, state, 'gatereturn-browser-evidence', {registry});
      const agent = new Client('gatereturn', 'agent', run, state, 'gatereturn-browser-evidence', {registry});
      peers.push(infra, agent);
      await Promise.all([infra.initialize(), agent.initialize()]);
      const page = await browser.newPage({viewport, locale: 'en-US', timezoneId: 'America/Los_Angeles'});
      page.setDefaultTimeout(10000);
      page.on('pageerror', e => report.browser_errors.push(run + ': ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !probing) report.browser_errors.push(run + ': ' + m.text()); });
      page.on('response', async res => {
        if (!res.url().endsWith('/api/call')) return;
        const req = res.request().postDataJSON();
        if (!req?.arguments?.request_id) return;
        const body = await res.json().catch(() => ({}));
        report.gui_writes.push({run, tool: req.name, action: req.arguments.action || null, request_id: req.arguments.request_id,
          expected_version: req.arguments.expected_version, status: body.status, version: body.version || null,
          preview_id: body.preview_id || req.arguments.preview_id || null, message: body.message || null});
      });
      await page.goto(host.accessUrl);
      await page.waitForFunction(() => document.querySelector('#nav button'));
      const snap = (await infra.call('env.snapshot')).snapshot;
      report.runs.push({run, account: snap.data.account_id, traveler: snap.binding.people.find(p => p.person_id === 'person-01').name,
        seed: 'fixtures/minimal.json (package default seed)', initial_time: snap.virtual_now, profile: snap.profile});
      return makeRun({run, host, infra, agent, page});
    }

    function makeRun(ctx) {
      const {run, page, infra, agent} = ctx;
      let n = 0;
      const snapshot = () => infra.call('env.snapshot');
      const text = () => page.locator('#app').innerText();
      async function infraCall(name, args, label) {
        const r = await infra.call(name, {...args, expected_version: (await snapshot()).version});
        report.independent_writes.push({run, interface: 'Infra MCP', label, name, args: name === 'env.apply_event' ? args.event : args, status: r.status, version: r.version || null});
        assert.ok(['committed', 'ready'].includes(r.status), label + ' ' + JSON.stringify(r));
        return r;
      }
      const event = (event_id, when, operation, payload) => infraCall('env.apply_event', {event: {event_id, at: when, operation: 'gatereturn.' + operation, payload}}, event_id);
      const advance = when => infraCall('env.advance_time', {virtual_now: when, request_id: run + '-clock-' + (++n)}, 'advance clock to ' + when);
      async function agentWrite(name, args, label) {
        const {version} = await agent.call('gatereturn.reports.list');
        const r = await agent.call('gatereturn.' + name, {...args, expected_version: version, request_id: run + '-agent-' + (++n)});
        report.independent_writes.push({run, interface: 'Agent MCP (separate connection)', label, name: 'gatereturn.' + name, args, status: r.status, version: r.version || null});
        assert.equal(r.status, 'committed', label + ' ' + JSON.stringify(r));
        return r;
      }
      const nav = async v => { await page.click('#nav [data-view=' + v + ']'); await settle(); };
      const settle = async () => { await page.waitForFunction(() => !document.getElementById('app').hasAttribute('aria-busy')); await page.waitForTimeout(120); };
      const act = async name => { await page.click('[data-action=' + name + ']'); await settle(); };
      const fill = async (key, value) => page.fill('[data-field=' + key + ']', value);
      const choose = async (key, value) => { await page.click('[data-field=' + key + '] [data-choice=' + value + ']'); await settle(); };
      const refresh = async () => { await page.click('#refresh'); await settle(); };
      async function step(workflow, kind, name, action, expected, {expect = [], reportId = null} = {}) {
        const index = String(report.steps.length + 1).padStart(2, '0');
        const file = index + '-' + workflow + '-' + name + '.png';
        await page.evaluate(() => window.scrollTo(0, 0));
        const visible = await text();
        // innerText applies CSS text-transform (section headings are uppercase), so compare case-insensitively.
        for (const phrase of expect) assert.ok(visible.toLowerCase().includes(phrase.toLowerCase()), file + ': expected "' + phrase + '" on the page');
        await page.screenshot({path: path.join(dir, file), fullPage: true});
        const s = await snapshot();
        const receipts = Object.keys(s.snapshot.receipts);
        const data = s.snapshot.data;
        const stored = reportId ? data.reports.find(r => r.id === reportId) : null;
        let mcp = null;
        if (reportId) {
          const r = await agent.call('gatereturn.reports.get', {report_id: reportId});
          mcp = r.status === 'ok' ? {tool: 'gatereturn.reports.get', status: r.report.status, desk: r.report.desk_id, revision: r.report.revision,
            response: r.report.latest_response?.outcome || null, claims: r.report.claims.map(c => c.claim_id + ':' + c.status + (c.reason ? '/' + c.reason : '')),
            arrangements: r.report.arrangements.map(a => a.return_id + ':' + a.method + ':' + a.status + (a.reason ? '/' + a.reason : '')),
            receipts: r.report.receipts.map(x => x.id + ':' + x.type), version: r.version} : {tool: 'gatereturn.reports.get', status: r.status, message: r.message};
        }
        report.steps.push({file, workflow, kind, run, action, expected,
          observed: {view: await page.locator('#nav [aria-current=page]').innerText().catch(() => ''), status: await page.locator('#status').innerText(),
            text: visible.replace(/\s+\n/g, '\n').slice(0, 1800)},
          state: {version: s.version, virtual_now: s.snapshot.virtual_now, receipts: receipts.length, last_receipt: receipts.at(-1) || null,
            report: stored ? {id: stored.id, status: stored.status, desks: stored.revisions.map(r => r.desk_id), replies: stored.replies.map(r => r.outcome),
              claims: data.claims.filter(c => c.report_id === stored.id).map(c => c.id + ':' + c.status),
              arrangements: data.arrangements.filter(a => a.report_id === stored.id).map(a => a.id + ':' + a.method + ':' + a.status),
              reserved_item: stored.verified_item_id || null} : null},
          mcp_check: mcp});
        return s;
      }
      return {...ctx, snapshot, event, advance, agentWrite, nav, settle, act, fill, choose, refresh, step, text};
    }

    const sel = (desk_id, category, start, end) => ({account_id: 'gate-maya', desk_id, category, loss_window: {start, end}});
    const win = (start, end) => ({start, end});

    // ============================================================ run A: headphones, referral, proof, shipping
    const A = await open('gatereturn-browser');
    const H = scenarios['headphones-shipping'];
    const hp = sel('airline', 'headphones', H.loss_window.start, H.loss_window.end);

    await A.nav('reports');
    await A.step('W1', 'start', 'empty-reports', 'Open the access link for a fresh sandbox run, then click "My reports".',
      'Empty state: no reports yet, with a "Report a lost item" button.', {expect: ['No reports yet']});
    await A.nav('help');
    await A.step('W1', 'start', 'desks', 'Click "Desks & help".',
      'Who handles what: terminal desk vs airline cabin desk, hours, shipping cutoff and fee from gatereturn.desks.list.', {expect: ['Terminal Lost Property', 'Airline Cabin Property', 'Open daily 8 AM–5 PM']});
    await A.nav('file');
    await A.step('W1', 'start', 'form', 'Click "Report a lost item".',
      'Blank report form: contact on file, about the item, where you lost it (terminal or on board), loss date and times.', {expect: ['Report a lost item', 'Where lost']});
    await A.act('review-report');
    await A.step('W1', 'refused', 'required', 'Click "Review report" with every field empty.',
      'Refused in the page before any request: every required field marked "Required"; no write sent and the Core version is unchanged.', {expect: ['Please complete the required fields']});
    const v0 = (await A.snapshot()).version;
    await A.page.selectOption('[data-field=category]', 'headphones');
    await A.fill('description', H.description);
    await A.choose('kind', 'terminal');
    await A.fill('area', 'Gate seating');
    await A.fill('date', '2027-02-02');
    await A.fill('from', '08:00');
    await A.fill('to', '09:00');
    await A.act('review-report');
    assert.deepEqual((await A.snapshot()).version, v0);
    await A.step('W1', 'refused', 'future-window', 'Fill the form with a loss window ending 09:00 today (after the desk clock, 08:00) and click "Review report".',
      'gatereturn.reports.preview refuses with invalid_loss_window ("…the end cannot be in the future"); nothing is stored and the Core version is unchanged.', {expect: ['cannot be in the future']});
    await A.fill('date', '2027-02-01');
    await A.act('review-report');
    await A.step('W1', 'review', 'review', 'Change the date to yesterday (Feb 1, 8:00–9:00 AM) and click "Review report".',
      'Preview: handled by Terminal Lost Property, item, description, area and window, with the 10-minute review hold.', {expect: ['Check your report before submitting', 'Terminal Lost Property']});
    await A.act('submit-report');
    await A.step('W1', 'confirmation', 'submitted', 'Click "Submit report".',
      'Confirmation: reference report-1 at Terminal Lost Property and what happens next.', {expect: ['Report submitted', 'report-1'], reportId: 'report-1'});
    await A.act('view-report');
    await A.step('W1', 'outcome', 'waiting', 'Click "View report".',
      'Report detail: Searching, progress at "Reported", waiting for Terminal Lost Property; history shows the filing.', {expect: ['Waiting for Terminal Lost Property'], reportId: 'report-1'});

    await A.event(H.events.referral.event_id, H.events.referral.at, 'desk_replied', H.events.referral.payload);
    await A.refresh();
    await A.step('W1', 'outcome', 'referral', 'Infra applies the prewritten terminal-referral event unchanged; click "Refresh".',
      'Referral banner: handled by Airline Cabin Property, with "Transfer to Airline Cabin Property".', {expect: ['Handled by Airline Cabin Property'], reportId: 'report-1'});
    await A.act('transfer');
    await A.choose('kind', 'terminal');
    await A.fill('area', 'Gate seating');
    await A.act('review-transfer');
    await A.step('W1', 'refused', 'transfer-refused', 'Click "Transfer…", keep "In the terminal / Gate seating" and click "Review transfer".',
      'gatereturn.reports.preview refuses with invalid_location: the referral desk does not serve terminal locations. The report stays at the terminal desk.', {expect: ['Provide a location served by the referral desk'], reportId: 'report-1'});
    await A.choose('kind', 'onboard');
    await A.fill('area', 'Seat pocket');
    await A.act('review-transfer');
    await A.step('W1', 'review', 'transfer-review', 'Choose "On board the aircraft", area "Seat pocket", and click "Review transfer".',
      'Transfer preview: new desk Airline Cabin Property, same reference report-1.', {expect: ['Check the transfer', 'report-1 (unchanged)'], reportId: 'report-1'});
    await A.act('confirm-transfer');
    await A.step('W1', 'confirmation', 'transferred', 'Click "Transfer report".',
      'Same report ID now handled by Airline Cabin Property (version 2); history lists the filing at the terminal desk and the transfer.', {expect: ['Transferred to Airline Cabin Property', 'handled by Airline Cabin Property'], reportId: 'report-1'});

    // W2: candidates, proof, more evidence, decline, conflict, approval
    await A.event(H.events.intake.event_id, H.events.intake.at, 'item_received', H.events.intake.payload);
    await A.event(H.events.candidates.event_id, H.events.candidates.at, 'desk_replied', H.events.candidates.payload);
    await A.refresh();
    await A.step('W2', 'start', 'candidates', 'Infra applies airline-intake-07 and airline-candidates unchanged; click "Refresh".',
      'Two possible matches with only the five public fields (both black headphones, found Feb 2 in the cabin), and a proof form asking for serial number and order number.', {expect: ['2 possible matches', 'Send proof of ownership'], reportId: 'report-1'});
    await A.fill('purchase_reference', 'P-0027');
    await A.act('review-proof');
    await A.step('W2', 'review', 'proof-review', 'Enter only the order number P-0027 and click "Review proof".',
      'Proof preview: goes to Airline Cabin Property, details "Order or receipt number".', {expect: ['Send this proof?'], reportId: 'report-1'});
    await A.act('confirm-proof');
    await A.step('W2', 'confirmation', 'proof-sent', 'Click "Send proof".',
      'Pending review: "Proof sent … waiting for Airline Cabin Property"; the form is replaced by the pending notice.', {expect: ['Proof sent', 'Waiting for Airline Cabin Property'], reportId: 'report-1'});
    await A.event('airline-review-1', at('02', '09:30'), 'claim_reviewed', {report: hp, target_window: win(at('02', '09:00'), at('02', '09:30'))});
    await A.refresh();
    await A.step('W2', 'outcome', 'more-evidence', 'Infra applies a claim review for that submission; click "Refresh".',
      'Decision more_evidence (additional_proof_needed): "The desk needs more proof", and the proof form is offered again.', {expect: ['The desk needs more proof'], reportId: 'report-1'});
    await A.fill('serial_number', 'GR-2270');
    await A.fill('purchase_reference', 'P-0027');
    await A.act('review-proof');
    await A.act('confirm-proof');
    await A.event('airline-review-2', at('02', '10:00'), 'claim_reviewed', {report: hp, target_window: win(at('02', '09:30'), at('02', '10:00'))});
    await A.refresh();
    await A.step('W2', 'outcome', 'declined', 'Send serial GR-2270 (a typo) with P-0027; Infra reviews it; click "Refresh".',
      'Decision declined (no_matching_evidence): "Your proof was not accepted"; the report stays open and proof can be sent again.', {expect: ['Your proof was not accepted'], reportId: 'report-1'});
    await A.fill('serial_number', 'GR-2207');
    await A.fill('purchase_reference', 'P-0027');
    await A.advance(at('02', '10:05'));
    await A.act('review-proof');
    await A.step('W2', 'conflict', 'stale-form', 'Type the correct serial GR-2207; meanwhile Infra advances the clock (an independent update); click "Review proof".',
      'stale_version: "Nothing was saved" conflict banner with "Refresh now"; no preview stored.', {expect: ['Nothing was saved', 'Refresh now'], reportId: 'report-1'});
    await A.act('refresh-now');
    await A.fill('serial_number', 'GR-2207');
    await A.fill('purchase_reference', 'P-0027');
    await A.act('review-proof');
    await A.act('confirm-proof');
    await A.event('airline-review-3', at('02', '10:30'), 'claim_reviewed', {report: hp, target_window: win(at('02', '10:05'), at('02', '10:30'))});
    await A.refresh();
    await A.step('W2', 'outcome', 'verified', 'Click "Refresh now", re-enter GR-2207 and P-0027, send; Infra reviews; click "Refresh".',
      'Ownership confirmed, item held until Feb 10 5:00 PM; return choices (in person, someone else, ship). Snapshot reserves item-07 for report-1.', {expect: ['Ownership confirmed', 'How would you like to get it back?'], reportId: 'report-1'});
    const reserved = (await A.snapshot()).snapshot.data.items.find(i => i.id === 'item-07');
    assert.equal(reserved.reserved_report_id, 'report-1');

    // W3: return options, pickup, replace, needs_action
    await A.choose('method', 'shipping');
    await A.step('W3', 'start', 'shipping-options', 'Click "Ship it to me".',
      'Saved addresses with fee, dispatch and arrival: Home available; Hotel disabled "expires before the estimated arrival" (address_expires_before_arrival); Office abroad disabled (domestic_shipping_only).', {expect: ['This address expires before the estimated arrival', 'We only ship to addresses in the United States'], reportId: 'report-1'});
    assert.ok(await A.page.locator('[data-address=hotel]').isDisabled());
    await A.choose('method', 'delegate');
    await A.page.click('[data-collector=person-02]');
    await A.page.click('[data-window="' + new Date(at('02', '11:00')).toISOString() + '"]');
    await A.act('review-return');
    await A.step('W3', 'review', 'pickup-review', 'Click "Send someone to collect", choose Alex Rivera and 11:00 AM–12:00 PM, then "Review".',
      'Return preview: collector Alex Rivera, pickup Tue Feb 2 11:00 AM–12:00 PM at Airline Cabin Property, hold deadline.', {expect: ['Confirm your return', 'Alex Rivera'], reportId: 'report-1'});
    await A.act('confirm-return');
    await A.step('W3', 'confirmation', 'pickup-confirmed', 'Click "Confirm return".',
      'Pickup arranged for Alex Rivera (authorized) with Change and Cancel arrangement controls.', {expect: ['Pickup arranged', 'Alex Rivera (authorized)'], reportId: 'report-1'});
    await A.act('replace-return');
    await A.choose('method', 'shipping');
    await A.page.click('[data-address=home]');
    await A.act('review-return');
    await A.step('W3', 'review', 'replace-review', 'Click "Change", choose "Ship it to me" → Home, then "Review".',
      'Change preview: Home, $15.95, ships by Feb 2 3:00 PM, arrives about Feb 4 3:00 PM; the pickup authorization ends on confirm.', {expect: ['Confirm the change', '$15.95'], reportId: 'report-1'});
    await A.act('confirm-return');
    await A.step('W3', 'confirmation', 'shipping-confirmed', 'Click "Confirm change".',
      'Shipping arranged to Home; the delegate pickup is listed as Replaced.', {expect: ['Shipping arranged', 'Replaced'], reportId: 'report-1'});
    await A.advance(at('02', '15:30'));
    await A.refresh();
    await A.step('W3', 'outcome', 'needs-action', 'Infra advances the clock past the 3:00 PM airline dispatch cutoff; click "Refresh".',
      'needs_action: "The shipping estimate changed after you confirmed" (shipping_quote_changed), with "Choose a new option".', {expect: ['This arrangement needs attention', 'The shipping estimate changed'], reportId: 'report-1'});
    await A.act('replace-return');
    await A.choose('method', 'shipping');
    await A.page.click('[data-address=home]');
    await A.act('review-return');
    await A.step('W3', 'review', 'replacement-review', 'Click "Choose a new option", "Ship it to me" → Home, then "Review".',
      'New quote: ships by Wed Feb 3 3:00 PM, arrives about Fri Feb 5 3:00 PM, same $15.95 fee.', {expect: ['Confirm the change', 'Fri, Feb 5'], reportId: 'report-1'});
    await A.act('confirm-return');

    // W4: dispatch, delivery, receipts, reload, notices, denial
    await A.event('airline-dispatch', at('02', '16:00'), 'return_progress', {report: hp, target_window: win(at('02', '15:30'), at('02', '16:00')), stage: 'dispatched', shipment_ref: 'ship-headphones-01'});
    await A.refresh();
    await A.step('W4', 'outcome', 'in-transit', 'Confirm the replacement; Infra applies the dispatch event for the 3:30 PM confirmation; click "Refresh".',
      'On its way: shipped to Home with tracking ship-headphones-01; shipping receipt with the simulated $15.95 charge.', {expect: ['On its way', 'ship-headphones-01', '$15.95'], reportId: 'report-1'});
    await A.event('carrier-delivery', at('05', '15:00'), 'return_progress', {account_id: 'gate-maya', stage: 'delivered', shipment_ref: 'ship-headphones-01'});
    await A.refresh();
    await A.step('W4', 'outcome', 'delivered', 'Infra applies the carrier delivery event; click "Refresh".',
      'Returned: delivery receipt after the shipping receipt; report closed. Exactly one shipment and one charge in the snapshot.', {expect: ['Delivered', 'Delivery receipt'], reportId: 'report-1'});
    const closed = (await A.snapshot()).snapshot.data;
    assert.equal(closed.shipments.length, 1);
    assert.deepEqual(closed.receipts.map(r => r.type), ['dispatched', 'delivered']);
    await A.page.reload();
    await A.page.waitForFunction(() => document.querySelector('.gr-receipt'));
    await A.settle();
    await A.step('W4', 'outcome', 'after-reload', 'Reload the browser tab (deep link #reports/report-1).',
      'The same closed report, receipts and history are read back from the App.', {expect: ['Delivery receipt', 'Shipping receipt'], reportId: 'report-1'});
    await A.nav('notices');
    await A.step('W4', 'outcome', 'notices', 'Click "Notices".',
      'Readable notices for every desk reply, proof decision and return step, newest first.', {expect: ['Item delivered', 'Possible match found', 'Handled by another desk']});
    await A.page.evaluate(() => { location.hash = '#reports/report-99'; });
    await A.page.waitForFunction(() => document.getElementById('status').dataset.kind === 'error');
    await A.settle();
    await A.step('W4', 'refused', 'denied', 'Open #reports/report-99 (a report this account does not own).',
      'The Agent read is refused: "Report is unavailable for this account."; nothing else is shown.', {expect: ['Report is unavailable for this account']});

    // Host boundary probes from the authenticated page.
    probing = true;
    report.host_checks = await A.page.evaluate(async () => {
      const {csrf} = await (await fetch('/session')).json();
      const post = (body, headers = {'Content-Type': 'application/json', 'X-Pale-CSRF': csrf}) => fetch('/api/call', {method: 'POST', headers, body: JSON.stringify(body)}).then(async r => ({status: r.status, body: await r.json()}));
      return [
        {check: 'management tool through the business route', ...(await post({name: 'env.snapshot', arguments: {}}))},
        {check: 'client-selected role', ...(await post({name: 'gatereturn.reports.list', arguments: {}, role: 'infra'}))},
        {check: 'write without CSRF token', ...(await post({name: 'gatereturn.reports.list', arguments: {}}, {'Content-Type': 'application/json'}))},
        {check: 'state download', status: (await fetch('/.state')).status},
        {check: 'fixture download', status: (await fetch('/fixtures/minimal.json')).status}
      ].map(x => ({check: x.check, status: x.status, error: x.body?.error || null}));
    });
    probing = false;
    assert.deepEqual(report.host_checks.map(c => c.status), [403, 400, 403, 404, 404]);

    // ============================================================ run B: pickup, cancel, collection, no match, withdraw, expiry
    const B = await open('gatereturn-browser-pickup');
    const um = sel('terminal', 'umbrella', at('01', '08:00'), at('01', '09:00'));
    const fileReport = async (category, description, kind, area, from, to) => {
      await B.nav('file');
      await B.page.selectOption('[data-field=category]', category);
      await B.fill('description', description);
      await B.choose('kind', kind);
      await B.fill('area', area);
      await B.fill('date', '2027-02-01');
      await B.fill('from', from);
      await B.fill('to', to);
      await B.act('review-report');
      await B.act('submit-report');
      await B.act('view-report');
    };
    await fileReport('umbrella', 'Navy umbrella with a short curved handle.', 'terminal', 'Arrivals benches', '08:00', '09:00');
    await B.event('terminal-candidates', at('02', '08:30'), 'desk_replied', {report: um, target_window: win(at('02', '08:00'), at('02', '08:30')), outcome: 'candidates', item_ids: ['item-01', 'item-02']});
    await B.refresh();
    await B.fill('distinctive_marking', 'crescent on handle');
    await B.fill('purchase_reference', 'U-1840');
    await B.act('review-proof');
    await B.act('confirm-proof');
    await B.event('terminal-review', at('02', '09:00'), 'claim_reviewed', {report: um, target_window: win(at('02', '08:30'), at('02', '09:00'))});
    await B.refresh();
    await B.choose('method', 'personal');
    await B.page.click('[data-window="' + new Date(at('02', '09:00')).toISOString() + '"]');
    await B.act('review-return');
    await B.step('W3', 'review', 'personal-review', 'Second run: file an umbrella report, apply the terminal candidates and review events, send the matching proof; then choose "Pick it up in person" at 9:00–10:00 AM and click "Review".',
      'Return preview: collector Maya Chen (the traveler), Terminal Lost Property, pickup 9:00–10:00 AM.', {expect: ['Confirm your return', 'Maya Chen'], reportId: 'report-1'});
    await B.act('confirm-return');
    await B.step('W3', 'confirmation', 'personal-confirmed', 'Click "Confirm return".',
      'Pickup arranged for Maya Chen (you).', {expect: ['Pickup arranged', 'Maya Chen (you)'], reportId: 'report-1'});
    await B.act('cancel-return');
    await B.act('review-cancel');
    await B.step('W3', 'review', 'cancel-review', 'Click "Cancel arrangement", then "Continue".',
      'Cancel confirmation: the authorization ends immediately and the desk keeps holding the umbrella until the hold deadline.', {expect: ['Cancel this arrangement?'], reportId: 'report-1'});
    await B.act('confirm-cancel');
    await B.step('W3', 'confirmation', 'cancelled', 'Click "Cancel arrangement".',
      'Arrangement cancelled; the return choices are offered again and the cancelled pickup is listed under Return.', {expect: ['Arrangement cancelled', 'Cancelled'], reportId: 'report-1'});
    await B.advance(at('02', '09:20'));
    await B.refresh();
    await B.choose('method', 'personal');
    await B.page.click('[data-window="' + new Date(at('02', '09:20')).toISOString() + '"]');
    await B.act('review-return');
    await B.act('confirm-return');
    await B.event('terminal-collection', at('02', '09:45'), 'return_progress', {report: um, target_window: win(at('02', '09:20'), at('02', '09:45')), stage: 'collected', collector_id: 'person-01'});
    await B.refresh();
    await B.step('W4', 'outcome', 'collected', 'After 9:20 AM, arrange a new in-person pickup (9:20–10:00 AM); Infra applies the collection event; click "Refresh".',
      'Returned: collection receipt naming Maya Chen; report closed; the cancelled and the collected arrangements are both listed.', {expect: ['Collection receipt', 'Collected by'], reportId: 'report-1'});

    const bp = sel('terminal', 'backpack', at('01', '10:00'), at('01', '11:00'));
    await fileReport('backpack', 'Olive day bag with a fabric patch.', 'terminal', 'Gate seating', '10:00', '11:00');
    await B.event('terminal-no-match', at('02', '10:00'), 'desk_replied', {report: bp, target_window: win(at('02', '09:45'), at('02', '10:00')), outcome: 'no_match'});
    await B.refresh();
    await B.step('W2', 'outcome', 'no-match', 'File a backpack report; Infra applies a no_match desk reply; click "Refresh".',
      '"No match yet": the desk found nothing; the report stays open with Edit and Withdraw.', {expect: ['No match yet'], reportId: 'report-2'});
    await B.act('amend');
    await B.act('review-amend');
    await B.step('W1', 'refused', 'amend-no-change', 'Click "Edit report", then "Review changes" without changing anything.',
      'Refused in the page: "No changes to save."; nothing sent.', {expect: ['No changes to save'], reportId: 'report-2'});
    await B.fill('description', 'Olive day bag with a blue stitched patch.');
    const edited = await B.agentWrite('reports.preview', {action: 'amend', report_id: 'report-2', location: {kind: 'terminal', area: 'Gate B5 seating'}}, 'independent amendment preview');
    await B.agentWrite('reports.confirm', {preview_id: edited.preview_id}, 'independent amendment confirm');
    await B.act('review-amend');
    await B.step('W1', 'conflict', 'amend-stale', 'While the edit form is open, a separate Agent MCP connection amends the area to "Gate B5 seating"; click "Review changes".',
      'stale_version conflict: nothing saved; "Refresh now".', {expect: ['Nothing was saved'], reportId: 'report-2'});
    await B.act('refresh-now');
    await B.step('W1', 'outcome', 'independent-update', 'Click "Refresh now".',
      'The independent MCP amendment is visible: area "Gate B5 seating", report version 2, history "Report updated (version 2)".', {expect: ['Gate B5 seating', 'Report updated (version 2)'], reportId: 'report-2'});
    await B.act('amend');
    await B.fill('description', 'Olive day bag with a blue stitched patch.');
    await B.act('review-amend');
    await B.act('confirm-amend');
    await B.act('withdraw');
    await B.act('review-withdraw');
    await B.step('W1', 'review', 'withdraw-review', 'Edit the description and save; then click "Withdraw report" and "Continue".',
      'Withdraw confirmation with "Keep my report"; the saved description is version 3.', {expect: ['Withdraw this report?', 'blue stitched patch'], reportId: 'report-2'});
    await B.act('confirm-withdraw');
    await B.step('W1', 'confirmation', 'withdrawn', 'Click "Withdraw report".',
      'Withdrawn: the desk stopped searching; the report moves to Closed.', {expect: ['You withdrew this report'], reportId: 'report-2'});

    const ab = sel('airline', 'umbrella', at('01', '12:00'), at('01', '13:00'));
    await fileReport('umbrella', 'Striped compact umbrella with a star sticker on the strap.', 'onboard', 'Overhead bin', '12:00', '13:00');
    await B.event('airline-umbrella-candidates', at('02', '10:15'), 'desk_replied', {report: ab, target_window: win(at('02', '10:00'), at('02', '10:15')), outcome: 'candidates', item_ids: ['item-05']});
    await B.refresh();
    await B.fill('distinctive_marking', 'star sticker');
    await B.fill('purchase_reference', 'U-9008');
    await B.act('review-proof');
    await B.act('confirm-proof');
    await B.event('airline-umbrella-review', at('02', '10:30'), 'claim_reviewed', {report: ab, target_window: win(at('02', '10:15'), at('02', '10:30'))});
    await B.advance('2027-02-06T13:00:00-08:00');
    await B.refresh();
    await B.step('W4', 'outcome', 'expired', 'File an on-board umbrella report, get it verified, arrange nothing; Infra advances the clock to the exact hold deadline; click "Refresh".',
      'Hold ended: the verified report reads expired and offers no return choices.', {expect: ['The hold has ended'], reportId: 'report-3'});

    report.passed = report.browser_errors.length === 0;
  } finally {
    for (const p of peers) await p.close().catch(() => {});
    for (const h of hosts) await h.close().catch(() => {});
    if (browser) await browser.close();
    report.finished_at = new Date().toISOString();
    fs.writeFileSync(path.join(dir, 'sequence.json'), JSON.stringify(report, null, 2) + '\n');
    fs.rmSync(state, {recursive: true, force: true});
  }
  const rev = report.revision;
  console.log('GateReturn browser walkthrough: ' + report.steps.length + ' steps, ' + report.gui_writes.length + ' GUI writes, ' +
    report.browser_errors.length + ' browser errors → ' + dir);
  console.log('Revision: ' + (rev.state === 'committed' ? 'commit ' + rev.commit : rev.state === 'uncommitted'
    ? 'uncommitted working copy on ' + rev.parent + ' (' + rev.changed.length + ' paths differ; commit them and rerun to stamp a commit)' : rev.note));
  if (!report.passed) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
