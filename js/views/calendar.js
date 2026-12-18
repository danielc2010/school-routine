// Calendar panel: month view with A/B days, days off and events; tap a day to see it and
// add tests, assignments or other events. Events are saved in localStorage.

import { h, fill, formatDate, toast, cols } from '../dom.js';
import { getDayInfo, toDayNumber, fromDayNumber, weekday, addDays } from '../schedule.js';
import { kstParts } from '../time.js';
import { saveEvents } from '../storage.js';
import {
  EVENT_TYPES, PRIORITIES, REPEATS, eventTitle, eventsOn, upcoming, daysUntil, dLabel, newEventId,
  priorityOf, defaultPriority, repeatDates,
} from '../events.js';
import {
  canvasEvents, testSuggestions, testFromItem, dismiss, syncCanvas, loadSettings, loadData, loadSyncError,
} from '../canvas.js';
import { upcomingLine, iconOf, prioTag } from './briefing.js';
import { setPrefsTab } from './prefs.js';
import { schoolEvents } from '../schoolevents.js';
import { daySwitch, changedNote } from './dayswitch.js';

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
  const canvasPanel = h('section', { class: 'card canvas-card' });

  // Your events + Canvas work. The calendar also shows Canvas work already handed in.
  let shown = [];
  const refreshShown = () => {
    shown = [...ctx.events, ...canvasEvents(ctx.events, { includeDone: true }), ...schoolEvents()];
  };

  function persist() {
    saveEvents(ctx.events);
    ctx.canvas = canvasEvents(ctx.events);
    refreshShown();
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
      const evs = eventsOn(shown, date);
      cells.push(h('button', {
        type: 'button',
        class: ['cal-day', inMonth ? '' : 'out', info.type === 'OFF' ? 'is-off' : `cal-${info.type.toLowerCase()}`,
          date === today ? 'today' : '', date === selected ? 'sel' : '', info.reason === 'holiday' ? 'holiday' : '', info.reason === 'exams' ? 'exam-day' : '',
          info.changed === 'only' || info.changed === 'from' ? 'changed' : ''].join(' '),
        'aria-label': `${formatDate(date)}${info.reason === 'exams' ? ', exams' : info.type === 'OFF' ? ', no school' : `, ${info.type}-day`}${evs.length ? `, ${evs.length} event${evs.length > 1 ? 's' : ''}` : ''}`,
        'aria-pressed': String(date === selected),
        onclick: () => { selected = date; if (!inMonth) viewMonth = date.slice(0, 7); draw(); },
      },
      h('span', { class: 'cal-num' }, Number(date.slice(8))),
      h('span', { class: 'cal-ab' }, info.type === 'OFF' ? '' : info.type),
      h('span', { class: 'cal-dots' }, evs.slice(0, 3).map((e) => h('i', { class: `dot type-${e.type}${isDone(e) ? ' done' : ''}` })))));
    }
    fill(grid, cells);
  }

  function addForm() {
    let type = 'test';
    let priorityTouched = false;
    const subjectList = h('datalist', { id: 'cal-subjects' }, subjectsOf(config).map((s) => h('option', { value: s })));
    const subject = h('input', { type: 'text', list: 'cal-subjects', placeholder: 'Subject (e.g. Math)', 'aria-label': 'Subject', autocapitalize: 'words' });
    // Starts on Normal; switches to High by itself when the title names a midterm, final or exam
    // (until you pick a priority yourself).
    const suggestPrio = () => {
      if (priorityTouched) return;
      prioSel.value = defaultPriority(type, title.value);
      paintPrio();
    };
    const title = h('input', { type: 'text', placeholder: 'Title (e.g. Midterm, Unit 4 quiz)', 'aria-label': 'Title', oninput: () => suggestPrio() });
    const err = h('p', { class: 'error', role: 'alert' });
    const prioSel = h('select', {
      class: 'prio-sel prio-normal', 'aria-label': 'Priority',
      onchange: () => { priorityTouched = true; paintPrio(); },
    }, Object.entries(PRIORITIES).map(([k, v]) => h('option', { value: k, selected: k === 'normal' }, `${v.label} priority`)));
    const paintPrio = () => { prioSel.className = `prio-sel prio-${prioSel.value}`; };
    const typeSel = h('select', {
      'aria-label': 'Type',
      onchange: (e) => {
        type = e.target.value;
        subject.hidden = type === 'event';
        title.placeholder = type === 'event' ? 'Title (e.g. Field trip)' : type === 'test' ? 'Title (e.g. Midterm, Unit 4 quiz)' : 'Title (e.g. Essay due)';
        suggestPrio();
      },
    }, Object.entries(EVENT_TYPES).map(([k, v]) => h('option', { value: k, selected: k === type }, `${v.icon} ${v.label}`)));

    const until = h('input', { type: 'date', 'aria-label': 'Repeat until', value: addDays(selected, 28), min: selected });
    const untilRow = h('label', { class: 'until-row', hidden: true }, h('span', { class: 'muted' }, 'until'), until);
    const repeatSel = h('select', {
      'aria-label': 'Repeat',
      onchange: (e) => { untilRow.hidden = e.target.value === 'none'; },
    }, Object.entries(REPEATS).map(([k, v]) => h('option', { value: k }, v)));

    return h('form', {
      class: 'add-event',
      onsubmit: (e) => {
        e.preventDefault();
        const base = { type, priority: prioSel.value };
        if (type !== 'event' && subject.value.trim()) base.subject = subject.value.trim();
        if (title.value.trim()) base.title = title.value.trim();
        if (!base.subject && !base.title) {
          err.textContent = type === 'event' ? 'Add a title.' : 'Add a subject or a title.';
          return;
        }
        const repeat = repeatSel.value;
        if (repeat !== 'none' && (!until.value || until.value < selected)) {
          err.textContent = 'Pick an "until" date on or after this day.';
          return;
        }
        const dates = repeatDates(selected, repeat, until.value, (d) => safeDayInfo(d, config).type !== 'OFF');
        const series = dates.length > 1 ? { id: newEventId(), repeat, until: until.value } : null;
        for (const date of dates) ctx.events.push({ id: newEventId(), date, ...base, ...(series ? { series } : {}) });
        persist();
        toast(series ? `Added ${eventTitle(base)} × ${dates.length}` : `Added ${eventTitle(base)}`);
        draw();
      },
    },
    h('h3', {}, 'Add to this day'),
    h('div', { class: 'add-row' }, typeSel, subject),
    title,
    h('div', { class: 'add-row' }, prioSel, repeatSel),
    untilRow,
    err,
    h('button', { type: 'submit', class: 'primary' }, 'Add'),
    subjectList);
  }

  // Your own item in the day list: priority you can change, repeat note, delete.
  let deleting = null; // id of a repeating item whose delete choices are open
  function ownRow(e) {
    const prio = priorityOf(e);
    const remove = (ids) => {
      ctx.events = ctx.events.filter((x) => !ids.has(x.id));
      deleting = null;
      persist();
      draw();
    };
    return h('li', { class: `type-${e.type} prio-${prio}` },
      h('span', { class: 'ev-main' },
        h('span', { class: 'ev-title' }, `${EVENT_TYPES[e.type]?.icon || '📌'} ${eventTitle(e)}`),
        (e.canvasId || e.series) && h('span', { class: 'ev-sub muted' },
          [e.canvasId && `From Canvas${e.subject ? ` · ${e.subject}` : ''}`,
            e.series && `🔁 ${REPEATS[e.series.repeat]} until ${formatDate(e.series.until, true)}`].filter(Boolean).join(' · ')),
        deleting === e.id && h('span', { class: 'row del-choices' },
          h('button', { type: 'button', class: 'ghost small-btn', onclick: () => remove(new Set([e.id])) }, 'Just this one'),
          h('button', {
            type: 'button', class: 'ghost small-btn danger',
            onclick: () => remove(new Set(ctx.events.filter((x) => x.series?.id === e.series.id && x.date >= e.date).map((x) => x.id))),
          }, 'This and later'),
          h('button', { type: 'button', class: 'ghost small-btn', onclick: () => { deleting = null; drawDay(); } }, 'Cancel'))),
      h('select', {
        class: `prio-sel prio-${prio}`, 'aria-label': `Priority of ${eventTitle(e)}`,
        onchange: (ev) => {
          // A repeating item changes for the whole series.
          const v = ev.target.value;
          for (const x of ctx.events) if (x.id === e.id || (e.series && x.series?.id === e.series.id)) x.priority = v;
          persist();
          draw();
        },
      }, Object.entries(PRIORITIES).map(([k, v]) => h('option', { value: k, selected: k === prio }, v.label))),
      h('button', {
        type: 'button', class: 'ghost icon small', 'aria-label': `Delete ${eventTitle(e)}`,
        onclick: () => {
          if (e.series) { deleting = deleting === e.id ? null : e.id; drawDay(); return; }
          if (!confirm(`Delete "${eventTitle(e)}"?`)) return;
          remove(new Set([e.id]));
        },
      }, '✕'));
  }

  // Built-in school date (e.g. Fall final exams): read-only.
  function schoolRow(e) {
    const { start, end } = e.range;
    return h('li', { class: `type-${e.type} prio-${priorityOf(e)} from-school` },
      h('span', { class: 'ev-main' },
        h('span', { class: 'ev-title' }, `${iconOf(e)} ${e.title}`),
        h('span', { class: 'ev-sub muted' },
          `School · ${start === end ? formatDate(start, true) : `${formatDate(start, true)} – ${formatDate(end, true)}`}`)),
      prioTag(e));
  }

  function canvasRow(e) {
    return h('li', { class: `type-${e.type} prio-${priorityOf(e)} from-canvas${isDone(e) ? ' done' : ''}` },
      h('span', { class: 'ev-main' },
        h('span', { class: 'ev-title' },
          `${iconOf(e)} `,
          e.url ? h('a', { href: e.url, target: '_blank', rel: 'noopener' }, e.title) : e.title),
        h('span', { class: 'ev-sub muted' },
          ['Canvas', e.subject, e.time && e.time !== '23:59' ? `due ${e.time}` : null,
            e.group ? `${e.group}${e.weight ? ` ${e.weight}%` : ''}` : null].filter(Boolean).join(' · '))),
      !isDone(e) && prioTag(e),
      e.status && h('span', { class: `cv-status cv-${e.status}` }, STATUS[e.status]));
  }

  function drawDay() {
    const info = safeDayInfo(selected, config);
    const evs = eventsOn(shown, selected);
    const d = daysUntil(today, selected);
    const what = info.type === 'OFF'
      ? (info.reason === 'exams' ? `Exams · ${info.holiday?.name || 'Exam day'}`
        : info.reason === 'holiday' ? `No school · ${info.holiday?.name || 'Holiday'}` : 'No school · Weekend')
      : `${info.type}-day`;
    fill(dayPanel,
      h('div', { class: 'card-head' },
        h('div', {},
          h('p', { class: 'eyebrow' }, dLabel(d)),
          h('h2', {}, formatDate(selected))),
        h('span', { class: `pill ${info.reason === 'exams' ? 'exams' : info.type === 'OFF' ? 'off' : `day-${info.type.toLowerCase()}`}` }, what)),
      changedNote(info) && h('p', { class: 'changed-note' }, `🔀 ${changedNote(info)}`),
      daySwitch(selected, info, ctx),
      evs.length
        ? h('ul', { class: 'event-list' },
            evs.map((e) => (e.source === 'canvas' ? canvasRow(e) : e.source === 'school' ? schoolRow(e) : ownRow(e))))
        : h('p', { class: 'muted' }, 'Nothing on this day yet.'),
      addForm());
  }

  function drawUpcoming() {
    const list = upcoming(shown.filter((e) => !isDone(e)), today, UPCOMING_DAYS);
    fill(upcomingPanel,
      h('h2', {}, 'Upcoming'),
      list.length
        ? h('ul', { class: 'upcoming' },
            list.map((e) => h('li', { class: `type-${e.type} clickable` },
              h('button', {
                type: 'button', class: 'up-btn',
                onclick: () => { selected = e.date; viewMonth = e.date.slice(0, 7); draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
              }, upcomingLine(e, today)))))
        : h('p', { class: 'muted' }, 'No upcoming tests or events. Tap a day above to add one.'));
  }

  // "Tests from Canvas": Canvas work in a test/quiz/exam grade group → add to the calendar as a test.
  function drawCanvas() {
    const settings = loadSettings();
    if (!settings?.token) {
      fill(canvasPanel,
        h('h2', {}, 'Canvas'),
        h('p', { class: 'muted' }, 'Connect Canvas to see your assignments and due dates here, and get your tests suggested.'),
        h('a', { href: '#prefs', class: 'button-link', onclick: () => setPrefsTab('canvas') }, 'Connect Canvas'));
      return;
    }
    const data = loadData();
    const err = loadSyncError();
    const syncError = err && (!data?.syncedAt || err.at > data.syncedAt) ? err : null;
    const list = testSuggestions(ctx.events, today);
    const syncing = h('button', {
      type: 'button', class: 'ghost small-btn',
      onclick: async (ev) => {
        const b = ev.currentTarget;
        b.disabled = true; b.textContent = 'Syncing…';
        try { await syncCanvas(); toast('Canvas synced'); } catch (err) { toast(err.message); }
        persist(); draw();
      },
    }, 'Sync');
    fill(canvasPanel,
      h('div', { class: 'card-head' },
        h('h2', {}, 'Tests from Canvas'),
        syncing),
      h('p', { class: 'muted small' }, data?.syncedAt ? `Synced ${syncedText(data.syncedAt)}` : 'Not synced yet.'),
      syncError && h('p', { class: 'error' }, syncError.message, ' ',
        h('a', { href: '#prefs', onclick: () => setPrefsTab('canvas') }, 'Fix in Preferences →')),
      list.length
        ? h('ul', { class: 'suggest-list' }, list.map((item) => h('li', {},
            h('div', { class: 'ev-main' },
              h('span', { class: 'ev-title' }, `📝 ${item.title}`),
              h('span', { class: 'ev-sub muted' },
                [`${dLabel(daysUntil(today, item.date))} · ${formatDate(item.date, true)}`, item.course,
                  item.group ? `${item.group}${item.weight ? ` ${item.weight}%` : ''}` : null].filter(Boolean).join(' · '))),
            h('div', { class: 'row' },
              h('button', {
                type: 'button', class: 'primary',
                onclick: () => {
                  ctx.events.push(testFromItem(item, newEventId()));
                  persist();
                  toast(`Added ${item.title}`);
                  draw();
                },
              }, 'Add as test'),
              h('button', {
                type: 'button', class: 'ghost',
                onclick: () => { dismiss(item.id); draw(); },
              }, 'Dismiss')))))
        : h('p', { class: 'muted' }, 'No new tests. Tests, quizzes and exams from Canvas show up here to add.'));
  }

  function draw() {
    drawGrid();
    drawDay();
    drawCanvas();
    drawUpcoming();
  }

  fill(container,
    h('header', { class: 'top' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Plan ahead'),
        h('h1', {}, 'Calendar'))),
    cols(h('section', { class: 'card cal' },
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
        h('span', {}, h('i', { class: 'dot type-event' }), 'Event')),
      h('div', { class: 'cal-legend muted prio-legend' },
        Object.entries(PRIORITIES).map(([k, v]) => h('span', { class: `prio-tag prio-${k}` }, v.label)))),
    [dayPanel, canvasPanel, upcomingPanel]));
  refreshShown();
  draw();
}

const STATUS = { submitted: 'Submitted', graded: 'Graded', missing: 'Missing', late: 'Late' };
const isDone = (e) => e.status === 'submitted' || e.status === 'graded';

/** "today 14:20" / "Dec 16 14:20" */
function syncedText(iso) {
  const t = kstParts(new Date(iso));
  const hm = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
  return t.date === kstParts().date ? `today ${hm}` : `${formatDate(t.date, true)} ${hm}`;
}
