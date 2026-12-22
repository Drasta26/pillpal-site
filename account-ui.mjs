import {webAccountSession} from './storage/account-session.mjs?v=40';
import {nativeAccountSession,nativeStorageAvailable} from './native-bridge.js?v=40';
import {createAccountClient} from './account-client.mjs?v=40';
import {createAccessController,ACCESS_KEY} from './access-controller.mjs?v=40';
import {accountConfig} from './account-config.mjs?v=40';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function initAccountUI({modal,close,onChange,notify=()=>{},beforeIdentityChange=()=>{},onIdentityChange=()=>{},deleteLocalPlan=()=>{},config=accountConfig,client=createAccountClient({...config,sessionStore:nativeStorageAvailable()?nativeAccountSession:webAccountSession()}),access=createAccessController({active:config.accessEnabled===true,isSignedIn:()=>!!client.user})}){
 let busy=false,pendingEmail='',notice='',lastIdentity=client.user?.id??null;
 const logoutKey='pillpal-account-logout-v1';
 function notifyOtherTabs(){try{localStorage.setItem(logoutKey,crypto.randomUUID())}catch{notice='Signed out here. Close other PillPal tabs to finish signing out on this browser.'}}
 const error=message=>{const region=document.querySelector('#account-error');if(region)region.textContent=message};
 const field=(label,name,type='text',extra='')=>`<label class="field">${label}<input name="${name}" type="${type}" ${extra} required></label>`;
 function open(){
  if(!client.enabled||!access.active){modal('Account access', '<p>You do not need an account. PillPal works fully on this device without signing in.</p>');return}
  if(client.user){modal('Your account',`<p>Signed in as ${escape(client.user.email)}.</p><p>Your medicine plan stays on this device. Account login does not back it up.</p><form data-account-form="place">${field('Country code (for example GB)','country','text','pattern="[A-Za-z]{2}" maxlength="2" autocomplete="country"')}${field('City','city','text','maxlength="80" autocomplete="address-level2"')}<button class="primary" type="submit">Save location</button></form><p id="account-error" role="status">${escape(notice)}</p><div class="settings-links"><button data-account-action="signout">Sign out and lock plan</button><button data-account-action="delete-details">Delete account</button></div>`);return}
  modal('Sign in to PillPal',`<p>${access.current.status==='login-required'?'Your four weeks without login have ended. Sign in to continue. Your saved plan has not been erased.':'Use PillPal without email for 28 days from first use. After that, sign in to continue.'}</p><p>Signing in does not upload your medicines or history.</p>${pendingEmail?`<p>Enter the code sent to ${escape(pendingEmail)}.</p><form data-account-form="verify">${field('Email code','code','text','inputmode="numeric" pattern="[0-9]{6,10}" autocomplete="one-time-code" maxlength="10"')}<button class="primary" type="submit">Verify and sign in</button></form><button data-account-action="change-email">Use another email</button>`:`<form data-account-form="send">${field('Email address','email','email','autocomplete="email" maxlength="254"')}<button class="primary" type="submit">Send sign-in code</button></form>`}<p id="account-error" role="alert"></p>`);
 }
 async function refresh(){const wasAllowed=access.allowed;if(client.needsRefresh&&!busy){try{await client.restore();notice=''}catch{notice='Connect to the internet to renew sign-in.'}}await access.refresh();const identity=client.user?.id??null;try{if(lastIdentity!==identity||wasAllowed&&!access.allowed){lastIdentity=identity;await onIdentityChange();close()}}finally{onChange()}}
 function banner(){if(!access.active||!access.allowed||client.user)return '';const week=access.current.reminderWeek;if(!week&&!access.current.record?.introSeen)return `<aside class="notice account-notice"><p>You can use PillPal without email for 28 days from first use. After that, login is required. Your medicines stay on this device.</p><button data-account-action="open">Sign in</button><button data-account-action="later" data-week="0">Continue without login</button></aside>`;return week?`<aside class="notice account-notice" role="status"><p>${access.current.daysRemaining} days left without login. Sign in to keep using PillPal after day 28.</p><button data-account-action="open">Sign in</button><button data-account-action="later" data-week="${week}">${week===3?'Continue for now':'Remind me next week'}</button></aside>`:''}
 function gate(){const status=access.current.status;return `<section class="panel"><h1>${status==='loading'?'Opening PillPal…':status==='login-required'?'Sign in to continue.':'Access needs attention.'}</h1><p>${status==='login-required'?'Your four weeks without login have ended. Your saved medicine plan remains on this device.':'PillPal could not verify the saved access period. Your medicine data has not been changed.'}</p><p>${escape(notice)}</p><button class="primary" data-account-action="open">Sign in</button><button data-account-action="retry">Retry</button></section>`}
 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-account-action]');if(!button)return;
  event.preventDefault();event.stopImmediatePropagation();if(busy)return;
  const action=button.dataset.accountAction;
  if(action==='open'){open();return}
  if(action==='change-email'){pendingEmail='';open();return}
  if(action==='delete-details'){modal('Delete account and this device’s plan?',`<p>This permanently removes your account, declared location and this device’s saved medicine plan. Plans on other devices cannot be erased remotely. Download any records you need first.</p><form data-account-form="delete"><label><input type="checkbox" name="confirm" required> I want to delete my account and this device’s plan.</label><p id="account-error" role="alert"></p><button class="danger" type="submit">Delete account and plan</button></form>`);return}
  busy=true;
  try{
   if(action==='later')await access.acknowledge(Number(button.dataset.week));
   if(action==='retry'){try{await client.restore();lastIdentity=client.user?.id??null;notice=''}catch{notice='Connect to the internet to restore sign-in, or sign in again.'}await access.refresh();}
   if(action==='signout'){await beforeIdentityChange('signout');try{await client.signOut()}finally{notifyOtherTabs();await onIdentityChange();lastIdentity=client.user?.id??null;await access.refresh();close()}}
   onChange();
  }catch(e){notice=e.message;error(e.message);notify(e.message)}finally{busy=false}
 },true);
 document.addEventListener('submit',async event=>{
  const form=event.target;if(!form.matches('[data-account-form]'))return;
  event.preventDefault();event.stopImmediatePropagation();if(busy)return;busy=true;
  const submit=form.querySelector('[type="submit"]');submit.disabled=true;
  const data=new FormData(form);let localDeleted=false;
  try{
   const action=form.dataset.accountForm;
   if(action==='send'){await beforeIdentityChange('signin');await client.sendCode(data.get('email'));pendingEmail=data.get('email').trim();open()}
   if(action==='verify'){await beforeIdentityChange('signin');await client.verify(pendingEmail,data.get('code'));pendingEmail='';await onIdentityChange();lastIdentity=client.user?.id??null;await access.refresh();close();onChange()}
   if(action==='place'){await client.savePlace(data.get('country').toUpperCase(),data.get('city'));notice='Location saved.';open()}
   if(action==='delete'){if(data.get('confirm')!=='on')throw Error('Confirm deletion first');await beforeIdentityChange('delete');await deleteLocalPlan();localDeleted=true;await client.deleteAccount();notifyOtherTabs();await onIdentityChange();lastIdentity=client.user?.id??null;await access.refresh();close();onChange()}
  }catch(e){error(localDeleted?'Your device plan was erased, but account deletion was not confirmed. Retry deletion to finish. '+e.message:e.message)}finally{busy=false;if(submit.isConnected)submit.disabled=false}
 },true);
 // Gate user actions as well as the page. Account controls and modal dismissal stay usable.
 for(const type of ['click','submit','change','input'])document.addEventListener(type,event=>{
  if(access.allowed)return;
  const target=event.target;
  if(target.closest('[data-account-action],[data-account-form],[data-view="about"]')||target.closest('[data-action="close"]'))return;
  event.preventDefault();event.stopImmediatePropagation();
 },true);
 window.addEventListener('storage',async event=>{if(event.key===ACCESS_KEY)refresh();if(event.key===logoutKey){try{await client.forget()}catch{notify('Sign-in could not be fully cleared from storage. Close other tabs and retry sign-out.')}finally{lastIdentity=null;await onIdentityChange();await access.refresh();close();onChange()}}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 if(access.active){setInterval(refresh,60000);queueMicrotask(async()=>{try{await client.restore();lastIdentity=client.user?.id??null}catch{notice='Connect to the internet to restore sign-in, or sign in again.'}finally{await refresh()}})}
 return {get allowed(){return access.allowed},get active(){return access.active},get user(){return client.user},banner,gate,open,refresh};
}
