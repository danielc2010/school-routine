// Preferences → Canvas: connect your Canvas account (address + access token, saved only on this
// device), see when it last synced, sync now, or disconnect.

import { h, fill, toast, formatDate } from '../dom.js';
import { kstParts } from '../time.js';
import {
  IS_LOCAL, normalizeBase, loadSettings, saveSettings, loadData, syncCanvas, disconnect,
  testSuggestions, relayFor, loadSyncError,
} from '../canvas.js';
import { loadEvents } from '../storage.js';

/** Relay address as typed -> clean https URL (or null if empty / invalid). */
function normalizeRelay(input) {
  const s = (input || '').trim();
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.protocol === 'https:' ? u.href.replace(/\/$/, '') : null;
  } catch {
    return null;
  }
}

function syncedText(iso) {
  const t = kstParts(new Date(iso));
  const hm = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
  return t.date === kstParts().date ? `today ${hm}` : `${formatDate(t.date, true)} ${hm}`;
}

export function renderCanvasPrefs(container, ctx) {
  const settings = loadSettings();
  const connected = !!settings?.token;

  const baseInput = h('input', {
    type: 'text', placeholder: 'yourschool.instructure.com', value: settings?.base || '',
    autocomplete: 'off', autocapitalize: 'none', spellcheck: false, 'aria-label': 'Canvas address',
  });
  const tokenInput = h('input', {
    type: 'password', autocomplete: 'off', 'aria-label': 'Canvas access token',
    placeholder: connected ? 'Saved on this device · paste a new one to replace' : 'Paste your access token',
  });
  const relayInput = h('input', {
    type: 'text', placeholder: 'https://your-relay.workers.dev', value: settings?.relay || '',
    autocomplete: 'off', autocapitalize: 'none', spellcheck: false, 'aria-label': 'Relay address',
  });
  const error = h('p', { class: 'error', role: 'alert' });
  const status = h('div', {});
  const saveBtn = h('button', { type: 'submit', class: 'primary' }, connected ? 'Save and sync' : 'Connect');

  function drawStatus(message) {
    const s = loadSettings();
    const data = loadData();
    if (!s?.token) {
      fill(status, h('p', { class: 'muted' }, 'Not connected.'));
      return;
    }
    const err = loadSyncError();
    const lastError = err && (!data?.syncedAt || err.at > data.syncedAt) ? err : null;
    const today = kstParts().date;
    const upcomingCount = (data?.items || []).filter((i) => i.date >= today && i.status !== 'submitted' && i.status !== 'graded').length;
    const toAdd = testSuggestions(loadEvents(), today).length;
    fill(status,
      h('p', {}, h('strong', {}, data?.name ? `Connected as ${data.name}` : 'Connected'), ` · ${new URL(s.base).hostname}`),
      h('p', { class: 'muted' }, data?.syncedAt
        ? `Synced ${syncedText(data.syncedAt)} · ${upcomingCount} to do · ${toAdd} test${toAdd === 1 ? '' : 's'} to add in Calendar`
        : 'Not synced yet.'),
      !relayFor(s) && h('p', { class: 'error' }, 'Add a relay address below: Canvas blocks requests that come straight from a website.'),
      message
        ? h('p', { class: message.ok ? 'ok' : 'error' }, message.text)
        : lastError && h('p', { class: 'error' }, `Last sync failed: ${lastError.message}`),
      h('div', { class: 'row' },
        h('button', {
          type: 'button', class: 'ghost',
          onclick: async (e) => {
            const b = e.currentTarget;
            b.disabled = true; b.textContent = 'Syncing…';
            try { await syncCanvas(); drawStatus({ ok: true, text: 'Synced ✓' }); } catch (err) { drawStatus({ ok: false, text: err.message }); }
          },
        }, 'Sync now'),
        h('a', { href: '#calendar', class: 'button-link inline' }, 'Open Calendar'),
        h('button', {
          type: 'button', class: 'ghost danger',
          onclick: () => {
            if (!confirm('Disconnect Canvas? This forgets your token and the Canvas work saved on this device. Tests you already added stay in your Calendar.')) return;
            disconnect();
            toast('Canvas disconnected');
            renderCanvasPrefs(container, ctx);
          },
        }, 'Disconnect')));
  }

  async function save(e) {
    e.preventDefault();
    error.textContent = '';
    const base = normalizeBase(baseInput.value);
    const token = tokenInput.value.trim() || settings?.token;
    const relay = normalizeRelay(relayInput.value);
    if (!base) { error.textContent = 'Enter your Canvas address, e.g. yourschool.instructure.com'; return; }
    if (!token) { error.textContent = 'Paste your access token.'; return; }
    if (relayInput.value.trim() && !relay) { error.textContent = 'The relay address must start with https://'; return; }

    saveSettings({ base, token, ...(relay ? { relay } : {}) });
    tokenInput.value = '';
    tokenInput.placeholder = 'Saved on this device · paste a new one to replace';
    baseInput.value = base;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Syncing…';
    try {
      await syncCanvas();
      drawStatus({ ok: true, text: 'Connected and synced ✓' });
    } catch (err) {
      drawStatus({ ok: false, text: err.message });
    }
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save and sync';
  }

  fill(container,
    h('section', { class: 'card' },
      h('h2', {}, 'Canvas'),
      h('p', { class: 'muted' }, 'Your Canvas assignments and due dates show in the Calendar and on Today, and tests, quizzes '
        + 'and exams are suggested for your Calendar. Syncs when you open the app (every 3 hours at most).'),
      status),

    h('form', { class: 'card', onsubmit: save },
      h('h2', {}, connected ? 'Connection' : 'Connect'),
      h('div', { class: 'stack' },
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Canvas address'), baseInput),
        h('label', { class: 'field' },
          h('span', { class: 'field-label' }, 'Access token'),
          h('span', { class: 'muted' }, 'In Canvas: Account → Settings → "+ New Access Token". Give it an expiry date.'),
          tokenInput),
        h('label', { class: 'field' },
          h('span', { class: 'field-label' }, 'Relay address'),
          h('span', { class: 'muted' }, IS_LOCAL
            ? 'Not needed on this computer: the local server relays for you. Needed on the website (see the README).'
            : 'Canvas only answers through a relay. Your own free Cloudflare Worker (see the README).'),
          relayInput)),
      error,
      h('div', { class: 'row' }, saveBtn)),

    h('section', { class: 'card' },
      h('h2', {}, 'Privacy'),
      h('p', { class: 'muted' }, 'Your token and your Canvas work are saved only in this browser on this device — '
        + 'not on GitHub, not on the website. The relay passes each request on to Canvas and keeps nothing. '
        + 'Disconnect, or delete the token in Canvas, to stop access at any time.')));

  drawStatus();
}
