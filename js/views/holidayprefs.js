// Preferences → General → Korean public holidays: on/off, plus "No school" per holiday
// (untick = your school stays open that day). Saved straight away in the school setup.

import { h, formatDate, toast } from '../dom.js';
import { addDays, isWeekend } from '../schedule.js';
import { kstParts } from '../time.js';
import { saveConfig } from '../storage.js';
import { KR_HOLIDAYS, KR_HOLIDAY_YEARS } from '../krholidays.js';

const rangeText = (hd) => (hd.end
  ? `${formatDate(hd.start, true)} – ${formatDate(hd.end, true)}`
  : formatDate(hd.start, true));

/** True if any day of the holiday is Mon–Fri (weekend-only ones don't change anything). */
function touchesWeekday(hd) {
  for (let d = hd.start; d <= (hd.end || hd.start); d = addDays(d, 1)) if (!isWeekend(d)) return true;
  return false;
}

export function koreanHolidaysCard(ctx) {
  const today = kstParts().date;
  const on = () => ctx.config.koreanHolidays !== false;
  const save = (changes, msg) => {
    ctx.config = { ...ctx.config, ...changes };
    saveConfig(ctx.config);
    toast(msg);
  };

  const list = h('ul', { class: 'kr-list' });
  function draw() {
    list.hidden = !on();
    const open = new Set(ctx.config.schoolOpenOn || []);
    list.replaceChildren(...KR_HOLIDAYS
      .filter((hd) => (hd.end || hd.start) >= today && touchesWeekday(hd))
      .map((hd) => h('li', { class: open.has(hd.start) ? 'open' : '' },
        h('label', { class: 'check-row' },
          h('input', {
            type: 'checkbox',
            checked: !open.has(hd.start),
            'aria-label': `No school on ${hd.name}`,
            onchange: (e) => {
              const rest = (ctx.config.schoolOpenOn || []).filter((d) => d !== hd.start);
              save({ schoolOpenOn: (e.target.checked ? rest : [...rest, hd.start]).sort() },
                e.target.checked ? `${hd.name}: no school` : `${hd.name}: school is open`);
              draw();
            },
          }),
          h('span', { class: 'kr-name' }, hd.name),
          h('span', { class: 'kr-date muted' }, rangeText(hd))))));
  }
  draw();

  return h('section', { class: 'card' },
    h('h2', {}, 'Korean public holidays'),
    h('label', { class: 'check-row' },
      h('input', {
        type: 'checkbox',
        checked: on(),
        onchange: (e) => {
          save({ koreanHolidays: e.target.checked },
            e.target.checked ? 'Korean holidays are skipped' : 'Korean holidays count as school days');
          draw();
        },
      }),
      h('span', {}, 'Skip Korean public holidays automatically')),
    h('p', { class: 'muted' },
      `Seollal, Chuseok, substitute holidays, election days and the rest (${KR_HOLIDAY_YEARS[0]}–${KR_HOLIDAY_YEARS.at(-1)}, `
      + 'from KASI\'s official calendar). Untick any day your school stays open. Holidays that fall on a weekend aren\'t listed.'),
    list);
}
