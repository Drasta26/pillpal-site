const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal:true});
const MAX_BYTES = 16 * 1024 * 1024;
const aad = (account, revision) => encoder.encode(`PillPal:v1:${account}:${revision}`);
const bytes = value => Array.isArray(value) && value.every(n=>Number.isInteger(n)&&n>=0&&n<=255);

export function envelopeValid(value) {
    return value && Object.keys(value).sort().join(',')==='ciphertext,iv,revision,version' && value.version===1 && Number.isSafeInteger(value.revision) && value.revision>0 &&
      bytes(value.iv) && value.iv.length===12 && bytes(value.ciphertext) &&
      value.ciphertext.length>=16 && value.ciphertext.length<=MAX_BYTES+16;
  }

// Keys are supplied by the platform unlock layer, never stored beside ciphertext.
// The store must implement atomic compareAndSet(account, expectedRevision, envelope).
export function openVault({account, key, store, validate, crypto=globalThis.crypto}) {
  if (typeof account!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(account)) throw Error('Invalid account scope');
  if (!crypto?.subtle || key?.type!=='secret' || key.extractable ||
      key.algorithm?.name!=='AES-GCM' || key.algorithm.length!==256 ||
      !key.usages.includes('encrypt') || !key.usages.includes('decrypt')) throw Error('Protected key required');
  if (typeof validate!=='function') throw Error('State validator required');
  let active = true;
  let revision = null;
  let loaded = false;
  let queue = Promise.resolve();
  const check = () => {if(!active) throw Error('Vault locked')};
  return {
    load() {
      check();
      const operation=queue.then(async()=>{
      check();loaded=false;
      const record = await store.get(account);
      check();
      if (record===null) {revision=null;loaded=true;return null}
      if (!envelopeValid(record)) throw Error('Saved vault is unreadable');
      let value;
      try {
        const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(record.iv),
          additionalData:aad(account,record.revision),tagLength:128},key,new Uint8Array(record.ciphertext));
        check();
        value=JSON.parse(decoder.decode(plain));
      } catch {check();throw Error('Unable to unlock saved vault')}
      if (!validate(value)) throw Error('Saved medicine data is invalid');
      revision=record.revision;loaded=true;
      return value;
      });
      queue=operation.catch(()=>{});
      return operation;
    },
    save(value) {
      check();
      if (!loaded) throw Error('Load the saved vault before writing');
      if (!validate(value)) throw Error('Invalid medicine data');
      // Capture now: caller mutation must not change a queued save.
      const plain=encoder.encode(JSON.stringify(value));
      if (plain.byteLength>MAX_BYTES) throw Error('Medicine data exceeds storage limit');
      const operation=queue.then(async()=>{
        check();
        if(!loaded)throw Error('Reload the vault after a save conflict');
        const next=(revision??0)+1;
        if (!Number.isSafeInteger(next)) throw Error('Vault revision exhausted');
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(account,next),tagLength:128},key,plain);
        check();
        const changed=await store.compareAndSet(account,revision,
          {version:1,revision:next,iv:Array.from(iv),ciphertext:Array.from(new Uint8Array(cipher))});
        check();
        if (!changed) {loaded=false;throw Error('Saved data changed in another session; reload before saving')}
        revision=next;
      });
      queue=operation.catch(()=>{});
      return operation;
    },
    lock() {active=false;key=null;loaded=false},
    get locked() {return !active}
  };
}
