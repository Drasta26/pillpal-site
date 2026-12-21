// No medicine state is accepted. Optional token storage must be tab-only or native secure storage.
export function createAccountClient({url='',publicKey='',fetcher=globalThis.fetch,now=Date.now,sessionStore=null}={}) {
  let session=null,generation=0,persistence=Promise.resolve(),restoring=null;
  function retain(value,operation=generation){const task=persistence.then(async()=>{if(!sessionStore||operation!==generation)return;if(value===null)await sessionStore.remove();else await sessionStore.set(JSON.stringify(value))});persistence=task.catch(()=>{});return task}
  const enabled=!!url&&!!publicKey;
  function currentSession(){return session&&now()<session.expiresAt?session:null}
  if(enabled&&(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!publicKey.startsWith('sb_publishable_')))throw Error('Use a Supabase project URL and public publishable key only');
  async function request(route,body,{auth=false,method='POST',accessToken=currentSession()?.access_token}={}) {
    if(!enabled)throw Error('Account service has not been configured');
    if(auth&&!accessToken)throw Error('Sign in before changing account details');
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
    try{const response=await fetcher(url+route,{signal:controller.signal,method,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{apikey:publicKey,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+accessToken}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    if(!response.ok)throw Error('Account request failed. Please retry or sign in again.');
    const text=await response.text();return text?JSON.parse(text):null;}finally{clearTimeout(timeout)}
  }
  async function accept(result,operation){
    if(operation!==generation)throw Error('Sign-in cancelled');
    if(!result?.access_token||!result?.user?.id)throw Error('Sign-in response was incomplete');
    const user=await request('/auth/v1/user',undefined,{auth:true,method:'GET',accessToken:result.access_token});
    if(operation!==generation)throw Error('Sign-in cancelled');
    if(user.id!==result.user.id)throw Error('Account verification failed');
    const expiresAt=Number(result.expires_at)*1000;
    if(!Number.isSafeInteger(expiresAt)||expiresAt<=now())throw Error('Sign-in session expiry was invalid');
    if(sessionStore){
      if(typeof result.refresh_token!=='string'||!result.refresh_token||result.refresh_token.length>16000)throw Error('Sign-in refresh token was missing');
      await retain({refresh_token:result.refresh_token},operation);
    }
    if(operation!==generation)throw Error('Sign-in cancelled');
    session={access_token:result.access_token,expiresAt,user:{id:user.id,email:user.email}};
    return session.user;
  }
  async function restoreSession(){
      if(!enabled||!sessionStore)return null;
      const operation=++generation;
      const raw=await sessionStore.get();if(operation!==generation)throw Error('Sign-in cancelled');if(!raw)return null;
      let saved;try{saved=JSON.parse(raw)}catch{throw Error('Saved sign-in needs attention. Sign in again.')}
      if(typeof saved.refresh_token!=='string'||saved.refresh_token.length>16000)throw Error('Saved sign-in needs attention. Sign in again.');
      const result=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:saved.refresh_token});
      return accept(result,operation);
    }
  const emailValue=value=>{if(typeof value!=='string'||value.length>254||!/^\S+@\S+\.\S+$/.test(value))throw Error('Enter your email address');return value.trim()};
  return {
    async forget(){++generation;session=null;await retain(null)},
    enabled,get needsRefresh(){return !!sessionStore&&!!session&&session.expiresAt-now()<120000},get user(){return currentSession()?.user??null},
    async sendCode(email){await request('/auth/v1/otp',{email:emailValue(email),create_user:true})},
    restore(){if(!restoring)restoring=restoreSession().finally(()=>{restoring=null});return restoring},
    async verify(email,code){
      if(typeof code!=='string'||!/^\d{6,10}$/.test(code))throw Error('Enter the code from your email');
      const operation=++generation;session=null;if(sessionStore)await retain(null,operation);
      if(operation!==generation)throw Error('Sign-in cancelled');
      const result=await request('/auth/v1/verify',{email:emailValue(email),token:code,type:'email'});
      return accept(result,operation);
    },
    async savePlace(country,city){
      if(typeof country!=='string'||!/^[A-Z]{2}$/.test(country))throw Error('Use a two-letter country code');
      if(typeof city!=='string'||city.trim().length<1||city.trim().length>80||/[<>\x00-\x1f]/.test(city))throw Error('Enter a city name of up to 80 characters');
      await request('/rest/v1/rpc/set_my_place',{country_code:country,city_name:city.trim()},{auth:true});
    },
    async visit(platform){if(!['web','android','ios'].includes(platform))throw Error('Invalid platform');await request('/rest/v1/rpc/count_app_visit',{app_platform:platform},{auth:true})},
    async signOut(){const token=session?.access_token;++generation;session=null;await retain(null);if(token)await request('/auth/v1/logout',undefined,{auth:true,accessToken:token})},
    async deleteAccount(){const operation=generation;const result=await request('/functions/v1/delete-account',{}, {auth:true});if(result?.deleted!==true)throw Error('Account deletion was not confirmed');if(operation===generation){++generation;session=null;await retain(null)}}
  };
}
