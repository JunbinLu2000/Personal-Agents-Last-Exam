# GateReturn Web interface

**Audience:** the traveler on one bound GateReturn account, or an Agent or user simulator acting for them. There is no desk, admin or reviewer console. Desk and carrier events, seeding, reset and clock changes stay on the separate Infra MCP connection.

**Host:** the public business Web Host, `runtime/web/server.cjs`. `contribution/gui.json` declares it as `pale.web` v1, with page `gui/index.html`, controller `gui/src/app.js` and business audience `agent` and `user`. The legacy top-level surface in that file stays `reviewer`-only because Core's contribution check requires it. That does not add a reviewer console. The Host serves exactly those two files plus its shared `client.js` and `style.css`. It binds to loopback, requires a per-start session with CSRF, and forwards only Agent-visible business tools. The page calls `/api/call` with the same tools and arguments an Agent would use.

```sh
node runtime/web/server.cjs --registry apps/gatereturn/registry.json --app gatereturn --run gate-demo --profile sandbox
```

`registry.json` registers only this package, with the fixture clock (2027-02-02 08:00 UTC−08:00). A new run starts from `fixtures/minimal.json`. Load another seed or apply desk events through Infra MCP (see the [App README](../README.md#writing-and-replaying-scenario-events)).

## Views

| View | What it shows and does |
| --- | --- |
| Report a lost item (W1) | Laid out like SEA's report form: contact on file; about the item (category, description); where you lost it ("In the terminal" or "On board the aircraft", each naming its desk and hours), the area with suggestions, and the date and time window. Missing fields are marked in the page. "Review report" calls `reports.preview` and shows the routed desk and terms. "Submit report" calls `reports.confirm` and shows the reference and next steps. |
| My reports (W1–W4) | Active and closed reports, then the selected report: a progress bar (Reported → Desk reply → Proof review → Ownership confirmed → Return arranged → Returned) and the next step for its state. That step is one of: waiting for the desk; no match yet; a referral with "Transfer to …" (location must suit the new desk, same reference); possible matches with a private proof form for the category's fields; proof under review, more proof needed or not accepted; return choices after verification; the active arrangement with Change and Cancel, or a needs-attention banner; on its way; returned; hold ended; withdrawn. Below come the report details with Edit and Withdraw while open, the return arrangements with receipts, and a history of every revision, desk reply, proof decision, arrangement and receipt. |
| Return choices (W3) | "Pick it up in person", "Send someone to collect" (authorized people only) or "Ship it to me". Pickup offers one-hour slots inside the desk's offered windows. Shipping lists saved addresses with fee, dispatch and arrival, and disables unusable ones with the reason, such as "expires before the estimated arrival" or "United States only". "Review" calls `returns.preview`, and "Confirm" calls `returns.confirm`. Replacing or cancelling uses the same pair. |
| Notices (W4) | Every notice for the account, newest first, written as plain text with the report it belongs to. |
| Desks & help | The two desks from `desks.list`: what each handles, hours, same-day cutoff, ship-back fee and collection rule. Then how the four steps work. |

## Interaction rules

- **Shared state:** there is no browser-side business store. Refresh re-reads `desks.list`, `reports.list` and `notices.list` and checks that they share one Core version. The deep link `#reports/<id>` uses the same authorized read, so another account's report shows the server's denial.
- **Preview, then confirm:** every write is a `preview` followed by a `confirm` within the preview's ten-minute hold, as the approved contract requires. The review panel shows the server's terms and when the hold ends.
- **Stale forms:** a form keeps the version observed when it opened. A write against a newer version shows a conflict and saves nothing. "Refresh now" re-reads the App. The filing form keeps what the traveler typed and adopts the new version.
- **Retries:** an unchanged write reuses its request ID, so a lost response cannot repeat an effect.
- **Time and names:** times are shown in desk time (the `offset` from `desks.list`, UTC−08:00) and dates are entered in desk time. Collectors and receipts show people's names. Notices are rendered as readable text from their type and reason.
- **Safety:** all text goes through the shared `el()` helper as text nodes, so there is no HTML injection. Styling uses a constructed stylesheet owned by the controller, which works with the Host's `style-src 'self'` CSP. The Host and its CSP are unchanged.

## Not shown

Contact details (the account is bound by Core), item name, brand, model, flight number, photos and a preferred return method at filing. The approved report model has no such fields, and the evidence index lists this difference. There is no payment step: shipping charges are simulated.

Evidence: [comparison and sequences](../evidence/comparison.md), produced by `tests/browser.cjs`, `tests/reference.cjs`, `tests/pairs.cjs` and `tests/comparison.cjs`.
