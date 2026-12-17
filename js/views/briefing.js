// The daily screen: today's A/B day, classes, packing checklist and weather,
// plus tomorrow (or the next school day) — shown first in the evening.

import { h, formatDate } from '../dom.js';
import { getBriefing, addDays, nextSchoolDay } from '../schedule.js';
import { kstParts, EVENING_HOUR } from '../time.js';
import { needsUmbrella } from '../kma.js';
import { loadChecks, setCheck, pruneChecks } from '../storage.js';
import { getWeather } from '../weather.js';

const UMBRELLA = 'Umbrella';

function badge(b) {
  if (b.type === 'OFF') {
    const why = b.reason === 'weekend' ? 'Weekend' : b.holiday?.name || 'Holiday';
    return h('div', { class: 'badge off' },
      h('span', { class: 'badge-big' }, 'No school'),
      h('span', { class: 'badge-sub' }, why));
  }
  return h('div', { class: `badge day-${b.type.toLowerCase()}` },
    h('span', { class: 'badge-big' }, `${b.type}-day`));
}

function weatherLine(w, loaded) {
  if (!w) return h('p', { class: 'weather muted' }, loaded ? 'No forecast for this day yet' : 'Loading weather…');
  const rainy = needsUmbrella(w.pop);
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
        h('span', {}, s.trim() || 'Free period'))));
}

function checklist(date, items) {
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

/** One day's card. weatherDay may arrive later; we re-render the card when it does. */
function dayCard({ title, date, config, briefing, weatherDay, loaded }) {
  const items = [...(needsUmbrella(weatherDay?.pop) ? [UMBRELLA] : []), ...briefing.supplies];
  return h('section', { class: 'card day' },
    h('div', { class: 'day-head' },
      h('div', {},
        h('p', { class: 'eyebrow' }, title),
        h('h2', {}, formatDate(date))),
      badge(briefing)),
    weatherLine(weatherDay, loaded),
    briefing.type !== 'OFF' && [
      h('h3', {}, 'Classes'),
      classList(briefing.type, config),
      h('h3', {}, 'Pack'),
      checklist(date, items),
    ]);
}

function collapsible(label, card) {
  return h('details', { class: 'more' }, h('summary', {}, label), card);
}

export function renderBriefing(root, config, { onSettings }) {
  const now = kstParts();
  const today = now.date;
  const tomorrow = addDays(today, 1);
  const evening = now.hour >= EVENING_HOUR;
  pruneChecks(today);

  const todayB = getBriefing(today, config);
  const tomorrowB = getBriefing(tomorrow, config);
  const nextDate = tomorrowB.type === 'OFF' ? nextSchoolDay(tomorrow, config) : tomorrow;
  const nextB = nextDate ? getBriefing(nextDate, config) : null;

  const weatherNote = h('p', { class: 'source muted' });
  const main = h('main', {});

  // weather: undefined while loading, null if none could be loaded.
  function draw(weather) {
    const card = (opts) => dayCard({ ...opts, config, weatherDay: weather?.days?.[opts.date], loaded: weather !== undefined });
    const todayCard = card({ title: 'Today', date: today, briefing: todayB });

    // "Tomorrow" area: tomorrow's card, or a short note + the next school day.
    const ahead = [];
    if (tomorrowB.type === 'OFF') {
      const why = tomorrowB.reason === 'weekend' ? 'Weekend' : tomorrowB.holiday?.name || 'Holiday';
      ahead.push(h('p', { class: 'note' }, `No school tomorrow (${why}).`));
      if (nextB) {
        ahead.push(card({
          title: `Next school day · in ${Math.round((Date.parse(nextDate) - Date.parse(today)) / 86400000)} days`,
          date: nextDate, briefing: nextB,
        }));
      }
    } else {
      ahead.push(card({ title: 'Tomorrow', date: tomorrow, briefing: tomorrowB }));
    }

    // Evening, or a day off today: lead with what's coming. Otherwise lead with today.
    const leadWithNext = evening || todayB.type === 'OFF';
    main.replaceChildren(...(leadWithNext
      ? [...ahead, collapsible(`Today · ${todayB.type === 'OFF' ? 'No school' : `${todayB.type}-day`}`, todayCard)]
      : [todayCard, collapsible(tomorrowB.type === 'OFF' ? 'Next school day' : 'Tomorrow preview', h('div', {}, ahead))]));

    weatherNote.replaceChildren(...(weather?.sources?.length
      ? ['Weather for Seoul · Source: ', ...weather.sources.flatMap((s, i) => [
          i ? ', ' : '',
          h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.name)])]
      : []));
  }

  root.replaceChildren(
    h('header', { class: 'top' },
      h('div', {},
        h('p', { class: 'eyebrow' }, evening ? 'Good evening' : 'Good morning'),
        h('h1', {}, formatDate(today))),
      h('button', { class: 'ghost icon', 'aria-label': 'Settings', onclick: onSettings }, '⚙️')),
    main,
    h('footer', {}, weatherNote));

  draw(undefined);
  getWeather([...new Set([today, tomorrow, nextDate].filter(Boolean))]).then((weather) => {
    // Keep any <details> the user opened while weather was loading.
    const wasOpen = main.querySelector('details')?.open;
    draw(weather ?? null);
    if (wasOpen) main.querySelector('details').open = true;
  });
}
