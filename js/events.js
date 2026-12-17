// Calendar events (tests, assignments, other events). Pure helpers: no DOM, no storage.
//
// Event shape: { id, date: 'YYYY-MM-DD', type: 'test'|'assignment'|'event', subject?, title? }

import { toDayNumber } from './schedule.js';

export const EVENT_TYPES = {
  test: { label: 'Test', icon: '📝' },
  assignment: { label: 'Assignment', icon: '📄' },
  event: { label: 'Event', icon: '📌' },
};

const TYPE_ORDER = { test: 0, assignment: 1, event: 2 };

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
    || (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9)
    || eventTitle(a).localeCompare(eventTitle(b));
}

export function eventsOn(events, date) {
  return events.filter((e) => e.date === date).sort(byDateThenType);
}

/** Events from `from` (inclusive) up to `days` days later, sorted. */
export function upcoming(events, from, days) {
  return events
    .filter((e) => {
      const d = daysUntil(from, e.date);
      return d >= 0 && d <= days;
    })
    .sort(byDateThenType);
}

export function newEventId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
