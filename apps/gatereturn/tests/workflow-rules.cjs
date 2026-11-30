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
  const reportId = await flow.file('umbrella', {...umbrella, location: {kind: 'onboard', area: 'Seat pocket'}});
  assert.equal((await flow.report(reportId)).desk_id, 'airline');
  const {desks} = await flow.read('desks.list');
  assert.deepEqual(desks.map(({id, opens, closes, dispatch, fee_cents, offset}) => [id, opens, closes, dispatch, fee_cents, offset]),
    [['terminal', 8, 17, 14, 1295, '-08:00'], ['airline', 8, 18, 15, 1595, '-08:00']]);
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
  Object.assign(late, {event_id: 'umbrella-review-after-hold', at: at(7, '09:00')});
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
  assert.deepEqual(options.pickup_windows[0], {start: iso(at(2, '09:00')), end: iso(at(2, '17:00'))});
  const reasons = () => Object.fromEntries(options.addresses.map(row => [row.address.id, row.reason]));
  assert.deepEqual(reasons(), {hotel: 'address_expires_before_arrival', home: null, international: 'domestic_shipping_only'});
  await rejected(flow, 'returns.preview', {action: 'arrange', report_id: reportId, method: 'shipping', address_id: 'international'},
    'return_unavailable', /domestic_shipping_only/);

  await flow.advance(at(6, '09:00'));
  options = (await flow.report(reportId)).return_options;
  assert.deepEqual(options.pickup_windows, [{start: iso(at(6, '09:00')), end: iso(at(6, '13:00'))}]);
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
  const windows = [{start: at(2, '08:30'), end: at(2, '09:30')}, {start: at(2, '16:30'), end: at(2, '17:30')},
    {start: at(6, '12:30'), end: at(6, '13:30')}];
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
  await flow.advance(at(6, '13:00'));
  const report = await flow.report(reportId);
  assert.equal(report.status, 'expired');
  assert.equal(report.return_options, undefined);
  await rejected(flow, 'returns.preview', pickup(reportId, 'personal', 'person-01', {start: at(6, '14:00'), end: at(6, '15:00')}),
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
  dispatch.payload = {...dispatch.payload, stage: 'dispatched', shipment_ref: 'ship-umbrella-01'};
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
  await flow.advance(at(6, '13:00'));
  const [arrangement] = (await flow.report(reportId)).arrangements;
  assert.deepEqual([arrangement.status, arrangement.reason], ['expired', 'hold_expired']);
});
