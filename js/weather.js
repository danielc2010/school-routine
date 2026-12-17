// Seoul weather for the briefing screen.
//
// 1. data/weather.json — made by GitHub Actions from the KMA API (the key stays secret on GitHub).
//    KMA's short-term forecast covers about 3 days.
// 2. Open-Meteo — free, no key, works straight from the browser. Used when the KMA file is
//    missing or out of date, and to fill days KMA doesn't cover (e.g. Monday, seen on Friday).
//
// Returns { sources: [{ name, url }], days: { 'YYYY-MM-DD': { max, min, pop } } } or null.

import { cacheGet, cacheSet } from './storage.js';

const KMA_FILE = 'data/weather.json';
// GitHub refreshes the file every 3 hours; allow a couple of late or missed runs.
const KMA_MAX_AGE_MS = 9 * 3600 * 1000;
const OPEN_METEO_MAX_AGE_MS = 60 * 60 * 1000;
const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=37.5665&longitude=126.978' +
  '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
  '&timezone=Asia%2FSeoul&forecast_days=7';

const KMA = { name: 'Korea Meteorological Administration', url: 'https://www.kma.go.kr' };
const OPEN_METEO = { name: 'Open-Meteo.com', url: 'https://open-meteo.com' };

const complete = (day) => day && day.max !== undefined && day.min !== undefined && day.pop !== undefined;

async function kmaDays() {
  const res = await fetch(KMA_FILE, { cache: 'no-store' });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.days || !data.updatedAt) return null;
  if (Date.now() - Date.parse(data.updatedAt) > KMA_MAX_AGE_MS) return null;
  return { days: data.days, updatedAt: data.updatedAt };
}

async function openMeteoDays() {
  const cached = cacheGet('openmeteo', OPEN_METEO_MAX_AGE_MS);
  if (cached?.days) return cached;
  const res = await fetch(OPEN_METEO_URL);
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  const j = await res.json();
  const days = {};
  j.daily.time.forEach((date, i) => {
    days[date] = {
      max: Math.round(j.daily.temperature_2m_max[i]),
      min: Math.round(j.daily.temperature_2m_min[i]),
      pop: j.daily.precipitation_probability_max[i],
    };
  });
  const result = { days, updatedAt: new Date().toISOString() };
  cacheSet('openmeteo', result);
  return result;
}

/** neededDates: dates the screen is about to show (today first). */
export async function getWeather(neededDates) {
  const days = {};
  const sources = [];
  let updatedAt = null; // when the main (first) source was fetched

  try {
    const kma = await kmaDays();
    if (kma) {
      for (const d of neededDates) if (complete(kma.days[d])) days[d] = kma.days[d];
      if (Object.keys(days).length) {
        sources.push(KMA);
        updatedAt = kma.updatedAt;
      }
    }
  } catch {
    /* no KMA file (e.g. running locally): fine */
  }

  if (neededDates.some((d) => !days[d])) {
    try {
      const om = await openMeteoDays();
      let used = false;
      for (const d of neededDates) {
        if (!days[d] && complete(om.days[d])) {
          days[d] = om.days[d];
          used = true;
        }
      }
      if (used) {
        sources.push(OPEN_METEO);
        updatedAt ||= om.updatedAt;
      }
    } catch {
      /* offline */
    }
  }

  if (sources.length) {
    const result = { sources, days, updatedAt };
    cacheSet('lastWeather', result);
    return result;
  }
  return cacheGet('lastWeather'); // offline: last known forecast, if any
}
