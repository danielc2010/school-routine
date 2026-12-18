// Preferences panel: General settings (saved instantly) and School setup (the timetable form).

import { h, fill, segmented, toast, applyTheme } from '../dom.js';
import { updatePrefs, saveConfig } from '../storage.js';
import { renderSetup } from './setup.js';
import { renderCanvasPrefs } from './canvasprefs.js';
import { koreanHolidaysCard } from './holidayprefs.js';
import { APP_VERSION, CHANGELOG } from '../version.js';

let tab = 'general'; // remembered while the app is open

/** Open Preferences on a given tab (e.g. from the Calendar's "Connect Canvas"). */
export function setPrefsTab(t) { tab = t; }

function select(label, hint, value, options, onChange) {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    hint && h('span', { class: 'muted' }, hint),
    h('select', { onchange: (e) => onChange(Number(e.target.value)) },
      options.map(([v, text]) => h('option', { value: String(v), selected: v === value }, text))));
}

function general(ctx) {
  const save = (changes, msg = 'Saved') => { ctx.prefs = updatePrefs(changes); toast(msg); };
  const p = ctx.prefs;
  const hours = [];
  for (let hr = 12; hr <= 22; hr++) hours.push([hr, `${String(hr).padStart(2, '0')}:00`]);
  const pops = [30, 40, 50, 60, 70, 80].map((v) => [v, `${v}% or more`]);

  return [
    h('section', { class: 'card' },
      h('h2', {}, 'Appearance'),
      h('div', { class: 'field' },
        h('span', { class: 'field-label' }, 'Theme'),
        segmented('Theme', [
          { value: 'auto', label: 'Auto' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ], p.theme, (theme) => { applyTheme(theme); save({ theme }); }),
        h('span', { class: 'muted' }, 'Auto follows your phone\'s light/dark setting.'))),

    h('section', { class: 'card' },
      h('h2', {}, 'Today screen'),
      h('div', { class: 'stack' },
        select('Show tomorrow first from', 'In the evening the Today screen leads with tomorrow\'s classes and packing.',
          p.eveningHour, hours, (eveningHour) => save({ eveningHour })),
        select('Add "Bring an umbrella" when rain chance is', null,
          p.umbrellaPop, pops, (umbrellaPop) => save({ umbrellaPop })))),

    h('section', { class: 'card' },
      h('h2', {}, 'Sync'),
      select('Sync Canvas and weather automatically', 'While the app is open. You can also tap 🔄 Sync in the menu any time.',
        p.syncMinutes,
        [[10, 'Every 10 minutes'], [20, 'Every 20 minutes'], [30, 'Every 30 minutes'], [60, 'Every hour'],
          [180, 'Every 3 hours'], [0, 'Off (only when I tap Sync)']],
        (syncMinutes) => save({ syncMinutes }))),

    koreanHolidaysCard(ctx),

    h('section', { class: 'card' },
      h('h2', {}, 'Your data'),
      h('p', { class: 'muted' }, 'Your timetable, calendar and settings are saved only in this browser on this device. '
        + 'Nothing is uploaded. Clearing the browser\'s website data erases them.')),
  ];
}

export function renderPrefs(container, ctx) {
  const body = h('div', {});

  function draw() {
    if (tab === 'general') {
      fill(body, general(ctx));
    } else if (tab === 'canvas') {
      renderCanvasPrefs(body, ctx);
    } else {
      renderSetup(body, ctx.config, {
        embedded: true,
        onSave: (config) => {
          saveConfig(config);
          ctx.config = config;
          toast('School setup saved');
          draw();
        },
      });
    }
  }

  fill(container,
    h('header', { class: 'top' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Settings'),
        h('h1', {}, 'Preferences'))),
    h('div', { class: 'tabs' },
      segmented('Preferences section', [
        { value: 'general', label: 'General' },
        { value: 'school', label: 'School setup' },
        { value: 'canvas', label: 'Canvas' },
      ], tab, (t) => { tab = t; draw(); })),
    body,
    about());
  draw();
}

const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

/** Small print at the bottom of Preferences: data sources, credits, version and update log. */
function about() {
  return h('footer', { class: 'about' },
    h('h2', {}, 'About'),
    h('p', {}, 'Daily Routine · ', h('strong', {}, `Version ${APP_VERSION}`)),
    h('p', {}, 'Made by Daniel Cho, built together with Claude (Anthropic).'),

    h('h3', {}, 'Data from'),
    h('ul', { class: 'credits' },
      h('li', {}, 'Weather: Korea Meteorological Administration short-term forecast (기상청 단기예보), via ',
        link('https://www.data.go.kr', '공공데이터포털'), ' · 공공누리 제1유형 (attribution)'),
      h('li', {}, 'Backup weather: ', link('https://open-meteo.com', 'Open-Meteo'), ' · CC BY 4.0'),
      h('li', {}, 'Korean public holidays: ', link('https://astro.kasi.re.kr', 'KASI 한국천문연구원'), ' 달력자료 (월력요항)'),
      h('li', {}, 'Assignments and due dates: your school\'s Canvas, with your own token. '
        + 'Canvas is a trademark of Instructure, Inc.; this app is not affiliated with Instructure.')),

    h('details', { class: 'changelog' },
      h('summary', {}, 'Update log'),
      CHANGELOG.map((r) => h('section', {},
        h('p', { class: 'cl-head' }, h('strong', {}, r.version), h('span', { class: 'muted' }, ` · ${r.date}`)),
        h('ul', {}, r.changes.map((c) => h('li', {}, c)))))),

    h('p', { class: 'copyright' }, '© 2026 Daniel Cho. All rights reserved.'));
}
