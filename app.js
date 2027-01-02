import {createState,demoState,validateState,today,derive,occurrences,formatMoney,usdMinor,favoriteCategories,setFavoriteCategories,recordDueBills,accountColors} from './core.js';
import {createStore,renderSettings} from './settings.js';
import {renderView,resetPrivateReveals,resetBudgetView} from './views.js';
import {renderForecast} from './forecast.js';
import {renderLookback} from './report-lookback.js';
import {renderSummary} from './report-summary.js';
import {renderFinancialHealth} from './health-insights.js';
import {renderIncome} from './income.js';
import {renderPayees} from './payees.js';
import {renderFavourites} from './favourites.js';
import {renderTags} from './tags.js';
import {renderEntry,renderAccounts,styledMoneyText} from './entry.js';
import {renderLegal} from './legal.js';
import {createDraftGuard,isFinanceStorageEvent} from './drafts.js';
const VERSION='1.0.102';
const app=document.querySelector('#app'), nav=document.querySelector('#nav'), toastEl=document.querySelector('#toast');
let store;
try{store=createStore({storage:localStorage,makeEmpty:createState,makeDemo:demoState,validate:validateState});}
catch(error){app.textContent='Your saved record could not be opened. It has not been erased. Please reload or recover via your device backup.';throw error;}
const routes=new Set(['home','activity','search','income','budget','more','accounts','settings','legal','bills','trends','summary','lookback','forecast','health','categories','dashboard','reports','lists','reimbursements','payees','favourites','tags','entry']);
let route={name:'home'},entryReturn={name:'home'},favouritesReturn={name:'home'},toastTimer,scrollToRestore=null,lastRenderDate=today(),quickAddDialog=null;
const drafts=createDraftGuard();
let sessionPrivacy=null,launchPrivacy=null;
function effectivePrivacy(){const next=store.getPreferences().privacy==='private';if(launchPrivacy!==next){launchPrivacy=next;sessionPrivacy=null}return sessionPrivacy??launchPrivacy}
function applyPrivacyPreference(){sessionPrivacy=null;launchPrivacy=null;resetPrivateReveals()}
function togglePrivacy(){sessionPrivacy=!effectivePrivacy();resetPrivateReveals();render();app.querySelector?.('[data-privacy-eye]')?.focus({preventScroll:true})}
app.addEventListener?.('input',e=>drafts.mark(e.target),true);
app.addEventListener?.('change',e=>drafts.mark(e.target),true);
app.addEventListener?.('click',e=>drafts.setAction(e.target.closest?.('button')||e.target),true);
app.addEventListener?.('submit',e=>drafts.setAction(e.target),true);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const glyphs={
 restaurant:'<rect x="2" y="6" width="20" height="12" rx="5"/><path d="M9 12h6"/>',
 health:'<path d="m12 2 10 10-10 10L2 12z"/>',
 personal:'<rect x="2" y="6" width="20" height="12" rx="5"/><path d="M9 12h6"/>',
 home:'<path d="M2 10 12 2l10 8M5 9v12h14V9M10 21v-7h4v7"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M7 2v6M17 2v6M7 14h4m4 0h2m-10 4h3"/>',
 income:'<path d="M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6"/>',
 transfer:'<path d="M3 8h17m-5-5 5 5-5 5M21 16H4m5-5-5 5 5 5"/>',
 close:'<path d="m5 5 14 14M19 5 5 19"/>',
 plus:'<path d="M12 3v18M3 12h18"/>',
 budget:'<circle cx="12" cy="12" r="10"/><path d="M12 2v10l8 6M12 12l-8 6"/>',
 insights:'<path d="M3 3v18h18M6 15l5-6 4 4 6-8m-5 0h5v5"/>',
 more:'<circle cx="4" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="20" cy="12" r="1"/>',
 bank:'<path d="m2 7 10-6 10 6H2zm1 14h18M5 9v9m7-9v9m7-9v9"/>',
 wallet:'<rect x="2" y="5" width="20" height="15" rx="2"/><path d="M2 9h20m-7 6h7"/>',
 card:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 9h20m-8 6h5"/>',
 diamond:'<path d="m12 2 10 10-10 10L2 12z"/>',
 food:'<path d="M6 2v10m-4-10v6c0 4 8 4 8 0V2M6 12v10M18 2v20M18 2c-5 4-5 9 0 10"/>',
 fuel:'<rect x="2" y="2" width="11" height="20" rx="1"/><path d="M5 5h5v5H5zm8 6 4 3v5c0 2 4 2 4 0v-7l-3-4"/>',
 settings:'<path d="m9 2-1 3-3 1-3 0-1 4 3 2v3l-2 2 2 4 3-1 3 1 1 3h4l1-3 3-1 3 0 1-4-3-2v-3l2-2-2-4-3 1-3-1-1-3z"/><circle cx="12" cy="12" r="3"/>',
 chart:'<path d="M3 21V3M3 21h18M7 17v-4m5 4V7m5 10V4"/>',
 tag:'<path d="M3 3h8l10 10-8 8L3 11V3Z"/><circle cx="8" cy="8" r="1"/>',
 arrow:'<path d="M2 12h19m-7-7 7 7-7 7"/>',
 star:'<path d="m12 2 3 6.8 7.4.8-5.5 5 1.6 7.4-6.5-3.8-6.5 3.8 1.6-7.4-5.5-5 7.4-.8Z"/>',
 check:'<path d="m3 12 6 6L21 6"/>',
 eye:'<path d="M2 12s3.6-6.4 10-6.4 10 6.4 10 6.4-3.6 6.4-10 6.4S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/>',
 shield:'<path d="M12 2 21 6v6c0 5-4 8-9 10-5-2-9-5-9-10V6l9-4Z"/><path d="m8 12 3 3 5-5"/>',
 bell:'<path d="M6 9a6 6 0 0 1 12 0c0 6 3 7 3 9H3c0-2 3-3 3-9m3 12h6"/>',
 database:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
 refresh:'<path d="M20 7a9 9 0 0 0-15-2L2 8m0-5v5h5m-3 9a9 9 0 0 0 15 2l3-3m0 5v-5h-5"/>',
 file:'<path d="M6 2h8l5 5v15H6zM14 2v6h5M9 12h7m-7 4h7"/>',
 currency:'<path d="M12 2v20m5-15c-1-2-3-3-5-3-3 0-5 1.5-5 4s2 3 5 4 5 2 5 4-2 4-5 4c-3 0-5-1-6-3"/>',
 list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h1m-1 7h1m-1 7h1"/>',
 flask:'<path d="M9 2h6m-5 0v8L4 19a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-9V2M7 15h10"/>'

};
function icon(name){return '<span class="icon" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(glyphs[name]||glyphs.wallet)+'</svg></span>'}
function privacyEye(hidden){const label=hidden?'Reveal financial amounts':'Hide financial amounts';return '<button type="button" class="privacy-eye" data-privacy-eye aria-label="'+label+'" title="'+label+'" aria-pressed="'+hidden+'"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6.4 10-6.4 10 6.4 10 6.4-3.6 6.4-10 6.4S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/>'+(hidden?'<path d="M3 3l18 18" stroke-width="2.1"/>':'')+'</svg></button>'}
function gear(){return '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="praxis-cog-face" x1="0%" y1="0%" x2="36%" y2="100%"><stop offset="0%" stop-color="#fff"/><stop offset="34%" stop-color="#f7fbff"/><stop offset="54%" stop-color="#ccd9e7"/><stop offset="73%" stop-color="#9cb0c7"/><stop offset="100%" stop-color="#eef5ff"/></linearGradient><linearGradient id="praxis-cog-rim" x1="8%" y1="0%" x2="30%" y2="100%"><stop offset="0%" stop-color="#8295ad"/><stop offset="33%" stop-color="#b9c7d7"/><stop offset="100%" stop-color="#415875"/></linearGradient></defs><path d="M9.5 2.5h5l.5 2.7 1.5.9 2.6-.9 2.5 4.3-2.1 1.8v1.4l2.1 1.8-2.5 4.3-2.6-.9-1.5.9-.5 2.7h-5L9 18.8l-1.5-.9-2.6.9-2.5-4.3 2.1-1.8v-1.4L2.4 9.5l2.5-4.3 2.6.9L9 5.2z M15.4 12a3.4 3.4 0 1 0-6.8 0 3.4 3.4 0 1 0 6.8 0z" fill="#5b708b" stroke="#526984" stroke-width=".55" stroke-linejoin="round" fill-rule="evenodd" transform="translate(0 .75)"/><path d="M9.5 2.5h5l.5 2.7 1.5.9 2.6-.9 2.5 4.3-2.1 1.8v1.4l2.1 1.8-2.5 4.3-2.6-.9-1.5.9-.5 2.7h-5L9 18.8l-1.5-.9-2.6.9-2.5-4.3 2.1-1.8v-1.4L2.4 9.5l2.5-4.3 2.6.9L9 5.2z M15.4 12a3.4 3.4 0 1 0-6.8 0 3.4 3.4 0 1 0 6.8 0z" fill="url(#praxis-cog-face)" stroke="url(#praxis-cog-rim)" stroke-width=".72" stroke-linejoin="round" fill-rule="evenodd"/><path d="M9.9 3.1H14m-8.6 3 2.1.7m9.2 0 2.1-.7" stroke="#fff" stroke-width=".55" stroke-linecap="round" fill="none"/></svg>'}
const colors=[['#bdd7f6','#3274b3'],['#e6dcf9','#7950ae'],['#f8e2d1','#b7723b'],['#d9efe3','#35835b'],['#f8dce9','#b34f7e'],['#f7edbe','#977b2e'],['#d4eff1','#378a95'],['#e5def5','#8667ab']];
const colorMap={blue:0,purple:1,peach:2,green:3,pink:4,gold:5,teal:6,lilac:7};
const color=(v,i)=>colors.find(c=>c[1].toLowerCase()===String(v).toLowerCase())||colors[colorMap[v]??i%colors.length];
const style=(bg,fg)=>'--fill:'+bg+';--pigment:'+fg;
const fmt=(v,c='USD',priv=false)=>priv?'••••':v===null?'—':formatMoney(Number.isSafeInteger(v)?v:0,c);
const dateParts=d=>{const [y,m,n]=String(d).split('-').map(Number);return new Date(y,m-1,n,12)};
const dateString=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const datePlus=(d,k)=>{const x=dateParts(d);x.setDate(x.getDate()+k);return dateString(x)};
const dateShort=(d,order='month')=>dateParts(d).toLocaleDateString('en-GB',{month:'short',day:'numeric'}).replace(/^([0-9]+) ([A-Za-z]+)$/,order==='month'?'$2 $1':'$1 $2');
function announce(message){clearTimeout(toastTimer);toastEl.textContent=message;toastEl.hidden=false;toastTimer=setTimeout(()=>toastEl.hidden=true,3500)}
function beforeCommit(){if(lastRenderDate!==today()){try{if(store.getMode()!=='demo'&&drafts.dirty)drafts.conflict()}catch{}}return drafts.beforeCommit()}
function discardInternal(){const stale=drafts.stale;if(!drafts.discard())return false;if(stale){render(true);return false}return true}
function save(nextState){if(!beforeCommit())throw Error('Save cancelled. Your unsaved changes remain.');store.save(nextState);drafts.clear();render(true)}
function dateFor(state){return state.demo&&state.settings?.demoDate?state.settings.demoDate:today()}
function navigate(name,params={},replace=false){
 if(!routes.has(name))name='home';
 if(name==='entry'){openEntry(params);return;}
 if(!drafts.discard())return;
 syncHomeNavReference();
 if(name==='budget')resetBudgetView();
 route={name,...params};const {verifyActual,...historyRoute}=route;if(replace)history.replaceState(historyRoute,'',location.pathname+location.search+'#'+name);else history.pushState(historyRoute,'',location.pathname+location.search+'#'+name);render();if(!route.focusSection)window.scrollTo(0,0)
}
function openEntry(options={},reviewReturn=null){
 if(reviewReturn&&route.name==='accounts'&&app.querySelector('.pf-account-verification')){
  if(drafts.stale){announce('Records changed. Reopen this review before editing.');return;}
  // The statement input is a temporary comparison, not a financial record.
  // Preserve it in memory when navigating intentionally to an entry.
  drafts.clear();entryReturn={...reviewReturn};
  const {verifyActual,...historyRoute}=reviewReturn;history.replaceState(historyRoute,'',location.pathname+location.search+'#accounts');
 }else{if(!drafts.discard())return;if(route.name!=='entry')entryReturn={...route};}
 route={name:'entry',options};history.pushState(route,'',location.pathname+location.search+'#entry');render();window.scrollTo(0,0)
}
function closeEntry(){navigate(entryReturn.name,entryReturn,true)}
function commitEntryList(nextState){drafts.setAction(app.querySelector("form"));if(!beforeCommit())throw Error("Save cancelled. Your unsaved transaction remains.");store.save(nextState);}
function stateContext(){const state=store.getState();return {state,date:dateFor(state),privacy:effectivePrivacy(),reminderLeadDays:store.getPreferences().reminderLeadDays??3,backupReminder:store.getBackupReminder(),onChange:save,onListChange:commitEntryList,navigate,openEntry,closeEntry,returnQuickAdd,announce,confirmDiscard:discardInternal,clearDraft:()=>drafts.clear()}}
// The approved Home bar is in-flow. Read its actual viewport bottom gap,
 // then use that reference for the fixed bar on scrolling pages. Home itself
 // never consumes this variable and its layout stays untouched.
function syncHomeNavReference(){
 if(route.name!=='home'||!nav.getBoundingClientRect||!document.documentElement?.style?.setProperty)return;
 const height=window.innerHeight||document.documentElement.clientHeight;
 if(!height||window.innerWidth>600)return;
 const bottom=nav.getBoundingClientRect().bottom+(window.scrollY||0);
 const gap=Math.max(6,Math.min(48,Math.round(height-bottom)));
 document.documentElement.style.setProperty('--finance-home-nav-gap',gap+'px');
}
function renderNav(){nav.hidden=route.name==='entry';nav.style.display=route.name==='entry'?'none':'';let n=route.name;if(['search','reimbursements'].includes(n))n='activity';if(n==='income')n=route.incomeBack==='home'?'home':'activity';if(['accounts','categories'].includes(n))n='home';if(n==='bills')n='budget';if(['settings','legal','lists','payees','tags','favourites'].includes(n))n=null;if(['trends','summary','lookback','forecast','health','dashboard','reports'].includes(n))n='more';nav.innerHTML=[['home','Home','home'],['activity','Activity','calendar'],['entry','Add','plus'],['budget','Budget','budget'],['more','Insights','insights']].map(([key,label,ico])=>'<button type="button" data-route="'+key+'" class="'+(n===key?'active':'')+'" '+(n===key?'aria-current="page"':'')+(key==='entry'?' aria-label="Add transaction"':'')+'>'+(key==='entry'?'<span class="add-icon">'+icon(ico)+'</span>':icon(ico))+'<span>'+label+'</span></button>').join('');nav.querySelectorAll('[data-route]').forEach(b=>b.addEventListener('click',()=>b.dataset.route==='entry'?openQuickAdd():navigate(b.dataset.route)));syncHomeNavReference()}
function closeQuickAdd(){
 const dialog=quickAddDialog;if(!dialog)return;quickAddDialog=null;
 if(dialog.open)dialog.close();dialog.remove();
}
function returnQuickAdd(){
 const target=favouritesReturn;
 navigate(target.name,target,true);
 if(route.name===target.name)openQuickAdd();
}
function openQuickAdd(){
 if(quickAddDialog?.open)return;
 const source=store.getState();const active=source.categories.filter(c=>!c.archived&&c.active!==false);
 const dialog=document.createElement('dialog');dialog.className='quick-add-dialog';dialog.setAttribute('aria-labelledby','quick-add-title');
 document.body.append(dialog);quickAddDialog=dialog;
 const original=favoriteCategories(source).map(c=>c.id);let selected=[...original],editing=false;
 const iconFor=c=>c.icon||'wallet';
 function tile(c,compact=false){const [bg,fg]=color(c.color,source.categories.findIndex(x=>x.id===c.id));const chosen=editing&&selected.includes(c.id);
  return '<button type="button" class="quick-add-tile'+(compact?' compact':'')+(chosen?' selected':'')+'" style="'+style(bg,fg)+'" data-quick-category="'+esc(c.id)+'" aria-label="'+esc(editing?c.name:'Add expense: '+c.name)+'"'+(editing?' aria-pressed="'+chosen+'"':'')+'><span class="quick-add-icon">'+icon(iconFor(c))+'</span><span class="quick-add-name">'+esc(c.name)+'</span>'+(chosen?'<span class="quick-add-check">'+icon('check')+'</span>':'')+'</button>'}
 function draw(keepScroll=false){
  const prev=keepScroll?dialog.querySelector('.quick-add-scroll')?.scrollTop||0:0;
  const max=Math.min(6,active.length);
  const favorites=original.map(id=>active.find(c=>c.id===id)).filter(Boolean);
  const others=active.filter(c=>!original.includes(c.id));
  dialog.innerHTML='<div class="quick-add-grip" aria-hidden="true"></div><header class="quick-add-header"><h1 id="quick-add-title">'+(editing?'Edit favourites':'Add transaction')+'</h1><button type="button" class="quick-add-close" data-quick-close aria-label="Close">'+icon('close')+'</button></header>'
   +'<div class="quick-add-scroll">'+(editing?'<p class="quick-add-instruction">Choose '+max+' categories for the homepage and quick entry. <strong>'+selected.length+' / '+max+'</strong></p><div class="quick-add-grid">'+active.map(c=>tile(c,true)).join('')+'</div>':
   '<button type="button" class="quick-add-favourite-link" data-quick-favourites>'+icon('star')+' Favourite transactions ›</button>'+'<div class="quick-add-section-title"><h2>Favourites</h2><button type="button" data-quick-edit>Edit favourites</button></div><div class="quick-add-grid">'+favorites.map(c=>tile(c)).join('')+'</div>'
   +(others.length?'<h2 class="quick-add-other-title">Other expense categories</h2><div class="quick-add-grid">'+others.map(c=>tile(c,true)).join('')+'</div>':'')+(!active.length?'<p class="quick-add-instruction">No active expense categories. Open Category Manager in Settings.</p>':''))+'<p class="quick-add-error" role="status"></p></div>'
   +'<footer class="quick-add-footer">'+(editing?'<button type="button" class="secondary" data-quick-cancel>Cancel</button><button type="button" class="primary" data-quick-save'+(selected.length!==max?' disabled':'')+'>Save favourites</button>':'<button type="button" class="quick-add-income" data-quick-kind="income">'+icon('income')+'<span>Add income</span></button><button type="button" class="quick-add-transfer" data-quick-kind="transfer">'+icon('transfer')+'<span>Transfer</span></button>')+'</footer>';
  const sc=dialog.querySelector('.quick-add-scroll');if(sc)sc.scrollTop=prev;
 }
 const report=message=>{const el=dialog.querySelector('.quick-add-error');if(el)el.textContent=message};
 dialog.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button){if(event.target===dialog)closeQuickAdd();return}
  const d=button.dataset;
  if('quickClose'in d){closeQuickAdd();return}
  if('quickFavourites'in d){closeQuickAdd();if(route.name==='favourites')return;favouritesReturn={...route};navigate('favourites');return}
  if('quickEdit'in d){editing=true;selected=[...original];draw();return}
  if('quickCancel'in d){editing=false;draw();return}
  if('quickCategory'in d){
   const id=d.quickCategory;
   if(editing){if(selected.includes(id))selected=selected.filter(x=>x!==id);else if(selected.length<Math.min(6,active.length))selected.push(id);else{report('Remove a favourite first to choose another.');return}draw(true);dialog.querySelectorAll('[data-quick-category]').forEach(tile=>{if(tile.dataset.quickCategory===id)tile.focus({preventScroll:true})});return}
   closeQuickAdd();openEntry({type:'expense',categoryId:id});return
  }
  if('quickKind'in d){closeQuickAdd();openEntry({type:d.quickKind});return}
  if('quickSave'in d){
   try{if(!drafts.discard())return;const next=store.getState();setFavoriteCategories(next,selected);store.save(next);drafts.clear();closeQuickAdd();render(true);openQuickAdd();announce('Favourites saved.')}catch(error){report(error.message||'Could not save favourites.')}
  }
 });
 dialog.addEventListener('cancel',event=>{event.preventDefault();closeQuickAdd()});
 dialog.addEventListener('close',()=>{if(quickAddDialog===dialog)quickAddDialog=null;dialog.remove()});
 draw();dialog.showModal();
}
function section(title,link,name,body){return '<section class="home-section"><div class="section-title"><h2>'+title+'</h2><button class="link-button" data-route="'+name+'">'+link+' →</button></div>'+body+'</section>'}
function summary(label,value,bg,fg,prior,route){const tag=route?'button':'div';return '<'+tag+' class="summary-pill rim" style="'+style(bg,fg)+'"'+(route?' type="button" data-route="'+route+'" aria-label="View income categories"':'')+'><label>'+label+(route?' ›':'')+'</label><div class="summary-value">'+(prior?'<small>'+prior+'</small>':'')+'<strong>'+value+'</strong></div></'+tag+'>'}
function svgTicket(bg,fg){const rimColor='#'+[1,3,5].map(k=>Math.round(parseInt(fg.slice(k,k+2),16)*.3+255*.7).toString(16).padStart(2,'0')).join('');const path='M12 1 H177 Q188 1 188 12 V21 A9.5 9.5 0 0 0 188 40 V49 Q188 60 177 60 H12 Q1 60 1 49 V40 A9.5 9.5 0 0 0 1 21 V12 Q1 1 12 1Z';return '<svg class="ticket-shape" viewBox="0 0 189 61" preserveAspectRatio="none" aria-hidden="true"><path d="'+path+'" fill="'+bg+'" stroke="'+rimColor+'" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="M12 3 H177 Q186 3 186 12 V19.3 A11.5 11.5 0 0 0 186 41.7 V49 Q186 58 177 58 H12 Q3 58 3 49 V41.7 A11.5 11.5 0 0 0 3 19.3 V12 Q3 3 12 3Z" fill="none" stroke="#fcfdff" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>'}
function renderHome(ctx){
 const {state,date,privacy}=ctx;const d=derive(state,date);const money=(x,c)=>fmt(x,c||'USD',privacy);
 const cycle=d.cycle,percent=!privacy&&d.effectiveSpendingLimit>0?Math.max(0,Math.min(100,Math.round(d.effectiveSpendingRemaining/d.effectiveSpendingLimit*100))):0;
 const income=d.income,priorExpenses=d.priorExpenses;
 let html='<header class="home-header"><div class="brand-lockup"><img class="brand-icon" src="./icon-180.png" width="52" height="52" alt="" aria-hidden="true"><div class="brand-text"><h1 class="brand-heading" aria-label="Stamilevo: Finance"><img class="brand-wordmark" src="./assets/stamilevo-finance-wordmark-v91.svg" width="135" height="43" alt=""></h1><p class="subtitle">Your money, in balance.</p></div></div><div class="home-controls">'+privacyEye(privacy)+'<button type="button" class="gear-button" data-route="settings" aria-label="Settings">'+(state.demo?'<span class="demo-text">DEMO</span>':'')+gear()+'</button></div></header>';
 if(ctx.backupReminder.due)html+='<button type="button" class="backup-reminder" data-backup-reminder aria-label="Backup reminder. Open backup settings"><span>Backup reminder · '+(ctx.backupReminder.verifiedAt?'Copy due':'No verified copy')+'</span><span>Backup ›</span></button>';
 html+='<button class="cycle-card" style="width:100%;text-align:left" data-route="budget"><span><strong>'+dateShort(cycle.start,'day')+' – '+dateShort(cycle.end,'day')+'</strong><span class="muted">Current pay cycle</span></span><span class="payday-chip">'+cycle.daysRemaining+' days to payday</span></button>';
 html+='<section class="overview"><div class="hero"><h2>AVAILABLE TO SPEND</h2><div><div class="large-amount">'+styledMoneyText(money(d.available))+'</div><div class="hero-caption">'+(d.cashKnown?(d.possibleUnlinkedBills?'Includes unverified bills':'After bills &amp; savings'):'Set currency valuation rates')+'</div></div><div class="hero-bottom"><div>'+(d.effectiveSpendingLimit>0||d.flexibleSpent>0?(d.explicitSpendingLimit!==null?(privacy?'••••':money(Math.abs(d.effectiveSpendingRemaining)))+(d.effectiveSpendingRemaining<0&&!privacy?' over budget':' budget left')+'<small>'+(privacy?'••••':percent+'%')+' remaining</small>':(privacy?'••••':percent+'%')+' spending allowance<small>remaining</small>'):'Spending allowance<small>Not set</small>')+'</div><svg class="hero-ring" viewBox="0 0 48 48" aria-label="'+(!d.effectiveSpendingLimit?'Budget not set':privacy?'Budget progress hidden':percent+' percent remaining')+'"><circle cx="24" cy="24" r="19" fill="none" stroke="#d2e1f0" stroke-width="5"/><circle cx="24" cy="24" r="19" fill="none" stroke="#426590" stroke-width="5" pathLength="100" stroke-dasharray="'+percent+' 100"/></svg></div></div><div class="summary">'+summary('Income received',money(income),'#d9efe3','#35835b',null,'income')+summary(d.refunds||d.reimbursements?'Net expenses':'Expenses paid',money(d.expenses),'#fae8ef','#bf5f85',d.priorKnown?'Prior '+money(priorExpenses):'No prior records')+summary('Bills left',money(d.billReserveRemaining),'#fbf2d7','#ad8c3f')+'</div></section>';
 const accounts=d.accounts.filter(a=>!a.archived&&a.active!==false).slice(0,8);
 const coinMoney=(value,currency)=>{const formatted=money(value,currency);const match=!privacy&&currency!=='USD'&&formatted.match(/^([A-Z]{3})\s+(.+)$/);return match?'<span class="coin-currency">'+esc(match[1])+'</span><span class="coin-native-amount">'+esc(match[2])+'</span>':esc(formatted)};
 const accountHtml=accounts.map((a,i)=>{const [bg,fg]=accountColors(a,state.accounts.findIndex(x=>x.id===a.id));return '<button class="account-coin rim" style="'+style(bg,fg)+'" data-account="'+esc(a.id)+'" data-currency="'+esc(a.currency)+'" title="'+esc(a.name)+'">'+icon(a.icon||['bank','card','wallet','wallet','diamond','bank','diamond','wallet'][i])+'<span class="coin-name">'+esc(a.name)+'</span><strong class="coin-balance">'+coinMoney(a.balance,a.currency)+'</strong></button>'}).join('');
 html+=section('Accounts','All accounts','accounts',accountHtml?'<div class="account-grid">'+accountHtml+'</div>':'<div class="empty-card">No accounts yet. <button class="link-button" data-route="accounts">Add an account →</button></div>');
 const categories=favoriteCategories(state,d.categories);
 const categoryHtml=categories.map((c,i)=>{const [bg,fg]=color(c.color,state.categories.findIndex(x=>x.id===c.id));const progress=!privacy&&c.limit>0?Math.min(100,Math.max(0,c.spent/c.limit*100)):0;return '<div class="category-card"><button type="button" class="category-item" data-category="'+esc(c.id)+'" style="'+style(bg,fg)+';--progress:'+progress+'%"><span class="category-line"><span class="category-ring">'+icon(c.icon||['food','card','fuel','home','diamond','wallet'][i])+'</span><span class="category-name">'+esc(c.name)+'</span></span><strong class="category-money">'+money(c.spent)+' / '+(c.limitConfigured?money(c.limit):'—')+'</strong><span class="category-prior">'+(c.priorKnown?'Prior '+money(c.prior)+' · same day':'No prior records')+'</span></button><button type="button" class="category-add" data-category-add="'+esc(c.id)+'" aria-label="Add expense: '+esc(c.name)+'">'+icon('plus')+'</button></div>'}).join('');
 html+=section('Spending categories','All categories','categories','<div class="white-block category-grid">'+categoryHtml+'</div>');
 const sorted=[...d.bills].sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,4);
 const billHtml=sorted.map((b,i)=>{const [bg,fg]=b.status==='paid'?['#d9eddd','#387f56']:b.status==='overdue'||b.status==='failed'?['#f7dfe8','#b35a80']:b.mode==='auto'?['#c3daf8','#3977b4']:i%2===1&&i!==3?['#f8efc7','#9d7c2a']:['#f7dfe8','#b35a80'];const label=b.status==='paid'?'Paid':b.status==='skipped'?'Skipped':b.status==='failed'?'Failed · review':b.status==='overdue'?'Overdue · pay':b.status==='pending'?'Verify charge':b.mode==='auto'?'Auto scheduled':'Mark paid';return '<button type="button" class="bill-ticket" style="'+style(bg,fg)+'" data-occurrence="'+esc(b.id)+'" data-txn="'+esc(b.transactionId||'')+'" data-status="'+esc(b.status)+'">'+svgTicket(bg,fg)+'<span class="bill-name">'+esc(b.name)+'</span><strong class="bill-value">'+(b.status==='paid'?money(b.paidAmount,b.paidCurrency||b.currency):(b.amountType==='variable'&&!privacy?'~':'')+money(b.amount,b.currency))+'</strong><span class="bill-date">'+dateShort(b.dueDate)+'</span><span class="bill-status">'+label+'</span></button>'}).join('');
 html+=section('Bills this cycle','All bills','bills',billHtml?'<div class="bill-grid">'+billHtml+'</div>':'<div class="empty-card">No bills scheduled. <button class="link-button" data-route="bills">Add a recurring bill →</button></div>');
 const first=datePlus(date,-dateParts(date).getDay()),last=datePlus(first,6);const weekBills=occurrences(state,first,last,date);
 const week=Array.from({length:7},(_,i)=>{const day=datePlus(first,i);const postings=state.transactions.filter(t=>t.date===day&&['expense','refund'].includes(t.type));const regular=postings.filter(t=>!t.occurrenceId).reduce((sum,t)=>sum+(t.type==='refund'?-1:1)*usdMinor(t),0);const paid=postings.filter(t=>t.occurrenceId).reduce((sum,t)=>sum+usdMinor(t),0);const due=weekBills.filter(b=>b.dueDate===day&&!['paid','skipped'].includes(b.status));const outstanding=due.reduce((sum,b)=>sum+b.usdMinor,0);let billAmt=paid||outstanding;let cls=due.some(b=>['overdue','failed'].includes(b.status))?'bill-overdue':'bill-upcoming';let dtext=regular?'<span class="week-value">'+money(regular)+'</span>':(!billAmt?'<span class="week-value">—</span>':'');if(paid)dtext+='<span class="week-bill bill-paid">'+money(paid)+'*</span>';if(outstanding)dtext+='<span class="week-bill '+cls+'">'+(due.some(b=>b.amountType==='variable')&&!privacy?'~':'')+money(outstanding)+'*</span>';return '<button class="week-cell'+(day===date?' selected':'')+'" type="button" data-day="'+day+'" aria-label="'+esc(day)+(regular?', spending '+money(regular):'')+(billAmt?', '+(paid?'paid bill':'scheduled bill')+' '+money(billAmt):'')+'"><span class="dow">'+['S','M','T','W','T','F','S'][i]+'</span><strong>'+dateParts(day).getDate()+'</strong>'+dtext+'</button>'}).join('');
 html+=section('Activity calendar','Full calendar','activity','<div class="white-block week">'+week+'</div><div class="legend" aria-label="Bill status legend"><span class="bill-paid">* Paid</span><span class="bill-overdue">* Overdue</span><span class="bill-upcoming">* Upcoming</span></div>');
 app.innerHTML=html;app.querySelectorAll('[data-backup-reminder]').forEach(b=>b.addEventListener('click',()=>navigate('settings',{focusSection:'backup'})));app.querySelectorAll('[data-privacy-eye]').forEach(b=>b.addEventListener('click',togglePrivacy));app.querySelectorAll('[data-route]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.route,b.dataset.route==='income'?{incomeBack:'home'}:{})));app.querySelectorAll('[data-account]').forEach(b=>b.addEventListener('click',()=>navigate('accounts',{accountId:b.dataset.account})));app.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>navigate('categories',{categoryId:b.dataset.category})));app.querySelectorAll('[data-category-add]').forEach(b=>b.addEventListener('click',()=>openEntry({type:'expense',categoryId:b.dataset.categoryAdd})));app.querySelectorAll('[data-occurrence]').forEach(b=>b.addEventListener('click',()=>b.dataset.status==='skipped'?navigate('bills'):openEntry(b.dataset.txn?{transactionId:b.dataset.txn}:{type:'expense',occurrenceId:b.dataset.occurrence})));app.querySelectorAll('[data-day]').forEach(b=>b.addEventListener('click',()=>navigate('activity',{selectedDate:b.dataset.day})));
}
function renderMore(ctx){
 const sections=[
  ['Financial overview',[
   ['Quick summary','Today, week, month, payday cycle and year','summary','calendar'],
   ['Dashboards','Visual spending, income and budget charts','dashboard','budget'],
   ['Financial health','Net worth, balance history and savings progress','health','chart']]],
  ['Spending analysis',[
   ['Spending trends','Compare periods and find what changed','trends','chart'],
   ['Lookback','Custom dates, spending breakdowns and classifications','lookback','chart'],
   ['Detailed reports','Transaction filters and visual breakdowns','reports','chart']]],
  ['Outlook',[
   ['Cash-flow forecast','Commitments and projected account balances','forecast','arrow']]]
 ];
 app.innerHTML='<header class="more-page-header"><h1>Insights</h1><p class="muted">Understand your spending, income and financial outlook</p></header>'+sections.map(([heading,entries])=>'<section class="more-section"><h2>'+heading+'</h2><div class="card more-menu">'+entries.map(([n,desc,r,ico])=>'<button class="list-row more-row" data-route="'+r+'"><span class="more-icon">'+icon(ico)+'</span><span><strong>'+n+'</strong><small class="muted">'+desc+'</small></span><span class="more-chevron">›</span></button>').join('')+'</div></section>').join('');app.querySelectorAll('[data-route]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.route)))
}
function catchUpBills(){
 if(drafts.dirty)return;
 const state=store.getState();
 if(!state.bills.some(b=>b.active!==false&&b.autoRecordFrom))return;
 const result=recordDueBills(state,state.settings?.demoDate||today());
 if(result.recorded||result.review){
  store.save(state);
  announce((result.recorded?result.recorded+' scheduled payment'+(result.recorded===1?'':'s')+' recorded. ':'')+(result.review?result.review+' scheduled payment'+(result.review===1?' requires':'s require')+' review.':''));
 }
}
function render(preserve=false){
 if(quickAddDialog?.open)closeQuickAdd();
 const top=window.scrollY;lastRenderDate=today();
 document.body.dataset.page=route.name;
 try{
  catchUpBills();app.className='';if(route.name==='legal'){renderLegal(app,{store,onBack:()=>navigate('settings'),beforeCommit,onCommitted:()=>drafts.clear()});renderNav();return}if(route.name==='settings'||route.name==='lists'){renderSettings(app,{store,version:VERSION,menuIcon:icon,effectivePrivacy,onPrivacyChange:applyPrivacyPreference,onChange:()=>{},onNavigate:navigate,listsOnly:route.name==='lists',focusSection:route.focusSection,beforeCommit,onCommitted:()=>drafts.clear(),confirmDiscard:discardInternal});renderNav();if(preserve)requestAnimationFrame(()=>window.scrollTo(0,top));return}const ctx=stateContext();if(route.name==='home')renderHome(ctx);
  else if(route.name==='more')renderMore(ctx);
  
  else if(route.name==='lookback')renderLookback(app,ctx,route);
  else if(route.name==='forecast')renderForecast(app,ctx,route);
  else if(route.name==='summary')renderSummary(app,ctx,route);
  else if(route.name==='health')renderFinancialHealth(app,ctx);
  else if(route.name==='income')renderIncome(app,ctx,route);
  else if(route.name==='payees')renderPayees(app,ctx,route.payeeKey);
  else if(route.name==='favourites')renderFavourites(app,ctx);
  else if(route.name==='tags')renderTags(app,ctx,route.tagKey,route.tagYear);
  else if(route.name==='accounts')renderAccounts(app,ctx,route.accountId,route);
  else if(route.name==='entry')renderEntry(app,ctx,route.options||{});
  else {renderView(route.name,app,{...ctx,selectedDate:route.selectedDate,categoryId:route.categoryId});delete route.selectedDate;}
  renderNav();if(preserve)requestAnimationFrame(()=>window.scrollTo(0,top))
 }catch(error){console.error(error);app.innerHTML='<div class="empty-card"><h2>Could not open this screen</h2><p>'+esc(error.message||error)+'</p><div class="actions"><button class="primary" id="error-home">Return home</button><button class="secondary" id="error-settings">Settings &amp; recovery</button></div></div>';app.querySelector('#error-home').onclick=()=>navigate('home',{},true);app.querySelector('#error-settings').onclick=()=>navigate('settings',{},true);renderNav()}
}
window.addEventListener('popstate',event=>{
 if(!drafts.discard()){history.pushState(route,'',location.pathname+location.search+'#'+route.name);return}
 route=event.state&&routes.has(event.state.name)?event.state:{name:'home'};render();window.scrollTo(0,0)
});
window.addEventListener('storage',event=>{
 if(!isFinanceStorageEvent(event))return;
 if(drafts.dirty){drafts.conflict();announce('Finance changed in another window. Your draft is preserved; reopen before saving.');return}
 render(true)
});
function checkRollover(){if(lastRenderDate===today())return;try{if(store.getMode()==='demo'){lastRenderDate=today();return}}catch{return}if(drafts.dirty){if(!drafts.stale){drafts.conflict();announce('A new day has started. Your draft is preserved; reopen before saving.')}return}render(true)}
window.addEventListener('focus',checkRollover);
window.addEventListener('resize',syncHomeNavReference);
document.fonts?.ready?.then?.(syncHomeNavReference);
document.addEventListener?.('visibilitychange',()=>{if(!document.hidden)checkRollover()});
window.setInterval?.(checkRollover,30000);
window.addEventListener('beforeunload',event=>{if(drafts.dirty){event.preventDefault();event.returnValue=''}});

history.replaceState(route,'',location.pathname+location.search+'#home');render();
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{window.financeServiceWorker=reg;}).catch(error=>console.warn('Offline shell unavailable',error));
 let reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(window.financeUpdateApproved&&!reloaded){reloaded=true;location.reload()}});
}
