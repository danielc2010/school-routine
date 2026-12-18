import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDayInfo, weekday } from '../js/schedule.js';
import { KR_HOLIDAYS, publicHolidays } from '../js/krholidays.js';

const base = {
  refDate: '2026-09-21', // Monday
  refType: 'A',
  schedule: { A: ['Math'], B: ['Art'] },
  supplies: {},
  holidays: [],
};

test('holiday table is well formed', () => {
  for (const h of KR_HOLIDAYS) {
    assert.match(h.start, /^\d{4}-\d{2}-\d{2}$/, h.name);
    if (h.end) assert.ok(h.end > h.start, h.name);
    assert.ok(h.name);
  }
  // Substitute holidays are always weekdays.
  for (const h of KR_HOLIDAYS.filter((x) => x.name.startsWith('Substitute'))) {
    const wd = weekday(h.start);
    assert.ok(wd >= 1 && wd <= 5, `${h.start} ${h.name}`);
  }
});

test('missing setting = on; only false turns them off', () => {
  assert.ok(publicHolidays(base).length > 0);
  assert.equal(getDayInfo('2026-09-24', base).type, 'OFF'); // Chuseok
  const off = { ...base, koreanHolidays: false };
  assert.deepEqual(publicHolidays(off), []);
  assert.equal(getDayInfo('2026-09-24', off).type, 'B'); // counted as a school day (A,B,A,B)
});

test('Chuseok 2026 is skipped when turned on', () => {
  const on = { ...base, koreanHolidays: true };
  // Mon 9/21 A, Tue 9/22 B, Wed 9/23 A, Thu-Sat Chuseok, Mon 9/28 B
  assert.equal(getDayInfo('2026-09-23', on).type, 'A');
  const chuseok = getDayInfo('2026-09-24', on);
  assert.equal(chuseok.type, 'OFF');
  assert.equal(chuseok.holiday.name, 'Chuseok');
  assert.equal(getDayInfo('2026-09-28', on).type, 'B');
  // Substitute holiday Mon 10/5 and Hangul Day Fri 10/9 are off too.
  assert.equal(getDayInfo('2026-10-05', on).type, 'OFF');
  assert.equal(getDayInfo('2026-10-09', on).type, 'OFF');
});

test('a holiday the school does not take counts as a school day', () => {
  const on = { ...base, koreanHolidays: true, schoolOpenOn: ['2026-10-05'] };
  assert.notEqual(getDayInfo('2026-10-05', on).type, 'OFF');
});

test('your own holiday name wins over the public one', () => {
  const on = { ...base, koreanHolidays: true, holidays: [{ start: '2026-09-23', end: '2026-09-30', name: 'Fall break' }] };
  assert.equal(getDayInfo('2026-09-24', on).holiday.name, 'Fall break');
});
