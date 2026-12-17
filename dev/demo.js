// Demo profiles for trying the app on localhost. NOT part of the website:
// the deploy workflow only publishes index.html, css/, js/, data/ and the icon,
// and js/app.js only loads this file when the page is served from localhost.
//
//   http://localhost:8080/?demo=student   school data + calendar, Normal mode
//   http://localhost:8080/?demo=testweek  same data, Test week mode on
//   http://localhost:8080/?demo=reset     erase everything (back to first-run setup)
//
// Test dates are placed relative to today, so the demo always has something coming up.

import { addDays } from '../js/schedule.js';
import { kstParts } from '../js/time.js';

const CONFIG = {
  refDate: '2026-08-31', // first day of the semester
  refType: 'A',
  schedule: {
    A: ['Math', 'English', 'PE', 'Korean', '', 'Science', 'Homeroom'],
    B: ['History', 'Science', 'Art', 'Math', 'Music', 'English'],
  },
  supplies: {
    Math: ['iPad', 'Graph notebook'],
    English: ['Binder', 'Novel'],
    PE: ['PE uniform', 'Water bottle'],
    Science: ['iPad', 'Lab goggles'],
    Art: ['Sketchbook', 'Colored pencils'],
    Music: ['Recorder'],
    History: ['Binder'],
  },
  holidays: [
    { start: '2026-09-24', end: '2026-09-26', name: 'Chuseok' },
    { start: '2026-10-03', name: 'National Foundation Day' },
    { start: '2026-10-09', name: 'Hangul Day' },
    { start: '2026-12-25', end: '2027-01-03', name: 'Winter break' },
    { start: '2027-03-01', name: 'Independence Movement Day' },
  ],
};

function events(today) {
  const d = (n) => addDays(today, n);
  return [
    { id: 'demo1', date: d(1), type: 'assignment', subject: 'English', title: 'Essay draft due' },
    { id: 'demo2', date: d(3), type: 'test', subject: 'Math' },
    { id: 'demo3', date: d(4), type: 'test', subject: 'Science' },
    { id: 'demo4', date: d(5), type: 'test', subject: 'English' },
    { id: 'demo5', date: d(6), type: 'event', title: 'Class field trip' },
    { id: 'demo6', date: d(10), type: 'test', subject: 'History' },
    { id: 'demo7', date: d(20), type: 'assignment', subject: 'Art', title: 'Portfolio due' },
  ];
}

export function loadDemo(kind) {
  // Demos keep your Canvas connection (routine.canvas*); "reset" erases everything.
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith('routine.') && (kind === 'reset' || !k.startsWith('routine.canvas'))) localStorage.removeItem(k);
  }
  if (kind === 'reset') return 'Demo: all data erased';

  const today = kstParts().date;
  localStorage.setItem('routine.config.v1', JSON.stringify(CONFIG));
  localStorage.setItem('routine.events.v1', JSON.stringify(events(today)));
  localStorage.setItem('routine.prefs.v1', JSON.stringify({ mode: kind === 'testweek' ? 'testweek' : 'normal' }));
  return kind === 'testweek' ? 'Demo loaded: Test week mode' : 'Demo loaded: student profile';
}
