'use strict';

// Builds side-by-side comparison images: for each workflow, the original pages it follows (left,
// from evidence/reference) next to the GateReturn page (right, from evidence/browser). Each panel
// is labelled with its source URL and capture date, or with the walkthrough step, run and commit.
// Run tests/reference.cjs and tests/browser.cjs first, then tests/comparison.cjs after this.
// Usage: node apps/gatereturn/tests/pairs.cjs

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {pathToFileURL} = require('node:url');

const appRoot = path.resolve(__dirname, '..');
const repo = path.resolve(appRoot, '../..');
const {chromium} = require(require.resolve('playwright', {paths: [repo, process.cwd()]}));
const evidence = path.join(appRoot, 'evidence');
const out = path.join(evidence, 'pairs');
const captures = JSON.parse(fs.readFileSync(path.join(evidence, 'reference/captures.json'), 'utf8'));
const sequence = JSON.parse(fs.readFileSync(path.join(evidence, 'browser/sequence.json'), 'utf8'));

// Each pair: original references (left) and the matching GateReturn step (right).
const PAIRS = [
  {id: 'P01', workflow: 'W1', title: 'Who handles a lost item', refs: ['R10', 'R03'], step: '02-W1-desks',
    same: 'Responsibility depends on where the item was last seen: aircraft → airline; terminal and checkpoints → airport desk. Hours and contact rules are listed per desk.',
    differs: 'Two fictional desks instead of SFO\'s four departments; hours, cutoff and fee come from gatereturn.desks.list.'},
  {id: 'P02', workflow: 'W1', title: 'Report form', refs: ['R05', 'R06', 'R07'], step: '03-W1-form',
    same: 'One page in the same order: contact, about the item (category, description), where you lost it (place, area, date), then submit. "On board the aircraft" is a place choice, as in Odin\'s Where Lost list.',
    differs: 'Contact comes from the bound account, so no contact fields. No item name, brand, model, flight number, photo or preferred return method: the approved report has category, location, loss window and description only. The return method is chosen after verification (W3). Serial numbers are not asked here: proof is collected privately in W2.'},
  {id: 'P03', workflow: 'W1', title: 'Required fields refused', refs: ['R09'], step: '04-W1-required',
    same: 'Submitting an empty form is refused in the page and nothing is sent.',
    differs: 'Odin keeps "Submit Report" disabled and relies on native browser messages ("Please fill out this field."); GateReturn marks each missing field "Required" and lists them at the top.'},
  {id: 'P04', workflow: 'W1', title: 'Submit and confirmation', refs: ['R08', 'R01'], step: '07-W1-submitted',
    same: 'Submit, then an immediate confirmation with what happens next (SEA: email confirmation, updates on day 3 and weekly).',
    differs: 'Odin\'s confirmation page and email cannot be captured without filing a real report (see captures.json → inaccessible). GateReturn confirms on the page with the reference and desk, and adds a notice. A review step before submit is required by the approved preview/confirm contract.'},
  {id: 'P05', workflow: 'W1', title: 'Airline on-board report and transfer', refs: ['R11', 'R12', 'R13'], step: '11-W1-transfer-review',
    same: 'Items left on board go to the airline\'s own lost-and-found with the on-board location; SEA redirects travelers there.',
    differs: 'GateReturn keeps one report and moves it to the airline desk after a referral, under the same reference, instead of filing again on a separate airline site.'},
  {id: 'P06', workflow: 'W2', title: 'Possible match and proof of ownership', refs: ['R04', 'R14'], step: '13-W2-candidates',
    same: 'The desk matches reports with found items by identifying characteristics, notifies the owner and asks them to verify that the item is theirs.',
    differs: 'The match notice and verification screens are only reachable after filing a real report; SEA and Delta FAQ text is the substitute reference. GateReturn shows coarse candidate summaries and collects proof in the page instead of by email or phone.'},
  {id: 'P07', workflow: 'W3', title: 'Return options', refs: ['R07', 'R04'], step: '20-W3-shipping-options',
    same: '"Ship it to me" / "Pick it up in person" choices; FedEx-style shipping to an address; someone else may collect.',
    differs: 'Chosen after ownership is confirmed, from saved addresses with fee, dispatch and arrival, and named authorized collectors. Unavailable addresses show the reason.'},
  {id: 'P08', workflow: 'W4', title: 'Status and updates', refs: ['R01', 'R11'], step: '30-W4-notices',
    same: 'The traveler is told when the report is filed and kept updated; Delta\'s "Manage my report" shows status.',
    differs: 'Updates are in-app notices for each desk or carrier step instead of scheduled emails.'},
  {id: 'P09', workflow: 'W4', title: 'Shipped and delivered', refs: ['R14'], step: '28-W4-delivered',
    same: 'Return by shipping after verification; the traveler pays shipping at checkout.',
    differs: 'The post-checkout and delivery screens are not public (substitute: Delta FAQ text). GateReturn records a simulated charge on the shipping receipt and a delivery receipt; no payment is taken.'}
];

const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
// The walkthrough's own record of where the pages came from (see revision() in tests/browser.cjs).
function revisionText(rev) {
  if (!rev) throw new Error('evidence/browser/sequence.json has no revision; rerun tests/browser.cjs');
  if (rev.state === 'committed') return 'commit ' + rev.commit;
  if (rev.state === 'uncommitted') return 'uncommitted working copy on ' + rev.parent.slice(0, 12) + ' (' + rev.changed.length + ' paths differ)';
  if (rev.state === 'declared') return 'commit ' + rev.commit + ' (declared, not verified)';
  return 'commit unknown';
}
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function html(pair, refs, step) {
  const run = sequence.runs.find(r => r.run === step.run);
  const left = refs.map(r => `<figure><img src="${pathToFileURL(path.join(evidence, 'reference', r.file))}"><figcaption><b>${esc(r.id)}</b> ${esc(r.url)}<br>Captured ${esc(r.captured_at.slice(0, 10))} · ${esc(captures.browser)} · ${esc(r.kind)}</figcaption></figure>`).join('');
  return `<!doctype html><meta charset="utf-8"><style>
body{margin:0;font:13px/1.45 system-ui,Segoe UI,sans-serif;color:#1d2a26;background:#fff;width:1400px}
header{padding:16px 22px;background:#0f4a3c;color:#fff}header h1{margin:0;font-size:20px}header p{margin:4px 0 0;color:#d7e8e0}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:18px;padding:16px 22px}
h2{font-size:14px;margin:0 0 8px;text-transform:uppercase;letter-spacing:.06em;color:#1d7a5f}
figure{margin:0 0 14px;border:1px solid #dfe5e2;border-radius:8px;overflow:hidden}img{display:block;width:100%}
figcaption{padding:7px 10px;background:#f3f6f5;font-size:11.5px;color:#3e4b47;word-break:break-all}
.notes{padding:0 22px 18px;display:grid;grid-template-columns:1fr 1fr;gap:18px}.notes div{background:#f6f8f7;border-radius:8px;padding:10px 12px}
</style><header><h1>${esc(pair.id)} · ${esc(pair.workflow)} · ${esc(pair.title)}</h1><p>Left: original pages (public, not redistributed by the App). Right: GateReturn on the public Web Host.</p></header>
<div class="cols"><section><h2>Original</h2>${left}</section><section><h2>GateReturn</h2><figure><img src="${pathToFileURL(path.join(evidence, 'browser', step.file))}">
<figcaption><b>${esc(step.file)}</b> · run ${esc(step.run)} (account ${esc(run.account)}) · ${esc(sequence.browser)} · ${sequence.viewport.width}×${sequence.viewport.height}<br>
GateReturn ${esc(sequence.app_version)} · ${esc(revisionText(sequence.revision))} · captured ${esc(sequence.captured_at.slice(0, 10))}<br>Action: ${esc(step.action)}</figcaption></figure></section></div>
<div class="notes"><div><b>Same information, same place</b><br>${esc(pair.same)}</div><div><b>Intentional differences</b><br>${esc(pair.differs)}</div></div>`;
}

async function main() {
  fs.mkdirSync(out, {recursive: true});
  for (const f of fs.readdirSync(out)) if (/\.png$/.test(f)) fs.rmSync(path.join(out, f));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gatereturn-pairs-'));
  const browser = await chromium.launch();
  const index = {schema: 'gatereturn.gui-pairs.v1', generated_at: new Date().toISOString(), browser: 'Chromium ' + browser.version(),
    implementation_revision: sequence.revision, pairs: []};
  try {
    const page = await browser.newPage({viewport: {width: 1400, height: 900}});
    for (const pair of PAIRS) {
      const refs = pair.refs.map(id => captures.captures.find(c => c.id === id));
      const step = sequence.steps.find(s => s.file.startsWith(pair.step));
      if (refs.some(r => !r || r.status !== 'captured') || !step) throw new Error(pair.id + ': missing reference or step');
      const file = path.join(tmp, pair.id + '.html');
      fs.writeFileSync(file, html(pair, refs, step));
      await page.goto(pathToFileURL(file).href);
      await page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth));
      const name = pair.id + '-' + pair.workflow + '-' + pair.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '') + '.png';
      await page.screenshot({path: path.join(out, name), fullPage: true});
      index.pairs.push({id: pair.id, workflow: pair.workflow, title: pair.title, file: name, sha256: sha(path.join(out, name)),
        references: refs.map(r => ({id: r.id, file: 'reference/' + r.file, url: r.url, captured_at: r.captured_at})),
        implementation: {file: 'browser/' + step.file, run: step.run, action: step.action, version: step.state.version}, same: pair.same, differs: pair.differs});
    }
  } finally {
    await browser.close();
    fs.rmSync(tmp, {recursive: true, force: true});
  }
  fs.writeFileSync(path.join(out, 'pairs.json'), JSON.stringify(index, null, 2) + '\n');
  console.log('GUI comparison pairs: ' + index.pairs.length + ' → ' + out);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
