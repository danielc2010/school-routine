// App shell: fixed sidebar + one main panel. The sidebar switches the panel by URL hash
// (#today, #calendar, #study, #prefs) so the back button and reloads keep your place.

import { loadConfig, saveConfig, loadPrefs, loadEvents } from './storage.js';
import { h, applyTheme, toast } from './dom.js';
import { renderSetup } from './views/setup.js';
import { renderBriefing } from './views/briefing.js';
import { renderStudyDashboard } from './views/studydash.js';
import { renderCalendar } from './views/calendar.js';
import { renderStudy } from './views/study.js';
import { renderPrefs } from './views/prefs.js';
import { kstParts } from './time.js';
import { canvasEvents, syncCanvas, loadSettings } from './canvas.js';

const root = document.getElementById('app');

// Local testing only: ?demo=student | testweek | reset loads a demo profile (see dev/demo.js).
// Never runs on the real website, and dev/ isn't published there.
const IS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const demoKind = new URLSearchParams(location.search).get('demo');
let demoMessage = null;
if (IS_LOCAL && demoKind) {
  const { loadDemo } = await import('../dev/demo.js');
  demoMessage = loadDemo(demoKind);
  history.replaceState(null, '', `${location.pathname}#today`);
}

const NAV = [
  { id: 'today', icon: '🏠', label: 'Today' },
  { id: 'calendar', icon: '📅', label: 'Calendar' },
  { id: 'study', icon: '📚', label: 'Study' },
  { id: 'prefs', icon: '⚙️', label: 'Preferences' },
];

let shownFor = ''; // what the Today panel was drawn for (date + morning/evening + mode)

function currentRoute() {
  const id = location.hash.slice(1);
  return NAV.some((n) => n.id === id) ? id : 'today';
}

export function navigate(id) {
  if (location.hash === `#${id}`) render();
  else location.hash = id;
}

function todayStamp(prefs) {
  const t = kstParts();
  return `${t.date}-${t.hour >= prefs.eveningHour ? 'pm' : 'am'}-${prefs.mode}`;
}

function sidebar(route, prefs) {
  return h('nav', { class: 'sidebar', 'aria-label': 'Main' },
    h('div', { class: 'brand', 'aria-hidden': 'true' }, h('img', { src: 'icon.svg', alt: '' })),
    h('ul', {},
      NAV.map((n) =>
        h('li', {},
          h('a', {
            href: `#${n.id}`,
            class: `nav-item ${route === n.id ? 'active' : ''}`,
            'aria-current': route === n.id ? 'page' : undefined,
          },
          h('span', { class: 'nav-icon', 'aria-hidden': 'true' }, n.icon),
          h('span', { class: 'nav-label' }, n.label),
          n.id === 'study' && prefs.mode === 'testweek' && h('span', { class: 'nav-dot', title: 'Test week mode is on' }))))),
    syncButton());
}

// ---------- Sync: Canvas + weather, by hand (sidebar button) or every few minutes ----------

let lastSync = 0;      // ms; when the last sync finished
let syncing = false;

const hm = (ms) => {
  const t = kstParts(new Date(ms));
  return `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
};

function syncButton() {
  return h('button', {
    type: 'button', class: `nav-item sync-btn${syncing ? ' spinning' : ''}`,
    title: lastSync ? `Last synced ${hm(lastSync)}` : 'Sync Canvas and weather',
    'aria-label': 'Sync now',
    disabled: syncing,
    onclick: () => syncNow({ manual: true }),
  },
  h('span', { class: 'nav-icon', 'aria-hidden': 'true' }, '🔄'),
  h('span', { class: 'nav-label' }, syncing ? 'Syncing…' : 'Sync'),
  h('span', { class: 'nav-sub' }, lastSync ? hm(lastSync) : ''));
}

const typing = () => document.activeElement?.matches?.('input, select, textarea');

/** Sync Canvas (if connected) and redraw so the weather reloads too. */
async function syncNow({ manual = false } = {}) {
  if (syncing || !loadConfig()) return;
  syncing = true;
  if (manual) render();
  let error = null;
  if (loadSettings()?.token) {
    try { await syncCanvas(); } catch (e) { error = e; }
  }
  syncing = false;
  lastSync = Date.now();
  // A background sync never wipes a half-filled form; a tap always redraws.
  if (manual || (!typing() && currentRoute() !== 'prefs')) render();
  if (manual) toast(error ? `Canvas: ${error.message}` : 'Synced ✓');
}

/** Every minute: sync when the interval from Preferences has passed (0 = off). */
function syncIfDue() {
  const minutes = loadPrefs().syncMinutes;
  if (minutes > 0 && document.visibilityState === 'visible' && Date.now() - lastSync >= minutes * 60 * 1000) syncNow();
}

function render() {
  const config = loadConfig();
  const prefs = loadPrefs();
  applyTheme(prefs.theme);

  // First run: just the setup form, full screen.
  if (!config) {
    root.className = 'app setup-only';
    renderSetup(root, null, {
      onSave: (c) => { saveConfig(c); location.hash = 'today'; render(); },
    });
    return;
  }

  const route = currentRoute();
  const panel = h('main', { class: 'panel', id: 'panel', tabindex: '-1' });
  root.className = 'app shell';
  root.replaceChildren(sidebar(route, prefs), panel);

  const events = loadEvents();
  // canvas: Canvas work not handed in yet, shaped like events (read-only; never saved with your events).
  const ctx = { config, prefs, events, canvas: canvasEvents(events), navigate, refresh: render };
  if (route === 'today') {
    shownFor = todayStamp(prefs);
    if (prefs.mode === 'testweek') renderStudyDashboard(panel, ctx);
    else renderBriefing(panel, ctx);
  } else if (route === 'calendar') renderCalendar(panel, ctx);
  else if (route === 'study') renderStudy(panel, ctx);
  else if (route === 'prefs') renderPrefs(panel, ctx);
}

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
render();
if (demoMessage) toast(demoMessage);

// Phones keep tabs alive for days. When the app comes back on a new day (or it turned
// evening), redraw the Today panel so it never shows a stale briefing.
function refreshIfStale() {
  if (currentRoute() === 'today' && loadConfig() && shownFor !== todayStamp(loadPrefs())) render();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { refreshIfStale(); syncIfDue(); }
});

// Sync when the app opens, then every N minutes (Preferences → General; 20 by default).
syncNow();
setInterval(() => { refreshIfStale(); syncIfDue(); }, 60 * 1000);
