// Canvas relay — a Cloudflare Worker (free plan is plenty).
//
// Why: Canvas doesn't let websites call its API from the browser (CORS). This Worker makes the
// call for the app and adds the CORS headers. It is read-only (GET), only forwards to Canvas
// API addresses, only answers your own site, and never stores or logs your token.
//
// Setup: see "Canvas 연결" in README.md. Paste this whole file into a new Worker
// (Cloudflare dashboard → Workers & Pages → Create → Worker → Edit code), Deploy, then put the
// Worker's address (https://….workers.dev) into the app: Preferences → Canvas → Relay address.

// Sites allowed to use this relay.
const ALLOWED_ORIGINS = ['https://danielc2010.github.io', 'http://localhost:8080', 'http://127.0.0.1:8080'];

// Canvas servers this relay may call (*.instructure.com). Add your school's own domain here
// if its Canvas address doesn't end in .instructure.com.
const CANVAS_HOSTS = [/\.instructure\.com$/i];

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'X-Canvas-Token',
    'Access-Control-Expose-Headers': 'Link',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function reply(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    if (!ALLOWED_ORIGINS.includes(origin)) return reply(403, { error: 'not allowed' });
    const headers = cors(origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'GET') return reply(405, { error: 'GET only' }, headers);

    let target;
    try {
      target = new URL(new URL(request.url).searchParams.get('url'));
    } catch {
      return reply(400, { error: 'bad url' }, headers);
    }
    if (target.protocol !== 'https:' || !CANVAS_HOSTS.some((re) => re.test(target.hostname))
      || !target.pathname.startsWith('/api/v1/')) {
      return reply(400, { error: 'only Canvas API addresses' }, headers);
    }
    const token = request.headers.get('X-Canvas-Token');
    if (!token) return reply(400, { error: 'no token' }, headers);

    const r = await fetch(target, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'User-Agent': 'DailyRoutine-CanvasRelay/1.0',
      },
      redirect: 'manual',
    });
    const out = { ...headers, 'Content-Type': r.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' };
    if (r.headers.get('link')) out.Link = r.headers.get('link');
    return new Response(r.body, { status: r.status, headers: out });
  },
};
