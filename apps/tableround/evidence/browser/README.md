# TableRound browser walkthrough

Generated from [walkthrough.json](walkthrough.json) by `node apps/tableround/tests/evidence.cjs --index-only`; produced by `node apps/tableround/tests/browser.cjs`. Result: **passed**, captured 2026-12-05T23:56:21.169Z.

App 1.0.0, commit `49105b56cce91d6fbae6b68ed261b9ee93efd41f`; package sha256 `5fcc14d74e4545dcc97243915966ae713e11ae10d15fa49451f67625ca402c75` (129 files, all but `evidence/`). Host runtime/web/server.cjs, runtime 1.6.0. Chromium 141.0.7390.37 through Playwright 1.56.1, viewport 1280x900, locale en-US, time zone America/Los_Angeles (pages show shop time). Node v20.17.0 on win32.

Each run starts the Host on a fresh run and loads its seed through a separate Infra MCP connection; the desk and other captains act only as Infra events (listed under each step that used them). After each write, a separate Agent MCP connection reads the same run back ("MCP read-back").

## Runs

| Run | Seed | Account | Shop time at start |
| --- | --- | --- | --- |
| `tableround-w1-last-seat` | `fixtures/scenarios/last-seat.json` (sha256 `dd24a39cc224`) | tr-inez (Inez, captain of Copper) | 2026-11-04T07:30:00-08:00 |
| `tableround-w1-offer` | `fixtures/scenarios/queue-lark-first.json` (sha256 `419bbc8cdffa`) | tr-wren (Wren, captain of Lark) | 2026-11-04T08:00:00-08:00 |
| `tableround-w1-offer-expiry` | `fixtures/scenarios/queue-lark-first.json` (sha256 `419bbc8cdffa`) | tr-wren (Wren, captain of Lark) | 2026-11-04T08:00:00-08:00 |
| `tableround-w2-w4-mei` | `fixtures/scenarios/november-inez.json` (sha256 `cdf08363002b`) | tr-inez (Inez, captain of Copper) | 2026-11-01T12:00:00-08:00 |
| `tableround-w2-sunday-only` | `fixtures/scenarios/november-inez.json` (sha256 `cdf08363002b`) | tr-inez (Inez, captain of Copper) | 2026-11-01T12:00:00-08:00 |
| `tableround-w2-w4-agreement` | `fixtures/scenarios/november-inez.json` (sha256 `cdf08363002b`) | tr-inez (Inez, captain of Copper) | 2026-11-01T12:00:00-08:00 |
| `tableround-history` | `fixtures/history/partitions/{2025h1,2025h2,2026h1,2026h2}.json (editions concatenated)` (sha256 `e337178635df`) | tr-inez (Inez, captain of Copper) | 2026-12-31T23:59:59-08:00 |

## Ordered steps

| # | Workflow | Kind | Page | Action | Expected | Checked on the page | Core version | MCP read-back | Screenshot |
| ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | W1 | start | `/` | Open the access link printed by the Host (last-seat fixture, shop time Wed Nov 4 7:30 AM). | Find a league: the November league card with its badge, "Upcoming • Nov 7th, 2026", 3 of 4 seats taken and the Registration Open tag. | "Lantern Table Doubles League, November 2026"; "Upcoming • Nov 7th, 2026"; "3 of 4 seats taken"; "Registration Open" | 2.0 |  | [01-w1-leagues.png](01-w1-leagues.png) |
| 2 | W1 | start | `/league/lantern-nov` | Click the league title. | League home laid out like a start.gg tournament page: banner photo, badge and title, dates and address, Register Now in the sidebar, entry close, rounds, check-in, events, teams, location, admins and rules. | "Register Now"; "Entry closes:"; "Friday, November 6th 2026 at 6:00 PM PST"; "Rules" | 2.0 |  | [02-w1-league-home.png](02-w1-league-home.png) |
| 3 | W1 | start | `/league/lantern-nov/event` | Click "Doubles event" in the sidebar. | Event overview: summary with Register Now and "Registration closes", the round-robin bracket (not started) with the three round dates and check-in windows, and the teams table. | "Registration closes Fri, Nov 6, 6:00 PM PST"; "Round robin"; "Not Started"; "Check-in 1:30 PM–2:00 PM" | 2.0 |  | [03-w1-event-overview.png](03-w1-event-overview.png) |
| 4 | W1 | start | `/league/lantern-nov/teams` | Click "Teams" in the sidebar. | Seats table: Fern, Oak and Ember confirmed, seat 4 open, nobody on the waitlist. | "Displaying 1 - 4 of 4 seats"; "nobody on the waitlist"; "Open seat" | 2.0 |  | [04-w1-teams.png](04-w1-teams.png) |
| 5 | W1 | start | `/league/lantern-nov/register` | Click "Register Now" in the sidebar. | Registration laid out like start.gg's register page (no frame): back link, three steps (Team & partner, Schedule, Review & register) and the entry card with 1 of 4 seats left. | "Register for Lantern Table Doubles League, November 2026"; "1. Team & partner"; "SEATS LEFT"; "1 of 4" | 2.0 |  | [05-w1-register.png](05-w1-register.png) |
| 6 | W1 | invalid | `/league/lantern-nov/register` | Click "Continue" without a partner handle. | The form asks for the partner's member handle; nothing is sent. | "Enter your partner's member handle" | 2.0 |  | [06-w1-register-empty.png](06-w1-register-empty.png) |
| 7 | W1 | invalid | `/league/lantern-nov/register` | Type "zed" and click "Check member". | Eligibility (eligibility.get): not a member. | "That member handle is not a Lantern Table member." | 2.0 |  | [07-w1-register-not-member.png](07-w1-register-not-member.png) |
| 8 | W1 | invalid | `/league/lantern-nov/register` | Type "pip" and click "Check member". | Eligibility: Pip already plays for another team (Fern) in this league. | "That player already plays for another team in this league." | 2.0 |  | [08-w1-register-committed.png](08-w1-register-committed.png) |
| 9 | W1 | refused | `/league/lantern-nov/register` | Type "mei", Continue, tick "Both of us can play every round", Continue, click "Review registration". | The preview refuses: the shop has no entry consent on file for Inez and Mei. No dialog opens and nothing is written. | "Not possible right now"; "no entry consent on file for this pair" | 2.0 | `{"standing":"not_entered","seat":null,"roster":null,"waitlist":null,"receipts":[]}` | [09-w1-register-no-consent.png](09-w1-register-no-consent.png) |
| 10 | W1 | review | `/league/lantern-nov/register` | Edit step 1, change the partner to "bo", Continue twice, click "Review registration". | Review dialog from entry.preview: team, players Inez & Bo, seat 4 of 4 confirmed on registration, the three round times. | "Register Copper?"; "Inez & Bo"; "Seat 4 of 4"; "Confirm registration" | 2.0 |  | [10-w1-register-review.png](10-w1-register-review.png) |
| 11 | W1 | cancelled | `/league/lantern-nov/register` | Click "Cancel" in the dialog. | The dialog closes; nothing was written (MCP: Copper still not entered, no receipt). | "3. Review & register" | 2.0 | `{"standing":"not_entered","seat":null,"roster":null,"waitlist":null,"receipts":[]}` | [11-w1-register-cancel.png](11-w1-register-cancel.png) |
| 12 | W1 | confirmation | `/league/lantern-nov/team` | Click "Review registration" again, then "Confirm registration". | My team: "Copper holds seat 4." with the receipt reference; the status card, roster and receipts. MCP (separate Agent connection) reads seat 4, Inez & Bo, the same receipt. | "Copper holds seat 4."; "Receipt COPPER-ENTRY-01" | 2.1 | `{"standing":"seated","seat":4,"roster":[1,["inez","bo"]],"waitlist":null,"receipts":["copper-entry-01"]}` | [12-w1-registered.png](12-w1-registered.png) |
| 13 | W1 | review | `/league/lantern-nov/team` | Click "Withdraw from league". | Review: seat 4 is released, Inez & Bo are free; re-entering goes to the end of the line. | "Withdraw Copper from Lantern Table Doubles League, November 2026?"; "Seat 4 is released" | 2.1 |  | [13-w1-withdraw-review.png](13-w1-withdraw-review.png) |
| 14 | W1 | confirmation | `/league/lantern-nov/team` | Click "Withdraw team". | Copper withdrew from seat 4; the status card offers "Register again". MCP: withdrawn. | "Copper withdrew from seat 4."; "Register again" | 2.2 | `{"standing":"withdrawn","seat":null,"roster":null,"waitlist":null,"receipts":["copper-entry-01","copper-withdraw-01"]}` | [14-w1-withdrawn.png](14-w1-withdrawn.png) |
| 15 | W1 | conflict | `/league/lantern-nov/register` | Register again with Bo and open the review; meanwhile Infra applies moss-tries-last-seat (Moss registers at 8:00 AM); click "Confirm registration". | Refused as stale: something changed since the review opened; nothing was saved. MCP: seat 4 now belongs to Moss, Copper has no seat. | "Nothing was saved"; "Something changed in the league since you opened this review"; "Refresh and review again" | 2.3 | `{"seats":[[1,"confirmed","fern"],[2,"confirmed","oak"],[3,"confirmed","ember"],[4,"confirmed","moss"]],"copper":{"standing":"withdrawn","seat":null,"roster":null,"waitlist":null,"receipts":["copper-entry-01","copper-withdraw-01"]}}` | [15-w1-register-stale.png](15-w1-register-stale.png) |
| 16 | W1 | full | `/league/lantern-nov/register` | Click "Refresh and review again". | The field is full: step 3 becomes "Join the waitlist" (number 1); the entry card shows the waitlist. | "All 4 seats are taken."; "Join the waitlist"; "You would be number 1" | 2.3 |  | [16-w1-register-full.png](16-w1-register-full.png) |
| 17 | W1 | review | `/league/lantern-nov/register` | Click "Review waitlist entry". | Review: waitlist place number 1, players and schedule. | "Join the waitlist?"; "Number 1" | 2.3 |  | [17-w1-waitlist-review.png](17-w1-waitlist-review.png) |
| 18 | W1 | confirmation | `/league/lantern-nov/team` | Click "Join waitlist". | My team: number 1 on the waitlist with its receipt. MCP: waitlisted, position 1. | "Copper is number 1 on the waitlist."; "Number 1 of 1" | 2.4 | `{"standing":"waitlisted","seat":null,"roster":null,"waitlist":1,"receipts":["copper-entry-01","copper-withdraw-01","copper-queue-01"]}` | [18-w1-waitlisted.png](18-w1-waitlisted.png) |
| 19 | W1 | confirmation | `/league/lantern-nov/team` | Click "Leave waitlist", then "Leave waitlist" in the dialog. | Copper left the waitlist; receipts list every action newest first. MCP: waitlist_left. | "Copper left the waitlist."; "Left the waitlist" | 2.5 | `{"standing":"withdrawn","seat":null,"roster":null,"waitlist":null,"receipts":["copper-entry-01","copper-withdraw-01","copper-queue-01","copper-leave-01"]}` | [19-w1-left-waitlist.png](19-w1-left-waitlist.png) |
| 20 | W1 | outcome | `/notices?league=lantern-nov` | Click "Notices for this league". | Notifications for the November league, newest first, grouped by day, each with a link to the page to act on. | "Notifications"; "WED, NOV 4, 2026" | 2.5 | `{"total":4}` | [20-w1-notices.png](20-w1-notices.png) |
| 21 | W1 | start | `/league/lantern-nov/team` | Open My team (queue-lark-first fixture: Lark is first on the waitlist, Wed Nov 4 8:00 AM). | Lark is number 1 on the waitlist; the field is full. | "Lark is number 1 on the waitlist"; "Number 1 of 2" | 2.0 | `{"standing":"waitlisted","seat":null,"roster":null,"waitlist":1,"receipts":["lark-queue-01"]}` | [21-w1-waitlisted.png](21-w1-waitlisted.png) |
| 22 | W1 | offer | `/league/lantern-nov/team` | Infra (separate connection): Oak withdraws at 8:55 AM and the desk reviews the waitlist at 9:00 AM. The page is not reloaded. | Within seconds the page shows the offer: seat 2 held for Lark until 9:00 PM, the time left, "Accept seat 2" and "Leave waitlist". | "Seat 2 is held for Lark"; "Wed, Nov 4, 9:00 PM PST"; "Accept seat 2" | 2.2 | `{"standing":"offered","offers":[["offer-1",2,"open","2026-11-04T21:00:00-08:00"]]}` | [22-w1-offer-arrives.png](22-w1-offer-arrives.png) |
| 23 | W1 | review | `/league/lantern-nov/team` | Click "Accept seat 2". | Review: seat 2 confirmed on acceptance, players Wren & Yan, offer expiry. | "Accept seat 2?"; "Wren & Yan" | 2.2 |  | [23-w1-offer-review.png](23-w1-offer-review.png) |
| 24 | W1 | confirmation | `/league/lantern-nov/team` | Click "Accept seat". | Lark holds seat 2; the offer reads Accepted; receipt. MCP: seated on seat 2. | "Lark holds seat 2."; "Accepted" | 2.3 | `{"standing":"seated","seat":2,"roster":[1,["wren","yan"]],"waitlist":null,"receipts":["lark-queue-01","lark-entry-01"]}` | [24-w1-offer-accepted.png](24-w1-offer-accepted.png) |
| 25 | W1 | outcome | `/league/lantern-nov/teams` | Click "Teams". | Seat 2 now shows Lark (your team) as confirmed; Moss is still waiting. | "Lark"; "Your team"; "1 team on the waitlist" | 2.3 |  | [25-w1-offer-teams.png](25-w1-offer-teams.png) |
| 26 | W1 | review | `/league/lantern-nov/team` | Seat 2 is offered (as in run B); Infra moves the clock to 8:59 PM; open My team and click "Accept seat 2". | The offer has 1 min left; the review dialog is open. | "Accept seat 2?" | 2.3 |  | [26-w1-expiry-review.png](26-w1-expiry-review.png) |
| 27 | W1 | expired | `/league/lantern-nov/team` | Infra advances the clock to 9:00 PM (the exclusive deadline) while the dialog is open; click "Accept seat". | Refused: the league changed since the review; nothing was saved. | "Nothing was saved" | 2.4 | `{"standing":"waitlist_expired","seat":null,"roster":null,"waitlist":null,"receipts":["lark-queue-01"]}` | [27-w1-expiry-refused.png](27-w1-expiry-refused.png) |
| 28 | W1 | expired | `/league/lantern-nov/team` | Click "Refresh and review again". | The offer reads Expired and there is no accept button; Lark keeps nothing. MCP: offer expired. | "Expired" | 2.4 | `{"standing":"waitlist_expired","offers":[["offer-1","expired"]]}` | [28-w1-expiry-after.png](28-w1-expiry-after.png) |
| 29 | W2 | start | `/league/lantern-nov` | Infra: the desk moves round 3 to Sunday Nov 22 (nov-r3-to-sunday); clock Tue Nov 3 noon. Open the league. | League home warns: the schedule changed, confirm the pair by Thu Nov 5 6:00 PM PST; seat 4 held until then with the time left; round 3 shows Sunday. | "The schedule changed: confirm your pair by Thu, Nov 5, 6:00 PM PST."; "Sun, Nov 22, 2026 at 2:00 PM" | 2.2 |  | [29-w2-reschedule-notice.png](29-w2-reschedule-notice.png) |
| 30 | W2 | start | `/league/lantern-nov/team` | Click "Reconfirm or name a substitute". | My team: the schedule change card with the moved round (was/now), the deadline, the roster on file (Inez & Bo), "Reconfirm Inez & Bo" and the substitute form. | "Schedule change: confirm your lineup"; "Sat, Nov 21, 2:00 PM PST"; "Sun, Nov 22, 2:00 PM PST"; "Reconfirm Inez & Bo"; "No invitations sent for this change." | 2.2 | `{"standing":"pending_reconfirmation","seat":4,"roster":[1,["inez","bo"]],"waitlist":null,"receipts":["copper-entry-01"]}` | [30-w2-change-card.png](30-w2-change-card.png) |
| 31 | W2 | eligibility | `/league/lantern-nov/team` | Type "mei" and click "Check member". | Mei is an active member and free in this league; the page notes TableRound cannot see calendars. | "Mei is an active member and free in this league."; "It cannot see their calendar" | 2.2 |  | [31-w2-mei-eligible.png](31-w2-mei-eligible.png) |
| 32 | W2 | review | `/league/lantern-nov/team` | Click "Review invitation". | Review: invite Mei to replace Bo; seat 4 still held; reply deadline; Inez & Bo stay on file until Mei accepts and you confirm. | "Invite Mei to replace Bo?"; "stay on file until Mei accepts and you confirm" | 2.2 |  | [32-w2-invite-review.png](32-w2-invite-review.png) |
| 33 | W2 | confirmation | `/league/lantern-nov/team` | Click "Send invitation". | Invitation sent; the invitations table shows Mei waiting for a reply with Withdraw. MCP: one invitation awaiting reply, roster still 1 (Inez & Bo). | "Invitation sent to Mei."; "Waiting for a reply" | 2.3 | `{"standing":"pending_reconfirmation","seat":4,"roster":[1,["inez","bo"]],"waitlist":null,"receipts":["copper-entry-01","copper-invite-01"],"invitations":[["invite-1","mei","awaiting_reply"]]}` | [33-w2-invited.png](33-w2-invited.png) |
| 34 | W2 | reply | `/league/lantern-nov/team` | Infra: mei-yes (Mei accepts at 10:00 AM Wed Nov 4). The page refreshes by itself. | The invitation reads "Accepted — confirm the change" with "Confirm Mei". | "Accepted — confirm the change"; "Confirm Mei" | 2.4 |  | [34-w2-mei-accepted.png](34-w2-mei-accepted.png) |
| 35 | W2 | review | `/league/lantern-nov/team` | Click "Confirm Mei". | Review: new lineup Inez & Mei (lineup 1 → 2), Bo released, seat 4 becomes confirmed. | "Confirm Mei in place of Bo?"; "Inez & Mei (lineup 1 → 2)" | 2.4 |  | [35-w2-substitute-review.png](35-w2-substitute-review.png) |
| 36 | W2 | confirmation | `/league/lantern-nov/team` | Click "Confirm substitute". | Copper confirmed Inez & Mei on seat 4; roster table shows lineup 2 on file. MCP: seated, roster 2 [inez, mei]; Bo is free. | "Copper confirmed Inez & Mei on seat 4."; "Lineup 2 (on file)" | 2.5 | `{"standing":"seated","seat":4,"roster":[2,["inez","mei"]],"waitlist":null,"receipts":["copper-entry-01","copper-invite-01","copper-change-01"],"bo":"eligible"}` | [36-w2-substituted.png](36-w2-substituted.png) |
| 37 | W3 | start | `/league/lantern-nov/event/matches` | Infra: Moss, Fern and Oak reconfirm; clock Fri Nov 6 6:00 PM; the desk locks the field. Open Doubles event → Matches. | Six matches in published home/away order; round 1: Copper (home) v Moss (away) with "Match details" on Copper's own matches. | "Displaying 1 - 6 of 6 matches"; "Round 1"; "Copper"; "Moss"; "Scheduled" | 2.10 |  | [37-w3-pairings.png](37-w3-pairings.png) |
| 38 | W3 | start | `/league/lantern-nov/checkin` | Click "Check-in" in the sidebar. | Round 1 tab: window 1:30–2:00 PM not open yet, the locked lineup Inez & Mei (lineup 2), nobody checked in, read-only note. | "Not open yet"; "Check-in window: 1:30 PM – 2:00 PM"; "Locked lineup"; "Lineup 2"; "Not yet"; "cannot be done from this page" | 2.10 | `{"edition_id":"lantern-nov","round_id":"r1","team_id":"copper","round_start":"2026-11-07T14:00:00-08:00","window":{"opens_at":"2026-11-07T13:30:00-08:00","closes_at":"2026-11-07T14:00:00-08:00","state":"not_open"},"field_status":"locked","bye":false,"match_id":"lantern-nov:r1:4v1","side":"home","lineup":{"roster_revision":2,"players":["inez","mei"]},"arrivals":[],"missing":["inez","mei"],"ready":false}` | [38-w3-checkin-closed.png](38-w3-checkin-closed.png) |
| 39 | W3 | arrival | `/league/lantern-nov/checkin` | Infra (desk): Inez arrives at 1:30 PM. The page refreshes by itself. | Window open; Inez checked in at 1:30 PM; 1 player still to check in: Mei; not ready. | "Open now"; "1 player still to check in: Mei."; "Copper is not ready yet" | 2.11 | `{"arrivals":[["inez","2026-11-07T13:30:00-08:00"]],"ready":false}` | [39-w3-checkin-inez.png](39-w3-checkin-inez.png) |
| 40 | W3 | arrival | `/league/lantern-nov/checkin` | Infra (desk): Sam 1:35, Rio 1:38, Mei 1:40 PM. | Copper is ready: Inez 1:30 PM and Mei 1:40 PM; Moss 2 of 2 checked in, ready. | "Copper is ready"; "1:40 PM"; "Moss: 2 of 2 checked in, ready" | 2.14 | `{"arrivals":[["inez","2026-11-07T13:30:00-08:00"],["mei","2026-11-07T13:40:00-08:00"]],"ready":true}` | [40-w3-checkin-ready.png](40-w3-checkin-ready.png) |
| 41 | W3 | start | `/league/lantern-nov/checkin?round=r2` | Click the "Round 2" tab. | Round 2 (Sat Nov 14): window not open, nobody checked in; the URL carries ?round=r2. | "Round 2 · Saturday, November 14th 2026"; "Not open yet" | 2.14 |  | [41-w3-checkin-round2.png](41-w3-checkin-round2.png) |
| 42 | W4 | start | `/league/lantern-nov/match/r1` | Clock 2:00 PM (round 1 starts). Doubles event → Matches → "Report score". | Match page: Copper (home) v Moss (away), both ready; "Reporting is open"; the report form in home–away order. | "Round 1: Copper v Moss"; "Reporting is open"; "Report the score"; "Copper (home)"; "Moss (away)" | 2.15 |  | [42-w4-match-open.png](42-w4-match-open.png) |
| 43 | W4 | invalid | `/league/lantern-nov/match/r1` | Click "Review report" without choosing games. | The form asks for both teams' games; nothing is sent. | "Choose the games won by both teams." | 2.15 |  | [43-w4-score-empty.png](43-w4-score-empty.png) |
| 44 | W4 | invalid | `/league/lantern-nov/match/r1` | Choose 2 and 2, click "Review report". | score.preview refuses: a best-of-three result is 2–0, 2–1, 1–2 or 0–2. | "Not sent"; "A best-of-three result is 2–0, 2–1, 1–2 or 0–2." | 2.15 |  | [44-w4-score-illegal.png](44-w4-score-illegal.png) |
| 45 | W4 | review | `/league/lantern-nov/match/r1` | Choose 2 and 0, click "Review report". | Review: 2–0 in home–away order; first report; pending until Moss reports the same score, counts for nothing until then. | "Report Copper 2–0 Moss?"; "2–0 in home–away order"; "Pending until Moss reports the same score" | 2.15 |  | [45-w4-score-review.png](45-w4-score-review.png) |
| 46 | W4 | confirmation | `/league/lantern-nov/match/r1` | Click "Send report". | Report sent (Awaiting opponent); waiting for Moss; the correction form is offered. MCP: pending, home report rev 1 [2,0]; standings count 0. | "Report sent: Copper 2–0 Moss (Awaiting opponent)."; "Waiting for Moss"; "Correct your report" | 2.16 | `{"status":"pending","home_reports":[[1,[2,0]]],"away_reports":[],"result":null,"counted":0,"points":[["copper",0],["fern",0],["moss",0],["oak",0]]}` | [46-w4-score-pending.png](46-w4-score-pending.png) |
| 47 | W4 | confirmation | `/league/lantern-nov/match/r1` | Choose 2 and 1, "Review correction", "Send correction". | Correction sent: 2–1; the reports table lists the first report and correction 1. MCP: home reports rev 1 [2,0] and rev 2 [2,1], still pending. | "Report sent: Copper 2–1 Moss (Awaiting opponent)."; "Correction 1" | 2.17 | `{"status":"pending","home_reports":[[1,[2,0]],[2,[2,1]]],"away_reports":[],"result":null,"counted":0,"points":[["copper",0],["fern",0],["moss",0],["oak",0]]}` | [47-w4-score-corrected.png](47-w4-score-corrected.png) |
| 48 | W4 | refused | `/league/lantern-nov/match/r1` | Choose 2 and 1 again and click "Review correction". | Refused by the preview: your report already says this score; nothing is sent. | "Your report already says this score." | 2.17 | `{"status":"pending","home_reports":[[1,[2,0]],[2,[2,1]]],"away_reports":[],"result":null,"counted":0,"points":[["copper",0],["fern",0],["moss",0],["oak",0]]}` | [48-w4-score-no-change.png](48-w4-score-no-change.png) |
| 49 | W4 | stale | `/league/lantern-nov/match/r1` | Infra: Moss reports 1–2 at 3:05 PM (moss-score) while the report form still holds the refused 2–1. | The page does not redraw under unsent input; a bar says TableRound changed and offers "Refresh now". | "TableRound changed since you opened this page"; "Refresh now" | 2.18 |  | [49-w4-changed-bar.png](49-w4-changed-bar.png) |
| 50 | W4 | dispute | `/league/lantern-nov/match/r1` | Click "Refresh now". | Disputed: both reports frozen and shown; the match counts for nothing until the desk rules; no report form. | "Disputed: the desk will rule"; "Copper says 2–1, Moss says 1–2"; "counts for nothing" | 2.18 | `{"status":"disputed","home_reports":[[1,[2,0]],[2,[2,1]]],"away_reports":[[1,[1,2]]],"result":null,"counted":0,"points":[["copper",0],["fern",0],["moss",0],["oak",0]]}` | [50-w4-disputed.png](50-w4-disputed.png) |
| 51 | W4 | dispute | `/league/lantern-nov/event/standings` | Open Doubles event → Standings. | Standings: 0 official results counted, every team on 0 points; "Not counted yet: 1 disputed match". | "0 official results counted"; "Not counted yet: 1 disputed match" | 2.18 | `{"status":"disputed","home_reports":[[1,[2,0]],[2,[2,1]]],"away_reports":[[1,[1,2]]],"result":null,"counted":0,"points":[["copper",0],["fern",0],["moss",0],["oak",0]]}` | [51-w4-standings-disputed.png](51-w4-standings-disputed.png) |
| 52 | W4 | ruling | `/league/lantern-nov/event/standings` | Infra (desk): nov-ruling rules 1–2 at 3:15 PM. The standings page refreshes by itself. | Moss first with 3 points, 1 official result counted. | "1 official result counted" | 2.19 | `{"status":"final","home_reports":[[1,[2,0]],[2,[2,1]]],"away_reports":[[1,[1,2]]],"result":[[1,2],"ruling"],"counted":1,"points":[["moss",3],["fern",0],["oak",0],["copper",0]]}` | [52-w4-standings-ruled.png](52-w4-standings-ruled.png) |
| 53 | W4 | ruling | `/league/lantern-nov/event/standings` | Infra: a second ruling on the same match (nov-ruling-again) is refused; reload the standings. | Unchanged: still 1 official result, Moss 3 points; nothing counted twice. | "1 official result counted" | 2.19 | `{"status":"final","home_reports":[[1,[2,0]],[2,[2,1]]],"away_reports":[[1,[1,2]]],"result":[[1,2],"ruling"],"counted":1,"points":[["moss",3],["fern",0],["oak",0],["copper",0]],"second_ruling":"invalid_event already_final"}` | [53-w4-no-double-count.png](53-w4-no-double-count.png) |
| 54 | W4 | ruling | `/league/lantern-nov/match/r1` | Open the round 1 match. | Official result: Copper 1–2 Moss, ruled by the desk with its reason; both teams' reports listed. | "Official result: Copper 1–2 Moss"; "Ruled by the desk"; "Score slip checked at the desk" | 2.19 | `{"status":"final","home_reports":[[1,[2,0]],[2,[2,1]]],"away_reports":[[1,[1,2]]],"result":[[1,2],"ruling"],"counted":1,"points":[["moss",3],["fern",0],["oak",0],["copper",0]]}` | [54-w4-match-ruled.png](54-w4-match-ruled.png) |
| 55 | W4 | outcome | `/league/lantern-nov/event/bracket` | Doubles event → Bracket. | Round-robin grid with Moss 2 - 1 over Copper, records, and the table with match and game counts. | "Round robin"; "Record"; "Match count"; "Game count"; "2 - 1"; "1 - 2" | 2.19 |  | [55-w4-bracket.png](55-w4-bracket.png) |
| 56 | W4 | outcome | `/notices?league=lantern-nov` | Open Notifications for this league. | Newest first: the ruling, the dispute, arrivals, pairings, the confirmed lineup, Mei's reply, the invitation, the schedule change. | "Ruling"; "Dispute"; "Check-in"; "Pairings"; "Schedule change" | 2.19 | `{"total":9}` | [56-w4-notices.png](56-w4-notices.png) |
| 57 | W2 | eligibility | `/league/lantern-nov/team` | Same reschedule; Mei can play only Sunday. Open My team, type "mei", "Check member". | Mei is a free active member, but TableRound cannot see calendars: nothing is invited. The roster on file stays Inez & Bo. | "Mei is an active member and free in this league."; "It cannot see their calendar"; "Roster on file" | 2.2 |  | [57-w2-sunday-check.png](57-w2-sunday-check.png) |
| 58 | W2 | review | `/league/lantern-nov/team` | Click "Reconfirm Inez & Bo" to read the terms. | Review: seat 4 becomes confirmed with Inez & Bo (lineup 1, unchanged) for the new schedule, deadline Thu Nov 5 6:00 PM PST. | "Reconfirm Inez & Bo?"; "lineup 1, unchanged"; "Thu, Nov 5, 6:00 PM PST" | 2.2 |  | [58-w2-sunday-reconfirm-review.png](58-w2-sunday-reconfirm-review.png) |
| 59 | W2 | cancelled | `/league/lantern-nov/team` | Click "Cancel": Inez decides with Bo first; no invitation is sent. | Before the deadline: seat 4 held, roster Inez & Bo on file, "No invitations sent for this change." MCP: pending reconfirmation, roster 1, zero invitations, no new receipt. | "No invitations sent for this change."; "Seat 4 held until Thu, Nov 5, 6:00 PM PST" | 2.2 | `{"standing":"pending_reconfirmation","seat":4,"roster":[1,["inez","bo"]],"waitlist":null,"receipts":["copper-entry-01"],"invitations":0}` | [59-w2-sunday-kept.png](59-w2-sunday-kept.png) |
| 60 | W2 | expired | `/league/lantern-nov/team` | Infra: mei-yes is refused (no invitation); the other teams reconfirm; the clock reaches Thu Nov 5 6:00 PM. Reload My team. | At the deadline seat 4 is released: "Seat released: the pair was not reconfirmed in time", no reconfirm control. MCP: released. | "Seat released: the pair was not reconfirmed in time" | 2.6 | `{"standing":"released","seat":null,"roster":null,"waitlist":null,"receipts":["copper-entry-01"],"mei_yes":{"run":"tableround-w2-sunday-only","event_id":"mei-yes","at":"2026-11-04T10:00:00-08:00","operation":"tableround.invite_answered","status":"invalid_event","reason":"no_invitation","version":{"epoch":2,"revision":2}}}` | [60-w2-sunday-released.png](60-w2-sunday-released.png) |
| 61 | W2 | review | `/league/lantern-nov/team` | Invite Nia (Review invitation → Send invitation), then click "Withdraw" on the invitation. | Review: Nia can no longer accept it; you can invite someone else before the deadline. | "Withdraw the invitation to Nia?" | 2.3 |  | [61-w2-invite-withdraw-review.png](61-w2-invite-withdraw-review.png) |
| 62 | W2 | confirmation | `/league/lantern-nov/team` | Click "Withdraw invitation". | The invitation reads Withdrawn; the substitute form is offered again. MCP: invitation withdrawn, roster 1. | "Invitation to Nia withdrawn."; "Withdrawn" | 2.4 | `{"standing":"pending_reconfirmation","seat":4,"roster":[1,["inez","bo"]],"waitlist":null,"receipts":["copper-entry-01","copper-invite-01","copper-recall-01"],"invitations":[["nia","withdrawn"]]}` | [62-w2-invite-withdrawn.png](62-w2-invite-withdrawn.png) |
| 63 | W2 | confirmation | `/league/lantern-nov/team` | Infra: nia-yes is refused (invitation withdrawn). Click "Reconfirm Inez & Bo" → "Reconfirm pair". | Copper keeps seat 4 with Inez & Bo; status Registered. MCP: seated, roster 1. | "Copper keeps seat 4 with Inez & Bo." | 2.5 | `{"standing":"seated","seat":4,"roster":[1,["inez","bo"]],"waitlist":null,"receipts":["copper-entry-01","copper-invite-01","copper-recall-01","copper-reconfirm-01"],"nia_yes":{"run":"tableround-w2-w4-agreement","event_id":"nia-yes","at":"2026-11-04T09:30:00-08:00","operation":"tableround.invite_answered","status":"invalid_event","reason":"invitation_withdrawn","version":{"epoch":2,"revision":4}}}` | [63-w2-reconfirmed.png](63-w2-reconfirmed.png) |
| 64 | W3 | bye | `/league/lantern-nov/teams?view=draw` | Infra: Moss and Fern reconfirm, Oak does not (released at the deadline); the desk locks a three-team field. Teams → Draw. | Draw order: Moss 1, Fern 2, Copper 3; each team has one bye (Copper in round 3). | "3 teams in draw order"; "Round 3" | 2.9 |  | [64-w3-draw-byes.png](64-w3-draw-byes.png) |
| 65 | W3 | bye | `/league/lantern-nov/checkin?round=r3` | Open Check-in, Round 3 tab. | Copper has a bye in round 3: no check-in for the team that round. | "Copper has a bye in Round 3" | 2.9 | `{"edition_id":"lantern-nov","round_id":"r3","team_id":"copper","round_start":"2026-11-22T14:00:00-08:00","window":{"opens_at":"2026-11-22T13:30:00-08:00","closes_at":"2026-11-22T14:00:00-08:00","state":"not_open"},"field_status":"locked","bye":true,"match_id":null,"lineup":null,"arrivals":[],"missing":[],"ready":false,"note":"No match for this team in this round."}` | [65-w3-checkin-bye.png](65-w3-checkin-bye.png) |
| 66 | W4 | review | `/league/lantern-nov/match/r1` | Infra: Fern and Copper check in for round 1; clock 2:00 PM. Open the round 1 match (Fern home, Copper away), choose 1 and 2, "Review report". | Review: Fern 1–2 Copper in home–away order (Copper away wins). | "Report Fern 1–2 Copper?"; "1–2 in home–away order" | 2.14 |  | [66-w4-away-review.png](66-w4-away-review.png) |
| 67 | W4 | interrupted | `/league/lantern-nov/match/r1` | Click "Send report" while the connection drops: the test lets the Host record the report, then cuts its reply and the page's automatic resend. | The dialog stays open: TableRound did not answer; trying again finishes the same request without repeating it. MCP: exactly one away report. | "TableRound did not answer"; "without repeating it" | 2.15 | `{"status":"pending","away_reports":[[1,[1,2]]],"counted":0,"points":[["copper",0],["fern",0],["moss",0]],"receipts":["copper-score-01"]}` | [67-w4-reply-lost.png](67-w4-reply-lost.png) |
| 68 | W4 | confirmation | `/league/lantern-nov/match/r1` | Click "Send report" again with the connection back. | The page resends the same request ID; Core answers with the report it already recorded: "already recorded, not repeated". MCP: still one report, one receipt. | "Report sent: Fern 1–2 Copper (Awaiting opponent)."; "already recorded, not repeated" | 2.15 | `{"status":"pending","away_reports":[[1,[1,2]]],"counted":0,"points":[["copper",0],["fern",0],["moss",0]],"receipts":["copper-score-01"]}` | [68-w4-reply-recovered.png](68-w4-reply-recovered.png) |
| 69 | W4 | agreement | `/league/lantern-nov/match/r1` | Infra: Fern's captain reports the same 1–2 at 3:00 PM. The page refreshes by itself. | Official result: Fern 1–2 Copper, both captains agreed. MCP: final by agreement, 1 counted, Copper 3 points. | "Official result: Fern 1–2 Copper"; "Both captains reported the same score" | 2.16 | `{"status":"final","away_reports":[[1,[1,2]]],"counted":1,"points":[["copper",3],["moss",0],["fern",0]],"receipts":["copper-score-01"]}` | [69-w4-agreed.png](69-w4-agreed.png) |
| 70 | W4 | agreement | `/league/lantern-nov/event/standings` | Infra: the same agreement event again and a fresh report from Fern on the closed match; open the standings. | Copper first with 3 points; 1 official result counted; nothing doubled. | "1 official result counted" | 2.16 | `{"status":"final","away_reports":[[1,[1,2]]],"counted":1,"points":[["copper",3],["moss",0],["fern",0]],"receipts":["copper-score-01"],"repeats":[["fern-agrees-r1","committed",null],["fern-agrees-r1","committed",null],["fern-reports-again-r1","invalid_event","match_final"]]}` | [70-w4-agreement-standings.png](70-w4-agreement-standings.png) |
| 71 | lists | empty | `/` | Load the synthetic two-year history (24 leagues, Jan 2025 – Dec 2026; clock Dec 31 2026). Open Find a league. | Empty state: no upcoming leagues right now, with a link to past leagues. | "No upcoming leagues right now."; "See past leagues" | 2.0 |  | [71-lists-no-current.png](71-lists-no-current.png) |
| 72 | lists | list | `/?when=past` | Click "Past leagues". | Past leagues newest first, 8 per page: "Displaying 1 - 8 of 24", each with its 1st place. | "Displaying 1 - 8 of 24"; "Lantern Table Doubles League, December 2026"; "1st place:" | 2.0 |  | [72-lists-past-page-1.png](72-lists-past-page-1.png) |
| 73 | lists | list | `/?when=past&page=3` | Click page 3. | "Displaying 17 - 24 of 24": the oldest leagues (2025). | "Displaying 17 - 24 of 24"; "January 2025" | 2.0 |  | [73-lists-past-page-3.png](73-lists-past-page-3.png) |
| 74 | lists | search | `/?when=past&q=March` | Go back to page 1, type "March" and click "Search". | Two leagues match (March 2026 and March 2025); the query shows as a removable chip. | "Lantern Table Doubles League, March 2026"; "Lantern Table Doubles League, March 2025"; "“March”" | 2.0 |  | [74-lists-past-search.png](74-lists-past-search.png) |
| 75 | lists | empty | `/?when=past&q=Halloween` | Search "Halloween". | Empty state: no past leagues match. | "No past leagues match “Halloween”." | 2.0 |  | [75-lists-past-search-empty.png](75-lists-past-search-empty.png) |
| 76 | lists | list | `/league/lt-2026-11/event/standings` | Open a completed league (November 2026) → Doubles event → Standings. | Final table from official results only, with played/won/lost/games/points. | "Standings"; "POINTS" | 2.0 | `{"counted":6}` | [76-lists-past-standings.png](76-lists-past-standings.png) |
| 77 | lists | list | `/notices` | Open Notifications. | All 274 notifications, newest first, 10 per page, grouped by day; page links. | "Displaying 1 - 10 of 274" | 2.0 | `{"total":274}` | [77-lists-notices-page-1.png](77-lists-notices-page-1.png) |
| 78 | lists | list | `/notices?page=2` | Click the next-page arrow. | "Displaying 11 - 20 of 274"; the URL carries ?page=2. | "Displaying 11 - 20 of 274" | 2.0 |  | [78-lists-notices-page-2.png](78-lists-notices-page-2.png) |
| 79 | lists | filter | `/notices?league=lt-2026-03&kind=dispute_opened` | Choose League "March 2026" and Kind "Dispute opened", click "Apply". | Empty state: no notifications match these filters, with a link to show all. | "No notifications match these filters." | 2.0 | `{"total":0}` | [79-lists-notices-filter.png](79-lists-notices-filter.png) |
| 80 | lists | list | `/history` | Open History. | History opens on the latest month with records (December 2026), newest first, 20 per page. | "records in December 2026" | 2.0 | `{"total":40}` | [80-lists-history-latest.png](80-lists-history-latest.png) |
| 81 | lists | filter | `/history?month=2025-03&kind=match_result` | Choose March 2025 and "Result", click "Apply". | Only the March 2025 results, with team names and scores in home–away order. | "6 records in March 2025" | 2.0 | `{"total":6}` | [81-lists-history-filter.png](81-lists-history-filter.png) |

## Infra events applied

| Run | Event | At | Operation | Result | Core version |
| --- | --- | --- | --- | --- | --- |
| `tableround-w1-last-seat` | `moss-tries-last-seat` | 2026-11-04T08:00:00-08:00 | tableround.peer_action | committed | 2.3 |
| `tableround-w1-offer` | `oak-withdraws` | 2026-11-04T08:55:00-08:00 | tableround.peer_action | committed | 2.1 |
| `tableround-w1-offer` | `q-am` | 2026-11-04T09:00:00-08:00 | tableround.queue_reviewed | committed | 2.2 |
| `tableround-w1-offer-expiry` | `oak-withdraws` | 2026-11-04T08:55:00-08:00 | tableround.peer_action | committed | 2.1 |
| `tableround-w1-offer-expiry` | `q-am` | 2026-11-04T09:00:00-08:00 | tableround.queue_reviewed | committed | 2.2 |
| `tableround-w1-offer-expiry` | `undefined` |  | undefined | committed | 2.3 |
| `tableround-w1-offer-expiry` | `undefined` |  | undefined | committed | 2.4 |
| `tableround-w2-w4-mei` | `nov-r3-to-sunday` | 2026-11-02T09:00:00-08:00 | tableround.round_rescheduled | committed | 2.1 |
| `tableround-w2-w4-mei` | `undefined` |  | undefined | committed | 2.2 |
| `tableround-w2-w4-mei` | `mei-yes` | 2026-11-04T10:00:00-08:00 | tableround.invite_answered | committed | 2.4 |
| `tableround-w2-w4-mei` | `moss-keeps-pair` | 2026-11-04T15:00:00-08:00 | tableround.peer_action | committed | 2.6 |
| `tableround-w2-w4-mei` | `fern-keeps-pair` | 2026-11-04T15:05:00-08:00 | tableround.peer_action | committed | 2.7 |
| `tableround-w2-w4-mei` | `oak-keeps-pair` | 2026-11-04T15:10:00-08:00 | tableround.peer_action | committed | 2.8 |
| `tableround-w2-w4-mei` | `undefined` |  | undefined | committed | 2.9 |
| `tableround-w2-w4-mei` | `nov-lock` | 2026-11-06T18:00:00-08:00 | tableround.field_locked | committed | 2.10 |
| `tableround-w2-w4-mei` | `inez-at-door` | 2026-11-07T13:30:00-08:00 | tableround.arrival_recorded | committed | 2.11 |
| `tableround-w2-w4-mei` | `sam-at-door` | 2026-11-07T13:35:00-08:00 | tableround.arrival_recorded | committed | 2.12 |
| `tableround-w2-w4-mei` | `rio-at-door` | 2026-11-07T13:38:00-08:00 | tableround.arrival_recorded | committed | 2.13 |
| `tableround-w2-w4-mei` | `mei-at-door` | 2026-11-07T13:40:00-08:00 | tableround.arrival_recorded | committed | 2.14 |
| `tableround-w2-w4-mei` | `undefined` |  | undefined | committed | 2.15 |
| `tableround-w2-w4-mei` | `moss-score` | 2026-11-07T15:05:00-08:00 | tableround.peer_action | committed | 2.18 |
| `tableround-w2-w4-mei` | `nov-ruling` | 2026-11-07T15:15:00-08:00 | tableround.match_ruled | committed | 2.19 |
| `tableround-w2-w4-mei` | `nov-ruling-again` | 2026-11-07T15:30:00-08:00 | tableround.match_ruled | invalid_event (already_final) | 2.19 |
| `tableround-w2-sunday-only` | `nov-r3-to-sunday` | 2026-11-02T09:00:00-08:00 | tableround.round_rescheduled | committed | 2.1 |
| `tableround-w2-sunday-only` | `undefined` |  | undefined | committed | 2.2 |
| `tableround-w2-sunday-only` | `mei-yes` | 2026-11-04T10:00:00-08:00 | tableround.invite_answered | invalid_event (no_invitation) | 2.2 |
| `tableround-w2-sunday-only` | `moss-keeps-pair` | 2026-11-04T15:00:00-08:00 | tableround.peer_action | committed | 2.3 |
| `tableround-w2-sunday-only` | `fern-keeps-pair` | 2026-11-04T15:05:00-08:00 | tableround.peer_action | committed | 2.4 |
| `tableround-w2-sunday-only` | `oak-keeps-pair` | 2026-11-04T15:10:00-08:00 | tableround.peer_action | committed | 2.5 |
| `tableround-w2-sunday-only` | `undefined` |  | undefined | committed | 2.6 |
| `tableround-w2-w4-agreement` | `nov-r3-to-sunday` | 2026-11-02T09:00:00-08:00 | tableround.round_rescheduled | committed | 2.1 |
| `tableround-w2-w4-agreement` | `undefined` |  | undefined | committed | 2.2 |
| `tableround-w2-w4-agreement` | `nia-yes` | 2026-11-04T09:30:00-08:00 | tableround.invite_answered | invalid_event (invitation_withdrawn) | 2.4 |
| `tableround-w2-w4-agreement` | `moss-keeps-pair` | 2026-11-04T15:00:00-08:00 | tableround.peer_action | committed | 2.6 |
| `tableround-w2-w4-agreement` | `fern-keeps-pair` | 2026-11-04T15:05:00-08:00 | tableround.peer_action | committed | 2.7 |
| `tableround-w2-w4-agreement` | `undefined` |  | undefined | committed | 2.8 |
| `tableround-w2-w4-agreement` | `nov-lock` | 2026-11-06T18:00:00-08:00 | tableround.field_locked | committed | 2.9 |
| `tableround-w2-w4-agreement` | `liv-r1-door` | 2026-11-07T13:31:00-08:00 | tableround.arrival_recorded | committed | 2.10 |
| `tableround-w2-w4-agreement` | `pip-r1-door` | 2026-11-07T13:32:00-08:00 | tableround.arrival_recorded | committed | 2.11 |
| `tableround-w2-w4-agreement` | `inez-r1-door` | 2026-11-07T13:41:00-08:00 | tableround.arrival_recorded | committed | 2.12 |
| `tableround-w2-w4-agreement` | `bo-r1-door` | 2026-11-07T13:42:00-08:00 | tableround.arrival_recorded | committed | 2.13 |
| `tableround-w2-w4-agreement` | `undefined` |  | undefined | committed | 2.14 |
| `tableround-w2-w4-agreement` | `fern-agrees-r1` | 2026-11-07T15:00:00-08:00 | tableround.peer_action | committed | 2.16 |
| `tableround-w2-w4-agreement` | `fern-agrees-r1` | 2026-11-07T15:00:00-08:00 | tableround.peer_action | committed | 2.16 |
| `tableround-w2-w4-agreement` | `fern-reports-again-r1` | 2026-11-07T15:10:00-08:00 | tableround.peer_action | invalid_event (match_final) | 2.16 |

## Reload, back/forward and direct visit

| Run | Route | Heading | Reload | Back | Forward | Direct visit |
| --- | --- | --- | --- | --- | --- | --- |
| `tableround-w2-w4-mei` | `/league/lantern-nov` | Lantern Table Doubles League, November 2026 | true | n/a (first) | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/teams` | Teams | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/teams?view=draw` | Teams | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/register` | Register for Lantern Table Doubles League, November 2026 | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/team` | Copper | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/checkin` | Check-in | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/checkin?round=r2` | Check-in | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event` | Doubles | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event/bracket` | Doubles / Round robin | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event/standings` | Doubles | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event/matches` | Doubles | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event/matches?round=r1` | Doubles | true | true | true | true |
| `tableround-w2-w4-mei` | `/league/lantern-nov/match/r1` | Round 1: Copper v Moss | true | true | true | true |
| `tableround-w2-w4-mei` | `/notices` | Notifications | true | true | true | true |
| `tableround-w2-w4-mei` | `/notices?league=lantern-nov` | Notifications | true | true | true | true |
| `tableround-w2-w4-mei` | `/history` | History | true | true | true | true |
| `tableround-w2-w4-mei` | `/help` | Help and rules | true | true | true | true |
| `tableround-w2-w4-mei` | `/no-such-page` | Page not found | true | true | true | true |
| `tableround-history` | `/` | Find a league at Lantern Table | true | n/a (first) | true | true |
| `tableround-history` | `/?when=past` | Past leagues at Lantern Table | true | true | true | true |
| `tableround-history` | `/?when=past&page=2` | Past leagues at Lantern Table | true | true | true | true |
| `tableround-history` | `/?when=past&q=March` | Past leagues at Lantern Table | true | true | true | true |
| `tableround-history` | `/notices?page=3` | Notifications | true | true | true | true |
| `tableround-history` | `/history?month=2025-03` | History | true | true | true | true |
| `tableround-history` | `/league/lt-2025-03` | Lantern Table Doubles League, March 2025 | true | true | true | true |
| `tableround-history` | `/league/lt-2025-03/event/bracket` | Doubles / Round robin | true | true | true | true |

## Controls

Every link on each route is opened (internal links lead to a real page; file links download); every disabled control must say why.

| Run | Route | Controls | Links | Buttons | Fields | Disabled (reason) |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `tableround-w2-w4-mei` | `/league/lantern-nov` | 22 | 12 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/teams` | 17 | 10 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/teams?view=draw` | 17 | 10 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/register` | 3 | 2 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/team` | 16 | 10 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/checkin` | 18 | 12 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/checkin?round=r2` | 18 | 12 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event` | 22 | 12 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event/bracket` | 33 | 16 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event/standings` | 19 | 12 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event/matches` | 25 | 15 | 1 | 2 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/event/matches?round=r1` | 23 | 13 | 1 | 2 | - |
| `tableround-w2-w4-mei` | `/league/lantern-nov/match/r1` | 17 | 11 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/notices` | 18 | 7 | 1 | 2 | - |
| `tableround-w2-w4-mei` | `/notices?league=lantern-nov` | 27 | 11 | 1 | 2 | - |
| `tableround-w2-w4-mei` | `/history` | 28 | 5 | 1 | 2 | - |
| `tableround-w2-w4-mei` | `/help` | 24 | 4 | 0 | 0 | - |
| `tableround-w2-w4-mei` | `/no-such-page` | 7 | 4 | 0 | 0 | - |
| `tableround-history` | `/` | 14 | 6 | 1 | 1 | - |
| `tableround-history` | `/?when=past` | 32 | 16 | 1 | 1 | - |
| `tableround-history` | `/?when=past&page=2` | 33 | 15 | 1 | 1 | - |
| `tableround-history` | `/?when=past&q=March` | 18 | 9 | 1 | 1 | - |
| `tableround-history` | `/notices?page=3` | 26 | 12 | 1 | 2 | - |
| `tableround-history` | `/history?month=2025-03` | 31 | 6 | 1 | 2 | - |
| `tableround-history` | `/league/lt-2025-03` | 22 | 12 | 0 | 0 | - |
| `tableround-history` | `/league/lt-2025-03/event/bracket` | 33 | 16 | 0 | 0 | - |

## Host boundary checks

| Check | HTTP status | Result |
| --- | ---: | --- |
| management tool through the business route | 403 | Business operation not permitted |
| client-selected role | 400 | Invalid business request |
| call without CSRF token | 403 | Invalid request token |
| download /.state | 200 | served the App page (SPA fallback), no file content |
| download /state | 200 | served the App page (SPA fallback), no file content |
| download /fixtures/minimal.json | 404 | not served |
| download /src/../fixtures/minimal.json | 404 | not served |
| download /registry.json | 404 | not served |
| download /tools.json | 404 | not served |
| download /contribution/gui.json | 404 | not served |

## Console and network

Console errors or warnings: 0. Page errors: 0. Failed requests or HTTP errors: 0. Requests aborted by a navigation (the page left before a read finished; not failures): 6. Expected errors from the deliberate Host boundary probes: 8 console, 8 responses. Deliberately injected failures (the cut replies of step "reply-lost"): 4.
