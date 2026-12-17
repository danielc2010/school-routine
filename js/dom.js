/**
 * Tiny element builder: h('div', { class: 'x', onclick: fn }, 'text', childEl, [more])
 * Strings become text nodes (never HTML), so user input can't inject markup.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

/** Replace an element's children; skips null/false and flattens arrays like h(). */
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

/**
 * Two columns on wide screens (main left, side right); one column on phones.
 * sideFirst: on phones, show the side column above the main one.
 */
export function cols(main, side, { sideFirst = false } = {}) {
  return h('div', { class: `cols${sideFirst ? ' side-first' : ''}` },
    h('div', { class: 'col-main' }, main),
    h('div', { class: 'col-side' }, side));
}

/** True when the screen is wide enough for two columns (matches the CSS breakpoint). */
export const isWide = () => window.matchMedia('(min-width: 1060px)').matches;

function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** 'auto' follows the phone's light/dark setting. */
export function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

/** Small message at the bottom of the screen that fades out. */
export function toast(message) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  setTimeout(() => el.classList.add('hide'), 1600);
  setTimeout(() => el.remove(), 2000);
}

/** Labelled segmented control. options: [{ value, label }] */
export function segmented(label, options, value, onChange) {
  const buttons = options.map((o) =>
    h('button', {
      type: 'button',
      class: `seg ${o.value === value ? 'on' : ''}`,
      'aria-pressed': String(o.value === value),
      onclick: () => {
        for (const b of buttons) {
          const on = b === buttons[options.indexOf(o)];
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', String(on));
        }
        onChange(o.value);
      },
    }, o.label));
  return h('div', { class: 'segmented', role: 'group', 'aria-label': label }, buttons);
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** 'YYYY-MM-DD' -> 'Thursday, December 17' (or short: 'Thu, Dec 17') */
export function formatDate(dateStr, short = false) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const mon = MONTHS[m - 1];
  return short ? `${wd.slice(0, 3)}, ${mon.slice(0, 3)} ${d}` : `${wd}, ${mon} ${d}`;
}
