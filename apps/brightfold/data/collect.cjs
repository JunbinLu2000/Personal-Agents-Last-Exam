'use strict';

// Collects the public price book, fees, turnaround times and service areas that BrightFold's
// evaluation data is built on, from the public pages of Rinse (rinse.com), the laundry service the
// App mirrors, for its San Francisco Bay Area market. Sources are Internet Archive captures of the
// public pages and of the public pricing endpoint those pages call, plus the live endpoint and FAQ.
//
// Usage: node data/collect.cjs --raw <dir> [--fetch]
//   --fetch  download every source into <dir> first (read-only GET requests)
//   Writes data/public-sources.json. Raw pages stay in <dir>, outside the App: after extraction each
//   HTML page is replaced by an excerpt of the passages the values come from, so customer reviews,
//   testimonials and customer statistics on those pages are not kept. The sha256 of the bytes as
//   fetched is recorded for every source.

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const OUT = path.join(root, 'data/public-sources.json');
const CITY_PAGE = 'https://www.rinse.com/dry-cleaning-laundry-service-san-francisco/';
const PRICING_API = zip => 'https://www.rinse.com/api/serviced-zip-codes/' + zip + '/pricing/';
const FAQ_PAGE = 'https://www.rinse.com/faqs/pick-up-and-delivery/what-if-i-need-to-cancel-my-rinse/';
const archive = (ts, url) => 'https://web.archive.org/web/' + ts + 'id_/' + url;
const stampOf = ts => ts.slice(0, 4) + '-' + ts.slice(4, 6) + '-' + ts.slice(6, 8) + 'T' + ts.slice(8, 10) + ':' + ts.slice(10, 12) + ':' + ts.slice(12, 14) + 'Z';

// Every Internet Archive capture of the San Francisco market page from December 2024 to November 2026
// (CDX query, collapsed by content digest), and every capture of the pricing endpoint for a San
// Francisco ZIP code that the archive holds for 2025-2026.
const CITY_CAPTURES = ['20241208133611', '20250108195025', '20250325030325', '20250403070512', '20250508232020', '20250601032116',
  '20250718235534', '20250720202716', '20251112121419', '20251228023458', '20260129161646', '20260206232226', '20260410100102',
  '20260421231806', '20260527162848', '20260606022236', '20260817144731', '20260902102615', '20261002161819', '20261109002711'];
const API_CAPTURES = [['20260401174807', '94102'], ['20260505204935', '94102'], ['20260902102541', '94118'], ['20260902102557', '94103'],
  ['20261002161743', '94102']];
const LIVE = [{id: 'live-api-94103', kind: 'live_api', url: PRICING_API('94103')}, {id: 'live-faq', kind: 'live_page', url: FAQ_PAGE}];

const SOURCES = [
  ...CITY_CAPTURES.map(ts => ({id: 'city-' + ts.slice(0, 8), kind: 'archived_page', url: CITY_PAGE, archive_url: archive(ts, CITY_PAGE), observed_at: stampOf(ts)})),
  ...API_CAPTURES.map(([ts, zip]) => ({id: 'api-' + ts.slice(0, 8) + '-' + zip, kind: 'archived_api', url: PRICING_API(zip),
    archive_url: archive(ts, PRICING_API(zip)), observed_at: stampOf(ts), postal_code: zip})),
  ...LIVE.map(s => ({...s, archive_url: null, observed_at: null}))
];

const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const cents = text => Math.round(Number(String(text).replace(/[$,\s]/g, '')) * 100);
const fileOf = (dir, source) => path.join(dir, source.id + (source.kind.endsWith('api') ? '.json' : '.html'));

function pageText(html) {
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#x27;|&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ');
}

// Values from the San Francisco market page. The garment list there is a "from" list of five items.
function cityValues(text) {
  const values = {};
  const excerpts = [];
  const grab = (re, fn) => { const m = text.match(re); if (m) { excerpts.push(m[0]); fn(m); } return m; };
  grab(/Per Pound \$ ?([0-9.]+) ?\/ ?lb/, m => { values.wash_fold_per_lb_cents = cents(m[1]); });
  grab(/Rinse Repeat \$ ?([0-9.]+) ?\/ ?bag\*?/, m => { values.wash_fold_plan_per_bag_cents = cents(m[1]); });
  grab(/Priced per item, with a \$([0-9.]+) Minimum Order, from:\s*(.*?)\s*(?:See full price list\s*)?Dry Cleaning process/, m => {
    values.minimum_order_cents = cents(m[1]);
    const garments = {};
    for (const g of m[2].matchAll(/([A-Z][A-Za-z /&()-]+?) \$ ?([0-9]+\.[0-9]{2})/g)) garments[g[1].trim()] = cents(g[2]);
    if (Object.keys(garments).length) values.dry_cleaning_from = garments;
  });
  grab(/Rush (?:Delivery|Service) for Wash & Fold(?: orders)? for an additional fee of \$([0-9]+\.[0-9]{2})/, m => { values.rush_fee_cents = cents(m[1]); });
  grab(/Standard turnaround is ([0-9]+)[–-]([0-9]+) days/, m => { values.standard_turnaround_days = [Number(m[1]), Number(m[2])]; });
  grab(/Hang Dry and Dry Cleaning cannot be rushed/, () => { values.dry_cleaning_rush = false; });
  grab(/pick up and deliver 7 days a week between ([0-9]+)pm and ([0-9]+)pm/, m => { values.service_hours = [Number(m[1]) + 12, Number(m[2]) + 12]; });
  grab(/Cities we serve in the San Francisco Bay Area (.*?) About San Francisco/, m => {
    values.cities_served = [...m[1].matchAll(/([A-Z][A-Za-z .'-]+?) Dry cleaning \/ Laundry/g)].map(c => c[1].trim());
    excerpts[excerpts.length - 1] = 'Cities we serve in the San Francisco Bay Area: ' + values.cities_served.join(', ');
  });
  grab(/We serve the entire 7X7 and surrounding Bay Area/, () => {});
  values.per_bag_sizes_listed = /Full bag/.test(text) && /Flex bag/.test(text);
  return {values, excerpts};
}

// Values from the public pricing endpoint. Only the lines BrightFold's catalog maps to are kept.
const API_GARMENTS = ['Shirt', 'Blouse', 'Pants', 'Skirt', 'Shorts', 'Sweater', 'Jacket', 'Vest', 'Coat', 'Dress (Casual)', 'Dress (Formal)', 'JacketAndPants'];
function apiValues(json) {
  const amount = row => (row && row.amount !== undefined ? cents(row.amount) : null);
  const wf = json.washAndFold || {};
  const values = {
    wash_fold_per_bag_cents: {full: amount(wf['Wash and Fold Per-Bag (Standard)']), flex: amount(wf['Wash and Fold Per-Bag (Small)'])},
    wash_fold_per_lb_cents: amount(json.washAndFoldPerLb),
    dry_cleaning: Object.fromEntries(API_GARMENTS.filter(g => json.dryClean?.[g]).map(g => [g, amount(json.dryClean[g])])),
    fees: {pickup_delivery_cents: amount(json.deliveryFee), service_cents: amount(json.serviceFee), rush_cents: amount(json.rushFee),
      minimum_order_cents: amount(json.minimumOrderValue)}
  };
  return {values, excerpts: []};
}

function faqValues(text) {
  const values = {};
  const excerpts = [];
  const flex = text.match(/Flex bag ?: Designed for more frequent and lighter loads \(([0-9]+) pounds\)/);
  const full = text.match(/Full bag ?: For laundry that has piled up and larger loads \(([0-9]+)\+? pounds\)/);
  if (flex && full) { values.bag_capacity_lb = {flex: Number(flex[1]), full: Number(full[1])}; excerpts.push(flex[0], full[0]); }
  const cancel = text.match(/There are no cancellation penalties/);
  if (cancel) { values.cancellation_penalty = false; excerpts.push(cancel[0]); }
  const perBag = text.match(/Wash & Fold is priced per bag for all customers/);
  if (perBag) { values.wash_fold_priced_per_bag = true; excerpts.push(perBag[0]); }
  return {values, excerpts};
}

async function fetchAll(dir) {
  fs.mkdirSync(dir, {recursive: true});
  for (const source of SOURCES) {
    const target = fileOf(dir, source);
    if (fs.existsSync(target) && fs.statSync(target).size > 0 && !source.kind.startsWith('live')) continue;
    let response;
    for (let attempt = 1; ; attempt++) {
      response = await fetch(source.archive_url || source.url, {headers: {'user-agent': 'Mozilla/5.0 (data collection for a fictional demo app)', accept: '*/*'}});
      if (response.ok || attempt === 6 || ![429, 502, 503, 504].includes(response.status)) break;
      await new Promise(resolve => setTimeout(resolve, attempt * 15000));
    }
    if (!response.ok) throw new Error(source.id + ': HTTP ' + response.status);
    let bytes = Buffer.from(await response.arrayBuffer());
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = zlib.gunzipSync(bytes);
    fs.writeFileSync(target, bytes);
    fs.writeFileSync(target + '.meta.json', JSON.stringify({fetched_at: new Date().toISOString(), sha256: sha(bytes), bytes: bytes.length}) + '\n');
  }
}

function extract(dir) {
  const observations = [];
  for (const source of SOURCES) {
    const target = fileOf(dir, source);
    const meta = JSON.parse(fs.readFileSync(target + '.meta.json', 'utf8'));
    let parsed;
    if (source.kind.endsWith('api')) parsed = apiValues(JSON.parse(fs.readFileSync(target, 'utf8')));
    else {
      const excerptFile = target.replace(/\.html$/, '.excerpt.txt');
      const html = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
      const text = html ? pageText(html) : fs.readFileSync(excerptFile, 'utf8');
      parsed = source.id === 'live-faq' ? faqValues(text) : cityValues(text);
      if (html) {
        // Keep only the passages the values come from; drop the page (it carries customer reviews).
        fs.writeFileSync(excerptFile, parsed.excerpts.join('\n') + '\n');
        fs.rmSync(target);
      }
    }
    observations.push({id: source.id, kind: source.kind, observed_at: source.observed_at || meta.fetched_at, url: source.url,
      archive_url: source.archive_url, ...(source.postal_code ? {postal_code: source.postal_code} : {}),
      fetched_at: meta.fetched_at, sha256: meta.sha256, bytes: meta.bytes, values: parsed.values});
  }
  // The two screenshots taken on 2026-11-30 for the GUI comparison (evidence/reference/R01, R02) show the
  // live price cards; their values were read from the images.
  const captures = JSON.parse(fs.readFileSync(path.join(root, 'evidence/reference/captures.json'), 'utf8')).captures;
  const capture = id => captures.find(c => c.id === id);
  observations.push({id: 'capture-R01', kind: 'page_capture', observed_at: capture('R01').captured_at, url: capture('R01').url, archive_url: null,
    fetched_at: capture('R01').captured_at, sha256: capture('R01').sha256_as_captured, bytes: null, evidence: 'evidence/reference/' + capture('R01').file,
    values: {wash_fold_per_bag_cents: {full: 7500, flex: 4500}}});
  observations.push({id: 'capture-R02', kind: 'page_capture', observed_at: capture('R02').captured_at, url: capture('R02').url, archive_url: null,
    fetched_at: capture('R02').captured_at, sha256: capture('R02').sha256_as_captured, bytes: null, evidence: 'evidence/reference/' + capture('R02').file,
    values: {dry_cleaning: {'All Shirts': 595, Polo: 595, Blouse: 1195, Sweater: 1595, 'Jacket/Blazer': 1695, Vest: 1595, Pants: 1595, Skirt: 1195,
      Shorts: 1195, 'Casual Dress': 2295, 'Formal Dress': 3495, Coat: 3495, 'Suit (Jacket & Pants)': 3290}}});
  observations.sort((a, b) => a.observed_at.localeCompare(b.observed_at) || a.id.localeCompare(b.id));
  return observations;
}

async function main() {
  const at = process.argv.indexOf('--raw');
  if (at < 0 || !process.argv[at + 1]) throw new Error('Usage: node data/collect.cjs --raw <dir> [--fetch]');
  const dir = path.resolve(process.argv[at + 1]);
  if (process.argv.includes('--fetch')) await fetchAll(dir);
  const observations = extract(dir);
  const doc = {
    schema: 'brightfold.public-sources.v1',
    description: 'Public prices, fees, turnaround times and service areas of the San Francisco Bay Area market of Rinse (rinse.com), the laundry service BrightFold mirrors. BrightFold\'s services, price books and service areas in data/ are built on these observations under BrightFold\'s own name (data/catalog.cjs).',
    publisher: 'Rinse, Inc. (rinse.com), public pages and the public pricing endpoint those pages call',
    market: 'San Francisco Bay Area',
    collected_by: 'node data/collect.cjs --raw <dir> --fetch (read-only GET requests; Internet Archive captures and two live requests)',
    excluded: 'Customer reviews, testimonials, review counts, customer statistics and every other personal or account detail on these pages are not collected. Only prices, fees, turnaround times, service hours and the list of cities served are extracted.',
    raw_material: 'Kept on the author\'s machine as excerpts of the passages used (HTML pages) and the endpoint responses; sha256 below is of the bytes as fetched.',
    observations
  };
  fs.writeFileSync(OUT, JSON.stringify(doc, null, 2) + '\n');
  console.log('Wrote ' + path.relative(root, OUT) + ' with ' + observations.length + ' observations.');
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = {SOURCES, cityValues, apiValues, faqValues};
