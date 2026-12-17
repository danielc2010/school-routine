import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeItems, mergeDays, latestBase, dailyBase, needsUmbrella } from '../js/kma.js';
import { kstParts } from '../js/time.js';

// Helper: a moment given in Korea time.
const kst = (iso) => new Date(`${iso}+09:00`);

test('kstParts converts to Korea time regardless of machine time zone', () => {
  assert.deepEqual(kstParts(new Date('2026-12-17T15:30:00Z')), { date: '2026-12-18', hour: 0, minute: 30 });
  assert.deepEqual(kstParts(kst('2026-12-17T17:05')), { date: '2026-12-17', hour: 17, minute: 5 });
});

test('summarizeItems builds per-day max/min/max-rain-chance', () => {
  const items = [
    { category: 'TMP', fcstDate: '20261217', fcstTime: '0600', fcstValue: '4' },
    { category: 'POP', fcstDate: '20261217', fcstTime: '0600', fcstValue: '20' },
    { category: 'POP', fcstDate: '20261217', fcstTime: '0900', fcstValue: '60' },
    { category: 'POP', fcstDate: '20261217', fcstTime: '1200', fcstValue: '30' },
    { category: 'TMN', fcstDate: '20261217', fcstTime: '0600', fcstValue: '3.0' },
    { category: 'TMX', fcstDate: '20261217', fcstTime: '1500', fcstValue: '5.0' },
    { category: 'POP', fcstDate: '20261218', fcstTime: '0000', fcstValue: '0' },
    { category: 'TMN', fcstDate: '20261218', fcstTime: '0600', fcstValue: '-1.0' },
  ];
  assert.deepEqual(summarizeItems(items), {
    '2026-12-17': { pop: 60, min: 3, max: 5 },
    '2026-12-18': { pop: 0, min: -1 },
  });
});

test('mergeDays prefers newer values but keeps older ones it lacks', () => {
  const older = { '2026-12-17': { max: 5, min: 3, pop: 60 }, '2026-12-18': { max: 3, min: -1, pop: 30 } };
  const newer = { '2026-12-17': { pop: 20 }, '2026-12-18': { max: 2, min: -2, pop: 40 }, '2026-12-19': { pop: 10 } };
  assert.deepEqual(mergeDays(older, newer), {
    '2026-12-17': { max: 5, min: 3, pop: 20 },
    '2026-12-18': { max: 2, min: -2, pop: 40 },
    '2026-12-19': { pop: 10 },
  });
  assert.equal(older['2026-12-17'].pop, 60, 'does not modify the input');
});

test('latestBase picks the newest published forecast', () => {
  assert.deepEqual(latestBase(kst('2026-12-17T05:30')), { base_date: '20261217', base_time: '0500' });
  assert.deepEqual(latestBase(kst('2026-12-17T05:10')), { base_date: '20261217', base_time: '0200' }); // 05:00 not out yet
  assert.deepEqual(latestBase(kst('2026-12-17T17:30')), { base_date: '20261217', base_time: '1700' });
  assert.deepEqual(latestBase(kst('2026-12-17T01:00')), { base_date: '20261216', base_time: '2300' });
  assert.deepEqual(latestBase(kst('2026-12-17T23:59')), { base_date: '20261217', base_time: '2300' });
});

test('dailyBase is today 02:00, or yesterday before it is published', () => {
  assert.deepEqual(dailyBase(kst('2026-12-17T05:30')), { base_date: '20261217', base_time: '0200' });
  assert.deepEqual(dailyBase(kst('2026-12-17T02:05')), { base_date: '20261216', base_time: '0200' });
  assert.deepEqual(dailyBase(kst('2027-01-01T01:00')), { base_date: '20261231', base_time: '0200' });
});

test('umbrella at 50% rain chance or more', () => {
  assert.equal(needsUmbrella(49), false);
  assert.equal(needsUmbrella(50), true);
  assert.equal(needsUmbrella(90), true);
  assert.equal(needsUmbrella(undefined), false);
});
