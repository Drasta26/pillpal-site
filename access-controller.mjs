import {startGuestAccess,evaluateGuestAccess,acknowledgeGuestReminder} from './guest-access.mjs?v=43';
export const ACCESS_KEY='pillpal-guest-access-v1';
// Stores timing only, never an email, token or medicine. Web Locks serialize tabs.
export function createAccessController({active=false,storage=globalThis.localStorage,locks=globalThis.navigator?.locks,now=Date.now,isSignedIn=()=>false}={}){
 let current={status:active?'loading':'inactive',reminderWeek:null},epoch=0;
 const errorState=()=>({status:'storage-unavailable',reminderWeek:null});
 async function transaction(ack){
  if(!active)return current;
  const operation=++epoch;
  if(!locks?.request){current=errorState();return current}
  try{
   const result=await locks.request(ACCESS_KEY,async()=>{
    const raw=storage.getItem(ACCESS_KEY);
    let record;
    try{record=raw===null?startGuestAccess(now()):JSON.parse(raw)}catch{return {status:'recovery-required',reminderWeek:null}}
    let result=evaluateGuestAccess(record,{now:now(),verifiedSignedIn:isSignedIn()===true,active:true});
    if(result.status==='recovery-required')return result;
    if(ack===0&&result.status==='guest')result.record={...result.record,introSeen:true};
    if(ack!==undefined&&ack!==0&&result.status==='guest'&&result.reminderWeek===ack){
     result=evaluateGuestAccess(acknowledgeGuestReminder(result.record,ack),{now:now(),verifiedSignedIn:isSignedIn()===true,active:true});
    }
    const encoded=JSON.stringify(result.record);
    storage.setItem(ACCESS_KEY,encoded);
    if(storage.getItem(ACCESS_KEY)!==encoded)throw Error('Access timing could not be saved');
    return result;
   });
   if(operation===epoch)current=result;
  }catch{if(operation===epoch)current=errorState()}
  return current;
 }
 return {get active(){return active},get current(){return current},get allowed(){return ['inactive','guest','signed-in'].includes(current.status)},refresh:()=>transaction(),acknowledge:week=>transaction(week)};
}
