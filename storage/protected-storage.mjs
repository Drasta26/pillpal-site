import {assertPlanOwner,linkPlanOwner,preservePlanOwner} from './plan-ownership.mjs?v=44';
import {createIndexedDBStore} from './indexeddb-store.mjs?v=44';
import {openVault} from './vault.mjs?v=44';
import {webVaultKey} from './web-key.mjs?v=44';
import {validState} from '../model.mjs?v=44';
import {validOrderReminder} from '../care-model.mjs?v=44';
export const META_KEY='pillpal-local-vault-v1';
const LEGACY='steady-prototype-v1';
const validate=s=>validState(s)&&s.medicines.every(m=>validOrderReminder(m.orderReminder));
// Explicit device-local scope; this is not an authenticated account or cloud login.
export function createProtectedStorage({metadata=globalThis.localStorage,store=createIndexedDBStore(),crypto=globalThis.crypto,locks=globalThis.navigator?.locks,native=null}={}) {
  let vault=null,meta=null,fault=false,generation=0,owner=null,linking=false;
  try {const raw=metadata.getItem(META_KEY);if(raw){meta=JSON.parse(raw);if(meta.version!==1||!/^local-[a-f0-9-]+$/.test(meta.scope)||(meta.kind!=='native'&&(!Array.isArray(meta.salt)||meta.salt.length!==16)))throw Error('Invalid vault metadata')}}catch{fault=true}
  return {
    get erasing(){return meta?.erasing===true},get enabled(){return !!meta||fault},get locked(){return !vault},get needsPhrase(){return meta?meta.kind!=='native':!native?.available()},
    async create(phrase,state){
      if(!locks?.request)throw Error('This browser cannot safely create protected storage. Use a current browser.');
      const task=++generation;
      return locks.request('pillpal-local-vault-creation',async()=>{
        if(task!==generation)throw Error('Storage operation cancelled');
        if(metadata.getItem(META_KEY)!==null)throw Error('A protected plan already exists. Reload to unlock it.');
        return this.createLocked(phrase,structuredClone(state),task);
      });
    },
    async createLocked(phrase,state,task){
      if(this.enabled)throw Error('A protected plan already exists. Unlock it first.');
      const previous=metadata.getItem(LEGACY);
      const scope='local-'+crypto.randomUUID();
      const nativeMode=!!native?.available();
      const {key,salt}=nativeMode?{key:await native.key(scope,true),salt:null}:await webVaultKey(phrase,undefined,crypto);
      const candidateMeta={version:1,scope,salt,kind:nativeMode?'native':'phrase'};
      const candidate=openVault({account:candidateMeta.scope,key,store,validate,crypto});
      try {
        if(await candidate.load()!==null)throw Error('Storage scope already exists');
        await candidate.save(state);
        const verified=await candidate.load();
        if(JSON.stringify(verified)!==JSON.stringify(state))throw Error('Saved plan verification failed');
        if(metadata.getItem(LEGACY)!==previous)throw Error('Another tab changed the old plan. Reload before protecting it.');
        if(metadata.getItem(META_KEY)!==null)throw Error('Another tab created a protected plan. Reload to unlock it.');
        if(task!==generation)throw Error('Storage operation cancelled');
        metadata.setItem(META_KEY,JSON.stringify(candidateMeta));
        meta=candidateMeta;vault=candidate;owner=state.accountOwner??null;
        // A failed cleanup retains the recoverable old copy and reports the issue.
        if(previous!==null)metadata.removeItem(LEGACY);
      }catch(error){if(vault!==candidate)candidate.lock();throw error}
    },
    async unlock(phrase,userId=null){
      if(meta?.erasing)throw Error('Finish the requested erasure before opening a plan');
      if(fault||!meta)throw Error('Protected plan metadata is unavailable. The saved copy has been preserved.');
      const task=++generation;
      if(meta.kind==='native'&&!native?.available())throw Error('This plan requires its original phone key');
      const {key}=meta.kind==='native'?{key:await native.key(meta.scope,false)}:await webVaultKey(phrase,meta.salt,crypto);
      const candidate=openVault({account:meta.scope,key,store,validate,crypto});
      try{const value=await candidate.load();if(!value)throw Error('Saved plan is missing; no replacement has been created.');if(task!==generation)throw Error('Unlock cancelled');assertPlanOwner(value,userId);vault?.lock();vault=candidate;owner=value.accountOwner??null;return value}catch(error){candidate.lock();throw error}
    },
    save(state,userId=null){if(!vault)return Promise.reject(Error('Unlock your saved plan first'));if(linking)return Promise.reject(Error('Wait for plan linking to finish'));try{return vault.save(preservePlanOwner(owner?{accountOwner:owner}:{},state,userId))}catch(error){return Promise.reject(error)}},
    async linkOwner(userId){if(!vault)throw Error('Unlock your saved plan first');if(linking)throw Error('Plan linking is in progress');linking=true;const current=vault,task=generation;try{const previous=await current.load();if(task!==generation||current!==vault)throw Error('Plan linking cancelled');const next=linkPlanOwner(previous,userId);await current.save(next);if(task!==generation||current!==vault)throw Error('Plan linking cancelled');owner=userId;return next}finally{linking=false}},
    lock(){generation++;vault?.lock();vault=null;owner=null},
    async erase(){
      if(!meta||(!vault&&!meta.erasing))throw Error('Unlock the saved plan before erasing it');
      if(!meta.erasing){
        // Drain writes before recording an explicit, recoverable deletion intent.
        await vault.load();
        const tombstone={...meta,erasing:true};
        metadata.setItem(META_KEY,JSON.stringify(tombstone));
        meta=tombstone;this.lock();
      }
      metadata.removeItem(LEGACY);
      await store.remove(meta.scope);
      if(meta.kind==='native')await native.remove(meta.scope);
      metadata.removeItem(META_KEY);
      this.lock();meta=null;fault=false;
    }
  };
}
