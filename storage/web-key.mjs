// A local unlock phrase is separate from remote login. Neither it nor this key is persisted.
export async function webVaultKey(phrase,salt,crypto=globalThis.crypto) {
  if(typeof phrase!=='string'||phrase.length<12||phrase.length>1024) throw Error('Use a local unlock phrase of at least 12 characters');
  const actualSalt=salt??Array.from(crypto.getRandomValues(new Uint8Array(16)));
  if(!Array.isArray(actualSalt)||actualSalt.length!==16||actualSalt.some(n=>!Number.isInteger(n)||n<0||n>255)) throw Error('Invalid unlock metadata');
  const bytes=new TextEncoder().encode(phrase);
  try {
    const material=await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);
    const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:new Uint8Array(actualSalt)},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    return {key,salt:actualSalt};
  } finally {bytes.fill(0)}
}
