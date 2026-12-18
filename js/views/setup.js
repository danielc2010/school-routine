// One-time setup: A/B timetables, supplies per subject, reference day, holidays.

import { h, formatDate } from '../dom.js';
import { getDayInfo, addDays, isWeekend } from '../schedule.js';
import { kstParts } from '../time.js';
import { KR_HOLIDAYS, KR_HOLIDAY_YEARS } from '../krholidays.js';

const DEFAULT_PERIODS = 6;

function defaults(today) {
  return {
    refDate: today,
    refType: 'A',
    schedule: { A: Array(DEFAULT_PERIODS).fill(''), B: Array(DEFAULT_PERIODS).fill('') },
    supplies: {},
    holidays: [],
    koreanHolidays: true,
    schoolOpenOn: [],
  };
}

const rangeText = (hd) => hd.end
  ? `${formatDate(hd.start, true)} – ${formatDate(hd.end, true)}`
  : formatDate(hd.start, true);
/** True if any day of the holiday is Mon–Fri (weekend-only ones don't change anything). */
const touchesWeekday = (hd) => {
  for (let d = hd.start; d <= (hd.end || hd.start); d = addDays(d, 1)) if (!isWeekend(d)) return true;
  return false;
};

/** Unique subject names across both timetables, in order of first appearance. */
function subjectsOf(state) {
  const seen = new Set();
  const out = [];
  for (const s of [...state.schedule.A, ...state.schedule.B]) {
    const name = s.trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      out.push(name);
    }
  }
  return out;
}

const splitItems = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);

/**
 * root: element to render into. existing: saved config or null.
 * onSave(config) is called with the cleaned config. onCancel is optional.
 * embedded: shown inside Preferences (no page header, no scroll jump).
 */
export function renderSetup(root, existing, { onSave, onCancel, embedded = false }) {
  const today = kstParts().date;
  const state = existing ? structuredClone(existing) : defaults(today);
  state.koreanHolidays = state.koreanHolidays !== false; // on unless you switched it off
  state.schoolOpenOn = [...(state.schoolOpenOn || [])];
  // Keep supply text as typed (e.g. trailing comma) until saved.
  const supplyText = Object.fromEntries(
    Object.entries(state.supplies).map(([k, v]) => [k, v.join(', ')]),
  );

  const suppliesBox = h('div', { class: 'stack' });
  const preview = h('p', { class: 'preview', 'aria-live': 'polite' });
  const error = h('p', { class: 'error', role: 'alert' });
  const subjectList = h('datalist', { id: 'subject-list' });

  function refreshSubjects() {
    const subjects = subjectsOf(state);
    subjectList.replaceChildren(...subjects.map((s) => h('option', { value: s })));
    suppliesBox.replaceChildren(
      ...(subjects.length
        ? subjects.map((subject) =>
            h('label', { class: 'field' },
              h('span', { class: 'field-label' }, subject),
              h('input', {
                type: 'text',
                'aria-label': `What to bring for ${subject}`,
                value: supplyText[subject] ?? '',
                placeholder: 'e.g. PE uniform, iPad, Binder',
                oninput: (e) => { supplyText[subject] = e.target.value; },
              })))
        : [h('p', { class: 'muted' }, 'Add classes above first. Each subject shows up here once.')]),
    );
  }

  const describe = (info) => (info.type === 'OFF'
    ? `a day off (${info.reason === 'weekend' ? 'weekend' : info.holiday.name || 'holiday'})`
    : `${info.type === 'A' ? 'an' : 'a'} ${info.type}-day`);

  function refreshPreview() {
    try {
      const config = cleaned();
      const info = getDayInfo(today, config);
      let text = `With these settings, today (${formatDate(today, true)}) is ${describe(info)}.`;
      // Show what Korean holidays change, so switching them on is never a silent surprise.
      if (config.koreanHolidays) {
        const without = getDayInfo(today, { ...config, koreanHolidays: false });
        if (without.type !== info.type) {
          text += ` Without Korean public holidays it would be ${describe(without)}. `
            + 'If your school counted it that way, adjust the reference day or untick holidays your school doesn\'t take.';
        }
      }
      preview.textContent = text;
    } catch {
      preview.textContent = '';
    }
  }

  // Korean public holidays: on/off, plus "No school" per holiday (untick = school is open).
  const krList = h('ul', { class: 'kr-list' });
  function drawKorean() {
    const upcoming = KR_HOLIDAYS.filter((hd) => (hd.end || hd.start) >= today && touchesWeekday(hd));
    krList.hidden = !state.koreanHolidays;
    krList.replaceChildren(...upcoming.map((hd) => {
      const open = state.schoolOpenOn.includes(hd.start);
      return h('li', { class: open ? 'open' : '' },
        h('label', { class: 'check-row' },
          h('input', {
            type: 'checkbox',
            checked: !open,
            'aria-label': `No school on ${hd.name}`,
            onchange: (e) => {
              state.schoolOpenOn = state.schoolOpenOn.filter((d) => d !== hd.start);
              if (!e.target.checked) state.schoolOpenOn.push(hd.start);
              e.target.closest('li').classList.toggle('open', !e.target.checked);
              refreshPreview();
            },
          }),
          h('span', { class: 'kr-name' }, hd.name),
          h('span', { class: 'kr-date muted' }, rangeText(hd))));
    }));
  }

  function timetable(type) {
    const list = h('ol', { class: 'periods' });
    const draw = () => {
      list.replaceChildren(...state.schedule[type].map((value, i) =>
        h('li', {},
          h('input', {
            type: 'text',
            value,
            list: 'subject-list',
            placeholder: `Period ${i + 1}`,
            'aria-label': `${type}-day period ${i + 1}`,
            autocapitalize: 'words',
            oninput: (e) => { state.schedule[type][i] = e.target.value; },
            onchange: () => { refreshSubjects(); refreshPreview(); },
          }))));
    };
    draw();
    return h('section', { class: 'card' },
      h('h2', {}, `${type}-day timetable`),
      h('p', { class: 'muted' }, 'One subject per period. Leave a box empty for a free period.'),
      list,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'ghost', onclick: () => { state.schedule[type].push(''); draw(); } }, '+ Add period'),
        h('button', {
          type: 'button', class: 'ghost',
          onclick: () => {
            if (state.schedule[type].length > 1) state.schedule[type].pop();
            draw(); refreshSubjects();
          },
        }, '− Remove last')));
  }

  const holidayList = h('div', { class: 'stack' });
  function drawHolidays() {
    holidayList.replaceChildren(
      ...state.holidays.map((hd, i) =>
        h('div', { class: 'holiday' },
          h('div', { class: 'holiday-name' },
            h('input', { type: 'text', value: hd.name || '', placeholder: 'Name (e.g. Winter break)',
              'aria-label': 'Holiday name',
              oninput: (e) => { hd.name = e.target.value; refreshPreview(); } }),
            h('button', { type: 'button', class: 'ghost icon', 'aria-label': 'Remove holiday',
              onclick: () => { state.holidays.splice(i, 1); drawHolidays(); refreshPreview(); } }, '✕')),
          h('div', { class: 'holiday-dates' },
            h('label', { class: 'mini' }, 'From',
              h('input', { type: 'date', value: hd.start || '', onchange: (e) => { hd.start = e.target.value; refreshPreview(); } })),
            h('label', { class: 'mini' }, 'To (optional)',
              h('input', { type: 'date', value: hd.end || '', onchange: (e) => { hd.end = e.target.value; refreshPreview(); } }))))),
    );
    if (!state.holidays.length) holidayList.append(h('p', { class: 'muted' }, 'No holidays yet.'));
  }

  function cleaned() {
    const subjects = new Set(subjectsOf(state));
    const supplies = {};
    for (const [subject, text] of Object.entries(supplyText)) {
      const items = splitItems(text || '');
      if (subjects.has(subject) && items.length) supplies[subject] = items;
    }
    // Drop trailing empty periods; keep empty ones in the middle (free periods).
    const trim = (arr) => {
      const out = arr.map((s) => s.trim());
      while (out.length && !out[out.length - 1]) out.pop();
      return out;
    };
    return {
      refDate: state.refDate,
      refType: state.refType,
      schedule: { A: trim(state.schedule.A), B: trim(state.schedule.B) },
      supplies,
      holidays: state.holidays
        .filter((hd) => hd.start)
        .map((hd) => ({ start: hd.start, ...(hd.end && hd.end !== hd.start ? { end: hd.end } : {}), ...(hd.name?.trim() ? { name: hd.name.trim() } : {}) })),
      koreanHolidays: state.koreanHolidays,
      schoolOpenOn: state.koreanHolidays ? [...state.schoolOpenOn].sort() : [],
      // Day switches made on Today / in the Calendar are kept when you save setup.
      ...(state.dayChanges?.length ? { dayChanges: state.dayChanges } : {}),
    };
  }

  function save(e) {
    e.preventDefault();
    const config = cleaned();
    const problems = [];
    if (!config.schedule.A.some(Boolean)) problems.push('Add at least one A-day class.');
    if (!config.schedule.B.some(Boolean)) problems.push('Add at least one B-day class.');
    if (!config.refDate) problems.push('Pick a reference day.');
    if (problems.length) {
      error.textContent = problems.join(' ');
      error.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    onSave(config);
  }

  const typeButtons = ['A', 'B'].map((t) =>
    h('button', {
      type: 'button',
      class: `seg ${state.refType === t ? 'on' : ''}`,
      'aria-pressed': String(state.refType === t),
      onclick: (e) => {
        state.refType = t;
        for (const b of typeButtons) {
          const on = b === e.currentTarget;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', String(on));
        }
        refreshPreview();
      },
    }, `${t}-day`));

  const form = h('form', { class: 'setup', onsubmit: save },
    !embedded && h('header', { class: 'top' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Daily Routine'),
        h('h1', {}, existing ? 'School setup' : 'Set up once'),
        h('p', { class: 'muted' }, 'Fill this in one time. After that, just open the app each morning and evening.'))),
    timetable('A'),
    timetable('B'),
    h('section', { class: 'card' },
      h('h2', {}, 'What to bring'),
      h('p', { class: 'muted' }, 'For each subject, list what to pack, separated by commas.'),
      suppliesBox),
    h('section', { class: 'card' },
      h('h2', {}, 'A-day or B-day?'),
      h('p', { class: 'muted' }, 'Pick a school day you know (like the first day of the semester) and say which type it was.'),
      h('div', { class: 'row' },
        h('input', { type: 'date', value: state.refDate, required: true, 'aria-label': 'Reference day',
          onchange: (e) => { state.refDate = e.target.value; refreshPreview(); } }),
        h('div', { class: 'segmented', role: 'group', 'aria-label': 'Reference day type' }, typeButtons))),
    h('section', { class: 'card' },
      h('h2', {}, 'Holidays & breaks'),
      h('p', { class: 'muted' }, 'Days with no school. They are skipped when counting A/B days. Weekends are skipped automatically.'),
      holidayList,
      h('button', { type: 'button', class: 'ghost', onclick: () => { state.holidays.push({ start: '', end: '', name: '' }); drawHolidays(); } }, '+ Add holiday or break')),
    h('section', { class: 'card' },
      h('h2', {}, 'Korean public holidays'),
      h('label', { class: 'check-row' },
        h('input', {
          type: 'checkbox',
          checked: state.koreanHolidays,
          onchange: (e) => { state.koreanHolidays = e.target.checked; drawKorean(); refreshPreview(); },
        }),
        h('span', {}, 'Skip Korean public holidays automatically')),
      h('p', { class: 'muted' },
        `Seollal, Chuseok, substitute holidays, election days and the rest (${KR_HOLIDAY_YEARS[0]}–${KR_HOLIDAY_YEARS.at(-1)}, `
        + 'from KASI\'s official calendar). Untick any day your school stays open. Holidays that fall on a weekend aren\'t listed.'),
      krList),
    preview,
    error,
    h('div', { class: 'actions' },
      onCancel && h('button', { type: 'button', class: 'ghost', onclick: onCancel }, 'Cancel'),
      h('button', { type: 'submit', class: 'primary' }, existing ? 'Save' : 'Save and start')),
    subjectList);

  root.replaceChildren(form);
  refreshSubjects();
  drawHolidays();
  drawKorean();
  refreshPreview();
  if (!embedded) window.scrollTo(0, 0);
}
