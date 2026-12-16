// TableRound business pages for Lantern Table's doubles league, served by the public PALE Web Host.
// Router and page frame (icon rail, league sidebar, main column), laid out like start.gg's tournament pages.
// Every page reads the App through the Agent tools on each render; there is no browser-side business store.

import {read, onVersion, currentVersion, connect} from './bridge.js';
import {h, icon, alertBox, tile, focusKey, findByKey} from './ui.js';
import {makeNames, scheduleEvents, span, when, errorText, finalResult, PHASE} from './format.js';
import {VENUE, leagueMark} from './brand.js';
import * as leagues from './pages/leagues.js';
import * as league from './pages/league.js';
import * as event from './pages/event.js';
import * as team from './pages/team.js';
import * as play from './pages/play.js';
import * as account from './pages/account.js';

const ROUTES = [
  [/^\/$/, leagues.list],
  [/^\/league\/([^/]+)$/, league.home],
  [/^\/league\/([^/]+)\/register$/, league.register],
  [/^\/league\/([^/]+)\/teams$/, league.teams],
  [/^\/league\/([^/]+)\/team$/, team.page],
  [/^\/league\/([^/]+)\/checkin$/, play.checkin],
  [/^\/league\/([^/]+)\/event$/, event.overview],
  [/^\/league\/([^/]+)\/event\/bracket$/, event.bracket],
  [/^\/league\/([^/]+)\/event\/standings$/, event.standings],
  [/^\/league\/([^/]+)\/event\/matches$/, event.matches],
  [/^\/league\/([^/]+)\/match\/(r\d+)$/, play.match],
  [/^\/notices$/, account.notices],
  [/^\/history$/, account.history],
  [/^\/help$/, account.help]
];

const app = document.getElementById('app');
let seq = 0;
let renderedVersion = null;
let dirty = false;
let flash = null;
let me = null;

// A path that is not valid percent-encoding (for example "%E0%A4%A") is no TableRound page: decoding it must not throw.
function decodePath(raw) {
  try { return decodeURIComponent(raw); } catch { return null; }
}

function parse() {
  const decoded = decodePath(location.pathname);
  if (decoded === null) return {path: location.pathname, query: {}, params: [], page: notFound};
  const path = decoded.replace(/\/+$/, '') || '/';
  const query = Object.fromEntries(new URLSearchParams(location.search));
  for (const [pattern, page] of ROUTES) {
    const m = path.match(pattern);
    if (m) return {path, query, params: m.slice(1), page};
  }
  return {path, query, params: [], page: notFound};
}

async function notFound() {
  return {title: 'Page not found', body: h('div.page.narrow', h('h1', 'Page not found'), h('p', 'This TableRound page does not exist.'), h('p', h('a', {href: '/'}, 'Back to leagues')))};
}

// League data shared by the sidebar and the page during one render. Once the field is locked this includes the
// official standings (standings.get), read once: the sidebar's 1st place and the event pages use the same table.
function leagueLoader() {
  const cache = new Map();
  return id => {
    if (!cache.has(id)) {
      cache.set(id, (async () => {
        const ed = await read('editions.get', {edition_id: id});
        let mine = null;
        try { mine = await read('team.get', {edition_id: id}); } catch (error) { if (!['no_team', 'team_required'].includes(error.code)) throw error; }
        const locked = ed.edition.field && ed.edition.field.status === 'locked';
        const standings = locked ? (await read('standings.get', {edition_id: id})).standings : null;
        const names = makeNames(ed, mine);
        Object.assign(names.events, scheduleEvents(ed.edition));
        if (mine) me = {id: mine.team.captain_id, name: names.person(mine.team.captain_id)};
        return {ed: ed.edition, asOf: ed.as_of, team: mine && mine.team, standings, names, version: ed.version};
      })());
    }
    return cache.get(id);
  };
}

// The bound captain, for the account mark in the rail: the newest league where this account has a team.
async function whoAmI() {
  try {
    const all = await read('editions.list', {scope: 'all'});
    for (const ed of [...all.editions].reverse()) {
      try {
        const t = await read('team.get', {edition_id: ed.edition_id});
        return {id: t.team.captain_id, name: makeNames(t).person(t.team.captain_id)};
      } catch (error) { if (!['no_team', 'team_required'].includes(error.code)) return null; }
    }
  } catch { return null; }
  return null;
}

export function navigate(url, {replace = false} = {}) {
  if (replace) history.replaceState(null, '', url); else history.pushState(null, '', url);
  dirty = false;
  return render();
}
export function setFlash(value) { flash = value; }
export function markDirty(value = true) { dirty = value; }

async function render({quiet = false} = {}) {
  const token = ++seq;
  app.setAttribute('aria-busy', 'true');
  const route = parse();
  const ctx = {route, league: leagueLoader(), navigate, refresh: () => render({quiet: true}), flash: setFlash, dirty: markDirty};
  let page;
  try {
    await connect();
    if (!me) me = await whoAmI();
    page = await route.page(ctx, ...route.params);
  } catch (error) {
    page = failure(error, route);
  }
  if (token !== seq) return;
  const shown = flash;
  flash = null;
  const main = h('main.main' + (page.sidebar ? '.with-sidebar' : page.bare ? '.bare' : ''), {id: 'main', tabindex: '-1'},
    shown ? h('div.flash', alertBox(shown.tone || 'ok', shown.title, ...(shown.body || []))) : null, page.body);
  labelTables(main);
  const scroll = window.scrollY;
  const focused = app.contains(document.activeElement) ? focusKey(document.activeElement) : null;
  app.className = page.bare ? 'frame-bare' : page.sidebar ? 'frame-league' + (page.banner ? ' with-banner' : '') : 'frame-plain';
  app.replaceChildren(...[page.bare ? null : rail(page.sidebar), page.sidebar ? sidebar(page.sidebar) : null, main].filter(Boolean));
  document.title = page.title + ' · TableRound';
  const hash = !quiet && location.hash ? decodePath(location.hash.slice(1)) : null;
  const target = hash ? document.getElementById(hash) : null;
  if (target) target.scrollIntoView(); else window.scrollTo(0, quiet ? scroll : 0);
  // The control that had focus is gone with the old page: focus the same control on the new one, or the main region.
  if (focused && !app.contains(document.activeElement)) (findByKey(focused, app) || main).focus({preventScroll: true});
  renderedVersion = currentVersion();
  app.setAttribute('aria-busy', 'false');
}

function failure(error, route) {
  const notFoundCodes = ['unknown_edition', 'unknown_round', 'unknown_match', 'no_match'];
  if (notFoundCodes.includes(error.code)) {
    return {title: 'Not found', body: h('div.page.narrow', h('h1', 'Not found'), h('p', 'This league or match does not exist at Lantern Table.'), h('p', h('a', {href: '/'}, 'Back to leagues')))};
  }
  return {title: 'Unavailable', body: h('div.page.narrow', h('h1', 'TableRound is unavailable'),
    alertBox('error', null, h('p', errorText(error))),
    h('p', h('button.btn.btn-primary', {type: 'button', on: {click: () => render()}}, 'Try again')),
    h('p.muted', 'Page: ' + route.path))};
}

// On a phone each table shows one card per row (style.css); every cell carries its column name for that view, and the
// table keeps its roles for screen readers.
function labelTables(root) {
  for (const table of root.querySelectorAll('table.table')) {
    const heads = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
    table.setAttribute('role', 'table');
    for (const group of table.querySelectorAll('thead, tbody')) group.setAttribute('role', 'rowgroup');
    for (const row of table.querySelectorAll('tr')) row.setAttribute('role', 'row');
    for (const th of table.querySelectorAll('thead th')) th.setAttribute('role', 'columnheader');
    for (const row of table.querySelectorAll('tbody tr')) {
      [...row.children].forEach((cell, i) => {
        cell.setAttribute('role', cell.tagName === 'TH' ? 'rowheader' : 'cell');
        if (heads[i]) cell.dataset.label = heads[i];
      });
    }
  }
}

function railLink(href, iconName, label, active) {
  return h('a.rail-item' + (active ? '.active' : ''), {href, title: label, 'aria-label': label}, icon(iconName));
}

function rail(context) {
  const path = location.pathname;
  return h('nav.rail', {'aria-label': 'TableRound'}, h('div.rail-inner',
    h('a.rail-logo', {href: '/', title: 'TableRound by ' + VENUE.name, 'aria-label': 'TableRound home'}, h('span', {'aria-hidden': 'true'}, VENUE.name)),
    h('div.rail-group',
      railLink('/', 'search', 'Find a league', path === '/'),
      context ? h('a.rail-league.active', {href: '/league/' + context.ed.edition_id, title: context.ed.title, 'aria-label': context.ed.title},
        tile(leagueMark(context.ed.rounds[0].start))) : null),
    h('div.rail-group',
      railLink('/notices', 'bell', 'Notifications', path === '/notices'),
      railLink('/history', 'clock', 'History', path === '/history'),
      railLink('/help', 'help', 'Help and rules', path === '/help')),
    h('div.rail-account', {title: me ? 'Signed in as ' + me.name + ' (captain)' : 'Signed in'},
      h('span.rail-avatar', me ? me.name.slice(0, 1) : '·'), h('span.sr-only', me ? 'Signed in as ' + me.name : 'Signed in'))));
}

function sidebar({ed, team, asOf, standings}) {
  const base = '/league/' + ed.edition_id;
  const path = location.pathname;
  const first = ed.rounds[0].start, last = ed.rounds[ed.rounds.length - 1].start;
  const seated = ed.seats.filter(s => s.status === 'confirmed' || s.status === 'pending_reconfirmation').length;
  const canRegister = ed.phase === 'open' && (!team || ['not_entered', 'withdrawn', 'released', 'waitlist_left', 'waitlist_cancelled', 'waitlist_expired'].includes(team.standing));
  const nav = (href, iconName, label, extra) => h('a.side-link' + (path === href || (href !== base && path.startsWith(href + '/')) ? '.active' : ''), {href}, icon(iconName), h('span', label), extra || null);
  // The same rule and the same table as Past leagues and the Standings tab: rank 1 of standings.get once it is final.
  const result = finalResult(standings);
  return h('aside.sidebar', {'aria-label': 'League'}, h('div.side-inner',
    h('a.side-head', {href: base},
      tile(leagueMark(first), '.side-badge'),
      // A long league name is cut with an ellipsis in the narrow desktop panel; the full name is its tooltip.
      h('span.side-title', h('strong', {title: ed.title}, ed.title), h('span.side-kind', 'League'))),
    canRegister ? h('a.btn.btn-primary.btn-block.side-cta', {href: base + '/register'}, team && team.standing === 'waitlisted' ? 'View my entry' : 'Register Now') :
      team && team.standing !== 'not_entered' ? h('a.btn.btn-outline.btn-block.side-cta', {href: base + '/team'}, 'My team: ' + team.name) : null,
    h('ul.side-meta',
      h('li', icon('calendar', 'icon icon-accent'), span(first, last)),
      h('li', icon('pin', 'icon icon-accent'), h('span', VENUE.name + ', ' + VENUE.street + ', ' + VENUE.city))),
    h('nav.side-nav', {'aria-label': 'League pages'},
      nav(base, 'home', 'Home'),
      nav(base + '/teams', 'people', 'Teams', h('span.side-count', String(seated))),
      ed.phase === 'open' ? nav(base + '/register', 'pair', 'Register') : null,
      nav(base + '/event', 'dice', 'Doubles event'),
      team ? nav(base + '/team', 'shield', 'My team') : null,
      team ? nav(base + '/checkin', 'door', 'Check-in') : null),
    h('div.side-events',
      h('h3.caps', 'Events'),
      h('a.side-event' + (path.startsWith(base + '/event') ? '.active' : ''), {href: base + '/event'},
        h('span', 'Doubles'),
        h('small', result ? (result.first ? '1st place: ' + result.first.name : 'No official results') : PHASE[ed.phase] + ' · ' + span(first, first)))),
    h('p.side-clock', icon('clock', 'icon'), 'Shop time ', h('time', {datetime: asOf}, when(asOf)))));
}

// Same-origin links and GET filter forms navigate inside the page; every URL change (path or query) renders again.
document.addEventListener('click', event => {
  const a = event.target.closest('a[href]');
  if (!a || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || a.target) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || /\.\w+$/.test(url.pathname)) return;
  const samePage = url.pathname + url.search === location.pathname + location.search;
  if (samePage && url.hash) return;
  event.preventDefault();
  if (samePage) return render({quiet: true});
  navigate(url.pathname + url.search + url.hash);
});
document.addEventListener('submit', event => {
  const form = event.target;
  if (event.defaultPrevented || (form.getAttribute('method') || '').toLowerCase() !== 'get') return;
  event.preventDefault();
  const q = new URLSearchParams();
  for (const [k, v] of new FormData(form)) if (String(v).trim()) q.set(k, String(v).trim());
  const s = q.toString();
  navigate(new URL(form.action, location.href).pathname + (s ? '?' + s : ''));
});
window.addEventListener('popstate', () => { dirty = false; render(); });
history.scrollRestoration = 'manual';

// Changes made elsewhere (the desk, other captains, another Agent connection) appear without reloading: the page
// re-reads when the window regains focus and every four seconds while visible, and redraws when Core's version moved.
// While a dialog is open nothing is redrawn; on a page with unsent input the change is announced (showChanged).
async function poll() {
  if (document.hidden || document.querySelector('dialog[open]') || app.getAttribute('aria-busy') === 'true') return;
  try { await read('editions.list', {scope: 'current'}); } catch { return; }
  const v = currentVersion();
  if (!v || !renderedVersion || (v.epoch === renderedVersion.epoch && v.revision === renderedVersion.revision)) return;
  if (dirty) showChanged(); else render({quiet: true});
}

// With unsent input on the page, an outside change is announced instead of redrawn; drafts survive the refresh.
function showChanged() {
  const main = document.getElementById('main');
  if (!main || main.querySelector('.changed-bar')) return;
  main.prepend(h('div.changed-bar', {role: 'status'}, icon('alert', 'icon'),
    h('span', 'TableRound changed since you opened this page (the desk or another captain acted). What you typed is kept when you refresh.'),
    h('button.btn.btn-outline.btn-small', {type: 'button', on: {click: () => { dirty = false; render({quiet: true}); }}}, 'Refresh now')));
}
setInterval(poll, 4000);
window.addEventListener('focus', poll);
onVersion(() => {});

render();
