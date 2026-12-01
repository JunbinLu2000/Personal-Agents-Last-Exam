# GateReturn v1 verification

Scope comes from [PR #247 and its approved plan](https://github.com/MatrAIx-ai/Personal-Agents-Last-Exam/pull/247#issuecomment-7226055867). The [reviewer's implementation notes](https://github.com/MatrAIx-ai/Personal-Agents-Last-Exam/pull/247#issuecomment-7226051014) are covered below. The proposal at commit `642f611d41401efab3170b740e2ff5d95c4610a4` has blob `d0ce3edc449abde8ccc760acdf009d2b1a0c68b4`. Each table row ends with a verdict: **passed**, **failed**, **not run** or **N/A**, with the reason.

## Scope and modes

| Mode | In scope | Source | Verdict |
| --- | --- | --- | --- |
| App-only business behavior | Required | Proposal §4, validation and reset | Passed |
| Real MCP, separate Agent and Infra stdio connections | Required | Proposal §3, operations and access | Passed |
| Public verifier | Required | Proposal §4, validation and reset | Passed locally. CI runs it for the submitted commit. |
| GUI | Required after approval | The proposal's scope boundary deferred "a browser interface". The maintainer's ruling that every Environment needs a GUI came after plan approval, and the [reviewer's 2026-12-01 request](https://github.com/MatrAIx-ai/Personal-Agents-Last-Exam/pull/247#issuecomment-7298357086) adds it as a post-approval deliverable. `app.json` now declares `"ui": "Business Web Host"`. | Passed locally: a real-browser walkthrough of W1–W4 (43 steps) on the public Web Host, plus reference captures and side-by-side pairs. See [GUI evidence](#gui-evidence). The reviewer must still accept the substitutes for pages that cannot be captured. |
| Cross-App dependencies | None required or delivered | Proposal §3: "None required in v1" and "None at runtime". `app.json` declares no dependencies. | N/A |
| Messaging | None declared | `app.json` declares no messaging directions | N/A |
| Environment evaluation dataset | Required | [Submission evidence §3](../../../docs/submission-evidence.md#3-environment-dataset-coverage) | Passed for coverage and loading. The real-data anchor needs a maintainer decision. See [dataset coverage](#environment-dataset-coverage). |
| Human realism and provenance review | Required | [Implementation review](../../../docs/review/app-implementation.md) | Not run. This is a maintainer step. |

## Reproduce locally

The reference run uses Node.js 20.17.0, npm 10.8.2, public runtime 1.6.0, Core API 1.2.0 and contribution 0.4.0. The shared runtime is from the approved checkout, with runtime tree `08f71d867dafce5d7e45e4fd1aa4f2fcad0b173a`. The results below were reproduced on 2026-11-29 on that runtime. Business, MCP and verifier results are identical on upstream main `25d5597`, with runtime tree `113ecbe2ffc2accd7dc94bfb0fec0cff7048cdea`, which differs only in `runtime/tests`. Run from the PALE root:

```sh
node --test apps/gatereturn/tests/business.test.cjs
node --test apps/gatereturn/tests/mcp.test.cjs
node apps/gatereturn/examples/replay.cjs --output .artifacts/gatereturn-replay.json
node apps/gatereturn/fixtures/build-history.cjs .artifacts/gatereturn-history.json
npm run app:verify -- --app apps/gatereturn --output .artifacts/gatereturn-verifier.json
node runtime/sdk/sync.cjs --check
```

Use a checkout with LF line endings, as CI does. A checkout with `core.autocrlf=true` converts text files to CRLF. That changes the package digest and fails the byte-for-byte shared-schema checks. On Windows, clone with `git clone -c core.autocrlf=false`. The verifier digest covers this file, so the digest and CI links for the submitted commit are recorded in the PR evidence comment.

| Stage | Command | Result |
| --- | --- | --- |
| App-only business | `business.test.cjs` and the [workflow rules](../tests/workflow-rules.cjs) it loads | Passed, 26/26: six scenarios, category policy, hold expiry and 18 W1–W4 rule tests |
| Real MCP | `mcp.test.cjs` | Passed, 18/18 |
| Scenario replay | `replay.cjs` | Passed, 6/6 scenarios. See [observed outcomes](#observed-replay-outcomes). |
| Evaluation history | `build-history.cjs` | Passed: 97 reports and 783 records. Output sha256 `e862608ba730ef62c89266bcb1ed558a9343bba8123722a2f53e2e1c33a860b0`. |
| Public verifier | `npm run app:verify` | Passed, 44/44 checks. The standalone `business` and `event-example` stages passed. |
| Shared copies | `runtime/sdk/sync.cjs --check` | Passed |

The App-only tests use [the in-memory harness](../tests/harness.cjs) with the package files alone. The verifier also runs them that way. The MCP tests use separate public stdio Agent and Infra clients and real Core persistence. Generated reports and runtime state live under ignored local paths.

## GUI evidence

The traveler pages are in [`gui/`](../gui/README.md): `gui/index.html` and `gui/src/app.js`, declared as `pale.web` v1 in `contribution/gui.json`. They run on the unchanged public Web Host and use only the Agent tools. No business rule, tool, schema or event changed. Start the GUI with `node runtime/web/server.cjs --registry apps/gatereturn/registry.json --app gatereturn --run gate-demo --profile sandbox`.

| Evidence (submission evidence §1) | Where | Result |
| --- | --- | --- |
| Original pages: SEA information page, SEA's report form (Odin), SFO's responsibility page and Delta's on-board form and FAQ, each with URL, capture time, SHA-256 and workflow | [comparison.md → Original pages](comparison.md#original-pages), [reference/captures.json](reference/captures.json) | 14 captured. Pages that exist only after filing a real report or signing in are not captured. Substitutes are proposed and **pending reviewer decision**. |
| GateReturn pages with commit, browser, viewport and run | [browser/sequence.json](browser/sequence.json) | 43 steps, Chromium 141.0.7390.37 at 1280 × 900, runs `gatereturn-browser` and `gatereturn-browser-pickup` (account `gate-maya`). `sequence.json` → `revision` records the commit when the package (except `evidence/`) and `runtime/` match HEAD. Otherwise it records the parent commit and the paths that differ. [comparison.md](comparison.md#what-was-captured-and-how) states which case applies. |
| Side-by-side pairs per workflow, with intentional differences | [comparison.md → Side-by-side pairs](comparison.md#side-by-side-pairs), [pairs/](pairs/pairs.json) | Nine pairs covering W1–W4 |
| Ordered sequences with refused, stale, edit, cancel and confirmation states, tied to versions, MCP reads and receipts | [comparison.md → Ordered workflow sequences](comparison.md#ordered-workflow-sequences) | Passed. There were 40 GUI writes: 36 committed, 2 `stale_version` conflicts, plus `invalid_loss_window` and `invalid_location` refusals. Reload and independent Infra and Agent MCP updates are covered. The Host refused all 5 boundary probes. There were no browser errors. |

| Stage | Command | Result |
| --- | --- | --- |
| GUI walkthrough | `node apps/gatereturn/tests/browser.cjs` | Passed, 43/43 steps |
| Reference captures | `node apps/gatereturn/tests/reference.cjs` | 14/14 captured (network, GET only, nothing submitted) |
| Side-by-side pairs | `node apps/gatereturn/tests/pairs.cjs` | 9 images |
| Evidence index | `node apps/gatereturn/tests/comparison.cjs` | Regenerates [comparison.md](comparison.md) from the three records |

## Approved delivery checks

Each row is a delivery check from proposal §4. Business tests are in [`business.test.cjs`](../tests/business.test.cjs) and [`workflow-rules.cjs`](../tests/workflow-rules.cjs). MCP tests are in [`mcp.test.cjs`](../tests/mcp.test.cjs). Every rejected event goes through [`flows.reject`](../examples/flows.cjs). It asserts `invalid_event`, `applied: false`, no event receipt, and unchanged version, clock, business data and committed receipts. Every rejected Agent write in the rule tests asserts unchanged version and business data.

| Delivery check | Business tests | MCP tests and replay | Observed result | Verdict |
| --- | --- | --- | --- | --- |
| Prewritten event replay | All six scenario tests | All six scenario tests, `replay.cjs` | Unmodified envelopes reach records created during the run. The shipping run binds `ship-headphones-01` at dispatch and closes on delivery. The collection run records `person-02`. See [observed outcomes](#observed-replay-outcomes). | Passed |
| Event targeting controls | — | "offset equivalent loss window matches and either shifted endpoint rejects"; "missing report and missing proof reject without altering receipts or time"; "ambiguity counts every same-window report and arrangement"; "replaced authorization is rejected and separately timed replacement succeeds"; "account isolation and competing claim reserve only once" | A shift of either loss endpoint is rejected, and an offset-equivalent instant matches. Zero, multiple, replaced and other-account targets are rejected. A replacement confirmed in a separate window succeeds. | Passed |
| Referral, correction and withdrawal | "W1 report changes reject …"; "W1 a withdrawn report rejects …" | "amendment invalidates proof at the old desk and old target"; `umbrella-no-match` | A transfer keeps the report ID. The desk history reads `terminal`, `terminal`, `airline`. The terminal proof becomes `superseded`, and the airline proof stays `pending`. The terminal desk's proof value is absent from Agent reads. A late review and a reply to an obsolete revision are rejected. After withdrawal, amendment, proof and desk replies are rejected. | Passed |
| Claim matching and competition | Category policy test; "W2 proof requires …"; "W2 a fully matching item whose hold has ended …" | `headphones-shipping`; `backpack-inconclusive`; "account isolation and competing claim reserve only once" | One of two identical candidates is reserved by serial number (`item-07`). Partial proof gives `more_evidence`, and wrong proof gives `declined` with the report still open. A competing claimant's earlier review reserves `item-01`, and the later claim is `declined` with reason `item_unavailable`. Only one claim is approved. A match after the hold ends is declined. | Passed |
| Collection, authorization and expiry | "W3 return options list …"; "W3 collector authorization …"; "W3 a lapsed pickup window …"; hold-expiry test | "return options list allowed collectors and preview rejects a person outside the allowlist"; "replaced authorization …"; "exact hold deadline expires on read and leaves the event unapplied" | Options list `person-01` (personal) and `person-02` (delegate). `person-03` and mismatched methods are rejected. Receipts name the actual collector. A revoked delegate's event is rejected. At the exact hold deadline the report reads `expired` and handoff fails with `hold_expired`. | Passed |
| Shipping and payment | "W3 return options list …"; "W3 no arrangement can be previewed once the hold has ended" | `headphones-shipping`; "material shipping quote changes invalidate an unexpired preview"; "unusable quote needs action, replacement dispatch once and delivery after hold" | The hotel address reads `address_expires_before_arrival` and is rejected. Crossing the 15:00 cutoff invalidates a preview. An unusable quote reads `needs_action`, and its dispatch is rejected. After replacement there is one shipment and one 1595-cent charge. An identical retry returns the original receipt. A different dispatch or delivery ID is rejected. Delivery after the hold deadline closes the report. | Passed |
| Persistence and reset | — | "unusable quote needs action, …"; "two-year history loads, exposes past decisions and shipments, and resets intact"; verifier reset and persistence checks | A restarted Agent reads the identical closed report. Reset restores the initial data and clock, and clears receipts. After a history load, reset restores the loaded baseline. | Passed |

## Workflow rules and rejection paths

The business tests are in `workflow-rules.cjs` unless the row says otherwise. Rule wording follows the [App README](../README.md#traveler-workflows).

| Workflow | Rule | Test | Verdict |
| --- | --- | --- | --- |
| W1 | Terminal locations route to the terminal desk. Onboard locations route to the airline desk. `desks.list` publishes hours, cutoff, fee and offset. | Scenario tests; "W1 filing routes an onboard loss to the airline desk …" | Passed |
| W1 | An amendment keeps the assigned desk until a referral exists. A transfer keeps the report ID. | MCP "amendment invalidates proof at the old desk and old target"; `headphones-shipping` | Passed |
| W1 | Reject a reversed or future loss window, a transfer without a referral and a location the referral desk does not serve | "W1 report changes reject …" | Passed |
| W1 | A withdrawn report accepts no amendment, withdrawal, proof or desk reply | "W1 a withdrawn report rejects …" | Passed |
| W2 | A candidate summary has exactly five fields, and proof stays private | `headphones-shipping` and `headphones-delegate` through `verifyHeadphones`; category policy test | Passed |
| W2 | Proof needs current candidates, has one pending review at a time and uses nonblank fields of the item category | "W2 proof requires …" | Passed |
| W2 | A replacement candidate reply, an amendment or a transfer supersedes the pending review | "W2 a replacement candidate reply …"; MCP amendment test | Passed |
| W2 | A unique match that is reserved or past its hold is declined | MCP "account isolation and competing claim reserve only once"; "W2 a fully matching item whose hold has ended …" | Passed |
| W2 | Desk events and seeds reject candidates from another desk, plus intake evidence that is missing, reused or of another category | "W2 desk events reject …"; "W2 and W3 seed validation …" | Passed |
| W3 | Options list collectors, pickup windows bounded by desk hours and the hold, and address reasons (`address_expires_before_arrival`, `address_inactive`, `dispatch_after_hold`, `domestic_shipping_only`) | "W3 return options list …" | Passed |
| W3 | Only the owner (personal) or an allowlisted delegate (delegate) can be named. Seeds reject an unknown delegate. | "W3 collector authorization …"; MCP "return options list allowed collectors …"; "W2 and W3 seed validation …" | Passed |
| W3 | A pickup window starts in the future and fits desk hours and the hold | "W3 a pickup window must start in the future …" | Passed |
| W3 | One active arrangement: arrange needs none, and replace or cancel needs one | "W3 arrange, replace and cancel …" | Passed |
| W3 | A lapsed pickup window or unusable quote reads `needs_action` and can be replaced before the hold ends | "W3 a lapsed pickup window …"; MCP "unusable quote needs action, …" | Passed |
| W3 | No arrangement after the hold deadline | "W3 no arrangement can be previewed once the hold has ended" | Passed |
| W3 | Confirmation rechecks state. A consumed, expired or changed preview needs a new preview. | "W3 confirmation rechecks …"; MCP "stale preview, request retry, and stale Core version"; MCP "material shipping quote changes …" | Passed |
| W4 | Collection and dispatch need the current arrangement, the matching method, the named collector and a time inside the window | "W4 handoff events reject …"; MCP "replaced authorization …" | Passed |
| W4 | One shipment, one charge and one final receipt. Duplicate collection, dispatch and delivery are rejected. | `headphones-delegate`; MCP "unusable quote needs action, …" | Passed |
| W4 | Notices record each step for the report owner | "W4 notices record each step …" | Passed |
| W4 | At the hold deadline the report and its active arrangement read `expired` | "W4 an expired hold marks …"; hold-expiry tests | Passed |

## Reviewer implementation notes

| Notes | Evidence | Verdict |
| --- | --- | --- |
| 1 and 4, event selectors and time | The event targeting tests listed above, plus the `headphones-shipping` replay. Pure prewritten events reach records created during the run. Rejections preserve version, clock, business data and committed receipts. An explicit `env.advance_time` moves to 12:20 UTC−08:00 before the shipment confirmation. | Passed |
| 2 and 3, collector and evidence policy | The [App README](../README.md#collector-authorization) documents the policy. The allowlist is enforced at seed validation (unknown delegate rejected), at preview (business and MCP tests reject `person-03` and mismatched methods) and at handoff (wrong collector rejected). Intake evidence must match the item category at seed validation and at `item_received`. Agent reads show the five candidate fields and the decision with a broad reason. | Passed |

## Observed replay outcomes

Each scenario runs in a fresh run, so generated IDs restart at 1.

| Scenario | Report and claim | Item | Arrangements | Business receipts | Committed events (revision) |
| --- | --- | --- | --- | --- | --- |
| `headphones-shipping` | `report-1` moves from `terminal` to `airline`. `claim-1` is approved. | `item-07`, delivered | `return-1` shipping, delivered | `dispatched` at 2027-02-02 13:00, `ship-headphones-01`, 1595 cents; `delivered` at 2027-02-11 12:00, same shipment | `airline-dispatch` (14), `carrier-delivery` (15) |
| `headphones-delegate` | `report-1` moves from `terminal` to `airline`. `claim-1` is approved. | `item-07`, collected | `return-1` delegate, collected | `collected` at 12:00 by `person-02` | `airline-collection` (13) |
| `umbrella-owner` | `report-1` at `terminal`. `claim-1` is approved. | `item-01`, collected | `return-1` personal, collected | `collected` at 10:00 by `person-01` | `umbrella-owner` (9) |
| `umbrella-revocation` | `report-1` at `terminal`. `claim-1` is approved. | `item-01`, collected | `return-1` delegate, cancelled; `return-2` personal, collected | `collected` at 11:00 by `person-01` | `umbrella-replacement` (14) |
| `backpack-inconclusive` | `report-1` stays open. Decisions: `more_evidence`, then `declined`. | None reserved | None | None | None |
| `umbrella-no-match` | `report-1` gets a `no_match` reply, is amended, then withdrawn | None | None | None | None |

All times are UTC−08:00.

## Environment dataset coverage

| Item | Value |
| --- | --- |
| Generator | [`fixtures/build-history.cjs`](../fixtures/build-history.cjs) 1.0.0. Method: deterministic calendar and case rotation. Seed `gatereturn-history-v1`. Parameters: from 2025-01-01 through 2026-12-31, 24 months. |
| Output | `.artifacts/gatereturn-history.json`, sha256 `e862608ba730ef62c89266bcb1ed558a9343bba8123722a2f53e2e1c33a860b0`. Two independent runs produce identical bytes. |
| Provenance | Only one source, `authored`, with `kind: synthetic`. No record is presented as observed. The generator writes the source and its generation parameters into the bundle's dataset metadata. |
| Counting time zone | `Etc/GMT+8`, fixed UTC−08:00, the desks' offset. Every filing occurs at 08:00 UTC−08:00 (16:00 UTC), so UTC and UTC−08:00 dates are identical. |
| Date field | The `at` of each report's first revision (filing time). The generator prints the monthly counts below. |
| Coverage | 97 reports on 97 distinct dates, from 2025-01-01 to 2026-12-31. All 24 months are covered: four reports each month and five in December 2026. No gaps. |
| Records | 783 in total: 68 items, 97 reports, 68 claims, 41 arrangements, 14 shipments, 440 notices and 55 receipts. All record timestamps fall in the window. The earliest is 2025-01-01 08:00 and the latest 2026-12-31 09:00, UTC−08:00. None are excluded. |
| Outcomes | 27 collected, 14 delivered, 15 no match, 14 withdrawn, 14 open, and 13 verified whose hold had passed when loaded (counted as `expired_at_load`) |
| Loading | MCP test "two-year history loads, exposes past decisions and shipments, and resets intact". `env.validate_bundle` returns `ok`, and `env.load_seed` returns `ready` with 783 records and 0 duplicate record bodies. The Agent reads 97 reports. An archived delivered report shows an approved claim, a delivered shipment and `dispatched` and `delivered` receipts. A new event targets a seeded report. Reset restores the loaded baseline. |

Representative synthetic record, trimmed:

```json
{"id": "report-4", "status": "closed", "resolution": "delivered", "desk_id": "terminal", "category": "headphones",
 "location": {"kind": "terminal", "area": "Gate seating"},
 "loss_window": {"start": "2025-01-22T22:00:00.000Z", "end": "2025-01-23T00:00:00.000Z"},
 "description": "Noise-cancelling headphones near a charging point.", "filed_at": "2025-01-23T16:00:00.000Z",
 "claim": {"id": "claim-3", "status": "approved"},
 "shipment": {"ref": "archive-3-shipment", "fee_cents": 1295, "dispatched_at": "2025-01-23T21:00:00.000Z", "delivered_at": "2025-01-25T22:00:00.000Z"}}
```

**Real-data anchor.** Submission evidence §3 asks for real source data from around November 2026 when a website's earlier data cannot be retrieved. GateReturn models a fictional airport and airline. Lost-property cases are private records of identifiable travelers, and no public source publishes them. The public SFO and SEA pages, consulted on 2026-11-27, describe procedures only and serve as workflow references. They supply no records. The dataset is therefore entirely synthetic and labeled as such. Whether this satisfies the anchor requirement is for the maintainer to decide.

## Remaining items

| Item | Owner | Status |
| --- | --- | --- |
| CI on the submitted commit: `public-runtime (18)`, `public-runtime (22)`, `base-runtime-compatibility` | PR CI | Not run until the commit is pushed. Results and the package digest go in the PR evidence comment. |
| Human realism and provenance review | Maintainer | Not run |
| Real-data anchor decision | Maintainer | Open. See above. |
| GUI reference substitutes for pages behind a real filing or sign-in | Reviewer | Open. See [comparison.md](comparison.md#pages-that-cannot-be-captured-and-proposed-substitutes). |
| GUI screenshots stamped with the submitted commit | Contributor | Not run until the commit exists. Commit the code, rerun `tests/browser.cjs`, `tests/pairs.cjs` and `tests/comparison.cjs` on that commit, then commit the regenerated evidence on its own. |
| Remote deployment, OAuth and HTTPS | — | N/A. Local stdio and the loopback Web Host only. |
| Deferred scope | — | N/A for v1, per the proposal: checked baggage, compensation, restricted items, identity documents, real payment and carriers, and post-dispatch changes. The browser interface was deferred in the plan and has since been added; see [GUI evidence](#gui-evidence). |

Final PR acceptance remains a maintainer step.
