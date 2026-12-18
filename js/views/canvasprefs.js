// Preferences → Canvas: connect your Canvas account (address + access token, saved only on this
// device), see when it last synced, sync now, or disconnect.

import { h, fill, toast, formatDate } from '../dom.js';
import { kstParts } from '../time.js';
import {
  CANVAS_BASE, loadSettings, saveSettings, loadData, syncCanvas, disconnect,
  testSuggestions, loadSyncError, loadItems,
} from '../canvas.js';
import { loadEvents } from '../storage.js';

function syncedText(iso) {
  const t = kstParts(new Date(iso));
  const hm = `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
  return t.date === kstParts().date ? `today ${hm}` : `${formatDate(t.date, true)} ${hm}`;
}

export function renderCanvasPrefs(container, ctx) {
  const settings = loadSettings();
  const connected = !!settings?.token;

  const tokenInput = h('input', {
    type: 'password', autocomplete: 'off', 'aria-label': 'Canvas access token',
    placeholder: connected ? 'Saved on this device · paste a new one to replace' : 'Paste your access token',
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
    const upcomingCount = loadItems().filter((i) => i.date >= today && i.status !== 'submitted' && i.status !== 'graded').length;
    const toAdd = testSuggestions(loadEvents(), today).length;
    fill(status,
      h('p', {}, h('strong', {}, data?.name ? `Connected as ${data.name}` : 'Connected'), ` · ${new URL(s.base).hostname}`),
      h('p', { class: 'muted' }, data?.syncedAt
        ? `Synced ${syncedText(data.syncedAt)} · ${upcomingCount} to do · ${toAdd} test${toAdd === 1 ? '' : 's'} to add in Calendar`
        : 'Not synced yet.'),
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
    const token = tokenInput.value.trim() || settings?.token;
    if (!token) { error.textContent = 'Paste your access token.'; return; }

    saveSettings({ base: CANVAS_BASE, token });
    tokenInput.value = '';
    tokenInput.placeholder = 'Saved on this device · paste a new one to replace';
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
        + 'and exams are suggested for your Calendar. Syncs when you open the app, every few minutes '
        + '(Preferences → General), or when you tap 🔄 Sync.'),
      status),

    h('form', { class: 'card', onsubmit: save },
      h('h2', {}, connected ? 'Connection' : 'Connect'),
      h('div', { class: 'stack' },
        h('p', { class: 'muted' }, 'School Canvas: ', h('strong', {}, new URL(CANVAS_BASE).hostname)),
        h('label', { class: 'field' },
          h('span', { class: 'field-label' }, 'Access token'),
          h('span', { class: 'muted' }, 'In Canvas: ',
            h('a', { href: `${CANVAS_BASE}/profile/settings`, target: '_blank', rel: 'noopener' }, 'Account → Settings'),
            ' → "+ New Access Token". Give it an expiry date.'),
          tokenInput)),
      error,
      h('div', { class: 'row' }, saveBtn)),

    h('section', { class: 'card' },
      h('h2', {}, 'Privacy'),
      h('p', { class: 'muted' }, 'Your token and your Canvas work are saved only in this browser on this device — '
        + 'not on GitHub, not on the website. Requests go through the app\'s small relay, which passes them '
        + 'on to Canvas and keeps nothing. '
        + 'Disconnect, or delete the token in Canvas, to stop access at any time.')));

  drawStatus();
}
