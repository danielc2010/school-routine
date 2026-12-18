import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repeatDates, priorityOf, eventsOn, upcoming, MAX_REPEATS, defaultPriority } from '../js/events.js';

test('the add form starts on Normal, and High for a midterm/final/exam title', () => {
  assert.equal(defaultPriority('test'), 'normal');
  assert.equal(defaultPriority('test', 'Unit 4 quiz'), 'normal');
  assert.equal(defaultPriority('test', 'Math Midterm'), 'high');
  assert.equal(defaultPriority('assignment', 'Final project'), 'high');
  assert.equal(defaultPriority('test', 'Chemistry final exam'), 'high');
  assert.equal(defaultPriority('event', 'Exam review party'), 'normal');
});

test('saved items without a priority: tests and Canvas exams High; others Normal', () => {
  assert.equal(priorityOf({ type: 'test' }), 'high');
  assert.equal(priorityOf({ type: 'assignment' }), 'normal');
  assert.equal(priorityOf({ type: 'assignment', exam: true }), 'high');
  assert.equal(priorityOf({ type: 'test', priority: 'low' }), 'low');
});

test('high priority comes first on the same day', () => {
  const evs = [
    { id: 1, date: '2026-12-21', type: 'event', title: 'Club', priority: 'high' },
    { id: 2, date: '2026-12-21', type: 'test', subject: 'Math', priority: 'normal' },
    { id: 3, date: '2026-12-21', type: 'assignment', title: 'Essay' },
  ];
  assert.deepEqual(eventsOn(evs, '2026-12-21').map((e) => e.id), [1, 2, 3]);
});

test('weekly and every-2-weeks repeats', () => {
  assert.deepEqual(repeatDates('2026-12-21', 'weekly', '2027-01-11'), ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11']);
  assert.deepEqual(repeatDates('2026-12-21', 'biweekly', '2027-01-11'), ['2026-12-21', '2027-01-04']);
});

test('every school day skips days off', () => {
  const weekday = (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
  assert.deepEqual(repeatDates('2026-12-18', 'school', '2026-12-22', weekday), ['2026-12-18', '2026-12-21', '2026-12-22']);
});

test('monthly keeps the day and skips months without it', () => {
  assert.deepEqual(repeatDates('2027-01-31', 'monthly', '2027-05-31'), ['2027-01-31', '2027-03-31', '2027-05-31']);
});

test('no repeat, or a bad until date, gives just the one day; long repeats are capped', () => {
  assert.deepEqual(repeatDates('2026-12-21', 'none', '2027-01-01'), ['2026-12-21']);
  assert.deepEqual(repeatDates('2026-12-21', 'weekly', '2026-12-01'), ['2026-12-21']);
  assert.equal(repeatDates('2026-01-01', 'daily', '2030-01-01').length, MAX_REPEATS);
});

test('Upcoming shows only the next time of a repeating item', () => {
  const series = { id: 's1', repeat: 'weekly', until: '2027-01-11' };
  const evs = ['2026-12-21', '2026-12-28', '2027-01-04'].map((date, i) => ({ id: i, date, type: 'event', title: 'Club', series }));
  assert.deepEqual(upcoming(evs, '2026-12-22', 90).map((e) => e.date), ['2026-12-28']);
});
