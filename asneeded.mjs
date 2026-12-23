// "As needed" medicines: a record of when they were taken. Pure functions, device-only.
// PillPal shows what was recorded. It never works out whether, or when, another dose is safe.
import { dayKey, localTime, shiftDay, recordFor, setRecord } from './model.mjs?v=43';
import { londonInstant } from './assist-model.mjs?v=43';
import { family } from './adherence.mjs?v=43';

export const RECENT_MINUTES = 30;
const takenAt = (r) => Date.parse(r.takenAt || r.recordedAt);

export function asNeededMedicines(state, today = dayKey()) {
  return state.medicines.filter(
    (m) => m.frequency === 'asneeded' && !m.archived && m.start <= today && (!m.end || today <= m.end),
  );
}
// Looks across earlier versions of the same medicine, so an edit never hides the last entry.
export function lastTaken(state, m, now = new Date()) {
  const ids = family(state, m);
  const list = state.records
    .filter((r) => r.status === 'taken' && ids.has(r.medicineId) && Number.isFinite(takenAt(r)))
    .sort((a, b) => takenAt(b) - takenAt(a));
  const from = now.getTime() - 24 * 60 * 60 * 1000;
  return { last: list[0] || null, at: list[0] ? new Date(takenAt(list[0])) : null, day: list.filter((r) => takenAt(r) > from).length };
}
export function ago(at, now = new Date()) {
  const mins = Math.max(0, Math.floor((now - at) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
  const h = Math.floor(mins / 60);
  if (h < 48) return `${h} ${h === 1 ? 'hour' : 'hours'}${h < 12 && mins % 60 ? ` ${mins % 60} min` : ''} ago`;
  return `${Math.floor(h / 24)} days ago`;
}
export function when(at, now = new Date()) {
  const day = dayKey(at), today = dayKey(now);
  const label = day === today ? 'today' : day === shiftDay(today, -1) ? 'yesterday'
    : new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' }).format(at);
  return `${label} at ${localTime(at)}`;
}
export function recentlyRecorded(state, m, now = new Date()) {
  const { at } = lastTaken(state, m, now);
  return !!at && now - at < RECENT_MINUTES * 60000;
}
// Records one use. `at` is when it was taken (now, or earlier). Returns the record, or null with a reason.
export function recordAsNeeded(state, m, at = new Date(), now = new Date()) {
  if (at - now > 60000) return { error: 'That time has not happened yet.' };
  const date = dayKey(at), time = localTime(at), id = `${m.id}|${date}|${time}`;
  if (!setRecord(state, { id, m, date, time }, 'taken', '', now)) return { error: `You already have an entry for ${time}.` };
  const record = recordFor(state, id);
  record.takenAt = at.toISOString();
  record.asNeeded = true;
  return { record };
}
export function earlierInstant(day, time, now = new Date()) {
  if (!['today', 'yesterday'].includes(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  return londonInstant(shiftDay(dayKey(now), day === 'today' ? 0 : -1), time);
}
