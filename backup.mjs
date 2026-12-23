// A backup file the person keeps. Made and opened on the device; PillPal never sends it anywhere.
// With a password the file is encrypted. Without one, anybody who opens it can read it.
import { validState, emptyState, dayKey } from './model.mjs?v=44';
import { validOrderReminder } from './care-model.mjs?v=44';
import { validStock } from './adherence.mjs?v=44';

export const MAX_BYTES = 12 * 1024 * 1024;
const ITERATIONS = 600000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const realDay = (d) => typeof d === 'string' && DAY.test(d) && Number.isFinite(Date.parse(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;
const text = (v, max) => String(v ?? '').slice(0, max);
const instant = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null);
const toBase64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const BAD = 'This is not a PillPal backup file, or it is damaged. Nothing was changed.';

// Rebuilds the plan from known fields only, so nothing unexpected in a file reaches the app.
export function cleanPlan(raw) {
  if (!validState(raw) || raw.sample) throw Error(BAD);
  const medicines = raw.medicines.map((m) => {
    if (!validOrderReminder(m.orderReminder) || !validStock(m.stock) || (m.end != null && !realDay(m.end)) || !realDay(m.start)) throw Error(BAD);
    const out = { id: m.id, name: text(m.name, 60), directions: text(m.directions, 140), frequency: m.frequency, times: [...m.times], weekday: Number.isInteger(Number(m.weekday)) ? Number(m.weekday) : 1, cue: text(m.cue, 140), start: m.start, archived: m.archived === true };
    if (m.end) out.end = m.end;
    if (typeof m.replacesId === 'string') out.replacesId = m.replacesId;
    if (m.frequency === 'alternate' || m.frequency === 'cycle') out.anchor = m.anchor;
    if (m.frequency === 'days') out.days = [...m.days];
    if (m.frequency === 'cycle') Object.assign(out, { on: m.on, off: m.off });
    if (Number.isInteger(m.courseDays) && m.courseDays > 0 && m.courseDays <= 365) out.courseDays = m.courseDays;
    if (m.stock) out.stock = { count: m.stock.count, perDose: m.stock.perDose, asOf: m.stock.asOf };
    if (m.orderReminder) out.orderReminder = { date: m.orderReminder.date, time: m.orderReminder.time, status: m.orderReminder.status };
    if (typeof m.photo === 'string' && m.photo.length < 60000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.photo)) out.photo = m.photo;
    return out;
  });
  if (new Set(medicines.map((m) => m.id)).size !== medicines.length) throw Error(BAD);
  const records = raw.records.map((r) => {
    const recordedAt = instant(r.recordedAt), takenAt = instant(r.takenAt);
    if (!recordedAt || !realDay(r.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) throw Error(BAD);
    return { id: r.id, medicineId: text(r.medicineId, 64), name: text(r.name, 60), directions: text(r.directions, 140), cue: text(r.cue, 140), date: r.date, time: r.time, status: r.status, recordedAt, reason: text(r.reason, 140), synthetic: false, ...(takenAt ? { takenAt } : {}), ...(r.asNeeded === true ? { asNeeded: true } : {}) };
  });
  const s = raw.settings, settings = { ...emptyState().settings };
  for (const k of ['discreet', 'large', 'nudges']) settings[k] = s[k] === true;
  if (s.showProgress === false) settings.showProgress = false;
  for (const [k, max] of [['reason', 60], ['palName', 30], ['allergies', 200], ['hurdle', 20], ['nation', 2]]) if (typeof s[k] === 'string') settings[k] = s[k].slice(0, max);
  if (Number.isInteger(s.celebrated)) settings.celebrated = s.celebrated;
  if (s.routineCues && typeof s.routineCues === 'object') settings.routineCues = Object.fromEntries(Object.entries(s.routineCues).filter(([t, c]) => /^\d{2}:\d{2}$/.test(t) && typeof c === 'string').slice(0, 100));
  // Phone reminders and calendar alerts belong to the old phone, so they are not carried over.
  return { ...emptyState(), medicines, records, settings, notes: raw.notes };
}

async function keyFor(password, salt, crypto) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function makeBackup(state, password = '', { crypto = globalThis.crypto, now = new Date() } = {}) {
  const plan = cleanPlan({ ...structuredClone(state), sample: false });
  const head = { app: 'PillPal', kind: 'backup', version: 1, savedAt: now.toISOString() };
  if (!password) return JSON.stringify({ ...head, plan });
  if (password.length < 8) throw Error('Use a password of at least 8 characters, or leave it empty.');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(password, salt, crypto), new TextEncoder().encode(JSON.stringify(plan)));
  return JSON.stringify({ ...head, locked: { salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data)) } });
}
// Returns { savedAt, needsPassword } first; call again with the password to get { savedAt, plan }.
export async function readBackup(content, password, { crypto = globalThis.crypto } = {}) {
  let file;
  try { file = JSON.parse(content); } catch { throw Error(BAD); }
  if (file?.app !== 'PillPal' || file.kind !== 'backup' || !instant(file.savedAt)) throw Error(BAD);
  if (file.version !== 1) throw Error('This backup was made by a newer PillPal. Update PillPal, then try again. Nothing was changed.');
  if (!file.locked) return { savedAt: file.savedAt, plan: cleanPlan(file.plan) };
  if (!password) return { savedAt: file.savedAt, needsPassword: true };
  let plain;
  try {
    const salt = fromBase64(file.locked.salt), iv = fromBase64(file.locked.iv);
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await keyFor(password, salt, crypto), fromBase64(file.locked.data));
  } catch { throw Error('That password does not open this file. Please try again.'); }
  let plan;
  try { plan = JSON.parse(new TextDecoder().decode(plain)); } catch { throw Error(BAD); }
  return { savedAt: file.savedAt, plan: cleanPlan(plan) };
}
export const backupName = (today = dayKey()) => `PillPal backup ${today}.json`;
