import {dayKey,localTime,shiftDay,doses,recordFor} from './model.mjs';
import {orderItems} from './care-model.mjs';
export function extractLabelDraft(text){
 const lines=String(text).replace(/\r/g,'').split('\n').map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
 const unit=/\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|micrograms?|grams?|ml|units?|%)\b/i;
 const instruction=/^(?:take|apply|use|inhale|instil|instill|inject|swallow|dissolve|chew)\b/i;
 const candidates=[...new Set(lines.filter(x=>unit.test(x)&&!instruction.test(x)&&!/(?:batch|expiry|expires|phone|tel:|address|patient|dispensed|manufactur)/i.test(x)&&x.length<=100))].slice(0,6);
 const directionLines=lines.map((x,i)=>instruction.test(x)&&x.length<=200?(/\b(a day|daily|times|every|night|morning|evening|bedtime|needed|required|weekly|week)\b/i.test(x)||!lines[i+1]||!/\b(a day|daily|times|every|night|morning|evening|bedtime|needed|required|weekly|week|for \d+ days?)\b/i.test(lines[i+1])?x:x+' '+lines[i+1]).slice(0,140):null).filter(Boolean);
 const directions=directionLines.length===1?directionLines[0]:'',plan=scheduleFromDirections(directions);return {name:candidates.length===1?candidates[0]:'',directions,candidates,frequency:plan?.frequency||'',times:plan?.times?.length?plan.times:[''],weekday:plan?.weekday??1,cue:'',plan,warnings:[...(candidates.length!==1?['Choose the medicine name from the label.']:[]),...(directionLines.length!==1?['Enter the directions from your prescription label.']:[]),'Check every digit, strength and unit. Image recognition can be wrong.']};
}
const numbers={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50};
export function parseSpokenTimes(text){
 let s=String(text).toLowerCase().replace(/\ba\.?\s*m\.?\b/g,'am').replace(/\bp\.?\s*m\.?\b/g,'pm').replace(/\b(?:at|please)\b/g,'').trim();
 s=s.replace(/\b([a-z]+)\b/g,(m)=>m in numbers?String(numbers[m]):m).replace(/(20|30|40|50)\s+([1-9])\b/g,(_,a,b)=>String(Number(a)+Number(b)));
 const parts=s.split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean);if(parts.length<1||parts.length>2)return null;
 const out=[];for(const part of parts){let hour,minute,period;
 const full=part.trim().match(/^(\d{1,2})(?:(?::|\s)(\d{1,2}))?\s*(am|pm)[.]?$/);const military=part.trim().match(/^(\d{1,2}):(\d{2})$/);
 if(full){hour=Number(full[1]);minute=Number(full[2]||0);period=full[3];if(hour<1||hour>12||minute>59)return null;hour=hour%12+(period==='pm'?12:0)}else if(military){hour=Number(military[1]);minute=Number(military[2]);if(hour>23||minute>59)return null}else return null;
 out.push(String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0'))}
 return new Set(out).size===out.length?out.sort():null;
}
export function parseSpokenFrequency(text){const s=String(text).toLowerCase().trim().replace(/[.!]$/,'');if(/\b(as needed|when needed|when i need( it)?|when required|prn)\b/.test(s))return {frequency:'asneeded',weekday:1};if(/\b(every other|alternate)\b/.test(s))return /\b(every other day|alternate days?)\b/.test(s)?{frequency:'alternate',weekday:1}:null;if(/^(daily|every day|each day)$/.test(s))return {frequency:'daily',weekday:1};const days=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];const matches=days.filter(d=>new RegExp('\\b'+d+'\\b').test(s));if(matches.length===1&&/weekly|every|once a week/.test(s))return {frequency:'weekly',weekday:days.indexOf(matches[0])};return null}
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
// Returns null when the wording is unclear, so the person chooses instead.
const W = { once: 1, one: 1, twice: 2, two: 2, three: 3, thrice: 3, four: 4 };
const DEFAULT_TIMES = { 1: ["08:00"], 2: ["08:00", "20:00"], 3: ["08:00", "14:00", "20:00"], 4: ["08:00", "12:00", "16:00", "20:00"] };
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export function scheduleFromDirections(text) {
  const s = " " + String(text || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ") + " ";
  if (!s.trim()) return null;
  const course = s.match(/ for (\d{1,3}) days? /);
  const courseDays = course && Number(course[1]) >= 1 && Number(course[1]) <= 365 ? Number(course[1]) : undefined;
  const out = (o, label) => ({ ...o, label, ...(courseDays ? { courseDays } : {}) });
  if (/ (when required|when needed|as needed|as required|if needed|if required|prn) /.test(s)) return out({ frequency: "asneeded", times: [] }, "Only when you need it");
  if (/ (every other day|alternate days?|on alternate days) /.test(s)) return out({ frequency: "alternate", times: ["08:00"] }, "Every other day");
  if (/ (once a week|once weekly|every week|weekly) /.test(s)) {
    const d = DAYS.findIndex((x) => s.includes(" " + x));
    return out({ frequency: "weekly", times: ["08:00"], weekday: d >= 0 ? d : 1 }, "Once a week" + (d >= 0 ? " on " + DAYS[d][0].toUpperCase() + DAYS[d].slice(1) : ""));
  }
  let n = null;
  const m = s.match(/ (once|one|twice|two|three|thrice|four|[1-4]) (times? )?(a|per|each|every) day /) || s.match(/ (once|twice|thrice) daily /) || s.match(/ (three|four|[34]) times daily /);
  if (m) n = W[m[1]] || Number(m[1]);
  else if (/ (bd|bid|b d) /.test(s) || / morning and (at )?(night|evening|bedtime) /.test(s)) n = 2;
  else if (/ (tds|tid|t d s) /.test(s)) n = 3;
  else if (/ (qds|qid|q d s) /.test(s)) n = 4;
  else if (/ every 12 hours /.test(s)) n = 2;
  else if (/ every 8 hours /.test(s)) n = 3;
  else if (/ every 6 hours /.test(s)) n = 4;
  else if (/ (daily|each day|every day|a day|od|each morning|every morning|in the morning|each night|every night|at night|at bedtime|before bed|in the evening|each evening|every evening) /.test(s)) n = 1;
  if (!n || n < 1 || n > 4) return null;
  let times = DEFAULT_TIMES[n];
  if (n === 1) {
    if (/ (at night|each night|every night|at bedtime|before bed|night time|nightly) /.test(s)) times = ["22:00"];
    else if (/ (in the evening|each evening|every evening|with your evening meal|with evening meal) /.test(s)) times = ["18:00"];
    else if (/ (at lunchtime|at midday|with lunch) /.test(s)) times = ["13:00"];
  }
  const words = { 1: "Once a day", 2: "Twice a day", 3: "3 times a day", 4: "4 times a day" };
  return out({ frequency: "daily", times }, words[n] + " at " + times.join(", "));
}
