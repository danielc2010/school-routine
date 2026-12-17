// Preferences panel: General settings (saved instantly) and School setup (the timetable form).

import { h, fill, segmented, toast, applyTheme } from '../dom.js';
import { updatePrefs, saveConfig } from '../storage.js';
import { renderSetup } from './setup.js';

let tab = 'general'; // remembered while the app is open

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
      ], tab, (t) => { tab = t; draw(); })),
    body);
  draw();
}
