// Test-week study planner (BETA). Pure functions: no DOM, no storage, no clock.
//
// Each day has a study window (one for school days, one for days off). The window is cut
// into sessions (e.g. 50 min study + 10 min break). Every session goes to one upcoming test:
//   priority = 1 / days-until-test, x3 the day before the test,
//   halved each time that test already got a session today (so subjects rotate).
// The plan for a date depends only on that date and the inputs, so it doesn't shuffle
// while you're looking at it.

import { isSchoolDay } from './schedule.js';
import { daysUntil, eventTitle } from './events.js';

export const DEFAULT_STUDY = {
  weekdayStart: '19:00',
  weekdayEnd: '22:00',
  weekendStart: '10:00',
  weekendEnd: '18:00',
  sessionMin: 50,
  breakMin: 10,
  lookaheadDays: 14,
};

export function parseHM(hm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm || '');
  return m ? +m[1] * 60 + +m[2] : null;
}

export function formatHM(min) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** Study window for a date: school days use the weekday window, days off the weekend one. */
export function studyWindow(date, config, study = DEFAULT_STUDY) {
  const school = isSchoolDay(date, config);
  const start = parseHM(school ? study.weekdayStart : study.weekendStart);
  const end = parseHM(school ? study.weekdayEnd : study.weekendEnd);
  return { school, start, end };
}

/** Cut a window into [start, end) sessions. A session must fit completely. */
export function slots(start, end, sessionMin, breakMin) {
  const out = [];
  if (start === null || end === null || !(sessionMin > 0)) return out;
  for (let t = start; t + sessionMin <= end; t += sessionMin + Math.max(0, breakMin)) {
    out.push({ start: t, end: t + sessionMin });
  }
  return out;
}

/** Tests after `date` and within the look-ahead, closest first. */
export function testsAhead(events, date, lookaheadDays = DEFAULT_STUDY.lookaheadDays) {
  return events
    .filter((e) => e.type === 'test')
    .map((e) => ({ ...e, daysUntil: daysUntil(date, e.date) }))
    .filter((e) => e.daysUntil >= 1 && e.daysUntil <= lookaheadDays)
    .sort((a, b) => a.daysUntil - b.daysUntil || eventTitle(a).localeCompare(eventTitle(b)));
}

/**
 * Plan one day.
 * Returns { date, school, window: {start, end}, tests, sessions: [{ id, start, end, time, test }] }
 */
export function buildDayPlan(date, events, config, study = DEFAULT_STUDY) {
  const s = { ...DEFAULT_STUDY, ...study };
  const win = studyWindow(date, config, s);
  const tests = testsAhead(events, date, s.lookaheadDays);
  const plan = { date, school: win.school, window: { start: win.start, end: win.end }, tests, sessions: [] };
  if (!tests.length) return plan;

  const priority = new Map(tests.map((t) => [t, (1 / t.daysUntil) * (t.daysUntil === 1 ? 3 : 1)]));
  for (const slot of slots(win.start, win.end, s.sessionMin, s.breakMin)) {
    let best = tests[0];
    for (const t of tests) if (priority.get(t) > priority.get(best)) best = t; // ties: closest test
    priority.set(best, priority.get(best) / 2);
    plan.sessions.push({
      id: `study:${formatHM(slot.start)}`,
      start: slot.start,
      end: slot.end,
      time: `${formatHM(slot.start)}–${formatHM(slot.end)}`,
      test: best,
    });
  }
  return plan;
}

/** Subject label for a session: "Math", or the test's title if no subject. */
export function sessionLabel(session) {
  return session.test.subject?.trim() || eventTitle(session.test);
}
