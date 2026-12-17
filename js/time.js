// Korea Standard Time helpers. Korea has no daylight saving time, so UTC+9 is always right,
// whatever time zone the phone or the GitHub server is set to.

const KST_OFFSET_MS = 9 * 3600 * 1000;

/** { date: 'YYYY-MM-DD', hour, minute } in Seoul time. */
export function kstParts(now = new Date()) {
  const iso = new Date(now.getTime() + KST_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), hour: +iso.slice(11, 13), minute: +iso.slice(14, 16) };
}

/** From this hour on, the app leads with tomorrow's briefing. */
export const EVENING_HOUR = 17;
