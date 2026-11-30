'use strict';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const DESK_OFFSET = -8 * HOUR;
const PREVIEW_TTL = 10 * 60 * 1000;

const categories = Object.freeze({
  headphones: {hold_days: 8, proof_fields: ['serial_number', 'purchase_reference']},
  umbrella: {hold_days: 5, proof_fields: ['distinctive_marking', 'purchase_reference']},
  backpack: {hold_days: 10, proof_fields: ['distinctive_marking', 'contents_reference']}
});

const desks = Object.freeze({
  terminal: {name: 'Terminal Lost Property', location_kind: 'terminal', opens: 8, closes: 17, dispatch: 14, fee_cents: 1295},
  airline: {name: 'Airline Cabin Property', location_kind: 'onboard', opens: 8, closes: 18, dispatch: 15, fee_cents: 1595}
});

function fail(code, message) {
  throw Object.assign(new Error(message), {code});
}

function deskFor(location) {
  return location.kind === 'terminal' ? 'terminal' : 'airline';
}

function allowedWindow({start, end}) {
  return Date.parse(start) < Date.parse(end);
}

function within(at, {start, end}) {
  const time = Date.parse(at);
  return time >= Date.parse(start) && time < Date.parse(end);
}

function sameWindow(first, second) {
  return Date.parse(first.start) === Date.parse(second.start) && Date.parse(first.end) === Date.parse(second.end);
}

function deskDay(time) {
  return Math.floor((time + DESK_OFFSET) / DAY) * DAY - DESK_OFFSET;
}

function pickupWindows(desk, now, hold) {
  const current = Date.parse(now);
  const day = deskDay(current);
  return Array.from({length: 3}, (_, index) => {
    const midnight = day + index * DAY;
    return [Math.max(midnight + desk.opens * HOUR, current), Math.min(midnight + desk.closes * HOUR, Date.parse(hold))];
  }).filter(([start, end]) => start < end).map(([start, end]) => ({start: new Date(start).toISOString(), end: new Date(end).toISOString()}));
}

function isPickupWindow(desk, window, now, hold) {
  const start = Date.parse(window.start);
  const end = Date.parse(window.end);
  const midnight = deskDay(start);
  return start >= Date.parse(now) && start < end && end <= Date.parse(hold) &&
    start >= midnight + desk.opens * HOUR && end <= midnight + desk.closes * HOUR;
}

function shippingQuote(desk, address, now) {
  const current = Date.parse(now);
  const cutoff = deskDay(current) + desk.dispatch * HOUR;
  const departure = current <= cutoff ? cutoff : cutoff + DAY;
  return {
    fee_cents: desk.fee_cents,
    dispatch_by: new Date(departure).toISOString(),
    arrival_at: new Date(departure + address.transit_hours * HOUR).toISOString()
  };
}

function shippingIssue(address, quote, now, hold) {
  if (address.country !== 'US') return 'domestic_shipping_only';
  if (Date.parse(now) < Date.parse(address.valid_from) || Date.parse(now) >= Date.parse(address.expires_at)) return 'address_inactive';
  if (Date.parse(quote.arrival_at) >= Date.parse(address.expires_at)) return 'address_expires_before_arrival';
  if (Date.parse(quote.dispatch_by) >= Date.parse(hold)) return 'dispatch_after_hold';
  return null;
}

const normalizeProof = (value) => value?.trim().toLowerCase();

function proofDecision(category, proof, candidates) {
  const fields = categories[category].proof_fields;
  const plausible = candidates.filter(({evidence}) => fields.every(field =>
    !normalizeProof(proof[field]) || normalizeProof(proof[field]) === normalizeProof(evidence[field])));
  if (plausible.length === 0) return {status: 'declined', reason: 'no_matching_evidence'};
  if (plausible.length > 1 || fields.some(field => !normalizeProof(proof[field]))) {
    return {status: 'more_evidence', reason: 'additional_proof_needed'};
  }
  const [{item}] = plausible;
  return {status: 'matched', item};
}

function candidateSummary(item) {
  const {category, color, desk_id, found_at, area} = item;
  // Do not disclose the loss-property record ID or clerk evidence in a candidate.
  const found_date = new Date(Date.parse(found_at) + DESK_OFFSET).toISOString().slice(0, 10);
  return {category, color, desk_id, found_date, area};
}

module.exports = {
  DAY, PREVIEW_TTL, categories, desks, fail, deskFor, allowedWindow, within, sameWindow,
  pickupWindows, isPickupWindow, shippingQuote, shippingIssue, proofDecision, candidateSummary
};
