// School dates (Seoul Scholars) with no A/B classes, skipped in the A/B count.
// Add new ones here: { start, end?, name, exams? }. exams: true = exam days (school, but no
// A/B timetable) instead of a break. Pure data, no imports.

export const SCHOOL_HOLIDAYS = [
  { start: '2026-12-24', end: '2027-01-04', name: 'Winter break' },
  { start: '2027-01-11', end: '2027-01-15', name: 'Fall final exams', exams: true },
];
