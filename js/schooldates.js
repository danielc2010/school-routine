// School dates (Seoul Scholars) with no A/B classes, skipped in the A/B count.
// Add new ones here: { start, end?, name, exams? }. exams: true = exam days (school, but no
// A/B timetable) instead of a break. Pure data, no imports.

export const SCHOOL_HOLIDAYS = [
  { start: '2026-12-24', end: '2027-01-03', name: 'Winter break' }, // back to school Mon Jan 4
  { start: '2027-01-11', end: '2027-01-15', name: 'Fall final exams', exams: true },
];
