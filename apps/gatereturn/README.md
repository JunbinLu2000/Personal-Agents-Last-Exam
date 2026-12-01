# GateReturn

GateReturn is a synthetic lost-property MCP App for a fictional airport and airline. A traveler can report or correct a loss, submit evidence to the assigned desk, and arrange a pickup or domestic shipment after verification. Trusted scenario events supply desk and carrier actions.

The [approved proposal](../../proposals/environment/airport-lost-and-found.md) is at PALE commit `642f611d41401efab3170b740e2ff5d95c4610a4`. The same checkout pins public runtime **1.6.0**, Core API **1.2.0**, contribution revision **0.4.0**, and runtime tree `08f71d867dafce5d7e45e4fd1aa4f2fcad0b173a`. Node.js 18+ suffices; execution is local and offline.

## Run and replay

From the PALE root:

```sh
node --test apps/gatereturn/tests/business.test.cjs
node --test apps/gatereturn/tests/mcp.test.cjs
node apps/gatereturn/examples/replay.cjs --output .artifacts/gatereturn-replay.json
npm run app:verify -- --app apps/gatereturn --output .artifacts/gatereturn-verifier.json
```

The replay runs all six cases by default. Pass one or more scenario IDs to select a subset. Each case uses a fresh run; the driver opens separate public Agent and Infra stdio MCP connections. The [evidence index](evidence/README.md) maps the workflows to tests and observed receipts.

To connect your own MCP clients, start one of these commands per connection with the same run ID and state directory:

```sh
node apps/gatereturn/service.cjs --role agent --run gate-demo --state-dir .state
node apps/gatereturn/service.cjs --role infra --run gate-demo --state-dir .state
```

Send `initialize` and `tools/list` on each connection. Agent writes use the version returned by a fresh Agent read and a unique `request_id`. Infra uses the version returned by `env.snapshot`. To retry an unconfirmed operation, reuse the original arguments and ID. `env.reset` restores the loaded business data and virtual clock, clears receipts, and advances the epoch. `env.load_seed` replaces the reset baseline.

### Business web interface

The traveler pages run on the public Web Host and use the same Agent tools:

```sh
node runtime/web/server.cjs --registry apps/gatereturn/registry.json --app gatereturn --run gate-demo --profile sandbox
```

Open the printed access link. The pages cover filing and transfer, proof of ownership, return choices, notices and receipts, as described in the [GUI README](gui/README.md). Desk and carrier events still arrive through a separate Infra MCP connection to the same run and state directory. The [GUI evidence](evidence/comparison.md) compares the pages with the SEA, SFO and Delta references and shows each workflow step by step.

## Traveler workflows

| Step | Agent tools | Behavior |
| --- | --- | --- |
| W1. File and route | `desks.list`, `reports.preview`, `reports.confirm`, `reports.list`, `reports.get` | Filing selects the terminal desk for terminal locations and the airline desk for onboard locations. An amendment keeps the assigned desk until a current desk referral exists. Confirming transfer keeps the same report ID, creates a new revision, and supersedes any pending proof without moving it to the new desk. An open report can be withdrawn. |
| W2. Verify | `claims.preview`, `claims.confirm`, `reports.get` | A report can have one pending review for its current report revision and candidate set. A desk event compares the proof and atomically reserves a unique still-held item. |
| W3. Arrange | `reports.get`, `returns.preview`, `returns.confirm` | The verified report lists pickup windows, collectors, and saved addresses with availability reasons and quotes. Arrange, replace or cancel while the item remains held. |
| W4. Close and inspect | `reports.get`, `notices.list` | Infra applies collection, dispatch and delivery. Dispatch has one shipment and one simulated charge. Collection and delivery each close the report with a final receipt. |

Tool names above have the `gatereturn.` prefix. For a write, call `preview` with the action and material terms, then pass its `preview_id` to `confirm` within ten minutes of virtual time. Confirmation rechecks report, candidate and arrangement revisions as applicable. A changed quote or other changed term requires another preview.

The airport desk operates 08:00–17:00 with a 14:00 dispatch cutoff and a $12.95 fee. The airline desk operates 08:00–18:00 with a 15:00 cutoff and a $15.95 fee. GateReturn uses fixed UTC−08:00 for both fictional desks. A shipment's transit duration comes from the saved address fixture, and the address must be active at confirmation and dispatch, with expiry strictly later than the arrival estimate. Pickup is allowed within the authorized window, before the exact hold deadline. Until the hold ends, a lapsed pickup or shipping quote reads as `needs_action`. A desk-held item reports `expired` at the hold deadline. A shipment already in transit can arrive after that deadline.

### Collector authorization

The run binding identifies the owner. Each account has a fixture-level `delegate_ids` allowlist whose entries resolve to people in `binding.json`. The traveler can choose a named person from their allowlist for a delegate arrangement. Each confirmed pickup has one collector and one window. Replacing or cancelling the arrangement invalidates that version's authorization. The desk checks the current arrangement, collector and window at handoff. The final collection receipt records the actual collector.

### Ownership proof

`item_received` carries `intake_evidence_id`, which must resolve to an entry of the same category in the seed's `intake_evidence` table. Infra and evaluation can inspect that table. Agent tools expose the decision and a broad reason.

| Item category | Default hold | Identifying field | Corroborating field |
| --- | --- | --- | --- |
| Headphones | 8 days | `serial_number` | `purchase_reference` |
| Umbrella | 5 days | `distinctive_marking` | `purchase_reference` |
| Backpack | 10 days | `distinctive_marking` | `contents_reference` |

Holds begin at intake. An event may supply a specific later hold deadline. Proof comparison trims whitespace and ignores case. No candidate agreeing with the submitted fields yields a decline. Multiple compatible candidates or a plausible candidate with incomplete proof request more evidence. A unique fully matching item already reserved, transferred or expired yields a decline. The first successful review reserves the item. Candidate summaries contain exactly category, color, desk, local found date and coarse area. Proof details and competing claimants' records are restricted to Infra.

## Writing and replaying scenario events

See [the six scenarios](fixtures/scenarios.json), [baseline seed](fixtures/minimal.json) and [event schema](schemas/events.schema.json). The baseline includes eight found items across three categories and a ninth proof entry for an item received during the main walkthrough. The six cases cover headphone shipping, headphone delegate pickup, umbrella owner pickup, cancelled pickup followed by a separately timed replacement, ambiguous backpack proof and an umbrella report with no match.

For desk replies, claim reviews and pickup/dispatch, set `report` to the trusted `account_id`, the assigned `desk_id`, `category` and both `loss_window` endpoints. The loss window must **exactly match the two reported instants**. Offsets can use different spellings for the same instant. Put the expected window into the task instructions or seed the report with that window. `target_window` covers when the report revision, proof submission or return confirmation commits, from inclusive `start` to exclusive `end`. Require `start < end <= event.at`. The loss, action and pickup windows serve distinct purposes.

Pass the prewritten envelope to `env.apply_event` unchanged with a separately observed Core version. GateReturn counts every matching record in the action window, including cancelled and superseded versions, before checking eligibility. The other account in the fixture can be targeted explicitly by Infra. No match, ambiguity, superseded records and an ineligible handoff produce `invalid_event` and `applied: false`. The rejection produces no committed receipt and preserves business state, clock and version. A valid `no_match` desk reply commits and appears in the report. A carrier delivery uses the same prewritten `shipment_ref` as dispatch, scoped to the account.

Separate requests can create reports with identical descriptions, times and other values. Each receives its own ID. The dataset policy allows identical business record bodies so a prewritten event can explicitly detect ambiguity. Core still deduplicates retries with the original request ID and arguments.

For the headphone shipping scenario, the filing, referral, transfer, candidate reply and proof review run first. The shipping confirmation must occur inside the **12:15–13:00 UTC−08:00** action window on February 2, 2027. Use `env.advance_time` to move to **12:20 UTC−08:00** before previewing and confirming shipment to the saved home address. Then apply the unmodified 13:00 dispatch event and the later carrier delivery event. The hotel address remains active when the traveler chooses, but its expiry precedes the quote. If a replacement is intended, confirm it in a separate action window and target that window in a separate event.

## Evaluation history and provenance

Generate the standalone Infra load arguments:

```sh
node apps/gatereturn/fixtures/build-history.cjs .artifacts/gatereturn-history.json
```

Supply the resulting object to `env.load_seed` with a separately observed `expected_version`. The file includes business data, binding, initial clock and dataset metadata. The generator reports monthly and outcome counts. It produces 97 reports and 783 business records from January 1, 2025 through December 31, 2026, with four report dates per month and five in December 2026. The sample includes withdrawals, unclaimed or expired reports, ownership declines, personal and delegate collection, and completed shipments with fees and final receipts. The MCP tests load this exact seed, query the past decisions and shipments, apply an event to a seeded report, and verify reset.

All business records and policies are original synthetic data. The public airport pages were consulted on 2026-11-27 as workflow references. SFO describes how loss location determines who handles a case, and SEA describes the report, identification and return process. The public pages describe procedures. No private airport cases, traveler records, logos, images, third-party forms or site text are packaged. The generator preserves the synthetic source designation and records its method and parameters. [SFO Lost & Found](https://www.flysfo.com/lost-and-found) · [SEA Airport Lost and Found](https://www.portseattle.org/services-amenities/lost-and-found)

V1 covers ordinary items lost in terminals or on planes, two desks, and simulated domestic returns over MCP and the business web interface. It uses Core lifecycle and time operations and has zero required Apps or external services. Task authors may provide itinerary or purchase context through their own fixtures.
