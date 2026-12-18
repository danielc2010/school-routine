// Pure date / A-B day logic. No DOM, no storage: runs in the browser and in Node tests.
//
// Dates are 'YYYY-MM-DD' strings. Internally each date becomes a "day number"
// (days since 1970-01-01, UTC) so there are no time zone or DST surprises.

import { publicHolidays } from './krholidays.js';
import { SCHOOL_HOLIDAYS } from './schooldates.js';

const MS_PER_DAY = 86400000;
const MAX_SPAN_DAYS = 3660; // safety limit (~10 years) for day-by-day loops

export function toDayNumber(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
  if (!m) throw new Error(`Invalid date: ${dateStr}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / MS_PER_DAY;
}

export function fromDayNumber(n) {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

export function addDays(dateStr, days) {
  return fromDayNumber(toDayNumber(dateStr) + days);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekday(dateStr) {
  return new Date(toDayNumber(dateStr) * MS_PER_DAY).getUTCDay();
}

export function isWeekend(dateStr) {
  const d = weekday(dateStr);
  return d === 0 || d === 6;
}

/** Returns the holiday entry covering dateStr, or null. Entries: { start, end?, name? } */
export function findHoliday(dateStr, holidays = []) {
  const n = toDayNumber(dateStr);
  for (const h of holidays) {
    if (!h || !h.start) continue;
    const start = toDayNumber(h.start);
    const end = h.end ? toDayNumber(h.end) : start;
    if (n >= Math.min(start, end) && n <= Math.max(start, end)) return h;
  }
  return null;
}

/** Your own holidays first (their names win), then school breaks, then Korean public holidays
 *  if turned on. Cached per config. */
const holidayCache = new WeakMap();
export function allHolidays(config) {
  let list = holidayCache.get(config);
  if (!list) {
    // config.schoolHolidays === false leaves out the built-in breaks (used by tests).
    const school = config.schoolHolidays === false ? [] : SCHOOL_HOLIDAYS;
    list = [...(config.holidays || []), ...school, ...publicHolidays(config)];
    holidayCache.set(config, list);
  }
  return list;
}

export function isSchoolDay(dateStr, config) {
  return !isWeekend(dateStr) && !findHoliday(dateStr, allHolidays(config));
}

/** First school day on or after dateStr (or null if none within the safety limit). */
export function nextSchoolDayOnOrAfter(dateStr, config) {
  let d = dateStr;
  for (let i = 0; i < MAX_SPAN_DAYS; i++) {
    if (isSchoolDay(d, config)) return d;
    d = addDays(d, 1);
  }
  return null;
}

/** First school day strictly after dateStr. */
export function nextSchoolDay(dateStr, config) {
  return nextSchoolDayOnOrAfter(addDays(dateStr, 1), config);
}

function other(type) {
  return type === 'A' ? 'B' : 'A';
}

/**
 * Work out what kind of day dateStr is.
 *
 * config: { refDate, refType: 'A'|'B', holidays: [{start, end?, name?}] }
 *
 * The anchor is the first school day on or after refDate; it gets refType.
 * Every school day after it alternates A, B, A, B... Weekends and holidays are
 * skipped and do not count. Dates before the anchor are counted backwards the same way.
 *
 * Returns { type: 'A'|'B' } for a school day, or
 *         { type: 'OFF', reason: 'weekend'|'holiday'|'exams', holiday? } for a day with no
 *         A/B classes ('exams' = exam days, e.g. finals).
 */
export function getDayInfo(dateStr, config) {
  if (isWeekend(dateStr)) return { type: 'OFF', reason: 'weekend' };
  const holiday = findHoliday(dateStr, allHolidays(config));
  if (holiday) return { type: 'OFF', reason: holiday.exams ? 'exams' : 'holiday', holiday };

  // Day switches (config.dayChanges): "only" changes just that day; "from" restarts the
  // A/B rotation on that day, so every later day follows it.
  const changes = config.dayChanges || [];
  const only = changes.find((c) => c.mode === 'only' && c.date === dateStr);
  if (only) return { type: only.type, changed: 'only' };
  const restart = changes
    .filter((c) => c.mode !== 'only' && c.date <= dateStr && isSchoolDay(c.date, config))
    .sort((x, y) => y.date.localeCompare(x.date))[0];

  const anchor = restart ? restart.date : nextSchoolDayOnOrAfter(config.refDate, config);
  const anchorType = restart ? restart.type : config.refType;
  if (!anchor) throw new Error('No school day found after the reference date');

  const target = toDayNumber(dateStr);
  const a = toDayNumber(anchor);
  if (Math.abs(target - a) > MAX_SPAN_DAYS) throw new Error('Date is too far from the reference date');

  // Count school days strictly between anchor and target, plus the target itself.
  let steps = 0;
  const dir = target >= a ? 1 : -1;
  for (let n = a + dir; dir > 0 ? n <= target : n >= target; n += dir) {
    if (isSchoolDay(fromDayNumber(n), config)) steps++;
  }
  const type = steps % 2 === 0 ? anchorType : other(anchorType);
  return restart ? { type, changed: restart.date === dateStr ? 'from' : 'after' } : { type };
}

/**
 * Switch dateStr to A or B. mode 'only' = just that day; 'from' = that day and every day after.
 * Returns a new dayChanges list (any earlier switch on that same day is replaced).
 * Pass type null to remove the switch on that day.
 */
export function setDayChange(config, dateStr, type, mode = 'from') {
  const rest = (config.dayChanges || []).filter((c) => c.date !== dateStr);
  return type ? [...rest, { date: dateStr, type, mode }].sort((a, b) => a.date.localeCompare(b.date)) : rest;
}

/** Class list for 'A' or 'B' (empty periods removed). */
export function getClasses(type, config) {
  if (type !== 'A' && type !== 'B') return [];
  return (config.schedule?.[type] || []).map((s) => (s || '').trim()).filter(Boolean);
}

/** Supplies needed for a list of classes, de-duplicated (case-insensitive), in class order. */
export function getSupplies(classes, supplies = {}) {
  const seen = new Set();
  const out = [];
  for (const subject of classes) {
    for (const item of supplies[subject] || []) {
      const name = (item || '').trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) {
        seen.add(key);
        out.push(name);
      }
    }
  }
  return out;
}

/** Everything the briefing screen needs for one date. */
export function getBriefing(dateStr, config) {
  const info = getDayInfo(dateStr, config);
  const classes = getClasses(info.type, config);
  return { date: dateStr, ...info, classes, supplies: getSupplies(classes, config.supplies) };
}
