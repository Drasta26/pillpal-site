import {openVault} from './vault.mjs?v=44';
import {validState} from '../model.mjs?v=44';
import {validOrderReminder} from '../care-model.mjs?v=44';
const validate=state=>validState(state)&&state.medicines.every(m=>validOrderReminder(m.orderReminder));

// The caller supplies an authenticated account ID, never an email typed into a local form.
// Unlocking a different account always locks the previous session first.
export function createPlanSession({store,crypto=globalThis.crypto}) {
  let generation=0,active=null,account=null;
  return {
    async unlock(nextAccount,acquireKey) {
      this.lock();
      const task=generation;
      const key=await acquireKey();
      if(task!==generation) throw Error('Account changed during unlock');
      const candidate=openVault({account:nextAccount,key,store,validate,crypto});
      try {
        const data=await candidate.load();
        if(task!==generation) throw Error('Account changed during unlock');
        active=candidate;account=nextAccount;
        return data;
      }catch(error){candidate.lock();throw error}
    },
    async save(state) {
      if(!active) throw Error('Unlock a local medicine plan first');
      return active.save(state);
    },
    lock() {generation++;active?.lock();active=null;account=null},
    get account() {return account},
    get locked() {return !active}
  };
}
