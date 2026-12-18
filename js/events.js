// Calendar events (tests, assignments, other events). Pure helpers: no DOM, no storage.
//
// Event shape: { id, date: 'YYYY-MM-DD', type: 'test'|'assignment'|'event', subject?, title?,
//   priority?: 'high'|'normal'|'low', series?: { id, repeat, until } }

import { toDayNumber, fromDayNumber } from './schedule.js';

export const EVENT_TYPES = {
  test: { label: 'Test', icon: '📝' },
  assignment: { label: 'Assignment', icon: '📄' },
  event: { label: 'Event', icon: '📌' },
};

const TYPE_ORDER = { test: 0, assignment: 1, event: 2 };

// ---------- Priority ----------

export const PRIORITIES = {
  high: { label: 'High', rank: 0 },
  normal: { label: 'Normal', rank: 1 },
  low: { label: 'Low', rank: 2 },
};

/** Midterms, finals and exams: suggested as High when you add them. */
export const MAJOR_EXAM_RE = /\b(finals?|mid-?terms?|exams?|examinations?)\b/i;

/** Priority the add form starts on: Normal, or High when the title names a midterm/final/exam. */
export const defaultPriority = (type, title = '') =>
  (type !== 'event' && MAJOR_EXAM_RE.test(title) ? 'high' : 'normal');

/** Saved priority; items saved without one (older tests, Canvas exams) count as High. */
export function priorityOf(e) {
  if (PRIORITIES[e.priority]) return e.priority;
  return e.exam || e.type === 'test' ? 'high' : 'normal';
}

// ---------- Repeat ----------

export const REPEATS = {
  none: 'Does not repeat',
  daily: 'Every day',
  school: 'Every school day',
  weekly: 'Every week',
  biweekly: 'Every 2 weeks',
  monthly: 'Every month',
};
export const MAX_REPEATS = 120;

/**
 * Dates for a repeating item: from `start` to `until` (inclusive), at most MAX_REPEATS.
 * isSchoolDay(date) is used by 'school'. Monthly keeps the day of the month (skips months
 * that don't have it, e.g. the 31st).
 */
export function repeatDates(start, repeat, until, isSchoolDay = () => true) {
  if (!REPEATS[repeat] || repeat === 'none' || !until || until < start) return [start];
  const out = [];
  if (repeat === 'monthly') {
    const [y, m, d] = start.split('-').map(Number);
    for (let i = 0; out.length < MAX_REPEATS; i++) {
      const dt = new Date(Date.UTC(y, m - 1 + i, d));
      if (dt.getUTCDate() !== d) continue; // no such day this month
      const s = dt.toISOString().slice(0, 10);
      if (s > until) break;
      out.push(s);
    }
    return out;
  }
  const step = { daily: 1, school: 1, weekly: 7, biweekly: 14 }[repeat];
  const end = toDayNumber(until);
  for (let n = toDayNumber(start); n <= end && out.length < MAX_REPEATS; n += step) {
    const s = fromDayNumber(n);
    if (repeat !== 'school' || isSchoolDay(s)) out.push(s);
  }
  return out.length ? out : [start];
}

export function daysUntil(from, to) {
  return toDayNumber(to) - toDayNumber(from);
}

/** 'Today', 'Tomorrow', 'D-5', or 'D+2' for past dates. */
export function dLabel(days) {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return days > 0 ? `D-${days}` : `D+${-days}`;
}

/** Display title: the title typed in, else "Math test", else "Test". */
export function eventTitle(e) {
  if (e.title?.trim()) return e.title.trim();
  const label = EVENT_TYPES[e.type]?.label || 'Event';
  return e.subject?.trim() ? `${e.subject.trim()} ${label.toLowerCase()}` : label;
}

function byDateThenType(a, b) {
  return a.date.localeCompare(b.date)
    || PRIORITIES[priorityOf(a)].rank - PRIORITIES[priorityOf(b)].rank
    || (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9)
    || eventTitle(a).localeCompare(eventTitle(b));
}

export function eventsOn(events, date) {
  return events.filter((e) => e.date === date).sort(byDateThenType);
}

/** Events from `from` (inclusive) up to `days` days later, sorted. A repeating item shows
 *  only its next time. */
export function upcoming(events, from, days) {
  const seen = new Set();
  return events
    .filter((e) => {
      const d = daysUntil(from, e.date);
      return d >= 0 && d <= days;
    })
    .sort(byDateThenType)
    .filter((e) => {
      if (!e.series) return true;
      if (seen.has(e.series.id)) return false;
      seen.add(e.series.id);
      return true;
    });
}

export function newEventId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
