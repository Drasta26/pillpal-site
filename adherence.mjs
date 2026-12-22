// Adherence helpers: supply estimate, weekly insight, milestones, daily tips,
// calendar reminders and the "tell my pal" message. Pure functions, device-only.
import { dayKey, shiftDay, doses, dueOn, cycleDay, ZONE } from "./model.mjs?v=41";
import { londonInstant } from "./assist-model.mjs?v=41";

// Kept here (not imported) so a cached older model.mjs can never stop the app loading.
export const daysApart = (a, b) =>
  Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const active = (state, today) =>
  state.medicines.filter((m) => !m.archived && (!m.end || m.end >= today));

// ---------- Supply ("how many do I have left?") ----------
export function validStock(stock) {
  return (
    stock == null ||
    (typeof stock === "object" &&
      Number.isFinite(stock.count) &&
      stock.count >= 0 &&
      stock.count <= 9999 &&
      Number.isFinite(stock.perDose) &&
      stock.perDose > 0 &&
      stock.perDose <= 20 &&
      typeof stock.asOf === "string" &&
      Number.isFinite(Date.parse(stock.asOf)))
  );
}
export function family(state, m) {
  const ids = new Set([m.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const x of state.medicines) {
      if (ids.has(x.id) && x.replacesId && !ids.has(x.replacesId)) {
        ids.add(x.replacesId);
        grew = true;
      }
      if (x.replacesId && ids.has(x.replacesId) && !ids.has(x.id)) {
        ids.add(x.id);
        grew = true;
      }
    }
  }
  return ids;
}
// Set days and courses with breaks are counted day by day, because an average would hide a run-out.
function daysCovered(state, m, dosesLeft, today) {
  let left = dosesLeft;
  for (let i = 0; i < 800; i++) {
    const date = shiftDay(today, i);
    if (!dueOn({ ...m, start: today, end: undefined, archived: false }, date)) continue;
    left -= i ? m.times.length : m.times.filter((t) => !state.records.some((r) => r.id === `${m.id}|${date}|${t}`)).length;
    if (left < 0) return i;
  }
  return 800;
}
export function supplyLeft(state, m, today = dayKey()) {
  const stock = m?.stock;
  if (!stock || !validStock(stock)) return null;
  const ids = family(state, m);
  const used =
    state.records.filter(
      (r) =>
        r.status === "taken" &&
        ids.has(r.medicineId) &&
        String(r.takenAt || r.recordedAt) > stock.asOf,
    ).length * stock.perDose;
  const remaining = Math.max(0, Math.round((stock.count - used) * 100) / 100);
  // As needed: no set pattern, so no estimate of days left (perDay is 0).
  const perDay =
    (m.frequency === "weekly" ? m.times.length / 7 : m.frequency === "alternate" ? m.times.length / 2 : m.times.length) *
    stock.perDose;
  const days = ["days", "cycle"].includes(m.frequency)
    ? daysCovered(state, m, Math.floor(remaining / stock.perDose), today)
    : perDay > 0 ? Math.floor(remaining / perDay) : null;
  return { remaining, days, low: days !== null && days <= 7 };
}
// ---------- "Order by" date that knows weekends and bank holidays ----------
// NHS advice: request a repeat prescription up to 5 working days before you need it.
// Source: https://www.nhs.uk/nhs-services/prescriptions-and-pharmacies/order-a-repeat-prescription/
// England and Wales bank holidays (GP surgeries and many pharmacies close). Update yearly.
export const BANK_HOLIDAYS = new Set([
  "2026-01-01", "2026-04-03", "2026-04-06", "2026-05-04", "2026-05-25", "2026-08-31", "2026-12-25", "2026-12-28",
  "2027-01-01", "2027-03-26", "2027-03-29", "2027-05-03", "2027-05-31", "2027-08-30", "2027-12-27", "2027-12-28",
  "2028-01-03", "2028-04-14", "2028-04-17", "2028-05-01", "2028-05-29", "2028-08-28", "2028-12-25", "2028-12-26",
]);
// Scotland and Northern Ireland differ. Where a source was unclear we include the day,
// which only makes the order-by date a little earlier (the safe side).
const SCOTLAND = new Set([
  "2026-01-01", "2026-01-02", "2026-04-03", "2026-05-04", "2026-05-25", "2026-08-03", "2026-11-30", "2026-12-25", "2026-12-28",
  "2027-01-01", "2027-01-04", "2027-03-26", "2027-05-03", "2027-05-31", "2027-08-02", "2027-11-30", "2027-12-27", "2027-12-28",
  "2028-01-03", "2028-01-04", "2028-04-14", "2028-05-01", "2028-05-29", "2028-08-07", "2028-11-30", "2028-12-25", "2028-12-26",
]);
const NI_EXTRA = ["2026-03-17", "2026-07-13", "2027-03-17", "2027-07-12", "2028-03-17", "2028-07-12"];
export const NATIONS = { ew: "England or Wales", sc: "Scotland", ni: "Northern Ireland" };
export function holidaysFor(nation) {
  return nation === "sc" ? SCOTLAND : nation === "ni" ? new Set([...BANK_HOLIDAYS, ...NI_EXTRA]) : BANK_HOLIDAYS;
}
export const ORDER_WORKING_DAYS = 5;
export function isWorkingDay(key, holidays = BANK_HOLIDAYS) {
  const wd = new Date(key + "T12:00:00Z").getUTCDay();
  return wd !== 0 && wd !== 6 && !holidays.has(key);
}
export function orderPlan(state, m, today = dayKey()) {
  const left = supplyLeft(state, m, today);
  if (!left || left.days === null) return null;
  const runOut = shiftDay(today, left.days);
  const hols = holidaysFor(state.settings?.nation);
  let orderBy = runOut, n = 0, holiday = false;
  while (n < ORDER_WORKING_DAYS) {
    orderBy = shiftDay(orderBy, -1);
    if (hols.has(orderBy)) holiday = true;
    if (isWorkingDay(orderBy, hols)) n++;
  }
  const late = orderBy < today;
  return { runOut, orderBy: late ? today : orderBy, holiday, late, soon: orderBy <= shiftDay(today, 2) };
}
export function lowSupply(state, today = dayKey()) {
  return active(state, today)
    .filter((m) => m.start <= today)
    .map((m) => ({ medicine: m, ...supplyLeft(state, m, today), plan: orderPlan(state, m, today) }))
    // Already ordered: stay quiet until the last two days.
    .map((x) => ({ ...x, ordered: x.medicine.orderReminder?.status === "ordered" }))
    .filter((x) => (x.ordered ? x.days <= 2 : x.low || x.plan?.soon))
    .sort((a, b) => a.days - b.days);
}

// ---------- Milestones: lifetime check-in days, never reset ----------
export const MILESTONES = [7, 14, 30, 60, 100, 200, 365];
export function milestone(state) {
  const total = new Set(state.records.filter((r) => !r.asNeeded).map((r) => r.date)).size;
  const next = MILESTONES.find((n) => n > total) || null;
  const reached = [...MILESTONES].reverse().find((n) => n <= total) || 0;
  return { total, next, reached };
}

// ---------- Weekly insight: one matched, practical idea ----------
const part = (time) =>
  time < "12:00" ? "morning" : time < "17:00" ? "afternoon" : "evening";
export function weekInsight(state, today = dayKey(), nowTime = "23:59") {
  let planned = 0,
    taken = 0,
    notTaken = 0,
    blank = 0;
  const gaps = { morning: 0, afternoon: 0, evening: 0 },
    reasons = {},
    days = new Set();
  for (let i = 6; i >= 0; i--) {
    const date = shiftDay(today, -i);
    for (const d of doses(state, date)) {
      if (date === today && d.time > nowTime) continue;
      planned++;
      const r = state.records.find((x) => x.id === d.id);
      if (!r) {
        if (date !== today) {
          blank++;
          gaps[part(d.time)]++;
        }
        continue;
      }
      days.add(date);
      if (r.status === "taken") taken++;
      else {
        notTaken++;
        gaps[part(d.time)]++;
        if (r.reason) reasons[r.reason] = (reasons[r.reason] || 0) + 1;
      }
    }
  }
  const topReason = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0];
  const hardest = Object.entries(gaps).sort((a, b) => b[1] - a[1])[0];
  const hardestPart = hardest && hardest[1] >= 2 ? hardest[0] : null;
  let tip;
  if (!planned && active(state, today).length)
    tip = {
      text: "Nothing was planned at a set time this week. Your entries are in the list below.",
      action: "",
      label: "",
    };
  else if (!planned)
    tip = {
      text: "Add your medicines and tick them each day. Your week will appear here.",
      action: "add",
      label: "Add a medicine",
    };
  else if (topReason?.[0] === "Ran out")
    tip = {
      text: "Running out got in the way. An order reminder a week ahead can help.",
      action: "orders",
      label: "Set an order reminder",
    };
  else if (topReason?.[0] === "Concern about medicine")
    tip = {
      text: "You noted a concern about a medicine. A pharmacist can talk it through with you. Please do not stop a medicine without advice.",
      action: "help",
      label: "Where to get advice",
    };
  else if (topReason?.[0] === "Routine changed")
    tip = {
      text: "Your routine changed this week. Linking medicines to something you do every day, wherever you are, can help.",
      action: "cue",
      label: "Choose a daily cue",
    };
  else if (hardestPart)
    tip = {
      text: `${hardestPart[0].toUpperCase() + hardestPart.slice(1)}s had the most gaps this week. Try linking that time to something you already do.`,
      action: "cue",
      label: "Choose a daily cue",
    };
  else if (planned < 4 && notTaken + blank === 0)
    tip = {
      text: "A good start. Keep ticking each medicine as you take it.",
      action: "",
      label: "",
    };
  else if (!taken && !notTaken)
    tip = {
      text: "No ticks yet this week. Today is a fresh start.",
      action: "",
      label: "",
    };
  else if (notTaken + blank === 0)
    tip = {
      text: "Every planned medicine has a tick this week. Whatever you are doing is working. Keep it just as it is.",
      action: "",
      label: "",
    };
  else
    tip = {
      text: "A good week. One gap does not undo your progress. Today is a fresh start.",
      action: "",
      label: "",
    };
  return {
    planned,
    taken,
    notTaken,
    blank,
    days: days.size,
    hardestPart,
    topReason: topReason?.[0] || "",
    tip,
  };
}

// ---------- Daily tips (general routine support, not medical advice) ----------
export const TIPS = [
  "Take your medicines at the same moment each day, such as after brushing your teeth. A fixed moment is easier to remember than a clock time.",
  "Tick straight after you take them. Then you never have to wonder, “Did I take it?”",
  "Ask for your repeat prescription about a week before you run out.",
  "Going away? Pack your medicines in your hand luggage, with a few days extra.",
  "Worried about a side effect? Talk to your pharmacist before you stop. There is often another option.",
  "A weekly pill organiser lets you see at a glance what you have taken. Ask your pharmacist if it suits your medicines.",
  "Keep medicines where you will see them at the right time, stored as the label says and out of children’s reach.",
  "Hard to open the pack or read the label? Your pharmacy can supply easy-open tops and large-print labels.",
  "Taking several medicines? You can ask your GP practice or pharmacist for a medicines review.",
  "A blank day does not undo your progress. Today is a fresh start.",
  "Bring your medicine list to every appointment. You can export yours from History.",
  "Tell someone you trust that you are keeping a routine. A little encouragement goes a long way.",
  "Knowing what each medicine is for makes it easier to keep going. If you are not sure, ask your pharmacist.",
  "Started a new medicine? In England, many pharmacies offer a free New Medicine Service to answer your questions.",
];
export function tipForDay(date = dayKey()) {
  const n = Math.floor(Date.parse(date + "T12:00:00Z") / 86400000);
  return TIPS[((n % TIPS.length) + TIPS.length) % TIPS.length];
}

// ---------- "What gets in the way?": tips matched to a person's main hurdle ----------
// Idea (in our own words): people miss medicines for different reasons, so support works
// best when it fits the person's own main reason. Informed by Prajapati A (2022), doctoral
// thesis, University of East Anglia, https://ueaeprints.uea.ac.uk/id/eprint/93112/
// No text, items or figures from the thesis are used here.
export const HURDLES = [
  { id: "forget", label: "I forget", tips: [
    "Link your medicine to something you already do every day, like your first cup of tea.",
    "Keep your medicines next to the thing you use at that moment, such as your toothbrush or kettle, if the label allows.",
    "Add PillPal reminders to your phone calendar. They work even when the app is closed.",
  ] },
  { id: "busy", label: "My days are all different", tips: [
    "Pick a moment, not a clock time: “when I get up” works on early and late days.",
    "Keep a spare day’s dose in your bag, if that is safe for your medicine, for days you are out.",
    "Before a trip or a change of shifts, check your supply in PillPal and order early.",
  ] },
  { id: "feelings", label: "Worry or low mood", tips: [
    "Feeling low can make medicines feel harder. Be kind to yourself: one dose at a time.",
    "Worried about a side effect? Write it down and ask your pharmacist. There is often another option.",
    "If you ever feel very low or unsafe, call 111, or Samaritans free on 116 123. In an emergency call 999.",
  ] },
  { id: "doubt", label: "Not sure I need them", tips: [
    "Ask your pharmacist or GP what each medicine does for you and what happens if you stop.",
    "Feeling well can be a sign a medicine is working. Talk to your prescriber before you stop.",
    "Add your own reason in PillPal. Seeing why it matters to you helps on hard days.",
  ] },
  { id: "people", label: "People around me", tips: [
    "You can hide medicine names on screen in Settings, for privacy around others.",
    "Choose one person you trust as your pal. A quick “done today” can keep you going.",
    "If others put you off your medicines, your pharmacist can help you think it through, in confidence.",
  ] },
  { id: "me", label: "It does not feel like me", tips: [
    "Taking a medicine does not define you. It is one small thing you do for the life you want.",
    "Think of it like brushing your teeth: a short daily habit that looks after you.",
    "Write a reason that is about you and your plans, not the illness.",
  ] },
];
export function hurdleById(id) {
  return HURDLES.find((h) => h.id === id) || null;
}
export function tipFor(hurdleId, date = dayKey()) {
  const h = hurdleById(hurdleId);
  const n = Math.floor(Date.parse(date + "T12:00:00Z") / 86400000);
  if (!h || n % 3 === 0) return tipForDay(date);
  return h.tips[((n % h.tips.length) + h.tips.length) % h.tips.length];
}

// ---------- "Tell my pal": a private, medicine-free message ----------
export function palMessage(state, today = dayKey()) {
  const ds = doses(state, today);
  if (!ds.length) return null;
  const records = ds.map((d) => state.records.find((r) => r.id === d.id));
  if (records.some((r) => !r)) return null;
  const name = String(state.settings.palName || "").trim();
  const hello = name ? `Hello ${name}, ` : "";
  const all = records.every((r) => r.status === "taken");
  const body = all
    ? "I’ve taken my medicines today ✓"
    : "I’ve checked in with my medicines today ✓";
  return (hello ? hello + body : body) + " (sent with PillPal)";
}

// ---------- Calendar reminders (.ics): work with the app closed, no account ----------
const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const pad = (n) => String(n).padStart(2, "0");
export function reminderSlots(state, today = dayKey()) {
  const slots = new Map();
  for (const m of active(state, today)) {
    if (!["daily", "weekly", "alternate", "days", "cycle"].includes(m.frequency)) continue;
    const first = m.start > today ? m.start : today;
    const start = m.frequency === "alternate" && daysApart(m.anchor, first) % 2 ? shiftDay(first, 1) : first;
    for (const t of m.times) {
      if (!TIME.test(t)) continue;
      const key = m.frequency === "days" ? `days${[...m.days].sort().join("")}-${t}` : m.frequency === "cycle" ? `cycle${m.on}x${m.off}x${(((daysApart("2026-01-01", m.anchor) % (m.on + m.off)) + m.on + m.off) % (m.on + m.off))}-${t}` :
        m.frequency === "weekly" ? `weekly-${Number(m.weekday)}-${t}` : m.frequency === "alternate" ? `alternate${Math.abs(daysApart("2026-01-01", start) % 2)}-${t}` : `daily-${t}`;
      const old = slots.get(key);
      // Medicines that share a time share one alert: it starts with the first and ends with the last.
      slots.set(key, {
        key,
        time: t,
        frequency: m.frequency,
        weekday: Number(m.weekday),
        ...(m.frequency === "days" ? { days: [...m.days].sort() } : m.frequency === "cycle" ? { on: m.on, off: m.off, anchor: m.anchor } : {}),
        start: old && old.start < start ? old.start : start,
        end: old && !old.end ? undefined : m.end && old && old.end > m.end ? old.end : m.end,
      });
    }
  }
  // A daily slot already covers a weekly or every-other-day one at the same time.
  for (const s of [...slots.values()])
    if (s.frequency !== "daily" && slots.has(`daily-${s.time}`) && !slots.get(`daily-${s.time}`).end)
      slots.delete(s.key);
  return [...slots.values()].sort((a, b) => a.time.localeCompare(b.time));
}
// A short course must not keep alerting after its last day.
const until = (s) =>
  s.end ? ";UNTIL=" + (londonInstant(s.end, s.time)?.toISOString() || s.end + "T23:59:59").replace(/[-:]/g, "").slice(0, 15) + "Z" : "";
export function buildCalendar(state, today = dayKey(), stamp = new Date()) {
  const slots = reminderSlots(state, today);
  const dt = stamp.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PillPal//Medicine reminders//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:" + ZONE,
    "BEGIN:DAYLIGHT",
    "TZOFFSETFROM:+0000",
    "TZOFFSETTO:+0100",
    "TZNAME:BST",
    "DTSTART:19700329T010000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:+0100",
    "TZOFFSETTO:+0000",
    "TZNAME:GMT",
    "DTSTART:19701025T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];
  // A calendar cannot say "21 days on, 7 off", so each day on becomes its own event, repeated every 28 days.
  const events = slots.flatMap((s) => {
    if (s.frequency !== "cycle") return [s];
    const out = [];
    for (let i = 0; i < s.on + s.off + Math.max(0, daysApart(s.start, s.anchor)); i++) {
      const start = shiftDay(s.start, i), day = cycleDay(s, start);
      if (day && !(s.end && start > s.end) && !out.some((x) => x.day === day)) out.push({ ...s, start, day, key: s.key + "-" + day });
    }
    return out;
  });
  for (const s of events) {
    let start = s.start;
    if (s.frequency === "weekly" || s.frequency === "days")
      for (let i = 0; i < 7; i++) {
        const d = shiftDay(s.start, i);
        if (new Date(d + "T12:00:00Z").getUTCDay() === s.weekday || (s.frequency === "days" && s.days.includes(new Date(d + "T12:00:00Z").getUTCDay()))) {
          start = d;
          break;
        }
      }
    const hhmm = s.time.replace(":", "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:pillpal-${s.key.replace(":", "")}@pillpal.app`,
      "DTSTAMP:" + dt,
      `DTSTART;TZID=${ZONE}:${start.replace(/-/g, "")}T${hhmm}00`,
      "DURATION:PT5M",
      (s.frequency === "weekly"
        ? "RRULE:FREQ=WEEKLY;BYDAY=" + DAYS[s.weekday]
        : s.frequency === "days"
        ? "RRULE:FREQ=WEEKLY;BYDAY=" + s.days.map((d) => DAYS[d]).join()
        : s.frequency === "cycle"
        ? "RRULE:FREQ=DAILY;INTERVAL=" + (s.on + s.off)
        : s.frequency === "alternate"
          ? "RRULE:FREQ=DAILY;INTERVAL=2"
          : "RRULE:FREQ=DAILY") + until(s),
      "SUMMARY:PillPal: time for your medicines",
      "DESCRIPTION:Open PillPal and tick what you have taken.",
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:PillPal: time for your medicines",
      "TRIGGER:PT0M",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return { count: slots.length, text: lines.join("\r\n") + "\r\n" };
}
export { pad };
