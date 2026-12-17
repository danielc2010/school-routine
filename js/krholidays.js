// Korean public holidays (관공서 공휴일), including substitute holidays (대체공휴일) and
// election days. Source: KASI 달력자료 / 월력요항 (astro.kasi.re.kr), checked 2026-12-17.
// 2028 is KASI's preliminary data (the official 월력요항 for 2028 comes out mid-2027).
// Add the next year here when it's announced.

export const KR_HOLIDAY_YEARS = [2026, 2027, 2028];

export const KR_HOLIDAYS = [
  // 2026
  { start: '2026-01-01', name: "New Year's Day" },
  { start: '2026-02-16', end: '2026-02-18', name: 'Seollal' },
  { start: '2026-03-01', name: 'Independence Movement Day' },
  { start: '2026-03-02', name: 'Substitute holiday (Independence Movement Day)' },
  { start: '2026-05-01', name: 'Labor Day' },
  { start: '2026-05-05', name: "Children's Day" },
  { start: '2026-05-24', name: "Buddha's Birthday" },
  { start: '2026-05-25', name: "Substitute holiday (Buddha's Birthday)" },
  { start: '2026-06-03', name: 'Local election day' },
  { start: '2026-06-06', name: 'Memorial Day' },
  { start: '2026-07-17', name: 'Constitution Day' },
  { start: '2026-08-15', name: 'Liberation Day' },
  { start: '2026-08-17', name: 'Substitute holiday (Liberation Day)' },
  { start: '2026-09-24', end: '2026-09-26', name: 'Chuseok' },
  { start: '2026-10-03', name: 'National Foundation Day' },
  { start: '2026-10-05', name: 'Substitute holiday (National Foundation Day)' },
  { start: '2026-10-09', name: 'Hangul Day' },
  { start: '2026-12-25', name: 'Christmas' },
  // 2027
  { start: '2027-01-01', name: "New Year's Day" },
  { start: '2027-02-06', end: '2027-02-08', name: 'Seollal' },
  { start: '2027-02-09', name: 'Substitute holiday (Seollal)' },
  { start: '2027-03-01', name: 'Independence Movement Day' },
  { start: '2027-05-01', name: 'Labor Day' },
  { start: '2027-05-03', name: 'Substitute holiday (Labor Day)' },
  { start: '2027-05-05', name: "Children's Day" },
  { start: '2027-05-13', name: "Buddha's Birthday" },
  { start: '2027-06-06', name: 'Memorial Day' },
  { start: '2027-07-17', name: 'Constitution Day' },
  { start: '2027-07-19', name: 'Substitute holiday (Constitution Day)' },
  { start: '2027-08-15', name: 'Liberation Day' },
  { start: '2027-08-16', name: 'Substitute holiday (Liberation Day)' },
  { start: '2027-09-14', end: '2027-09-16', name: 'Chuseok' },
  { start: '2027-10-03', name: 'National Foundation Day' },
  { start: '2027-10-04', name: 'Substitute holiday (National Foundation Day)' },
  { start: '2027-10-09', name: 'Hangul Day' },
  { start: '2027-10-11', name: 'Substitute holiday (Hangul Day)' },
  { start: '2027-12-25', name: 'Christmas' },
  { start: '2027-12-27', name: 'Substitute holiday (Christmas)' },
  // 2028 (preliminary)
  { start: '2028-01-01', name: "New Year's Day" },
  { start: '2028-01-26', end: '2028-01-28', name: 'Seollal' },
  { start: '2028-03-01', name: 'Independence Movement Day' },
  { start: '2028-04-12', name: 'National Assembly election day' },
  { start: '2028-05-01', name: 'Labor Day' },
  { start: '2028-05-02', name: "Buddha's Birthday" },
  { start: '2028-05-05', name: "Children's Day" },
  { start: '2028-06-06', name: 'Memorial Day' },
  { start: '2028-07-17', name: 'Constitution Day' },
  { start: '2028-08-15', name: 'Liberation Day' },
  { start: '2028-10-02', end: '2028-10-04', name: 'Chuseok' },
  { start: '2028-10-03', name: 'National Foundation Day' },
  { start: '2028-10-05', name: 'Substitute holiday (Chuseok)' },
  { start: '2028-10-09', name: 'Hangul Day' },
  { start: '2028-12-25', name: 'Christmas' },
].map((h) => ({ ...h, public: true }));

/**
 * The public holidays that count as days off for this config.
 * config.koreanHolidays: true to use them (missing = off, so older setups don't change by surprise).
 * config.schoolOpenOn: start dates of public holidays your school doesn't take off.
 */
export function publicHolidays(config) {
  if (!config?.koreanHolidays) return [];
  const open = new Set(config.schoolOpenOn || []);
  return KR_HOLIDAYS.filter((h) => !open.has(h.start));
}
