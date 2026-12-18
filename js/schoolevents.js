// Built-in school dates (Seoul Scholars) shown in the Calendar and on Today for everyone.
// Add new ones to SCHOOL_EVENTS: { id, start, end?, title, priority?, exam? }.

import { toDayNumber, fromDayNumber } from './schedule.js';

export const SCHOOL_EVENTS = [
  { id: 'fall-finals-2026', start: '2027-01-11', end: '2027-01-15', title: 'Fall final exams', priority: 'high', exam: true },
];

/** One calendar item per day, linked as a series so Upcoming shows only the next day. */
export function schoolEvents(list = SCHOOL_EVENTS) {
  const out = [];
  for (const s of list) {
    const end = s.end || s.start;
    const series = s.end ? { id: `school:${s.id}`, repeat: 'daily', until: end } : undefined;
    for (let n = toDayNumber(s.start); n <= toDayNumber(end); n++) {
      out.push({
        id: `school:${s.id}:${n}`,
        source: 'school',
        date: fromDayNumber(n),
        type: s.exam ? 'test' : 'event',
        title: s.title,
        priority: s.priority || 'normal',
        exam: !!s.exam,
        range: { start: s.start, end },
        ...(series ? { series } : {}),
      });
    }
  }
  return out;
}
