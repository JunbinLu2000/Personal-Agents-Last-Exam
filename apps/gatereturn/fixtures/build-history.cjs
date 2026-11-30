'use strict';

const fs = require('node:fs');
const path = require('node:path');
const baseline = require('./minimal.json');
const binding = require('./binding.json');
const catalog = require('../contribution/assets.catalog.json');
const dataset = require('../contribution/dataset.json');
const plugin = require('../plugin.cjs');
const {selector} = require('../src/model.cjs');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const instant = (day, hour) => new Date(day + hour * HOUR).toISOString();
const localDay = (year, month, day) => Date.UTC(year, month, day, 8);
const virtual_now = '2026-12-31T23:59:59-08:00';

const descriptions = {
  headphones: [
    ['black', 'Folding over-ear headphones in a fabric sleeve.'],
    ['silver', 'Noise-cancelling headphones near a charging point.'],
    ['blue', 'A compact pair of headphones with a travel adapter.']
  ],
  umbrella: [
    ['navy', 'A short folding umbrella with a curved handle.'],
    ['olive', 'A narrow folding umbrella in a sleeve.'],
    ['red', 'A large rain umbrella with a straight handle.']
  ],
  backpack: [
    ['charcoal', 'A small backpack with a padded tablet pocket.'],
    ['olive', 'An olive day bag with a mesh bottle pocket.'],
    ['blue', 'A laptop backpack with two front compartments.']
  ]
};
const places = {
  terminal: ['Arrivals benches', 'Gate seating', 'Terminal cafe'],
  airline: ['Cabin', 'Overhead bin area', 'Cabin aisle']
};
const outcomes = ['no_match', 'personal', 'declined', 'shipping', 'withdrawn', 'delegate', 'expired'];

function clerkFields(category, number, variant) {
  if (category === 'headphones') return {serial_number: 'GR-HIST-' + number, purchase_reference: 'HP-' + number};
  if (category === 'umbrella') {
    const markers = ['white stripe inside sleeve', 'blue band on handle', 'silver crescent on grip'];
    return {distinctive_marking: markers[variant], purchase_reference: 'UM-' + number};
  }
  const contents = ['museum map in blue sleeve', 'folded orange trip journal', 'notebook with lighthouse cover'];
  return {distinctive_marking: 'stitched tag ' + number, contents_reference: contents[variant]};
}

function buildHistory() {
  let data = {...structuredClone(baseline), intake_evidence: [], items: []};
  const ctx = (time, role) => ({app_id: 'gatereturn', binding, role, virtual_now: time});
  const action = (kind, args, time) => {
    const context = ctx(time, 'agent');
    const preview = plugin.handleTool(context, data, 'gatereturn.' + kind + '.preview', args);
    const outcome = plugin.handleTool(context, preview.data, 'gatereturn.' + kind + '.confirm', {preview_id: preview.result.preview_id});
    data = outcome.data;
    // Seed files record business history. Completed previews are runtime artifacts.
    data.previews = [];
    return outcome.result;
  };
  const event = (id, operation, at, payload) => {
    data = plugin.applyEvent(ctx(at, 'infra'), data, {event_id: id, at, operation: 'gatereturn.' + operation, payload});
  };

  function buildCase(day, number, outcome) {
    const category = Object.keys(descriptions)[(number + Math.floor(number / 4)) % 3];
    const desk = number % 2 ? 'terminal' : 'airline';
    const variant = Math.floor(number / 2) % 3;
    const area = places[desk][variant];
    const [color, description] = descriptions[category][variant];
    const loss_window = {start: instant(day - DAY, 14), end: instant(day - DAY, 16)};
    const location = {kind: desk === 'terminal' ? 'terminal' : 'onboard', area};
    const filed = action('reports', {action: 'file', category, loss_window, location, description}, instant(day, 8));
    const report_id = filed.report.report_id;
    const target = selector(data.reports.at(-1));
    const timing = (start, end) => ({report: target, target_window: {start: instant(day, start), end: instant(day, end)}});
    const key = 'archive-' + number;

    if (outcome === 'withdrawn') {
      action('reports', {action: 'amend', report_id, description: description + ' Last seen during a connection.'}, instant(day, 8.5));
      action('reports', {action: 'withdraw', report_id}, instant(day, 9));
      return;
    }
    if (outcome === 'no_match') {
      event(key + '-reply', 'desk_replied', instant(day, 9), {...timing(8, 9), outcome});
      return;
    }

    const fields = clerkFields(category, number, variant);
    const intake_evidence_id = key + '-proof';
    const item_id = key + '-item';
    data.intake_evidence.push({id: intake_evidence_id, category, fields});
    event(key + '-intake', 'item_received', instant(day, 8.5), {item_id, desk_id: desk, category, color, area, intake_evidence_id});
    event(key + '-reply', 'desk_replied', instant(day, 9), {...timing(8, 9), outcome: 'candidates', item_ids: [item_id]});
    const identifyingField = Object.keys(fields)[0];
    const proof = outcome === 'declined' ? {...fields, [identifyingField]: 'Unrelated traveler marking'} : fields;
    action('claims', {report_id, proof}, instant(day, 9.5));
    event(key + '-review', 'claim_reviewed', instant(day, 10), timing(9, 10));
    if (outcome === 'declined' || outcome === 'expired') return;

    if (outcome === 'shipping') {
      const shipment_ref = key + '-shipment';
      action('returns', {action: 'arrange', report_id, method: 'shipping', address_id: 'home'}, instant(day, 11));
      event(key + '-dispatch', 'return_progress', instant(day, 13), {...timing(11, 13), stage: 'dispatched', shipment_ref});
      event(key + '-delivery', 'return_progress', data.shipments.at(-1).arrival_at,
        {stage: 'delivered', account_id: data.account_id, shipment_ref});
    } else {
      const collector_id = outcome === 'personal' ? 'person-01' : 'person-02';
      const pickup_window = {start: instant(day, 12), end: instant(day, 13)};
      action('returns', {action: 'arrange', report_id, method: outcome, pickup_window, collector_id}, instant(day, 11));
      event(key + '-handoff', 'return_progress', instant(day, 12), {...timing(11, 12), stage: 'collected', collector_id});
    }
  }

  for (let month = 0; month < 24; month++) {
    const days = [1 + month % 3, 8 + month % 3, 17 + month % 4, 23 + month % 4];
    for (const [index, day] of days.entries()) {
      const number = month * days.length + index;
      buildCase(localDay(2025, month, day), number, outcomes[number % outcomes.length]);
    }
  }
  buildCase(localDay(2026, 11, 31), 96, 'no_match');
  plugin.validateSeed(ctx(virtual_now, 'infra'), data);

  const history = structuredClone(dataset);
  history.dataset_id = 'gatereturn-history-v1';
  history.description = 'Synthetic two-year evaluation history for the fictional GateReturn desks.';
  history.sources[0].description = 'Deterministic scenario generation using original record text and public workflow references.';
  history.sources[0].generation = {method: 'deterministic calendar and case rotation', tool: 'fixtures/build-history.cjs',
    tool_version: '1.0.0', seed: 'gatereturn-history-v1', parameters: {from: '2025-01-01', through: '2026-12-31', months: 24}};
  history.transformations = ['Generated App transitions from the fixture calendar, then exported the consistent business state.'];
  history.expected_counts = {records: plugin.records(data).length, assets: 0};
  const bundle = {dataset: history, catalog, blobs: {}};
  return {data, binding, virtual_now, bundle, request_id: 'load-gatereturn-history-v1'};
}

function coverage(data) {
  const months = {};
  const outcomeCounts = {};
  for (const report of data.reports) {
    const month = report.revisions[0].at.slice(0, 7);
    months[month] = (months[month] || 0) + 1;
    const outcome = report.resolution || (report.status === 'verified' ? 'expired_at_load' :
      report.replies.at(-1)?.outcome === 'no_match' ? 'no_match' : report.status);
    outcomeCounts[outcome] = (outcomeCounts[outcome] || 0) + 1;
  }
  return {first_report: data.reports[0].revisions[0].at, last_report: data.reports.at(-1).revisions[0].at,
    reports: data.reports.length, records: plugin.records(data).length, source: 'synthetic',
    months, outcomes: outcomeCounts};
}

if (require.main === module) {
  const output = process.argv[2];
  if (!output) throw new Error('Usage: node fixtures/build-history.cjs PATH');
  const load = buildHistory();
  fs.mkdirSync(path.dirname(path.resolve(output)), {recursive: true});
  fs.writeFileSync(output, JSON.stringify(load, null, 2) + '\n');
  console.log(JSON.stringify(coverage(load.data), null, 2));
}

module.exports = {buildHistory, coverage};
