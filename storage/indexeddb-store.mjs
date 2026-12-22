import {envelopeValid} from './vault.mjs?v=42';
// Browser ciphertext storage. This module never accepts keys or plaintext app state.
export function createIndexedDBStore({indexedDB=globalThis.indexedDB,name='pillpal-vaults'}={}) {
  let database;
  const open=()=>{
    if(database)return database;
    const attempt=new Promise((resolve,reject)=>{
    if(!indexedDB) {reject(Error('Device storage unavailable'));return}
    let failed=false;
    const request=indexedDB.open(name,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('vaults');
    request.onerror=()=>{failed=true;reject(Error('Device storage could not open'))};
    request.onblocked=()=>{failed=true;reject(Error('Close older PillPal tabs to update storage'))};
    request.onsuccess=()=>{const db=request.result;if(failed){db.close();return}db.onversionchange=()=>{db.close();database=null};resolve(db)};
    });
    database=attempt;
    attempt.catch(()=>{if(database===attempt)database=null});
    return attempt;
  };
  return {
    async get(account) {
      const db=await open();
      return new Promise((resolve,reject)=>{
        const tx=db.transaction('vaults','readonly');
        const request=tx.objectStore('vaults').get(account);
        tx.oncomplete=()=>resolve(request.result??null);
        tx.onabort=tx.onerror=()=>reject(Error('Saved vault could not be read'));
      });
    },
    async remove(account) {
      const db=await open();
      return new Promise((resolve,reject)=>{
        const tx=db.transaction('vaults','readwrite');
        tx.objectStore('vaults').delete(account);
        tx.oncomplete=()=>resolve();
        tx.onabort=tx.onerror=()=>reject(Error('Protected plan could not be erased'));
      });
    },
    async close() {if(database){const db=await database;db.close();database=null}},
    async compareAndSet(account,expectedRevision,value) {
      if(!envelopeValid(value)) throw Error('Only encrypted vault envelopes may be saved');
      const db=await open();
      return new Promise((resolve,reject)=>{
        const tx=db.transaction('vaults','readwrite');
        const storage=tx.objectStore('vaults');
        const request=storage.get(account);
        let changed=false;
        request.onsuccess=()=>{
          if (expectedRevision===null ? request.result!==undefined : request.result?.revision!==expectedRevision) return;
          storage.put(value,account);changed=true;
        };
        tx.oncomplete=()=>resolve(changed);
        tx.onabort=tx.onerror=()=>reject(Error('Changes could not be saved'));
      });
    }
  };
}
