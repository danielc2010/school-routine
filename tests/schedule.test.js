import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getDayInfo, getBriefing, getClasses, getSupplies, nextSchoolDay,
  weekday, addDays, findHoliday,
} from '../js/schedule.js';

// Calendar reference: 2026-12-14 is a Monday. Only the holidays each test lists count here
// (built-in school breaks and Korean public holidays are tested in their own files).
const base = (extra = {}) => ({
  refDate: '2026-12-14', refType: 'A', holidays: [], koreanHolidays: false, schoolHolidays: false, ...extra,
});
const typeOf = (date, cfg) => getDayInfo(date, cfg).type;

test('calendar sanity: 2026-12-14 is a Monday', () => {
  assert.equal(weekday('2026-12-14'), 1);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29'); // leap year
});

test('alternates A/B on weekdays and skips weekends', () => {
  const cfg = base();
  assert.equal(typeOf('2026-12-14', cfg), 'A'); // Mon (reference)
  assert.equal(typeOf('2026-12-15', cfg), 'B'); // Tue
  assert.equal(typeOf('2026-12-16', cfg), 'A'); // Wed
  assert.equal(typeOf('2026-12-17', cfg), 'B'); // Thu
  assert.equal(typeOf('2026-12-18', cfg), 'A'); // Fri
  assert.deepEqual(getDayInfo('2026-12-19', cfg), { type: 'OFF', reason: 'weekend' }); // Sat
  assert.deepEqual(getDayInfo('2026-12-20', cfg), { type: 'OFF', reason: 'weekend' }); // Sun
  assert.equal(typeOf('2026-12-21', cfg), 'B'); // Mon: continues after the weekend
});

test('reference type B starts with B', () => {
  const cfg = base({ refType: 'B' });
  assert.equal(typeOf('2026-12-14', cfg), 'B');
  assert.equal(typeOf('2026-12-15', cfg), 'A');
});

test('a single holiday is skipped and does not count', () => {
  const cfg = base({ holidays: [{ start: '2026-12-16', name: 'Sports day' }] });
  assert.equal(typeOf('2026-12-15', cfg), 'B');
  const off = getDayInfo('2026-12-16', cfg);
  assert.equal(off.type, 'OFF');
  assert.equal(off.reason, 'holiday');
  assert.equal(off.holiday.name, 'Sports day');
  assert.equal(typeOf('2026-12-17', cfg), 'A'); // would have been B without the holiday
  assert.equal(typeOf('2026-12-18', cfg), 'B');
});

test('a vacation range is skipped as a whole', () => {
  // Winter break Wed 12/23 – Fri 1/1. School resumes Mon 1/4.
  const cfg = base({ holidays: [{ start: '2026-12-23', end: '2027-01-01', name: 'Winter break' }] });
  // 12/14 A, 15 B, 16 A, 17 B, 18 A, 21 B, 22 A, (break), 1/4 B
  assert.equal(typeOf('2026-12-22', cfg), 'A');
  for (const d of ['2026-12-23', '2026-12-25', '2026-12-31', '2027-01-01']) {
    assert.equal(typeOf(d, cfg), 'OFF', d);
  }
  assert.equal(typeOf('2027-01-04', cfg), 'B');
  assert.equal(typeOf('2027-01-05', cfg), 'A');
});

test('range with start and end swapped still works', () => {
  const cfg = base({ holidays: [{ start: '2026-12-17', end: '2026-12-16' }] });
  assert.equal(typeOf('2026-12-16', cfg), 'OFF');
  assert.equal(typeOf('2026-12-17', cfg), 'OFF');
  assert.equal(typeOf('2026-12-18', cfg), 'A');
});

test('reference date on a weekend: the next school day gets the reference type', () => {
  const cfg = base({ refDate: '2026-12-12' }); // Saturday
  assert.equal(typeOf('2026-12-14', cfg), 'A');
  assert.equal(typeOf('2026-12-15', cfg), 'B');
});

test('reference date on a holiday: the next school day gets the reference type', () => {
  const cfg = base({ holidays: [{ start: '2026-12-14' }] });
  assert.equal(typeOf('2026-12-14', cfg), 'OFF');
  assert.equal(typeOf('2026-12-15', cfg), 'A');
  assert.equal(typeOf('2026-12-16', cfg), 'B');
});

test('dates before the reference date count backwards', () => {
  const cfg = base();
  assert.equal(typeOf('2026-12-11', cfg), 'B'); // Fri before
  assert.equal(typeOf('2026-12-10', cfg), 'A'); // Thu
  assert.equal(typeOf('2026-12-07', cfg), 'B'); // Mon of the previous week
});

test('dates before the reference date skip holidays too', () => {
  const cfg = base({ holidays: [{ start: '2026-12-11' }] }); // Fri before is off
  assert.equal(typeOf('2026-12-11', cfg), 'OFF');
  assert.equal(typeOf('2026-12-10', cfg), 'B');
  assert.equal(typeOf('2026-12-09', cfg), 'A');
});

test('matches a simple day-by-day count over a whole school year', () => {
  const holidays = [
    { start: '2026-09-24', end: '2026-09-28' },
    { start: '2026-10-09' },
    { start: '2026-12-21', end: '2027-01-08' },
    { start: '2027-03-01' },
  ];
  const cfg = { refDate: '2026-08-31', refType: 'B', holidays, koreanHolidays: false, schoolHolidays: false };
  let expected = 'B';
  let first = true;
  for (let d = '2026-08-31'; d <= '2027-06-30'; d = addDays(d, 1)) {
    const actual = typeOf(d, cfg);
    const off = [0, 6].includes(weekday(d)) || findHoliday(d, holidays);
    if (off) {
      assert.equal(actual, 'OFF', d);
      continue;
    }
    if (!first) expected = expected === 'A' ? 'B' : 'A';
    first = false;
    assert.equal(actual, expected, d);
  }
});

test('nextSchoolDay skips weekends and holidays', () => {
  const cfg = base({ holidays: [{ start: '2026-12-21', end: '2026-12-22' }] });
  assert.equal(nextSchoolDay('2026-12-17', cfg), '2026-12-18');
  assert.equal(nextSchoolDay('2026-12-18', cfg), '2026-12-23');
});

test('getClasses drops empty periods', () => {
  const cfg = { schedule: { A: ['Math', '', '  ', 'PE'], B: ['English'] } };
  assert.deepEqual(getClasses('A', cfg), ['Math', 'PE']);
  assert.deepEqual(getClasses('B', cfg), ['English']);
  assert.deepEqual(getClasses('OFF', cfg), []);
});

test('getSupplies follows class order and removes duplicates', () => {
  const supplies = { PE: ['PE uniform', 'Water bottle'], Math: ['iPad', 'Binder'], Science: ['iPad', 'binder'] };
  assert.deepEqual(getSupplies(['Math', 'PE', 'Science'], supplies), ['iPad', 'Binder', 'PE uniform', 'Water bottle']);
  assert.deepEqual(getSupplies(['Art'], supplies), []);
});

test('getBriefing puts it all together', () => {
  const cfg = base({
    schedule: { A: ['Math', 'PE'], B: ['English'] },
    supplies: { PE: ['PE uniform'], English: ['Binder'] },
  });
  assert.deepEqual(getBriefing('2026-12-14', cfg), {
    date: '2026-12-14', type: 'A', classes: ['Math', 'PE'], supplies: ['PE uniform'],
  });
  assert.deepEqual(getBriefing('2026-12-19', cfg), {
    date: '2026-12-19', type: 'OFF', reason: 'weekend', classes: [], supplies: [],
  });
});
