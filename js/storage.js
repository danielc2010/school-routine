// Everything the app remembers lives in this browser's localStorage.

import { DEFAULT_STUDY } from './studyplan.js';

const CONFIG_KEY = 'routine.config.v1';
const CHECKS_KEY = 'routine.checks.v1';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

/**
 * Config shape:
 * {
 *   refDate: 'YYYY-MM-DD', refType: 'A'|'B',
 *   schedule: { A: ['Math', ...], B: [...] },
 *   supplies: { 'PE': ['PE uniform'], ... },
 *   holidays: [{ start: 'YYYY-MM-DD', end?: 'YYYY-MM-DD', name?: '...' }]
 * }
 */
export function loadConfig() {
  return read(CONFIG_KEY, null);
}

export function saveConfig(config) {
  write(CONFIG_KEY, config);
}

// Checklist ticks are stored per date, so they only last for that day.
// { 'YYYY-MM-DD': { 'PE uniform': true } }

export function loadChecks(date) {
  return read(CHECKS_KEY, {})[date] || {};
}

export function setCheck(date, item, checked) {
  const all = read(CHECKS_KEY, {});
  const day = all[date] || {};
  if (checked) day[item] = true;
  else delete day[item];
  all[date] = day;
  write(CHECKS_KEY, all);
}

/** Drop ticks for days before `today`. */
export function pruneChecks(today) {
  const all = read(CHECKS_KEY, {});
  for (const date of Object.keys(all)) if (date < today) delete all[date];
  write(CHECKS_KEY, all);
}

// ---------- Preferences ----------

const PREFS_KEY = 'routine.prefs.v1';

export const DEFAULT_PREFS = {
  theme: 'auto',      // 'auto' | 'light' | 'dark'
  eveningHour: 17,    // from this hour the Today screen leads with tomorrow
  umbrellaPop: 50,    // rain chance (%) that adds "Bring an umbrella"
  mode: 'normal',     // 'normal' | 'testweek'
  syncMinutes: 20,    // sync Canvas + weather every N minutes while the app is open (0 = off)
  study: { ...DEFAULT_STUDY },
};

export function loadPrefs() {
  const saved = read(PREFS_KEY, {});
  return { ...DEFAULT_PREFS, ...saved, study: { ...DEFAULT_STUDY, ...(saved.study || {}) } };
}

/** Merge `changes` into the saved preferences and return the result. */
export function updatePrefs(changes) {
  const next = { ...loadPrefs(), ...changes };
  write(PREFS_KEY, next);
  return next;
}

// ---------- Calendar events ----------

const EVENTS_KEY = 'routine.events.v1';

export function loadEvents() {
  return read(EVENTS_KEY, []);
}

export function saveEvents(events) {
  write(EVENTS_KEY, events);
}

// ---------- Cache ----------

export function cacheGet(key, maxAgeMs) {
  const hit = read(`routine.cache.${key}`, null);
  if (!hit) return null;
  if (maxAgeMs !== undefined && Date.now() - hit.at > maxAgeMs) return null;
  return hit.value;
}

export function cacheSet(key, value) {
  write(`routine.cache.${key}`, { at: Date.now(), value });
}
