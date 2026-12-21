let queue=Promise.resolve();
// Never invoke the plugin's unencrypted web implementation.
export function nativeVaultKey({account,create=false,secure,isNative,crypto=globalThis.crypto}) {
  if (!isNative) return Promise.reject(Error('Native secure storage is unavailable'));
  if (typeof account!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(account)) return Promise.reject(Error('Invalid account scope'));
  const operation=queue.then(async()=>{
    await secure.setKeyPrefix('pillpal.localkeys.v1.');
    await secure.setSynchronize(false);
    const id=`account-${account}`;
    let encoded=await secure.get(id,false,false);
    if(encoded===null){
      if(!create) throw Error('Device key is missing; existing data cannot be unlocked');
      const generated=crypto.getRandomValues(new Uint8Array(32));
      try {encoded=btoa(String.fromCharCode(...generated))} finally {generated.fill(0)}
      // iOS whenUnlockedThisDeviceOnly (1); explicitly no iCloud synchronisation.
      await secure.set(id,encoded,false,false,1);
      if(await secure.get(id,false,false)!==encoded) throw Error('Device key could not be verified');
    }
    if(typeof encoded!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(encoded)) throw Error('Device key is invalid');
    const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    try {return await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt'])}
    finally {raw.fill(0)}
  });
  queue=operation.catch(()=>{});
  return operation;
}

export function removeNativeVaultKey({account,secure,isNative}) {
  if(!isNative||typeof account!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(account))return Promise.reject(Error('Native key removal unavailable'));
  const operation=queue.then(async()=>{
    await secure.setKeyPrefix('pillpal.localkeys.v1.');await secure.setSynchronize(false);
    await secure.remove(`account-${account}`,false);
    if(await secure.get(`account-${account}`,false,false)!==null)throw Error('Device key removal could not be verified');
  });queue=operation.catch(()=>{});return operation;
}

// Share the same serialized plugin queue/prefix as vault keys to avoid prefix races.
export function nativeAccountSessionOperation({operation,value,secure,isNative}){
 if(!isNative)return Promise.reject(Error('Native account storage unavailable'));
 const task=queue.then(async()=>{
  await secure.setKeyPrefix('pillpal.localkeys.v1.');await secure.setSynchronize(false);
  const id='account-session';
  if(operation==='get')return secure.get(id,false,false);
  if(operation==='set'){
   if(typeof value!=='string'||value.length>20000)throw Error('Invalid account session');
   await secure.set(id,value,false,false,1);
   if(await secure.get(id,false,false)!==value)throw Error('Account session could not be verified');return;
  }
  if(operation==='remove'){await secure.remove(id,false);if(await secure.get(id,false,false)!==null)throw Error('Account session removal failed');return}
  throw Error('Invalid account storage operation');
 });queue=task.catch(()=>{});return task;
}
