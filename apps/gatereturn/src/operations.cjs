'use strict';

const {isDeepStrictEqual} = require('node:util');
const {
  currentRevision, currentReply, reportFor, itemFor, activeReturn, pendingClaim,
  selector, allocate, notice, supersedeClaim
} = require('./model.cjs');
const {options, planReturn, returnIssue} = require('./returns.cjs');
const {desks, categories, fail, deskFor, allowedWindow, PREVIEW_TTL, candidateSummary} = require('./policy.cjs');

function ownReport(data, id) {
  const report = reportFor(data, id);
  if (report?.account_id !== data.account_id) fail('not_available', 'Report is unavailable for this account.');
  return report;
}

function reportSummary(ctx, data, report) {
  const revision = currentRevision(report);
  const item = itemFor(data, report.verified_item_id);
  const expired = report.status === 'verified' && item.custody === 'desk' && Date.parse(ctx.virtual_now) >= Date.parse(item.hold_until);
  return {
    report_id: report.id, account_id: report.account_id, desk_id: revision.desk_id,
    revision: revision.revision, category: revision.category, loss_window: revision.loss_window,
    location: revision.location, description: revision.description, status: expired ? 'expired' : report.status,
    ...(report.resolution ? {resolution: report.resolution} : {}),
    ...(item ? {hold_until: item.hold_until} : {})
  };
}

function publicReply(data, reply) {
  if (!reply) return null;
  const {item_ids, ...summary} = reply;
  return item_ids ? {...summary, candidates: item_ids.map(id => candidateSummary(itemFor(data, id)))} : summary;
}

function reportDetails(ctx, data, report) {
  const summary = reportSummary(ctx, data, report);
  const item = itemFor(data, report.verified_item_id);
  const belongs = row => row.report_id === report.id;
  const arrangements = data.arrangements.filter(belongs).map(row => {
    const reason = row.status === 'active' ? returnIssue(data, report, row, ctx.virtual_now) : null;
    const status = reason ? (summary.status === 'expired' ? 'expired' : 'needs_action') : row.status;
    return {return_id: row.id, method: row.method, status,
      at: row.at, terms: row.terms, ...(reason ? {reason} : {})};
  });
  return {
    ...summary, revisions: report.revisions, responses: report.replies.map(reply => publicReply(data, reply)),
    latest_response: publicReply(data, currentReply(report)),
    claims: data.claims.filter(belongs).map(({id, status, at, report_revision, target, decided_at, reason}) =>
      ({claim_id: id, status, at, report_revision, desk_id: target.desk_id, ...(decided_at ? {decided_at, reason} : {})})),
    arrangements, shipments: data.shipments.filter(belongs), receipts: data.receipts.filter(belongs),
    ...(summary.status === 'verified' && item.custody === 'desk' ? {return_options: options(ctx, data, report)} : {})
  };
}

function planReport(ctx, data, input) {
  const {action} = input;
  const report = action === 'file' ? null : ownReport(data, input.report_id);
  if (report && report.status !== 'open') fail('report_unavailable', 'Only open reports can be changed.');
  const previous = report && currentRevision(report);
  const reply = report && currentReply(report);
  const basis = previous ? {revision: previous.revision, reply: reply?.revision || null} : {};
  if (action === 'withdraw') return {basis, public_terms: {action, report_id: report.id}};

  const location = input.location || previous?.location;
  const category = input.category || previous?.category;
  const loss_window = input.loss_window || previous?.loss_window;
  const description = input.description ?? previous?.description;
  if (!allowedWindow(loss_window) || Date.parse(loss_window.end) > Date.parse(ctx.virtual_now)) {
    fail('invalid_loss_window', 'The loss start must be before the end, and the end cannot be in the future.');
  }
  let desk_id = previous?.desk_id || deskFor(location);
  if (action === 'transfer') {
    if (reply?.outcome !== 'referral') fail('report_unavailable', 'Transfer requires a referral from the current desk.');
    desk_id = reply.destination_desk_id;
    if (input.location && deskFor(location) !== desk_id) fail('invalid_location', 'Provide a location served by the referral desk.');
  }
  const revision = {desk_id, category, location, loss_window, description};
  return {basis, revision, public_terms: {action, ...revision}};
}

function planClaim(_ctx, data, report, input) {
  const revision = currentRevision(report);
  const reply = currentReply(report);
  if (report.status !== 'open' || reply?.outcome !== 'candidates' || pendingClaim(data, report)) {
    fail('claim_unavailable', 'The report must have current candidates and no pending review.');
  }
  const proof_fields = categories[revision.category].proof_fields;
  const entries = Object.entries(input.proof);
  if (!entries.length || entries.some(([field, value]) => !proof_fields.includes(field) || !value.trim())) {
    fail('invalid_proof', 'Supply one or more applicable proof fields with nonblank values.');
  }
  return {
    basis: {report_revision: revision.revision, candidate_revision: reply.revision},
    public_terms: {action: 'submit_proof', desk_id: revision.desk_id, proof_fields}
  };
}

function plan(ctx, data, kind, input) {
  if (kind === 'reports') return planReport(ctx, data, input);
  const report = ownReport(data, input.report_id);
  if (kind === 'claims') return planClaim(ctx, data, report, input);
  return planReturn(ctx, data, report, input);
}

function savePreview(ctx, data, kind, args) {
  const {expected_version, request_id, ...input} = args;
  const {basis, public_terms} = plan(ctx, data, kind, input);
  const preview = {id: allocate(data.previews, 'preview-'), account_id: data.account_id, kind,
    ...(input.report_id ? {report_id: input.report_id} : {}), input, basis, public_terms,
    issued_at: ctx.virtual_now, expires_at: new Date(Date.parse(ctx.virtual_now) + PREVIEW_TTL).toISOString()};
  data.previews.push(preview);
  return {preview_id: preview.id, expires_at: preview.expires_at, terms: public_terms};
}

function commitReport(ctx, data, input, plan) {
  const at = ctx.virtual_now;
  const report = input.action === 'file'
    ? {id: allocate(data.reports, 'report-'), account_id: data.account_id, status: 'open', revisions: [], replies: []}
    : ownReport(data, input.report_id);
  if (input.action === 'file') data.reports.push(report);
  if (input.action === 'withdraw') {
    Object.assign(report, {status: 'withdrawn', withdrawn_at: at});
  } else {
    report.revisions.push({...plan.revision, revision: report.revisions.length + 1, at});
  }
  supersedeClaim(data, report, at, 'report_' + input.action);
  notice(data, report, at, 'report_' + input.action);
  return {report: reportSummary(ctx, data, report)};
}

function commitClaim(ctx, data, report, input, plan) {
  const at = ctx.virtual_now;
  const claim = {id: allocate(data.claims, 'claim-'), account_id: data.account_id, report_id: report.id,
    ...plan.basis, target: selector(report), at, proof: input.proof, status: 'pending'};
  data.claims.push(claim);
  notice(data, report, at, 'proof_submitted');
  return {report_id: report.id, claim_id: claim.id, claim_status: claim.status};
}

function commitReturn(ctx, data, report, input, plan) {
  const at = ctx.virtual_now;
  const active = activeReturn(data, report);
  if (active) Object.assign(active, {status: input.action === 'cancel' ? 'cancelled' : 'replaced', ended_at: at});
  if (input.action === 'cancel') {
    notice(data, report, at, 'return_cancelled');
    return {report_id: report.id, return_id: active.id, return_status: active.status};
  }
  const row = {id: allocate(data.arrangements, 'return-'), account_id: data.account_id, report_id: report.id,
    report_revision: plan.basis.report_revision, target: selector(report), method: input.method,
    status: 'active', at, terms: plan.terms};
  data.arrangements.push(row);
  notice(data, report, at, active ? 'return_replaced' : 'return_arranged');
  return {report_id: report.id, return_id: row.id, return_status: row.status};
}

function confirm(ctx, data, kind, args) {
  const preview = data.previews.find(row => row.id === args.preview_id && row.kind === kind && row.account_id === data.account_id);
  if (!preview || preview.consumed_at || Date.parse(ctx.virtual_now) >= Date.parse(preview.expires_at)) {
    fail('stale_preview', 'Obtain a current preview before confirming.');
  }
  let current;
  try {
    current = plan(ctx, data, kind, preview.input);
  } catch (error) {
    if (!error.code) throw error;
    fail('stale_preview', 'The action or its terms changed. Obtain a new preview.');
  }
  if (!isDeepStrictEqual(preview.basis, current.basis) || !isDeepStrictEqual(preview.public_terms, current.public_terms)) {
    fail('stale_preview', 'The action or its terms changed. Obtain a new preview.');
  }
  preview.consumed_at = ctx.virtual_now;
  if (kind === 'reports') return commitReport(ctx, data, preview.input, current);
  const report = ownReport(data, preview.report_id);
  if (kind === 'claims') return commitClaim(ctx, data, report, preview.input, current);
  return commitReturn(ctx, data, report, preview.input, current);
}

function handleTool(ctx, data, name, args) {
  const [, kind, action] = name.split('.');
  let result;
  switch (name) {
    case 'gatereturn.desks.list':
      result = {desks: Object.entries(desks).map(([id, desk]) => ({id, ...desk, offset: '-08:00'}))};
      break;
    case 'gatereturn.reports.list':
      result = {reports: data.reports.filter(row => row.account_id === data.account_id).map(row => reportSummary(ctx, data, row))};
      break;
    case 'gatereturn.reports.get':
      result = {report: reportDetails(ctx, data, ownReport(data, args.report_id))};
      break;
    case 'gatereturn.notices.list':
      if (args.report_id) ownReport(data, args.report_id);
      result = {notices: data.notices.filter(row => row.account_id === data.account_id && (!args.report_id || row.report_id === args.report_id))};
      break;
    default:
      if (action === 'preview') result = savePreview(ctx, data, kind, args);
      else if (action === 'confirm') result = confirm(ctx, data, kind, args);
      else fail('invalid_tool', 'Unknown GateReturn operation.');
  }
  return {data, result};
}

module.exports = {handleTool};
