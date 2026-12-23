// No page scrolls on a phone (owner, 22 Dec): a page that is too long is shown a part at a time, with Back and Next.
// Nothing is moved or cut off. Parts that do not fit are only hidden until the person taps Next, and if one single
// part is taller than the screen, that part can still be scrolled.
const roots=new Set();let queued=false;
// The parts of these boxes can be shown on different pages. Everything else stays whole.
const SPLIT='.screen-page,.list,.history-view,.history-entries,.progress-layout,.task-menu,.settings-links,.settings-compact,.quiet-routine,details[open],.about-panel,.about-actions,.about-small,.flow,.check-list,.support-choices,.panel,.manage-edit,.manage-medicine-list,div.single-page-editor,.manage-add,.entry-choices';
// Shown with every part of the box they belong to.
const KEEP='summary,.quiet-routine-top,.routine-cue,.routine-summary,.modal-head,.page-heading,[data-pin],.quiet-routine.as-needed>h2,datalist,input[type=hidden],.modal-actions';
const HEADING='h2,h3,.settings-group,.history-filters+p';
const LONG_FORM='form:not(#chat-form)';
const shown=n=>n.getClientRects().length>0;
function parts(node){return [...node.children].flatMap(n=>n.matches(KEEP)&&!(n.matches('.page-heading')&&n.closest('dialog'))||n.classList.contains('screen-controls')?[]:n.matches(SPLIT)&&n.children.length>1?parts(n):shown(n)?[n]:[])}
function boxes(root,units){const all=new Set();for(const u of units)for(let n=u.parentElement;n&&n!==root;n=n.parentElement)all.add(n);return [...all]}
function clear(root){root.querySelectorAll('.off-page').forEach(n=>n.classList.remove('off-page'));root.querySelector(':scope > .screen-controls')?.remove();root.classList.remove('has-pages');root.querySelector(':scope>.screen-page')?.style.removeProperty('--air')}
function display(units,groups,on){const set=new Set(on);for(const u of units)u.classList.toggle('off-page',!set.has(u));for(const g of groups)g.classList.toggle('off-page',!on.some(u=>g.contains(u)))}
const pins=(root,off)=>root.querySelectorAll('[data-pin]').forEach(n=>n.classList.toggle('off-page',off));
const waiting=units=>units.filter(u=>u.matches('.is-due .dose-line,details.other-routine[open] .dose-line')&&u.querySelector('.answer-yes')).length;
// Today: free height is shared out as equal gaps between the cards, so the page is not cramped at the top and empty below.
// --air is the largest spacing that still fits. Later pages hold less, so they get less.
function spread(root,tooLong,most){const page=root.querySelector(':scope>.screen-page');if(!page||!document.body.classList.contains('home-view'))return;
 const set=n=>page.style.setProperty('--air',n+'px'),bar=root.querySelector(':scope>.screen-controls'),last=[...page.children].filter(shown).at(-1);
 // The last card keeps a small gap above the Back and Next bar.
 const full=()=>tooLong()||bar&&last&&last.getBoundingClientRect().bottom+window.scrollY>bar.getBoundingClientRect().top-10;
 let low=0,high=most;while(low<high){const mid=Math.ceil((low+high)/2);set(mid);if(full())high=mid-1;else low=mid}set(low)}
function paginate(root,tight=0){root.classList.toggle('short-head',tight>0);root.classList.toggle('shorter-head',tight>1);
 const focused=document.activeElement,wanted=Number(root.dataset.screenPage||0);clear(root);
 const dialog=root.closest('dialog'),nav=document.querySelector('.topbar nav');
 // On a wide screen the menu is at the top and pages work as on any website.
 if(!nav||getComputedStyle(nav).position!=='fixed')return;
 if(root.querySelector(LONG_FORM)||root.matches('form')||root.querySelector('.chat-thread'))return;
 const units=parts(root);if(units.length<2)return;const groups=boxes(root,units);
 const tooLong=()=>dialog?dialog.scrollHeight>dialog.clientHeight+1:document.documentElement.scrollHeight>window.innerHeight;
 if(!tooLong()){spread(root,tooLong,60);return}
 root.classList.add('has-pages');
 const bar=document.createElement('div');bar.className='screen-controls';bar.setAttribute('role','group');bar.setAttribute('aria-label','Pages');
 bar.innerHTML='<button type="button" data-screen-prev><span aria-hidden="true">‹</span> Back</button><span data-screen-count role="status"></span><button type="button" data-screen-next>Next <span aria-hidden="true">›</span></button>';
 root.append(bar);if(!dialog)bar.style.bottom=Math.max(0,window.innerHeight-nav.getBoundingClientRect().top)+'px';
 const pages=[];let page=[];
 for(const u of units){
  // A box marked data-own-page always starts a new page.
  const own=u.closest('[data-own-page]');if(own&&page.length&&!own.contains(page.at(-1))){pages.push(page);page=[]}
  page.push(u);display(units,groups,page);
  if(page.length>1&&tooLong()){page.pop();const next=[u];while(page.length>1&&page.at(-1).matches(HEADING))next.unshift(page.pop());pages.push(page);page=next}}
 pages.push(page);
 if(pages.length<2){clear(root);spread(root,tooLong,60);return}
 // The first page of Today always shows a medicine. On a very small phone the person's reason makes room for it.
 if(tight<2&&pages[0].length===1&&pages[0][0].matches('.quiet-heading')){paginate(root,tight+1);return}
 // One tall part on its own page (an as-needed medicine on a small phone) gets the whole page.
 const alone=pages.map(p=>{if(p.length>1)return false;display(units,groups,p);return tooLong()});
 const show=(index,move)=>{index=Math.max(0,Math.min(index,pages.length-1));root.dataset.screenPage=String(index);display(units,groups,pages[index]);pins(root,alone[index]);
  const prev=bar.querySelector('[data-screen-prev]'),next=bar.querySelector('[data-screen-next]');prev.disabled=index===0;next.disabled=index===pages.length-1;
  const rest=pages.flatMap((p,i)=>i===index?[]:p),more=waiting(rest),low=rest.some(u=>u.matches('.supply-alert')),hint=more?`${more} more to tick`:low?'Running low':'';bar.querySelector('[data-screen-count]').innerHTML=`${index+1} of ${pages.length}${hint?`<small>${hint}</small>`:''}`;
  spread(root,tooLong,index?16:60);
  if(move){(dialog||window).scrollTo(0,0);if(document.activeElement===document.body||document.activeElement?.disabled)(next.disabled?prev:next).focus({preventScroll:true})}};
 bar.querySelector('[data-screen-prev]').onclick=()=>show(Number(root.dataset.screenPage)-1,true);
 bar.querySelector('[data-screen-next]').onclick=()=>show(Number(root.dataset.screenPage)+1,true);
 const at=focused&&focused!==root&&root.contains(focused)?pages.findIndex(p=>p.some(u=>u.contains(focused)||u.parentElement.contains(focused)&&u.parentElement.matches('details'))):-1;
 show(at>=0?at:wanted);
}
function pageRoot(root){if(!root?.isConnected)return;
 if(root.id==='main'&&document.body.classList.contains('home-view')&&!root.querySelector(':scope > .screen-page')){const page=document.createElement('div');page.className='screen-page';page.append(...root.children);root.append(page)}
 paginate(root)}
export function fitScreens(root){if(!root?.isConnected)return;roots.add(root);pageRoot(root)}
function refit(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;
 // The keyboard also changes the height. Leave the page alone while someone is typing.
 if(document.activeElement?.matches?.('input:not([type=checkbox]),textarea,select'))return;
 for(const root of roots){if(!root.isConnected){roots.delete(root);continue}pageRoot(root)}})}
export function initScreens(){window.addEventListener('resize',refit);
 document.addEventListener('toggle',e=>{if(e.target.tagName==='DETAILS'){const root=e.target.closest('#main,#modal-body');if(root)fitScreens(root)}},true);
}
