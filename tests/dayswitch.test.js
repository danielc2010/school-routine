import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDayInfo, setDayChange } from '../js/schedule.js';

// 2026-12-14 (Mon) is A, so: Fri 12-18 A, Mon 12-21 B, Tue 12-22 A, Wed 12-23 B.
const base = (extra = {}) => ({ refDate: '2026-12-14', refType: 'A', holidays: [], ...extra });
const typeOf = (date, cfg) => getDayInfo(date, cfg).type;

test('no switches: normal rotation', () => {
  const cfg = base();
  assert.deepEqual(['2026-12-18', '2026-12-21', '2026-12-22'].map((d) => typeOf(d, cfg)), ['A', 'B', 'A']);
});

test('"this day and after" restarts the rotation from that day', () => {
  const cfg = base({ dayChanges: setDayChange(base(), '2026-12-18', 'B', 'from') });
  assert.deepEqual(['2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22'].map((d) => typeOf(d, cfg)), ['B', 'B', 'A', 'B']);
  assert.equal(getDayInfo('2026-12-18', cfg).changed, 'from');
  assert.equal(getDayInfo('2026-12-21', cfg).changed, 'after');
});

test('"only this day" leaves the days after alone', () => {
  const cfg = base({ dayChanges: setDayChange(base(), '2026-12-18', 'B', 'only') });
  assert.deepEqual(['2026-12-18', '2026-12-21', '2026-12-22'].map((d) => typeOf(d, cfg)), ['B', 'B', 'A']);
  assert.equal(getDayInfo('2026-12-18', cfg).changed, 'only');
});

test('the latest restart wins; undo removes a switch', () => {
  let changes = setDayChange(base(), '2026-12-18', 'B', 'from');
  changes = setDayChange(base({ dayChanges: changes }), '2026-12-22', 'B', 'from');
  const cfg = base({ dayChanges: changes });
  assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-23'].map((d) => typeOf(d, cfg)), ['A', 'B', 'A']);
  const undone = base({ dayChanges: setDayChange(cfg, '2026-12-22', null) });
  assert.deepEqual(['2026-12-22', '2026-12-23'].map((d) => typeOf(d, undone)), ['B', 'A']);
});

test('weekends and holidays stay days off', () => {
  const cfg = base({ dayChanges: [{ date: '2026-12-19', type: 'A', mode: 'only' }] });
  assert.equal(typeOf('2026-12-19', cfg), 'OFF');
});
