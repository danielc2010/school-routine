import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDayPlan, slots, parseHM, formatHM, testsAhead, studyWindow } from '../js/studyplan.js';
import { upcoming, eventsOn, eventTitle, dLabel, daysUntil } from '../js/events.js';

// 2026-12-14 is a Monday.
const config = { refDate: '2026-12-14', refType: 'A', holidays: [{ start: '2026-12-16', name: 'Sports day' }] };
const study = {
  weekdayStart: '19:00', weekdayEnd: '22:00', weekendStart: '10:00', weekendEnd: '13:00',
  sessionMin: 50, breakMin: 10, lookaheadDays: 14,
};
const T = (date, subject) => ({ id: `${subject}-${date}`, type: 'test', date, subject });

test('time helpers', () => {
  assert.equal(parseHM('19:05'), 1145);
  assert.equal(parseHM('nope'), null);
  assert.equal(formatHM(1145), '19:05');
  assert.equal(formatHM(540), '09:00');
});

test('slots fit sessions and breaks inside the window', () => {
  // 19:00–22:00, 50+10 -> 19:00, 20:00, 21:00 (21:00–21:50 fits)
  assert.deepEqual(slots(1140, 1320, 50, 10).map((s) => formatHM(s.start)), ['19:00', '20:00', '21:00']);
  // 25+5 in one hour -> 2 sessions
  assert.equal(slots(0, 60, 25, 5).length, 2);
  assert.deepEqual(slots(1140, 1170, 50, 10), []); // window too short
  assert.deepEqual(slots(null, 1320, 50, 10), []);
});

test('school days use the weekday window, weekends and holidays the free-day window', () => {
  assert.deepEqual(studyWindow('2026-12-15', config, study), { school: true, start: 1140, end: 1320 });
  assert.deepEqual(studyWindow('2026-12-16', config, study), { school: false, start: 600, end: 780 }); // holiday
  assert.deepEqual(studyWindow('2026-12-19', config, study), { school: false, start: 600, end: 780 }); // Saturday
});

test('only tests after today and within the look-ahead count', () => {
  const events = [
    T('2026-12-14', 'Art'),          // today: too late to study for
    T('2026-12-15', 'Math'),         // tomorrow
    T('2026-12-28', 'History'),      // 14 days: included
    T('2026-12-29', 'Music'),        // 15 days: not yet
    { id: 'x', type: 'event', date: '2026-12-15', title: 'Field trip' },
  ];
  assert.deepEqual(testsAhead(events, '2026-12-14', 14).map((t) => t.subject), ['Math', 'History']);
});

test('no tests -> no sessions', () => {
  assert.deepEqual(buildDayPlan('2026-12-14', [], config, study).sessions, []);
});

test('the night before a test, it gets the evening when other tests are days away', () => {
  const events = [T('2026-12-15', 'Math'), T('2026-12-18', 'English')];
  const plan = buildDayPlan('2026-12-14', events, config, study);
  assert.deepEqual(plan.sessions.map((s) => s.test.subject), ['Math', 'Math', 'Math']);
  assert.deepEqual(plan.sessions.map((s) => s.time), ['19:00–19:50', '20:00–20:50', '21:00–21:50']);
});

test('two tests on the same next day share the evening', () => {
  const events = [T('2026-12-15', 'Math'), T('2026-12-15', 'English')];
  const plan = buildDayPlan('2026-12-14', events, config, study);
  const subjects = plan.sessions.map((s) => s.test.subject);
  assert.ok(subjects.includes('Math') && subjects.includes('English'), subjects.join(','));
});

test('closer tests get more sessions, but subjects still rotate', () => {
  const events = [T('2026-12-24', 'Science'), T('2026-12-21', 'Korean')];
  const s = { ...study, weekendStart: '09:00', weekendEnd: '18:00' }; // Saturday: 9 sessions
  const plan = buildDayPlan('2026-12-19', events, config, s);
  const count = (subj) => plan.sessions.filter((x) => x.test.subject === subj).length;
  assert.equal(plan.sessions.length, 9);
  assert.ok(count('Korean') > count('Science'), `Korean ${count('Korean')} vs Science ${count('Science')}`);
  assert.ok(count('Science') >= 2);
  assert.equal(plan.sessions[0].test.subject, 'Korean');
});

test('the plan for a date is the same every time', () => {
  const events = [T('2026-12-22', 'Math'), T('2026-12-23', 'English'), T('2026-12-23', 'Science')];
  const a = buildDayPlan('2026-12-19', events, config, study);
  const b = buildDayPlan('2026-12-19', [...events].reverse(), config, study);
  assert.deepEqual(a.sessions.map((s) => s.test.subject), b.sessions.map((s) => s.test.subject));
});

test('event helpers', () => {
  const events = [
    { id: '1', type: 'event', date: '2026-12-20', title: 'Concert' },
    { id: '2', type: 'test', date: '2026-12-20', subject: 'Math' },
    { id: '3', type: 'assignment', date: '2026-12-18', subject: 'English', title: 'Essay due' },
    { id: '4', type: 'test', date: '2027-02-01', subject: 'Science' },
  ];
  assert.deepEqual(eventsOn(events, '2026-12-20').map((e) => e.id), ['2', '1']); // tests first
  assert.deepEqual(upcoming(events, '2026-12-17', 14).map((e) => e.id), ['3', '2', '1']);
  assert.equal(eventTitle(events[1]), 'Math test');
  assert.equal(eventTitle(events[2]), 'Essay due');
  assert.equal(eventTitle({ type: 'test' }), 'Test');
  assert.equal(daysUntil('2026-12-17', '2026-12-20'), 3);
  assert.deepEqual([0, 1, 5, -2].map(dLabel), ['Today', 'Tomorrow', 'D-5', 'D+2']);
});
