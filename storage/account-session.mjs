const KEY='pillpal-account-session-v1';
// A web session lasts for this tab only. Never use localStorage for bearer tokens.
export function webAccountSession(storage=globalThis.sessionStorage){
 return {async get(){return storage.getItem(KEY)},async set(value){storage.setItem(KEY,value);if(storage.getItem(KEY)!==value)throw Error('Sign-in could not be retained in this tab')},async remove(){storage.removeItem(KEY);if(storage.getItem(KEY)!==null)throw Error('Saved sign-in could not be removed')}};
}
