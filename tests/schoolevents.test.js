import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schoolEvents } from '../js/schoolevents.js';
import { upcoming, priorityOf } from '../js/events.js';

test('Fall final exams cover Jan 11–15, 2027 as high-priority tests', () => {
  const finals = schoolEvents().filter((e) => e.title === 'Fall final exams');
  assert.deepEqual(finals.map((e) => e.date), ['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15']);
  for (const e of finals) {
    assert.equal(e.type, 'test');
    assert.equal(priorityOf(e), 'high');
  }
});

test('Upcoming lists the finals once, on the next exam day', () => {
  assert.deepEqual(upcoming(schoolEvents(), '2027-01-13', 30).map((e) => e.date), ['2027-01-13']);
});
