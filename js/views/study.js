// Study panel: pick a mode and set study times. Test week mode is a BETA.

import { h, fill, formatDate, segmented, toast } from '../dom.js';
import { addDays } from '../schedule.js';
import { kstParts } from '../time.js';
import { updatePrefs } from '../storage.js';
import { buildDayPlan, sessionLabel, parseHM } from '../studyplan.js';

const PREVIEW_DAYS = 7;

const MODES = {
  normal: 'The Today screen shows your A/B day, classes, what to pack and the weather.',
  testweek: 'The Today screen turns into a study plan: your evening (or free day) is split into sessions, '
    + 'and each session goes to an upcoming test from the Calendar — closer tests get more time.',
};

function select(label, value, options, onChange) {
  return h('label', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    h('select', { onchange: (e) => onChange(Number(e.target.value)) },
      options.map(([v, text]) => h('option', { value: String(v), selected: v === value }, text))));
}

function timeRange(label, start, end, onChange) {
  const s = h('input', { type: 'time', value: start, 'aria-label': `${label} start`, step: '300' });
  const e = h('input', { type: 'time', value: end, 'aria-label': `${label} end`, step: '300' });
  const changed = () => {
    if (parseHM(s.value) === null || parseHM(e.value) === null) return;
    onChange(s.value, e.value);
  };
  s.addEventListener('change', changed);
  e.addEventListener('change', changed);
  return h('div', { class: 'field' },
    h('span', { class: 'field-label' }, label),
    h('div', { class: 'range' }, s, h('span', { class: 'muted' }, 'to'), e));
}

export function renderStudy(container, ctx) {
  const today = kstParts().date;
  const modeText = h('p', { class: 'muted' }, MODES[ctx.prefs.mode]);
  const preview = h('section', { class: 'card' });

  function saveStudy(changes) {
    ctx.prefs = updatePrefs({ study: { ...ctx.prefs.study, ...changes } });
    toast('Saved');
    drawPreview();
  }

  function drawPreview() {
    const days = [];
    for (let i = 0; i < PREVIEW_DAYS; i++) {
      const date = addDays(today, i);
      const plan = buildDayPlan(date, ctx.events, ctx.config, ctx.prefs.study);
      if (plan.sessions.length) days.push(plan);
    }
    fill(preview,
      h('h2', {}, 'Plan preview · next 7 days'),
      days.length
        ? days.map((p) => h('div', { class: 'preview-day' },
            h('h3', {}, `${formatDate(p.date, true)} · ${p.school ? 'school day' : 'day off'}`),
            h('ul', { class: 'mini-plan' },
              p.sessions.map((s) => h('li', {}, h('span', { class: 'sess-time' }, s.time), ' ', sessionLabel(s))))))
        : [h('p', { class: 'muted' }, `No tests in the next ${ctx.prefs.study.lookaheadDays} days, so there's nothing to plan yet.`),
           h('a', { href: '#calendar', class: 'button-link' }, 'Add tests in Calendar')]);
  }

  const st = ctx.prefs.study;
  fill(container,
    h('header', { class: 'top' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Modes'),
        h('h1', {}, 'Study'))),

    h('section', { class: 'card' },
      h('h2', {}, 'Mode'),
      segmented('Mode', [
        { value: 'normal', label: 'Normal' },
        { value: 'testweek', label: 'Test week · Beta' },
      ], ctx.prefs.mode, (mode) => {
        ctx.prefs = updatePrefs({ mode });
        modeText.textContent = MODES[mode];
        toast(mode === 'testweek' ? 'Test week mode on' : 'Normal mode');
        ctx.refresh(); // redraw the sidebar dot
      }),
      modeText,
      h('a', { href: '#today', class: 'button-link' }, 'See Today →')),

    h('section', { class: 'card' },
      h('h2', {}, 'Study times'),
      h('p', { class: 'muted' }, 'Used by Test week mode.'),
      h('div', { class: 'stack' },
        timeRange('School days', st.weekdayStart, st.weekdayEnd, (a, b) => saveStudy({ weekdayStart: a, weekdayEnd: b })),
        timeRange('Weekends & days off', st.weekendStart, st.weekendEnd, (a, b) => saveStudy({ weekendStart: a, weekendEnd: b })),
        h('div', { class: 'two' },
          select('Session', st.sessionMin, [[25, '25 min'], [30, '30 min'], [45, '45 min'], [50, '50 min'], [60, '60 min'], [90, '90 min']],
            (v) => saveStudy({ sessionMin: v })),
          select('Break', st.breakMin, [[0, 'None'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min']],
            (v) => saveStudy({ breakMin: v }))),
        select('Start studying for a test', st.lookaheadDays,
          [[7, '7 days before'], [10, '10 days before'], [14, '14 days before'], [21, '21 days before']],
          (v) => saveStudy({ lookaheadDays: v })))),

    preview,
    h('p', { class: 'muted small center' }, 'Beta: how the plan is built will change as you give more instructions.'));

  drawPreview();
}
