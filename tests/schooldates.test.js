import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDayInfo, nextSchoolDay } from '../js/schedule.js';

const cfg = { refDate: '2026-12-14', refType: 'A', holidays: [] }; // Mon 12/14 = A

test('winter break: Dec 24, 2026 – Jan 4, 2027 is off', () => {
  for (const d of ['2026-12-24', '2026-12-28', '2026-12-31', '2027-01-04']) {
    const info = getDayInfo(d, cfg);
    assert.equal(info.type, 'OFF', d);
    assert.equal(info.holiday.name, 'Winter break', d);
  }
  assert.notEqual(getDayInfo('2026-12-23', cfg).type, 'OFF');
  assert.equal(nextSchoolDay('2026-12-23', cfg), '2027-01-05');
});

test('the A/B count skips the break', () => {
  // Wed 12/23 is B (A,B,A,B,A,B,A,B over 12/14–12/23), so Tue 1/5 is A.
  assert.equal(getDayInfo('2026-12-23', cfg).type, 'B');
  assert.equal(getDayInfo('2027-01-05', cfg).type, 'A');
});

test('your own holiday name still wins', () => {
  const own = { ...cfg, holidays: [{ start: '2026-12-24', name: 'Christmas Eve' }] };
  assert.equal(getDayInfo('2026-12-24', own).holiday.name, 'Christmas Eve');
});
