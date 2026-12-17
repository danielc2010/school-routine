// Today panel in Test week mode: the study plan comes first; the normal school
// briefing is still one tap away.

import { h, fill, formatDate, cols, isWide } from '../dom.js';
import { addDays, getBriefing, nextSchoolDay } from '../schedule.js';
import { kstParts } from '../time.js';
import { needsUmbrella } from '../kma.js';
import { loadChecks, setCheck, pruneChecks } from '../storage.js';
import { getWeather } from '../weather.js';
import { buildDayPlan, sessionLabel, formatHM } from '../studyplan.js';
import { eventTitle, eventsOn, dLabel } from '../events.js';
import {
  renderBriefing, badge, weatherLine, weatherCredit, eventChips, checklist, UMBRELLA, allEvents,
} from './briefing.js';

function sessionList(plan, date, nowMin) {
  const checks = loadChecks(date);
  const counter = h('p', { class: 'counter' });
  const update = () => {
    const done = plan.sessions.filter((s) => checks[s.id]).length;
    counter.textContent = done === plan.sessions.length ? 'All done for today ✓' : `${done} of ${plan.sessions.length} done`;
    counter.classList.toggle('done', done === plan.sessions.length);
  };
  const list = h('ul', { class: 'sessions' },
    plan.sessions.map((s) => {
      const state = nowMin === null ? '' : s.end <= nowMin ? 'past' : s.start <= nowMin ? 'now' : '';
      return h('li', { class: state },
        h('label', {},
          h('input', {
            type: 'checkbox',
            checked: !!checks[s.id],
            onchange: (e) => { checks[s.id] = e.target.checked; setCheck(date, s.id, e.target.checked); update(); },
          }),
          h('span', { class: 'sess-time' }, s.time),
          h('span', { class: 'sess-main' },
            h('span', { class: 'sess-subj' }, sessionLabel(s)),
            h('span', { class: 'sess-for muted' }, `for ${eventTitle(s.test)} · ${dLabel(s.test.daysUntil)}`)),
          state === 'now' && h('span', { class: 'now-badge' }, 'Now')));
    }));
  update();
  return h('div', {}, counter, list);
}

export function renderStudyDashboard(container, ctx) {
  const { config, prefs, events } = ctx;
  const now = kstParts();
  const today = now.date;
  const nowMin = now.hour * 60 + now.minute;
  pruneChecks(today);

  const plan = buildDayPlan(today, events, config, prefs.study);
  const tomorrowPlan = buildDayPlan(addDays(today, 1), events, config, prefs.study);
  const testsToday = eventsOn(events, today).filter((e) => e.type === 'test');
  const school = h('div', {});

  // Weather + packing stay visible in test week too. Morning: pack for today.
  // Evening (or no school today): pack for the next school day, after tonight's plan.
  const evening = now.hour >= prefs.eveningHour;
  const todayB = getBriefing(today, config);
  const packFor = evening || todayB.type === 'OFF' ? nextSchoolDay(today, config) : today;
  const packB = packFor ? getBriefing(packFor, config) : null;
  const packCard = h('section', { class: 'card day' });
  const credit = h('p', { class: 'source muted' });

  function drawPack(weather) {
    if (!packB) return;
    const w = weather?.days?.[packFor];
    const items = [...(needsUmbrella(w?.pop, prefs.umbrellaPop) ? [UMBRELLA] : []), ...packB.supplies];
    const label = packFor === today ? 'Pack for today' : packFor === addDays(today, 1) ? 'Pack for tomorrow' : 'Pack for the next school day';
    fill(packCard,
      h('div', { class: 'day-head' },
        h('div', {},
          h('p', { class: 'eyebrow' }, label),
          h('h2', {}, formatDate(packFor))),
        badge(packB)),
      weatherLine(w, weather !== undefined, prefs.umbrellaPop),
      eventChips(eventsOn(allEvents(ctx), packFor)),
      h('h3', {}, 'Pack'),
      checklist(packFor, items));
    fill(credit, weatherCredit(weather));
  }

  const planCard = h('section', { class: 'card' },
    h('div', { class: 'card-head' },
      h('h2', {}, plan.school ? 'Tonight\'s study plan' : 'Today\'s study plan'),
      h('a', { href: '#study', class: 'link' }, 'Settings →')),
    plan.window.start !== null && plan.window.end !== null &&
      h('p', { class: 'muted' }, `${formatHM(plan.window.start)}–${formatHM(plan.window.end)} · ${plan.school ? 'school day' : 'day off'}`),
    !plan.tests.length
      ? [h('p', {}, `No tests in the next ${prefs.study.lookaheadDays} days.`),
         h('p', { class: 'muted' }, 'Add your test dates in the Calendar and the plan builds itself.'),
         h('a', { href: '#calendar', class: 'button-link' }, 'Open Calendar')]
      : plan.sessions.length
        ? sessionList(plan, today, nowMin)
        : h('p', { class: 'muted' }, 'Your study window is too short for one session. Change it in Study settings.'));

  const morning = !(evening || todayB.type === 'OFF');

  fill(container,
    h('header', { class: 'top' },
      h('div', {},
        h('p', { class: 'eyebrow' }, 'Test week'),
        h('h1', {}, formatDate(today)))),

    testsToday.length > 0 && h('section', { class: 'card banner' },
      h('p', { class: 'banner-big' }, `📝 Today: ${testsToday.map(eventTitle).join(', ')}`),
      h('p', { class: 'muted' }, 'Good luck! Tonight\'s plan moves on to the next tests.')),

    plan.tests.length > 0 && h('ul', { class: 'countdown', 'aria-label': 'Upcoming tests' },
      plan.tests.map((t) => h('li', { class: t.daysUntil <= 3 ? 'soon' : '' },
        h('span', { class: 'cd-d' }, dLabel(t.daysUntil)),
        h('span', { class: 'cd-name' }, t.subject || eventTitle(t))))),

    // Study plan on the left, packing on the right. On a phone the packing card
    // comes first in the morning (time to pack), after the plan in the evening.
    cols(
      [planCard,
        tomorrowPlan.sessions.length > 0 && h('details', { class: 'more', open: isWide() },
          h('summary', {}, `Tomorrow's plan · ${tomorrowPlan.sessions.length} sessions`),
          h('section', { class: 'card' },
            h('ul', { class: 'mini-plan' },
              tomorrowPlan.sessions.map((s) => h('li', {}, h('span', { class: 'sess-time' }, s.time), ' ', sessionLabel(s))))))],
      [packB && packCard,
        h('details', {
          class: 'more',
          // Drawn when opened, so its checklist shows ticks made in the card above.
          ontoggle: (e) => { if (e.currentTarget.open) renderBriefing(school, ctx, { embedded: true }); },
        },
        h('summary', {}, 'Classes · full school briefing'),
        school)],
      { sideFirst: morning }),

    h('footer', {}, credit),
    h('p', { class: 'muted small center' }, 'Test week is on. Switch back to Normal in Study.'));

  drawPack(undefined);
  getWeather([...new Set([today, packFor].filter(Boolean))]).then((weather) => drawPack(weather ?? null));
}
