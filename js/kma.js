// Pure helpers for the Korea Meteorological Administration (KMA) short-term forecast API
// (공공데이터포털 "기상청_단기예보 조회서비스", getVilageFcst). Used by scripts/fetch-weather.mjs
// and by the tests. No network code here.

import { kstParts } from './time.js';
import { addDays } from './schedule.js';

/** Seoul City Hall on the KMA 5 km grid. */
export const SEOUL_GRID = { nx: 60, ny: 127 };

/** Rain chance (%) at or above which "Bring an umbrella" is added. */
export const UMBRELLA_POP = 50;

export function needsUmbrella(pop, threshold = UMBRELLA_POP) {
  return typeof pop === 'number' && pop >= threshold;
}

// Forecasts are issued 8 times a day and published about 10 minutes later.
const BASE_HOURS = [2, 5, 8, 11, 14, 17, 20, 23];
const PUBLISH_DELAY_MIN = 15;

const compact = (date) => date.replaceAll('-', '');

/** Most recent forecast that should already be published: { base_date, base_time }. */
export function latestBase(now = new Date()) {
  const t = kstParts(new Date(now.getTime() - PUBLISH_DELAY_MIN * 60000));
  const hour = [...BASE_HOURS].reverse().find((h) => h <= t.hour);
  if (hour === undefined) return { base_date: compact(addDays(t.date, -1)), base_time: '2300' };
  return { base_date: compact(t.date), base_time: String(hour).padStart(2, '0') + '00' };
}

/**
 * The 02:00 forecast is the only one that still has today's max/min temperatures,
 * so we always fetch it as well (today's, or yesterday's if it's before 02:15).
 */
export function dailyBase(now = new Date()) {
  const t = kstParts(new Date(now.getTime() - PUBLISH_DELAY_MIN * 60000));
  const date = t.hour >= 2 ? t.date : addDays(t.date, -1);
  return { base_date: compact(date), base_time: '0200' };
}

/**
 * Turn the API's item list into per-day summaries:
 * { 'YYYY-MM-DD': { max, min, pop } }  (pop = highest hourly rain chance, %)
 */
export function summarizeItems(items = []) {
  const days = {};
  for (const it of items) {
    const d = String(it.fcstDate);
    const date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
    const v = Number(it.fcstValue);
    if (!Number.isFinite(v)) continue;
    const day = (days[date] ||= {});
    if (it.category === 'TMX') day.max = v;
    else if (it.category === 'TMN') day.min = v;
    else if (it.category === 'POP') day.pop = Math.max(day.pop ?? 0, v);
  }
  return days;
}

/** Field-by-field merge: values in `newer` win, gaps are filled from `older`. */
export function mergeDays(older = {}, newer = {}) {
  const out = structuredClone(older);
  for (const [date, day] of Object.entries(newer)) {
    out[date] = { ...(out[date] || {}) };
    for (const [k, v] of Object.entries(day)) if (v !== undefined) out[date][k] = v;
  }
  return out;
}
