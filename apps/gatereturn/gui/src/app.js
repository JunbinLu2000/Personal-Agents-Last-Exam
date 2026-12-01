// GateReturn traveler Web interface. Every read and write goes through the Host's fixed
// Agent MCP connection (/api/call), with the same authorized tools and arguments an Agent uses.
// There is no browser-side business store: Refresh re-reads the App, forms keep the version
// they observed, and every write is previewed and then confirmed by the server.
import {el} from '/shared/client.js';

// ---------------------------------------------------------------- styles (App-owned)
const css = `
.gr-shell{min-height:100vh;background:#f3f5f4;color:#1d2a26;--g:#0f4a3c;--g2:#e3efe9;--g3:#1d7a5f;--ink:#1d2a26;--line:#dfe5e2;--mute:#5f6d68;--warn:#9a5b00;--bad:#b3362d;--ok:#1d7a5f}
.gr-shell .primary{background:var(--g3);border-color:var(--g3);color:#fff}
.gr-shell .primary:hover{background:var(--g3);filter:brightness(.93)}
.gr-shell .primary:disabled{background:#9fb9ae;border-color:#9fb9ae}
.gr-shell .danger{color:var(--bad);border-color:#efc9c4}
.gr-top{display:flex;align-items:center;gap:24px;padding:12px 32px;background:var(--g);color:#fff;position:sticky;top:0;z-index:5}
.gr-brand{display:flex;align-items:center;gap:10px;font-size:21px;letter-spacing:-.02em;white-space:nowrap}
.gr-brand small{font-size:12px;color:#b9d3c8;margin-left:4px;letter-spacing:0}
.gr-word b{font-weight:750}.gr-word{font-weight:350}
.gr-glyph{width:26px;height:26px;border-radius:6px 13px 13px 6px;background:#fff;position:relative}
.gr-glyph::after{content:"";position:absolute;left:6px;top:9px;width:8px;height:8px;border-radius:50%;background:var(--g)}
#nav{display:flex;gap:4px;flex:1}
#nav button{border:0;background:transparent;color:#d7e8e0;padding:8px 14px;border-radius:999px;font-weight:550}
#nav button:hover{background:#ffffff1a;color:#fff}
#nav button[aria-current=page]{background:#fff;color:var(--g)}
#nav .count{display:inline-block;min-width:18px;margin-left:6px;padding:0 6px;border-radius:999px;background:#ffffff26;font-size:11px;line-height:18px;text-align:center}
#nav button[aria-current=page] .count{background:var(--g2)}
#refresh{background:transparent;color:#fff;border-color:#ffffff55}
#refresh:hover{background:#ffffff1a}
#status{margin:14px 32px 0;height:auto;min-height:0;padding:0;background:none;border:0;font-size:13px}
#status:empty{display:none}
#status:not(:empty){display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 14px;border-radius:10px;background:#e8f4ee;color:#155a43;border:1px solid #c5e3d4}
#status[data-kind=error]{background:#fcecea;color:#8c2a22;border-color:#f3c8c3}
#status[data-kind=conflict]{background:#fff4e0;color:#734400;border-color:#f6d697}
#status button{padding:5px 12px}
.gr-main{padding:20px 32px 40px;max-width:1240px;margin:0 auto}
.gr-split{display:grid;grid-template-columns:330px minmax(0,1fr);gap:22px;align-items:start}
.gr-foot{padding:0 32px 28px;text-align:center;color:var(--mute);font-size:12px}
.gr-hero{background:var(--g);color:#fff;border-radius:16px;padding:26px 30px;margin-bottom:18px}
.gr-hero h1{font-size:28px;letter-spacing:-.02em;margin-bottom:8px}
.gr-hero p{color:#d7e8e0;max-width:780px;margin-top:6px}
.gr-hero a,.gr-hero .link{color:#fff;text-decoration:underline}
.gr-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:22px 26px;box-shadow:0 1px 2px #0f2a2008}
.gr-card+.gr-card{margin-top:16px}
.gr-card h2{font-size:20px;margin-bottom:6px}
.gr-card h3{font-size:15px;margin-bottom:4px}
.gr-section{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--g3);margin:22px 0 12px}
.gr-section:first-child{margin-top:0}
.gr-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px 18px}
.gr-grid3{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:14px 18px}
.gr-field{display:grid;gap:6px;font-size:13px}
.gr-field>span{font-weight:600}
.gr-field>span .req{color:var(--bad)}
.gr-field small{color:var(--mute);font-size:12px}
.gr-field .err{color:var(--bad);font-size:12px;font-weight:600}
.gr-field[data-invalid=true] input,.gr-field[data-invalid=true] select,.gr-field[data-invalid=true] textarea{border-color:var(--bad);background:#fffafa}
.gr-full{grid-column:1/-1}
.gr-seg{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.gr-seg button{border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;background:#fff;text-align:left}
.gr-seg button b{display:block;font-size:14px}
.gr-seg button span{display:block;font-size:12px;color:var(--mute);margin-top:2px}
.gr-seg button[aria-pressed=true]{border-color:var(--g3);background:var(--g2);box-shadow:0 0 0 3px #1d7a5f1f}
.gr-seg button:disabled{background:#f6f7f7;opacity:.75}
.gr-seg button:disabled span{color:var(--bad)}
.gr-note{background:#f3f6f5;border-radius:10px;padding:11px 14px;color:#3e4b47;font-size:13px}
.gr-hint{color:var(--mute);font-size:13px;margin-top:4px}
.gr-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:20px;align-items:center}
.gr-actions .primary{padding:10px 22px;font-weight:600}
.gr-alert{border-radius:10px;padding:12px 14px;margin:14px 0;font-size:13px;border:1px solid}
.gr-alert b{display:block;font-size:14px;margin-bottom:2px}
.gr-alert.info{background:#eef5fb;border-color:#cfe0f0;color:#1f4a6e}
.gr-alert.ok{background:#e8f4ee;border-color:#c5e3d4;color:#155a43}
.gr-alert.warn{background:#fff6e5;border-color:#f6d697;color:#6d4300}
.gr-alert.bad{background:#fcecea;border-color:#f3c8c3;color:#8c2a22}
.gr-pill{display:inline-block;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:650;background:#eef1f0;color:#46534f;white-space:nowrap}
.gr-pill.info{background:#e5eef8;color:#235486}.gr-pill.ok{background:#e1f1e9;color:var(--ok)}.gr-pill.warn{background:#fff0d6;color:var(--warn)}.gr-pill.bad{background:#fbe3e0;color:var(--bad)}
.gr-list{display:grid;gap:8px}
.gr-list h3{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:10px 4px 2px}
.gr-report{display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:12px;padding:13px 15px;background:#fff}
.gr-report[aria-pressed=true]{border-color:var(--g3);box-shadow:0 0 0 3px #1d7a5f1f;background:#f8fcfa}
.gr-report .top{display:flex;justify-content:space-between;gap:8px;align-items:center}
.gr-report b{font-size:14px}
.gr-report small{display:block;color:var(--mute);font-size:12px;margin-top:5px}
.gr-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start}
.gr-head h2{font-size:23px}
.gr-ref{color:var(--mute);font-size:13px;margin-top:3px}
.gr-track{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:18px 0 6px;counter-reset:s}
.gr-track li{list-style:none;font-size:11px;color:var(--mute);border-top:4px solid #e3e8e6;padding-top:7px}
.gr-track li.done{border-color:var(--g3);color:var(--ink)}
.gr-track li.now{border-color:var(--g3);color:var(--g3);font-weight:700}
.gr-track li.stop{border-color:var(--bad);color:var(--bad);font-weight:700}
.gr-track{padding:0}
.gr-rows{display:grid;margin-top:6px}
.gr-row{display:grid;grid-template-columns:170px minmax(0,1fr);gap:16px;padding:9px 0;border-bottom:1px solid #eef1f0;font-size:13px}
.gr-row>span{color:var(--mute)}
.gr-cands{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:12px 0}
.gr-cand{border:1px solid var(--line);border-radius:12px;padding:12px 14px;background:#fbfcfc}
.gr-cand b{display:block}.gr-cand small{display:block;color:var(--mute);margin-top:4px}
.gr-day{margin-top:10px}
.gr-day>b{display:block;font-size:13px;margin-bottom:6px}
.gr-chips{display:flex;gap:8px;flex-wrap:wrap}
.gr-chip{border:1.5px solid var(--line);border-radius:999px;padding:6px 13px;background:#fff;font-size:13px}
.gr-chip[aria-pressed=true]{border-color:var(--g3);background:var(--g2);color:var(--g);font-weight:650}
.gr-opts{display:grid;gap:10px}
.gr-opt{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center;border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;background:#fff;text-align:left;width:100%}
.gr-opt[aria-pressed=true]{border-color:var(--g3);background:var(--g2)}
.gr-opt:disabled{background:#f7f8f8;opacity:1;cursor:not-allowed}
.gr-opt:disabled b,.gr-opt:disabled .fee{color:#7d8784}
.gr-opt .dot{width:16px;height:16px;border-radius:50%;border:2px solid #b7c4bf}
.gr-opt[aria-pressed=true] .dot{border:5px solid var(--g3)}
.gr-opt small{display:block;color:var(--mute);font-size:12px;margin-top:2px}
.gr-opt .why{color:var(--bad);font-weight:600}
.gr-opt .fee{font-weight:700;white-space:nowrap}
.gr-review{border:1px solid #cfe3d9;background:#f6fbf8;border-radius:12px;padding:16px 18px;margin-top:16px}
.gr-review h3{font-size:16px;margin-bottom:8px}
.gr-review .gr-row{grid-template-columns:160px minmax(0,1fr)}
.gr-done{text-align:center;padding:34px 26px}
.gr-done .tick{display:inline-grid;place-items:center;width:52px;height:52px;border-radius:50%;background:var(--g2);color:var(--g3);font-size:26px;font-weight:700;margin-bottom:12px}
.gr-done h2{font-size:24px}
.gr-done ol{text-align:left;max-width:560px;margin:16px auto 0;padding-left:20px;color:#3e4b47;font-size:13px;line-height:1.8}
.gr-done .gr-actions{justify-content:center}
.gr-timeline{display:grid;gap:0;margin-top:6px}
.gr-ev{display:grid;grid-template-columns:150px minmax(0,1fr);gap:14px;padding:9px 0;border-bottom:1px solid #eef1f0;font-size:13px}
.gr-ev time{color:var(--mute);font-size:12px}
.gr-ev small{display:block;color:var(--mute)}
.gr-receipt{border:1px dashed #9cc3b2;border-radius:12px;padding:16px 18px;background:#fbfefc;margin-top:12px}
.gr-receipt h3{display:flex;justify-content:space-between;gap:10px}
.gr-notice{display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:12px;padding:13px 16px;background:#fff}
.gr-notice b{display:block;font-size:14px}
.gr-notice p{color:#3e4b47;font-size:13px;margin-top:3px}
.gr-notice small{display:block;color:var(--mute);font-size:12px;margin-top:6px}
.gr-desks{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px}
.gr-desks .gr-card{margin-top:0}
.gr-card .gr-grid,.gr-card .gr-grid3,.gr-review .gr-grid,.gr-review .gr-grid3{margin-top:14px}
.gr-card>.gr-field+.gr-grid{margin-top:14px}
.gr-desk h3{font-size:17px}
.gr-desk ul{margin:10px 0 0;padding-left:18px;color:#3e4b47;font-size:13px;line-height:1.8}
.gr-steps{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:12px}
.gr-steps div{background:#f6f8f7;border-radius:12px;padding:14px}
.gr-steps b{display:block;margin-bottom:4px}
.gr-steps p{font-size:13px;color:#3e4b47}
.gr-empty{color:var(--mute);text-align:center;padding:36px 12px}
.gr-empty h3{color:var(--ink);font-size:17px;margin-bottom:6px}
.gr-empty .gr-actions{justify-content:center}
.gr-shell[aria-busy=true]{cursor:progress}
@media (max-width:980px){.gr-split,.gr-desks,.gr-grid,.gr-grid3,.gr-steps{grid-template-columns:1fr}.gr-top{flex-wrap:wrap;padding:12px 16px;gap:10px}.gr-main{padding:16px}#status{margin:12px 16px 0}.gr-track{grid-template-columns:repeat(3,1fr)}.gr-row,.gr-ev,.gr-review .gr-row{grid-template-columns:1fr;gap:2px}}
`;
const sheet = new CSSStyleSheet();
sheet.replaceSync(css);
document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

// ---------------------------------------------------------------- vocabulary (presentation only)
const CATEGORY = {headphones: 'Headphones', umbrella: 'Umbrella', backpack: 'Backpack'};
// The proof fields each category's desk compares (App policy table in README.md).
const PROOF = {headphones: ['serial_number', 'purchase_reference'], umbrella: ['distinctive_marking', 'purchase_reference'],
  backpack: ['distinctive_marking', 'contents_reference']};
const PROOF_LABEL = {
  serial_number: ['Serial number', 'Printed on the device or its box, for example inside the headband.'],
  purchase_reference: ['Order or receipt number', 'From your purchase confirmation or receipt.'],
  distinctive_marking: ['Distinctive marking', 'A sticker, tape, tag, repair or mark only the owner would know.'],
  contents_reference: ['Something inside', 'Describe one thing that was inside the bag.']
};
const AREAS = {
  terminal: ['Gate seating', 'Concourse seating', 'Security checkpoint', 'Arrivals benches', 'Baggage claim', 'Ticketing', 'Restroom', 'Restaurant or shop', 'Ground transportation'],
  onboard: ['Seat pocket', 'Overhead bin', 'Under the seat', 'Cabin', 'Lavatory']
};
const WHERE = {terminal: 'In the terminal', onboard: 'On board the aircraft'};
const HANDLES = {
  terminal: ['Gates, concourses and seating areas', 'Security checkpoints (items arrive the next business day)', 'Baggage claim, ticketing and other public areas'],
  onboard: ['Items left on board: seat pockets, overhead bins, under the seat', 'Items found by cabin crew after landing', 'Not checked baggage, which stays with the baggage service office']
};
const STATUS = {open: ['Searching', 'info'], verified: ['Ownership confirmed', 'ok'], in_transit: ['On its way', 'warn'],
  closed: ['Returned', 'ok'], withdrawn: ['Withdrawn', ''], expired: ['Hold ended', 'bad']};
const REASON = {
  address_expires_before_arrival: 'This address expires before the estimated arrival.',
  address_inactive: 'This address is not active right now.',
  dispatch_after_hold: 'The next dispatch is after the hold ends.',
  domestic_shipping_only: 'We only ship to addresses in the United States.',
  no_window_before_hold: 'No desk opening is left before the hold ends.',
  pickup_window_ended: 'The pickup time has passed.',
  hold_expired: 'The desk hold has ended.',
  shipping_quote_changed: 'The shipping estimate changed after you confirmed.',
  no_matching_evidence: 'The details you sent did not match any of the possible items.',
  additional_proof_needed: 'More than one item could match, or a detail was missing.',
  item_unavailable: 'The matching item is no longer available.',
  ownership_verified: 'Your details matched one item.',
  report_amend: 'You changed the report.', report_transfer: 'The report moved to another desk.',
  report_withdraw: 'You withdrew the report.', desk_response_changed: 'The desk updated its reply.'
};
const CLAIM = {pending: ['Under review', 'info'], more_evidence: ['More proof needed', 'warn'], declined: ['Not accepted', 'bad'],
  approved: ['Accepted', 'ok'], superseded: ['No longer applies', '']};
const RETURN = {active: ['Confirmed', 'ok'], needs_action: ['Needs attention', 'warn'], expired: ['Hold ended', 'bad'], replaced: ['Replaced', ''],
  cancelled: ['Cancelled', ''], collected: ['Collected', 'ok'], dispatched: ['Shipped', 'ok'], delivered: ['Delivered', 'ok']};
const VIEWS = [['file', 'Report a lost item'], ['reports', 'My reports'], ['notices', 'Notices'], ['help', 'Desks & help']];

// ---------------------------------------------------------------- formatting (desk time)
const $ = id => document.getElementById(id);
let OFFSET = '-08:00';
let ZONE = 'Etc/GMT+8';
function setOffset(offset) {
  const m = /^([+-])(\d{2}):00$/.exec(offset || '');
  if (!m) return;
  OFFSET = offset;
  ZONE = Number(m[2]) === 0 ? 'UTC' : 'Etc/GMT' + (m[1] === '-' ? '+' : '-') + Number(m[2]);
  $('zone').textContent = 'UTC' + (m[1] === '-' ? '−' : '+') + m[2] + ':00';
}
const fmt = opts => new Intl.DateTimeFormat('en-US', {timeZone: ZONE, ...opts});
const when = v => fmt({weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}).format(new Date(v));
const day = v => fmt({weekday: 'short', month: 'short', day: 'numeric'}).format(new Date(v));
const clock = v => fmt({hour: 'numeric', minute: '2-digit'}).format(new Date(v));
function parts(v) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(v)).map(x => [x.type, x.value]));
  return {date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute};
}
const span = w => parts(w.start).date === parts(w.end).date ? day(w.start) + ', ' + clock(w.start) + '–' + clock(w.end) : when(w.start) + ' – ' + when(w.end);
const instant = (date, time) => date + 'T' + time + ':00' + OFFSET;
const money = cents => '$' + (cents / 100).toFixed(2);
const hour = h => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');

// ---------------------------------------------------------------- state
let csrf = '';
let tools = new Set();
let model = null;        // last consistent read: desks, reports, notices and their Core version
let detail = null;       // reports.get for the selected report, with its version
let view = sessionStorage.getItem('gr-view') || 'file';
let selected = sessionStorage.getItem('gr-report');
let draft = null;        // W1 filing form; keeps the version observed when it was opened
let flow = null;         // one report action at a time: transfer, amend, withdraw, proof, return, cancel
let retry = null;        // reuse a request ID for an unchanged retry after a lost response
let busy = false;
const people = new Map(); // names seen in authorized reads (collector options and receipts)

class AppError extends Error { constructor(message, code) { super(message); this.code = code; } }

function status(text, kind = 'ok', action = null) {
  const box = $('status');
  box.replaceChildren(...(text ? [el('span', {}, text), ...(action ? [action] : [])] : []));
  if (kind) box.dataset.kind = kind; else delete box.dataset.kind;
}

async function http(url, payload) {
  const init = payload === undefined ? {} : {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Pale-CSRF': csrf}, body: JSON.stringify(payload)};
  const response = await fetch(url, init);
  const body = await response.json();
  if (!response.ok) throw new AppError(body.error || 'Request failed.', 'http_' + response.status);
  return body;
}

async function call(name, args = {}) {
  const full = 'gatereturn.' + name;
  if (!tools.has(full)) throw new AppError('This action is not available for this account (' + name + ').', 'permission_denied');
  const result = await http('/api/call', {name: full, arguments: args});
  if (result.status !== 'ok' && result.status !== 'committed') throw new AppError(result.message || result.status, result.status);
  return result;
}

async function write(name, args, version) {
  const fingerprint = JSON.stringify([name, args, version]);
  if (retry?.fingerprint !== fingerprint) retry = {fingerprint, id: 'web-' + crypto.randomUUID()};
  const result = await call(name, {...args, expected_version: version, request_id: retry.id});
  retry = null;
  return result;
}

const sameVersion = (a, b) => a?.epoch === b?.epoch && a?.revision === b?.revision;

async function readAll() {
  tools = new Set((await http('/api/tools')).tools.map(t => t.name));
  const [desks, reports, notices] = await Promise.all([call('desks.list'), call('reports.list'), call('notices.list')]);
  if (!sameVersion(desks.version, reports.version) || !sameVersion(desks.version, notices.version)) return null;
  return {version: desks.version, desks: desks.desks, reports: reports.reports, notices: notices.notices};
}

function learn(report) {
  for (const c of report.return_options?.collectors || []) people.set(c.id, c.name);
  for (const r of report.receipts || []) if (r.collector_id && r.collector_name) people.set(r.collector_id, r.collector_name);
}

async function refresh() {
  let next = await readAll();
  if (!next) next = await readAll();
  if (!next) throw new AppError('Your reports changed while loading. Refresh again.', 'busy');
  model = next;
  setOffset(model.desks[0]?.offset);
  if (selected && !model.reports.some(r => r.report_id === selected)) selected = null;
  if (!selected) selected = defaultReport()?.report_id || null;
  detail = selected ? await call('reports.get', {report_id: selected}) : null;
  if (detail) learn(detail.report);
  if (!draft) draft = newDraft();
  // An untouched filing form has not observed anything yet; it adopts the latest version.
  if (!draft.done && !draft.preview && Object.values(draft.values).every(x => !x)) draft.version = model.version;
  render();
}

function defaultReport() {
  const active = ['verified', 'in_transit', 'open', 'expired'];
  return [...model.reports].reverse().find(r => active.includes(r.status)) || model.reports.at(-1);
}

// An explicit refresh keeps what the traveler typed in the filing form but adopts the new version.
async function reload(message = 'Updated from GateReturn.') {
  flow = null;
  if (draft && !draft.done) Object.assign(draft, {preview: null, error: null});
  await refresh();
  if (draft && !draft.done) draft.version = model.version;
  status(message);
}

async function run(action) {
  if (busy) return;
  busy = true;
  $('app').setAttribute('aria-busy', 'true');
  for (const b of document.querySelectorAll('#content button')) b.disabled = true;
  try {
    await action();
  } catch (error) {
    const target = view === 'file' ? draft : flow;
    if (error.code === 'stale_version') {
      if (target) Object.assign(target, {error: 'Nothing was saved: your reports changed after this form was opened.', code: error.code});
      status('Your reports changed after this form was opened (a desk update or another session). Nothing was saved. Refresh to load the latest details, then try again.',
        'conflict', el('button', {type: 'button', 'data-action': 'refresh-now', onclick: () => run(() => reload('Refreshed. Check the details and try again.'))}, 'Refresh now'));
    } else {
      if (target) Object.assign(target, {error: error.message, code: error.code});
      status(error.message, 'error');
    }
    render();
  } finally {
    busy = false;
    $('app').removeAttribute('aria-busy');
    for (const b of document.querySelectorAll('#content button')) if (!b.dataset.locked) b.disabled = false;
  }
}

function go(next) {
  view = next;
  sessionStorage.setItem('gr-view', view);
  status('');
  history.replaceState(null, '', location.pathname + (view === 'reports' && selected ? '#reports/' + selected : ''));
  render();
}

async function openReport(id) {
  const result = await call('reports.get', {report_id: id});
  selected = id;
  sessionStorage.setItem('gr-report', id);
  detail = result;
  learn(result.report);
  flow = null;
  go('reports');
}

// ---------------------------------------------------------------- small builders
const button = (label, onclick, attrs = {}) => el('button', {type: 'button', ...attrs, onclick: () => run(onclick)}, label);
const plain = (label, onclick, attrs = {}) => el('button', {type: 'button', ...attrs, onclick}, label);
const pill = ([text, tone]) => el('span', {class: 'gr-pill ' + (tone || '')}, text);
const card = (...children) => el('section', {class: 'gr-card'}, ...children);
const row = (k, v) => el('div', {class: 'gr-row'}, el('span', {}, k), el('strong', {}, v ?? '—'));
const alert = (tone, title, text, ...rest) => el('div', {class: 'gr-alert ' + tone, role: tone === 'bad' ? 'alert' : null}, el('b', {}, title), text ? el('span', {}, text) : null, ...rest);
const section = text => el('h3', {class: 'gr-section'}, text);
const deskOf = id => model.desks.find(d => d.id === id);
const deskName = id => deskOf(id)?.name || id;
const deskForKind = kind => model.desks.find(d => d.location_kind === kind);
const hoursOf = desk => 'Open daily ' + hour(desk.opens) + '–' + hour(desk.closes);
const person = id => people.get(id) || 'Named collector';
const statusOf = r => STATUS[r.status] || [r.status, ''];
const titleOf = r => CATEGORY[r.category] + ' · ' + r.location.area;

function field(label, input, {required = false, hint = null, error = null, wide = false} = {}) {
  // A choice group is not a labelable control: a <label> would forward clicks to its first button.
  const tag = ['INPUT', 'SELECT', 'TEXTAREA'].includes(input.tagName) ? 'label' : 'div';
  return el(tag, {class: 'gr-field' + (wide ? ' gr-full' : ''), 'data-invalid': error ? 'true' : null, role: tag === 'div' ? 'group' : null, 'aria-label': tag === 'div' ? label : null},
    el('span', {}, label, required ? el('span', {class: 'req'}, ' *') : null), input, hint ? el('small', {}, hint) : null,
    error ? el('span', {class: 'err'}, error) : null);
}

function input(state, key, attrs = {}) {
  const node = el(attrs.tag || 'input', {...attrs, tag: null, 'data-field': key});
  node.value = state.values[key] ?? '';
  node.addEventListener('input', () => { state.values[key] = node.value; });
  node.addEventListener('change', () => { state.values[key] = node.value; });
  return node;
}

function select(state, key, options, placeholder) {
  const node = el('select', {'data-field': key}, el('option', {value: ''}, placeholder), ...options.map(([v, l]) => el('option', {value: v}, l)));
  node.value = state.values[key] ?? '';
  node.addEventListener('change', () => { state.values[key] = node.value; });
  return node;
}

function segmented(state, key, options, onpick) {
  return el('div', {class: 'gr-seg', role: 'group', 'data-field': key}, ...options.map(([value, title, sub, disabled]) => el('button', {type: 'button',
    'data-choice': value, 'aria-pressed': String(state.values[key] === value), disabled: disabled ? true : null, 'data-locked': disabled ? 'true' : null,
    onclick: () => { state.values[key] = value; onpick?.(value); render(); }}, el('b', {}, title), sub ? el('span', {}, sub) : null)));
}

function areaList(kind) {
  return el('datalist', {id: 'areas-' + kind}, ...(AREAS[kind] || []).map(a => el('option', {value: a})));
}

function formError(state) {
  if (!state?.error) return null;
  const conflict = state.code === 'stale_version';
  return alert(conflict ? 'warn' : 'bad', conflict ? 'This form is out of date' : 'We could not continue', state.error);
}

function reviewBox(title, rows, note, ...buttons) {
  return el('div', {class: 'gr-review', 'data-review': 'true'}, el('h3', {}, title), el('div', {class: 'gr-rows'}, ...rows),
    note ? el('p', {class: 'gr-hint'}, note) : null, el('div', {class: 'gr-actions'}, ...buttons));
}

// ---------------------------------------------------------------- render
function render() {
  if (!model) return;
  const counts = {reports: model.reports.length, notices: model.notices.length};
  $('nav').replaceChildren(...VIEWS.map(([id, label]) => el('button', {type: 'button', 'data-view': id, 'aria-current': view === id ? 'page' : false,
    onclick: () => { if (id === 'file' && draft?.done) draft = newDraft(); go(id); }}, label, counts[id] ? el('span', {class: 'count'}, counts[id]) : null)));
  const content = $('content');
  content.replaceChildren(...({file: fileView, reports: reportsView, notices: noticesView, help: helpView}[view] || fileView)());
}

// ---------------------------------------------------------------- W1: report a lost item
function newDraft() {
  return {values: {kind: '', area: '', category: '', description: '', date: '', from: '', to: ''}, version: model?.version, errors: {}, preview: null, error: null, done: null};
}

function lossInput(values) {
  return {action: 'file', location: {kind: values.kind, area: values.area.trim()}, category: values.category,
    loss_window: {start: instant(values.date, values.from), end: instant(values.date, values.to)}, description: values.description.trim()};
}

function requireFields(state, keys) {
  state.errors = {};
  for (const k of keys) if (!String(state.values[k] ?? '').trim()) state.errors[k] = 'Required';
  if (Object.keys(state.errors).length) {
    state.error = 'Please complete the fields marked “Required”.';
    state.code = 'required';
    status('Please complete the required fields: ' + Object.keys(state.errors).map(k => ({kind: 'where lost', area: 'area', category: 'category',
      description: 'description', date: 'date lost', from: 'from', to: 'to'}[k] || k.replace(/_/g, ' '))).join(', ') + '.', 'error');
    render();
    return false;
  }
  return true;
}

async function reviewFiling() {
  draft.error = null;
  if (!requireFields(draft, ['category', 'description', 'kind', 'area', 'date', 'from', 'to'])) return;
  const result = await write('reports.preview', lossInput(draft.values), draft.version);
  draft.preview = {id: result.preview_id, expires_at: result.expires_at, terms: result.terms, version: result.version};
  status('Check your report, then submit it.');
  render();
}

async function submitFiling() {
  const result = await write('reports.confirm', {preview_id: draft.preview.id}, draft.preview.version);
  draft.done = result.report;
  selected = result.report.report_id;
  sessionStorage.setItem('gr-report', selected);
  await refresh();
  status('Report ' + result.report.report_id + ' submitted to ' + deskName(result.report.desk_id) + '.');
}

function fileView() {
  if (!draft) draft = newDraft();
  if (draft.done) return [filedView(draft.done)];
  const v = draft.values, e = draft.errors;
  const terminal = deskForKind('terminal'), onboard = deskForKind('onboard');
  const hero = el('div', {class: 'gr-hero'}, el('h1', {}, 'Report a lost item'),
    el('p', {}, 'Tell us what you lost and where you last had it. The desk responsible for that area compares your report with items turned in, and replies here.'),
    el('p', {}, 'Lost it on the plane? Choose “On board the aircraft”: the airline’s cabin property desk handles those. Filing a report is free.'));
  const locked = Boolean(draft.preview);
  const form = card(
    section('Your contact information'),
    el('p', {class: 'gr-note'}, 'We use the contact details on your GateReturn account. Desk replies and updates appear in My reports and Notices.'),
    section('About the item'),
    el('div', {class: 'gr-grid'},
      field('Category', select(draft, 'category', Object.entries(CATEGORY), 'Select category'), {required: true, error: e.category}),
      el('div'),
      field('Description', input(draft, 'description', {tag: 'textarea', rows: 3, maxlength: 1500, placeholder: 'Color, brand and model, case, stickers, anything distinctive'}),
        {required: true, error: e.description, wide: true, hint: 'Do not include serial numbers or receipts here. The desk asks for proof privately if it finds a possible match.'})),
    section('Where you lost it'),
    field('Where lost', segmented(draft, 'kind', [
      ['terminal', WHERE.terminal, terminal ? terminal.name + ' · ' + hoursOf(terminal) : ''],
      ['onboard', WHERE.onboard, onboard ? onboard.name + ' · ' + hoursOf(onboard) : '']]), {required: true, error: e.kind}),
    el('div', {class: 'gr-grid', style: null},
      field('Area', input(draft, 'area', {list: 'areas-' + (v.kind || 'terminal'), maxlength: 120, placeholder: v.kind === 'onboard' ? 'Seat pocket, overhead bin…' : 'Gate seating, security checkpoint…'}),
        {required: true, error: e.area, wide: true, hint: 'Choose a suggestion or describe the spot.'}),
      areaList(v.kind || 'terminal')),
    el('div', {class: 'gr-grid3'},
      field('Date lost', input(draft, 'date', {type: 'date'}), {required: true, error: e.date}),
      field('From', input(draft, 'from', {type: 'time'}), {required: true, error: e.from, hint: 'Last time you had it'}),
      field('To', input(draft, 'to', {type: 'time'}), {required: true, error: e.to, hint: 'When you noticed it was gone'})),
    formError(draft),
    locked ? null : el('div', {class: 'gr-actions'}, button('Review report', reviewFiling, {class: 'primary', 'data-action': 'review-report'})),
    locked ? filingReview() : null);
  if (locked) for (const n of form.querySelectorAll('input,select,textarea,.gr-seg button')) { n.disabled = true; n.dataset.locked = 'true'; }
  return [hero, form];
}

function filingReview() {
  const t = draft.preview.terms;
  return reviewBox('Check your report before submitting', [
    row('Handled by', deskName(t.desk_id) + ' (' + WHERE[t.location.kind].toLowerCase() + ')'),
    row('Item', CATEGORY[t.category]),
    row('Description', t.description),
    row('Where', t.location.area),
    row('When', span(t.loss_window))],
  'This review is held until ' + clock(draft.preview.expires_at) + '. After that, review the report again.',
  button('Submit report', submitFiling, {class: 'primary', 'data-action': 'submit-report'}),
  plain('Edit', () => { draft.preview = null; draft.error = null; status(''); render(); }, {'data-action': 'edit-report'}));
}

function filedView(report) {
  return card(el('div', {class: 'gr-done', 'data-confirmation': 'report'},
    el('div', {class: 'tick', 'aria-hidden': 'true'}, '✓'),
    el('h2', {}, 'Report submitted'),
    el('p', {class: 'gr-ref'}, 'Reference ' + report.report_id + ' · ' + deskName(report.desk_id)),
    el('ol', {},
      el('li', {}, deskName(report.desk_id) + ' compares your report with items turned in.'),
      el('li', {}, 'If the item is handled by another desk, you will be asked to transfer the report. The reference stays the same.'),
      el('li', {}, 'If there is a possible match, you send proof of ownership. The desk then confirms it is yours.'),
      el('li', {}, 'You choose to pick it up, send someone, or have it shipped.')),
    el('div', {class: 'gr-actions'},
      button('View report', () => openReport(report.report_id), {class: 'primary', 'data-action': 'view-report'}),
      plain('Report another item', () => { draft = newDraft(); render(); }, {'data-action': 'new-report'}))));
}

// ---------------------------------------------------------------- My reports
function reportsView() {
  const active = model.reports.filter(r => ['open', 'verified', 'in_transit', 'expired'].includes(r.status)).reverse();
  const past = model.reports.filter(r => !['open', 'verified', 'in_transit', 'expired'].includes(r.status)).reverse();
  const item = r => el('button', {type: 'button', class: 'gr-report', 'data-report': r.report_id, 'aria-pressed': String(r.report_id === selected),
    onclick: () => run(() => openReport(r.report_id))},
  el('div', {class: 'top'}, el('b', {}, titleOf(r)), pill(statusOf(r))),
  el('small', {}, r.report_id + ' · ' + deskName(r.desk_id)), el('small', {}, 'Lost ' + day(r.loss_window.start)));
  const list = el('div', {class: 'gr-list', 'aria-label': 'My reports'},
    ...(model.reports.length ? [] : [card(el('div', {class: 'gr-empty', 'data-empty': 'reports'}, el('h3', {}, 'No reports yet'),
      el('p', {}, 'When you report a lost item, you can follow it here.'),
      el('div', {class: 'gr-actions'}, plain('Report a lost item', () => go('file'), {class: 'primary', 'data-action': 'start-report'}))))]),
    active.length ? el('h3', {}, 'Active') : null, ...active.map(item),
    past.length ? el('h3', {}, 'Closed') : null, ...past.map(item));
  if (!model.reports.length) return [el('div', {}, list)];
  return [el('div', {class: 'gr-split'}, list, el('div', {}, ...(detail ? reportDetail(detail.report) : [card(el('p', {class: 'gr-empty'}, 'Select a report.'))])))];
}

function stage(r) {
  if (r.status === 'withdrawn') return -1;
  if (r.status === 'closed') return 6;
  if (r.status === 'in_transit') return 5;
  if (['verified', 'expired'].includes(r.status)) return r.arrangements.some(a => ['active', 'needs_action'].includes(a.status)) ? 4 : 3;
  if (r.claims.some(c => c.status === 'pending')) return 2;
  return r.latest_response ? 1 : 0;
}

function tracker(r) {
  const labels = ['Reported', 'Desk reply', 'Proof review', 'Ownership confirmed', 'Return arranged', 'Returned'];
  const s = stage(r);
  return el('ol', {class: 'gr-track', 'aria-label': 'Progress'}, ...labels.map((label, i) => el('li', {
    class: s < 0 ? (i === 0 ? 'done' : '') : r.status === 'expired' && i === Math.min(s, 4) ? 'stop' : i < s ? 'done' : i === s ? 'now' : ''}, label)));
}

function reportDetail(r) {
  const current = r.revisions.at(-1);
  const head = card(
    el('div', {class: 'gr-head'}, el('div', {}, el('h2', {}, CATEGORY[r.category] + ' lost ' + (r.location.kind === 'onboard' ? 'on board' : 'in the terminal')),
      el('p', {class: 'gr-ref'}, 'Reference ' + r.report_id + ' · handled by ' + deskName(r.desk_id))), pill(statusOf(r))),
    tracker(r), ...actionPanel(r));
  const details = card(el('h3', {}, 'Report details'), el('div', {class: 'gr-rows'},
    row('Item', CATEGORY[r.category]), row('Description', r.description), row('Where', WHERE[r.location.kind] + ' · ' + r.location.area),
    row('When', span(r.loss_window)), row('Desk', deskName(r.desk_id) + (r.revisions.length > 1 ? ' (report version ' + current.revision + ')' : '')),
    r.hold_until ? row('Held until', when(r.hold_until)) : null),
  r.status === 'open' && (!flow || flow.kind === 'proof' && !flow.preview) ? el('div', {class: 'gr-actions'},
    plain('Edit report', () => startFlow('amend', revisionValues(current)), {'data-action': 'amend'}),
    plain('Withdraw report', () => startFlow('withdraw'), {class: 'danger', 'data-action': 'withdraw'})) : null,
  flow && ['amend', 'withdraw'].includes(flow.kind) && flow.report_id === r.report_id ? (flow.kind === 'amend' ? reportForm(r) : withdrawForm(r)) : null);
  return [head, details, ...returnsCard(r), historyCard(r)];
}

function startFlow(kind, values = {}) {
  flow = {kind, report_id: detail.report.report_id, values, version: detail.version, errors: {}, preview: null, error: null};
  status('');
  render();
}

function revisionValues(rev) {
  const start = parts(rev.loss_window.start), end = parts(rev.loss_window.end);
  return {kind: rev.location.kind, area: rev.location.area, category: rev.category, description: rev.description, date: start.date, from: start.time, to: end.time};
}

// The state-specific next step, shown under the progress bar.
function actionPanel(r) {
  const out = [];
  const reply = r.latest_response;
  const claim = r.claims.at(-1);
  const pending = r.claims.find(c => c.status === 'pending');
  if (r.status === 'withdrawn') return [alert('info', 'You withdrew this report', 'The desk has stopped searching for this item.')];
  if (r.status === 'open') {
    if (!reply) out.push(alert('info', 'Waiting for ' + deskName(r.desk_id), 'The desk compares your report with items turned in and replies here. You will also see a notice.'));
    else if (reply.outcome === 'no_match') out.push(alert('info', 'No match yet', deskName(r.desk_id) + ' has not received anything matching your report (' + when(reply.at) + '). Your report stays open.'));
    else if (reply.outcome === 'referral') {
      out.push(alert('warn', 'Handled by ' + deskName(reply.destination_desk_id), deskName(r.desk_id) + ' says items lost ' + WHERE[deskOf(reply.destination_desk_id)?.location_kind]?.toLowerCase() +
        ' are handled by ' + deskName(reply.destination_desk_id) + '. Transfer your report to continue. Your reference stays the same.'));
      if (flow?.kind === 'transfer') out.push(transferForm(r, reply));
      else if (!flow) out.push(el('div', {class: 'gr-actions'}, plain('Transfer to ' + deskName(reply.destination_desk_id), () =>
        startFlow('transfer', {kind: deskOf(reply.destination_desk_id)?.location_kind || 'onboard', area: ''}), {class: 'primary', 'data-action': 'transfer'})));
    } else if (reply.outcome === 'candidates') {
      out.push(alert('ok', reply.candidates.length > 1 ? reply.candidates.length + ' possible matches' : 'A possible match',
        deskName(r.desk_id) + ' found ' + (reply.candidates.length > 1 ? 'items that could be yours' : 'an item that could be yours') + ' (' + when(reply.at) + '). Send proof of ownership so the desk can confirm.'));
      out.push(el('div', {class: 'gr-cands', 'aria-label': 'Possible matches'}, ...reply.candidates.map((c, i) => el('div', {class: 'gr-cand', 'data-candidate': String(i + 1)},
        el('b', {}, 'Possible match ' + (i + 1) + ': ' + c.color.replace(/^./, x => x.toUpperCase()) + ' ' + CATEGORY[c.category].toLowerCase()),
        el('small', {}, 'Found ' + day(c.found_date + 'T12:00:00' + OFFSET) + ' · ' + c.area), el('small', {}, deskName(c.desk_id))))));
      if (pending) out.push(alert('info', 'Proof sent ' + when(pending.at), 'Waiting for ' + deskName(pending.desk_id) + ' to compare it with the possible matches.'));
      else {
        if (claim?.status === 'more_evidence') out.push(alert('warn', 'The desk needs more proof', REASON[claim.reason] + ' Send all the details you have.'));
        if (claim?.status === 'declined') out.push(alert('bad', 'Your proof was not accepted', REASON[claim.reason] + ' Check the details and try again.'));
        // An edit or withdrawal in progress takes precedence over the proof form.
        if (!flow || flow.kind === 'proof') out.push(proofForm(r));
      }
    }
    return out;
  }
  if (r.status === 'expired') return [alert('bad', 'The hold has ended', 'The desk held your ' + CATEGORY[r.category].toLowerCase() + ' until ' + when(r.hold_until) +
    '. It can no longer be collected or shipped. Contact ' + deskName(r.desk_id) + ' for what happens next.')];
  if (r.status === 'verified') {
    const active = r.arrangements.find(a => ['active', 'needs_action'].includes(a.status));
    out.push(alert('ok', 'Ownership confirmed', 'The desk is holding your ' + CATEGORY[r.category].toLowerCase() + ' until ' + when(r.hold_until) + '.' +
      (active ? '' : ' Choose how to get it back before then.')));
    if (active) {
      out.push(arrangementCard(r, active));
      if (flow?.kind === 'return' || flow?.kind === 'cancel') out.push(flow.kind === 'return' ? returnForm(r, 'replace') : cancelForm(r, active));
      else if (!flow) out.push(el('div', {class: 'gr-actions'},
        plain(active.status === 'needs_action' ? 'Choose a new option' : 'Change', () => startFlow('return', {method: active.method}), {class: active.status === 'needs_action' ? 'primary' : '', 'data-action': 'replace-return'}),
        plain('Cancel arrangement', () => startFlow('cancel'), {class: 'danger', 'data-action': 'cancel-return'})));
    } else {
      if (flow?.kind !== 'return' || flow.report_id !== r.report_id) flow = {kind: 'return', report_id: r.report_id, values: {}, version: detail.version, errors: {}, preview: null, error: null};
      out.push(returnForm(r, 'arrange'));
    }
    return out;
  }
  if (r.status === 'in_transit') {
    const s = r.shipments.at(-1);
    return [alert('info', 'On its way', 'Shipped ' + when(s.dispatched_at) + ' to ' + s.address.label + '. Estimated arrival ' + when(s.arrival_at) + '. Tracking reference ' + s.shipment_ref + '.')];
  }
  if (r.status === 'closed') {
    const final = r.receipts.at(-1);
    return [alert('ok', r.resolution === 'collected' ? 'Collected' : 'Delivered', r.resolution === 'collected'
      ? 'Collected by ' + (final?.collector_name || 'the named collector') + ' on ' + when(final?.at) + '. This report is closed.'
      : 'Delivered on ' + when(final?.at) + '. This report is closed.')];
  }
  return out;
}

// ---------------------------------------------------------------- W1: transfer, amend, withdraw
function transferForm(r, reply) {
  const desk = deskOf(reply.destination_desk_id);
  const e = flow.errors;
  const box = el('div', {class: 'gr-review', 'data-form': 'transfer'}, el('h3', {}, 'Transfer to ' + desk.name),
    el('p', {class: 'gr-hint'}, 'Tell ' + desk.name + ' where you last had it. Proof you sent to ' + deskName(r.desk_id) + ' stays with that desk.'),
    field('Where lost', segmented(flow, 'kind', [['terminal', WHERE.terminal], ['onboard', WHERE.onboard]]), {required: true}),
    el('div', {class: 'gr-grid'}, field('Area', input(flow, 'area', {list: 'areas-' + flow.values.kind, maxlength: 120, placeholder: 'Seat pocket, overhead bin…'}), {required: true, error: e.area, wide: true}),
      areaList(flow.values.kind)),
    formError(flow));
  if (flow.preview) {
    const t = flow.preview.terms;
    box.append(reviewBox('Check the transfer', [row('New desk', deskName(t.desk_id)), row('Where', WHERE[t.location.kind] + ' · ' + t.location.area), row('Reference', r.report_id + ' (unchanged)')],
      'This review is held until ' + clock(flow.preview.expires_at) + '.',
      button('Transfer report', () => confirmFlow('reports', 'Report ' + r.report_id + ' transferred to ' + deskName(t.desk_id) + '.'), {class: 'primary', 'data-action': 'confirm-transfer'}),
      plain('Back', backFlow)));
    lock(box);
  } else box.append(el('div', {class: 'gr-actions'},
    button('Review transfer', async () => {
      if (!requireFields(flow, ['kind', 'area'])) return;
      await previewFlow('reports', {action: 'transfer', report_id: r.report_id, location: {kind: flow.values.kind, area: flow.values.area.trim()}});
    }, {class: 'primary', 'data-action': 'review-transfer'}), plain('Cancel', closeFlow)));
  return box;
}

function reportForm(r) {
  const e = flow.errors, v = flow.values;
  const box = el('div', {class: 'gr-review', 'data-form': 'amend'}, el('h3', {}, 'Edit report'),
    el('p', {class: 'gr-hint'}, 'Changes start a new report version. Proof already sent for the earlier version no longer applies.'),
    el('div', {class: 'gr-grid'},
      field('Category', select(flow, 'category', Object.entries(CATEGORY), 'Select category'), {required: true, error: e.category}),
      field('Area', input(flow, 'area', {list: 'areas-' + v.kind, maxlength: 120}), {required: true, error: e.area}), areaList(v.kind),
      field('Description', input(flow, 'description', {tag: 'textarea', rows: 3, maxlength: 1500}), {required: true, error: e.description, wide: true})),
    el('div', {class: 'gr-grid3'}, field('Date lost', input(flow, 'date', {type: 'date'}), {required: true, error: e.date}),
      field('From', input(flow, 'from', {type: 'time'}), {required: true, error: e.from}), field('To', input(flow, 'to', {type: 'time'}), {required: true, error: e.to})),
    formError(flow));
  if (flow.preview) {
    const t = flow.preview.terms;
    box.append(reviewBox('Check your changes', [row('Item', CATEGORY[t.category]), row('Description', t.description), row('Where', t.location.area), row('When', span(t.loss_window))],
      'This review is held until ' + clock(flow.preview.expires_at) + '.',
      button('Save changes', () => confirmFlow('reports', 'Report ' + r.report_id + ' updated.'), {class: 'primary', 'data-action': 'confirm-amend'}), plain('Back', backFlow)));
    lock(box);
  } else box.append(el('div', {class: 'gr-actions'}, button('Review changes', async () => {
    if (!requireFields(flow, ['category', 'area', 'description', 'date', 'from', 'to'])) return;
    const rev = r.revisions.at(-1);
    const start = instant(v.date, v.from), end = instant(v.date, v.to);
    const input = {action: 'amend', report_id: r.report_id};
    if (v.category !== rev.category) input.category = v.category;
    if (v.area.trim() !== rev.location.area) input.location = {kind: rev.location.kind, area: v.area.trim()};
    if (v.description.trim() !== rev.description) input.description = v.description.trim();
    if (Date.parse(start) !== Date.parse(rev.loss_window.start) || Date.parse(end) !== Date.parse(rev.loss_window.end)) input.loss_window = {start, end};
    if (Object.keys(input).length === 2) { flow.error = 'No changes to save.'; flow.code = 'no_change'; status('No changes to save.', 'error'); render(); return; }
    await previewFlow('reports', input);
  }, {class: 'primary', 'data-action': 'review-amend'}), plain('Cancel', closeFlow)));
  return box;
}

function withdrawForm(r) {
  const box = el('div', {class: 'gr-review', 'data-form': 'withdraw'}, el('h3', {}, 'Withdraw this report?'),
    el('p', {class: 'gr-hint'}, 'The desk stops searching for your ' + CATEGORY[r.category].toLowerCase() + '. You can file a new report later.'), formError(flow));
  if (flow.preview) box.append(el('div', {class: 'gr-actions'},
    button('Withdraw report', () => confirmFlow('reports', 'Report ' + r.report_id + ' withdrawn.'), {class: 'primary', 'data-action': 'confirm-withdraw'}), plain('Keep my report', closeFlow)));
  else box.append(el('div', {class: 'gr-actions'}, button('Continue', () => previewFlow('reports', {action: 'withdraw', report_id: r.report_id}), {class: 'primary', 'data-action': 'review-withdraw'}),
    plain('Keep my report', closeFlow)));
  return box;
}

async function previewFlow(kind, args) {
  flow.error = null;
  const result = await write(kind + '.preview', args, flow.version);
  flow.preview = {id: result.preview_id, expires_at: result.expires_at, terms: result.terms, version: result.version};
  status('Check the details, then confirm.');
  render();
}

async function confirmFlow(kind, message) {
  await write(kind + '.confirm', {preview_id: flow.preview.id}, flow.preview.version);
  flow = null;
  await refresh();
  status(message);
}

function backFlow() { flow.preview = null; flow.error = null; status(''); render(); }
function closeFlow() { flow = null; status(''); render(); }
function lock(box) { for (const n of box.querySelectorAll('input,select,textarea,.gr-seg button,.gr-chip,.gr-opt')) { n.disabled = true; n.dataset.locked = 'true'; } }

// ---------------------------------------------------------------- W2: proof of ownership
function proofForm(r) {
  if (flow?.kind !== 'proof' || flow.report_id !== r.report_id) flow = {kind: 'proof', report_id: r.report_id, values: {}, version: detail.version, errors: {}, preview: null, error: null};
  const fields = PROOF[r.category];
  const box = el('div', {class: 'gr-review', 'data-form': 'proof'}, el('h3', {}, 'Send proof of ownership'),
    el('p', {class: 'gr-hint'}, 'Only ' + deskName(r.desk_id) + ' sees these details. It compares them with the items it is holding. Send everything you have: a missing detail can delay the decision.'),
    el('div', {class: 'gr-grid'}, ...fields.map(k => field(PROOF_LABEL[k][0], input(flow, k, {maxlength: 250, autocomplete: 'off'}), {hint: PROOF_LABEL[k][1], error: flow.errors[k]}))),
    formError(flow));
  if (flow.preview) {
    const t = flow.preview.terms;
    box.append(reviewBox('Send this proof?', [row('Goes to', deskName(t.desk_id)), row('Details', fields.filter(k => flow.values[k]?.trim()).map(k => PROOF_LABEL[k][0]).join(', '))],
      'Only one review runs at a time. This review is held until ' + clock(flow.preview.expires_at) + '.',
      button('Send proof', () => confirmFlow('claims', 'Proof sent to ' + deskName(t.desk_id) + '. The desk will review it.'), {class: 'primary', 'data-action': 'confirm-proof'}), plain('Back', backFlow)));
    lock(box);
  } else box.append(el('div', {class: 'gr-actions'}, button('Review proof', async () => {
    const proof = Object.fromEntries(fields.filter(k => flow.values[k]?.trim()).map(k => [k, flow.values[k].trim()]));
    if (!Object.keys(proof).length) {
      flow.errors = Object.fromEntries(fields.map(k => [k, 'Enter at least one detail']));
      flow.error = 'Enter at least one proof detail.'; flow.code = 'required'; status('Enter at least one proof detail.', 'error'); render(); return;
    }
    flow.errors = {};
    await previewFlow('claims', {report_id: r.report_id, proof});
  }, {class: 'primary', 'data-action': 'review-proof'})));
  return box;
}

// ---------------------------------------------------------------- W3: return options
function slots(windows) {
  const out = [];
  for (const w of windows) {
    let t = Date.parse(w.start);
    const end = Date.parse(w.end);
    while (end - t >= 15 * 60000) {
      const next = Math.min(end, (Math.floor(t / 3600000) + 1) * 3600000);
      if (next - t >= 15 * 60000) out.push({start: new Date(t).toISOString(), end: new Date(next).toISOString()});
      t = next;
    }
  }
  return out;
}

function returnForm(r, action) {
  const o = r.return_options;
  const v = flow.values;
  const owner = o.collectors.find(c => c.method === 'personal');
  const delegates = o.collectors.filter(c => c.method === 'delegate');
  const shipping = o.addresses.some(a => a.available);
  const box = el('div', {class: action === 'arrange' ? '' : 'gr-review', 'data-form': 'return'},
    action === 'arrange' ? section('How would you like to get it back?') : el('h3', {}, 'Change how you get it back'),
    segmented(flow, 'method', [
      ['personal', 'Pick it up in person', owner ? owner.name + ' · ' + hoursOf(deskOf(r.desk_id)) : ''],
      ['delegate', 'Send someone to collect', delegates.length ? delegates.map(d => d.name).join(', ') : 'No authorized person on your account', !delegates.length],
      ['shipping', 'Ship it to me', shipping ? 'From ' + money(deskOf(r.desk_id).fee_cents) + ' · United States only' : 'No eligible saved address']]
    , () => { v.window = null; v.collector = null; v.address = null; flow.preview = null; flow.error = null; }));
  if (v.method === 'personal' || v.method === 'delegate') {
    const choices = v.method === 'personal' ? [owner] : delegates;
    if (v.method === 'personal') v.collector = owner?.id;
    if (v.method === 'delegate') box.append(section('Who will collect it?'), el('div', {class: 'gr-opts'}, ...choices.map(p => el('button', {type: 'button', class: 'gr-opt',
      'data-collector': p.id, 'aria-pressed': String(v.collector === p.id), onclick: () => { v.collector = p.id; render(); }},
    el('span', {class: 'dot'}), el('span', {}, el('b', {}, p.name), el('small', {}, 'Authorized on your account. Brings photo ID to the desk.')), el('span')))));
    const all = slots(o.pickup_windows);
    const byDay = new Map();
    for (const s of all) { const k = parts(s.start).date; if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(s); }
    box.append(section('When will ' + (v.method === 'personal' ? 'you' : 'they') + ' come to ' + deskName(r.desk_id) + '?'),
      all.length ? el('div', {}, ...[...byDay.values()].map(list => el('div', {class: 'gr-day'}, el('b', {}, day(list[0].start)),
        el('div', {class: 'gr-chips'}, ...list.map(s => el('button', {type: 'button', class: 'gr-chip', 'data-window': s.start,
          'aria-pressed': String(v.window?.start === s.start), onclick: () => { v.window = s; render(); }}, clock(s.start) + '–' + clock(s.end)))))))
        : alert('bad', 'No pickup time available', REASON[o.pickup_unavailable_reason] || 'No desk opening is left before the hold ends.'),
      el('p', {class: 'gr-hint'}, 'The desk hands the item only to the named person during the chosen time.'));
  }
  if (v.method === 'shipping') {
    box.append(section('Ship to a saved address'), el('div', {class: 'gr-opts'}, ...o.addresses.map(a => el('button', {type: 'button', class: 'gr-opt', 'data-address': a.address.id,
      'aria-pressed': String(v.address === a.address.id), disabled: a.available ? null : true, 'data-locked': a.available ? null : 'true', onclick: () => { v.address = a.address.id; render(); }},
    el('span', {class: 'dot'}),
    el('span', {}, el('b', {}, a.address.label), el('small', {}, a.address.line1 + ', ' + a.address.city + ', ' + a.address.region + ' ' + a.address.postal_code + (a.address.country !== 'US' ? ', ' + a.address.country : '')),
      el('small', {}, 'Ships by ' + when(a.quote.dispatch_by) + ' · arrives about ' + when(a.quote.arrival_at)),
      a.available ? null : el('small', {class: 'why'}, REASON[a.reason] || a.reason)),
    el('span', {class: 'fee'}, money(a.quote.fee_cents))))),
    el('p', {class: 'gr-hint'}, 'Simulated shipping: the fee is recorded when the desk ships the item. No payment is taken.'));
  }
  const problem = formError(flow);
  if (problem) box.append(problem);
  if (flow.preview) {
    const t = flow.preview.terms;
    const rows = t.method === 'shipping'
      ? [row('Method', 'Ship it to me'), row('Address', t.address.label + ' · ' + t.address.line1 + ', ' + t.address.city + ', ' + t.address.region + ' ' + t.address.postal_code),
        row('Shipping fee', money(t.fee_cents)), row('Ships by', when(t.dispatch_by)), row('Estimated arrival', when(t.arrival_at)), row('Desk holds it until', when(t.hold_until))]
      : [row('Method', t.method === 'personal' ? 'Pick it up in person' : 'Someone collects for you'), row('Collector', person(t.collector_id)),
        row('Pickup time', span(t.pickup_window)), row('Where', deskName(r.desk_id)), row('Desk holds it until', when(t.hold_until))];
    box.append(reviewBox(action === 'replace' ? 'Confirm the change' : 'Confirm your return', rows,
      (action === 'replace' ? 'Your current arrangement and its authorization end when you confirm. ' : '') + 'This review is held until ' + clock(flow.preview.expires_at) + '.',
      button(action === 'replace' ? 'Confirm change' : 'Confirm return', () => confirmFlow('returns', action === 'replace' ? 'Return changed.' : 'Return arranged.'), {class: 'primary', 'data-action': 'confirm-return'}),
      plain('Back', backFlow)));
    lock(box);
  } else if (v.method) {
    box.append(el('div', {class: 'gr-actions'}, button('Review', async () => {
      const args = {action, report_id: r.report_id, method: v.method};
      if (v.method === 'shipping') {
        if (!v.address) { flow.error = 'Choose an address.'; flow.code = 'required'; render(); return; }
        args.address_id = v.address;
      } else {
        if (!v.collector || !v.window) { flow.error = v.collector ? 'Choose a pickup time.' : 'Choose who will collect it.'; flow.code = 'required'; render(); return; }
        Object.assign(args, {collector_id: v.collector, pickup_window: v.window});
      }
      await previewFlow('returns', args);
    }, {class: 'primary', 'data-action': 'review-return'}), action === 'replace' ? plain('Keep current arrangement', closeFlow) : null));
  }
  return box;
}

function arrangementTerms(a) {
  const t = a.terms;
  return t.address ? 'Ship to ' + t.address.label + ' (' + t.address.line1 + ', ' + t.address.city + ') · ' + money(t.fee_cents) + ' · arrives about ' + when(t.arrival_at)
    : (a.method === 'personal' ? 'You collect' : person(t.collector_id) + ' collects') + ' · ' + span(t.pickup_window);
}

function arrangementCard(r, a) {
  const t = a.terms;
  return el('div', {class: 'gr-review', 'data-arrangement': a.return_id},
    el('div', {class: 'gr-head'}, el('h3', {}, a.method === 'shipping' ? 'Shipping arranged' : 'Pickup arranged'), pill(RETURN[a.status] || [a.status, ''])),
    a.status === 'needs_action' ? alert('warn', 'This arrangement needs attention', (REASON[a.reason] || a.reason) + ' Choose a new option before ' + when(r.hold_until) + '.') : null,
    el('div', {class: 'gr-rows'}, ...(a.method === 'shipping'
      ? [row('Address', t.address.label + ' · ' + t.address.line1 + ', ' + t.address.city + ', ' + t.address.region + ' ' + t.address.postal_code), row('Shipping fee', money(t.fee_cents)),
        row('Ships by', when(t.dispatch_by)), row('Estimated arrival', when(t.arrival_at))]
      : [row('Collector', person(t.collector_id) + (a.method === 'personal' ? ' (you)' : ' (authorized)')), row('Pickup time', span(t.pickup_window)), row('Where', deskName(r.desk_id) + ' · ' + hoursOf(deskOf(r.desk_id)))]),
    row('Confirmed', when(a.at) + ' · ' + a.return_id)));
}

function cancelForm(r, active) {
  const box = el('div', {class: 'gr-review', 'data-form': 'cancel'}, el('h3', {}, 'Cancel this arrangement?'),
    el('p', {class: 'gr-hint'}, active.method === 'shipping' ? 'The desk will not ship the item.' : 'The authorization for ' + person(active.terms.collector_id) + ' ends immediately.'),
    el('p', {class: 'gr-hint'}, 'The desk keeps holding your item until ' + when(r.hold_until) + '. You can arrange a return again before then.'), formError(flow));
  if (flow.preview) box.append(el('div', {class: 'gr-actions'},
    button('Cancel arrangement', () => confirmFlow('returns', 'Arrangement cancelled. The desk keeps holding your item.'), {class: 'primary', 'data-action': 'confirm-cancel'}), plain('Keep it', closeFlow)));
  else box.append(el('div', {class: 'gr-actions'}, button('Continue', () => previewFlow('returns', {action: 'cancel', report_id: r.report_id}), {class: 'primary', 'data-action': 'review-cancel'}),
    plain('Keep it', closeFlow)));
  return box;
}

function returnsCard(r) {
  const out = [];
  const past = r.arrangements.filter(a => !['active', 'needs_action'].includes(a.status) || r.status !== 'verified');
  for (const receipt of r.receipts) out.push(el('div', {class: 'gr-receipt', 'data-receipt': receipt.type},
    el('h3', {}, el('span', {}, receipt.type === 'collected' ? 'Collection receipt' : receipt.type === 'dispatched' ? 'Shipping receipt' : 'Delivery receipt'), el('small', {}, receipt.id)),
    el('div', {class: 'gr-rows'},
      row('Date', when(receipt.at)),
      receipt.type === 'collected' ? row('Collected by', receipt.collector_name) : null,
      receipt.shipment_ref ? row('Tracking reference', receipt.shipment_ref) : null,
      receipt.address ? row('Shipped to', receipt.address.label + ' · ' + receipt.address.line1 + ', ' + receipt.address.city) : null,
      receipt.charge_cents !== undefined ? row('Shipping charge', money(receipt.charge_cents) + ' (simulated, not a payment)') : null,
      row('From', deskName(r.desk_id)))));
  if (!past.length && !out.length) return [];
  return [card(el('h3', {}, 'Return'), past.length ? el('div', {class: 'gr-rows'}, ...past.map(a => el('div', {class: 'gr-row', 'data-return': a.return_id},
    el('span', {}, when(a.at)), el('strong', {}, arrangementTerms(a) + ' — ', (RETURN[a.status] || [a.status])[0])))) : null, ...out)];
}

// ---------------------------------------------------------------- history
function historyCard(r) {
  // [time, title, detail, order]: order breaks ties between steps recorded at the same desk time
  // (a reply precedes the transfer it prompted; a decision precedes the next proof).
  const events = [];
  for (const rev of r.revisions) events.push([rev.at, rev.revision === 1 ? 'Report filed with ' + deskName(rev.desk_id)
    : rev.desk_id !== r.revisions[rev.revision - 2].desk_id ? 'Transferred to ' + deskName(rev.desk_id) : 'Report updated (version ' + rev.revision + ')',
  WHERE[rev.location.kind] + ' · ' + rev.location.area, rev.revision === 1 ? 0 : 2]);
  for (const reply of r.responses) events.push([reply.at, {no_match: 'Desk reply: no match yet', referral: 'Desk reply: handled by ' + deskName(reply.destination_desk_id),
    candidates: 'Desk reply: ' + (reply.candidates?.length || 0) + ' possible match' + (reply.candidates?.length === 1 ? '' : 'es')}[reply.outcome], 'Report version ' + reply.report_revision, 1]);
  for (const c of r.claims) {
    events.push([c.at, 'Proof sent to ' + deskName(c.desk_id), 'Review ' + c.claim_id, 4]);
    if (c.decided_at) events.push([c.decided_at, 'Proof review: ' + CLAIM[c.status][0].toLowerCase(), REASON[c.reason] || '', 3]);
  }
  for (const a of r.arrangements) events.push([a.at, (a.method === 'shipping' ? 'Shipping' : 'Pickup') + ' arranged', arrangementTerms(a), 5]);
  for (const x of r.receipts) events.push([x.at, {collected: 'Collected', dispatched: 'Shipped', delivered: 'Delivered'}[x.type] || x.type, x.collector_name || x.shipment_ref || '', 6]);
  if (r.status === 'withdrawn') events.push([model.notices.find(n => n.report_id === r.report_id && n.type === 'report_withdraw')?.at || null, 'Report withdrawn', '', 7]);
  events.sort((a, b) => ((a[0] ? Date.parse(a[0]) : Infinity) - (b[0] ? Date.parse(b[0]) : Infinity)) || a[3] - b[3]);
  return card(el('h3', {}, 'History'), el('div', {class: 'gr-timeline'}, ...events.map(([at, title, sub]) => el('div', {class: 'gr-ev'},
    el('time', {}, at ? when(at) : ''), el('div', {}, el('strong', {}, title), sub ? el('small', {}, sub) : null)))));
}

// ---------------------------------------------------------------- W4: notices
const NOTICE = {
  report_file: ['We received your report', () => 'The desk will compare it with items turned in and reply here.'],
  report_amend: ['Report updated', () => 'Your changes were saved.'],
  report_transfer: ['Report transferred', r => 'Now handled by ' + deskName(r.desk_id) + '. Your reference stays the same.'],
  report_withdraw: ['Report withdrawn', () => 'The desk has stopped searching.'],
  desk_no_match: ['No match yet', () => 'Nothing matching your report has been turned in. Your report stays open.'],
  desk_referral: ['Handled by another desk', () => 'Transfer your report to continue.'],
  desk_candidates: ['Possible match found', () => 'Send proof of ownership so the desk can confirm.'],
  proof_submitted: ['Proof received', () => 'The desk will review it.'],
  claim_more_evidence: ['More proof needed', n => REASON[n.reason] || ''],
  claim_declined: ['Proof not accepted', n => REASON[n.reason] || ''],
  claim_approved: ['Ownership confirmed', () => 'Choose how to get your item back.'],
  return_arranged: ['Return arranged', () => 'Your pickup or shipment is confirmed.'],
  return_replaced: ['Return changed', () => 'Your earlier arrangement no longer applies.'],
  return_cancelled: ['Return cancelled', () => 'The desk keeps holding your item.'],
  return_collected: ['Item collected', () => 'Your report is closed. The receipt is in the report.'],
  return_dispatched: ['Item shipped', () => 'Your item is on its way.'],
  return_delivered: ['Item delivered', () => 'Your report is closed. The receipt is in the report.']
};

function noticesView() {
  const rows = [...model.notices].reverse();
  const byId = new Map(model.reports.map(r => [r.report_id, r]));
  return [el('div', {class: 'gr-list', 'aria-label': 'Notices', 'data-notices': String(rows.length)},
    el('h2', {}, 'Notices'),
    el('p', {class: 'gr-hint'}, 'Updates from the desks about your reports, newest first.'),
    ...(rows.length ? rows.map(n => {
      const r = byId.get(n.report_id);
      const [title, text] = NOTICE[n.type] || [n.type.replace(/_/g, ' '), () => ''];
      return el('button', {type: 'button', class: 'gr-notice', 'data-notice': n.id, onclick: () => run(() => openReport(n.report_id))},
        el('b', {}, title), el('p', {}, text(n.type.startsWith('claim_') ? n : r || {})), el('small', {}, when(n.at) + ' · ' + (r ? titleOf(r) + ' · ' : '') + n.report_id));
    }) : [card(el('div', {class: 'gr-empty', 'data-empty': 'notices'}, el('h3', {}, 'No notices yet'), el('p', {}, 'Desk replies and return updates appear here.')))]))];
}

// ---------------------------------------------------------------- desks & help
function helpView() {
  return [el('div', {class: 'gr-hero'}, el('h1', {}, 'Who handles your lost item'),
    el('p', {}, 'Where you lost it decides which desk looks for it. If you are not sure, file with the desk you think is right: a desk that does not handle your item refers the report, and you transfer it without losing your reference.')),
  el('div', {class: 'gr-desks'}, ...model.desks.map(d => card(el('div', {class: 'gr-desk', 'data-desk': d.id},
    el('span', {class: 'gr-pill ' + (d.location_kind === 'onboard' ? 'info' : 'ok')}, WHERE[d.location_kind]),
    el('h3', {}, d.name),
    el('ul', {}, ...HANDLES[d.location_kind].map(t => el('li', {}, t))),
    el('div', {class: 'gr-rows'},
      row('Hours', hoursOf(d) + ' (desk time)'),
      row('Same-day shipping', 'Ships items confirmed before ' + hour(d.dispatch)),
      row('Ship-back fee', money(d.fee_cents) + ', United States addresses only'),
      row('Collection', 'In person, or by someone you authorized')))))),
  card(el('h3', {}, 'How it works'), el('div', {class: 'gr-steps'},
    el('div', {}, el('b', {}, '1. Report'), el('p', {}, 'Tell the desk what you lost, where and when. Filing is free.')),
    el('div', {}, el('b', {}, '2. Possible match'), el('p', {}, 'The desk replies with possible matches, no match yet, or a referral to the other desk.')),
    el('div', {}, el('b', {}, '3. Prove it is yours'), el('p', {}, 'Send details only the owner knows. The desk confirms one item and holds it for you.')),
    el('div', {}, el('b', {}, '4. Get it back'), el('p', {}, 'Pick it up, send someone you authorized, or have it shipped before the hold ends.')))),
  card(el('h3', {}, 'Good to know'), el('div', {class: 'gr-rows'},
    row('Holding period', 'Each confirmed item shows how long the desk holds it. After that it can no longer be collected or shipped.'),
    row('Someone else collecting', 'Only people authorized on your GateReturn account can collect for you.'),
    row('Updates', 'Every desk reply and return step appears in Notices.')))];
}

// ---------------------------------------------------------------- start
$('refresh').onclick = () => run(() => reload());
// Deep links such as #reports/report-1 open through the same authorized read.
window.addEventListener('hashchange', () => {
  const link = location.hash.match(/^#reports\/([A-Za-z0-9_.:-]+)$/);
  if (link && model) run(() => openReport(link[1]));
});
run(async () => {
  const token = new URLSearchParams(location.hash.slice(1)).get('access');
  const deepLink = !token && location.hash.match(/^#reports\/([A-Za-z0-9_.:-]+)$/);
  if (token) history.replaceState(null, '', location.pathname);
  csrf = (await http('/session', token ? {token} : undefined)).csrf;
  await refresh();
  if (deepLink) await openReport(deepLink[1]);
});
