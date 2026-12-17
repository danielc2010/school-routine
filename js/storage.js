// Everything the app remembers lives in this browser's localStorage.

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

export function cacheGet(key, maxAgeMs) {
  const hit = read(`routine.cache.${key}`, null);
  if (!hit) return null;
  if (maxAgeMs !== undefined && Date.now() - hit.at > maxAgeMs) return null;
  return hit.value;
}

export function cacheSet(key, value) {
  write(`routine.cache.${key}`, { at: Date.now(), value });
}
