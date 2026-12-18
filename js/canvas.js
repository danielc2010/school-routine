// Canvas (Instructure): your upcoming work and due dates, shown in the Calendar and on Today.
//
// Reads the Canvas Planner API with your personal access token. Canvas doesn't let other
// websites call it from the browser (CORS), so requests go through a small relay:
//   - on localhost: the dev server (scripts/serve.mjs → /canvas-relay)
//   - on the website: the app's Cloudflare Worker (relay/canvas-worker.js, DEFAULT_RELAY below)
// The token is saved only in this browser. The relay passes it on and keeps nothing.

import { kstParts } from './time.js';
import { addDays } from './schedule.js';

const SETTINGS_KEY = 'routine.canvas.v1';    // { base, token, relay? }
const DATA_KEY = 'routine.canvasdata.v1';    // { syncedAt, name, items }
const DISMISSED_KEY = 'routine.canvasdismissed.v1'; // [item id] suggestions you said no to
const ERROR_KEY = 'routine.canvaserror.v1';  // { at, message } of the last failed sync
const MAX_PAGES = 5;
export const AUTO_SYNC_MS = 3 * 3600 * 1000;

export const IS_LOCAL = typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname);

// ---------- What counts as a test ----------

// "Final" alone is too loose ("Essay Final Draft"), so it only counts when it isn't about a draft/copy/etc.
export const EXAM_RE = /\b(finals?(?!\s+(drafts?|copy|copies|versions?|submissions?|papers?|projects?|essays?|revisions?|products?))|mid-?terms?|exams?|examinations?|tests?|quiz(zes)?|assessments?)\b/i;
export const isExamLike = (title) => EXAM_RE.test(title || '');

/** Canvas grade groups that hold tests ("Chapter/Unit Tests/Quizzes", "Midterm", "Final Exam"),
 *  but not "Test Corrections". */
const EXAM_GROUP_RE = /\b(tests?|quiz(zes)?|exams?|examinations?|mid-?terms?|finals?|assessments?)\b/i;
export const isExamGroup = (name) => EXAM_GROUP_RE.test(name || '') && !/correction/i.test(name || '');

/** Grade groups only teachers fill in (P&B = Participation & Behaviour): not shown in the app. */
export const isTeacherOnlyGroup = (name) =>
  /^\s*p\s*(&|and|\+)\s*b\s*$/i.test(name || '') || /participation|behaviou?r/i.test(name || '');

// ---------- Settings & saved data ----------

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

/** Your school's Canvas. The app always uses this address. */
export const CANVAS_BASE = 'https://seoulscholars.instructure.com';

export const loadSettings = () => {
  const s = read(SETTINGS_KEY, null);
  return s ? { ...s, base: CANVAS_BASE } : null;
};
export const saveSettings = (s) => write(SETTINGS_KEY, s);
export const loadData = () => read(DATA_KEY, null);
export const loadDismissed = () => new Set(read(DISMISSED_KEY, []));
export function dismiss(id) { write(DISMISSED_KEY, [...loadDismissed(), id]); }

/** Forget the token and everything synced from Canvas. */
export function disconnect() {
  for (const k of [SETTINGS_KEY, DATA_KEY, DISMISSED_KEY, ERROR_KEY]) localStorage.removeItem(k);
}

/** "school.instructure.com" or a pasted Canvas URL -> "https://school.instructure.com" (or null). */
export function normalizeBase(input) {
  const s = (input || '').trim();
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (u.protocol !== 'https:' || !u.hostname.includes('.')) return null;
    return u.origin;
  } catch {
    return null;
  }
}

/** Relay address to use: your Worker if set, else the dev server on localhost, else none. */
/** The app's own relay (relay/canvas-worker.js on Cloudflare). Not a secret: it only answers this site. */
export const DEFAULT_RELAY = 'https://canvas-relay.seongohcho0713.workers.dev';

export function relayFor(settings) {
  if (settings?.relay) return settings.relay;
  return IS_LOCAL ? '/canvas-relay' : DEFAULT_RELAY;
}

// ---------- Talking to Canvas ----------

function nextLink(linkHeader) {
  const m = /<([^>]+)>;\s*rel="next"/.exec(linkHeader || '');
  return m ? m[1] : null;
}

async function get(url, token, relay) {
  let res;
  try {
    if (relay) {
      const r = new URL(relay, typeof location !== 'undefined' ? location.href : undefined);
      r.searchParams.set('url', url);
      res = await fetch(r, { headers: { 'X-Canvas-Token': token } });
    } else {
      res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
    }
  } catch {
    throw new Error(relay
      ? 'Could not reach Canvas. Check your internet connection and try again.'
      : 'Canvas blocks direct requests from websites. Add your relay address in Preferences → Canvas.');
  }
  if (!res.ok) {
    const body = res.status === 401 ? await res.text().catch(() => '') : '';
    const why = res.status === 401 && /expired/i.test(body)
      ? 'Your Canvas token has expired. Make a new one in Canvas and paste it in Preferences → Canvas.'
      : res.status === 401 ? 'Canvas says the token is not valid. Make a new one in Canvas and paste it in Preferences → Canvas.'
      : res.status === 403 ? 'Canvas refused access (403).'
      : res.status === 404 ? 'Not found (404). Check the Canvas address.'
      : `Canvas answered ${res.status}.`;
    const err = new Error(why);
    err.status = res.status;
    throw err;
  }
  return { data: await res.json(), next: nextLink(res.headers.get('Link')) };
}

async function getAll(url, token, relay) {
  const all = [];
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const { data, next } = await get(url, token, relay);
    all.push(...data);
    url = next;
  }
  return all;
}

const TYPE_LABEL = {
  assignment: 'Assignment', quiz: 'Quiz', discussion_topic: 'Discussion',
  calendar_event: 'Event', planner_note: 'Note', wiki_page: 'Page', assessment_request: 'Peer review',
};

/** The assignment id behind a planner item (quizzes point at their assignment). */
const assignmentIdOf = (p) =>
  p.plannable_type === 'assignment' ? p.plannable_id : p.plannable?.assignment_id ?? null;

/**
 * One planner item -> what the app needs.
 * groups: Map of assignment id -> { name, weight } from the course's assignment groups.
 * A test is decided by its Canvas group when known; otherwise by its title (or being a quiz).
 */
export function toItem(p, base, groups = new Map()) {
  const due = p.plannable_date || p.plannable?.due_at || p.plannable?.todo_date || null;
  const when = due ? kstParts(new Date(due)) : null;
  const title = p.plannable?.title || p.plannable?.name || '(untitled)';
  const s = p.submissions || {};
  const group = groups.get(String(assignmentIdOf(p))) || null;
  return {
    id: `${p.plannable_type}:${p.plannable_id}`,
    title,
    kind: TYPE_LABEL[p.plannable_type] || p.plannable_type,
    course: p.context_name || '',
    date: when?.date || null,
    time: when ? `${String(when.hour).padStart(2, '0')}:${String(when.minute).padStart(2, '0')}` : null,
    url: p.html_url ? new URL(p.html_url, base).href : null,
    status: s.graded ? 'graded' : s.submitted ? 'submitted' : s.missing ? 'missing' : s.late ? 'late' : null,
    group: group?.name || null,
    weight: group?.weight || null,
    exam: group ? isExamGroup(group.name) : p.plannable_type === 'quiz' || isExamLike(title),
  };
}

/** assignment id -> { name, weight } for every course in the list (a course that refuses is skipped). */
async function assignmentGroups(base, token, relay, courseIds) {
  const map = new Map();
  await Promise.all(courseIds.map(async (id) => {
    try {
      const groups = await getAll(`${base}/api/v1/courses/${id}/assignment_groups?include[]=assignments&per_page=100`, token, relay);
      for (const g of groups) {
        for (const a of g.assignments || []) map.set(String(a.id), { name: g.name, weight: g.group_weight || null });
      }
    } catch {
      /* no access to this course's groups: fall back to titles */
    }
  }));
  return map;
}

/** Who you are + your planner items from 7 days ago to 90 days ahead (Korea dates). */
export async function fetchCanvas(base, token, relay) {
  const me = (await get(`${base}/api/v1/users/self`, token, relay)).data;
  const today = kstParts().date;
  const q = new URLSearchParams({ start_date: addDays(today, -7), end_date: addDays(today, 90), per_page: '100' });
  const raw = await getAll(`${base}/api/v1/planner/items?${q}`, token, relay);
  const courseIds = [...new Set(raw.map((p) => p.course_id).filter(Boolean))];
  const groups = await assignmentGroups(base, token, relay, courseIds);
  const items = raw.map((p) => toItem(p, base, groups)).filter((i) => i.date && !isTeacherOnlyGroup(i.group))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { name: me.short_name || me.name || 'you', items };
}

/** Sync now with the saved settings. Saves and returns the data; throws on failure. */
export async function syncCanvas() {
  const s = loadSettings();
  if (!s?.base || !s?.token) throw new Error('Canvas is not connected.');
  try {
    const result = await fetchCanvas(s.base, s.token, relayFor(s));
    const data = { syncedAt: new Date().toISOString(), ...result };
    write(DATA_KEY, data);
    localStorage.removeItem(ERROR_KEY);
    return data;
  } catch (err) {
    write(ERROR_KEY, { at: new Date().toISOString(), message: err.message });
    throw err;
  }
}

/** The last sync failure ({ at, message }), cleared by the next successful sync. */
export const loadSyncError = () => read(ERROR_KEY, null);

/** Sync in the background if connected and the last sync is older than 3 hours. True if it synced. */
export async function autoSync() {
  const s = loadSettings();
  if (!s?.base || !s?.token || !relayFor(s)) return false;
  // Wait 3 hours after a sync — or after a failed try, so a bad token isn't retried on every open.
  const last = Math.max(Date.parse(loadData()?.syncedAt || 0), Date.parse(loadSyncError()?.at || 0));
  if (Date.now() - last < AUTO_SYNC_MS) return false;
  try {
    await syncCanvas();
  } catch {
    /* saved by syncCanvas; shown in Calendar and Preferences → Canvas */
  }
  return true; // something changed either way (new data, or a new error to show)
}

// ---------- Canvas work as calendar items ----------

const isDone = (i) => i.status === 'submitted' || i.status === 'graded';

/** Synced Canvas work, without teacher-only groups (also for data saved before that rule). */
export const loadItems = () => (loadData()?.items || []).filter((i) => !isTeacherOnlyGroup(i.group));

/**
 * Canvas items in the same shape as calendar events, so Today and the Calendar can show them.
 * includeDone: also items already handed in (the Calendar shows them; Today doesn't).
 * events: your own events; Canvas items you already added as tests aren't repeated.
 */
export function canvasEvents(events = [], { includeDone = false } = {}) {
  const added = new Set(events.map((e) => e.canvasId).filter(Boolean));
  return loadItems()
    .filter((i) => !added.has(i.id) && (includeDone || !isDone(i)))
    .map((i) => ({
      id: `canvas:${i.id}`,
      canvasId: i.id,
      source: 'canvas',
      date: i.date,
      type: 'assignment',
      title: i.title,
      subject: i.course,
      time: i.time,
      url: i.url,
      status: i.status,
      exam: i.exam,
      group: i.group,
      weight: i.weight,
    }));
}

/** Upcoming Canvas tests not yet added to the Calendar or dismissed. */
export function testSuggestions(events = [], today = kstParts().date) {
  const dismissed = loadDismissed();
  const added = new Set(events.map((e) => e.canvasId).filter(Boolean));
  return loadItems()
    .filter((i) => i.exam && !isDone(i) && i.date >= today && !added.has(i.id) && !dismissed.has(i.id));
}

/** The calendar test event made from a Canvas item when you tap "Add as test". */
export function testFromItem(item, id) {
  return { id, date: item.date, type: 'test', priority: 'high', subject: item.course, title: item.title, canvasId: item.id };
}
