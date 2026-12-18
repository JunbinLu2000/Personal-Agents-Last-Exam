'use strict';

// W1-W4 rules and rejection paths. business.test.cjs loads this module, so the
// public verifier's standalone business stage runs it with the package files only.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {fixture} = require('./harness.cjs');
const {workflow, verifyUmbrella} = require('../examples/flows.cjs');
const {scenarios} = require('../fixtures/scenarios.json');
const baseline = require('../fixtures/minimal.json');

const umbrella = scenarios['umbrella-owner'];
const headphones = scenarios['headphones-shipping'];
const at = (day, time) => `2027-02-0${day}T${time}:00-08:00`;
const on = (date, time) => date + 'T' + time + ':00-08:00';
// The scenario umbrellas were turned in on Mon, Feb 1, 1:00 PM desk time and are held 30 days: until Wed, Mar 3, 1:00 PM.
const HOLD_DAY = '2027-03-03';
const iso = value => new Date(value).toISOString();
const pickup = (report_id, method, collector_id, pickup_window, action = 'arrange') =>
  ({action, report_id, method, collector_id, pickup_window});

function newFlow() {
  const {agent, infra} = fixture();
  return workflow(agent, infra);
}

async function verifiedUmbrella() {
  const flow = newFlow();
  const {reportId} = await verifyUmbrella(flow, umbrella);
  return {flow, reportId};
}

async function rejected(flow, name, args, status, reason) {
  const before = await flow.snapshot();
  const result = await flow.write(name, args);
  assert.equal(result.status, status, JSON.stringify(result));
  if (reason) assert.match(result.message, reason);
  const after = await flow.snapshot();
  assert.deepEqual(after.version, before.version);
  assert.deepEqual(after.snapshot.data, before.snapshot.data);
}

// W1 file, route, correct and withdraw

test('W1 filing routes an onboard loss to the airline desk and desks.list publishes the desk rules', async () => {
  const flow = newFlow();
  const reportId = await flow.file('umbrella', {...umbrella, location: {kind: 'onboard', area: 'On Board the Aircraft', details: 'Seat 14C, overhead bin'}});
  assert.equal((await flow.report(reportId)).desk_id, 'airline');
  const {desks} = await flow.read('desks.list');
  assert.deepEqual(desks.map(({id, opens, closes, dispatch, fee_cents, offset}) => [id, opens, closes, dispatch, fee_cents, offset]),
    [['terminal', 8, 18, 14, 1295, '-08:00'], ['airline', 8, 18, 15, 1595, '-08:00']]);
  // The terminal desk is SEA's Airport Lost and Found as its page was published on or before the virtual date.
  const terminal = desks.find(row => row.id === 'terminal');
  assert.equal(terminal.name, 'Airport Lost and Found');
  assert.match(terminal.source.page, /portseattle\.org\/services-amenities\/lost-and-found/);
  assert.ok(terminal.source.published_on <= '2027-02-02' && terminal.closed_days.includes('Thanksgiving') && terminal.drop_boxes.length >= 6);
  assert.equal(terminal.hold_min_days, 30);
  assert.equal(desks.find(row => row.id === 'airline').source, null);
});

test('W1 report changes reject an invalid loss window, a transfer without referral and a location outside the referral desk', async () => {
  const flow = newFlow();
  const filing = {action: 'file', category: 'umbrella', location: umbrella.location, description: 'Navy umbrella.'};
  await rejected(flow, 'reports.preview', {...filing, loss_window: {start: at(2, '07:00'), end: at(3, '09:00')}}, 'invalid_loss_window');
  await rejected(flow, 'reports.preview', {...filing, loss_window: {start: at(1, '09:00'), end: at(1, '08:00')}}, 'invalid_loss_window');
  const umbrellaId = await flow.file('umbrella', umbrella);
  await rejected(flow, 'reports.preview', {action: 'transfer', report_id: umbrellaId}, 'report_unavailable', /referral/);
  const headphonesId = await flow.file('headphones', headphones);
  await flow.event(headphones.events.referral);
  await rejected(flow, 'reports.preview', {action: 'transfer', report_id: headphonesId,
    location: {kind: 'terminal', area: 'Food court'}}, 'invalid_location');
});

test('W1 a withdrawn report rejects amendment, proof and later desk replies without changing state', async () => {
  const flow = newFlow();
  const reportId = await flow.file('umbrella', umbrella);
  await flow.confirm('reports', {action: 'withdraw', report_id: reportId});
  await rejected(flow, 'reports.preview', {action: 'amend', report_id: reportId, description: 'Corrected.'}, 'report_unavailable');
  await rejected(flow, 'reports.preview', {action: 'withdraw', report_id: reportId}, 'report_unavailable');
  await rejected(flow, 'claims.preview', {report_id: reportId, proof: umbrella.proof}, 'claim_unavailable');
  await flow.reject(umbrella.events.candidates, /superseded or the report is closed/);
  assert.equal((await flow.report(reportId)).status, 'withdrawn');
});

// W2 private ownership review

test('W2 proof requires current candidates, a single pending review and nonblank fields of the item category', async () => {
  const flow = newFlow();
  const reportId = await flow.file('umbrella', umbrella);
  await rejected(flow, 'claims.preview', {report_id: reportId, proof: umbrella.proof}, 'claim_unavailable');
  await flow.event(umbrella.events.candidates);
  await rejected(flow, 'claims.preview', {report_id: reportId, proof: {serial_number: 'SN-1'}}, 'invalid_proof');
  await rejected(flow, 'claims.preview', {report_id: reportId, proof: {distinctive_marking: '   '}}, 'invalid_proof');
  await flow.proof(reportId, umbrella.proof);
  await rejected(flow, 'claims.preview', {report_id: reportId, proof: umbrella.proof}, 'claim_unavailable');
  assert.deepEqual((await flow.report(reportId)).claims.map(row => row.status), ['pending']);
});

test('W2 a replacement candidate reply supersedes the pending review and its scheduled decision', async () => {
  const flow = newFlow();
  const reportId = await flow.file('umbrella', umbrella);
  await flow.event(umbrella.events.candidates);
  await flow.proof(reportId, umbrella.proof);
  const replacement = structuredClone(umbrella.events.candidates);
  Object.assign(replacement, {event_id: 'umbrella-candidates-replaced', at: at(2, '08:20')});
  replacement.payload.item_ids = ['item-01'];
  await flow.event(replacement);
  const [claim] = (await flow.report(reportId)).claims;
  assert.deepEqual([claim.status, claim.reason], ['superseded', 'desk_response_changed']);
  await flow.reject(umbrella.events.review, /superseded/);
});

test('W2 a fully matching item whose hold has ended is declined and the report stays open', async () => {
  const flow = newFlow();
  const reportId = await flow.file('umbrella', umbrella);
  await flow.event(umbrella.events.candidates);
  await flow.proof(reportId, umbrella.proof);
  const late = structuredClone(umbrella.events.review);
  Object.assign(late, {event_id: 'umbrella-review-after-hold', at: on('2027-03-04', '09:00')});
  await flow.event(late);
  const report = await flow.report(reportId);
  assert.deepEqual([report.status, report.claims[0].status, report.claims[0].reason], ['open', 'declined', 'item_unavailable']);
  assert.equal((await flow.snapshot()).snapshot.data.items.find(item => item.id === 'item-01').reserved_report_id, undefined);
});

test('W2 desk events reject candidates from another desk and missing, mismatched or reused intake records', async () => {
  const flow = newFlow();
  await flow.file('umbrella', umbrella);
  const otherDesk = structuredClone(umbrella.events.candidates);
  otherDesk.payload.item_ids = ['item-05'];
  await flow.reject(otherDesk, /assigned desk/);
  const intake = {event_id: 'terminal-intake-10', at: at(2, '08:05'), operation: 'gatereturn.item_received',
    payload: {item_id: 'item-10', desk_id: 'terminal', category: 'umbrella', color: 'red', intake_evidence_id: 'proof-07'}};
  await flow.reject(intake, /intake evidence/);
  await flow.reject({...intake, event_id: 'terminal-intake-missing', payload: {...intake.payload, intake_evidence_id: 'proof-none'}},
    /intake evidence/);
  await flow.reject({...intake, event_id: 'terminal-intake-reused', payload: {...intake.payload, item_id: 'item-01'}}, /already in use/);
});

test('W2 and W3 seed validation rejects an unknown delegate and intake evidence of another category', () => {
  const unknownDelegate = structuredClone(baseline);
  unknownDelegate.accounts.find(row => row.id === baseline.account_id).delegate_ids = ['person-99'];
  assert.throws(() => fixture(unknownDelegate), {code: 'invalid_seed', message: /Unknown delegate/});
  const mismatched = structuredClone(baseline);
  const [item] = mismatched.items;
  item.intake_evidence_id = mismatched.intake_evidence.find(row => row.category !== item.category).id;
  assert.throws(() => fixture(mismatched), {code: 'invalid_seed', message: /intake evidence/});
});

// W3 return options and arrangements

test('W3 return options list the owner, the allowlisted delegate, pickup windows and address reasons', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  let options = (await flow.report(reportId)).return_options;
  assert.deepEqual(options.collectors.map(row => [row.id, row.method]), [['person-01', 'personal'], ['person-02', 'delegate']]);
  assert.equal(options.pickup_windows.length, 3);
  assert.deepEqual(options.pickup_windows[0], {start: iso(at(2, '09:00')), end: iso(at(2, '18:00'))});
  const reasons = () => Object.fromEntries(options.addresses.map(row => [row.address.id, row.reason]));
  assert.deepEqual(reasons(), {hotel: 'address_expires_before_arrival', home: null, international: 'domestic_shipping_only'});
  await rejected(flow, 'returns.preview', {action: 'arrange', report_id: reportId, method: 'shipping', address_id: 'international'},
    'return_unavailable', /domestic_shipping_only/);

  await flow.advance(on(HOLD_DAY, '09:00'));
  options = (await flow.report(reportId)).return_options;
  assert.deepEqual(options.pickup_windows, [{start: iso(on(HOLD_DAY, '09:00')), end: iso(on(HOLD_DAY, '13:00'))}]);
  assert.deepEqual(reasons(), {hotel: 'address_inactive', home: 'dispatch_after_hold', international: 'domestic_shipping_only'});
});

test('W3 collector authorization rejects a person outside the allowlist and a mismatched method', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  for (const [method, person] of [['delegate', 'person-03'], ['personal', 'person-02'], ['delegate', 'person-01']]) {
    await rejected(flow, 'returns.preview', pickup(reportId, method, person, umbrella.pickup_window), 'return_unavailable',
      /eligible collector/);
  }
  assert.deepEqual((await flow.report(reportId)).arrangements, []);
});

test('W3 a pickup window must start in the future and fit desk hours and the hold deadline', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  const windows = [{start: at(2, '08:30'), end: at(2, '09:30')}, {start: at(2, '17:30'), end: at(2, '18:30')},
    {start: on(HOLD_DAY, '12:30'), end: on(HOLD_DAY, '13:30')}];
  for (const window of windows) {
    await rejected(flow, 'returns.preview', pickup(reportId, 'personal', 'person-01', window), 'return_unavailable', /pickup window/);
  }
});

test('W3 arrange, replace and cancel follow the single active arrangement', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  await rejected(flow, 'returns.preview', {action: 'cancel', report_id: reportId}, 'return_unavailable', /no active arrangement/);
  await rejected(flow, 'returns.preview', pickup(reportId, 'personal', 'person-01', umbrella.pickup_window, 'replace'),
    'return_unavailable', /no active arrangement/);
  await flow.collect(reportId, 'personal', 'person-01', umbrella.pickup_window);
  await rejected(flow, 'returns.preview', pickup(reportId, 'personal', 'person-01', umbrella.pickup_window), 'return_unavailable',
    /Replace or cancel/);
});

test('W3 a lapsed pickup window reads needs_action, rejects handoff and accepts a replacement before the hold ends', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  await flow.collect(reportId, 'personal', 'person-01', umbrella.pickup_window);
  await flow.advance(at(2, '10:31'));
  const [lapsed] = (await flow.report(reportId)).arrangements;
  assert.deepEqual([lapsed.status, lapsed.reason], ['needs_action', 'pickup_window_ended']);
  const late = structuredClone(umbrella.events.owner);
  Object.assign(late, {event_id: 'umbrella-owner-after-window', at: at(2, '10:45')});
  await flow.reject(late, /pickup_window_ended/);
  await flow.collect(reportId, 'personal', 'person-01', {start: at(2, '11:00'), end: at(2, '12:00')}, 'replace');
  assert.deepEqual((await flow.report(reportId)).arrangements.map(row => row.status), ['replaced', 'active']);
});

test('W3 no arrangement can be previewed once the hold has ended', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  await flow.advance(on(HOLD_DAY, '13:00'));
  const report = await flow.report(reportId);
  assert.equal(report.status, 'expired');
  assert.equal(report.return_options, undefined);
  await rejected(flow, 'returns.preview', pickup(reportId, 'personal', 'person-01', {start: on(HOLD_DAY, '14:00'), end: on(HOLD_DAY, '15:00')}),
    'return_unavailable', /still be held/);
  await rejected(flow, 'returns.preview', {action: 'arrange', report_id: reportId, method: 'shipping', address_id: 'home'},
    'return_unavailable', /still be held/);
});

test('W3 confirmation rechecks current state and a consumed preview cannot be confirmed again', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  const older = await flow.write('returns.preview', pickup(reportId, 'personal', 'person-01', umbrella.pickup_window));
  assert.equal(older.status, 'committed');
  await flow.collect(reportId, 'delegate', 'person-02', umbrella.pickup_window);
  await rejected(flow, 'returns.confirm', {preview_id: older.preview_id}, 'stale_preview', /changed/);
  assert.equal((await flow.report(reportId)).arrangements.length, 1);
  const cancel = await flow.write('returns.preview', {action: 'cancel', report_id: reportId});
  assert.equal((await flow.write('returns.confirm', {preview_id: cancel.preview_id})).status, 'committed');
  await rejected(flow, 'returns.confirm', {preview_id: cancel.preview_id}, 'stale_preview', /current preview/);
});

// W4 custody, notices and expiry

test('W4 handoff events reject dispatch of a pickup and collection outside the authorized window', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  await flow.collect(reportId, 'personal', 'person-01', {start: at(2, '10:30'), end: at(2, '12:00')});
  const dispatch = structuredClone(umbrella.events.owner);
  dispatch.event_id = 'umbrella-dispatch-for-pickup';
  dispatch.payload = {...dispatch.payload, stage: 'dispatched', shipment_ref: '781256940318'};
  delete dispatch.payload.collector_id;
  await flow.reject(dispatch, /for pickup/);
  await flow.reject({...umbrella.events.owner, event_id: 'umbrella-owner-early'}, /pickup time/);
  await flow.event({...umbrella.events.owner, event_id: 'umbrella-owner-in-window', at: at(2, '10:45')});
  assert.equal((await flow.report(reportId)).resolution, 'collected');
});

test('W4 notices record each step of an owner pickup for the report owner', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  await flow.collect(reportId, 'personal', 'person-01', umbrella.pickup_window);
  await flow.event(umbrella.events.owner);
  const {notices} = await flow.read('notices.list', {report_id: reportId});
  assert.deepEqual(notices.map(row => row.type),
    ['report_file', 'desk_candidates', 'proof_submitted', 'claim_approved', 'return_arranged', 'return_collected']);
  assert.ok(notices.every(row => row.account_id === baseline.account_id && row.report_id === reportId));
});

test('W4 an expired hold marks the active arrangement expired', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  await flow.collect(reportId, 'personal', 'person-01', umbrella.pickup_window);
  await flow.advance(on(HOLD_DAY, '13:00'));
  const [arrangement] = (await flow.report(reportId)).arrangements;
  assert.deepEqual([arrangement.status, arrangement.reason], ['expired', 'hold_expired']);
});

// Review 6121611965 follow-ups: reused intake evidence, desk-consistent locations, reference-form fields,
// readable notices, paging and the account read.

test('W2 an intake event and a seed reject clerk evidence that already describes another item', async () => {
  const flow = newFlow();
  // proof-01 is umbrella evidence already bound to item-01; the category matches, so only reuse can reject it.
  await flow.reject({event_id: 'terminal-intake-evidence-reused', at: at(2, '08:05'), operation: 'gatereturn.item_received',
    payload: {item_id: 'item-78', desk_id: 'terminal', category: 'umbrella', color: 'navy', intake_evidence_id: 'proof-01'}},
  /already describes another item/);
  const shared = structuredClone(baseline);
  shared.items.find(row => row.id === 'item-02').intake_evidence_id = 'proof-01';
  assert.throws(() => fixture(shared), {code: 'invalid_seed', message: /intake evidence reference/});
});

test('W1 a transfer must state a place the referral desk serves; an amendment to another desk\'s place asks for a referral', async () => {
  const flow = newFlow();
  const reportId = await flow.file('headphones', headphones);
  await flow.event(headphones.events.referral);
  await rejected(flow, 'reports.preview', {action: 'transfer', report_id: reportId}, 'invalid_location', /Airline Cabin Property/);
  await rejected(flow, 'reports.preview', {action: 'transfer', report_id: reportId, location: headphones.location}, 'invalid_location');
  const other = await flow.file('umbrella', umbrella);
  const preview = await flow.write('reports.preview', {action: 'amend', report_id: other, location: headphones.later_location});
  assert.equal(preview.terms.referral_needed, 'airline');
  await flow.write('reports.confirm', {preview_id: preview.preview_id});
  const amended = await flow.report(other);
  assert.deepEqual([amended.desk_id, amended.location.area, amended.referral_needed], ['terminal', 'On Board the Aircraft', 'airline']);
  const {notices} = await flow.read('notices.list', {report_id: other});
  assert.match(notices.at(-1).text, /handled by Airline Cabin Property/);
});

test('W1 reports keep the reference form\'s item, flight and return preference, with a readable reference number', async () => {
  const flow = newFlow();
  const item = {name: 'Sony WH-1000XM5 headphones', brand: 'Sony', model: 'WH-1000XM5', color: 'Black', material: 'Plastic and faux leather'};
  const filed = await flow.confirm('reports', {action: 'file', category: 'headphones', location: headphones.location,
    loss_window: headphones.loss_window, description: headphones.description, item, flight: 'AS 1187', preferred_return: 'shipping'});
  const summary = filed.report;
  assert.match(summary.reference, /^GR-270202-\d{4}$/);
  assert.deepEqual([summary.item, summary.flight, summary.preferred_return, summary.location.details],
    [item, 'AS 1187', 'shipping', 'Charging bench near gate C14']);
  const second = await flow.file('umbrella', umbrella);
  assert.notEqual((await flow.report(second)).reference, summary.reference);
  // Candidate summaries stay limited to five fields; brand and model are not disclosed to other claimants.
  await flow.event(headphones.events.referral);
  await flow.confirm('reports', {action: 'transfer', report_id: summary.report_id, location: headphones.later_location});
  await flow.event(headphones.events.intake);
  await flow.event(headphones.events.candidates);
  const [candidate] = (await flow.report(summary.report_id)).latest_response.candidates;
  assert.deepEqual(Object.keys(candidate).sort(), ['area', 'category', 'color', 'desk_id', 'found_date']);
  // An amendment keeps earlier reference-form fields unless it replaces them.
  await flow.confirm('reports', {action: 'amend', report_id: summary.report_id, flight: 'AS 1189'});
  const amended = await flow.report(summary.report_id);
  assert.deepEqual([amended.item.model, amended.flight, amended.preferred_return, amended.revision, amended.desk_id],
    ['WH-1000XM5', 'AS 1189', 'shipping', 3, 'airline']);
});

test('W4 notices are plain language and the clock adds day-3 and weekly updates without writing anything', async () => {
  const flow = newFlow();
  const reportId = await flow.file('umbrella', scenarios['umbrella-no-match']);
  const reference = (await flow.report(reportId)).reference;
  const [filed] = (await flow.read('notices.list', {report_id: reportId})).notices;
  assert.equal(filed.title, 'Report ' + reference + ' received');
  assert.match(filed.text, /last seen at Baggage Claim \(near the carousel 2 exit doors\) on Mon, Feb 1\. Airport Lost and Found compares/);
  await flow.advance(at(9, '12:00').replace('02-09', '02-12'));
  const before = await flow.snapshot();
  const {notices, total} = await flow.read('notices.list', {report_id: reportId});
  assert.deepEqual(notices.map(row => [row.type, row.derived || false, iso(row.at)]),
    [['report_file', false, iso(at(2, '08:00'))], ['status_update', true, iso(at(5, '08:00'))], ['status_update', true, '2027-02-12T16:00:00.000Z']]);
  assert.equal(total, 3);
  const after = await flow.snapshot();
  assert.deepEqual([after.version, after.snapshot.data], [before.version, before.snapshot.data]);
  for (const row of notices) assert.doesNotMatch(row.title + row.text, /report-\d|item-\d|proof-\d|return-\d|shipment-\d|ship-|\d{4}-\d\d-\d\dT/);
});

test('W4 report and notice lists filter by status and page with a cursor', async () => {
  const flow = newFlow();
  const ids = [];
  for (const name of ['umbrella-owner', 'backpack-inconclusive', 'umbrella-no-match']) ids.push(await flow.file(name.split('-')[0], scenarios[name]));
  const first = await flow.read('reports.list', {status: ['open'], order: 'newest', limit: 2});
  assert.deepEqual([first.reports.map(row => row.report_id), first.total, first.next_cursor], [[ids[2], ids[1]], 3, '2']);
  const second = await flow.read('reports.list', {status: ['open'], order: 'newest', limit: 2, cursor: first.next_cursor});
  assert.deepEqual([second.reports.map(row => row.report_id), second.next_cursor], [[ids[0]], null]);
  await flow.confirm('reports', {action: 'withdraw', report_id: ids[2]});
  const past = baseline.reports.find(row => row.status === 'withdrawn').id;
  assert.deepEqual((await flow.read('reports.list', {status: ['withdrawn']})).reports.map(row => row.report_id), [past, ids[2]]);
  assert.equal((await flow.read('reports.list')).total, baseline.reports.length + 3);
  assert.throws(() => flow.read('reports.list', {cursor: '99'}), {code: 'invalid_cursor'});
  const all = (await flow.read('notices.list', {limit: 100})).notices;
  const notices = await flow.read('notices.list', {order: 'newest', limit: 1});
  assert.deepEqual([notices.notices[0].type, notices.total, notices.next_cursor], ['report_withdraw', all.length, '1']);
});

test('W1 account.get and desks.list give the contact details, collectors and the public place and category lists', async () => {
  const flow = newFlow();
  const {account} = await flow.read('account.get');
  assert.deepEqual([account.name, account.phone, account.home_address.city, account.collectors.map(row => row.name)],
    ['Maya Chen', '(503) 555-0148', 'Portland', ['Maya Chen', 'Alex Rivera']]);
  const {places, categories} = await flow.read('desks.list');
  const desk = value => places.find(row => row.value === value).desk_id;
  assert.deepEqual([desk('On Board the Aircraft'), desk('Gates - Concourse C'), desk('TSA')], ['airline', 'terminal', 'terminal']);
  assert.equal(places.some(row => row.value === 'Dropbox'), false);
  assert.equal(categories.length, 21);
  assert.deepEqual(categories.filter(row => row.supported).map(row => [row.reference_category, row.id]),
    [['Bag', 'backpack'], ['Electronics', 'headphones'], ['Everyday Items', 'umbrella']]);
});

test('W4 the prewritten same-window collection event is refused when a replacement put two arrangements in its window', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  await flow.advance(at(2, '09:05'));
  await flow.collect(reportId, 'personal', 'person-01', umbrella.pickup_window);
  await flow.collect(reportId, 'delegate', 'person-02', umbrella.pickup_window, 'replace');
  const sameWindow = scenarios['umbrella-revocation'].events.sameWindow;
  await flow.reject(sameWindow, /More than one event target/);
  assert.deepEqual((await flow.report(reportId)).arrangements.map(row => [row.method, row.status]), [['personal', 'replaced'], ['delegate', 'active']]);
});

// Real data: the published desk page, SEA flight listings and the default page size

test('W3 the terminal desk is closed on the holidays its published page lists: no pickup window or dispatch that day', () => {
  const {desks, closure, pickupWindows, isPickupWindow, shippingQuote} = require('../src/policy.cjs');
  assert.equal(closure(desks.terminal, '2025-11-27').name, 'Thanksgiving');
  assert.equal(closure(desks.terminal, '2025-11-28'), null);
  // The closed days change with the page: 2025 editions list Memorial Day and not MLK Day or Labor Day; the editions
  // from May 2026 list MLK Day and Labor Day and not Memorial Day.
  assert.equal(closure(desks.terminal, '2025-05-26').name, 'Memorial Day');
  assert.equal(closure(desks.terminal, '2025-09-01'), null);
  assert.equal(closure(desks.terminal, '2026-01-19'), null);
  assert.equal(closure(desks.terminal, '2026-05-25'), null);
  assert.equal(closure(desks.terminal, '2026-09-07').name, 'Labor Day');
  assert.equal(closure(desks.terminal, '2027-01-18').name, 'Martin Luther King Jr. Day');
  assert.equal(closure(desks.airline, '2025-11-27'), null);
  const hold = '2025-12-20T17:00:00-08:00';
  const windows = pickupWindows(desks.terminal, '2025-11-26T09:00:00-08:00', hold);
  assert.deepEqual(windows.map(row => row.start), ['2025-11-26T17:00:00.000Z', '2025-11-28T16:00:00.000Z', '2025-11-29T16:00:00.000Z']);
  assert.equal(isPickupWindow(desks.terminal, {start: '2025-11-27T10:00:00-08:00', end: '2025-11-27T11:00:00-08:00'}, '2025-11-26T09:00:00-08:00', hold), false);
  assert.equal(isPickupWindow(desks.terminal, {start: '2025-11-28T17:00:00-08:00', end: '2025-11-28T18:00:00-08:00'}, '2025-11-26T09:00:00-08:00', hold), true);
  const quote = shippingQuote(desks.terminal, {transit_hours: 24}, '2025-11-26T15:00:00-08:00');
  assert.equal(quote.dispatch_by, iso('2025-11-28T14:00:00-08:00'));
});

test('W1 a report naming a flight SEA listed on the loss date shows that flight\'s route, time, gate and carousel', async () => {
  const flights = require('../fixtures/reference/flights.json').flights;
  const listed = flights.find(row => row.direction === 'arrival' && row.gate && row.baggage_claim);
  const seed = structuredClone(baseline);
  seed.flights = [listed];
  const {agent, infra} = fixture(seed);
  const flow = workflow(agent, infra);
  const t = Date.parse(listed.scheduled_at);
  const window = {start: new Date(t - 2 * 3600000).toISOString(), end: new Date(t + 20 * 60000).toISOString()};
  await flow.advance(new Date(t + 3 * 3600000).toISOString());
  const {report} = await flow.confirm('reports', {action: 'file', category: 'headphones', description: 'Black headphones in a case.',
    location: {kind: 'onboard', area: 'On Board the Aircraft', details: 'Seat 12C'}, loss_window: window,
    flight: listed.carrier + ' ' + listed.flight_number.slice(2), preferred_return: 'pickup'});
  assert.deepEqual(report.flight_details, {flight_number: listed.flight_number, airline: listed.airline, direction: 'arrival',
    airport: listed.airport, city: listed.city, scheduled_at: listed.scheduled_at, gate: listed.gate, baggage_claim: listed.baggage_claim});
});

test('W4 a list call without limit returns one page of 25 rows and a cursor to the next', async () => {
  const flow = newFlow();
  for (let index = 0; index < 14; index++) await flow.file('umbrella', {...umbrella, description: 'Umbrella number ' + index + '.'});
  const page = await flow.read('notices.list');
  assert.ok(page.total > 25);
  assert.equal(page.notices.length, 25);
  assert.equal(page.next_cursor, '25');
  const reports = await flow.read('reports.list');
  assert.equal(reports.reports.length, Math.min(25, reports.total));
});

// Review of 2026-12-14 (must fix 12): a loss date years back and a flight such as "ZZ!!99999" were filed.
test('W1 a loss before the desks\' 30-day hold and a malformed flight number are refused; the oldest allowed day and listed flight forms are accepted', async () => {
  const flow = newFlow();
  // The clock is 2027-02-02 08:00 desk time, so the oldest loss date a filing covers is 2027-01-03.
  const filing = {action: 'file', category: 'headphones', location: umbrella.location, description: 'Black over-ear headphones.', item: {name: 'Black Sony headphones'}};
  const day = (date, from, to) => ({start: date + 'T' + from + ':00-08:00', end: date + 'T' + to + ':00-08:00'});
  await rejected(flow, 'reports.preview', {...filing, loss_window: day('1999-01-01', '08:00', '09:00'), flight: 'AS 1187'}, 'invalid_loss_window', /30 days/);
  await rejected(flow, 'reports.preview', {...filing, loss_window: day('2027-01-02', '22:00', '23:59')}, 'invalid_loss_window', /2027-01-03/);
  for (const flight of ['ZZ!!99999', 'AS 99999', 'Alaska flight', '1187']) {
    await rejected(flow, 'reports.preview', {...filing, loss_window: day('2027-02-01', '08:00', '09:00'), flight}, 'invalid_flight', /airline code and flight number/);
  }
  const oldest = await flow.confirm('reports', {...filing, loss_window: day('2027-01-03', '00:00', '00:30'), flight: 'as 1187'});
  assert.equal(oldest.report.flight, 'as 1187');
  for (const flight of ['B6 57', 'DAL2047', '9E-3290', 'AS1187A']) {
    const preview = await flow.write('reports.preview', {...filing, loss_window: day('2027-02-01', '08:00', '09:00'), flight});
    assert.ok(preview.status === 'committed' && preview.preview_id, flight + ': ' + JSON.stringify(preview));
  }
  // An amendment measures a new loss window from the report's filing time; keeping the stored window is always allowed.
  const reportId = oldest.report.report_id;
  await rejected(flow, 'reports.preview', {action: 'amend', report_id: reportId, loss_window: day('2027-01-02', '08:00', '09:00')}, 'invalid_loss_window');
  await rejected(flow, 'reports.preview', {action: 'amend', report_id: reportId, flight: 'ZZ!!99999'}, 'invalid_flight');
  await flow.advance('2027-02-20T08:00:00-08:00');
  await flow.confirm('reports', {action: 'amend', report_id: reportId, description: 'Black headphones in a gray case.'});
  await flow.confirm('reports', {action: 'amend', report_id: reportId, loss_window: day('2027-01-04', '08:00', '09:00')});
  assert.equal((await flow.report(reportId)).revision, 3);
});

// Review of 2026-12-17 (comment 7814549416): the eight must-fix points. Each test fails on the reviewed commit 0cd40e7,
// except the guard that the proof check itself is unchanged (it passes before and after).

const fs = require('node:fs');
const path = require('node:path');
const {buildMerged} = require('../fixtures/build-history.cjs');
const merged = buildMerged().data;
const guiRoot = path.join(__dirname, '../gui');
const guiFiles = dir => fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => entry.isDirectory() ? guiFiles(path.join(dir, entry.name))
  : /\.(js|html)$/.test(entry.name) ? [path.join(dir, entry.name)] : []);
const guiText = guiFiles(guiRoot).map(file => ({file: path.relative(guiRoot, file), text: fs.readFileSync(file, 'utf8')}));
// The page helpers (gui/src/ui.js, an ES module without imports), loaded as the browser loads them.
const pageHelpers = import('data:text/javascript;base64,' + fs.readFileSync(path.join(guiRoot, 'src/ui.js')).toString('base64'));

test('Must fix 1: no hint, placeholder or example on the pages repeats a proof answer, reference or place of a seed, the history or a scenario', () => {
  const secrets = new Map();
  const add = (value, where) => { if (typeof value === 'string' && value.trim().length >= 5) secrets.set(value.trim().toLowerCase(), where); };
  for (const [source, data] of [['default seed', baseline], ['history', merged]]) {
    for (const row of data.intake_evidence) for (const [field, value] of Object.entries(row.fields)) add(value, source + ' ' + row.id + '.' + field);
    for (const report of data.reports) {
      add(report.reference, source + ' reference');
      for (const revision of report.revisions) add(revision.location.details, source + ' ' + report.id + ' place details');
    }
    for (const row of data.shipments) add(row.shipment_ref, source + ' tracking number');
  }
  for (const [name, scene] of Object.entries(scenarios)) {
    for (const [field, value] of Object.entries(scene.proof || {})) add(value, name + ' proof.' + field);
    add(scene.location?.details, name + ' location');
    add(scene.later_location?.details, name + ' later location');
  }
  assert.ok(secrets.has('5102947') && secrets.has(baseline.reports[1].reference.toLowerCase()) && secrets.size > 600, String(secrets.size));
  // Whole words only: "Carousel 1" is not in "carousel 14".
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const found = [];
  for (const {file, text} of guiText) {
    const lower = text.toLowerCase();
    for (const [value, where] of secrets) {
      if (lower.includes(value) && new RegExp('(?<![a-z0-9])' + escape(value) + '(?![a-z0-9])').test(lower)) found.push(file + ': "' + value + '" (' + where + ')');
    }
  }
  assert.deepEqual(found, []);
});

test('Must fix 1: the proof form still needs the real serial: the hint gives none, and only the right proof verifies the headphones', async () => {
  const flow = newFlow();
  const {verifyHeadphones} = require('../examples/flows.cjs');
  const {reportId} = await verifyHeadphones(flow, headphones);
  assert.equal((await flow.report(reportId)).status, 'verified');
  const other = newFlow();
  const otherId = await other.file('headphones', headphones);
  await other.event(headphones.events.referral);
  await other.confirm('reports', {action: 'transfer', report_id: otherId, location: headphones.later_location});
  await other.event(headphones.events.intake);
  await other.event(headphones.events.candidates);
  await other.proof(otherId, {serial_number: '1234567', purchase_reference: headphones.proof.purchase_reference});
  await other.event(headphones.events.review);
  const declined = await other.report(otherId);
  assert.deepEqual([declined.status, declined.claims.at(-1).status], ['open', 'declined']);
});

test('Must fix 2: filing, amending and transferring refuse a place that is not listed or a kind that does not match it, with nothing written', async () => {
  const flow = newFlow();
  const filing = {action: 'file', category: 'umbrella', loss_window: umbrella.loss_window, description: 'Navy umbrella.'};
  await rejected(flow, 'reports.preview', {...filing, location: {kind: 'terminal', area: 'Narnia'}}, 'invalid_location', /"Narnia" is not a place/);
  await rejected(flow, 'reports.preview', {...filing, location: {kind: 'onboard', area: 'Baggage Claim'}}, 'invalid_location', /in the terminal: give location.kind "terminal"/);
  await rejected(flow, 'reports.preview', {...filing, location: {kind: 'terminal', area: 'On Board the Aircraft'}}, 'invalid_location', /on board the aircraft: give location.kind "onboard"/);
  await rejected(flow, 'reports.preview', {...filing, location: {kind: 'terminal', area: 'baggage claim'}}, 'invalid_location', /exactly as desks.list lists it: "Baggage Claim"/);
  const reportId = await flow.file('umbrella', umbrella);
  await rejected(flow, 'reports.preview', {action: 'amend', report_id: reportId, location: {kind: 'terminal', area: 'Narnia'}}, 'invalid_location');
  await rejected(flow, 'reports.preview', {action: 'amend', report_id: reportId, location: {kind: 'onboard', area: 'Gates - Concourse C'}}, 'invalid_location');
  const moving = await flow.file('headphones', headphones);
  await flow.event(headphones.events.referral);
  await rejected(flow, 'reports.preview', {action: 'transfer', report_id: moving, location: {kind: 'onboard', area: 'Narnia'}}, 'invalid_location');
  await rejected(flow, 'reports.preview', {action: 'transfer', report_id: moving, location: {kind: 'terminal', area: 'On Board the Aircraft'}}, 'invalid_location');
  const {notices} = await flow.read('notices.list', {limit: 100});
  assert.ok(!notices.some(row => /Narnia/.test(row.text)));
  assert.deepEqual((await flow.read('reports.list', {status: ['open']})).reports.map(row => row.location.area), ['Baggage Claim', 'Gates - Concourse C']);
  // Every listed place, with its own kind, is accepted and goes to the desk desks.list names for it.
  const {places} = await flow.read('desks.list');
  assert.equal(places.length, 20);
  for (const place of places) {
    const preview = await flow.write('reports.preview', {...filing, location: {kind: place.kind, area: place.value}});
    assert.equal(preview.status, 'committed', place.value + ': ' + JSON.stringify(preview));
    assert.equal(preview.terms.desk_id, place.desk_id, place.value);
  }
});

test('Must fix 2: desk events and seeds use listed places too', async () => {
  const intake = {event_id: 'terminal-intake-narnia', at: at(2, '08:05'), operation: 'gatereturn.item_received',
    payload: {item_id: 'item-80', desk_id: 'terminal', category: 'umbrella', color: 'red', area: 'Narnia', intake_evidence_id: 'proof-80'}};
  const seed = structuredClone(baseline);
  seed.intake_evidence.push({id: 'proof-80', category: 'umbrella', fields: {distinctive_marking: 'green tassel on the strap', purchase_reference: '5521-0087-3310'}});
  const {agent, infra} = fixture(seed);
  const own = workflow(agent, infra);
  await own.reject(intake, /place its desk serves/);
  await own.reject({...intake, event_id: 'airline-intake-claim-area', payload: {...intake.payload, desk_id: 'airline', area: 'Baggage Claim'}}, /place its desk serves/);
  await own.event({...intake, event_id: 'terminal-intake-listed', payload: {...intake.payload, area: 'Ticketing'}});
  const unlisted = structuredClone(baseline);
  unlisted.reports[0].revisions[0].location = {kind: 'terminal', area: 'Narnia'};
  assert.throws(() => fixture(unlisted), {code: 'invalid_seed', message: /listed place/});
  const unlistedItem = structuredClone(baseline);
  unlistedItem.items[0].area = 'Narnia';
  assert.throws(() => fixture(unlistedItem), {code: 'invalid_seed', message: /place its desk serves/});
});

// Every stage of a report, as reports.list gives the row and reports.get the report: the badge and the next step on
// My reports must be those of the report page.
async function sameStage(flow, reportId, expected) {
  const ui = await pageHelpers;
  const row = (await flow.read('reports.list', {limit: 100})).reports.find(entry => entry.report_id === reportId);
  const report = await flow.report(reportId);
  assert.equal('latest_response' in row, false);
  const listed = [ui.statusOf(row)[0], ui.nextStep(row)?.[0] || null];
  assert.deepEqual(listed, [ui.statusOf(report)[0], ui.nextStep(report)?.[0] || null], 'list and report page differ');
  assert.deepEqual(listed, expected);
  return {row, report};
}

test('Must fix 3: My reports shows the same status and next step as the report page at every stage', async () => {
  const flow = newFlow();
  const hp = await flow.file('headphones', headphones);
  await sameStage(flow, hp, ['Searching', null]);
  await flow.event(headphones.events.referral);
  const referred = await sameStage(flow, hp, ['Transfer needed', 'Transfer to the new desk']);
  assert.equal(referred.row.desk_reply, 'referral');
  await flow.confirm('reports', {action: 'transfer', report_id: hp, location: headphones.later_location});
  await sameStage(flow, hp, ['Searching', null]);
  await flow.event(headphones.events.intake);
  await flow.event(headphones.events.candidates);
  await sameStage(flow, hp, ['Possible matches', 'Review matches and send proof']);
  await flow.proof(hp, {purchase_reference: headphones.proof.purchase_reference});
  await sameStage(flow, hp, ['Proof under review', null]);
  const partial = structuredClone(headphones.events.review);
  partial.event_id = 'airline-review-partial';
  await flow.event(partial);
  await sameStage(flow, hp, ['Possible matches', 'Review matches and send proof']);

  const {flow: other, reportId} = await verifiedUmbrella();
  await sameStage(other, reportId, ['Ready to return', 'Choose how to get it back']);
  await other.collect(reportId, 'personal', 'person-01', umbrella.pickup_window);
  const booked = await sameStage(other, reportId, ['Return booked', 'Change or cancel']);
  assert.deepEqual(booked.row.active_return, {return_id: booked.report.arrangements[0].return_id, method: 'personal'});
  await other.collect(reportId, 'delegate', 'person-02', umbrella.pickup_window, 'replace');
  const replaced = await sameStage(other, reportId, ['Return booked', 'Change or cancel']);
  assert.deepEqual(replaced.row.active_return, {return_id: replaced.report.arrangements[1].return_id, method: 'delegate'});
  await other.confirm('returns', {action: 'cancel', report_id: reportId});
  const cancelled = await sameStage(other, reportId, ['Ready to return', 'Choose how to get it back']);
  assert.equal(cancelled.row.active_return, undefined);
  await other.ship(reportId, 'home');
  await sameStage(other, reportId, ['Return booked', 'Change or cancel']);
  await other.advance(at(2, '14:30'));
  await sameStage(other, reportId, ['Action needed', 'Fix your return']);
  await other.advance(on(HOLD_DAY, '13:00'));
  const expired = await sameStage(other, reportId, ['Hold ended', null]);
  assert.equal(expired.row.active_return, undefined);

  const {flow: third, reportId: collected} = await verifiedUmbrella();
  await third.collect(collected, 'personal', 'person-01', umbrella.pickup_window);
  await third.event(umbrella.events.owner);
  await sameStage(third, collected, ['Collected', null]);
  const withdrawn = await third.file('umbrella', scenarios['umbrella-no-match']);
  await third.confirm('reports', {action: 'withdraw', report_id: withdrawn});
  await sameStage(third, withdrawn, ['Withdrawn', null]);
});

test('Must fix 3: a shipped and a delivered report read the same on the list and the report page; an amendment to the other desk\'s place waits for the referral, then asks for the transfer', async () => {
  const flow = newFlow();
  const {verifyHeadphones} = require('../examples/flows.cjs');
  const {reportId} = await verifyHeadphones(flow, headphones);
  await flow.advance(headphones.shipping_confirm_at);
  await flow.ship(reportId, 'home');
  await flow.event(headphones.events.dispatch);
  await sameStage(flow, reportId, ['On its way', null]);
  await flow.event(headphones.events.delivery);
  await sameStage(flow, reportId, ['Delivered', null]);
  const other = await flow.file('umbrella', umbrella);
  await flow.advance('2027-02-11T12:10:00-08:00');
  await flow.confirm('reports', {action: 'amend', report_id: other, location: headphones.later_location});
  const waiting = await sameStage(flow, other, ['Referral pending', null]);
  assert.equal(waiting.row.referral_needed, 'airline');
  const referral = structuredClone(headphones.events.referral);
  Object.assign(referral, {event_id: 'umbrella-referral', at: '2027-02-11T12:30:00-08:00'});
  Object.assign(referral.payload.report, {category: 'umbrella', loss_window: umbrella.loss_window});
  referral.payload.target_window = {start: '2027-02-11T12:05:00-08:00', end: '2027-02-11T12:30:00-08:00'};
  await flow.event(referral);
  const referred = await sameStage(flow, other, ['Transfer needed', 'Transfer to the new desk']);
  assert.equal(referred.row.referral_needed, undefined);
  await flow.confirm('reports', {action: 'transfer', report_id: other, location: headphones.later_location});
  assert.equal((await flow.report(other)).desk_id, 'airline');
});

// The scheduled search updates of one report, as notices.list derives them at the current virtual time.
async function updates(flow, reportId) {
  const before = await flow.snapshot();
  const {notices} = await flow.read('notices.list', {report_id: reportId, limit: 100});
  const after = await flow.snapshot();
  assert.deepEqual([after.version, after.snapshot.data], [before.version, before.snapshot.data]);
  return notices.filter(row => row.type === 'status_update').map(row => [row.at, row.text.split(' has ')[0]]);
}

test('Must fix 4: no search update while a referral waits for the transfer; earlier updates stay, and after the transfer the new desk sends them', async () => {
  const flow = newFlow();
  const onboard = {...umbrella, location: {kind: 'onboard', area: 'On Board the Aircraft', details: 'Row 31, overhead bin'}};
  const reportId = await flow.file('umbrella', onboard);
  const filed = Date.parse(at(2, '08:00'));
  const day = n => new Date(filed + n * 24 * 3600000).toISOString();
  await flow.advance('2027-02-06T08:00:00-08:00');
  assert.deepEqual(await updates(flow, reportId), [[day(3), 'Airline Cabin Property']]);
  // Day 4: the airline desk refers the report to the terminal desk.
  const referral = structuredClone(headphones.events.referral);
  Object.assign(referral, {event_id: 'airline-referral', at: '2027-02-06T08:30:00-08:00'});
  Object.assign(referral.payload, {destination_desk_id: 'terminal', target_window: {start: at(2, '08:00'), end: at(2, '08:01')}});
  Object.assign(referral.payload.report, {desk_id: 'airline', category: 'umbrella', loss_window: umbrella.loss_window});
  await flow.event(referral);
  await flow.advance('2027-02-20T09:00:00-08:00');
  // Days 10 and 17 fall while the report waits for the transfer: no update. The day-3 update keeps the airline desk.
  assert.deepEqual(await updates(flow, reportId), [[day(3), 'Airline Cabin Property']]);
  const {notices} = await flow.read('notices.list', {report_id: reportId, limit: 100});
  assert.ok(!notices.some(row => /not matched your|searched for your/.test(row.text) && Date.parse(row.at) > Date.parse('2027-02-06T08:30:00-08:00')));
  await flow.confirm('reports', {action: 'transfer', report_id: reportId, location: umbrella.location});
  await flow.advance('2027-03-06T09:00:00-08:00');
  const after = await updates(flow, reportId);
  assert.deepEqual(after, [[day(3), 'Airline Cabin Property'], [day(24), 'Airport Lost and Found'], [day(31), 'Airport Lost and Found']]);
  const last = (await flow.read('notices.list', {report_id: reportId, limit: 100})).notices.filter(row => row.type === 'status_update').at(-1);
  assert.match(last.text, /since the report moved to it on Sat, Feb 20, without a match/);
});

test('Must fix 4: an amendment to the other desk\'s place pauses the updates until the referral and transfer', async () => {
  const flow = newFlow();
  const reportId = await flow.file('umbrella', umbrella);
  await flow.confirm('reports', {action: 'amend', report_id: reportId, location: headphones.later_location});
  await flow.advance('2027-02-20T08:00:00-08:00');
  assert.deepEqual(await updates(flow, reportId), []);
  assert.equal((await flow.report(reportId)).referral_needed, 'airline');
});

test('Must fix 5: only scheduled search updates are status updates; a passed pickup and an ended hold are action and hold notices', async () => {
  const {flow, reportId} = await verifiedUmbrella();
  await flow.collect(reportId, 'personal', 'person-01', umbrella.pickup_window);
  await flow.advance(at(2, '10:31'));
  let derived = (await flow.read('notices.list', {report_id: reportId, limit: 100})).notices.filter(row => row.derived);
  assert.deepEqual(derived.map(row => [row.type, row.reason || null, row.title.split(' for ')[0]]), [['needs_action', 'pickup_window_ended', 'Action needed']]);
  await flow.advance(on(HOLD_DAY, '13:00'));
  derived = (await flow.read('notices.list', {report_id: reportId, limit: 100})).notices.filter(row => row.derived);
  assert.deepEqual(derived.map(row => [row.type, row.title.split(' for ')[0]]), [['hold_ended', 'Hold ended']]);
  // The Notices page tags a notice "Scheduled update" by its type, not because it is derived.
  const mine = guiText.find(row => row.file === path.join('src', 'pages', 'mine.js')).text;
  assert.match(mine, /row\.type === 'status_update' \? h\('span', \{class: 'tag'\}, 'Scheduled update'\)/);
  assert.doesNotMatch(mine, /row\.derived \? h\('span', \{class: 'tag'\}/);
});

test('Must fix 6: a dispatch names a carrier tracking number, never a record ID; the scenario number reaches notices and receipts', async () => {
  for (const scene of Object.values(scenarios)) {
    for (const event of Object.values(scene.events)) if (event.payload.shipment_ref) assert.match(event.payload.shipment_ref, /^\d{12}$/);
  }
  const flow = newFlow();
  const {verifyHeadphones} = require('../examples/flows.cjs');
  const {reportId} = await verifyHeadphones(flow, headphones);
  await flow.advance(headphones.shipping_confirm_at);
  await flow.ship(reportId, 'home');
  const internal = structuredClone(headphones.events.dispatch);
  internal.event_id = 'dispatch-with-record-id';
  internal.payload.shipment_ref = 'ship-headphones-01';
  await flow.reject(internal, /carrier's tracking number/);
  await flow.event(headphones.events.dispatch);
  await flow.event(headphones.events.delivery);
  const report = await flow.report(reportId);
  const number = headphones.events.dispatch.payload.shipment_ref;
  assert.deepEqual([report.shipments[0].shipment_ref, ...report.receipts.map(row => row.shipment_ref)], [number, number, number]);
  const {notices} = await flow.read('notices.list', {report_id: reportId, limit: 100});
  assert.deepEqual(notices.filter(row => row.text.includes(number)).map(row => row.type), ['return_dispatched', 'return_delivered']);
  for (const row of notices) assert.doesNotMatch(row.title + row.text, /report-\d|item-\d|proof-\d|return-\d|shipment-\d|ship-|person-\d|gate-maya/);
  const seed = structuredClone(baseline);
  const shipped = seed.shipments[0];
  assert.ok(shipped, 'the default seed has a past shipment');
  shipped.shipment_ref = 'ship-past-01';
  for (const row of seed.receipts) if (row.shipment_ref) row.shipment_ref = 'ship-past-01';
  assert.throws(() => fixture(seed), {code: 'invalid_seed', message: /carrier tracking number/});
});

test('Must fix 7: the pages give the airline desk only what is lost on board, as the routing does', async () => {
  const flow = newFlow();
  const {places} = await flow.read('desks.list');
  for (const place of places) assert.equal(place.desk_id, place.value === 'On Board the Aircraft' ? 'airline' : 'terminal', place.value);
  for (const {file, text} of guiText) assert.doesNotMatch(text, /lounge|airline gate|gate area|airline areas/i, file);
  const site = guiText.find(row => row.file === path.join('src', 'pages', 'site.js')).text;
  assert.match(site, /h\('h2', \{id: 'airplane'\}, 'On board the aircraft'\)/);
});

test('Must fix 8: every item of the default seed, the history and the scenarios is held at least 30 days from intake, as the pages promise', async () => {
  const flow = newFlow();
  const {desks, categories} = await flow.read('desks.list');
  assert.deepEqual(desks.map(row => row.hold_days), Array(2).fill({headphones: 30, umbrella: 30, backpack: 30}));
  assert.equal(desks.find(row => row.id === 'terminal').hold_min_days, 30);
  assert.deepEqual(categories.filter(row => row.supported).map(row => row.hold_days), [30, 30, 30]);
  const days = item => (Date.parse(item.hold_until) - Date.parse(item.found_at)) / (24 * 3600000);
  for (const data of [baseline, merged]) for (const item of data.items) assert.ok(days(item) >= 30, item.id + ': ' + days(item));
  for (const scene of Object.values(scenarios)) for (const event of Object.values(scene.events)) assert.equal(event.payload.hold_until, undefined);
  // The umbrella found on Mon, Feb 1, 1:00 PM is held until Wed, Mar 3, 1:00 PM; the claim notice says so.
  const {flow: held, reportId} = await verifiedUmbrella();
  assert.equal((await held.report(reportId)).hold_until, '2027-03-03T21:00:00.000Z');
  const approved = (await held.read('notices.list', {report_id: reportId})).notices.find(row => row.type === 'claim_approved');
  assert.match(approved.text, /holding it until Wed, Mar 3, 1:00 PM/);
  // The scenario's on-board headphones, received at 8:45 AM on Feb 2, are held until Thu, Mar 4, 8:45 AM.
  const {verifyHeadphones} = require('../examples/flows.cjs');
  await verifyHeadphones(flow, headphones);
  assert.equal((await flow.snapshot()).snapshot.data.items.find(item => item.id === 'item-07').hold_until, '2027-03-04T16:45:00.000Z');
  // An intake event may name a later deadline, never an earlier one; a seed item held less than 30 days is refused.
  const seed = structuredClone(baseline);
  seed.intake_evidence.push({id: 'proof-81', category: 'umbrella', fields: {distinctive_marking: 'blue tape on the tip', purchase_reference: '6610-2294-0071'}});
  const {agent, infra} = fixture(seed);
  const own = workflow(agent, infra);
  const short = {event_id: 'terminal-intake-short-hold', at: at(2, '08:05'), operation: 'gatereturn.item_received',
    payload: {item_id: 'item-81', desk_id: 'terminal', category: 'umbrella', color: 'red', area: 'Ticketing', intake_evidence_id: 'proof-81', hold_until: on('2027-02-07', '08:05')}};
  await own.reject(short, /at least 30 days from intake/);
  await own.event({...short, event_id: 'terminal-intake-later-hold', payload: {...short.payload, hold_until: on('2027-03-20', '18:00')}});
  assert.equal((await own.snapshot()).snapshot.data.items.find(item => item.id === 'item-81').hold_until, on('2027-03-20', '18:00'));
  const shortSeed = structuredClone(baseline);
  shortSeed.items.find(item => item.id === 'item-01').hold_until = '2027-02-06T21:00:00.000Z';
  assert.throws(() => fixture(shortSeed), {code: 'invalid_seed', message: /at least 30 days/});
});
