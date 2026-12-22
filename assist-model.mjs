import {dayKey,localTime,shiftDay,doses,recordFor} from './model.mjs?v=42';
import {orderItems} from './care-model.mjs?v=42';
// Labels start with the pack size ("28 Metformin 500mg tablets"). It is not part of the name.
const PACK=/^(\d{1,3})\s*x?\s+(?=[a-z])/i;
// Directions often run over several lines ("...in the morning / and TWO at night"). Losing a line could hide a dose.
const CONTINUES=/^(and|then|with|or|for|at|in|on|to|up to|after|before|when|as|if|until|except|daily|once|twice|three|four|five|every|each|a day|times|morning|night|needed|required|weekly|days?)\b/i;
function joinDirections(lines,i){let out=lines[i];for(let n=i+1;n<lines.length&&n<=i+4;n++){if(!/^[a-z(]/.test(lines[n])&&!CONTINUES.test(lines[n]))break;out+=' '+lines[n]}return out}
export function extractLabelDraft(text){
 const lines=String(text).replace(/\r/g,'').split('\n').map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
 const unit=/\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|micrograms?|grams?|ml|units?|%)\b/i;
 const instruction=/^(?:take|apply|use|inhale|instil|instill|inject|swallow|dissolve|chew)\b/i;
 const candidates=[...new Set(lines.filter(x=>unit.test(x)&&!instruction.test(x)&&!/(?:batch|expiry|expires|phone|tel:|address|patient|dispensed|manufactur)/i.test(x)&&x.length<=100))].slice(0,6);
 const directionLines=lines.map((x,n)=>instruction.test(x)?joinDirections(lines,n):null).filter(Boolean);
 // Too long to hold whole: leave it blank rather than cut off part of the directions.
 const directions=directionLines.length===1&&directionLines[0].length<=140?directionLines[0]:'',plan=scheduleFromDirections(directions);return {name:candidates.length===1?candidates[0].replace(PACK,''):'',packCount:candidates.length===1?Number(candidates[0].match(PACK)?.[1])||0:0,directions,candidates,frequency:plan?.frequency||'',times:plan?.times?.length?plan.times:[''],weekday:plan?.weekday,days:plan?.days,on:plan?.on,off:plan?.off,cue:'',plan,warnings:[...(candidates.length!==1?['Choose the medicine name from the label.']:[]),...(!directions?['Enter the directions from your prescription label.']:[]),'Check every digit, strength and unit. Image recognition can be wrong.']};
}
const numbers={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50};
export function parseSpokenTimes(text){
 let s=String(text).toLowerCase().replace(/\ba\.?\s*m\.?\b/g,'am').replace(/\bp\.?\s*m\.?\b/g,'pm').replace(/\b(?:at|please)\b/g,'').trim();
 s=s.replace(/\b([a-z]+)\b/g,(m)=>m in numbers?String(numbers[m]):m).replace(/(20|30|40|50)\s+([1-9])\b/g,(_,a,b)=>String(Number(a)+Number(b)));
 const parts=s.split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean);if(parts.length<1||parts.length>6)return null;
 const out=[];for(const part of parts){let hour,minute,period;
 const full=part.trim().match(/^(\d{1,2})(?:(?::|\s)(\d{1,2}))?\s*(am|pm)[.]?$/);const military=part.trim().match(/^(\d{1,2}):(\d{2})$/);
 if(full){hour=Number(full[1]);minute=Number(full[2]||0);period=full[3];if(hour<1||hour>12||minute>59)return null;hour=hour%12+(period==='pm'?12:0)}else if(military){hour=Number(military[1]);minute=Number(military[2]);if(hour>23||minute>59)return null}else return null;
 out.push(String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0'))}
 return new Set(out).size===out.length?out.sort():null;
}
export function parseSpokenFrequency(text){const s=String(text).toLowerCase().trim().replace(/[.!]$/,'');if(/\b(as needed|when needed|when i need( it)?|when required|prn)\b/.test(s))return {frequency:'asneeded',weekday:1};if(/\b(every other|alternate)\b/.test(s))return /\b(every other day|alternate days?)\b/.test(s)?{frequency:'alternate',weekday:1}:null;if(/^((once|twice|(two|three|four|five|six|[1-6]) times) (a day|daily|every day)|daily|every day|each day)$/.test(s)){const n=s.match(/^(once|twice|two|three|four|five|six|[1-6])\b/);return {frequency:'daily',weekday:1,...(n?{count:W[n[1]]??Number(n[1])}:{})}}const days=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];const matches=days.filter(d=>new RegExp('\\b'+d+'s?\\b').test(s));if(/\bexcept\b/.test(s))return matches.length===1&&/\b(every|each) day\b|\bdaily\b/.test(s)?{frequency:'days',weekday:1,days:[0,1,2,3,4,5,6].filter(d=>d!==days.indexOf(matches[0]))}:null;if(matches.length>1&&matches.length<7&&!/\b(to|through|until|except|or|not|other|second|third)\b/.test(s))return {frequency:'days',weekday:1,days:matches.map(d=>days.indexOf(d))};if(matches.length===1&&/weekly|every|once a week/.test(s))return {frequency:'weekly',weekday:days.indexOf(matches[0])};return null}
export function londonInstant(date,time){const desired=new Date(date+'T'+time+':00Z');let out=desired;for(let i=0;i<3;i++){const seenDate=dayKey(out),seenTime=localTime(out);const seen=new Date(seenDate+'T'+seenTime+':00Z');const diff=desired-seen;if(!diff)return out;out=new Date(out.getTime()+diff)}return dayKey(out)===date&&localTime(out)===time?out:null}
export function reminderOccurrences(state,now=new Date(),days=30){const today=dayKey(now),map=new Map();let omitted=0;for(let i=0;i<days;i++){const date=shiftDay(today,i);for(const d of doses(state,date)){if(recordFor(state,d.id))continue;const instant=londonInstant(date,d.time);if(!instant){omitted++;continue}if(instant<=now)continue;const key=instant.toISOString();if(!map.has(key))map.set(key,{date,time:d.time,at:key,doseIds:[]});map.get(key).doseIds.push(d.id)}}return {items:[...map.values()].sort((a,b)=>a.at.localeCompare(b.at)),omitted}}
export function buildNativeNotifications(state,now=new Date()){
 const plan=reminderOccurrences(state,now,30),orders=new Map();let orderOmitted=0;
 for(const o of orderItems(state).filter(o=>o.status==='planned')){let date=o.date<dayKey(now)?dayKey(now):o.date;let at=londonInstant(date,o.time);if(!at){orderOmitted++;continue}if(at<=now)at=londonInstant(shiftDay(dayKey(now),1),o.time);if(at)orders.set(at.toISOString(),at)}
 const orderDates=[...orders.values()].sort((a,b)=>a-b).slice(0,30),chosen=plan.items.slice(0,60-orderDates.length);
 const notifications=chosen.map((item,i)=>({id:710000+i,title:'PillPal · medicine reminder',body:'Your medicine routine is ready to check.',schedule:{at:new Date(item.at),allowWhileIdle:true},extra:{steady:true,kind:'medicine'}}));
 orderDates.forEach((at,i)=>notifications.push({id:710060+i,title:'PillPal · time to order',body:'Check your medicine order reminder in PillPal.',schedule:{at,allowWhileIdle:true},extra:{steady:true,kind:'order'}}));
 return {notifications,last:chosen.at(-1)?.at,omitted:plan.omitted+orderOmitted,truncated:plan.items.length>chosen.length,doseCount:chosen.length,orderCount:orderDates.length};
}

// ---------- Label directions -> suggested schedule ----------
// Reads only HOW OFTEN from the label wording. It never reads or changes the dose.
// Returns null when the wording is unclear, so the person chooses instead. A blank is always
// safer than a wrong guess: "five times a day" must never become "once a day".
const W = { once: 1, one: 1, twice: 2, two: 2, thrice: 3, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14, "twenty four": 24, "twenty eight": 28 };
const NUM = "(\\d{1,3}|once|one|twice|two|thrice|three|four|five|six|seven|eight|nine|ten|twelve|fourteen|twenty four|twenty eight)";
const num = (x) => W[x] ?? Number(x);
const DEFAULT_TIMES = { 1: ["08:00"], 2: ["08:00", "20:00"], 3: ["08:00", "14:00", "20:00"], 4: ["08:00", "12:00", "16:00", "20:00"], 5: ["07:00", "11:00", "15:00", "19:00", "23:00"], 6: ["07:00", "10:00", "13:00", "16:00", "19:00", "22:00"] };
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const PARTS = [
  [/ (mornings?|breakfast) /, "08:00"],
  [/ (midday|noon|lunch|lunchtime|dinnertime) /, "13:00"],
  [/ (teatime|tea time) /, "17:00"],
  [/ (evenings?|evening meal|supper) /, "18:00"],
  [/ (nights?|night time|nightly) /, "22:00"],
  [/ (bedtime|bed time|before bed) /, "22:00"],
];
const CHANGING = / (then|except|increas\w*|reduc\w*|decreas\w*|titrat\w*|stop after|stop for|break|week off|days off) /;
const dayName = (i) => DAYS[i][0].toUpperCase() + DAYS[i].slice(1);
function clockTimes(text) {
  const out = [];
  for (const m of String(text).toLowerCase().matchAll(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\b/g)) {
    const h = Number(m[1]), min = Number(m[2] || 0);
    if (h < 1 || h > 12 || min > 59) continue;
    out.push(String((h % 12) + (m[3] === "p" ? 12 : 0)).padStart(2, "0") + ":" + String(min).padStart(2, "0"));
  }
  return [...new Set(out)].sort();
}
// { plan } when clear, or { why } with a short reason to show, or {} when nothing about timing was found.
function readDirections(text) {
  const s = " " + String(text || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ") + " ";
  if (!s.trim()) return {};
  const course = s.match(new RegExp(` for ${NUM} (day|week)s? `));
  const length = course ? num(course[1]) * (course[2] === "week" ? 7 : 1) : 0;
  const courseDays = length >= 1 && length <= 365 ? length : undefined;
  const out = (o, label) => ({ plan: { ...o, label, ...(courseDays ? { courseDays } : {}) } });
  if (/ (when required|when needed|as needed|as required|if needed|if required|when necessary|if necessary|prn) /.test(s)) return out({ frequency: "asneeded", times: [] }, "Only when you need it");
  const named = DAYS.map((d, i) => (new RegExp(` ${d}s? `).test(s) ? i : -1)).filter((i) => i >= 0);
  // "...for 21 days, then a 7 day break": days on, then days off. The person gives the first day.
  const cycle = s.match(new RegExp(` for ${NUM} (day|week)s? (?:and |then |followed by )+(?:stop |a |have a |take a |no tablets |none )*(?:for )?${NUM} (day|week)s? (?:break|off|rest|free|gap)?`)) || s.match(new RegExp(` ${NUM} (day|week)s? on (?:and |then )*${NUM} (day|week)s? off `));
  if (cycle && / (stop|break|off|rest|free|gap|no tablets|none) /.test(s) && !/ (increas|reduc|decreas|titrat)/.test(s) && s.split(" then ").length <= 2) {
    const on = num(cycle[1]) * (cycle[2] === "week" ? 7 : 1), off = num(cycle[3]) * (cycle[4] === "week" ? 7 : 1);
    const inner = readDirections(s.slice(0, cycle.index) + " daily").plan;
    if (inner?.frequency === "daily" && on <= 365 && off <= 365) return { plan: { frequency: "cycle", on, off, times: inner.times, label: `${on} days on, then ${off} days off` } };
  }
  // "daily except Wednesday": every day but that one.
  const except = s.match(/ except (?:on |for )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s? /);
  if (except && named.length === 1) {
    const inner = readDirections(s.slice(0, except.index) + " ").plan;
    if (inner?.frequency === "daily" && !inner.courseDays) return { plan: { frequency: "days", days: [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== named[0]), times: inner.times, label: "Every day except " + dayName(named[0]) } };
  }
  if (/ except (on )?(the )?(day|methotrexate)/.test(s)) return { why: "Choose “Set days of the week”, then tick every day except that one." };
  if (CHANGING.test(s)) return { why: "These directions change from day to day. PillPal cannot fill that in." };
  if (/ up to /.test(s) || new RegExp(` ${NUM} (to|or) ${NUM} times `).test(s)) return { why: "“Up to” or a range can mean only when you need it. If you are not sure, ask your pharmacist." };
  const days = named.map((i) => DAYS[i]);
  if (/ (every other|alternate|every second|every 2nd) (day|night|morning|evening)s? /.test(s)) return out({ frequency: "alternate", times: [/ (night|evening)s? /.test(s) ? "20:00" : "08:00"] }, "Every other day");
  if (/ (every other|alternate|every second) /.test(s) || / (fortnight\w*|month|monthly) /.test(s)) return { why: "PillPal cannot plan this pattern yet." };
  const spaced = s.match(new RegExp(` every ${NUM} (day|week|month)s? `));
  const aWeek = s.match(new RegExp(` ${NUM} (?:times )?(?:a|per|each|every) week `)) || s.match(/ (once|twice) weekly /);
  const perWeekOver = aWeek && num(aWeek[1]) >= 7;
  if ((spaced && !(num(spaced[1]) === 7 && spaced[2] === "day")) || perWeekOver) return { why: "PillPal cannot plan this pattern yet." };
  const perWeek = aWeek ? num(aWeek[1]) : 0;
  if (days.length > 1 || (perWeek > 1 && perWeek < 7)) {
    if (/ and (one|two|three|four|five|six|half|\d+) .*(sun|mon|tues|wednes|thurs|fri|satur)day/.test(s) || / (to|through|until) (sun|mon|tues|wednes|thurs|fri|satur)day/.test(s) || (days.length && perWeek && days.length !== perWeek)) return { why: "The days on this label are not clear to PillPal. Choose “Set days of the week” and tick them." };
    const c = s.match(new RegExp(` ${NUM} (?:times )?(?:a|per|each|every) day `)) || s.match(/ (once|twice|thrice) daily /) || s.match(new RegExp(` ${NUM} times daily `));
    const n = c ? num(c[1]) : 1, clock = clockTimes(text);
    if (n > 6 || (clock.length && c && clock.length !== n)) return { why: "The times on this label are not clear to PillPal." };
    return out({ frequency: "days", ...(days.length ? { days: named } : {}), times: clock.length ? clock : DEFAULT_TIMES[n] }, days.length ? named.map(dayName).join(", ") : `${perWeek} days a week`);
  }
  const daily = / (daily|a day|per day|each day|every day) /.test(s);
  if (spaced || aWeek || / (weekly|every week|each week) /.test(s) || (days.length && !daily && new RegExp(` (every|each|on) ${days[0]}s? `).test(s))) {
    const d = days.length ? DAYS.indexOf(days[0]) : undefined;
    return out({ frequency: "weekly", times: ["08:00"], ...(d === undefined ? {} : { weekday: d }) }, "Once a week" + (d === undefined ? "" : " on " + DAYS[d][0].toUpperCase() + DAYS[d].slice(1)));
  }
  if (days.length) return { why: "The label names a day of the week. Please choose how often yourself." };
  let n = null;
  const counted = s.match(new RegExp(` ${NUM} (?:times )?(?:a|per|each|every) day `)) || s.match(new RegExp(` ${NUM} times daily `)) || s.match(/ (once|twice|thrice) daily /);
  const hours = s.match(new RegExp(` every ${NUM} (?:hours|hourly) `)) || s.match(new RegExp(` ${NUM} hourly `));
  if (counted) n = num(counted[1]);
  else if (hours) { n = 24 / num(hours[1]); if (!Number.isInteger(n)) return { why: "PillPal cannot plan this pattern yet." }; }
  else if (/ (every hour|hourly) /.test(s)) n = 24;
  else if (/ (bd|bid|b d) /.test(s)) n = 2;
  else if (/ (tds|tid|t d s) /.test(s)) n = 3;
  else if (/ (qds|qid|q d s) /.test(s)) n = 4;
  if (n > 6) return { why: "This is more than 6 times a day, and PillPal can plan up to 6. Please ask your pharmacist how best to keep track." };
  const clock = clockTimes(text), parts = [...new Set(PARTS.filter(([re]) => re.test(s)).map(([, t]) => t))].sort();
  // "Every 8 hours" means evenly spread, unlike "3 times a day".
  const EVEN = { 2: ["08:00", "20:00"], 3: ["07:00", "15:00", "23:00"], 4: ["00:00", "06:00", "12:00", "18:00"], 6: ["02:00", "06:00", "10:00", "14:00", "18:00", "22:00"] };
  let times;
  if (clock.length) times = clock;
  else if (parts.length > 1) times = parts.length === 2 && parts[0] === "08:00" && parts[1] === "22:00" && !/ bed ?time | before bed /.test(s) ? DEFAULT_TIMES[2] : parts;
  else if (parts.length && (n === null || n === 1)) times = parts;
  else if (n !== null) times = hours && EVEN[n] ? EVEN[n] : DEFAULT_TIMES[n];
  else if (daily || / od /.test(s)) times = DEFAULT_TIMES[1];
  if (!times) return {};
  // The words and the times must agree ("twice a day" with three times of day is unclear).
  if (times.length > 6 || (n !== null && n !== times.length)) return { why: "The times on this label are not clear to PillPal." };
  const words = { 1: "Once a day", 2: "Twice a day", 3: "3 times a day", 4: "4 times a day", 5: "5 times a day", 6: "6 times a day" };
  return out({ frequency: "daily", times }, words[times.length] + " at " + times.join(", "));
}
export const scheduleFromDirections = (text) => readDirections(text).plan || null;
export const directionsNote = (text) => readDirections(text).why || "";
