// Account-access policy only. Callers must supply verified account state, never a stored boolean.
// Activation remains disabled until real login and protected local-plan ownership are integrated.
export const guestAccessPolicy=Object.freeze({days:28,reminderDays:Object.freeze([7,14,21]),active:false});
const DAY=86400000;
function timestamp(value){return Number.isSafeInteger(value)&&value>=0}
export function startGuestAccess(now){
  if(!timestamp(now))throw Error('Invalid start time');
  return {version:1,startedAt:now,lastSeenAt:now,lastReminderWeek:0};
}
export function validGuestAccess(value){
  return !!value&&value.version===1&&timestamp(value.startedAt)&&timestamp(value.lastSeenAt)&&value.lastSeenAt>=value.startedAt&&Number.isInteger(value.lastReminderWeek)&&value.lastReminderWeek>=0&&value.lastReminderWeek<=3;
}
export function evaluateGuestAccess(record,{now,verifiedSignedIn=false,active=guestAccessPolicy.active}={}){
  if(!timestamp(now))throw Error('Invalid current time');
  if(!active)return {status:'inactive',reminderWeek:null,record};
  if(!validGuestAccess(record))return {status:'recovery-required',reminderWeek:null,record};
  // A backwards clock change must not restore already elapsed access.
  const effectiveNow=Math.max(now,record.lastSeenAt);
  const next={...record,lastSeenAt:effectiveNow};
  const elapsed=effectiveNow-record.startedAt;
  const daysRemaining=Math.max(0,Math.ceil((28*DAY-elapsed)/DAY));
  if(verifiedSignedIn===true)return {status:'signed-in',reminderWeek:null,daysRemaining,record:next};
  if(elapsed>=28*DAY)return {status:'login-required',reminderWeek:null,daysRemaining:0,record:next};
  const week=Math.min(3,Math.floor(elapsed/(7*DAY)));
  return {status:'guest',reminderWeek:week>record.lastReminderWeek?week:null,daysRemaining,record:next};
}
export function acknowledgeGuestReminder(record,week){
  if(!validGuestAccess(record)||!Number.isInteger(week)||week<1||week>3)throw Error('Invalid reminder');
  const reached=Math.floor((record.lastSeenAt-record.startedAt)/(7*DAY));
  if(week>reached)throw Error('Reminder is not due');
  return {...record,lastReminderWeek:Math.max(record.lastReminderWeek,week)};
}
