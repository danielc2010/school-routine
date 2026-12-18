// App version and update log, shown at the bottom of Preferences.
// Add a new entry at the TOP of CHANGELOG with every release you publish.

export const CHANGELOG = [
  {
    version: '1.3.3 alpha',
    date: '2026-12-18',
    changes: [
      '🔄 Sync button at the bottom of the menu: refreshes Canvas and the weather',
      'Syncs automatically every 20 minutes while the app is open (change it in Preferences → General)',
      'Korean public holidays moved to Preferences → General',
    ],
  },
  {
    version: '1.3.2 alpha',
    date: '2026-12-18',
    changes: [
      'Fall final exams (Jan 11–15) are exam days with no A/B, skipped in the A/B count like a break',
      'Winter break ends Jan 3; school is back Mon Jan 4',
      'New Calendar items start at Normal priority (High by itself for a midterm, final or exam)',
    ],
  },
  {
    version: '1.3.1 alpha',
    date: '2026-12-18',
    changes: [
      'Fall final exams (Jan 11–15, 2027) are in the Calendar as a school date',
      'Winter break (Dec 24, 2026 – Jan 4, 2027) is a day off and skipped in the A/B count',
      'Korean public holidays now count for everyone (turn off in School setup if needed)',
      'Change A/B: switch today, tomorrow or any day in the Calendar to an A-day or B-day — '
        + 'for that day only, or for that day and every day after',
    ],
  },
  {
    version: '1.3 alpha',
    date: '2026-12-18',
    changes: [
      'Calendar: repeat an item (every day, every school day, every week, every 2 weeks, every month) until a date',
      'Calendar: High / Normal / Low priority; tests, quizzes, midterms and finals are High',
      'High-priority items come first and are marked in the Calendar and on Today',
      'Canvas: P&B (participation & behaviour) is no longer shown',
      'Canvas: always uses seoulscholars.instructure.com, so you only paste your token',
      'Dropdowns and text boxes are easier to see',
    ],
  },
  {
    version: '1.2.1 alpha',
    date: '2026-12-18',
    changes: [
      'Canvas works on the website and your phone: just enter your Canvas address and token',
      'Clearer message when your Canvas token has expired',
    ],
  },
  {
    version: '1.2 alpha',
    date: '2026-12-18',
    changes: [
      'Canvas: your assignments and due dates show in the Calendar and on Today',
      'Canvas tests, quizzes and exams (by grade group) can be added to the Calendar as tests',
      'Korean public holidays (incl. substitute holidays) can be skipped in the A/B count',
      'New layout: bottom tab bar on phones, two columns on computers, more fits on one screen',
      'Test week is no longer a beta',
      'About section and this update log',
    ],
  },
  {
    version: '1.1 alpha',
    date: '2026-12-17',
    changes: [
      'Sidebar with Today, Calendar, Study and Preferences',
      'Calendar for tests, assignments and events, with D-day countdowns',
      'Test week mode: Today turns into a study plan for your upcoming tests',
      'Preferences: theme, evening switch time, umbrella threshold, school setup',
      'Weather refreshes every 3 hours and shows when it was updated',
    ],
  },
  {
    version: '1.0 alpha',
    date: '2026-12-17',
    changes: [
      'First published version',
      'A/B day briefing with class order and a packing checklist for each day',
      'Evening preview of tomorrow',
      'Seoul weather from the Korea Meteorological Administration, with an umbrella reminder',
    ],
  },
];

export const APP_VERSION = CHANGELOG[0].version;
