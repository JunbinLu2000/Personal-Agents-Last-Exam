'use strict';

// Writes evidence/comparison.md, the GUI evidence index, from the three machine records:
// evidence/reference/captures.json (tests/reference.cjs), evidence/browser/sequence.json
// (tests/browser.cjs) and evidence/pairs/pairs.json (tests/pairs.cjs). Every count, date, version
// and the commit statement come from those records, so rerunning the scripts on a new commit
// regenerates a consistent index. Usage: node apps/gatereturn/tests/comparison.cjs

const fs = require('node:fs');
const path = require('node:path');

const evidence = path.resolve(__dirname, '../evidence');
const read = file => JSON.parse(fs.readFileSync(path.join(evidence, file), 'utf8'));
const caps = read('reference/captures.json');
const seq = read('browser/sequence.json');
const pairs = read('pairs/pairs.json');

const cell = s => String(s).replace(/\|/g, '/').replace(/\n/g, ' ');
const hm = iso => iso.slice(11, 16);
const day = iso => iso.slice(0, 10);
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

// Step number by its name, e.g. "required" → "04". Fails loudly if the walkthrough changed.
function num(name) {
  const step = seq.steps.find(s => s.file.replace(/\.png$/, '').endsWith('-' + name));
  if (!step) throw new Error('No walkthrough step named ' + name);
  return step.file.slice(0, 2);
}
const nums = (...names) => names.map(num).join(', ');
const kinds = kind => seq.steps.filter(s => s.kind === kind).map(s => s.file.slice(0, 2)).join(', ');

function commitParagraph(rev) {
  const app = 'apps/gatereturn';
  if (rev.state === 'committed') {
    return `**Commit.** The GateReturn screenshots were taken at commit \`${rev.commit}\`. When the walkthrough ran, every package file except \`evidence/\`, and the shared \`runtime/\`, matched that commit (\`sequence.json\` → \`revision\`). A later commit that adds only evidence leaves the pages unchanged. To confirm, this command should print nothing: \`git diff ${rev.commit.slice(0, 12)} <submitted commit> -- ${app} ':(exclude)${app}/evidence' runtime\`.`;
  }
  if (rev.state === 'uncommitted') {
    return `**Commit.** These screenshots come from an **uncommitted** working copy on parent \`${rev.parent}\`. \`sequence.json\` → \`revision.changed\` lists the ${plural(rev.changed.length, 'path')} that differed from it, and \`gui_files\` records the SHA-256 of each GUI file. To stamp a commit, commit the code, then rerun \`tests/browser.cjs\`, \`tests/pairs.cjs\` and \`tests/comparison.cjs\` on it (see [Reproduce](#reproduce)).`;
  }
  return `**Commit.** ${rev.note} \`gui_files\` in \`sequence.json\` records the SHA-256 of each GUI file.`;
}

function mcp(step) {
  const m = step.mcp_check;
  if (!m) return '—';
  if (!m.claims) return m.status || '—';
  const parts = [m.status];
  if (m.claims.length) parts.push('claims ' + m.claims.join(', '));
  if (m.arrangements.length) parts.push('returns ' + m.arrangements.join(', '));
  if (m.receipts.length) parts.push('receipts ' + m.receipts.join(', '));
  return parts.join('; ');
}

const TITLES = {W1: 'W1: file, refuse, refer and transfer, edit, withdraw', W2: 'W2: candidates, proof, more evidence, decline, conflict, approval',
  W3: 'W3: return options, pickup, replace, needs action, cancel', W4: 'W4: dispatch, delivery, collection, expiry, notices, reload, denial'};
const sequences = Object.entries(TITLES).map(([wf, title]) => ['### ' + title, '',
  '| # | Screenshot | Kind | Action | Expected | Revision · clock | Agent MCP read |', '| --- | --- | --- | --- | --- | --- | --- |',
  ...seq.steps.filter(s => s.workflow === wf).map(s => {
    const run = s.run.endsWith('pickup') ? 'B' : 'A';
    const name = s.file.slice(3, -4);
    return `| ${s.file.slice(0, 2)}${run} | [${name}](browser/${s.file}) | ${s.kind} | ${cell(s.action)} | ${cell(s.expected)} | r${s.state.version.revision} · ${s.state.virtual_now.slice(5, 16).replace('T', ' ')} | ${cell(mcp(s))} |`;
  })].join('\n')).join('\n\n');

const times = caps.captures.map(c => c.captured_at).sort();
// Captures whose page was changed locally before the screenshot (banner hidden, FAQ answers opened).
const adjusted = caps.captures.filter(c => c.page_adjustments?.length);
const adjustedText = adjusted.length ? ' ' + adjusted.map(c => c.id + ' (' + day(c.captured_at) + ' ' + hm(c.captured_at) + ' UTC): ' +
  c.page_adjustments.map(a => a.replace(/ \(.*\)$/, '')).join('; ')).join('. ') + '. Each change is recorded in `page_adjustments`; no consent choice was made and nothing was submitted.' : '';
const full = caps.captures.filter(c => c.kind.startsWith('full-page')).map(c => c.id);
const refRows = caps.captures.map(c => `| [${c.id}](reference/${c.file}) | ${c.url} | ${day(c.captured_at)} ${hm(c.captured_at)} UTC | ${cell(c.workflow)} | ${cell(c.shows)} |`).join('\n');
const pairRows = pairs.pairs.map(p => `| [${p.id}](pairs/${p.file}) | ${p.workflow} | ${p.title} | ${p.references.map(r => `[${r.id}](${r.file})`).join(', ')} | [${path.basename(p.implementation.file, '.png')}](${p.implementation.file}) | ${cell(p.differs)} |`).join('\n');
const runs = seq.runs.map(r => '`' + r.run + '`').join(' and ');
const accounts = [...new Set(seq.runs.map(r => '`' + r.account + '` (traveler ' + r.traveler + ')'))].join(', ');
const statuses = seq.gui_writes.reduce((m, w) => (m[w.status] = (m[w.status] || 0) + 1, m), {});
const refused = Object.entries(statuses).filter(([s]) => !['committed', 'stale_version'].includes(s)).map(([s, n]) => '`' + s + '`' + (n > 1 ? ' ×' + n : ''));
const r09 = caps.captures.find(c => c.id === 'R09');
const option = id => Object.values(caps.captures.find(c => c.id === id)?.select_options || {})[0] || [];

const doc = `# GateReturn GUI: reference comparison and workflow sequences

This index answers the [reviewer's 2026-12-01 request](https://github.com/MatrAIx-ai/Personal-Agents-Last-Exam/pull/247#issuecomment-7298357086) for a business GUI on the shared Web Host and its evidence under [submission evidence §1](../../../docs/submission-evidence.md#1-gui-reference-implementation-and-workflow-sequence). The approved plan deferred a browser interface. The GUI is a **post-approval deliverable** added under the maintainer's ruling that every Environment needs a GUI, as the [implementation review](https://github.com/MatrAIx-ai/Personal-Agents-Last-Exam/pull/247#pullrequestreview-6121611965) explains. Business rules, tools, schemas and events are unchanged.

This file is generated by [\`tests/comparison.cjs\`](../tests/comparison.cjs) from the three records below. Do not edit it by hand.

## What was captured, and how

| Evidence | Source | Details |
| --- | --- | --- |
| Original pages | [reference/captures.json](reference/captures.json), written by [\`tests/reference.cjs\`](../tests/reference.cjs) | ${caps.captures.length} captures on ${day(times[0])} between ${hm(times[0])} and ${hm(times.at(-1))} UTC, ${caps.browser}, viewport ${caps.viewport.width} × ${caps.viewport.height}${full.length ? ' (' + full.join(', ') + ' full page)' : ''}. Each entry has URL, final URL, HTTP status, capture time, SHA-256 and the workflow it maps to. Captured by an automated Playwright run by the contributor. Only GET requests were allowed, no text was typed and nothing was submitted. No redaction was needed: public pages, no personal data.${adjustedText} |
| GateReturn pages | [browser/sequence.json](browser/sequence.json), written by [\`tests/browser.cjs\`](../tests/browser.cjs) | ${seq.steps.length} ordered steps on ${day(seq.captured_at)} at ${hm(seq.captured_at)}–${hm(seq.finished_at)} UTC. GateReturn ${seq.app_version} on the public Web Host \`${seq.host}\` (runtime ${seq.runtime_version}), Playwright ${seq.playwright}, ${seq.browser}, Node ${seq.node.replace(/^v/, '')}, viewport ${seq.viewport.width} × ${seq.viewport.height}, full-page screenshots, locale ${seq.locale}. The page shows desk time, UTC−08:00. Fresh \`sandbox\` runs ${runs} from the package seed, account ${accounts}. |
| Side-by-side pairs | [pairs/pairs.json](pairs/pairs.json), written by [\`tests/pairs.cjs\`](../tests/pairs.cjs) | ${pairs.pairs.length} images, each with the original pages on the left and the GateReturn page on the right. Captions give the source URL and capture date, or the step, run, browser and commit. |

${commitParagraph(seq.revision)}

## Original pages

| ID | URL | Captured | Workflow | What it shows |
| --- | --- | --- | --- | --- |
${refRows}

R06 and R07 also record the full option lists of Odin's **Category** (${option('R06').length - 1} categories) and **Where Lost** (${option('R07').length - 1} places, including the A–D concourses, the satellites and "On Board the Aircraft") drop-downs. A headless browser cannot screenshot an open native drop-down. For R09, Odin uses native browser validation: "Submit Report" stays disabled until every required field is valid. \`captures.json\` records the ${r09?.invalid_fields?.length ?? 0} fields the browser reports as invalid, with its messages ("Please fill out this field.").

### Pages that cannot be captured, and proposed substitutes

| Page | Why it cannot be captured | Proposed substitute (for review) |
| --- | --- | --- |
| Odin after "Submit Report": confirmation page and email, day-3 and weekly updates, match notice, ownership check, pickup and FedEx shipping checkout | Reaching them means filing a real lost-item report with SEA Airport, with real contact details, for an item that was not lost. That would put a false case into a public service, and the approved plan uses no production accounts. | The public descriptions of those steps: SEA's page ([R01](reference/R01-sea-file-a-report.png): email confirmation, day-3 and weekly updates; [R04](reference/R04-sea-matching-and-return-faq.png): match by identifying details, email or phone notice with return options, FedEx shipping, collection by someone else) and Delta's FAQ ([R14](reference/R14-delta-faq.png): filing email, match notice with verification, about 30 days of searching, shipping checkout link). |
| Delta "Manage my report" (status, update, recovery method) | Needs a filed Delta report and its login, for the same reason | Delta's landing page ([R11](reference/R11-delta-landing.png)), which lists what that page does, and the FAQ ([R14](reference/R14-delta-faq.png)) |

**Pending reviewer decision:** please confirm these substitutes, or name another reference.

## Side-by-side pairs

The table summarizes the intentional differences. Each image also states what is the same.

| Pair | Workflow | Topic | Original | GateReturn | Intentional differences |
| --- | --- | --- | --- | --- | --- |
${pairRows}

Known gaps against the original form, already raised in the implementation review: the report has no item name, brand, model, flight number or preferred return method field (Should fix 2), and the data uses placeholder addresses (Must fix 2). The GUI shows the approved data model as it is. It does not invent fields.

## Ordered workflow sequences

Each row is one screenshot, in the order taken. It records the control used, the expected result and the persisted state after the step: the Core revision (epoch 1) and the App clock (2027, UTC−08:00). Every assertion in \`tests/browser.cjs\` passed${seq.passed ? '' : ' (**the recorded run did not pass; see sequence.json**)'}. The last column is an independent read of the same report through a separate Agent MCP connection (\`gatereturn.reports.get\`). \`sequence.json\` holds the full observed page text, the Infra snapshot summary, every GUI write with its \`request_id\` and \`expected_version\`, and every independent Infra or Agent MCP write. Run A is \`${seq.runs[0].run}\` and run B is \`${seq.runs[1].run}\`.

${sequences}

Desk and carrier actions are Infra events sent through a separate MCP connection. \`referral\`, \`intake\` and \`candidates\` are the prewritten envelopes from [\`fixtures/scenarios.json\`](../fixtures/scenarios.json) (\`headphones-shipping\`), applied unchanged. The other events use the same selector and target-window rules. Their exact envelopes are in \`sequence.json\` → \`independent_writes\`.

There were ${seq.gui_writes.length} GUI writes: ${statuses.committed || 0} committed, ${statuses.stale_version || 0} \`stale_version\` conflicts, and server refusals ${refused.join(', ') || 'none'}.

Covered states: empty (${num('empty-reports')}), refused in the page (${nums('required', 'amend-no-change')}) and by the server (${num('future-window')} \`invalid_loss_window\`, ${num('transfer-refused')} \`invalid_location\`, ${num('denied')} \`not_available\`), stale form after an independent Infra update (${num('stale-form')}) and after an independent Agent MCP write (${num('amend-stale')}, then ${num('independent-update')}), review before every write (${kinds('review')}), confirmation (${kinds('confirmation')}), \`more_evidence\` (${num('more-evidence')}), \`declined\` (${num('declined')}), approved (${num('verified')}), no match (${num('no-match')}), unavailable addresses with reasons (${num('shipping-options')}), \`needs_action\` (${num('needs-action')}), cancel (${num('cancel-review')}–${num('cancelled')}), collection (${num('collected')}), dispatch and delivery receipts (${num('in-transit')}–${num('delivered')}), reload (${num('after-reload')}), notices (${num('notices')}) and hold expiry (${num('expired')}).

## Host boundary checks

From the authenticated page, \`tests/browser.cjs\` also sends requests the business GUI must refuse. They are recorded in \`sequence.json\` → \`host_checks\`: ${seq.host_checks.map(c => c.check + ' → ' + c.status).join('; ')}. The page reported ${seq.browser_errors.length ? plural(seq.browser_errors.length, 'error') : 'no console or page errors'} outside that probe.

## Reproduce

From the PALE root, with a checkout that has LF line endings. The first command is needed once, for Playwright:

\`\`\`sh
npm ci && npx playwright install chromium
node apps/gatereturn/tests/browser.cjs      # GUI walkthrough → evidence/browser (offline, local Host)
node apps/gatereturn/tests/reference.cjs    # public reference pages → evidence/reference (network, GET only)
node apps/gatereturn/tests/pairs.cjs        # side-by-side images → evidence/pairs
node apps/gatereturn/tests/comparison.cjs   # this index
\`\`\`

To stamp a commit, run \`browser.cjs\`, \`pairs.cjs\` and \`comparison.cjs\` with that commit checked out and no other change to the package outside \`evidence/\` or to \`runtime/\`. Then commit the regenerated evidence on its own. The reference captures do not depend on the commit.

To use the GUI by hand, run \`node runtime/web/server.cjs --registry apps/gatereturn/registry.json --app gatereturn --run gate-demo --profile sandbox\` and open the printed link. Desk and carrier events still come from the separate Infra MCP connection (see the [App README](../README.md#writing-and-replaying-scenario-events)).
`;

fs.writeFileSync(path.join(evidence, 'comparison.md'), doc);
console.log('GUI evidence index → ' + path.join(evidence, 'comparison.md') + ' (' + seq.revision.state + ')');
