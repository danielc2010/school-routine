// The Today panel: today's A/B day, classes, packing checklist and weather,
// plus tomorrow (or the next school day) — shown first in the evening — and what's coming up.

import { h, fill, formatDate, cols, isWide } from '../dom.js';
import { getBriefing, addDays, nextSchoolDay } from '../schedule.js';
import { kstParts } from '../time.js';
import { needsUmbrella } from '../kma.js';
import { loadChecks, setCheck, pruneChecks } from '../storage.js';
import { getWeather } from '../weather.js';
import { EVENT_TYPES, eventTitle, eventsOn, upcoming, daysUntil, dLabel, priorityOf, PRIORITIES } from '../events.js';
import { testSuggestions } from '../canvas.js';
import { schoolEvents } from '../schoolevents.js';
import { daySwitch, changedNote } from './dayswitch.js';

export const UMBRELLA = 'Umbrella';
const COMING_UP_DAYS = 14;

export function badge(b) {
  if (b.reason === 'exams') {
    return h('div', { class: 'badge exams' },
      h('span', { class: 'badge-big' }, 'Exams'),
      h('span', { class: 'badge-sub' }, b.holiday?.name || 'Exam day'));
  }
  if (b.type === 'OFF') {
    const why = b.reason === 'weekend' ? 'Weekend' : b.holiday?.name || 'Holiday';
    return h('div', { class: 'badge off' },
      h('span', { class: 'badge-big' }, 'No school'),
      h('span', { class: 'badge-sub' }, why));
  }
  return h('div', { class: `badge day-${b.type.toLowerCase()}` },
    h('span', { class: 'badge-big' }, `${b.type}-day`));
}

/** "Weather for Seoul · Updated 23:20 · Source: …" (null while nothing is loaded). */
export function weatherCredit(weather) {
  if (!weather?.sources?.length) return null;
  const t = weather.updatedAt ? kstParts(new Date(weather.updatedAt)) : null;
  const when = t ? ` · Updated ${t.date === kstParts().date ? '' : `${t.date.slice(5).replace('-', '/')} `}`
    + `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}` : '';
  return [`Weather for Seoul${when} · Source: `, weather.sources.map((s, i) => [
    i ? ', ' : '',
    h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.name)])];
}

export function weatherLine(w, loaded, umbrellaPop) {
  if (!w) return h('p', { class: 'weather muted' }, loaded ? 'No forecast for this day yet' : 'Loading weather…');
  const rainy = needsUmbrella(w.pop, umbrellaPop);
  return h('p', { class: 'weather' },
    h('span', { class: 'temp-hi' }, `↑ ${w.max ?? '–'}°`),
    h('span', { class: 'temp-lo' }, `↓ ${w.min ?? '–'}°`),
    h('span', { class: rainy ? 'rain wet' : 'rain' }, `${rainy ? '☔' : '💧'} ${w.pop ?? '–'}% rain`));
}

function classList(type, config) {
  const periods = [...(config.schedule[type] || [])];
  while (periods.length && !periods[periods.length - 1]?.trim()) periods.pop();
  return h('ol', { class: 'classes' },
    periods.map((s, i) =>
      h('li', { class: s.trim() ? '' : 'free' },
        h('span', { class: 'period' }, i + 1),
        h('span', {}, s.trim() || 'Free'))));
}

export function checklist(date, items) {
  if (!items.length) return h('p', { class: 'muted' }, 'Nothing extra to bring.');
  const checks = loadChecks(date);
  const counter = h('p', { class: 'counter' });
  const update = () => {
    const done = items.filter((i) => checks[i]).length;
    counter.textContent = done === items.length ? 'All packed ✓' : `${done} of ${items.length} packed`;
    counter.classList.toggle('done', done === items.length);
  };
  const list = h('ul', { class: 'checklist' },
    items.map((item) =>
      h('li', {},
        h('label', { class: item === UMBRELLA ? 'umbrella' : '' },
          h('input', {
            type: 'checkbox',
            checked: !!checks[item],
            onchange: (e) => {
              checks[item] = e.target.checked;
              setCheck(date, item, e.target.checked);
              update();
            },
          }),
          h('span', {}, item === UMBRELLA ? '☂️ Bring an umbrella' : item)))));
  update();
  return h('div', {}, counter, list);
}

/** Your events plus Canvas work not handed in yet. */
export const allEvents = (ctx) => [...ctx.events, ...(ctx.canvas || []), ...schoolEvents()];

/** 📝 for tests (incl. Canvas tests not added yet), 📄 assignments, 📌 events. */
export const iconOf = (e) => (e.exam ? '📝' : EVENT_TYPES[e.type]?.icon || '📌');

/** Chips for the events on one day ("📝 Math test"). */
export function eventChips(events) {
  if (!events.length) return null;
  return h('ul', { class: 'chips' },
    events.map((e) => h('li', { class: `chip type-${e.type} prio-${priorityOf(e)}`, title: e.subject || '' },
      `${iconOf(e)} ${eventTitle(e)}`)));
}

/** Coloured priority tag: High (red), Normal (yellow), Low (green). */
export function prioTag(e) {
  const p = priorityOf(e);
  return h('span', { class: `prio-tag prio-${p}` }, PRIORITIES[p].label);
}

/** Small "D-3  Title  Mon, Dec 21 · Course" row content shared by Coming up lists. */
export function upcomingLine(e, today) {
  const d = daysUntil(today, e.date);
  return [
    h('span', { class: `dday ${d <= 3 ? 'soon' : ''}` }, dLabel(d)),
    h('span', { class: 'up-title' }, `${iconOf(e)} ${eventTitle(e)}`, prioTag(e)),
    h('span', { class: 'up-date muted' },
      e.range && e.range.end !== e.range.start
        ? `${formatDate(e.date, true)} – ${formatDate(e.range.end, true)}`
        : formatDate(e.date, true),
      e.series && !e.range ? ' · 🔁' : '',
      e.source === 'canvas' && e.subject ? ` · ${e.subject}` : '',
      e.status === 'missing' ? h('span', { class: 'cv-status cv-missing' }, 'Missing') : null),
  ];
}

/** One day's card. weatherDay may arrive later; the card is redrawn when it does. */
function dayCard({ title, date, ctx, briefing, weatherDay, loaded }) {
  const { config, prefs } = ctx;
  const events = allEvents(ctx);
  const items = [...(needsUmbrella(weatherDay?.pop, prefs.umbrellaPop) ? [UMBRELLA] : []), ...briefing.supplies];
  return h('section', { class: 'card day' },
    h('div', { class: 'day-head' },
      h('div', {},
        h('p', { class: 'eyebrow' }, title),
        h('h2', {}, formatDate(date))),
      badge(briefing)),
    changedNote(briefing) && h('p', { class: 'changed-note' }, `🔀 ${changedNote(briefing)}`),
    weatherLine(weatherDay, loaded, prefs.umbrellaPop),
    eventChips(eventsOn(events, date)),
    briefing.type !== 'OFF' && [
      h('h3', {}, 'Classes'),
      classList(briefing.type, config),
      h('h3', {}, 'Pack'),
      checklist(date, items),
      ctx.refresh && daySwitch(date, briefing, ctx),
    ]);
}

/** "Coming up": events in the next two weeks after `after`, so they don't repeat the day cards. */
function comingUp(ctx, today, after) {
  const list = upcoming(allEvents(ctx), today, COMING_UP_DAYS).filter((e) => e.date > after);
  const suggestions = testSuggestions(ctx.events, today).length;
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' },
      h('h2', {}, 'Coming up'),
      h('a', { href: '#calendar', class: 'link' }, 'Calendar →')),
    suggestions > 0 && h('a', { href: '#calendar', class: 'suggest-note' },
      `📝 ${suggestions} test${suggestions > 1 ? 's' : ''} from Canvas to add →`),
    list.length
      ? h('ul', { class: 'upcoming' }, list.map((e) => h('li', { class: `type-${e.type}` }, upcomingLine(e, today))))
      : h('p', { class: 'muted' }, 'Nothing in the next two weeks. Add tests and due dates in the Calendar.'));
}

function collapsible(label, card) {
  return h('details', { class: 'more' }, h('summary', {}, label), card);
}

/**
 * container: the main panel. ctx: { config, prefs, events, navigate }.
 * embedded: true when shown inside the study dashboard (no header, no "Coming up").
 */
export function renderBriefing(container, ctx, { embedded = false } = {}) {
  const { config, prefs } = ctx;
  const now = kstParts();
  const today = now.date;
  const tomorrow = addDays(today, 1);
  const evening = now.hour >= prefs.eveningHour;
  pruneChecks(today);

  const todayB = getBriefing(today, config);
  const tomorrowB = getBriefing(tomorrow, config);
  const nextDate = tomorrowB.type === 'OFF' ? nextSchoolDay(tomorrow, config) : tomorrow;
  const nextB = nextDate ? getBriefing(nextDate, config) : null;

  const weatherNote = h('p', { class: 'source muted' });
  const body = h('div', {});

  // weather: undefined while loading, null if none could be loaded.
  function draw(weather) {
    const card = (opts) => dayCard({ ...opts, ctx, weatherDay: weather?.days?.[opts.date], loaded: weather !== undefined });
    const todayCard = card({ title: 'Today', date: today, briefing: todayB });

    // "Tomorrow" area: tomorrow's card, or a short note + the next school day.
    const ahead = [];
    if (tomorrowB.reason === 'exams') {
      ahead.push(card({ title: 'Tomorrow', date: tomorrow, briefing: tomorrowB }));
    } else if (tomorrowB.type === 'OFF') {
      const why = tomorrowB.reason === 'weekend' ? 'Weekend' : tomorrowB.holiday?.name || 'Holiday';
      ahead.push(h('p', { class: 'note' }, `No school tomorrow (${why}).`));
      ahead.push(eventChips(eventsOn(allEvents(ctx), tomorrow)));
      if (nextB) {
        ahead.push(card({ title: `Next school day · in ${daysUntil(today, nextDate)} days`, date: nextDate, briefing: nextB }));
      }
    } else {
      ahead.push(card({ title: 'Tomorrow', date: tomorrow, briefing: tomorrowB }));
    }

    // Evening, or a day off today: lead with what's coming. Otherwise lead with today.
    const leadWithNext = evening || (todayB.type === 'OFF' && todayB.reason !== 'exams');
    const lead = leadWithNext ? ahead : todayCard;
    const other = leadWithNext
      ? collapsible(`Today · ${todayB.reason === 'exams' ? 'Exams' : todayB.type === 'OFF' ? 'No school' : `${todayB.type}-day`}`, todayCard)
      : collapsible(tomorrowB.type === 'OFF' && tomorrowB.reason !== 'exams' ? 'Next school day' : 'Tomorrow preview', h('div', {}, ahead));
    if (embedded) fill(body, lead, other);
    else {
      // Wide screens have room for the other day too, so it starts open there.
      if (isWide()) other.open = true;
      fill(body, cols(lead, [comingUp(ctx, today, nextDate || tomorrow), other]));
    }

    fill(weatherNote, weatherCredit(weather));
  }

  fill(container,
    !embedded && h('header', { class: 'top' },
      h('div', {},
        h('p', { class: 'eyebrow' }, evening ? 'Good evening' : 'Good morning'),
        h('h1', {}, formatDate(today)))),
    body,
    h('footer', {}, weatherNote));

  draw(undefined);
  getWeather([...new Set([today, tomorrow, nextDate].filter(Boolean))]).then((weather) => {
    // Keep any <details> the user opened while weather was loading.
    const wasOpen = body.querySelector('details')?.open;
    draw(weather ?? null);
    if (wasOpen !== undefined && body.querySelector('details')) body.querySelector('details').open = wasOpen;
  });
}
