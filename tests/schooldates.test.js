import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDayInfo, nextSchoolDay } from '../js/schedule.js';

const cfg = { refDate: '2026-12-14', refType: 'A', holidays: [] }; // Mon 12/14 = A

test('winter break: Dec 24, 2026 – Jan 3, 2027 is off; school is back Mon Jan 4', () => {
  for (const d of ['2026-12-24', '2026-12-28', '2026-12-31', '2027-01-01']) {
    const info = getDayInfo(d, cfg);
    assert.equal(info.type, 'OFF', d);
    assert.equal(info.holiday.name, 'Winter break', d);
  }
  assert.notEqual(getDayInfo('2026-12-23', cfg).type, 'OFF');
  assert.equal(nextSchoolDay('2026-12-23', cfg), '2027-01-04');
});

test('the A/B count skips the break', () => {
  // Wed 12/23 is B (A,B,A,B,A,B,A,B over 12/14–12/23), so Mon 1/4 is A.
  assert.equal(getDayInfo('2026-12-23', cfg).type, 'B');
  assert.equal(getDayInfo('2027-01-04', cfg).type, 'A');
});

test('Fall finals Jan 11–15, 2027: exam days with no A/B, skipped in the count', () => {
  for (const d of ['2027-01-11', '2027-01-13', '2027-01-15']) {
    const info = getDayInfo(d, cfg);
    assert.equal(info.type, 'OFF', d);
    assert.equal(info.reason, 'exams', d);
    assert.equal(info.holiday.name, 'Fall final exams', d);
  }
  // Mon 1/4 A, 5 B, 6 A, 7 B, 8 A, (finals), Mon 1/18 B
  assert.equal(getDayInfo('2027-01-08', cfg).type, 'A');
  assert.equal(getDayInfo('2027-01-18', cfg).type, 'B');
});

test('your own holiday name still wins', () => {
  const own = { ...cfg, holidays: [{ start: '2026-12-24', name: 'Christmas Eve' }] };
  assert.equal(getDayInfo('2026-12-24', own).holiday.name, 'Christmas Eve');
});
