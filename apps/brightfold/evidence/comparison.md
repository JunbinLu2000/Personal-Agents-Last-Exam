# GUI comparison: Rinse references and the BrightFold pages

## Evidence used

**References.** BrightFold uses two sets of references.

- Public Rinse pages and vendor-published App Store listing images, captured 2026-11-30 in Chromium 141.0.7390.37 at 1280 × 900. Each has a URL, capture date and SHA-256 in [reference/captures.json](reference/captures.json) (R01–R13).
- The live public pages measured on 2026-12-02 for the layout comparison. The first 2,400 px of each is in [layout/report/](layout/report/index.html), and the URL, time and title of every attempt are in [layout/capture-log.json](layout/capture-log.json).

**Implementation.** The implementation screenshots are listed in [browser/sequence.json](browser/sequence.json), with the time, App version, parent commit, Host runtime, Playwright and browser versions, viewport, locale and time zone. The setup is BrightFold 1.0.0 on the public Web Host (runtime 1.6.0), Playwright 1.56.1, Chromium 141.0.7390.37, 1280 × 900, en-US, America/Los_Angeles.

There are two runs:

- `brightfold-browser`: account `acct-ada`, `fixtures/minimal.json`.
- `brightfold-browser-boundary`: account `acct-theo`, `fixtures/boundary.json` loaded with `env.load_seed`.

The App is commit `a24c726c4d06b9194c842526663195224b19fa2d`, recorded in `sequence.json` → `app_revision`; per-file hashes are in [manifest.json](manifest.json). Rinse pictures have the visitor ZIP code and photos of real customers or staff pixelated (`tests/redact.cjs`). Screenshots are review evidence, not runtime assets.

**Bar.** The [GUI note](https://github.com/MatrAIx-ai/Personal-Agents-Last-Exam/pull/230#issuecomment-7330158114) asks for the same visual hierarchy, density and shapes as the product, close enough to recognise at a glance, and measured where the reference is reachable. BrightFold keeps its own wordmark, violet and sun palette, and drawn illustrations. It takes Rinse's structure, not its branding.

## Reference access

| Workflow state | Rinse reference | Access | Layout measurement |
| --- | --- | --- | --- |
| Home and the pickup entry point | https://www.rinse.com/ | Public | `W1-home` **1.00** |
| Service and price comparison | https://www.rinse.com/services-pricing/wash-and-fold/, https://www.rinse.com/services-pricing/dry-cleaning/ | Public | `W1-wash-fold` **0.95**, `W1-dry-cleaning` **0.96** |
| Pickup date and window selection, services and delivery | Signed-in scheduler. Visual reference: App Store images R06 and R07. | Account only | N/A |
| Review and confirm | Signed-in scheduler, step 3/3 (R07) | Account only | N/A |
| Upcoming order, change, cancel | Signed-in home card (R13). The R08 FAQ describes it. | Account only | N/A |
| Tracking and receipt | Signed-in tracker (R12). The receipt arrives by email (R11 FAQ). | Account only | N/A |

On the public site, the "Pickup / Where" widget links to `/customers/signup/`, and `/customers/start/` redirects there; [layout/probe.json](layout/probe.json) records both. The approved proposal excludes creating production accounts, so the signed-in states are N/A pairs, each with this reason. A help article about a step is not that step's page. **The FAQ pages and App Store images are therefore visual references only, not measured pairs, and their acceptance for the signed-in states is pending the reviewer's confirmation.**

## Matched states

The Layout column gives the measured pair score from [layout/](layout/README.md), or N/A.

| # | Reference (what it shows) | BrightFold state | Same information, same place | Intentional differences | Layout |
| --- | --- | --- | --- | --- | --- |
| W1 | rinse.com home ([layout report](layout/report/index.html)): header with logo, Services and Pricing and other links, location and Log in. Full-height hero with the headline, the Pickup / Where pill and a reviews badge, a press strip, then a two-column scroll section. | [01 home](browser/01-W1-start.png) | Header in the same arrangement: wordmark left, primary links, then location and account at the right. Full-height hero with a two-line headline, the **Pickup / Where** pill showing the next open window and saved address, and a badge under it (the customer's upcoming order instead of reviews). A strip along the hero's bottom edge. Then "How BrightFold works" in 512 + 512 px columns. | BrightFold's own wordmark and palette, and drawn artwork instead of Rinse's branded video. BrightFold's links are its own workflows (Services & Pricing, Schedule a pickup, My orders, Notices & invoices). Rinse's Rinse Go, For Business and Locations menus belong to services outside v1, so they are not modelled. The right side shows the simulated clock, postal code and the signed-in customer instead of a ZIP picker and Log in, because the page belongs to one bound account. The promise strip states BrightFold's rules (24 h, 48 h, 2 h cutoff, 15-minute quote, simulated invoice) instead of press logos. | **1.00** |
| W1 | [R01](reference/R01-wash-fold-pricing.png) and the live Wash & Fold page: service tab pill, hero with text, Pickup / Where pill and video, "Laundry that works for your week" beside Full and Flex bag cards, question cards, "How it works" in four steps | [02 Wash & Fold](browser/02-W1-compare-wash-fold.png) | The same tab pill under the header. A 458 + 550 px hero with the same pill. The same section title beside two bag cards with a per-bag price, an illustration and a choose action. Three question cards with a contact strip, then four steps with arrows. | Bags are split by detergent (Standard and Fragrance-free) rather than by size, because BrightFold has one per-bag price ($18) and the care choice is what the customer decides. A saved preference is marked. The contact strip links to My orders and Notices, since there is no support channel in v1. | **0.95** |
| W1 | [R02](reference/R02-dry-cleaning-prices.png) and the live Dry Cleaning page: hero, "How it works", Pricing grid of category cards with an image band and price rows, "About our fees" | [03 Dry Cleaning](browser/03-W1-compare-dry-cleaning.png) | The same hero, four steps, a three-across grid of 348 px price cards (image band with the category name, then rows), and the fee explanation below. | Six garments in three groups, from the approved catalog. Three more cards state what is included, the change and cancellation fees ($0 before the cutoff, $5 after, $0 after a provider closure) and the timing rules. Each garment card has "Add to a pickup". There is no Hang Dry tab, because BrightFold has no such service. | **0.96** |
| W1 | [R03](reference/R03-detergent-faq.png) Detergent type saved on the customer profile | [02 Wash & Fold](browser/02-W1-compare-wash-fold.png), [05 select](browser/05-W1-select.png) | Detergent belongs to Wash & Fold and comes from the saved preference, or is marked as unset | Standard and Fragrance-free rather than Scented and Hypoallergenic. The saved value is shown but not edited, since no preference write is in scope. | in W1-wash-fold |
| W1/W2 | [R06](reference/R06-app-choose-pickup-date.jpg) "Choose your pickup date": large date cards (month, day, Tonight), the visit-window text, "Your delivery is scheduled for" | [04 schedule](browser/04-W1-schedule-open.png), [05 select](browser/05-W1-select.png) | "Choose your pickup date" with the same large date cards (month, day, Today or Tomorrow) and the window explanation. A second picker titled "Your delivery is scheduled for", with the earliest-return rule. | Every window appears as a chip showing places left, Full, Closed by BrightFold or Booking closed; Rinse uses one fixed 8–10 PM window. Return delivery is its own reserved window, because the approved scope reserves both. | N/A (account only) |
| W1/W2 | [R07](reference/R07-app-services-delivery.jpg) "SCHEDULE step 3/3", "Services & delivery", Added badge, delivery Edit, "Schedule my order", the perks list | [05 select](browser/05-W1-select.png) → [06 quote](browser/06-W1-quote.png) | Step chips (Pickup, Services, Return, Review & confirm), service cards with "✓ Added", and a full-width primary call to action above a perks list (free reschedule or cancel, simulated invoice) | One page with a sticky summary instead of three wizard screens. Approved W1/W2 require a stored itemized quote before confirmation, so the call to action is "Get itemized quote", followed by Review & confirm with validity and cancellation terms. | N/A (account only) |
| W2 | [R04](reference/R04-time-window-faq.png) Fixed visit window | [06 quote](browser/06-W1-quote.png), [07 confirmed](browser/07-W2-confirmed.png) | Pickup and return windows shown in the review and on the order | Explicit two-hour windows from the synthetic schedule | N/A |
| W3 | [R08](reference/R08-cancel-reschedule-faq.png) Cancel or reschedule an upcoming pickup | [12 amend review](browser/12-W3-amend-review.png), [14 cancel review](browser/14-W3-cancel-review.png), [23 late fee](browser/23-W3-late-cancel-review.png) | Change and cancel actions on the upcoming order | Rinse charges no cancellation penalty and handles changes by text or email. BrightFold applies the approved fictional rule ($0 before the 2-hour cutoff, $5 after, free after a provider closure) and makes changes self-service through a quote. | N/A (account only) |
| W3/W4 | [R13](reference/R13-app-pickup-scheduled.jpg) "Pickup scheduled" card on the signed-in home | [01 home](browser/01-W1-start.png) badge, [07 confirmed](browser/07-W2-confirmed.png) | The upcoming order is the first thing on the home page (date, service, open action) and heads the order list | Orders are grouped as Needs attention, Upcoming, With BrightFold and Past, instead of one home card | N/A (account only) |
| W4 | [R12](reference/R12-app-track-pickup.jpg) Progress track with stops, then "PICKUP INFO" with address, time and a highlighted note | [16 delay](browser/16-W4-delay.png), [19 closure](browser/19-W4-closure.png) | A horizontal track with dots and dashed links above the pickup and return cards. The address and a highlighted driver-note box follow. | The track covers the whole custody lifecycle (scheduled → delivered), not live driver location. Delay and closure banners with a rebooking button are BrightFold additions required by W4. | N/A (account only) |
| W4 | [R09](reference/R09-how-it-works.png), [R10](reference/R10-after-pickup-faq.png) Pickup → cleaning → delivery | [19 closure](browser/19-W4-closure.png), [25 invoice](browser/25-W4-invoice.png) | The same stage names in the track and timeline | Each stage comes from an Infra provider event and appears as a notice | N/A |
| W4 | [R11](reference/R11-total-cost-faq.png) Itemized receipt after delivery | [25 invoice](browser/25-W4-invoice.png) | An itemized document issued at delivery from the order's items | Marked "Simulated · not a payment", with no payment, pre-authorization or delivery fee. It is the approved simulated invoice, shown in-App rather than emailed. | N/A |

## Workflow sequences (start → control → intermediate → outcome)

Every step names the control clicked and the expected result. Each records the route, the visible text, the Core version, the clock, the last receipt key and an independent MCP read of the same run. The step details are in `sequence.json` → `steps`.

| Workflow | Ordered screenshots | Failure, edit and cancel paths |
| --- | --- | --- |
| W1 Services and quote | [01 home](browser/01-W1-start.png) → [02 Wash & Fold](browser/02-W1-compare-wash-fold.png) → [03 Dry Cleaning](browser/03-W1-compare-dry-cleaning.png) → [04 "Add to a pickup"](browser/04-W1-schedule-open.png) → [05 garments and windows](browser/05-W1-select.png) → [06 itemized quote](browser/06-W1-quote.png) | MCP reads confirm the catalog values on the page. A quote holds no place: the MCP read shows pickup capacity unchanged. Too-early return windows are disabled. |
| W2 Booking | [06 review](browser/06-W1-quote.png) → [07 confirmed](browser/07-W2-confirmed.png) → [08 after reload](browser/08-W2-reload.png) | The GUI write is visible through MCP and survives a reload (`#/orders/order-007`) |
| W3 Amend and cancel | [09 invalid no-change](browser/09-W3-no-change.png) → [10 stale form](browser/10-W3-stale-form.png) → [11 refreshed](browser/11-W3-refreshed.png) → [12 amend review](browser/12-W3-amend-review.png) → [13 amended](browser/13-W3-amended.png) → [14 cancel review](browser/14-W3-cancel-review.png) → [15 cancelled](browser/15-W3-cancelled.png) → [23 late-fee review](browser/23-W3-late-cancel-review.png) → [24 late cancelled](browser/24-W3-late-cancelled.png) → [26 closure exception](browser/26-W3-closure-exception.png) → [27 denied](browser/27-W3-denied.png) | Invalid request. A stale form against an independent MCP amendment. The independent update visible after refresh. $0 and $5 fees. The provider-closure waiver after the cutoff. A foreign-order deep link denied. |
| W4 Progress and invoice | [16 delay](browser/16-W4-delay.png) → [17 pick replacement](browser/17-W4-rebook-pick.png) → [18 rebooked](browser/18-W4-rebooked.png) → [19 closure](browser/19-W4-closure.png) → [20 stale after a clock change](browser/20-W4-clock-stale.png) → [21 expired quote](browser/21-W4-expired-quote.png) → [22 final rebook](browser/22-W4-final-rebook.png) → [25 invoice](browser/25-W4-invoice.png) | Infra events appear after Refresh. Expiry and a stale version are both visible. Earlier windows stay listed, and there is exactly one invoice. |

The walkthrough also sends forbidden requests straight to the Host; they are recorded in `sequence.json` → `host_checks`:

- a management tool through the business route (403);
- a client-selected role (400);
- a write without the CSRF token (403);
- state or fixture downloads (404).

The page console reported no errors outside that deliberate probing.
