import {createBulkUI,clearBulkSelection,clearBulkPreview,bulkRowControl,renderBulkControls} from './bulk.js';
import {transactionTags} from './tags-data.js';
import * as C from './core.js';
import {renderFinancialTrends} from './report-trends.js';
import {favouriteStar,toggleFavouriteFromView} from './favourites.js';
import {recurrenceFields,readRecurrence,wireRecurrenceFields,recurrenceLabel} from './recurrence.js';

/* Detail views are mounted by the shell; only the shell persists state. */
const e=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const clone=o=>typeof structuredClone==='function'?structuredClone(o):JSON.parse(JSON.stringify(o));
const D=d=>new Date(d+'T12:00:00Z');
const ds=d=>d.toISOString().slice(0,10);
const plus=(d,n)=>{const t=D(d);t.setUTCDate(t.getUTCDate()+n);return ds(t)};
const monthStart=d=>d.slice(0,7)+'-01';
const monthOffset=(d,n)=>{const t=D(monthStart(d));t.setUTCMonth(t.getUTCMonth()+n);return ds(t)};
const monthEnd=d=>plus(monthOffset(d,1),-1);
const dayDiff=(a,b)=>Math.round((D(b)-D(a))/86400000);
const titleDate=(d,full=true)=>D(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',...(full?{year:'numeric'}:{}),timeZone:'UTC'});
const monthTitle=d=>D(d).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
const minDate=(a,b)=>a<b?a:b;
const statusLabel=(s,mode)=>s==='upcoming'&&mode==='auto'?'Auto scheduled':({paid:'Paid',overdue:'Overdue',upcoming:'Upcoming',scheduled:'Auto scheduled',pending:'Pending verification',unverified:'Pending verification',due:'Due today',skipped:'Skipped',failed:'Failed',partial:'Part-paid'}[s]||'Upcoming');
const statusClass=s=>['paid','overdue','failed','scheduled','skipped'].includes(s)?s:'upcoming';
const badge=(s,mode)=>'<span class="v-badge v-'+statusClass(s)+'">'+e(statusLabel(s,mode))+'</span>';
const baseAmount=(n,ctx,currency='USD')=>ctx.privacy?'•••':n===null?'—':C.formatMoney(Number(n)||0,currency);
const fmtInput=(minor,currency='USD')=>C.currencyInput(Number(minor)||0,currency);
const fmtCurrency=(minor,currency,ctx)=>baseAmount(minor,ctx,currency);
const opts=(rows,value)=>rows.map(([key,label])=>'<option value="'+e(key)+'"'+(String(key)===String(value)?' selected':'')+'>'+e(label)+'</option>').join('');
const field=(label,html)=>'<label>'+e(label)+html+'</label>';
const btn=(label,attr,cls='')=>'<button type="button" class="'+cls+'" '+attr+'>'+e(label)+'</button>';
const addAction=(label,attr)=>'<button type="button" class="v-primary finance-add-action" '+attr+'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>'+e(label)+'</span></button>';
const truncAmount=(n,ctx)=>ctx.privacy?'•••':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:1}).format(n/100);
const nameOf=(items,id,fallback='')=>items.find(x=>x.id===id)?.name||fallback;
const sum=(xs,fn)=>xs.reduce((a,x)=>a+fn(x),0);
const displayTransaction=(t,ctx)=>{
 const account=t.payments?.length?'Split payment · '+t.payments.length+' accounts':nameOf(ctx.state.accounts,t.accountId,'Account');
 const kind=t.transferFeeOf?'Transfer fee':t.reimbursement?'Reimbursement':({expense:'Expense',refund:'Refund',income:'Income',transfer:'Transfer',adjustment:'Balance adjustment'}[t.type]||'Transaction');
 const category=t.type==='income'?C.incomeCategoryName(ctx.state,t.incomeCategoryId)+(t.incomeSubcategory?' · '+t.incomeSubcategory:''):t.allocations?.length?'Split · '+t.allocations.length+' allocations':nameOf(ctx.state.categories,t.categoryId,'');
 const descr=t.type==='transfer'?account+' → '+nameOf(ctx.state.accounts,t.toAccountId,'Account'):[t.reimbursement?'Reimbursement':'',account,category,t.subcategory].filter(Boolean).join(' · ');
 const matched=(t.allocations?.length||t.payments?.length)&&ctx.reportAllocations?ctx.reportAllocations.filter(a=>a.transactionId===t.id):null;
 const matchedAmount=matched?.length?sum(matched,a=>a.amount):t.amount;
 const matchedCats=matched?.reduce((list,a)=>{const old=list.find(x=>x.categoryId===a.categoryId&&x.subcategory===a.subcategory);if(old){old.amount+=a.amount;old.usdMinor+=a.usdMinor;}else list.push({...a});return list;},[]);
 const am=fmtCurrency(matchedAmount,t.currency||'USD',ctx);
 const prefix=t.type==='expense'?'−':t.type==='income'||t.type==='refund'?'+':'';
 const label=t.transferFeeOf?'Transfer fee · '+(t.payee||'Bank'):t.payee||kind;
 return '<div class="v-list-item"><div class="v-row"><strong class="v-wrap">'+e(label)+'</strong><strong class="v-number '+(t.type==='income'||t.type==='refund'?'v-positive':t.type==='expense'?'v-negative':'')+'">'+e(prefix+am)+'</strong></div><div class="v-row"><span class="v-muted v-wrap">'+e(descr||kind)+'</span>'+'<span class="v-transaction-actions">'+favouriteStar(ctx.state,t)+btn('View / edit','data-edit-entry="'+e(t.id)+'"','v-quiet')+'</span></div>'+ (t.allocations?.length?'<div class="v-split-detail">'+(matchedAmount!==t.amount?'<small>Total transaction: '+e(fmtCurrency(t.amount,t.currency,ctx))+'</small>':'')+(matchedCats||C.transactionAllocations(t)).map(a=>'<p>'+e(nameOf(ctx.state.categories,a.categoryId,'Category')+(a.subcategory?' · '+a.subcategory:''))+' <strong>'+e(fmtCurrency(a.amount,t.currency,ctx))+'</strong></p>').join('')+'</div>':'')+(t.payments?.length&&matchedAmount!==t.amount?'<small>Total expense: '+e(fmtCurrency(t.amount,t.currency,ctx))+' · Category shares are proportional.</small>':'')+(t.payments?.length?'<p>Payments: '+t.payments.map(p=>e(nameOf(ctx.state.accounts,p.accountId,'Account')+' '+fmtCurrency(p.amount,ctx.state.accounts.find(a=>a.id===p.accountId)?.currency||t.currency,ctx))).join(' · ')+'</p>':'')+(t.tipAmount?'<p>Tip included: '+e(fmtCurrency(t.tipAmount,t.currency,ctx))+'</p>':'')+(t.cashChange?'<p>Cash tendered '+e(fmtCurrency(t.cashChange.tenderedAmount,t.currency,ctx))+' · Change '+e(fmtCurrency(t.cashChange.receivedAmount,ctx.state.accounts.find(a=>a.id===t.cashChange.accountId)?.currency||t.cashChange.receivingCurrency||'LBP',ctx))+' → '+e(nameOf(ctx.state.accounts,t.cashChange.accountId,'Account'))+'</p>':'')+(transactionTags(ctx.state,t).length?'<div class="v-tx-tags">'+transactionTags(ctx.state,t).map(tag=>'<span># '+e(tag)+'</span>').join('')+'</div>':'')+(t.note?'<p>'+e(t.note)+'</p>':'')+'</div>';
};
const model={categoryHistory:{},search:{query:'',type:'all',account:'',limit:50,privacy:null},activity:{day:null,month:null,filter:'all'},trends:{period:'cycle',count:12,basis:'elapsed',category:'',account:'',payee:'',subcategory:'',group:'category'},lastDemo:null};
function setup(ctx){const date=ctx.date||C.today();if(model.lastDate&&model.activity.day===model.lastDate&&model.lastDate!==date){model.activity.day=date;model.activity.month=monthStart(date)}model.lastDate=date;if(model.lastDemo!==ctx.state.demo||!model.activity.day){model.activity={day:date,month:monthStart(date),filter:'all'};model.search={query:'',type:'all',account:'',limit:50,privacy:null};model.trends={period:'cycle',count:12,basis:'elapsed',category:'',account:'',payee:'',subcategory:'',group:'category'};model.lastDemo=ctx.state.demo;model.categoryHistory={};editingBill=null;revealBudget=false;budgetEditOpen=false;budgetCycleStart=null;visualPeriod="cycle";reportFilter=null;reportError=""}return date}
function selectedClass(active){return active?'v-selected':''}
function mutate(ctx,fn){const draft=clone(ctx.state);const result=fn(draft);ctx.onChange(result&&result.version?result:draft)}
function mountError(container,error){let target=container.querySelector('[data-view-error]');if(!target){target=document.createElement('p');target.className='v-error';target.dataset.viewError='';container.prepend(target)}target.textContent=error?.message||String(error)}
function wrap(action,container){return ev=>{try{action(ev)}catch(error){mountError(container,error)}}}
function bind(container,selector,type,action){container.querySelectorAll(selector).forEach(el=>el.addEventListener(type,wrap(ev=>action(ev,el),container)))}
function header(title,text,back=''){return '<header>'+back+'<h1>'+e(title)+'</h1><p>'+e(text)+'</p></header>'}
const moreBack=()=>btn('‹ Insights','data-more-back','v-quiet');
function bindMore(container,ctx){bind(container,'[data-more-back]','click',()=>ctx.navigate('more'))}
function card(html,extra=''){return '<section class="v-card '+extra+'">'+html+'</section>'}

// Fixed USD-equivalent thresholds make intensity comparable across months.
 // Zero or negative net spending is neutral; scheduled bills never count.
export function calendarHeatLevel(minor){return minor<=0?0:minor<5000?1:minor<15000?2:minor<30000?3:4}
function renderActivity(container,ctx,date){
 const state=model.activity, today=date, month=state.month, chosen=state.day, start=monthStart(month), end=monthEnd(month);
 const first=plus(start,-D(start).getUTCDay()), last=plus(end,6-D(end).getUTCDay());
 const tx=ctx.state.transactions, occ=C.occurrences(ctx.state,first,last,today);
 // A paid bill highlights the date of its actual linked payment, including payments
 // made in a different calendar month than the originally scheduled date.
 const occMap=new Map(occ.map(o=>[o.id,o]));
 for(const t of tx.filter(t=>t.occurrenceId&&t.date>=first&&t.date<=last&&t.occurrence?.dueDate&&!occMap.has(t.occurrenceId))){
   const due=t.occurrence.dueDate, o=C.occurrences(ctx.state,due,due,today).find(x=>x.id===t.occurrenceId);if(o)occMap.set(o.id,o)
 }
 const allOcc=[...occMap.values()];
 const occByDate=d=>allOcc.filter(o=>o.status==='paid'?o.paidDate===d:o.dueDate===d);
 
 const expensesByDay=new Map();for(const t of tx.filter(t=>t.date>=first&&t.date<=last&&(t.type==='expense'||t.type==='refund'))){expensesByDay.set(t.date,(expensesByDay.get(t.date)||0)+transactionUSD(t)*(t.type==='refund'?-1:1))}const expense=d=>expensesByDay.get(d)||0;
 let grid=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(v=>'<div class="v-weekday">'+v+'</div>').join('');
 for(let d=first;d<=last;d=plus(d,1)){
   const daily=expense(d), dailyOcc=occByDate(d), dots=[...new Set(dailyOcc.map(o=>statusClass(o.status)))];
   const scheduled=sum(dailyOcc.filter(o=>!['paid','skipped'].includes(o.status)),o=>o.usdMinor);const scheduleClass=dailyOcc.some(o=>['overdue','failed'].includes(o.status))?'v-negative':'v-blue';
   const estimated=dailyOcc.some(o=>o.amountType==='variable'&&!['paid','skipped'].includes(o.status));
   const label=titleDate(d)+(d===today?', today':'')+(daily?', spent '+baseAmount(daily,ctx):'')+(dailyOcc.length?', '+dailyOcc.map(o=>statusLabel(o.status,o.mode)+(o.amountType==='variable'&&!['paid','skipped'].includes(o.status)?' estimated variable bill':'')).join(', '):'');
   grid+='<button class="v-day '+selectedClass(d===chosen)+' '+(d.slice(0,7)!==month.slice(0,7)?'v-other':'')+'" data-day="'+d+'" type="button"'+(!ctx.privacy?' data-heat="'+calendarHeatLevel(daily)+'"':'')+' aria-label="'+e(label)+'" aria-pressed="'+String(d===chosen)+'"'+(d===today?' aria-current="date"':'')+'>'+(d===today?'<span class="v-today-marker" aria-hidden="true">Today</span>':'')+'<strong>'+parseInt(d.slice(8),10)+'</strong><small>'+(daily?e(truncAmount(daily,ctx)):'—')+'</small>'+(scheduled?'<small class="'+scheduleClass+'">'+e((estimated?'~':'')+truncAmount(scheduled,ctx))+'*</small>':'')+'<span class="v-dots">'+dots.map(s=>'<i class="v-dot v-'+s+'"></i>').join('')+'</span></button>';
 }
 const txDay=tx.filter(t=>t.date===chosen), selectedOcc=allOcc.filter(o=>o.dueDate===chosen||o.paidDate===chosen);
 const summary=C.spendingReport(ctx.state,{start:chosen,end:chosen});
 let html='<header class="v-activity-header"><div><h1>Activity</h1><p>Your spending calendar. Scheduled bills stay separate until verified.</p></div><button type="button" data-action="search-all" class="v-search-icon" aria-label="Search all transactions" title="Search all transactions">'+searchIcon+'</button></header>';
 html+='<div class="v-grid2 v-activity-shortcuts">'+btn('Income ›','data-activity-income aria-label="Income records"','v-secondary')+btn('Reimbursements ›','data-activity-reimbursements aria-label="Reimbursements"','v-secondary')+'</div>';
 html+=card('<div class="v-row">'+btn('‹','data-month="-1" aria-label="Previous month"','v-quiet')+'<h2>'+e(monthTitle(month))+'</h2>'+btn('›','data-month="1" aria-label="Next month"','v-quiet')+'</div><div class="v-month">'+grid+'</div><div class="v-legend"><span><i class="v-dot v-paid"></i>Paid</span><span><i class="v-dot v-overdue"></i>Overdue</span><span><i class="v-dot v-upcoming"></i>Scheduled / upcoming</span><span>* Not posted</span><span>~ Includes variable estimate</span></div>'+(!ctx.privacy?'<div class="v-heat-legend" aria-label="Daily actual net spending in USD equivalent: no positive spending, under 50, 50 to under 150, 150 to under 300, 300 or more"><span>Net spending</span>'+[[0,'None'],[1,'&lt;$50'],[2,'$50–&lt;150'],[3,'$150–&lt;300'],[4,'$300+']].map(([level,label])=>'<span><i data-heat="'+level+'"></i>'+label+'</span>').join('')+'</div>':'')+btn('Back to today','data-action="today"','v-quiet'));
 html+=card('<div class="v-row"><h2>'+e(titleDate(chosen))+'</h2>'+(chosen<=today?addAction('Add transaction','data-action="add-day"'):'')+'</div><div class="v-grid2"><div><p>Actual net spending</p><strong class="v-value">'+e(baseAmount(summary.expenses,ctx))+'</strong></div><div><p>Income received</p><strong class="v-value v-positive">'+e(baseAmount(summary.income,ctx))+'</strong></div></div><div class="v-filter">'+[['all','All'],['expense','Expenses'],['income','Income'],['transfer','Transfers'],['refund','Refunds'],['reimbursement','Reimbursements']].map(([k,v])=>btn(v,'data-activity-filter="'+k+'"',selectedClass(state.filter===k))).join('')+'</div><div class="v-list">'+(txDay.filter(t=>state.filter==='all'||(state.filter==='reimbursement'?t.reimbursement===true:state.filter==='refund'?t.type==='refund'&&!t.reimbursement:t.type===state.filter)).map(t=>displayTransaction(t,ctx)).join('')||'<div class="v-empty">No matching posted transactions.</div>')+'</div>');
 html+=card('<h2>Bills linked to this day</h2><p>Variable bills show estimates until you confirm actual payment. A paid bill appears on the date you pay it. Calendar amounts with * are not posted.</p>'+ (selectedOcc.map(o=>occurrenceItem(o,ctx,{controls:true})).join('')||'<div class="v-empty">No bills scheduled.</div>'));
 container.innerHTML=html;
 bind(container,'[data-action="search-all"]','click',()=>{model.search.query='';model.search.type='all';model.search.account='';model.search.limit=50;ctx.navigate('search')});
 bind(container,'[data-activity-income]','click',()=>ctx.navigate('income',{incomeBack:'activity'}));
 bind(container,'[data-activity-reimbursements]','click',()=>ctx.navigate('reimbursements'));
 bind(container,'[data-day]','click',(_,el)=>{state.day=el.dataset.day;state.month=monthStart(state.day);renderActivity(container,ctx,date)});
 bind(container,'[data-month]','click',(_,el)=>{state.month=monthOffset(state.month,Number(el.dataset.month));state.day=state.month;renderActivity(container,ctx,date)});
 bind(container,'[data-action="today"]','click',()=>{state.day=today;state.month=monthStart(today);renderActivity(container,ctx,date)});
 bind(container,'[data-action="add-day"]','click',()=>ctx.openEntry({type:'expense',date:chosen}));
 bind(container,'[data-activity-filter]','click',(_,el)=>{state.filter=el.dataset.activityFilter;renderActivity(container,ctx,date)});
 entryEvents(container,ctx);occurrenceEvents(container,ctx,date);
}


const searchIcon='<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
const searchText=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const searchType=t=>t.reimbursement?'reimbursement':t.transferFeeOf?'fee':t.type;
const searchTypes=[['all','All types'],['expense','Expenses'],['income','Income'],['transfer','Transfers'],['refund','Refunds'],['reimbursement','Reimbursements'],['adjustment','Adjustments'],['fee','Transfer fees']];
function indexedAmounts(s,t){
 const currency=id=>s.accounts.find(a=>a.id===id)?.currency;
 const amounts=[];
 const add=(minor,code)=>{if(Number.isSafeInteger(minor)&&C.isCurrencyCode(code))amounts.push({minor,code})};
 add(t.amount,t.currency);add(t.accountAmount,currency(t.accountId));add(t.toAmount,currency(t.toAccountId));
 for(const p of t.payments||[])add(p.amount,currency(p.accountId));
 for(const a of t.allocations||[])add(a.amount,t.currency);
 if(t.cashChange){add(t.cashChange.tenderedAmount,currency(t.accountId)||t.currency);add(t.cashChange.receivedAmount,currency(t.cashChange.accountId)||t.cashChange.receivingCurrency||'LBP')}
 // An included tip is part of the expense and can be searched by its actual amount.
 add(t.tipAmount,t.currency);
 return amounts;
}
function queryWords(query){
 const normalized=searchText(query).replace(/\b([a-z]{3})\s+(?=\d)/g,(m,c)=>C.isCurrencyCode(c.toUpperCase())?c+':':m).replace(/\$\s+(?=\d)/g,'$');
 return (normalized.match(/#"[^"]+"|"[^"]+"|\S+/g)||[]).map(word=>word.startsWith('#"')&&word.endsWith('"')?'#'+word.slice(2,-1):word.startsWith('"')&&word.endsWith('"')?word.slice(1,-1):word);
}
function currencyAmountMatches(word,amounts){
 const match=word.match(/^(?:([a-z]{3}):?|\$)?(-?\d[\d,]*(?:\.\d+)?)$/);
 if(!match)return false;
 const code=word.startsWith('$')?'USD':match[1]?.toUpperCase();if(code&&!C.isCurrencyCode(code))return false;
 const raw=match[2].replace(/^-/, '');
 return amounts.some(a=>{
  if(code&&a.code!==code)return false;
  try{return Math.abs(a.minor)===C.parseMoney(raw,a.code)}catch{return false}
 });
}
const searchDateFormats=[
 new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}),
 new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}),
 new Intl.DateTimeFormat('en-GB',{timeZone:'UTC'}),new Intl.DateTimeFormat('en-US',{timeZone:'UTC'}),
 new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})
];
function makeSearchIndex(s,privacy){
 const accounts=new Map(s.accounts.map(a=>[a.id,a.name])),cats=new Map(s.categories.map(a=>[a.id,a.name])),dateCache=new Map();
 return s.transactions.map(t=>{
  const kind=searchType(t);
  if(!dateCache.has(t.date)){const date=D(t.date);dateCache.set(t.date,[t.date,...searchDateFormats.map(fmt=>fmt.format(date))])}
  const categoryFields=[t.type==='income'?C.incomeCategoryName(s,t.incomeCategoryId):'',t.incomeSubcategory,t.categoryId?cats.get(t.categoryId):'',t.subcategory,...(t.allocations||[]).flatMap(a=>[cats.get(a.categoryId),a.subcategory])];
  const accountFields=[t.accountId,t.toAccountId,t.cashChange?.accountId,...(t.payments||[]).map(p=>p.accountId)].filter(Boolean).map(id=>accounts.get(id));
  const dateFields=dateCache.get(t.date);
  const kinds=kind==='reimbursement'?'reimbursement refund':kind==='fee'?'transfer fee expense':kind;
  const tags=transactionTags(s,t).map(searchText);
  const fields=[t.payee,t.note,...categoryFields,...accountFields,...dateFields,kinds,...tags].map(searchText);
  // Amount lookup is entirely unavailable in private mode; visible text/date fields remain searchable.
  const amounts=privacy?[]:indexedAmounts(s,t);
  return {t,kind,fields,tags,amounts,currencies:amounts.map(a=>searchText(a.code))};
 }).sort((a,b)=>b.t.date.localeCompare(a.t.date)||(b.t.createdAt||'').localeCompare(a.t.createdAt||'')||b.t.id.localeCompare(a.t.id));
}
function querySearchIndex(index,{query='',type='all',account=''}={}){
 const words=queryWords(query);
 return index.filter(({t,kind,fields,tags,amounts,currencies})=>{
  if(type!=='all'&&!(type==='expense'?t.type==='expense':kind===type))return false;
  if(account&&!C.transactionUsesAccount(t,account))return false;
  return words.every(word=>{
   const w=word.replace(/^#/,'');
   if(word.startsWith('#'))return !!w&&tags.some(tag=>tag.includes(w));
   const explicitAmount=/^(?:usd|lbp):?\d|^\$-?\d/.test(w);
   if(explicitAmount)return currencyAmountMatches(w,amounts);
   return fields.some(f=>f.includes(w))||currencies.includes(w)||currencyAmountMatches(w,amounts);
  });
 }).map(row=>row.t);
}
/** All posted ledger rows, regardless of selected calendar period; one result per transaction. */
export function searchTransactions(s,{query='',type='all',account='',privacy=false}={}){
 return querySearchIndex(makeSearchIndex(s,privacy),{query,type,account});
}
function renderSearch(container,ctx){
 const state=model.search,bulk=createBulkUI();
 if(state.privacy!==ctx.privacy){state.query='';state.limit=50;state.privacy=ctx.privacy}
 container.innerHTML='<header class="v-search-header"><button type="button" data-search-back class="v-quiet">‹ Activity</button><h1>Search transactions</h1><p>Search all dates in your posted transaction history.</p></header>'+
 card('<label>Search<input data-global-search type="search" placeholder="'+e(ctx.privacy?'Payee, category, tag, note or date':'Payee, category, tag, note, amount or date')+'" value="'+e(state.query)+'" autocomplete="off" spellcheck="false" /></label>'+
 '<div class="v-grid2">'+field('Type','<select data-search-type>'+opts(searchTypes,state.type)+'</select>')+field('Account','<select data-search-account>'+opts([['','All accounts'],...ctx.state.accounts.map(a=>[a.id,a.name+' · '+a.currency])],state.account)+'</select>')+'</div>'+
 (ctx.privacy?'<p>Private mode: balances and amounts are hidden, and amounts are not searchable.</p>':'<p>Try a payee, #tag (use quotes for a multiword tag), date, or an exact amount such as $24.50 or LBP 537,000.</p>')+
 '<div class="v-bulk-actions"><button type="button" data-search-clear class="v-quiet">Clear search and filters</button><button type="button" data-bulk-mode aria-pressed="false" class="v-quiet">Bulk edit</button></div>','v-search-controls')+'<section data-bulk-panel class="v-card v-bulk-panel" hidden></section><div data-search-results class="v-search-results"></div>';
 const results=container.querySelector('[data-search-results]');if(!results)return;
 const index=makeSearchIndex(ctx.state,ctx.privacy);
 function draw(){
  const all=querySearchIndex(index,{query:state.query,type:state.type,account:state.account});
  const visible=all.slice(0,state.limit),groups=new Map();
  for(const t of visible){if(!groups.has(t.date))groups.set(t.date,[]);groups.get(t.date).push(t)}
  const transactionDetail=t=>{
   if(t.type!=='transfer')return '';
   const from=ctx.state.accounts.find(a=>a.id===t.accountId),to=ctx.state.accounts.find(a=>a.id===t.toAccountId);
   if(from&&to&&Number.isSafeInteger(t.accountAmount)&&Number.isSafeInteger(t.toAmount)&&from.currency!==to.currency)return '<p>From '+e(baseAmount(t.accountAmount,ctx,from.currency))+' · To '+e(baseAmount(t.toAmount,ctx,to.currency))+'</p>';
   return '';
  };
  results.innerHTML='<p class="v-search-count" role="status">'+all.length+' '+(all.length===1?'transaction':'transactions')+(all.length>visible.length?' · Showing '+visible.length:'')+'</p>'+
   ([...groups].map(([day,rows])=>card('<h2>'+e(titleDate(day))+'</h2><div class="v-list">'+rows.map(t=>'<div class="v-search-result">'+bulkRowControl(bulk,t)+displayTransaction(t,ctx)+transactionDetail(t)+'</div>').join('')+'</div>','v-search-group')).join('')||card('<div class="v-empty">No matching transactions. Try a different search or clear the filters.</div>'))+
   (all.length>visible.length?btn('Show more','data-search-more','v-primary'):'');
  const toggle=container.querySelector('[data-bulk-mode]');if(toggle){toggle.textContent=bulk.active?'Exit bulk edit':'Bulk edit';toggle.setAttribute?.('aria-pressed',String(bulk.active));}
  renderBulkControls(container.querySelector('[data-bulk-panel]'),ctx,bulk,all,visible,draw);
  bind(results,'[data-bulk-check]','change',(_,el)=>{if(el.checked)bulk.selected.add(el.dataset.bulkCheck);else bulk.selected.delete(el.dataset.bulkCheck);clearBulkPreview(bulk);draw()});
  entryEvents(results,ctx);bind(results,'[data-search-more]','click',()=>{state.limit+=50;draw()});
 }
 const input=container.querySelector('[data-global-search]'),type=container.querySelector('[data-search-type]'),account=container.querySelector('[data-search-account]');
 bind(container,'[data-global-search]','input',(_,el)=>{state.query=el.value;state.limit=50;clearBulkSelection(bulk);draw()});
 bind(container,'[data-search-type]','change',(_,el)=>{state.type=el.value;state.limit=50;clearBulkSelection(bulk);draw()});
 bind(container,'[data-search-account]','change',(_,el)=>{state.account=el.value;state.limit=50;clearBulkSelection(bulk);draw()});
 bind(container,'[data-search-clear]','click',()=>{state.query='';state.type='all';state.account='';state.limit=50;clearBulkSelection(bulk);input.value='';type.value='all';account.value='';draw();input.focus()});
 bind(container,'[data-bulk-mode]','click',()=>{bulk.active=!bulk.active;clearBulkSelection(bulk);draw()});
 bind(container,'[data-search-back]','click',()=>ctx.navigate('activity'));
 draw();
}

function reportWindows(date,period,count,basis,payday){
 const current=period==='month'?{start:monthStart(date),end:monthEnd(date)}:C.cycleFor(date,payday);
 const elapsed=dayDiff(current.start,date)+1;
 let cursor=basis==='closed'?plus(current.start,-1):date, result=[];
 for(let i=0;i<count+(basis==='elapsed'?1:0);i++){
   const window=period==='month'?{start:monthStart(cursor),end:monthEnd(cursor)}:C.cycleFor(cursor,payday);
   const end=basis==='elapsed'?minDate(window.end,plus(window.start,elapsed-1)):window.end;
   result.push({start:window.start,end,fullEnd:window.end});cursor=plus(window.start,-1);
 }return result;
}
function groupValues(report,group,ctx,filters){
 const rows=report.allocationRows.filter(t=>!filters.payee||C.payeeKey(t.payee)===C.payeeKey(filters.payee));
 const payeeLabels=new Map(C.uniquePayees([...ctx.state.payees,...ctx.state.transactions.map(t=>t.payee)]).map(p=>[C.payeeKey(p),p]));
 const groups=Object.create(null);
 for(const tx of rows){
   const key=group==='payee'?(payeeLabels.get(C.payeeKey(tx.payee))||'No payee'):group==='account'?nameOf(ctx.state.accounts,tx.accountId,'Unknown account'):group==='subcategory'?(tx.subcategory||'Unclassified'):nameOf(ctx.state.categories,tx.categoryId,'Unclassified');
   const n=transactionUSD(tx)*(tx.type==='refund'?-1:1);
   groups[key]=(groups[key]||0)+n;
 }return groups
}
function transactionUSD(t){
 if(typeof C.usdMinor==='function')return C.usdMinor(t);
 if(Number.isInteger(t.usdMinor))return t.usdMinor;
 if(t.currency!=='USD')return C.usdValue(t.amount,t.currency,t.fx);
 return t.amount;
}
function renderTrends(container,ctx,date){
 const f=model.trends; const rows=reportWindows(date,f.period,f.count,f.basis,ctx.state.settings.payday).map(w=>{
  const r=C.spendingReport(ctx.state,{start:w.start,end:w.end,categoryId:f.category||undefined,accountId:f.account||undefined,payee:f.payee||undefined,subcategory:f.subcategory||undefined});
  const groups=groupValues(r,f.group,ctx,f);
  const expenses=f.payee?sum(Object.values(groups),v=>v):r.expenses;
  return {...w,...r,expenses,groups}
 });
 const max=Math.max(1,...rows.map(r=>Math.abs(r.expenses))), newest=rows[0],prior=rows[1];
 const priorRecorded=prior.transactions.length>0;const delta=newest.expenses-prior.expenses,pct=!priorRecorded||prior.expenses===0?'N/A':(delta>=0?'+':'')+(100*delta/Math.abs(prior.expenses)).toFixed(1)+'%';
 const label=f.basis==='elapsed'?'Same elapsed days':'Closed periods';
 const keys=[...new Set(rows.flatMap(r=>Object.keys(r.groups)))].sort((a,b)=>Math.abs(newest.groups[b]||0)-Math.abs(newest.groups[a]||0));
 let html=header('Spending trends','Compare actual spending consistently across periods. Transfers never count as income or expense.',moreBack());
 html+=card('<h2>Compare periods</h2><div class="v-filter">'+[['cycle','Payday cycles'],['month','Calendar months']].map(([v,l])=>btn(l,'data-trend-period="'+v+'"',selectedClass(f.period===v))).join('')+'</div><div class="v-filter">'+[3,6,12].map(n=>btn(String(n)+' prior','data-trend-count="'+n+'"',selectedClass(f.count===n))).join('')+'</div><div class="v-filter">'+[['elapsed','Same elapsed days'],['closed','Completed periods']].map(([v,l])=>btn(l,'data-trend-basis="'+v+'"',selectedClass(f.basis===v))).join('')+'</div><p>'+e(f.basis==='elapsed'?'The current period is compared with prior periods over the same number of elapsed days, capped at each period’s end.':'Only completed periods are included; the open period is excluded.')+'</p><div class="v-grid2">'+field('Category','<select data-filter="category">'+opts([['','All categories'],...ctx.state.categories.map(x=>[x.id,x.name])],f.category)+'</select>')+field('Account','<select data-filter="account">'+opts([['','All accounts'],...ctx.state.accounts.map(x=>[x.id,x.name])],f.account)+'</select>')+field('Payee','<select data-filter="payee">'+opts([['','All payees'],...C.uniquePayees([...ctx.state.payees,...ctx.state.transactions.map(x=>x.payee)]).sort((a,b)=>a.localeCompare(b)).map(x=>[C.payeeKey(x),x])],f.payee)+'</select>')+field('Subcategory','<select data-filter="subcategory">'+opts([['','All subcategories'],...[...new Set(ctx.state.categories.filter(c=>!f.category||c.id===f.category).flatMap(c=>c.subcategories))].sort().map(x=>[x,x])],f.subcategory)+'</select>')+field('Breakdown by','<select data-filter="group">'+opts([['category','Category'],['subcategory','Subcategory'],['payee','Payee'],['account','Account']],f.group)+'</select>')+'</div>');
 html+=card('<p>'+e(label+' · '+titleDate(newest.start,false)+' – '+titleDate(newest.end))+'</p><div class="v-row"><strong class="v-value">'+e(baseAmount(newest.expenses,ctx))+'</strong><span class="v-badge '+(delta>0?'v-overdue':'v-paid')+'">'+e(ctx.privacy?'•••':pct)+'</span></div><p>'+e(priorRecorded?'Prior: '+baseAmount(prior.expenses,ctx)+' · Change: '+baseAmount(delta,ctx):'No matching prior records')+'</p><div class="v-grid2"><div><p>Income received</p><strong>'+e(baseAmount(newest.income,ctx))+'</strong></div><div><p>Net cash flow</p><strong>'+e(baseAmount(newest.income-newest.expenses,ctx))+'</strong></div></div>','v-glass');
 html+=card('<h2>Net spending by period</h2><p>Posted expenses less refunds and reimbursements, converted using each transaction’s recorded exchange rate. Linked returns reduce the original payee’s spending.</p>'+rows.map(r=>'<div class="v-chart-row"><div class="v-row"><span class="v-muted">'+e(titleDate(r.start,false)+' – '+titleDate(r.end,false))+'</span><strong class="v-number">'+e(baseAmount(r.expenses,ctx))+'</strong></div><div class="v-track '+(r.expenses<0?'v-over':'')+'" aria-hidden="true"><span style="width:'+(ctx.privacy?0:Math.abs(r.expenses)/max*100)+'%"></span></div></div>').join(''));
 html+=card('<h2>Breakdown: '+e({category:'category',subcategory:'subcategory',payee:'payee',account:'account'}[f.group])+'</h2><p>Most recent two comparison periods.</p><div class="v-list">'+(keys.map(k=>{const a=newest.groups[k]||0,b=prior.groups[k]||0;return '<div class="v-list-item"><div class="v-row"><strong>'+e(k)+'</strong><strong>'+e(baseAmount(a,ctx))+'</strong></div><p>'+e(priorRecorded?'Prior '+baseAmount(b,ctx)+' · Change '+baseAmount(a-b,ctx):'No matching prior records')+'</p></div>'}).join('')||'<div class="v-empty">No matching expenses in these periods.</div>')+'</div>');
 container.innerHTML=html;
 bindMore(container,ctx);
 for(const key of ['period','count','basis'])bind(container,'[data-trend-'+key+']','click',(_,el)=>{f[key]=key==='count'?Number(el.dataset['trend'+key[0].toUpperCase()+key.slice(1)]):el.dataset['trend'+key[0].toUpperCase()+key.slice(1)];renderTrends(container,ctx,date)});
 bind(container,'[data-filter]','change',(_,el)=>{f[el.dataset.filter]=el.value;if(el.dataset.filter==='category')f.subcategory='';renderTrends(container,ctx,date)});
}

let revealBudget=false,budgetEditOpen=false,budgetCycleStart=null;
export function resetBudgetView(){budgetEditOpen=false;revealBudget=false;budgetCycleStart=null;}
function renderBudget(container,ctx,today){
 const state=ctx.state,s=state.settings,currentCycle=C.cycleFor(today,s.payday);
 if(budgetCycleStart&&budgetCycleStart>currentCycle.start)budgetCycleStart=null;
 const selected=budgetCycleStart?C.cycleFor(budgetCycleStart,s.payday):currentCycle;
 const date=selected.start===currentCycle.start?today:selected.end;
 const d=C.derive(state,date),c=d.cycle,plan=state.budgetPeriods?.[c.start]||{},values={...s,...plan};
 const current=c.start===currentCycle.start,carryoverAvailable=Math.max(0,d.carryover);
 const savingsDestination=state.accounts.find(a=>!a.archived&&a.active!==false&&['savings','reserve'].includes(a.kind));
 const carrySource=state.accounts.find(a=>!a.archived&&a.active!==false&&a.includeInSpendable!==false&&!['savings','reserve'].includes(a.kind)&&a.currency==='USD')||state.accounts.find(a=>!a.archived&&a.active!==false&&a.includeInSpendable!==false&&!['savings','reserve'].includes(a.kind));
 const a=n=>e(baseAmount(n,ctx));
 const reserve=d.categoryReserve,unallocated=Math.max(0,reserve.plannedUnallocated);
 const remainingCaption=(remaining,normal='left')=>a(Math.abs(remaining))+' '+(remaining<0?'over':normal);
 const percent=(spent,total)=>ctx.privacy?0:total>0?Math.max(0,Math.min(100,spent/total*100)):spent>0?100:0;
 const line=(spent,total,status,label)=>'<div class="budget-meter '+(ctx.privacy?'budget-private':'budget-'+status)+'" role="progressbar" aria-label="'+e(label)+'" aria-valuemin="0" aria-valuemax="100"'+(ctx.privacy?' aria-valuetext="Hidden"':' aria-valuenow="'+Math.round(percent(spent,total))+'"')+'><i style="width:'+percent(spent,total)+'%"></i></div>';
 const metric=(label,total,spent,leftText,rightText,status,extra='',rightAlert=false)=>'<div class="budget-metric"><div class="budget-metric-head"><span>'+e(label)+'</span><b>'+a(total)+'</b></div><div class="budget-stats"><span>'+leftText+'</span><span'+(rightAlert?' class="v-negative"':'')+'>'+rightText+'</span></div>'+line(spent,total,status,label)+extra+'</div>';
 const block=content=>'<div class="budget-block">'+content+'</div>';
 const over=d.reserveBreakdown.filter(x=>x.kind==='over').length,unbudgeted=d.reserveBreakdown.filter(x=>x.kind==='unbudgeted').length;
 const reserveSummary=ctx.privacy?'Reserve usage hidden':[over?'<b class="v-negative">'+over+' '+(over===1?'category':'categories')+' over</b>':'',unbudgeted?unbudgeted+' unbudgeted':'',reserve.uncoveredOverspend?a(reserve.uncoveredOverspend)+' not covered':reserve.reserveUsed?'reserve covers all':''].filter(Boolean).join(' · ');
 const reserveDetails=reserve.reserveUsed&&!ctx.privacy?'<p class="budget-reserve-summary">'+reserveSummary+'</p><div class="budget-reserve-details" hidden><div class="budget-reserve-rows">'+d.reserveBreakdown.map(x=>'<div class="budget-reserve-row"><span>'+e(x.name)+' <small>'+e(x.kind==='over'?'Over budget':'No budget set')+'</small></span><b class="'+(x.kind==='over'?'v-negative':'')+'">'+a(x.amount)+'</b></div>').join('')+'</div></div>':'';
 const billStatus=d.overdueBills>0||d.cashNeededForBills>0?'red':'green';
 const billNote='<p class="budget-small">Fixed unpaid '+a(d.fixedBillsRemaining)+' · Variable unpaid '+a(d.variableBillsRemaining)+'</p>'+(d.overdueBills>0?'<p class="v-negative budget-small">Overdue or failed bills: '+a(d.overdueBills)+'</p>':'')+(d.cashNeededForBills>0?'<p class="v-negative budget-small">Cash needed for unpaid bills: '+a(d.cashNeededForBills)+'</p>':'');
 const savingsStatus=d.savingsStatus==='complete'?'green':d.savingsStatus==='shortfall'?'red':'yellow';
 const savingsExtra=d.savingsContributed>d.savingsTarget?'<p class="budget-small">Extra saved '+a(d.savingsContributed-d.savingsTarget)+' · spending allowance adjusted</p>':d.savingsContributed<0?'<p class="budget-small v-negative">Using '+a(-d.savingsContributed)+' from old savings</p>':d.savingsStatus==='shortfall'&&d.savingsRemaining>0?'<p class="budget-small v-negative">Savings target at risk</p>':'';
 const allowanceStatus=d.allowanceBeforeSpending<0||d.allowanceRemaining<0?'red':'green';
 const allocatedMetric=metric('Allocated',reserve.allocated,reserve.allocatedSpent,a(reserve.allocatedSpent)+' used',remainingCaption(reserve.allocated-reserve.allocatedSpent),'green');
 const reserveMetric=metric('Unallocated',unallocated,reserve.reserveUsed,a(reserve.reserveUsed)+' used',remainingCaption(unallocated-reserve.reserveUsed),unallocated-reserve.reserveUsed<0?'red':'green','',unallocated-reserve.reserveUsed<0);
 const allocWarning=reserve.overAllocated>0?'<p class="budget-small v-negative">Category allocations exceed the allowance by '+a(reserve.overAllocated)+'.</p>':'';
 const categoryCredits=-sum(d.categories.filter(c=>c.spent<0),c=>c.spent);
 const creditNote=categoryCredits>0?'<p class="budget-small">Net expense credits: '+a(categoryCredits)+'</p>':'';
 const allowanceWarning=d.allowanceBeforeSpending<0?'<p class="budget-small v-negative">Bills and savings exceed total funds by '+a(-d.allowanceBeforeSpending)+'.</p>':'';
 const expenseLeft=d.totalExpenseBudget-d.expenses,spendPlanOver=Math.max(0,d.expenses+d.remainingBills-d.totalExpenseBudget);
 const totalNote=d.remainingBills>0?'<p class="budget-small">Includes '+a(d.remainingBills)+' for unpaid bills</p>':'';
 const shortfall=d.deficit>Math.max(spendPlanOver,Math.max(0,-d.allowanceBeforeSpending))?'<p class="budget-small v-negative">Shortfall '+a(d.deficit)+'. Review bills, savings and spending.</p>':'';
 const ringPercent=ctx.privacy?0:d.spendingAllowance>0?Math.max(0,Math.min(100,Math.round(d.allowanceRemaining/d.spendingAllowance*100))):0;
 const prev=btn('‹','data-budget-prev aria-label="Previous payday cycle"','v-secondary');
 const next=btn('›','data-budget-next aria-label="Next payday cycle" '+(current?'disabled':''),'v-secondary');
 const cyclePicker='<div class="budget-cycle">'+prev+'<div><b>'+e(titleDate(c.start,false)+' – '+titleDate(c.end))+'</b><p>'+(current?'Current payday cycle':'Past payday cycle')+'</p></div>'+next+'</div>';
 const overviewHead='<div class="v-row budget-overview-title"><h2>Budget overview</h2>'+btn(budgetEditOpen?'Close plan':ctx.privacy?'Reveal plan to edit':'✎ Edit plan','data-edit-plan aria-expanded="'+budgetEditOpen+'"','v-primary budget-edit-plan')+'</div>';
 const heroOver=Math.max(0,-d.allowanceRemaining);
 const showHeroAlerts=!ctx.privacy&&(heroOver>0||d.deficit>0||d.savingsContributed<0||d.overdueBills>0||(d.available===0&&d.remainingBills>0));
 const alertRow=(label,value,warning=false)=>'<div class="budget-hero-alert-row'+(warning?' v-negative':'')+'"><span>'+e(label)+'</span><b>'+e(value)+'</b></div>';
 const otherFundingAlert=!heroOver&&d.deficit>0&&!(d.cashNeededForBills>0)
  ?d.savingsCashShortfall>0?alertRow('Cash needed for savings',baseAmount(d.savingsCashShortfall,ctx),true):alertRow('Cash shortfall',baseAmount(d.deficit,ctx),true):'';
 const heroAlerts=showHeroAlerts?'<div class="budget-hero-alerts">'+(heroOver?alertRow('Overspent',baseAmount(heroOver,ctx),true):'')+(d.remainingBills>0?alertRow('Bills still to pay',baseAmount(d.remainingBills,ctx),false):'')+(d.remainingBills>0?(d.cashNeededForBills===null?alertRow('Bill funding','Unknown'):d.cashNeededForBills>0?(d.billFundsCovered>0?alertRow('Already covered',baseAmount(d.billFundsCovered,ctx)):'')+alertRow('Cash needed for bills',baseAmount(d.cashNeededForBills,ctx),true):alertRow('Bill funding','Covered')):'')+(d.overdueBills>0?alertRow('Overdue bills',baseAmount(d.overdueBills,ctx),true):'')+(d.savingsContributed<0?alertRow('Old savings used',baseAmount(-d.savingsContributed,ctx),true):'')+otherFundingAlert+'</div>':'';
 const hero='<div class="hero budget-hero'+(showHeroAlerts?' budget-hero-attention':'')+(!ctx.privacy&&d.available===0&&(heroOver>0||d.deficit>0)?' budget-hero-zero':'')+'"><h2>AVAILABLE TO SPEND</h2><div><div class="large-amount">'+a(d.available)+'</div><div class="hero-caption">'+(d.cashKnown?'After bills &amp; savings':'Set currency valuation rates')+'</div></div>'+heroAlerts+'<div class="hero-bottom"><div>Spending allowance<small>remaining</small></div><span class="budget-ring"><svg class="hero-ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="none" stroke="#d8c8b4" stroke-width="5"/><circle cx="24" cy="24" r="19" fill="none" stroke="#876027" stroke-width="5" pathLength="100" stroke-dasharray="'+ringPercent+' 100"/></svg><b>'+e(ctx.privacy?'•••':ringPercent+'%')+'</b></span></div></div>';
 const income=block('<div class="budget-income-pair"><div><span>Income received</span><b>'+a(d.income)+'</b></div><div><span>Carryover</span><b>'+a(d.carryover)+'</b></div></div><div class="budget-income-total"><b>Total funds</b><b>'+a(d.totalFunds)+'</b></div>');
 const bills=block(metric('Bills this cycle',d.totalBills,d.fixedSpent,a(d.fixedSpent)+' paid',a(d.remainingBills)+' due',billStatus,billNote,d.overdueBills>0||d.cashNeededForBills>0));
 const savings=block(metric('Savings target',d.savingsTarget,d.savingsContributed,a(d.savingsContributed)+' net saved',a(d.savingsRemaining)+' to save',savingsStatus,savingsExtra,d.savingsStatus==='shortfall'));
 const spending=block(metric('Spending allowance',d.spendingAllowance,d.flexibleSpent,a(d.flexibleSpent)+' spent',remainingCaption(d.allowanceRemaining),allowanceStatus,allowanceWarning,d.allowanceRemaining<0)+'<div class="budget-alloc-pair">'+allocatedMetric+(reserve.reserveUsed&&!ctx.privacy?reserveMetric.replace('<span>Unallocated</span>','<button class="budget-reserve-toggle" type="button" aria-expanded="false" data-reserve-toggle>Unallocated <span aria-hidden="true">⌄</span></button>'):reserveMetric)+'</div>'+reserveDetails+allocWarning+creditNote);
 const total=block(metric('Total expense budget',d.totalExpenseBudget,d.expenses,a(d.expenses)+' spent',remainingCaption(expenseLeft),expenseLeft<0||spendPlanOver>0?'red':'green',totalNote+(spendPlanOver>0?'<p class="budget-small v-negative">With unpaid bills: '+a(spendPlanOver)+' over</p>':''),expenseLeft<0));
 const scope='<label>Apply changes to<select name="scope">'+(current?'<option value="ongoing">This and future cycles</option>':'')+'<option value="once">This cycle only</option></select></label>';
 const canSeedCarryover=current&&(state.demo||!state.transactions.some(t=>t.date<c.start&&t.type==='income'));
 const planHTML='<div class="budget-plan-panel"><h3>Edit plan</h3><form class="v-form" data-plan-form>'+field('Desired savings (USD)','<input name="savingsTarget" inputmode="decimal" required value="'+e(fmtInput(values.savingsTarget))+'">')+field('Carryover (USD)','<input name="carryover" inputmode="decimal" '+(canSeedCarryover?'':'readonly')+' value="'+e(fmtInput(carryoverAvailable))+'">')+'<p class="budget-small">Carryover rolls forward automatically.'+(canSeedCarryover?' Set a starting amount only if needed.':'')+'</p>'+(current&&carryoverAvailable&&savingsDestination&&carrySource?btn('Move carryover to savings →','data-carryover-savings','v-quiet'):'')+'<div class="v-row"><span>Spending allowance after changes</span><strong data-plan-preview-amount>'+a(d.spendingAllowance)+'</strong></div>'+scope+'<button class="v-primary" type="submit">Save plan</button></form></div>';
 let html=header('Budget','Plan your payday cycle and protect upcoming bills and savings first.');
 html+=card(cyclePicker+overviewHead+(budgetEditOpen&&(!ctx.privacy||revealBudget)?planHTML:'')+hero+income+bills+savings+spending+total+shortfall,'v-glass budget-overview');
 if(ctx.privacy&&!revealBudget){container.innerHTML=html;bind(container,'[data-edit-plan]','click',()=>{revealBudget=true;budgetEditOpen=true;renderBudget(container,ctx,today)});bindBudgetCycle();return;}
 // Existing category editor remains unchanged until its separate review.
 html+=card('<div class="v-row"><h2>Recurring bills</h2>'+btn('Manage bills →','data-action="bills"','v-quiet')+'</div><p>Review scheduled fixed and variable bills.</p>');
 function bindBudgetCycle(){
  bind(container,'[data-budget-prev]','click',()=>{if(ctx.confirmDiscard?.()===false)return;budgetCycleStart=C.cycleFor(plus(c.start,-1),s.payday).start;budgetEditOpen=false;renderBudget(container,ctx,today)});
  bind(container,'[data-budget-next]','click',()=>{if(ctx.confirmDiscard?.()===false)return;budgetCycleStart=c.next===currentCycle.start?null:c.next;budgetEditOpen=false;renderBudget(container,ctx,today)});
 }
 const allocation=C.categoryReserve(d.spendingAllowance,plan.budgets??state.budgets,d.categories);
 html+=card('<h2>Monthly spending estimates</h2><p>Allocate your flexible spending allowance to everyday expenses. Estimates are not bills and are not deducted twice.</p><form class="v-form" data-limits-form><div class="v-allocation-summary" aria-live="polite"><div class="v-grid2"><div><p>Spending allowance</p><strong>'+e(baseAmount(d.spendingAllowance,ctx))+'</strong></div><div><p>Allocated to categories</p><strong data-allocation-total>'+e(baseAmount(allocation.allocated,ctx))+'</strong></div></div><div class="v-row"><span class="v-muted">Unallocated reserve used</span><strong data-reserve-used>'+e(baseAmount(allocation.reserveUsed,ctx))+'</strong></div><div class="v-row v-allocation-balance"><span>Available to allocate</span><strong data-allocation-balance class="'+(allocation.remaining<0?'v-negative':'v-positive')+'">'+e(baseAmount(allocation.remaining,ctx))+'</strong></div><p data-allocation-note>'+e(allocation.remaining<0?'Your allocations and excess spending exceed the allowance.':'Enter an amount on a category below to allocate more.')+'</p></div>'+d.categories.filter(x=>(!x.archived&&x.active!==false)||x.limit||x.spent).map(x=>{const percent=x.limit?Math.max(0,Math.min(100,x.spent/x.limit*100)):x.limitConfigured&&x.spent>0?100:0;return '<div class="v-list-item" data-category-estimate-row="'+e(x.id)+'"><div class="v-row"><strong>'+e(x.name)+'</strong><span class="v-muted">'+e(baseAmount(x.spent,ctx)+' spent')+'</span></div><div class="v-track '+(x.limitConfigured&&x.spent>x.limit?'v-over':'')+'"><span style="width:'+(ctx.privacy?0:percent)+'%"></span></div><div class="v-grid2 v-estimate-row"><div><p>'+e(x.priorKnown?'Prior '+baseAmount(x.prior,ctx)+' · same day':'No prior records')+'</p><strong data-category-estimate-remaining class="'+(x.limitConfigured&&x.spent>x.limit?'v-negative':'')+'">'+e(x.limitConfigured?baseAmount(Math.abs(x.limit-x.spent),ctx)+(x.spent>x.limit?' over':' remaining'):'No estimate')+'</strong></div><label>Estimate (USD)<input data-category-limit="'+e(x.id)+'" inputmode="decimal" value="'+e(x.limitConfigured?fmtInput(x.limit):'')+'" aria-label="'+e(x.name+' estimate')+'"></label></div></div>'}).join('')+scope+'<button class="v-primary" type="submit">Save spending estimates</button></form>');
 if(!d.cashKnown)html+='<aside class="v-alert">Available spending is unknown until every nonzero spendable foreign-currency account has a valuation rate. Open All accounts to enter the rate.</aside>';

 container.innerHTML=html;
 bind(container,'[data-action="bills"]','click',()=>ctx.navigate('bills'));
 bind(container,'[data-carryover-savings]','click',()=>{if(ctx.confirmDiscard?.()===false)return;budgetEditOpen=false;revealBudget=false;ctx.openEntry({type:'transfer',accountId:carrySource.id,toAccountId:savingsDestination.id,carryoverTransfer:carryoverAvailable})});
 bindBudgetCycle();
 bind(container,'[data-reserve-toggle]','click',(_,button)=>{const detail=container.querySelector('.budget-reserve-details');if(!detail)return;detail.hidden=!detail.hidden;button.setAttribute('aria-expanded',String(!detail.hidden));button.querySelector('span').textContent=detail.hidden?'⌄':'⌃'});
 bind(container,'[data-edit-plan]','click',()=>{if(budgetEditOpen&&ctx.confirmDiscard?.()===false)return;budgetEditOpen=!budgetEditOpen;renderBudget(container,ctx,today)});
 const planForm=container.querySelector('[data-plan-form]');
 const nextPlan=f=>{
  const next={savingsTarget:nonnegative(f.get('savingsTarget'))};
  // Migrate the legacy manual seed only when it exists. Do not freeze a
  // calculated carryover simply because the user changes the savings target.
  if(canSeedCarryover&&nonnegative(f.get('carryover'))!==carryoverAvailable)next.carryover=nonnegative(f.get('carryover'))+d.carryoverMoved;else if((s.carryover??0)>0&&plan.carryover===undefined)next.carryover=d.carryoverGross;
  return next;
 };
 if(planForm)planForm.addEventListener('input',()=>{
  const amount=planForm.querySelector('[data-plan-preview-amount]');
  try{const draft=clone(state),f=new FormData(planForm);applyMonthlyPlan(draft,c.start,nextPlan(f),f.get('scope'));amount.textContent=baseAmount(C.derive(draft,date).spendingAllowance,ctx)}catch{amount.textContent='—'}
 });
 bind(container,'[data-plan-form]','submit',(ev,form)=>{
  ev.preventDefault();const f=new FormData(form),newPlan=nextPlan(f);
  revealBudget=false;budgetEditOpen=false;mutate(ctx,draft=>applyMonthlyPlan(draft,c.start,newPlan,f.get('scope')));
 });
 const readAllocations=form=>{const budgets={...(plan.budgets??state.budgets)};form.querySelectorAll('[data-category-limit]').forEach(i=>{if(!String(i.value).trim())delete budgets[i.dataset.categoryLimit];else budgets[i.dataset.categoryLimit]=nonnegative(i.value)});return budgets;};
 const limitsForm=container.querySelector('[data-limits-form]');
 if(limitsForm){
  const updateAllocations=()=>{
   const total=limitsForm.querySelector('[data-allocation-total]'),balance=limitsForm.querySelector('[data-allocation-balance]'),message=limitsForm.querySelector('[data-allocation-note]'),used=limitsForm.querySelector('[data-reserve-used]');
   try{
    const budgets=readAllocations(limitsForm),result=C.categoryReserve(d.spendingAllowance,budgets,d.categories);
    used.textContent=baseAmount(result.reserveUsed,ctx);total.textContent=baseAmount(result.allocated,ctx);balance.textContent=baseAmount(result.remaining,ctx);balance.className=result.remaining<0?'v-negative':'v-positive';
    message.textContent=result.remaining<0?'Your allocations and excess spending exceed the allowance.':result.remaining===0?'Your entire allowance is allocated.':'Enter an amount on a category below to allocate more.';
    limitsForm.querySelectorAll('[data-category-estimate-row]').forEach(row=>{
     const id=row.dataset.categoryEstimateRow,x=d.categories.find(c=>c.id===id),configured=Object.hasOwn(budgets,id),limit=budgets[id]??0,spent=x?.spent??0,over=configured&&spent>limit;
     const remaining=row.querySelector('[data-category-estimate-remaining]'),track=row.querySelector('.v-track');
     remaining.textContent=configured?baseAmount(Math.abs(limit-spent),ctx)+(over?' over':' remaining'):'No estimate';remaining.className=over?'v-negative':'';
     track.classList.toggle('v-over',over);
     track.firstElementChild.style.width=(ctx.privacy?0:limit?Math.max(0,Math.min(100,spent/limit*100)):over?100:0)+'%';
    });
   }catch{used.textContent='—';total.textContent='—';balance.textContent='—';balance.className='';message.textContent='Enter valid amounts to calculate your allocation.';}
  };
  limitsForm.addEventListener('input',updateAllocations);
  updateAllocations();
 }
 bind(container,'[data-limits-form]','submit',(ev,form)=>{
  ev.preventDefault();const budgets=readAllocations(form);C.categoryReserve(d.spendingAllowance,budgets,d.categories);revealBudget=false;
  mutate(ctx,draft=>{draft.budgetPeriods??={};if(new FormData(form).get('scope')==='once')draft.budgetPeriods[c.start]={...draft.budgetPeriods[c.start],budgets};else{draft.budgets=budgets;draft.budgetPeriods[c.start]={...draft.budgetPeriods[c.start],budgets:{...budgets}}}});
 });
}
export function categoryAllocationBalance(allowance,budgets={}){
 if(!Number.isSafeInteger(allowance)||allowance<0)throw Error('Invalid spending allowance.');
 let allocated=0;for(const amount of Object.values(budgets)){if(!Number.isSafeInteger(amount)||amount<0)throw Error('Enter a valid nonnegative estimate.');allocated+=amount;if(!Number.isSafeInteger(allocated))throw Error('Total allocation is too large.');}
 return {allocated,remaining:allowance-allocated};
}
// The automatic amount is visible but never persisted as an override.
export function readMonthlyPlan(f){
 return {savingsTarget:nonnegative(f.get('savingsTarget')),carryover:nonnegative(f.get('carryover'))};
}
export function applyMonthlyPlan(draft,start,next,scope){
 draft.budgetPeriods??={};
 // The carryover seed is always specific to this cycle. Desired savings
 // is the only ongoing plan setting; historic forecast values remain intact.
 if(scope!=='once'){
  const priorTarget=draft.settings.savingsTarget??0;
  const earlier=[...new Set(draft.transactions.filter(t=>t.date<start).map(t=>C.cycleFor(t.date,draft.settings.payday).start))];
  for(const prior of earlier){draft.budgetPeriods[prior]??={};if(draft.budgetPeriods[prior].savingsTarget===undefined)draft.budgetPeriods[prior].savingsTarget=priorTarget;}
  draft.settings.savingsTarget=next.savingsTarget;
 }
 if(Object.hasOwn(next,'carryover'))draft.settings.carryover=0;
 draft.budgetPeriods[start]={...draft.budgetPeriods[start],...next};
}
function nonnegative(input,currency='USD'){if(!String(input).trim())throw new Error('Enter zero or a positive amount.');const n=C.parseMoney(input,currency);if(!Number.isInteger(n)||n<0)throw new Error('Enter zero or a positive amount.');return n}

function occurrenceItem(o,ctx,{controls=false}={}){
 const pending=!['paid','skipped'].includes(o.status), amount=o.status==='paid'?fmtCurrency(o.paidAmount,o.paidCurrency||o.currency||'USD',ctx):fmtCurrency(o.amount,o.currency||'USD',ctx), account=nameOf(ctx.state.accounts,o.accountId,'Account');
 return '<div class="v-list-item"><div class="v-row"><strong class="v-wrap">'+e(o.name)+'</strong><strong class="v-number">'+e((pending&&o.amountType==='variable'?'Est. ':'')+amount)+'</strong></div><div class="v-row"><p>'+e(titleDate(o.dueDate,false)+' due · '+(o.amountType==='variable'?'Variable · ':'Fixed · ')+account+(o.autoRecordFrom?' · Auto-record':o.mode==='auto'?' · Bank automatic':' · Manual'))+'</p>'+badge(o.status,o.mode)+'</div>'+(o.paidDate?'<p>'+(o.autoRecorded?'Automatically recorded ':'Paid ')+e(titleDate(o.paidDate,false))+' · '+(o.autoRecorded?'Recorded':'Actual')+' '+e(fmtCurrency(o.paidAmount,o.paidCurrency||o.currency,ctx))+'</p>':'')+(controls?'<div class="v-actions">'+(pending?btn(o.mode==='auto'?'Verify payment':'Mark paid','data-pay="'+e(o.id)+'"','v-primary')+btn('Skip','data-skip="'+e(o.id)+'"','v-quiet')+(o.mode==='auto'&&o.status!=='failed'?btn('Failed','data-failed="'+e(o.id)+'"','v-quiet v-danger'):''):o.transactionId?btn('View payment','data-edit-entry="'+e(o.transactionId)+'"','v-quiet'):o.status==='skipped'?btn('Restore obligation','data-restore-occ="'+e(o.id)+'"','v-quiet'):'')+(pending?btn('Calendar reminder','data-reminder="'+e(o.id)+'" data-due="'+e(o.dueDate)+'"','v-quiet'):'')+'</div>':'')+'</div>';
}
function entryEvents(container,ctx){bind(container,'[data-edit-entry]','click',(_,el)=>ctx.openEntry({transactionId:el.dataset.editEntry}));bind(container,'[data-favourite-transaction]','click',(_,el)=>toggleFavouriteFromView(ctx,el.dataset.favouriteTransaction));}
function occurrenceEvents(container,ctx,date){
 bind(container,'[data-pay]','click',(_,el)=>ctx.openEntry({type:'expense',date,occurrenceId:el.dataset.pay}));
 bind(container,'[data-skip]','click',(_,el)=>{if(confirm('Skip this bill occurrence and release its reservation? This does not create an expense.'))mutate(ctx,d=>C.setOccurrenceStatus(d,el.dataset.skip,'skipped'))});
 bind(container,'[data-failed]','click',(_,el)=>{if(confirm('Mark this automatic charge as failed? It will remain unpaid and reserved.'))mutate(ctx,d=>C.setOccurrenceStatus(d,el.dataset.failed,'failed'))});
 bind(container,'[data-restore-occ]','click',(_,el)=>{if(confirm('Restore this bill to its schedule and reserve the amount?'))mutate(ctx,d=>C.setOccurrenceStatus(d,el.dataset.restoreOcc,null))});
 bind(container,'[data-reminder]','click',(_,el)=>{
   const due=el.dataset.due||date,o=C.occurrences(ctx.state,due,due,date).find(x=>x.id===el.dataset.reminder);if(!o)throw new Error('Bill occurrence not found.');
   downloadCalendar(o,ctx);
 });
}
const icsEsc=v=>String(v).replace(/\\/g,'\\\\').replace(/[\r\n]+/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
function downloadCalendar(o,ctx){
 const lead=Math.max(0,Math.min(30,Number.isInteger(ctx.reminderLeadDays)?ctx.reminderLeadDays:3));
 const date=o.dueDate.replace(/-/g,''),name=ctx.privacy?'Upcoming bill':o.name+' due';
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Stamilevo: Finance//Bill reminder//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+icsEsc(o.id)+'@personal-finance.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+date,'DTEND;VALUE=DATE:'+plus(o.dueDate,1).replace(/-/g,''),'SUMMARY:'+icsEsc(name),'DESCRIPTION:Scheduled reminder. Confirm the actual payment separately in Stamilevo: Finance.','BEGIN:VALARM','TRIGGER:'+(lead===0?'PT0M':'-P'+lead+'D'),'ACTION:DISPLAY','DESCRIPTION:Upcoming bill due','END:VALARM','END:VEVENT','END:VCALENDAR'];
 const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='bill-reminder.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
let editingBill=null;
export function resetPrivateReveals(){budgetEditOpen=false;revealBudget=false;editingBill=null;model.search.query='';model.search.privacy=null;}
function billRateFields(fx,codes){
 const required=C.foreignCurrencies(codes);
 return required.map(code=>field('Exchange rate ('+code+' per USD)','<input name="fx'+(required.length>1?code:'')+'" inputmode="decimal" required value="'+e(C.fxRate(fx,code)??'')+'" placeholder="Actual rate for '+e(code)+'">')).join('');
}
function renderBills(container,ctx,date){
 const state=ctx.state,cycle=C.cycleFor(date,state.settings.payday),derived=C.derive(state,date);
 const occurrences=derived.bills.filter(o=>o.dueDate>=cycle.start);const older=derived.bills.filter(o=>o.dueDate<cycle.start);
 const b=state.bills.find(x=>x.id===editingBill)||null,accounts=state.accounts.filter(a=>(!a.archived&&a.active!==false)||a.id===b?.accountId),categories=state.categories.filter(c=>(!c.archived&&c.active!==false)||c.id===b?.categoryId);
 let html=header('Recurring bills','Manage fixed bills and estimated variable bills.',btn('‹ Budget','data-bills-back','v-quiet'));
 html+=card('<p>Unpaid bills · '+e(titleDate(cycle.start,false)+' – '+titleDate(cycle.end,false))+'</p><strong class="v-value">'+e(baseAmount(derived.remainingBills,ctx))+'</strong><div class="v-grid2"><div><p>Fixed bills unpaid</p><strong>'+e(baseAmount(derived.fixedBillsRemaining,ctx))+'</strong></div><div><p>Variable estimates unpaid</p><strong>'+e(baseAmount(derived.variableBillsRemaining,ctx))+'</strong></div></div><p>Fixed bills may be recorded automatically if enabled. Variable bills always require confirmation of the actual amount; estimates do not create transactions.</p>','v-glass');
 const lead=Math.max(0,Math.min(30,Number.isInteger(ctx.reminderLeadDays)?ctx.reminderLeadDays:3));
 const near=C.occurrences(state,date,plus(date,lead),date).filter(o=>!['paid','skipped'].includes(o.status));
 const overdue=derived.bills.filter(o=>o.dueDate<date&&!['paid','skipped'].includes(o.status));
 html+=card('<h2>Due reminders</h2><p>'+e(lead===0?'Due today':('Next '+lead+' days'))+' and earlier unpaid bills.</p>'+(overdue.length?'<p class="v-negative">'+e(overdue.length+' earlier unpaid '+(overdue.length===1?'bill':'bills')+' · verify or settle below.')+'</p>':'')+(near.map(o=>'<div class="v-row"><strong class="v-wrap">'+e(o.name)+'</strong><span class="v-muted">'+e(titleDate(o.dueDate,false))+' · '+e(baseAmount(o.usdMinor,ctx))+'</span></div>').join('')||'<p>No upcoming reminders in this window.</p>'));
 html+=card('<h2>This cycle</h2><div class="v-list">'+ (occurrences.map(o=>occurrenceItem(o,ctx,{controls:true})).join('')||'<div class="v-empty">No scheduled bills in this cycle.</div>')+'</div>');
 if(older.length)html+=card('<h2>Earlier unpaid obligations</h2><p>These still reduce your available spending until paid or skipped.</p>'+older.map(o=>occurrenceItem(o,ctx,{controls:true})).join(''));
 const ruleHtml=x=>{
  const p=x.kind==='installment'?C.installmentProgress(state,x,date):null;
  const complete=p&&p.remainingScheduled===0;
  const nextEstimate=x.amountType==='variable'?C.nextVariableSchedule(state,x,date,date):null;
  const estimate=x.amountType==='variable'?C.variableBillEstimate(state,x,date):null;
  return '<div class="v-list-item"><div class="v-row"><strong>'+e(x.name)+'</strong><strong class="v-number">'+e((estimate?'Est. ':'')+fmtCurrency(nextEstimate?.amount??estimate?.amount??x.amount,x.currency,ctx))+'</strong></div><p>'+e((estimate?'Variable · ':'Fixed · ')+C.recurrenceFrequencyLabel(x)+' · '+(x.autoRecordFrom?'Automatic recording':x.mode==='auto'?'Bank automatic · verify':'Manual')+' · '+nameOf(accounts,x.accountId,'Account'))+'</p>'+(estimate?'<p>'+e(nextEstimate?.estimateConfirmed?'Confirmed estimate for '+titleDate(nextEstimate.dueDate,false):x.estimateMethod==='manual'?'Manual estimate':estimate.count?'Estimate from last '+estimate.count+' paid '+(estimate.count===1?'bill':'bills'):'Initial estimate · will use payment history')+'</p>':'')+
  (p?'<div class="v-grid2"><div><p>Payments made</p><strong>'+e(p.paidCount+'/'+p.count)+'</strong></div><div><p>Purchase total</p><strong>'+e(fmtCurrency(p.total,x.currency,ctx))+'</strong></div><div><p>Recorded paid</p><strong>'+e(fmtCurrency(p.paid,x.currency,ctx))+'</strong></div><div><p>Outstanding cost</p><strong>'+e(fmtCurrency(p.outstanding,x.currency,ctx))+'</strong></div></div>'+(complete?'<p>All scheduled payments resolved.</p>':''):'')+
  (x.paused?'<p>Paused since '+e(titleDate(plus(x.end,1),false))+'</p><div class="v-actions">'+btn('Resume from today','data-bill-resume="'+e(x.id)+'"','v-primary')+btn('End recurrence','data-bill-archive="'+e(x.id)+'"','v-danger v-quiet')+'</div>':x.active===false?'<p>Ended · history retained</p>':
  '<div class="v-actions">'+btn(ctx.privacy?'Reveal and edit future schedule':'Edit future schedule','data-bill-edit="'+e(x.id)+'"','v-quiet')+btn('Pause','data-bill-pause="'+e(x.id)+'"','v-quiet')+btn('End recurrence','data-bill-archive="'+e(x.id)+'"','v-quiet v-danger')+'</div>')+'</div>';
 };
 html+=card('<div class="v-row"><h2>Recurring bills</h2>'+btn('＋ New bill','data-new-bill','v-primary')+'</div>'+[['fixed','Fixed recurring bills'],['variable','Variable recurring bills'],['subscription','Subscriptions'],['installment','Installment plans']].map(([kind,label])=>{const rows=state.bills.filter(x=>(kind==='variable'?x.amountType==='variable':kind==='fixed'?(x.kind||'repeat')==='repeat'&&x.amountType!=='variable':(x.kind||'repeat')===kind&&x.amountType!=='variable')&&(x.active!==false||x.paused));return '<h3>'+e(label)+'</h3><div class="v-list">'+(rows.map(ruleHtml).join('')||'<div class="v-empty">No '+label.toLowerCase()+'.</div>')+'</div>'}).join('')+btn('Record other paid bill','data-record-known-bill','v-quiet'));
 const ended=state.bills.filter(x=>x.active===false&&!x.paused);if(ended.length)html+=card('<details><summary>Ended schedules · history retained</summary>'+ended.map(ruleHtml).join('')+'</details>');
 if(editingBill!==null){
 const preferred=C.defaultAccount(state,{categoryId:categories[0]?.id}),defaultCurrency=preferred?.currency||'USD';
 const selected=b||{name:'',amount:0,currency:defaultCurrency,fx:C.defaultFxFor(state,[defaultCurrency],[preferred?.id]),accountId:preferred?.id||'',categoryId:categories[0]?.id||'',day:parseInt(date.slice(8),10),frequency:'monthly',mode:'manual',start:date};
 html+=card('<h2>'+e(b?'Change future schedule':'New recurring bill')+'</h2><form class="v-form" data-bill-form>'+field('Name / payee','<input name="name" required maxlength="120" value="'+e(selected.name)+'">')+'<div class="v-grid2"><div data-regular-bill-amount>'+field('Expected amount','<input name="amount" inputmode="decimal" required value="'+e(fmtInput(selected.amount,selected.currency))+'">')+'</div>'+field('Currency','<select name="currency">'+opts(C.availableCurrencies(state).map(c=>[c,c]),selected.currency)+'</select>')+'<div data-bill-rates>'+billRateFields(selected.fx,[selected.currency,accounts.find(a=>a.id===selected.accountId)?.currency])+'</div>'+field('Pay from account','<select name="accountId" required>'+opts(accounts.map(a=>[a.id,a.name+' ('+a.currency+')']),selected.accountId)+'</select>')+field('Category','<select name="categoryId" required>'+opts(categories.map(c=>[c.id,c.name]),selected.categoryId)+'</select>')+field('Subcategory','<select name="subcategory">'+opts([['','None'],...(categories.find(c=>c.id===selected.categoryId)?.subcategories||[]).map(x=>[x,x])],selected.subcategory||'')+'</select>')+field('First scheduled date','<input name="start" type="date" required value="'+e(selected.start)+'">')+(b?field('Change takes effect','<input name="effectiveDate" type="date" min="'+e(date)+'" required value="'+e(date)+'">'):'')+field('Monthly / yearly due day','<input name="day" type="number" min="1" max="31" step="1" value="'+e(selected.day??Number(selected.start.slice(8)))+'" required>')+'</div>'+recurrenceFields(selected,{currency:selected.currency,amount:selected.amount,legacy:b?.mode==='auto'&&!b?.autoRecordFrom})+'<p>Day/week intervals use the first date. Month/year intervals use its month and the chosen due day (or the last day of shorter months). Edits change future schedules without altering posted payments. Installments use the first scheduled date for the first payment.</p><div class="v-actions"><button type="submit" class="v-primary">Save recurring bill</button>'+btn('Cancel','data-cancel-bill')+'</div></form>');
 }
 html+=card('<h2>Reminders</h2><p>Overdue and upcoming bills appear here and in your Activity calendar while the app is open. Calendar reminder exports can be added to your device calendar; notifications depend on your calendar settings. No live bank connection or background charge detection.</p>');
 container.innerHTML=html;
 bind(container,'[data-bills-back]','click',()=>ctx.navigate('budget'));
 bind(container,'[data-record-known-bill]','click',()=>ctx.openEntry({type:'expense',knownBill:true}));
 entryEvents(container,ctx);occurrenceEvents(container,ctx,date);
 bind(container,'[data-new-bill]','click',()=>{if(ctx.confirmDiscard?.()===false)return;if(!accounts.length||!categories.length){mountError(container,new Error('Create an account and a category before adding bills.'));return}editingBill='new';renderBills(container,ctx,date);container.querySelector('[data-bill-form]').scrollIntoView?.({block:'center'})});
 bind(container,'[data-bill-edit]','click',(_,el)=>{if(ctx.confirmDiscard?.()===false)return;editingBill=el.dataset.billEdit;renderBills(container,ctx,date);container.querySelector('[data-bill-form]').scrollIntoView?.({block:'center'})});
 bind(container,'[data-cancel-bill]','click',()=>{if(ctx.confirmDiscard?.()===false)return;editingBill=null;renderBills(container,ctx,date)});
 bind(container,'[data-bill-archive]','click',(_,el)=>{if(confirm('End future occurrences? Past payments and historical bills remain.'))mutate(ctx,d=>C.archiveBill(d,el.dataset.billArchive,date))});
 bind(container,'[data-bill-pause]','click',(_,el)=>{const finite=state.bills.find(b=>b.id===el.dataset.billPause)?.kind==='installment';if(confirm(finite?'Pause this installment plan? Actual payments remain. When resumed, every unpaid installment will move to new dates.':'Pause future occurrences? Past payments are retained.'))mutate(ctx,d=>C.pauseBill(d,el.dataset.billPause,date))});
 bind(container,'[data-bill-resume]','click',(_,el)=>{const finite=state.bills.find(b=>b.id===el.dataset.billResume)?.kind==='installment';if(confirm(finite?'Resume this installment plan and move all unpaid payments to the next scheduled dates? Actual paid history and amounts are unchanged.':'Resume future occurrences from today? Skipped dates while paused will not be recorded.'))mutate(ctx,d=>C.resumeBill(d,el.dataset.billResume,date))});
 let billAccountExplicit=!!b,refreshBillRates=()=>{};
 bind(container,'[data-bill-form] select[name="categoryId"]','change',(_,el)=>{
  const sub=container.querySelector('select[name="subcategory"]');sub.innerHTML=opts([['','None'],...(categories.find(c=>c.id===el.value)?.subcategories||[]).map(x=>[x,x])],'');
  if(!billAccountExplicit){
   const account=container.querySelector('select[name="accountId"]'),preferred=C.defaultAccount(state,{categoryId:el.value});
   if(account&&preferred&&account.value!==preferred.id){account.value=preferred.id;refreshBillRates();}
  }
 });
 const form=container.querySelector('[data-bill-form]');if(form){
  const amountTypeField=form.querySelector('[data-amount-type-field]');if(amountTypeField)form.insertBefore(amountTypeField,form.querySelector('.v-grid2'));
  wireRecurrenceFields(form,()=>form.elements.namedItem('currency').value);
  form.elements.namedItem('start').addEventListener('change',e=>form.elements.namedItem('day').value=Number(e.target.value.slice(8)));
  let priorRateCodes=C.foreignCurrencies(form.elements.namedItem('currency').value,accounts.find(a=>a.id===form.elements.namedItem('accountId').value)?.currency);
  refreshBillRates=()=>{
   const holder=form.querySelector('[data-bill-rates]');if(!holder)return;
   const previous=Object.fromEntries(priorRateCodes.map(code=>[code,form.elements.namedItem('fx'+(priorRateCodes.length>1?code:''))?.value||'']));
   const accountId=form.elements.namedItem('accountId').value,codes=C.foreignCurrencies(form.elements.namedItem('currency').value,accounts.find(a=>a.id===accountId)?.currency);
   const rates=Object.fromEntries(codes.map(code=>[code,previous[code]||C.currencyRate(state,code,accountId)]));
   holder.innerHTML=billRateFields(rates,codes);priorRateCodes=codes;
  };
  form.elements.namedItem('currency')?.addEventListener('change',refreshBillRates);
  form.elements.namedItem('accountId')?.addEventListener('change',()=>{billAccountExplicit=true;refreshBillRates();});
 }
 bind(container,'[data-bill-form]','submit',(ev,form)=>{
  ev.preventDefault();const f=Object.fromEntries(new FormData(form)),name=f.name.trim(),currency=f.currency,
  recurrence=readRecurrence(form,currency),amount=recurrence.kind==='installment'?recurrence.installmentPlan.regularAmount:nonnegative(f.amount,currency),day=Number(f.day);
  if(!name||amount<=0)throw new Error('Enter a name and positive amount.');
  if(!Number.isInteger(day)||day<1||day>31)throw new Error('Due day must be 1–31.');const a=accounts.find(a=>a.id===f.accountId);if(!a)throw new Error('Choose a valid account.');
  const codes=C.foreignCurrencies(currency,a.currency),fx=C.normalizeFx(codes.length>1?Object.fromEntries(codes.map(code=>[code,f['fx'+code]])):f.fx,codes);
  const effectiveDate=b?f.effectiveDate:date;if(b&&effectiveDate<date)throw new Error('Future schedule changes cannot take effect before today.');
  const autoRecordFrom=recurrence.mode==='auto'?(b?.autoRecordFrom??effectiveDate):null;
  const mode=recurrence.mode==='legacy'?'auto':recurrence.mode;
  const bill={id:b?.id||C.uid(),name,payee:b&&name===b.name?b.payee||name:name,amount,currency,fx,accountId:f.accountId,categoryId:f.categoryId,subcategory:f.subcategory||'',day,mode,frequency:recurrence.frequency,interval:recurrence.interval,kind:recurrence.kind,amountType:recurrence.amountType,estimateMethod:recurrence.estimateMethod,installmentPlan:recurrence.installmentPlan,start:f.start,autoRecordFrom,active:true};
  const draft=clone(ctx.state);C.upsertBill(draft,bill,effectiveDate);C.validateState(draft);editingBill=null;ctx.onChange(draft);
 });
}
// Categories are transaction drill-downs. Budget remains the plan editor.
function rangePresets(date,payday){
 const cy=C.cycleFor(date,payday);
 return {cycle:[cy.start,date],previous:[C.cycleFor(plus(cy.start,-1),payday).start,plus(cy.start,-1)],month:[monthStart(date),date],lastmonth:[monthOffset(date,-1),plus(monthStart(date),-1)],year:[date.slice(0,4)+'-01-01',date]};
}
const rangeLabels=[['cycle','This pay cycle'],['previous','Last pay cycle'],['month','This month'],['lastmonth','Last month'],['year','This year']];
const chartColors=['#4c82b8','#8c6abb','#dc9d69','#59a47b','#c96b91','#c6a34c','#56a4a9','#9b87bf','#8297ad'];
function dateRange(state,date,mode){const [start,end]=rangePresets(date,state.settings.payday)[mode]||rangePresets(date,state.settings.payday).cycle;return {start,end}}
function periodSelect(mode,attr,custom=false){return '<select '+attr+' aria-label="Period">'+opts(custom?[...rangeLabels,['custom','Custom dates']]:rangeLabels,mode)+'</select>'}
function spendRows(rows,ctx,clickable=false){
 return rows.map(([name,n,id],i)=>'<div class="v-list-item"><div class="v-row"><span class="report-name"><i style="background:'+chartColors[i%chartColors.length]+'"></i>'+e(name)+'</span><strong class="v-number">'+e(baseAmount(n,ctx))+'</strong></div>'+(clickable?btn('View category','data-report-category="'+e(id)+'"','v-quiet'):'')+'</div>').join('')||'<div class="v-empty">No matching spending.</div>';
}
function renderCategories(container,ctx,date){
 const d=C.derive(ctx.state,date),cat=ctx.state.categories.find(c=>c.id===ctx.categoryId);
 const current=C.spendingReport(ctx.state,{start:d.cycle.start,end:date});
 let html='<header><button type="button" class="v-quiet" data-category-home>‹ Home</button><h1>'+e(cat?cat.name:'Spending categories')+'</h1><p>'+e(cat?'Actual expenses, refunds and subcategory activity.':'Browse your spending by category. Set limits separately in Budget.')+'</p></header>';
 if(!cat){
  html+=card('<p>'+e(titleDate(d.cycle.start,false)+' – '+titleDate(date))+'</p><div class="v-list">'+d.categories.filter(c=>!c.archived&&c.active!==false||current.categories.some(x=>x.id===c.id&&x.spent)).map((c,i)=>{const all=current.categories.find(x=>x.id===c.id)?.spent||0;return '<button type="button" class="v-category-row" data-category-link="'+e(c.id)+'"><span class="report-name"><i style="background:'+chartColors[i%chartColors.length]+'"></i><span><strong>'+e(c.name)+'</strong><small>'+e('Flexible '+baseAmount(c.spent,ctx)+(c.priorKnown?' · prior '+baseAmount(c.prior,ctx):' · no prior records'))+'</small></span></span><span><strong>'+e(baseAmount(all,ctx))+'</strong><small>All posted</small></span><span>›</span></button>'}).join('')+'</div>'+btn('Category Manager','data-category-settings','v-quiet'));
 }else{
  const row=d.categories.find(c=>c.id===cat.id),r=C.spendingReport(ctx.state,{start:d.cycle.start,end:date,categoryId:cat.id});
  const selection=model.categoryHistory[cat.id]??={period:'all',limit:50};
  const startAll=ctx.state.transactions.reduce((first,t)=>t.date<first?t.date:first,date);
  const historyRange=selection.period==='all'?{start:startAll,end:date}:dateRange(ctx.state,date,selection.period);
  const history=C.spendingReport(ctx.state,{...historyRange,categoryId:cat.id});
  const groups=groupValues(history,'subcategory',ctx,{});
  const entries=history.transactions.filter(t=>['expense','refund'].includes(t.type));
  html+=card(btn('‹ All categories','data-category-back','v-quiet')+'<p>Current pay cycle · '+e(titleDate(d.cycle.start,false)+' – '+titleDate(date))+'</p><strong class="v-value">'+e(baseAmount(r.expenses,ctx))+'</strong><p>Total net posted spending, including fixed bills.</p><div class="v-grid2"><div><p>Flexible spending</p><strong>'+e(baseAmount(row.spent,ctx))+'</strong></div><div><p>Fixed bill spending</p><strong>'+e(baseAmount(r.expenses-row.spent,ctx))+'</strong></div><div><p>Prior flexible · same day</p><strong>'+e(row.priorKnown?baseAmount(row.prior,ctx):'No prior records')+'</strong></div><div><p>Budget limit</p><strong>'+e(row.limitConfigured?baseAmount(row.limit,ctx):'Not set')+'</strong></div></div>'+(!cat.archived&&cat.active!==false?addAction('Add expense','data-category-add'):''),'v-glass');
  html+=card('<h2>Category history</h2>'+field('Period','<select data-category-period aria-label="Category history period">'+opts([['all','All time'],...rangeLabels],selection.period)+'</select>')+'<p>Net posted spending in selected period</p><strong class="v-value">'+e(baseAmount(history.expenses,ctx))+'</strong>');
  html+=card('<h2>Subcategories</h2>'+spendRows(Object.entries(groups).sort((a,b)=>b[1]-a[1]),ctx));
  html+=card('<h2>Transactions · '+entries.length+'</h2>'+(entries.slice(0,selection.limit).map(t=>'<div class="v-report-transaction"><p>'+e(titleDate(t.date))+'</p>'+displayTransaction(t,{...ctx,reportAllocations:history.allocationRows})+'</div>').join('')||'<div class="v-empty">No transactions for this period.</div>')+(entries.length>selection.limit?btn('Show more','data-category-more','v-primary'):''));

  html+=card(btn('Compare periods','data-category-trends','v-primary'));
 }
 container.innerHTML=html;
 bind(container,'[data-category-home]','click',()=>ctx.navigate('home'));
 bind(container,'[data-category-link]','click',(_,el)=>ctx.navigate('categories',{categoryId:el.dataset.categoryLink}));
 bind(container,'[data-category-back]','click',()=>ctx.navigate('categories'));
 bind(container,'[data-category-settings]','click',()=>ctx.navigate('lists'));
 bind(container,'[data-category-add]','click',()=>ctx.openEntry({type:'expense',categoryId:cat.id}));
 bind(container,'[data-category-trends]','click',()=>{model.trends.category=cat.id;model.trends.subcategory='';ctx.navigate('trends')});
 bind(container,'[data-category-period]','change',(_,el)=>{model.categoryHistory[cat.id]={period:el.value,limit:50};renderCategories(container,ctx,date)});
 bind(container,'[data-category-more]','click',()=>{model.categoryHistory[cat.id].limit+=50;renderCategories(container,ctx,date)});
 entryEvents(container,ctx);
}
let visualPeriod='cycle', reportFilter=null, reportError='';
// Dashboard groups share the same posted allocation rows and historical FX.
// A category allocation can span several accounts; summing the allocation
// matrix preserves exact totals without counting the parent expense twice.
export function dashboardBreakdowns(state,report){
 const category=new Map(),subcategory=new Map(),payee=new Map(),income=new Map();
 const labels=new Map(C.uniquePayees([...state.payees,...report.transactions.map(t=>t.payee)]).map(name=>[C.payeeKey(name),name]));
 const cats=new Map(state.categories.map(c=>[c.id,c.name]));
 const collect=(m,key,name,value)=>{
   const row=m.get(key);
   if(row)row[1]+=value;
   else m.set(key,[name,value]);
 };
 for(const a of report.allocationRows){
   if(a.type!=='expense')continue;
   const categoryName=cats.get(a.categoryId)||'Uncategorised';
   collect(category,a.categoryId||'',categoryName,a.usdMinor);
   const sub=a.subcategory||'';
   collect(subcategory,JSON.stringify([a.categoryId,sub]),categoryName+' · '+(sub||'No subcategory'),a.usdMinor);
   const key=C.payeeKey(a.payee);
   collect(payee,key,labels.get(key)||a.payee||'No payee',a.usdMinor);
 }
 for(const t of report.transactions){
   if(t.type!=='income')continue; // refunds/reimbursements are not income
   collect(income,t.incomeCategoryId||'',C.incomeCategoryName(state,t.incomeCategoryId),C.usdMinor(t));
 }
 const nonzero=m=>[...m.values()].filter(([,n])=>n>0);
 return {category:nonzero(category),subcategory:nonzero(subcategory),payee:nonzero(payee),income:nonzero(income)};
}
// The first nine colors mirror the earlier dashboard. Additional legend
// colors stay distinct, and each legend uses exactly its slice's color.
const dashboardColor=i=>chartColors[i]||'hsl('+Math.round((i*137.508)%360)+'deg 52% '+(38+(i%4)*8)+'%)';
function dashboardChart(title,description,center,values,total,ctx,emptyText){
 const rows=[...values].sort((a,b)=>(ctx.privacy?0:b[1]-a[1])||a[0].localeCompare(b[0],undefined,{sensitivity:'base'}));
 let chart='';
 if(rows.length&&!ctx.privacy){
   let accumulated=0;
   const segments=rows.map(([,n],i)=>{
     const from=accumulated/total*100;
     accumulated+=n;
     const to=i===rows.length-1?100:accumulated/total*100;
     return dashboardColor(i)+' '+from+'% '+to+'%';
   });
   chart='<div class="finance-donut" style="background:conic-gradient('+segments.join(',')+')" role="img" aria-label="'+e(title+' chart; exact values in list below')+'"><div><small>'+e(center)+'</small><strong>'+e(baseAmount(total,ctx))+'</strong></div></div>';
 }else if(rows.length){
   chart='<p class="v-dashboard-hidden">Chart hidden in Private mode.</p>';
 }
 const list=rows.map(([name,n],i)=>'<div class="v-list-item"><div class="v-row v-dashboard-breakdown-row"><span class="report-name">'+(ctx.privacy?'':'<i style="background:'+dashboardColor(i)+'"></i>')+e(name)+'</span><strong class="v-number">'+e(baseAmount(n,ctx))+'</strong></div></div>').join('');
 return card('<h2>'+e(title)+'</h2><p>'+e(description)+'</p>'+chart+(list||'<div class="v-empty">'+e(emptyText)+'</div>'));
}
function renderDashboard(container,ctx,date){
 const w=dateRange(ctx.state,date,visualPeriod),r=C.spendingReport(ctx.state,w),d=C.derive(ctx.state,date);
 const refunds=r.refunds,gross=r.grossExpenses, breakdown=dashboardBreakdowns(ctx.state,r);
 let html=header('Dashboards','Visual overview of your actual finances.',moreBack());
 html+=card('<div class="v-row"><h2>Period</h2><div>'+periodSelect(visualPeriod,'data-dashboard-period')+'</div></div><p>'+e(titleDate(w.start,false)+' – '+titleDate(w.end))+'</p><div class="v-grid2"><div><p>Income received</p><strong class="v-value v-positive">'+e(baseAmount(r.income,ctx))+'</strong></div><div><p>Net expenses</p><strong class="v-value">'+e(baseAmount(r.expenses,ctx))+'</strong></div><div><p>Net cash flow</p><strong>'+e(baseAmount(r.net,ctx))+'</strong></div><div><p>Refunds</p><strong>'+e(baseAmount(refunds,ctx))+'</strong></div><div><p>Reimbursements received</p><strong>'+e(baseAmount(r.reimbursements,ctx))+'</strong></div></div>','v-glass');
 const grossLabel='Gross posted expenses; refunds and reimbursements are shown separately above.';
 html+=dashboardChart('Spending by category',grossLabel,'Total expenses',breakdown.category,gross,ctx,'No spending in this period.');
 html+=dashboardChart('Spending by subcategory',grossLabel,'Total expenses',breakdown.subcategory,gross,ctx,'No spending in this period.');
 html+=dashboardChart('Spending by payee',grossLabel,'Total expenses',breakdown.payee,gross,ctx,'No spending in this period.');
 html+=dashboardChart('Income by category','Posted income only; reimbursements are shown separately above.','Total income',breakdown.income,r.income,ctx,'No income in this period.');
 const bars=[['Income',r.income,'#60a681'],['Net expenses',r.expenses,'#c97192'],['Net cash flow',r.net,'#5d8dbd']],max=Math.max(1,...bars.map(x=>Math.abs(x[1])));
 html+=card('<h2>Income and spending</h2>'+bars.map(([name,n,color])=>'<div><div class="v-row"><span>'+e(name)+'</span><strong>'+e(baseAmount(n,ctx))+'</strong></div><div class="v-track"><span style="background:'+color+';width:'+(ctx.privacy?0:Math.abs(n)/max*100)+'%"></span></div></div>').join(''));
 html+=card('<h2>Current payday cycle</h2><div class="v-grid2"><div><p>Available to spend</p><strong>'+e(baseAmount(d.available,ctx))+'</strong></div><div><p>Unpaid bills</p><strong>'+e(baseAmount(d.billReserveRemaining,ctx))+'</strong></div></div><p>Flexible budget used</p><div class="v-track"><span style="width:'+(ctx.privacy||!d.effectiveSpendingLimit?0:Math.min(100,Math.max(0,d.flexibleSpent/d.effectiveSpendingLimit*100)))+'%"></span></div><p>'+e(baseAmount(d.flexibleSpent,ctx))+' / '+e(baseAmount(d.effectiveSpendingLimit,ctx))+'</p>'+btn('Open Budget','data-dashboard-budget','v-quiet'));
 if(!d.cashKnown)html+=card('<p class="v-alert">Available spending is unknown: enter valuation rates for nonzero spendable foreign-currency balances in Accounts.</p>');
 html+=card(btn('Detailed reports','data-dashboard-reports','v-primary')+btn('Spending trends','data-dashboard-trends','v-quiet'));
 container.innerHTML=html;
 bindMore(container,ctx);
 bind(container,'[data-dashboard-period]','change',(_,el)=>{visualPeriod=el.value;renderDashboard(container,ctx,date)});
 bind(container,'[data-dashboard-reports]','click',()=>ctx.navigate('reports'));
 bind(container,'[data-dashboard-trends]','click',()=>ctx.navigate('trends'));
 bind(container,'[data-dashboard-budget]','click',()=>ctx.navigate('budget'));
}
// A pie cannot represent a negative slice. Keep exact signed report rows,
// draw the positive net-expense groups, and explain any net credit groups.
// Both the chart and list come from the same filtered allocation rows.
function reportBreakdownChart(group,groups,ctx){
 const title='Breakdown by '+group;
 const entries=Object.entries(groups).filter(([,n])=>Number.isFinite(n)&&n!==0);
 const positives=entries.filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 const total=sum(positives,r=>r[1]);
 const hasCredits=entries.some(([,n])=>n<0);
 const rows=ctx.privacy?[...entries].sort((a,b)=>a[0].localeCompare(b[0],undefined,{sensitivity:'base'})):[...positives,...entries.filter(([,n])=>n<0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))];
 const colors=new Map(positives.map(([name],i)=>[name,dashboardColor(i)]));
 let chart='';
 if(entries.length&&ctx.privacy)chart='<p class="v-dashboard-hidden">Chart hidden in Private mode.</p>';
 else if(total>0){
  let running=0;
  const slices=positives.map(([name,n],i)=>{const from=running/total*100;running+=n;const to=i===positives.length-1?100:running/total*100;return colors.get(name)+' '+from+'% '+to+'%'});
  chart='<div class="finance-donut" data-report-pie="'+e(group)+'" style="background:conic-gradient('+slices.join(',')+')" role="img" aria-label="'+e(title+' chart; exact values in list below')+'"><div><small>'+e(hasCredits?'Positive net spending':'Net spending')+'</small><strong>'+e(baseAmount(total,ctx))+'</strong></div></div>';
 }else if(entries.length)chart='<p class="v-empty">No positive net spending to chart for this selection.</p>';
 const explanation=!ctx.privacy&&hasCredits?'<p class="v-dashboard-hidden">The pie shows positive net spending only. Negative amounts from refunds or reimbursements are listed separately below.</p>':'';
 const list=rows.map(([name,n])=>'<div class="v-list-item"><div class="v-row v-dashboard-breakdown-row"><span class="report-name">'+(ctx.privacy?'':n>0?'<i style="background:'+colors.get(name)+'"></i>':'<span class="v-badge">Net credit</span>')+e(name)+'</span><strong class="v-number">'+e(baseAmount(n,ctx))+'</strong></div></div>').join('');
 return card('<h2>'+e(title)+'</h2><p>Net spending in the selected period and filters.</p>'+chart+explanation+(list||'<div class="v-empty">No matching spending.</div>'));
}
function renderReports(container,ctx,date){
 if(!reportFilter){const current=dateRange(ctx.state,date,'cycle');reportFilter={mode:'cycle',...current,category:'',account:'',payee:'',subcategory:'',group:'category'}}
 const f=reportFilter;if(f.mode!=='custom')Object.assign(f,dateRange(ctx.state,date,f.mode));
 let html=header('Reports','Choose dates and filters for a precise breakdown of posted transactions.',moreBack());
 html+=card('<h2>Report filters</h2>'+field('Period',periodSelect(f.mode,'data-report-period',true))+'<form data-report-dates class="v-form"><div class="v-grid2">'+field('From','<input type="date" name="start" required value="'+e(f.start)+'">')+field('To','<input type="date" name="end" required value="'+e(f.end)+'">')+'</div>'+'<button type="submit" class="v-primary">Apply dates</button>'+'</form>'+(reportError?'<p class="v-error">'+e(reportError)+'</p>':'')+'<div class="v-grid2">'+field('Category','<select data-report-filter="category">'+opts([['','All categories'],...ctx.state.categories.map(x=>[x.id,x.name])],f.category)+'</select>')+field('Account','<select data-report-filter="account">'+opts([['','All accounts'],...ctx.state.accounts.map(x=>[x.id,x.name])],f.account)+'</select>')+field('Payee','<select data-report-filter="payee">'+opts([['','All payees'],...C.uniquePayees([...ctx.state.payees,...ctx.state.transactions.map(x=>x.payee)]).sort((a,b)=>a.localeCompare(b)).map(x=>[C.payeeKey(x),x])],f.payee)+'</select>')+field('Subcategory','<select data-report-filter="subcategory">'+opts([['','All subcategories'],...[...new Set(ctx.state.categories.filter(c=>!f.category||c.id===f.category).flatMap(c=>c.subcategories))].sort().map(x=>[x,x])],f.subcategory)+'</select>')+field('Breakdown by','<select data-report-filter="group">'+opts([['category','Category'],['subcategory','Subcategory'],['payee','Payee'],['account','Account']],f.group)+'</select>')+'</div>');
 const r=C.spendingReport(ctx.state,{start:f.start,end:f.end,categoryId:f.category||undefined,accountId:f.account||undefined,payee:f.payee||undefined,subcategory:f.subcategory||undefined});
 const groups=groupValues(r,f.group,ctx,f);
 html+=card('<p>'+e(titleDate(f.start)+' – '+titleDate(f.end))+'</p><strong class="v-value">'+e(baseAmount(r.expenses,ctx))+'</strong><p>Net spending (expenses less refunds and reimbursements)</p><div class="v-grid2"><div><p>Income received</p><strong>'+e(baseAmount(r.income,ctx))+'</strong></div><div><p>Net cash flow</p><strong>'+e(baseAmount(r.net,ctx))+'</strong></div><div><p>Reimbursements received</p><strong>'+e(baseAmount(r.reimbursements,ctx))+'</strong></div></div>','v-glass');
 html+=reportBreakdownChart(f.group,groups,ctx);
 html+=card('<h2>Matching transactions</h2>'+(r.transactions.map(t=>'<div class="v-report-transaction"><p>'+e(titleDate(t.date))+'</p>'+displayTransaction(t,{...ctx,reportAllocations:r.allocationRows})+'</div>').join('')||'<div class="v-empty">No matching transactions.</div>'));
 container.innerHTML=html;
 bindMore(container,ctx);
 bind(container,'[data-report-period]','change',(_,el)=>{if(ctx.confirmDiscard?.()===false){el.value=f.mode;return}f.mode=el.value;if(f.mode!=='custom')Object.assign(f,dateRange(ctx.state,date,f.mode));reportError='';renderReports(container,ctx,date)});
 bind(container,'[data-report-dates]','submit',(ev,form)=>{ev.preventDefault();const start=form.querySelector('[name=start]').value,end=form.querySelector('[name=end]').value;if(!start||!end||start>end){mountError(container,new Error('Choose a valid start and end date.'));return}try{C.spendingReport(ctx.state,{start,end});Object.assign(f,{mode:'custom',start,end});reportError='';ctx.clearDraft?.();renderReports(container,ctx,date)}catch(err){mountError(container,err)}});
 bind(container,'[data-report-filter]','change',(_,el)=>{if(ctx.confirmDiscard?.()===false){el.value=f[el.dataset.reportFilter];return}f[el.dataset.reportFilter]=el.value;if(el.dataset.reportFilter==='category')f.subcategory='';renderReports(container,ctx,date)});
 entryEvents(container,ctx);
}

function renderReimbursements(container,ctx,date){
 const claims=C.reimbursementClaims(ctx.state,date);
 const collected=sum(claims,c=>c.received),outstanding=sum(claims,c=>c.outstanding),net=sum(claims,c=>c.netCost),paid=sum(claims,c=>c.paid);
 let html=header('Reimbursements','Expected money stays pending until it is actually received. All totals below are in USD equivalent at the recorded rates.',btn('‹ Activity','data-reimburse-back','v-quiet'));
 html+=card('<div class="v-grid2"><div><p>Outstanding</p><strong class="v-value">'+e(baseAmount(outstanding,ctx))+'</strong></div><div><p>Received</p><strong class="v-value v-positive">'+e(baseAmount(collected,ctx))+'</strong></div><div><p>Original expenses</p><strong>'+e(baseAmount(paid,ctx))+'</strong></div><div><p>Net cost after returns</p><strong>'+e(baseAmount(net,ctx))+'</strong></div></div>','v-glass');
 if(!claims.length)html+=card('<h2>No reimbursements yet</h2><p>Check Reimbursable during expense entry and enter the expected amount. Once the repayment arrives, record it here.</p>');
 for(const c of claims){
  const t=c.expense,category=t.allocations?.length?'Split expense':nameOf(ctx.state.categories,t.categoryId,'Expense'),account=nameOf(ctx.state.accounts,t.accountId,'Account');
  html+=card('<div class="v-row"><h2>'+e(t.payee||category)+'</h2><span class="v-badge '+(c.outstanding>0?'v-upcoming':'v-paid')+'">'+(c.outstanding>0?(c.received>0?'Part-received':'Awaiting repayment'):'Settled')+'</span></div><p>'+e(titleDate(t.date)+' · '+category+' · '+account)+'</p><div class="v-grid2"><div><p>Paid</p><strong>'+e(baseAmount(c.paid,ctx))+'</strong></div><div><p>Expected</p><strong>'+e(baseAmount(c.expected,ctx))+'</strong></div><div><p>Received</p><strong>'+e(baseAmount(c.received,ctx))+'</strong></div><div><p>Outstanding</p><strong>'+e(baseAmount(c.outstanding,ctx))+'</strong></div><div><p>Net cost</p><strong>'+e(baseAmount(c.netCost,ctx))+'</strong></div></div>'
   +(c.receipts.length?'<div class="v-list"><h3>Receipts</h3>'+c.receipts.map(r=>'<div class="v-report-transaction"><p>'+e(titleDate(r.date))+'</p>'+displayTransaction(r,ctx)+'</div>').join('')+'</div>':'')
   +'<div class="v-actions">'+(c.netCost>0?btn('Record reimbursement','data-reimburse-original="'+e(t.id)+'"','v-primary'):'')+btn('View / edit expense','data-edit-entry="'+e(t.id)+'"','v-quiet')+'</div>');
 }
 container.innerHTML=html;
 bind(container,'[data-reimburse-back]','click',()=>ctx.navigate('activity'));
 bind(container,'[data-reimburse-original]','click',(_,el)=>ctx.openEntry({type:'refund',refundOf:el.dataset.reimburseOriginal,reimbursement:true}));
 entryEvents(container,ctx);
}

export function renderView(name,container,ctx){
 const date=setup(ctx);if(name==='activity'&&/^\d{4}-\d{2}-\d{2}$/.test(ctx.selectedDate||'')){model.activity.day=ctx.selectedDate;model.activity.month=monthStart(ctx.selectedDate)}if(name!=='budget')revealBudget=false;
 container.classList.add('pf-view');
 try{if(name==='activity')renderActivity(container,ctx,date);else if(name==='search')renderSearch(container,ctx);else if(name==='trends')renderFinancialTrends(container,ctx,date,model.trends);else if(name==='budget')renderBudget(container,ctx,date);else if(name==='bills')renderBills(container,ctx,date);else if(name==='categories')renderCategories(container,ctx,date);else if(name==='dashboard')renderDashboard(container,ctx,date);else if(name==='reports')renderReports(container,ctx,date);else if(name==='reimbursements')renderReimbursements(container,ctx,date);else throw new Error('Unknown detail page: '+name)}catch(error){container.innerHTML='';mountError(container,error)}
}
export {reportWindows};
