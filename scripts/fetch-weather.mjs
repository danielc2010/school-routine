// Fetch Seoul's forecast from the KMA API and write data/weather.json.
// Runs in GitHub Actions (key from the KMA_API_KEY secret) or locally:
//   $env:KMA_API_KEY = "..."; npm run weather
//
// It never fails the build: without a key or if KMA is down, it writes no file
// and the app falls back to Open-Meteo.

import { mkdir, writeFile } from 'node:fs/promises';
import { latestBase, dailyBase, summarizeItems, mergeDays, SEOUL_GRID } from '../js/kma.js';

const ENDPOINT = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst';
const OUT_FILE = new URL('../data/weather.json', import.meta.url);

async function fetchForecast(key, { base_date, base_time }) {
  const params = new URLSearchParams({
    pageNo: '1', numOfRows: '1000', dataType: 'JSON',
    base_date, base_time, nx: String(SEOUL_GRID.nx), ny: String(SEOUL_GRID.ny),
  });
  // The key is appended as-is: data.go.kr "Decoding" keys are plain hex, "Encoding" keys are
  // already URL-encoded, and URLSearchParams would encode them a second time.
  const url = `${ENDPOINT}?serviceKey=${key}&${params}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`KMA returned non-JSON (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
  const header = json?.response?.header;
  if (header?.resultCode !== '00') throw new Error(`KMA error ${header?.resultCode}: ${header?.resultMsg}`);
  return json.response.body.items.item;
}

async function main() {
  const key = process.env.KMA_API_KEY?.trim();
  if (!key) {
    console.warn('KMA_API_KEY is not set: skipping. The app will use Open-Meteo.');
    return;
  }
  const now = new Date();
  const daily = dailyBase(now);
  const latest = latestBase(now);

  // 02:00 forecast has today's max/min; the latest one has the freshest rain chances.
  let days = summarizeItems(await fetchForecast(key, daily));
  if (latest.base_date !== daily.base_date || latest.base_time !== daily.base_time) {
    try {
      days = mergeDays(days, summarizeItems(await fetchForecast(key, latest)));
    } catch (e) {
      console.warn(`Latest forecast failed, using 02:00 only: ${e.message}`);
    }
  }

  const out = {
    source: 'KMA',
    updatedAt: now.toISOString(),
    base: { daily, latest },
    days,
  };
  await mkdir(new URL('.', OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(out, null, 2) + '\n');
  console.log(`Wrote data/weather.json for ${Object.keys(days).join(', ')}`);
  for (const [d, v] of Object.entries(days)) console.log(`  ${d}: max ${v.max} / min ${v.min} / rain ${v.pop}%`);
}

main().catch((e) => {
  // Don't break the deploy over weather: the app has a fallback.
  console.warn(`Weather fetch failed: ${e.message}`);
});
