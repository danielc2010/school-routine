import { loadConfig, saveConfig } from './storage.js';
import { renderSetup } from './views/setup.js';
import { renderBriefing } from './views/briefing.js';
import { kstParts, EVENING_HOUR } from './time.js';

const root = document.getElementById('app');
let screen = null; // 'setup' | 'briefing'
let shownFor = ''; // date + morning/evening the briefing was drawn for

function stamp() {
  const t = kstParts();
  return `${t.date}-${t.hour >= EVENING_HOUR ? 'pm' : 'am'}`;
}

function showBriefing() {
  screen = 'briefing';
  shownFor = stamp();
  renderBriefing(root, loadConfig(), { onSettings: showSetup });
}

function showSetup() {
  screen = 'setup';
  const existing = loadConfig();
  renderSetup(root, existing, {
    onSave: (config) => { saveConfig(config); showBriefing(); },
    onCancel: existing ? showBriefing : undefined,
  });
}

if (loadConfig()) showBriefing();
else showSetup();

// Phones keep tabs alive for days. When the app comes back into view on a new day
// (or it turned evening), redraw so it never shows a stale briefing.
function refreshIfStale() {
  if (screen === 'briefing' && shownFor !== stamp()) showBriefing();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshIfStale();
});
setInterval(refreshIfStale, 60 * 1000);
