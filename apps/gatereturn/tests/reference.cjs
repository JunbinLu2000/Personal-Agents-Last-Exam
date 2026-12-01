'use strict';

// Captures the public reference pages named in the approved plan (SFO and SEA lost and found),
// SEA's report form (Odin) and one airline's on-board lost-item form (Delta, linked from SEA's page),
// for the GUI comparison. Review evidence only: never runtime assets and not redistributed by the App.
// Safety: only GET requests leave the browser; nothing is typed into any form and nothing is
// submitted. For the Odin required-field check, all network access is cut after the page loads and
// only the acknowledgement box is ticked, so the check runs only in the page.
// Usage: node apps/gatereturn/tests/reference.cjs [output-dir] [--only R10,R14]

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const appRoot = path.resolve(__dirname, '..');
const repo = path.resolve(appRoot, '../..');
const {chromium} = require(require.resolve('playwright', {paths: [repo, process.cwd()]}));
const args = process.argv.slice(2);
const onlyAt = args.indexOf('--only');
// --only R10,R14 recaptures just those IDs and keeps every other entry of captures.json as it was.
const only = onlyAt >= 0 ? new Set(args.splice(onlyAt, 2)[1].split(',').map(s => s.trim())) : null;
const dir = path.resolve(args[0] || path.join(appRoot, 'evidence/reference'));
const viewport = {width: 1280, height: 900};
const SEA = 'https://www.portseattle.org/services-amenities/lost-and-found';
const ODIN = 'https://sea.odinlf.com/lost-item-inquiry';
const SFO = 'https://www.flysfo.com/lost-and-found';
const DELTA = 'https://app.nettracer.aero/lf-pax/delta/';

const PAGES = [
  {id: 'R01', workflow: 'W1, W4', file: 'R01-sea-file-a-report.png', url: SEA, anchor: 'File a Report',
    shows: 'SEA information page: filing is free and online; immediate email confirmation, an update on day 3, then weekly for a month; items held at least 30 days; items lost on the plane go to the airline.'},
  {id: 'R02', workflow: 'W1 (desk directory)', file: 'R02-sea-hours-and-faq.png', url: SEA, anchor: 'Business Hours and Contact Information',
    shows: 'SEA office location, daily hours 8 a.m.–6 p.m., closed days, drop boxes; start of the FAQ (cost, where to file).'},
  {id: 'R03', workflow: 'W1 (routing and referral)', file: 'R03-sea-airline-and-checkpoint-faq.png', url: SEA, anchor: 'I left my item(s) on my flight',
    shows: 'SEA FAQ: items left on a flight are reported to the airline (Alaska, American, Delta, Southwest, United links); checkpoint items reach Lost and Found the next business day; software matches reports with found property.'},
  {id: 'R04', workflow: 'W2, W3', file: 'R04-sea-matching-and-return-faq.png', url: SEA, anchor: 'How does Lost and Found find owners',
    shows: 'SEA FAQ: matching by identifying characteristics, owner notified by email or phone with "restoration options"; FedEx shipping through the online system; someone else may claim the item for the owner.'},
  {id: 'R05', workflow: 'W1 (report form, contact)', file: 'R05-odin-header-contact.png', url: ODIN, anchor: null,
    shows: 'SEA "Report Lost Items" form (Odin): official-service notice, airline redirect, YOUR CONTACT INFORMATION (name, email, phone, address).'},
  {id: 'R06', workflow: 'W1 (report form, item)', file: 'R06-odin-about-the-item.png', url: ODIN, anchor: 'About the item',
    shows: 'ABOUT THE ITEM: Item Name*, Category* (drop-down), Brand, Model, Color, Material, Serial Number with help, Description.'},
  {id: 'R07', workflow: 'W1 (report form, location), W3', file: 'R07-odin-where-and-return-method.png', url: ODIN, anchor: 'Where you lost it',
    shows: 'WHERE YOU LOST IT: Date Lost, Flight Number / Airline, Where Lost (drop-down incl. concourses and "On Board the Aircraft"), Location Details, Additional Notes, Preferred return method* (Ship it to me / Pick it up in person).'},
  {id: 'R08', workflow: 'W1 (report form, submit)', file: 'R08-odin-photos-terms-submit.png', url: ODIN, anchor: 'Photos (optional)',
    shows: 'PHOTOS (OPTIONAL), Privacy Policy / Terms acknowledgement and the Submit Report button (disabled until acknowledged).'},
  {id: 'R10', workflow: 'W1 (who is responsible)', file: 'R10-sfo-who-is-responsible.png', url: SFO, anchor: null, full: true, hideConsent: true,
    shows: 'SFO: the department depends on where the item was last seen: airplane → airline; shuttle bus → bus company; public areas → SFPD Lost and Found (hours, phone); security checkpoints → Covenant Aviation Security.'},
  {id: 'R11', workflow: 'W1 (airline desk), W4', file: 'R11-delta-landing.png', url: DELTA + 'landing', anchor: null,
    shows: 'Delta Lost & Found (Reunitus/NetTracer, linked from SEA): report items left onboard, in the gate area or a Sky Club; separate checked-baggage path; "Manage my report" to check status, update the report and choose the method of recovery.'},
  {id: 'R12', workflow: 'W1 (airline on-board form)', file: 'R12-delta-report-item.png', url: DELTA + 'report', anchor: null,
    shows: 'Delta "Lost Report" form: Item Information (item type, color/pattern, tracking device, name on item, anything else, photos).'},
  {id: 'R13', workflow: 'W1 (airline on-board form)', file: 'R13-delta-report-flight.png', url: DELTA + 'report', anchor: 'Date Lost',
    shows: 'Delta "Lost Report" form: Additional Information: date lost, flight, departure airport and related trip fields.'},
  // Viewport capture: on this site a full-page capture falls back to default fonts; the four answers fit in one screen.
  {id: 'R14', workflow: 'W2, W3, W4', file: 'R14-delta-faq.png', url: DELTA + 'faq', anchor: 'Will you keep me updated', hideConsent: true,
    expand: ['Will you keep me updated', 'How long will you search', 'How will I know if my item has been found', 'If my item is found, how will it be returned'],
    shows: 'Delta FAQ: email on filing, match notification with verification that the item is yours, updates during the search (about 30 days), return by a shipping checkout link.'}
];

const pause = ms => new Promise(r => setTimeout(r, ms));
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function main() {
  fs.mkdirSync(dir, {recursive: true});
  const report = {schema: 'gatereturn.reference-captures.v1', purpose: 'GUI comparison evidence only; not runtime assets and not redistributed in the App',
    started_at: new Date().toISOString(), viewport, browser: null, captured_by: 'Automated Playwright run of tests/reference.cjs by the contributor (@JunbinLu2000)',
    method: 'Public pages loaded without login. Only GET requests are allowed; every other request is aborted. Viewport screenshot after scrolling to the named anchor, or a full-page screenshot where noted. No text is typed into any form and nothing is submitted. For R09 only the acknowledgement box is ticked, with all network access cut. For R14 the listed FAQ questions are clicked to show their answers.',
    redaction: 'None needed: public pages, no personal data entered or displayed. Cookie banners are left as served, except where page_adjustments records that a banner covering the content was hidden in the screenshot (no consent choice was made).',
    inaccessible: [
      {workflow: 'W1 confirmation, W2, W3, W4', what: 'Odin (SEA) pages after "Submit Report": the confirmation page and email, day-3 and weekly updates, match notification, ownership verification, pickup and FedEx shipping checkout',
        reason: 'Reaching them requires filing a real lost-item report with SEA Airport, with real contact details, about an item that was not lost. That would put a false case into a public service and is outside the approved proposal, which uses no production accounts.',
        alternative: 'Text references: SEA FAQ (R01, R04) and Delta FAQ (R14) describe the confirmation, updates, match notice, verification and shipping steps. Pending reviewer acceptance as the reference for these states.'},
      {workflow: 'W2, W3, W4 (airline)', what: 'Delta "Manage my report" (status, update, method of recovery)',
        reason: 'Needs a filed Delta report and its login; same reason as above.',
        alternative: 'Delta landing page (R11) and FAQ (R14) as text references. Pending reviewer acceptance.'}
    ],
    captures: []};
  const browser = await chromium.launch();
  report.browser = 'Chromium ' + browser.version();
  try {
    const context = await browser.newContext({viewport, locale: 'en-US', timezoneId: 'America/Los_Angeles'});
    await context.route('**/*', route => route.request().method() === 'GET' ? route.continue() : route.abort());
    const page = await context.newPage();
    for (const item of PAGES.filter(p => !only || only.has(p.id))) {
      const target = path.join(dir, item.file);
      const entry = {id: item.id, workflow: item.workflow, kind: item.full ? 'full-page screenshot' : 'viewport screenshot', url: item.url, shows: item.shows, file: item.file, captured_at: null};
      try {
        const response = await page.goto(item.url, {waitUntil: 'domcontentloaded', timeout: 45000});
        await page.waitForTimeout(3500);
        const adjustments = [];
        // Open FAQ answers so the screenshot shows them. A local click on the page; nothing is submitted.
        for (const question of item.expand || []) {
          const toggle = page.getByRole('button', {name: question}).first();
          if (!await toggle.count()) throw new Error('FAQ question not found: ' + question);
          await toggle.click();
          await page.waitForTimeout(500);
          adjustments.push('expanded FAQ answer: ' + question + '…');
        }
        // Hide a fixed cookie banner that covers content, in this screenshot only. No consent choice is made.
        if (item.hideConsent) {
          const hidden = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(n => {
            const s = getComputedStyle(n);
            return (s.position === 'fixed' || s.position === 'sticky') && /cookie/i.test(n.innerText || '');
          }).map(n => { n.style.setProperty('display', 'none', 'important'); return n.id || n.className || n.tagName; }));
          if (!hidden.length) throw new Error('No cookie banner found to hide');
          adjustments.push('cookie banner hidden locally, no consent choice made (' + hidden.join(', ') + ')');
        }
        if (item.anchor) {
          // Put the anchor near the top of the viewport, below any sticky site header.
          const anchor = page.getByText(item.anchor, {exact: false}).first();
          if (await anchor.count()) await anchor.evaluate(n => n.scrollIntoView({block: 'start'})).catch(() => {});
          await page.evaluate(() => window.scrollBy(0, -120));
        } else await page.evaluate(() => window.scrollTo(0, 0));
        // Let web fonts finish loading so text and icon glyphs render as the site shows them.
        await page.waitForLoadState('load', {timeout: 15000}).catch(() => {});
        await page.evaluate(() => document.fonts.ready).catch(() => {});
        await page.waitForTimeout(600);
        await page.screenshot({path: target, fullPage: Boolean(item.full)});
        Object.assign(entry, {captured_at: new Date().toISOString(), http_status: response?.status() ?? null, final_url: page.url(), title: await page.title(),
          anchor: item.anchor, sha256: sha(target), status: 'captured', ...(adjustments.length ? {page_adjustments: adjustments} : {})});
        if (item.id === 'R06' || item.id === 'R07') {
          // Drop-down lists cannot be screenshotted open in headless Chromium; record their options as text.
          const name = item.id === 'R06' ? 'item-category' : 'lost-place';
          entry.select_options = {[name]: await page.evaluate(n => [...document.querySelector('select[name="' + n + '"]').options].map(o => o.text.trim()), name)};
        }
      } catch (error) {
        Object.assign(entry, {status: 'failed', error: error.message.split('\n')[0]});
      }
      report.captures.push(entry);
      await pause(2500);
    }

    // R09: Odin required-field check. Odin uses native HTML validation: "Submit Report" stays disabled
    // until the acknowledgement is ticked AND every required field is valid. Native validation bubbles are
    // not rendered in screenshots, so the browser's own validation messages are recorded as text.
    if (!only || only.has('R09')) {
    const entry = {id: 'R09', workflow: 'W1 (refused: required fields)', kind: 'page screenshot, offline validation state', url: ODIN, file: 'R09-odin-required-check.png',
      shows: 'Empty Odin form with the acknowledgement ticked: "Submit Report" remains disabled because required fields are empty.', captured_at: null};
    try {
      const offline = await browser.newContext({viewport, locale: 'en-US', timezoneId: 'America/Los_Angeles'});
      await offline.route('**/*', route => route.request().method() === 'GET' ? route.continue() : route.abort());
      const form = await offline.newPage();
      const response = await form.goto(ODIN, {waitUntil: 'domcontentloaded', timeout: 45000});
      await form.waitForTimeout(3500);
      const sent = [];
      await offline.unroute('**/*');
      await offline.route('**/*', route => { sent.push(route.request().method() + ' ' + route.request().url()); return route.abort(); });
      // Only the acknowledgement box is ticked; no other input is touched and nothing is typed.
      await form.locator('input[type=checkbox]').check();
      await form.waitForTimeout(800);
      const submit = form.getByRole('button', {name: /submit report/i});
      const disabled = await submit.isDisabled();
      const invalid = await form.evaluate(() => [...document.querySelectorAll('input,select,textarea')].filter(n => n.matches(':invalid'))
        .map(n => ({field: n.name || n.getAttribute('autocomplete') || n.type, message: n.validationMessage})));
      await submit.scrollIntoViewIfNeeded();
      await form.evaluate(() => window.scrollBy(0, 260));
      await form.waitForTimeout(400);
      await form.screenshot({path: path.join(dir, entry.file)});
      Object.assign(entry, {captured_at: new Date().toISOString(), http_status: response?.status() ?? null, final_url: form.url(), title: await form.title(),
        sha256: sha(path.join(dir, entry.file)), status: 'captured', acknowledgement_ticked: true, submit_disabled: disabled, invalid_fields: invalid,
        requests_after_load: sent, note: 'All network access cut after the page loaded; requests_after_load lists anything the page tried to send (aborted locally).'});
      await offline.close();
    } catch (error) {
      Object.assign(entry, {status: 'failed', error: error.message.split('\n')[0]});
    }
    report.captures.push(entry);
    }
  } finally {
    await browser.close();
  }
  report.finished_at = new Date().toISOString();
  if (only) {
    // Merge: keep the earlier run's entries and timing for the IDs not recaptured.
    const previous = JSON.parse(fs.readFileSync(path.join(dir, 'captures.json'), 'utf8'));
    const fresh = new Map(report.captures.map(c => [c.id, c]));
    report.captures = [...previous.captures.filter(c => !fresh.has(c.id)), ...fresh.values()];
    // Append to the history of partial recaptures rather than replacing it.
    report.recaptured = [...[].concat(previous.recaptured || []), {ids: [...fresh.keys()], started_at: report.started_at, finished_at: report.finished_at}];
    report.started_at = previous.started_at;
    report.finished_at = previous.finished_at;
  }
  report.captures.sort((a, b) => a.id.localeCompare(b.id));
  fs.writeFileSync(path.join(dir, 'captures.json'), JSON.stringify(report, null, 2) + '\n');
  const failed = report.captures.filter(c => c.status !== 'captured');
  console.log('Reference captures: ' + (report.captures.length - failed.length) + ' captured, ' + failed.length + ' failed → ' + dir);
  if (failed.length) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
