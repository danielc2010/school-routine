// "Change A/B": switch a school day to an A-day or B-day, for that day only or for that day and
// every day after it (when school skips a day and the rotation moves). Saved in the school setup.

import { h, toast, formatDate } from '../dom.js';
import { setDayChange } from '../schedule.js';
import { saveConfig } from '../storage.js';

/** Small note under the A/B badge when a day was switched. */
export function changedNote(info) {
  if (info.changed === 'only') return 'Changed for this day only';
  if (info.changed === 'from') return 'Changed: rotation restarts here';
  return null;
}

/**
 * date: a school day. info: getDayInfo(date) (type 'A'|'B', changed?). ctx: { config, refresh }.
 */
export function daySwitch(date, info, ctx) {
  if (info.type !== 'A' && info.type !== 'B') return null;
  const other = info.type === 'A' ? 'B' : 'A';
  const own = (ctx.config.dayChanges || []).find((c) => c.date === date);

  const save = (dayChanges, message) => {
    const config = { ...ctx.config, dayChanges };
    if (!dayChanges.length) delete config.dayChanges;
    saveConfig(config);
    toast(message);
    ctx.refresh();
  };

  const scope = h('select', { 'aria-label': 'Which days change' },
    h('option', { value: 'from' }, 'This day and every day after'),
    h('option', { value: 'only' }, 'Only this day'));

  return h('details', { class: 'day-switch' },
    h('summary', {}, 'Change A/B'),
    h('div', { class: 'stack' },
      h('p', { class: 'muted small' },
        'For when school changes the day, or skips one. "Every day after" moves the whole A/B rotation from here.'),
      scope,
      h('button', {
        type: 'button', class: `primary day-${other.toLowerCase()}-btn`,
        onclick: () => save(setDayChange(ctx.config, date, other, scope.value),
          `${formatDate(date, true)} is now a${other === 'A' ? 'n' : ''} ${other}-day${scope.value === 'from' ? ', and the days after follow' : ''}`),
      }, `Make it a${other === 'A' ? 'n' : ''} ${other}-day`),
      own && h('button', {
        type: 'button', class: 'ghost',
        onclick: () => save(setDayChange(ctx.config, date, null), 'Change undone'),
      }, 'Undo the change on this day')));
}
