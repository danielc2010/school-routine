// Calendar panel: month view with A/B days, days off and events; tap a day to see it and
// add tests, assignments or other events. Events are saved in localStorage.

import { h, fill, formatDate, toast } from '../dom.js';
import { getDayInfo, toDayNumber, fromDayNumber, weekday } from '../schedule.js';
import { kstParts } from '../time.js';
import { saveEvents } from '../storage.js';
import { EVENT_TYPES, eventTitle, eventsOn, upcoming, daysUntil, dLabel, newEventId } from '../events.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const UPCOMING_DAYS = 90;

// Remember the month and day you were looking at while the app is open.
let viewMonth = null; // 'YYYY-MM'
let selected = null;  // 'YYYY-MM-DD'

function subjectsOf(config) {
  return [...new Set([...config.schedule.A, ...config.schedule.B].map((s) => s.trim()).filter(Boolean))];
}

function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

function safeDayInfo(date, config) {
  try { return getDayInfo(date, config); } catch { return { type: 'OFF', reason: 'unknown' }; }
}

export function renderCalendar(container, ctx) {
  const { config } = ctx;
  const today = kstParts().date;
  viewMonth ||= today.slice(0, 7);
  selected ||= today;

  const grid = h('div', { class: 'cal-grid', role: 'grid' });
  const monthTitle = h('h2', { class: 'cal-title', 'aria-live': 'polite' });
  const dayPanel = h('section', { class: 'card' });
  const upcomingPanel = h('section', { class: 'card' });

  function persist() {
    saveEvents(ctx.events);
  }

  function drawGrid() {
    const [y, m] = viewMonth.split('-').map(Number);
    monthTitle.textContent = `${MONTHS[m - 1]} ${y}`;
    const first = `${viewMonth}-01`;
    const start = toDayNumber(first) - weekday(first); // back to Sunday
    const cells = [];
    for (const w of ['S', 'M', 'T', 'W', 'T', 'F', 'S']) cells.push(h('div', { class: 'cal-wd', 'aria-hidden': 'true' }, w));
    const daysInMonth = toDayNumber(`${shiftMonth(viewMonth, 1)}-01`) - toDayNumber(first);
    const weeks = Math.ceil((weekday(first) + daysInMonth) / 7);
    for (let n = start; n < start + weeks * 7; n++) {
      const date = fromDayNumber(n);
      const inMonth = date.startsWith(viewMonth);
      const info = safeDayInfo(date, config);
      const evs = eventsOn(ctx.events, date);
      cells.push(h('button', {
        type: 'button',
        class: ['cal-day', inMonth ? '' : 'out', info.type === 'OFF' ? 'is-off' : `cal-${info.type.toLowerCase()}`,
          date === today ? 'today' : '', date === selected ? 'sel' : '', info.reason === 'holiday' ? 'holiday' : ''].join(' '),
        'aria-label': `${formatDate(date)}${info.type === 'OFF' ? ', no school' : `, ${info.type}-day`}${evs.length ? `, ${evs.length} event${evs.length > 1 ? 's' : ''}` : ''}`,
        'aria-pressed': String(date === selected),
        onclick: () => { selected = date; if (!inMonth) viewMonth = date.slice(0, 7); draw(); },
      },
      h('span', { class: 'cal-num' }, Number(date.slice(8))),
      h('span', { class: 'cal-ab' }, info.type === 'OFF' ? '' : info.type),
      h('span', { class: 'cal-dots' }, evs.slice(0, 3).map((e) => h('i', { class: `dot type-${e.type}` })))));
    }
    fill(grid, cells);
  }

  function addForm() {
    let type = 'test';
    const subjectList = h('datalist', { id: 'cal-subjects' }, subjectsOf(config).map((s) => h('option', { value: s })));
    const subject = h('input', { type: 'text', list: 'cal-subjects', placeholder: 'Subject (e.g. Math)', 'aria-label': 'Subject', autocapitalize: 'words' });
    const title = h('input', { type: 'text', placeholder: 'Title (optional for tests)', 'aria-label': 'Title' });
    const err = h('p', { class: 'error', role: 'alert' });
    const typeSel = h('select', {
      'aria-label': 'Type',
      onchange: (e) => {
        type = e.target.value;
        subject.hidden = type === 'event';
        title.placeholder = type === 'event' ? 'Title (e.g. Field trip)' : type === 'test' ? 'Title (optional for tests)' : 'Title (e.g. Essay due)';
      },
    }, Object.entries(EVENT_TYPES).map(([k, v]) => h('option', { value: k, selected: k === type }, `${v.icon} ${v.label}`)));

    return h('form', {
      class: 'add-event',
      onsubmit: (e) => {
        e.preventDefault();
        const ev = { id: newEventId(), date: selected, type };
        if (type !== 'event' && subject.value.trim()) ev.subject = subject.value.trim();
        if (title.value.trim()) ev.title = title.value.trim();
        if (!ev.subject && !ev.title) {
          err.textContent = type === 'event' ? 'Add a title.' : 'Add a subject or a title.';
          return;
        }
        ctx.events.push(ev);
        persist();
        toast(`Added ${eventTitle(ev)}`);
        draw();
      },
    },
    h('h3', {}, 'Add to this day'),
    h('div', { class: 'add-row' }, typeSel, subject),
    title,
    err,
    h('button', { type: 'submit', class: 'primary' }, 'Add'),
    subjectList);
  }

  function drawDay() {
    const info = safeDayInfo(selected, config);
    const evs = eventsOn(ctx.events, selected);
    const d = daysUntil(today, selected);
    const what = info.type === 'OFF'
      ? (info.reason === 'holiday' ? `No school · ${info.holiday?.name || 'Holiday'}` : 'No school · Weekend')
      : `${info.type}-day`;
    fill(dayPanel,
      h('div', { class: 'card-head' },
        h('div', {},
          h('p', { class: 'eyebrow' }, dLabel(d)),
          h('h2', {}, formatDate(selected))),
        h('span', { class: `pill ${info.type === 'OFF' ? 'off' : `day-${info.type.toLowerCase()}`}` }, what)),
      evs.length
        ? h('ul', { class: 'event-list' },
            evs.map((e) => h('li', { class: `type-${e.type}` },
              h('span', {}, `${EVENT_TYPES[e.type]?.icon || '📌'} ${eventTitle(e)}`),
              h('button', {
                type: 'button', class: 'ghost icon small', 'aria-label': `Delete ${eventTitle(e)}`,
                onclick: () => {
                  if (!confirm(`Delete "${eventTitle(e)}"?`)) return;
                  ctx.events = ctx.events.filter((x) => x.id !== e.id);
                  persist();
                  draw();
                },
              }, '✕'))))
        : h('p', { class: 'muted' }, 'Nothing on this day yet.'),
      addForm());
  }

  function drawUpcoming() {
    const list = upcoming(ctx.events, today, UPCOMING_DAYS);
    fill(upcomingPanel,
      h('h2', {}, 'Upcoming'),
      list.length
        ? h('ul', { class: 'upcoming' },
            list.map((e) => {
              const d = daysUntil(today, e.date);
              return h('li', { class: `type-${e.type} clickable` },
                h('button', {
                  type: 'button', class: 'up-btn',
                  onclick: () => { selected = e.date; viewMonth = e.date.slice(0, 7); draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
                },
                h('span', { class: `dday ${d <= 3 ? 'soon' : ''}` }, dLabel(d)),
                h('span', { class: 'up-title' }, `${EVENT_TYPES[e.type]?.icon || '📌'} ${eventTitle(e)}`),
                h('span', { class: 'up-date muted' }, formatDate(e.date, true))));
            }))
        : h('p', { class: 'muted' }, 'No upcoming tests or events. Tap a day above to add one.'));
  }

  function draw() {
    drawGrid();
    drawDay();
    drawUpcoming();
  }

  fill(container,
    h('header', { class: 'top' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Plan ahead'),
        h('h1', {}, 'Calendar'))),
    h('section', { class: 'card cal' },
      h('div', { class: 'cal-nav' },
        h('button', { type: 'button', class: 'ghost icon', 'aria-label': 'Previous month', onclick: () => { viewMonth = shiftMonth(viewMonth, -1); drawGrid(); } }, '‹'),
        monthTitle,
        h('button', { type: 'button', class: 'ghost icon', 'aria-label': 'Next month', onclick: () => { viewMonth = shiftMonth(viewMonth, 1); drawGrid(); } }, '›')),
      grid,
      h('div', { class: 'cal-legend muted' },
        h('span', {}, h('i', { class: 'swatch day-a' }), 'A-day'),
        h('span', {}, h('i', { class: 'swatch day-b' }), 'B-day'),
        h('span', {}, h('i', { class: 'dot type-test' }), 'Test'),
        h('span', {}, h('i', { class: 'dot type-assignment' }), 'Due'),
        h('span', {}, h('i', { class: 'dot type-event' }), 'Event'))),
    dayPanel,
    upcomingPanel);
  draw();
}
