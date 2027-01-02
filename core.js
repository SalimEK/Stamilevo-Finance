import {normaliseTags,registerTags,validateTags} from './tags-data.js';
import {isCurrencyCode,currencyDecimals,currencyScale,rateRatio,fxRate,requireFx,validateFxData,normalizeFx,foreignCurrencies,currencyRate,defaultFxFor,setCurrencyRate,validateCurrencySettings} from './currency-data.js';
export {isCurrencyCode,currencyDecimals,currencyScale,currencyInput,allCurrencyCodes,currencyName,availableCurrencies,foreignCurrencies,fxRate,isFxMap,normalizeFx,normalizeRate,currencyRate,setCurrencyRate,addCurrency,defaultFxFor} from './currency-data.js';
// Local financial domain. Dates are civil ISO dates; money is stored in minor units.
// USD reporting base; historical FX stores foreign units per USD, never a guessed rate.
const VERSION = 1;
const DAY = 86400000;
const TYPES = ['expense','income','transfer','refund','adjustment'];
const PALETTE = [
 ['Groceries','food','#3274b3',['Supermarket','Market']],
 ['Dining out','restaurant','#7950ae',['Restaurant','Coffee']],
 ['Fuel','fuel','#b7723b',['Petrol','Diesel']],
 ['Home','home','#35835b',['Appliances','Maintenance','Rent','Utilities']],
 ['Health','health','#b34f7e',['Pharmacy','Doctor']],
 ['Personal','personal','#977b2e',['Clothes','Subscriptions']],
 ['Bills','bill','#378a95',['Internet','Subscription','Utilities']],
 ['Other','other','#8667ab',[]]
];
const fail = message => { throw new Error(message); };
const ensure = (condition,message) => condition || fail(message);
const int = (n,label='Amount',signed=false) => { ensure(Number.isSafeInteger(n) && (signed || n>=0),label+' must be a whole number of minor units.'); return n; };
const nonempty = (s,label) => { ensure(typeof s==='string' && s.trim().length>0,label+' is required.');return s.trim();};
const curr = c => { ensure(isCurrencyCode(c),'Unsupported currency.');return c; };
const copy = value => JSON.parse(JSON.stringify(value));
const sum = array => array.reduce((a,b)=>int(a+b,'Total',true),0);
const text = (v='') => typeof v==='string' ? v.trim() : '';
const inRange = (d,a,b) => d>=a && d<=b;
function dateObj(s){
  ensure(typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s),'Invalid date.');
  const d=new Date(s+'T00:00:00Z');
  ensure(!Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10)===s,'Invalid date.');
  return d;
}
const iso = date => date.toISOString().slice(0,10);
export function today(){ const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].map((n,i)=>i===0?String(n).padStart(4,'0'):String(n).padStart(2,'0')).join('-'); }
export function shiftDate(s,n){return iso(new Date(dateObj(s).valueOf()+n*DAY));}
const days = (a,b)=>(dateObj(b).valueOf()-dateObj(a).valueOf())/DAY;
const monthDate=(year,month,day)=>{const d=new Date(0);d.setUTCFullYear(year,month+1,0);const end=d.getUTCDate();d.setUTCFullYear(year,month,Math.min(day,end));return iso(d);};
const monthOffset=(s,offset,day)=>{const d=dateObj(s);return monthDate(d.getUTCFullYear(),d.getUTCMonth()+offset,day??d.getUTCDate());};
const stateDate=(s,d)=>d??s.settings?.demoDate??today();
export const uid = ()=>globalThis.crypto?.randomUUID?.()??'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
export function parseMoney(value,currency='USD'){
  curr(currency);const raw=String(value).trim();
  ensure(/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw),'Enter an amount using a decimal point (e.g. 12.50) and only three-digit comma groups (e.g. 1,250).');
  const v=raw.replace(/,/g,'');
  const [whole,frac='']=v.split('.'),scale=currencyDecimals(currency);
  ensure(frac.length<=scale,'Too many decimal places for '+currency+'.');
  const n=BigInt(whole)*10n**BigInt(scale)+BigInt(frac.padEnd(scale,'0')||'0');
  ensure(n<=BigInt(Number.MAX_SAFE_INTEGER),'Amount is too large.');return Number(n);
}
export function formatMoney(minor,currency='USD',options={}){
  curr(currency);int(minor,'Amount',true);
  const scale=currencyScale(currency),precision=currencyDecimals(currency);
  const digits=options.compact===false||minor%scale?precision:0;
  const formatter=new Intl.NumberFormat('en-US',{style:'currency',currency,currencyDisplay:currency==='USD'?'narrowSymbol':'code',minimumFractionDigits:digits,maximumFractionDigits:digits});
  // Format the integer and exact native minor fraction independently. Division
  // through Number can lose a cent/pound at the safe-integer boundary.
  const abs=BigInt(Math.abs(minor)),base=BigInt(scale),major=abs/base,fraction=String(abs%base).padStart(precision,'0');
  const signed=minor<0?(major===0n?-0:-major):major;
  return formatter.formatToParts(signed).map(part=>part.type==='fraction'?fraction:part.value).join('');
}
const roundRatio=(n,d)=>{ensure(d>0n,'Invalid currency rate.');const sign=n<0n?-1n:1n;const value=sign*((2n*(n*sign)+d)/(2n*d));ensure(value<=BigInt(Number.MAX_SAFE_INTEGER)&&value>=BigInt(Number.MIN_SAFE_INTEGER),'Currency conversion is too large.');return Number(value);};
export function convertMoney(amount,from,to,fx){
  curr(from);curr(to);int(amount,'Amount',true);
  if(from===to)return amount;
  requireFx(fx,[from,to]);
  const [fn,fd]=from==='USD'?[1n,1n]:rateRatio(fxRate(fx,from),from);
  const [tn,td]=to==='USD'?[1n,1n]:rateRatio(fxRate(fx,to),to);
  return roundRatio(BigInt(amount)*BigInt(currencyScale(to))*tn*fd,BigInt(currencyScale(from))*td*fn);
}
// Legacy convenience methods retain exact USD/LBP behavior.
export function setDefaultExchangeRate(s,input){return setCurrencyRate(s,'LBP',input);}
export function defaultExchangeRate(s,...accountIds){return currencyRate(s,'LBP',...accountIds);}
export const usdValue = (amount,currency,fx)=>convertMoney(amount,currency,'USD',fx);
export function cycleFor(date,payday=27){
  dateObj(date);ensure(Number.isInteger(payday)&&payday>=1&&payday<=31,'Payday must be between 1 and 31.');
  let start=monthOffset(date,0,payday);if(start>date)start=monthOffset(date,-1,payday);
  const next=monthOffset(start,1,payday),end=shiftDate(next,-1);
  return {start,end,next,daysRemaining:days(date,next),elapsedDays:days(start,date)+1,totalDays:days(start,next)};
}
function ids(array,label){ensure(Array.isArray(array),label+' must be a list.');const seen=new Set();for(const a of array){ensure(a&&typeof a==='object','Invalid '+label+' entry.');const id=nonempty(a.id,label+' ID');ensure(!(id in Object.prototype)&&id!=='prototype','Invalid '+label+' ID.');ensure(!seen.has(id),'Duplicate '+label+' ID.');seen.add(id);}return seen;}
// Favourites are reusable snapshots, not posted ledger records. Their source is
// informational: removing or editing the original must not remove the shortcut.
const favouriteFields=['type','amount','currency','accountId','accountAmount','fx','categoryId','subcategory','incomeCategoryId','incomeSubcategory','payee','note','toAccountId','toAmount','savingsContribution','tipAmount','allocations','cashChange','payments','tags','reimbursementExpectedUSD','fixed'];
export const canFavourite=t=>!!t&&['expense','income','transfer'].includes(t.type)&&!t.transferFeeOf;
export function favouriteFor(s,transactionId){return (s.favouriteTransactions||[]).find(f=>f.sourceTransactionId===transactionId)||null;}
export function toggleFavourite(s,transactionId){
 const t=s.transactions.find(x=>x.id===transactionId);
 ensure(canFavourite(t),'Choose a saved expense, income or transfer.');
 const old=favouriteFor(s,transactionId);if(old){removeFavourite(s,old.id);return null}
 const template=Object.fromEntries(favouriteFields.filter(k=>t[k]!==undefined).map(k=>[k,copy(t[k])]));
 const fee=t.type==='transfer'&&s.transactions.find(x=>x.transferFeeOf===t.id);
 if(fee)template.transferFee=Object.fromEntries(['amount','currency','categoryId','subcategory','payee'].filter(k=>fee[k]!==undefined).map(k=>[k,copy(fee[k])]));
 const name=t.payee||[s.categories.find(c=>c.id===t.categoryId)?.name,t.subcategory].filter(Boolean).join(' · ')||(t.type==='transfer'?'Transfer to '+(s.accounts.find(a=>a.id===t.toAccountId)?.name||'account'):t.type==='income'?'Income':'Expense');
 const item={id:uid(),sourceTransactionId:t.id,name:name.slice(0,100),template};
 const list=[...(s.favouriteTransactions||[]),item];validateFavourites(list);s.favouriteTransactions=list;return item;
}
export function renameFavourite(s,id,name){
 const f=(s.favouriteTransactions||[]).find(x=>x.id===id);ensure(f,'Favourite not found.');
 name=nonempty(name,'Favourite name');ensure(name.length<=100,'Favourite name is too long.');f.name=name;return f;
}
export function removeFavourite(s,id){
 const list=s.favouriteTransactions||[];ensure(list.some(x=>x.id===id),'Favourite not found.');
 s.favouriteTransactions=list.filter(x=>x.id!==id);
}
export function favouriteTemplate(s,id){const item=(s.favouriteTransactions||[]).find(x=>x.id===id);return item?copy(item.template):null;}
function validateFavourites(list){
 ids(list,'favourite');ensure(list.length<=2000,'Too many favourites.');const sources=new Set();
 const positive=n=>{int(n,'Favourite amount');ensure(n>0,'Favourite amount must be positive.')};
 const string=(v,label,max=1000)=>ensure(typeof v==='string'&&v.length<=max,'Invalid '+label+'.');
 for(const f of list){
  nonempty(f.name,'Favourite name');string(f.name,'favourite name',100);nonempty(f.sourceTransactionId,'Favourite source');ensure(!sources.has(f.sourceTransactionId),'Duplicate favourite source.');sources.add(f.sourceTransactionId);
  const t=f.template;ensure(t&&typeof t==='object'&&!Array.isArray(t)&&canFavourite(t)&&Object.keys(t).every(k=>favouriteFields.includes(k)||k==='transferFee'),'Invalid favourite template.');
  curr(t.currency);positive(t.amount);nonempty(t.accountId,'Favourite account');
  for(const k of ['categoryId','subcategory','incomeCategoryId','incomeSubcategory','payee','note','toAccountId'])if(t[k]!==undefined)string(t[k],k);
  if(t.fx!==undefined&&t.fx!=='')validateFxData(t.fx);
  if(t.accountAmount!==undefined)positive(t.accountAmount);
  if(t.toAmount!==undefined)positive(t.toAmount);
  if(t.tipAmount!==undefined){int(t.tipAmount,'Favourite tip');ensure(t.tipAmount<=t.amount,'Invalid favourite tip.')}
  if(t.reimbursementExpectedUSD!==undefined)int(t.reimbursementExpectedUSD,'Favourite reimbursement');
  if(t.savingsContribution!==undefined)ensure(typeof t.savingsContribution==='boolean','Invalid favourite savings flag.');
  if(t.fixed!==undefined)ensure(t.type==='expense'&&typeof t.fixed==='boolean','Invalid favourite known bill flag.');
  if(t.type==='expense')nonempty(t.categoryId,'Favourite category');
  if(t.type==='transfer'){nonempty(t.toAccountId,'Favourite destination');ensure(t.accountId!==t.toAccountId,'Invalid favourite transfer.')}
  if(t.allocations!==undefined){ensure(t.type==='expense'&&Array.isArray(t.allocations)&&t.allocations.length>=2&&t.allocations.length<=100,'Invalid favourite allocations.');for(const a of t.allocations){ensure(a&&typeof a==='object','Invalid favourite allocation.');nonempty(a.categoryId,'Favourite category');if(a.subcategory!==undefined)string(a.subcategory,'subcategory');positive(a.amount)}ensure(sum(t.allocations.map(a=>a.amount))===t.amount,'Favourite allocations do not match total.')}
  if(t.cashChange!==undefined){const c=t.cashChange;ensure(t.type==='expense'&&c&&typeof c==='object','Invalid favourite change.');nonempty(c.accountId,'Favourite change account');cashChangeDetails(t.amount,c.tenderedAmount,c.receivedAmount,t.currency,c.receivingCurrency||'LBP');}
  validateTags(t.tags);
  if(t.payments!==undefined){
    ensure(t.type==='expense'&&!t.cashChange&&Array.isArray(t.payments)&&t.payments.length>=2&&t.payments.length<=100,'Invalid favourite payments.');
    const seen=new Set();
    for(const row of t.payments){ensure(row&&typeof row==='object','Invalid favourite payment.');nonempty(row.accountId,'Favourite payment account');ensure(!seen.has(row.accountId),'Duplicate favourite payment.');seen.add(row.accountId);positive(row.amount);positive(row.value);validateFxData(row.fx);}
    ensure(t.payments[0].accountId===t.accountId&&t.payments[0].amount===t.accountAmount&&sum(t.payments.map(p=>p.value))===t.amount,'Favourite payments do not match total.');
  }
  if(t.transferFee!==undefined){const fee=t.transferFee;ensure(t.type==='transfer'&&fee&&typeof fee==='object','Invalid favourite transfer fee.');curr(fee.currency);positive(fee.amount);nonempty(fee.categoryId,'Favourite fee category');for(const k of ['subcategory','payee'])if(fee[k]!==undefined)string(fee[k],k);}
 }
}
// Income categories are intentionally separate from spending categories. Old
// ledgers have no field, so the empty list is available without migrating any entry.
const incomeKey=value=>String(value??'').trim().normalize('NFC').toLowerCase();
export function incomeCategories(s){return s.incomeCategories??[];}
const writableIncomeCategories=s=>s.incomeCategories??=[];
const incomeLabel=(value,label)=>{const name=nonempty(value,label);ensure(name.length<=100,label+' must be 100 characters or less.');return name;};
export function addIncomeCategory(s,value){
 const name=incomeLabel(value,'Income category'),list=incomeCategories(s);
 ensure(!list.some(c=>incomeKey(c.name)===incomeKey(name)),'Income category already exists.');
 const cat={id:'income-'+uid(),name,subcategories:[]};writableIncomeCategories(s).push(cat);return cat;
}
export function renameIncomeCategory(s,id,value){
 const name=incomeLabel(value,'Income category'),list=incomeCategories(s),cat=list.find(c=>c.id===id);
 ensure(cat,'Income category not found.');
 ensure(!list.some(c=>c.id!==id&&incomeKey(c.name)===incomeKey(name)),'Income category already exists.');
 writableIncomeCategories(s).find(c=>c.id===id).name=name;return s;
}
function incomeReferences(s){return [...s.transactions,...(s.favouriteTransactions||[]).map(f=>f.template)];}
export function removeIncomeCategory(s,id){
 const list=incomeCategories(s),cat=list.find(c=>c.id===id);
 ensure(cat,'Income category not found.');
 if(incomeReferences(s).some(t=>t.incomeCategoryId===id))writableIncomeCategories(s).find(c=>c.id===id).archived=true;
 else s.incomeCategories=list.filter(c=>c.id!==id);return s;
}
export function restoreIncomeCategory(s,id){
 const cat=writableIncomeCategories(s).find(c=>c.id===id);ensure(cat,'Income category not found.');delete cat.archived;return s;
}
export function addIncomeSubcategory(s,id,value){
 const name=incomeLabel(value,'Income subcategory'),cat=incomeCategories(s).find(c=>c.id===id);
 ensure(cat,'Income category not found.');ensure(!cat.subcategories.some(n=>incomeKey(n)===incomeKey(name)),'Income subcategory already exists.');
 writableIncomeCategories(s).find(c=>c.id===id).subcategories.push(name);return s;
}
export function renameIncomeSubcategory(s,id,old,value){
 const name=incomeLabel(value,'Income subcategory'),cat=incomeCategories(s).find(c=>c.id===id);
 ensure(cat?.subcategories.includes(old),'Income subcategory not found.');
 ensure(!cat.subcategories.some(n=>n!==old&&incomeKey(n)===incomeKey(name)),'Income subcategory already exists.');
 writableIncomeCategories(s).find(c=>c.id===id).subcategories=cat.subcategories.map(n=>n===old?name:n);
 for(const t of incomeReferences(s))if(t.incomeCategoryId===id&&t.incomeSubcategory===old)t.incomeSubcategory=name;return s;
}
export function removeIncomeSubcategory(s,id,name){
 const cat=incomeCategories(s).find(c=>c.id===id);ensure(cat?.subcategories.includes(name),'Income subcategory not found.');
 writableIncomeCategories(s).find(c=>c.id===id).subcategories=cat.subcategories.filter(n=>n!==name);
 for(const t of incomeReferences(s))if(t.incomeCategoryId===id&&t.incomeSubcategory===name)delete t.incomeSubcategory;return s;
}
export function incomeCategoryName(s,id){return id?incomeCategories(s).find(c=>c.id===id)?.name||'Uncategorised':'Uncategorised';}
function validateIncomeCategories(s){
 if(s.incomeCategories!==undefined)ensure(Array.isArray(s.incomeCategories),'Income categories must be a list.');
 const list=incomeCategories(s),keys=ids(list,'income category'),names=new Set();
 ensure(list.length<=1000,'Too many income categories.');
 for(const c of list){
   const name=incomeLabel(c.name,'Income category'),key=incomeKey(name);ensure(!names.has(key),'Duplicate income category.');names.add(key);
   ensure(Array.isArray(c.subcategories)&&c.subcategories.length<=1000,'Invalid income subcategories.');
   const subs=new Set;for(const sub of c.subcategories){const value=incomeLabel(sub,'Income subcategory');ensure(!subs.has(incomeKey(value)),'Duplicate income subcategory.');subs.add(incomeKey(value));}
   if(c.archived!==undefined)ensure(typeof c.archived==='boolean','Invalid income category archive flag.');
   if(c.defaultAccountId!==undefined)ensure(typeof c.defaultAccountId==='string','Invalid category default account.');
   ensure(!s.categories.some(x=>x.id===c.id),'Income and spending categories must have different IDs.');
 }
 return keys;
}
function normaliseIncomeClassification(s,e,existing={}){
 if(e.incomeSubcategory!==undefined&&e.incomeSubcategory!==null)ensure(typeof e.incomeSubcategory==='string','Invalid income subcategory.');
 if(e.incomeCategoryId===''||e.incomeCategoryId==null){ensure(!e.incomeSubcategory,'Choose an income category first.');delete e.incomeCategoryId;delete e.incomeSubcategory;return;}
 ensure(e.type==='income','Income categories only apply to income transactions.');
 const cat=incomeCategories(s).find(c=>c.id===e.incomeCategoryId);ensure(cat,'Choose a valid income category.');
 ensure(!cat.archived||existing.incomeCategoryId===cat.id,'Choose an active income category.');
 if(e.incomeSubcategory){ensure(cat.subcategories.includes(e.incomeSubcategory),'Invalid income subcategory.');}else delete e.incomeSubcategory;
}
export function createState(){
  return {version:VERSION,settings:{payday:27,expectedIncome:0,savingsTarget:0,carryover:0,buffer:0,privacy:'standard'},accounts:[],incomeCategories:[],categories:PALETTE.map(([name,icon,color,subcategories])=>({id:name.toLowerCase().replace(/ /g,'-'),name,color,icon,subcategories,preset:true})),payees:[],budgets:{},budgetPeriods:{},bills:[],transactions:[],favouriteTransactions:[],billStatuses:{},demo:false};
}
const findAcc=(s,id)=>s.accounts.find(x=>x.id===id)??fail('Choose a valid account.');
const findCat=(s,id)=>s.categories.find(x=>x.id===id)??fail('Choose a valid category.');
// One ledger record may allocate its transaction amount to several categories.
// Integer USD cents are apportioned by largest remainder, so reporting cannot
// create or lose a cent even for a historical LBP exchange rate.
export function transactionAllocations(t){
 if(!['expense','refund'].includes(t.type))return [];
 if(!t.allocations?.length)return [{categoryId:t.categoryId,subcategory:t.subcategory||'',amount:t.amount,usdMinor:postedUSD(t)}];
 const denominator=BigInt(t.amount),total=BigInt(postedUSD(t));
 const rows=t.allocations.map((a,i)=>{const n=total*BigInt(a.amount);return {...a,subcategory:a.subcategory||'',usdMinor:Number(n/denominator),remainder:n%denominator,i}});
 let extra=Number(total)-rows.reduce((n,a)=>n+a.usdMinor,0);
 const order=[...rows].sort((a,b)=>a.remainder===b.remainder?a.i-b.i:a.remainder>b.remainder?-1:1);
 for(let i=0;i<extra;i++)order[i].usdMinor++;
 return rows.map(({remainder,i,...a})=>a);
}
function normaliseAllocations(s,e){
 if(e.allocations===undefined||e.allocations===null){delete e.allocations;return}
 ensure(Array.isArray(e.allocations)&&e.allocations.length<=100,'Invalid split allocations.');
 if(!e.allocations.length){delete e.allocations;return}
 ensure(['expense','refund'].includes(e.type),'Only expenses and refunds can have split allocations.');
 const rows=e.allocations.map(a=>{
  ensure(a&&typeof a==='object'&&!Array.isArray(a),'Invalid split allocation.');
  const cat=findCat(s,a.categoryId),sub=text(a.subcategory),amount=int(a.amount,'Allocation amount');
  ensure(amount>0,'Allocation amounts must be greater than zero.');
  if(sub)ensure(cat.subcategories.includes(sub),'Invalid split subcategory.');
  return {categoryId:cat.id,...(sub?{subcategory:sub}:{}),amount};
 });
 ensure(sum(rows.map(a=>a.amount))===e.amount,'Split amounts must equal the transaction amount.');
 e.categoryId=rows[0].categoryId;if(rows[0].subcategory)e.subcategory=rows[0].subcategory;else delete e.subcategory;
 if(rows.length===1)delete e.allocations;else e.allocations=rows;
}
const allocationKey=a=>JSON.stringify([a.categoryId,a.subcategory||'']);
function validateSplitReturns(original,returns){
 const limits=new Map(),used=new Map();
 for(const a of transactionAllocations(original)){const k=allocationKey(a);limits.set(k,(limits.get(k)||0)+a.usdMinor)}
 for(const r of returns)for(const a of transactionAllocations(r)){
  const k=allocationKey(a);ensure(limits.has(k),'A linked return must use a category and subcategory from the original split.');
  const n=int((used.get(k)||0)+a.usdMinor,'Returned allocation');ensure(n<=limits.get(k),'A return exceeds the remaining amount in an original split allocation.');used.set(k,n);
 }
}
// One expense, actual tender debit, and actual change credit. The change rate
// is receiving-currency major units per one paying-currency major unit.
// Retain the legacy USD/LBP eight-decimal rate format exactly. Inverse and
// other pairs need extra precision because LBP can be the source currency.
function changePairRate(n,d,from,to){
  const digits=from==='USD'&&to==='LBP'?8:16,scale=10n**BigInt(digits);
  const ratio=(n*scale*2n+d)/(2n*d);
  ensure(ratio>0n,'The implied exchange rate is too small.');
  return String(ratio/scale)+(ratio%scale?'.'+String(ratio%scale).padStart(digits,'0').replace(/0+$/,''):'');
}
function changeRateRatio(rate){
  const value=String(rate??'').trim().replace(/,/g,'');
  ensure(/^\d{1,15}(?:\.\d{1,16})?$/.test(value)&&Number(value)>0,'Enter a positive exchange rate for the selected currency pair.');
  const [whole,frac='']=value.split('.');return [BigInt(whole+frac),10n**BigInt(frac.length)];
}
export function cashChangeDefaultRate(s,from,to,...accountIds){
  curr(from);curr(to);ensure(from!==to,'Choose a different currency for change.');
  try{
    const [fn,fd]=rateRatio(currencyRate(s,from,...accountIds),from);
    const [tn,td]=rateRatio(currencyRate(s,to,...accountIds),to);
    return changePairRate(tn*fd,td*fn,from,to);
  }catch{return '';}
}
export function cashChangeConvert(amount,from,to,rate){
  curr(from);curr(to);int(amount,'Change amount');
  const [n,d]=changeRateRatio(rate);
  return roundRatio(BigInt(amount)*BigInt(currencyScale(to))*n,BigInt(currencyScale(from))*d);
}
export function cashChangeDetails(expenseAmount,tenderedAmount,receivedAmount,from='USD',to='LBP'){
  curr(from);curr(to);ensure(from!==to,'Choose a different currency for change.');
  int(expenseAmount,'Expense amount');int(tenderedAmount,'Cash tendered');int(receivedAmount,'Change received');
  ensure(expenseAmount>0&&tenderedAmount>expenseAmount&&receivedAmount>0,'Cash tendered must exceed the expense, and change must be positive.');
  const difference=tenderedAmount-expenseAmount;
  const rate=changePairRate(BigInt(receivedAmount)*BigInt(currencyScale(from)),BigInt(difference)*BigInt(currencyScale(to)),from,to);
  const [n,d]=changeRateRatio(rate);
  ensure(roundRatio(BigInt(receivedAmount)*BigInt(currencyScale(from))*d,BigInt(currencyScale(to))*n)===difference,'The change and tendered cash cannot be reconciled at the supported exchange-rate precision.');
  return {tenderedAmount,receivedAmount,fx:rate};
}
// Split payments are native debits on a single expense, not separate expenses.
export function paymentValue(s,row,currency){
  const a=findAcc(s,row.accountId),amount=int(row.amount,'Payment amount');
  ensure(amount>0,'Each payment must be greater than zero.');
  return convertMoney(amount,a.currency,currency,row.fx);
}
function normalisePayments(s,e,existing){
  if(e.payments==null){delete e.payments;return null;}
  ensure(e.type==='expense'&&!e.cashChange&&!e.transferFeeOf,'Split payment is available for expenses; cash change is a separate payment method.');
  ensure(Array.isArray(e.payments)&&e.payments.length>=2&&e.payments.length<=100,'Choose at least two payment accounts.');
  const seen=new Set();
  const rows=e.payments.map(row=>{
    const a=findAcc(s,row.accountId);
    ensure(!seen.has(a.id),'Use each payment account only once.');seen.add(a.id);
    ensure((!a.archived&&a.active!==false)||existing.payments?.some(p=>p.accountId===a.id),'Choose an active payment account.');
    const amount=int(row.amount,'Payment amount');ensure(amount>0,'Each payment must be greater than zero.');
    const fx=a.currency===e.currency?1:normalizeFx(row.fx,[a.currency,e.currency]);
    const value=paymentValue(s,{accountId:a.id,amount,fx},e.currency);
    ensure(value>0,'Each payment must have a positive expense-currency value.');
    return {accountId:a.id,amount,fx,value};
  });
  ensure(rows[0].accountId===e.accountId,'The first payment must match the primary account.');
  ensure(sum(rows.map(p=>p.value))===e.amount,'Payment amounts must equal the total expense at the entered rates.');
  if(e.accountAmount!==undefined)ensure(e.accountAmount===rows[0].amount,'Primary account debit must equal its payment.');
  e.payments=rows;return rows[0].amount;
}
export function transactionUsesAccount(t,id){return t.accountId===id||t.toAccountId===id||t.cashChange?.accountId===id||!!t.payments?.some(p=>p.accountId===id);}
// Apportion each category across accounts without losing a cent or a pound.
// Native payment values reconcile to the billed total; USD uses its saved rate.
function apportion(total,weights){
  const denominator=BigInt(sum(weights));if(!denominator)return weights.map(()=>0);
  const rows=weights.map((w,i)=>{const n=BigInt(total)*BigInt(w);return {i,v:Number(n/denominator),r:n%denominator}});
  let left=total-sum(rows.map(r=>r.v));
  for(const row of [...rows].sort((a,b)=>a.r===b.r?a.i-b.i:a.r>b.r?-1:1)){if(!left--)break;row.v++;}
  return rows.map(r=>r.v);
}
export function accountCategoryAllocations(t){
  const cats=transactionAllocations(t);
  if(!t.payments?.length)return cats.map(a=>({...a,accountId:t.accountId}));
  const weights=t.payments.map(p=>p.value),remainingNative=cats.map(a=>a.amount),remainingUSD=cats.map(a=>a.usdMinor),usdShares=apportion(postedUSD(t),weights);
  return t.payments.flatMap((p,i)=>{
    const native=apportion(p.value,remainingNative),usd=apportion(usdShares[i],remainingUSD);
    return cats.map((a,j)=>{remainingNative[j]-=native[j];remainingUSD[j]-=usd[j];return {...a,amount:native[j],usdMinor:usd[j],accountId:p.accountId};}).filter(a=>a.amount||a.usdMinor);
  });
}
// Receipts remain in the local ledger and its backup. Conservative limits reserve
// space for the financial records and the app's recovery snapshots.
export const MAX_RECEIPT_BYTES=512*1024;
export const MAX_RECEIPT_TOTAL_BYTES=1024*1024;
export const MAX_RECEIPTS_PER_TRANSACTION=3;
const receiptTypes=['image/jpeg','image/png','image/webp','application/pdf'];
export function detectReceiptType(bytes){
  if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'image/jpeg';
  if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return 'image/png';
  if([82,73,70,70].every((v,i)=>bytes[i]===v)&&[87,69,66,80].every((v,i)=>bytes[i+8]===v))return 'image/webp';
  if([37,80,68,70,45].every((v,i)=>bytes[i]===v))return 'application/pdf';
  return null;
}
function receiptLength(data){return data.length/4*3-(data.endsWith('==')?2:data.endsWith('=')?1:0);}
export function validateReceiptAttachment(r){
  ensure(r&&typeof r==='object'&&!Array.isArray(r),'Invalid receipt.');
  ensure(typeof r.name==='string'&&r.name.trim()===r.name&&r.name.length>0&&r.name.length<=160&&!/[\x00-\x1f\x7f/\\]/.test(r.name),'Invalid receipt file name.');
  ensure(receiptTypes.includes(r.type),'Attach a JPEG, PNG, WebP image or PDF.');
  ensure(typeof r.data==='string'&&r.data.length>0&&r.data.length<=Math.ceil(MAX_RECEIPT_BYTES/3)*4&&r.data.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(r.data),'Receipt is invalid or too large (512 KB maximum).');
  const bytes=receiptLength(r.data);
  ensure(bytes>0&&bytes<=MAX_RECEIPT_BYTES,'Receipt is too large (512 KB maximum).');
  ensure(Number.isSafeInteger(r.size)&&r.size===bytes,'Receipt size does not match its contents.');
  let prefix;try{prefix=Uint8Array.from(atob(r.data.slice(0,16)),c=>c.charCodeAt(0));}catch{fail('Invalid receipt contents.');}
  ensure(detectReceiptType(prefix)===r.type,'Receipt contents do not match its file type.');
  return {name:r.name,type:r.type,size:r.size,data:r.data};
}
function normaliseReceipts(e){
  if(e.receipts==null){delete e.receipts;return;}
  ensure(Array.isArray(e.receipts)&&e.receipts.length<=MAX_RECEIPTS_PER_TRANSACTION,'Attach up to 3 receipts per transaction.');
  if(!e.receipts.length){delete e.receipts;return;}
  e.receipts=e.receipts.map(validateReceiptAttachment);
}
export function checkReceiptBudget(s,receipts=[],replacingId=null){
  ensure(Array.isArray(receipts)&&receipts.length<=MAX_RECEIPTS_PER_TRANSACTION,'Attach up to 3 receipts per transaction.');
  let total=receipts.reduce((n,r)=>n+validateReceiptAttachment(r).size,0);
  for(const t of s.transactions){if(t.id===replacingId)continue;for(const r of t.receipts||[])total+=r.size;}
  ensure(total<=MAX_RECEIPT_TOTAL_BYTES,'Receipt storage is full (1 MB total). Keep a backup, then remove an old attachment or use a smaller receipt.');
  return total;
}
function normaliseEntry(s,input,existing={}){
  const e={...existing,...input};
  ensure(TYPES.includes(e.type),'Invalid transaction type.');
  if(e.fixed!==undefined)ensure(typeof e.fixed==='boolean','Invalid known bill flag.');
  if(e.type!=='expense'||!e.fixed)delete e.fixed;
  dateObj(e.date);ensure(e.date<=stateDate(s),'Future dates are for scheduled bills, not posted transactions.');
  e.id=e.id||uid();nonempty(e.id,'Transaction ID');
  const account=findAcc(s,e.accountId);e.currency=curr(e.currency??account.currency);
  int(e.amount);ensure(e.amount>0,'Amount must be greater than zero.');
  const targetCurrency=e.type==='transfer'?findAcc(s,e.toAccountId).currency:null;
  const rateCodes=[e.currency,...(!e.payments?[account.currency]:[]),targetCurrency];
  requireFx(e.fx,rateCodes);
  if(e.fx!==undefined&&e.fx!=='')validateFxData(e.fx);
  e.usdMinor=usdValue(e.amount,e.currency,e.fx);
  // A reimbursement is a linked credit, not earned income. Keep the existing
  // refund posting primitive so every account and report uses the same ledger.
  if(e.reimbursement!==undefined)ensure(typeof e.reimbursement==='boolean','Invalid reimbursement flag.');
  if(e.reimbursement)ensure(e.type==='refund'&&e.refundOf,'Reimbursement must be linked to an expense.');
  else delete e.reimbursement;
  if(e.reimbursementExpectedUSD!==undefined){
    int(e.reimbursementExpectedUSD,'Expected reimbursement');
    ensure(e.type==='expense'&&e.reimbursementExpectedUSD<=e.usdMinor,'Expected reimbursement cannot exceed the expense (USD equivalent).');
    if(e.reimbursementExpectedUSD===0)delete e.reimbursementExpectedUSD;
  }
  if(e.tipAmount!==undefined&&e.tipAmount!==null){
    int(e.tipAmount,'Included tip');ensure(e.type==='expense'&&e.tipAmount<=e.amount,'The included tip cannot exceed the expense.');
    if(!e.tipAmount)delete e.tipAmount;
  }else delete e.tipAmount;
  // Optional actual debit preserves bank/cash amount in the account currency.
  const paymentAmount=normalisePayments(s,e,existing);
  const converted=paymentAmount??convertMoney(e.amount,e.currency,account.currency,e.fx);
  let accountAmount=paymentAmount??e.accountAmount??converted;
  if(e.cashChange!==undefined&&e.cashChange!==null){
    ensure(e.type==='expense'&&e.currency===account.currency,'Enter the expense in the paying account currency to record change received.');
    ensure(typeof e.cashChange==='object'&&!Array.isArray(e.cashChange),'Invalid cash change details.');
    const target=findAcc(s,e.cashChange.accountId);ensure(target.currency!==account.currency&&target.id!==account.id,'Choose a receiving account in a different currency.');
    if(e.cashChange.receivingCurrency!==undefined)ensure(e.cashChange.receivingCurrency===target.currency,'Change receiving currency must match the account.');
    const oldTarget=existing.cashChange?.accountId;
    ensure((!target.archived&&target.active!==false)||target.id===oldTarget,'Choose an active account for change received.');
    const detail=cashChangeDetails(e.amount,e.cashChange.tenderedAmount,e.cashChange.receivedAmount,account.currency,target.currency);
    if(e.accountAmount!==undefined)ensure(e.accountAmount===detail.tenderedAmount,'Cash debit must equal the tendered amount.');
    e.cashChange={accountId:target.id,...(account.currency==='USD'&&target.currency==='LBP'?{}:{receivingCurrency:target.currency}),...detail};accountAmount=detail.tenderedAmount;
  }else {delete e.cashChange;if(!e.payments&&account.currency===e.currency)ensure(accountAmount===e.amount,'Same-currency account amount must equal transaction amount.');}
  int(accountAmount,'Account amount');ensure(accountAmount>0,'Account amount must be greater than zero.');
  e.accountAmount=accountAmount;
  normaliseAllocations(s,e);
  if(e.type==='transfer'){
    const target=findAcc(s,e.toAccountId);ensure(target.id!==account.id,'Choose a different destination account.');
    const expected=convertMoney(accountAmount,account.currency,target.currency,e.fx);
    e.toAmount=e.toAmount??expected;int(e.toAmount,'Destination amount');ensure(e.toAmount>0,'Destination amount must be greater than zero.');
    if(account.currency===target.currency)ensure(e.toAmount===accountAmount,'Same-currency transfers must balance.');
    e.savingsContribution=Boolean(e.savingsContribution);
    if(e.carryoverSavings!==undefined)ensure(typeof e.carryoverSavings==='boolean','Invalid carryover savings flag.');
    if(e.carryoverSavings){ensure(!['savings','reserve'].includes(account.kind)&&['savings','reserve'].includes(findAcc(s,e.toAccountId).kind),'Carryover must be moved from a spendable account to savings.');e.carryoverSavings=true;e.savingsContribution=false;}else delete e.carryoverSavings;delete e.categoryId;delete e.subcategory;delete e.refundOf;
  }else{
    delete e.toAccountId;delete e.toAmount;delete e.savingsContribution;delete e.carryoverSavings;
    if(e.type==='expense'||e.type==='refund'){
      const cat=findCat(s,e.categoryId);if(e.subcategory)ensure(cat.subcategories.includes(e.subcategory),'Invalid subcategory.'); else delete e.subcategory;
      if(e.type==='refund' && e.refundOf){
        const original=s.transactions.find(t=>t.id===e.refundOf);ensure(original?.type==='expense','Refund must refer to an expense.');
        ensure(e.date>=original.date,'Refund cannot predate the expense.');
        const previous=s.transactions.filter(t=>t.id!==e.id&&t.type==='refund'&&t.refundOf===original.id);
        const refunded=sum(previous.map(postedUSD));
        ensure(refunded+e.usdMinor<=postedUSD(original),'Refund exceeds the original expense.');
        if(original.allocations?.length)validateSplitReturns(original,[...previous,e]);
        else{
          ensure(!e.allocations?.length&&original.categoryId===e.categoryId,'Refund category must match the original expense.');
          if(e.reimbursement)ensure((original.subcategory||'')===(e.subcategory||''),'Reimbursement subcategory must match the original expense.');
        }
      }
    }else{delete e.categoryId;delete e.subcategory;delete e.refundOf;}
  }
  if(e.transferFeeOf){
    const transfer=s.transactions.find(t=>t.id===e.transferFeeOf);
    ensure(e.type==='expense'&&transfer?.type==='transfer'&&e.accountId===transfer.accountId&&e.currency===findAcc(s,transfer.accountId).currency&&e.date===transfer.date,'Transfer fee must match its linked transfer account, currency and date.');
    ensure(!e.occurrenceId&&!e.allocations&&!e.cashChange&&!e.tipAmount&&!e.reimbursementExpectedUSD&&!e.refundOf&&!e.reimbursement,'Linked transfer fee cannot contain another linked operation.');
  }else delete e.transferFeeOf;
  if(e.type==='adjustment')ensure(['increase','decrease'].includes(e.direction),'Choose adjustment direction.');else delete e.direction;
  if(e.occurrenceId)ensure(e.type==='expense','Only expenses can settle a bill occurrence.');else {delete e.occurrence;delete e.autoRecorded;delete e.nextVariableEstimate;}
  if(e.autoRecorded!==undefined)ensure(e.autoRecorded===true&&e.occurrenceId,'Invalid automatic recording marker.');
  normaliseIncomeClassification(s,e,existing);
  normaliseReceipts(e);
  const tags=normaliseTags(e.tags,s.tags||[]);if(tags.length)e.tags=tags;else delete e.tags;
  e.payee=text(e.payee);e.note=text(e.note);
  e.createdAt=existing.createdAt??e.createdAt??new Date().toISOString();
  e.updatedAt=new Date().toISOString();
  return e;
}
const occurrenceId=(billId,d)=>billId+'@'+d;
// Custom intervals use civil calendar arithmetic rather than elapsed local time.
const intervalLimits={days:366,weeks:52,months:120,years:10};
function cadenceOf(b){
  const frequency=b.frequency??'monthly';
  if(frequency==='custom'){
    const {count,unit}=b.interval??{};
    ensure(Object.hasOwn(intervalLimits,unit)&&Number.isInteger(count)&&count>=1&&count<=intervalLimits[unit],'Choose a valid interval: 1–366 days, 1–52 weeks, 1–120 months or 1–10 years.');
    return {count,unit};
  }
  const unit={weekly:'weeks',monthly:'months',yearly:'years'}[frequency];
  ensure(typeof unit==='string','Invalid recurrence frequency.');
  return {count:1,unit};
}
export function recurrenceFrequencyLabel(b){
  if(b.frequency!=='custom')return ({weekly:'Weekly',yearly:'Yearly',monthly:'Monthly'})[b.frequency??'monthly']||'Monthly';
  const {count,unit}=cadenceOf(b);return 'Every '+count+' '+(count===1?unit.slice(0,-1):unit);
}
const sameCadence=(a,b)=>{const x=cadenceOf(a),y=cadenceOf(b);return x.count===y.count&&x.unit===y.unit;};
function cadenceDate(b,index,anchor=b.start){
  const {count,unit}=cadenceOf(b),span=count*index;
  const date=unit==='days'||unit==='weeks'?shiftDate(anchor,span*(unit==='weeks'?7:1)):monthOffset(anchor,span*(unit==='years'?12:1),b.day??dateObj(b.start).getUTCDate());
  return /^\d{4}-/.test(date)?date:'9999-12-32';
}
function firstCadenceIndex(b,begin){
  const {count,unit}=cadenceOf(b),first=dateObj(b.start),last=dateObj(begin);
  let index;
  if(unit==='days'||unit==='weeks')index=Math.max(0,Math.ceil(days(b.start,begin)/(count*(unit==='weeks'?7:1))));
  else {
    const months=(last.getUTCFullYear()-first.getUTCFullYear())*12+last.getUTCMonth()-first.getUTCMonth();
    index=Math.max(0,Math.floor(months/(count*(unit==='years'?12:1))));
  }
  while(cadenceDate(b,index)<begin)index++;
  return index;
}
function installmentSchedule(b){
  const p=b.installmentPlan; if(!p)return [];
  if(b.installmentDates)return b.installmentDates.map(x=>({...x})).sort((a,b)=>a.date.localeCompare(b.date));
  const dates=[b.start];
  for(let i=1;i<=p.remainingCount;i++){const d=cadenceDate(b,i);dateObj(d);dates.push(d);}
  const amounts=[p.firstAmount,...Array.from({length:p.remainingCount},(_,i)=>i===p.remainingCount-1?p.finalAmount:p.regularAmount)];
  return dates.map((date,i)=>({date,amount:amounts[i]}));
}
function billDates(b,start,end){
  if(b.kind==='installment')return installmentSchedule(b).filter(x=>inRange(x.date,start,end)&&(!b.end||x.date<=b.end)&&(!b.effectiveStart||x.date>=b.effectiveStart)).map(x=>x.date);
  const first=b.start||start, last=b.end&&b.end<end?b.end:end;
  if(b.effectiveStart&&b.effectiveStart>start)start=b.effectiveStart;
  if(last<start || last<first)return [];
  const begin=start>first?start:first, result=[];
  for(let i=firstCadenceIndex({...b,start:first},begin),d=cadenceDate({...b,start:first},i);d<=last;i++,d=cadenceDate({...b,start:first},i))result.push(d);
  return result;
}
// Variable amounts are estimates only; history of actual linked payments is authoritative.
export function variableBillEstimate(s,b,asOf=stateDate(s),before='9999-12-31'){
 if(b.amountType!=='variable'||b.estimateMethod==='manual')return {amount:b.amount,count:0};
 const rows=s.transactions.filter(t=>t.type==='expense'&&t.occurrence?.billId===b.id&&t.occurrence.dueDate<before&&t.date<=asOf&&t.currency===b.currency&&t.amount>0).sort((a,b)=>b.occurrence.dueDate.localeCompare(a.occurrence.dueDate)||b.date.localeCompare(a.date)).slice(0,3);
 if(!rows.length)return {amount:b.amount,count:0};
 const divisor=BigInt(rows.length),total=rows.reduce((n,t)=>n+BigInt(t.amount),0n);
 return {amount:Number((total+divisor/2n)/divisor),count:rows.length};
}
function confirmedVariableEstimate(s,o,asOf){
 if(o.amountType!=='variable')return o;
 const prior=s.transactions.filter(t=>t.type==='expense'&&t.occurrence?.billId===o.billId&&t.occurrence.dueDate<o.dueDate&&t.date<=asOf&&t.nextVariableEstimate?.dueDate===o.dueDate&&t.nextVariableEstimate.currency===o.currency)
  .sort((a,b)=>b.occurrence.dueDate.localeCompare(a.occurrence.dueDate)||b.date.localeCompare(a.date)||(b.updatedAt||'').localeCompare(a.updatedAt||''))[0];
 const base=o.estimateBaseAmount??o.amount;
 if(!prior){if(o.estimateConfirmed&&o.estimateBaseAmount!==undefined){const plain={...o,amount:base,usdMinor:usdValue(base,o.currency,o.fx)};delete plain.estimateConfirmed;delete plain.estimateBaseAmount;return plain;}return o;}
 const amount=prior.nextVariableEstimate.amount;
 return {...o,amount,usdMinor:usdValue(amount,o.currency,o.fx),estimateConfirmed:true,estimateBaseAmount:base};
}
function occurrenceFromBill(s,b,d,asOf=stateDate(s)){
  const amount=b.kind==='installment'?installmentSchedule(b).find(x=>x.date===d)?.amount:b.amountType==='variable'?variableBillEstimate(s,b,asOf,d).amount:b.amount;
  const customWindow=b.frequency==='custom'&&['days','weeks'].includes(b.interval?.unit)?Math.min(7,Math.floor(b.interval.count*(b.interval.unit==='weeks'?7:1)/2)):undefined;
  return confirmedVariableEstimate(s,{...(customWindow===undefined?{}:{matchWindow:customWindow}),id:occurrenceId(b.id,d),billId:b.id,name:b.name,dueDate:d,amount,currency:b.currency,fx:b.fx,usdMinor:usdValue(amount,b.currency,b.fx),accountId:b.accountId,categoryId:b.categoryId,subcategory:b.subcategory,payee:b.payee||b.name,mode:b.mode??'manual',...(b.kind?{kind:b.kind}:{}),...(b.amountType==='variable'?{amountType:'variable',estimateMethod:b.estimateMethod||'average'}:{}),...(b.autoRecordFrom?{autoRecordFrom:b.autoRecordFrom}:{})},asOf);
}
function occurrenceRaw(s,id){
  const linked=s.transactions.find(t=>t.occurrenceId===id);
  if(linked?.occurrence)return copy(linked.occurrence);
  const snapshot=s.occurrenceSnapshots?.[id];if(snapshot)return confirmedVariableEstimate(s,copy(snapshot),stateDate(s));
  const i=id.lastIndexOf('@');ensure(i>0,'Invalid bill occurrence.');
  const bill=s.bills.find(b=>b.id===id.slice(0,i));ensure(bill,'Bill not found.');
  const date=id.slice(i+1);dateObj(date);ensure(billDates(bill,date,date).includes(date),'Bill is not scheduled for this date.');
  return occurrenceFromBill(s,bill,date);
}
function occurrenceStatus(s,o,asOf){
  const tx=s.transactions.find(t=>t.occurrenceId===o.id&&t.date<=asOf);
  if(tx)return {...o,status:'paid',transactionId:tx.id,paidDate:tx.date,paidAmount:tx.amount,paidCurrency:tx.currency,...(tx.autoRecorded?{autoRecorded:true}:{})};
  const explicit=Object.hasOwn(s.billStatuses,o.id)?s.billStatuses[o.id]:undefined;
  if(explicit)return {...o,status:explicit};
  return {...o,status:o.mode==='auto'&&o.dueDate<=asOf?'pending':o.dueDate<asOf?'overdue':'upcoming'};
}
export function occurrences(s,start,end,asOf=stateDate(s)){
  dateObj(start);dateObj(end);dateObj(asOf);ensure(start<=end,'Invalid date range.');
  const map=new Map();
  for(const bill of s.bills){
    if(bill.active===false&&!bill.end)continue;
    for(const d of billDates(bill,start,end)){const o=occurrenceFromBill(s,bill,d,asOf);map.set(o.id,o);}
  }
  for(const o of Object.values(s.occurrenceSnapshots??{}))if(inRange(o.dueDate,start,end))map.set(o.id,confirmedVariableEstimate(s,copy(o),asOf));
  for(const t of s.transactions)if(t.occurrence&&inRange(t.occurrence.dueDate,start,end))map.set(t.occurrenceId,copy(t.occurrence));
  return [...map.values()].sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.name.localeCompare(b.name)).map(o=>occurrenceStatus(s,o,asOf));
}
// A confirmed amount belongs to the next date only, attached to the payment that prompted it.
export function nextVariableSchedule(s,b,start=stateDate(s),asOf=stateDate(s)){
 if(!b||b.active===false||b.amountType!=='variable'||b.kind==='installment')return null;
 dateObj(start);dateObj(asOf);
 const unpaid=id=>!s.transactions.some(t=>t.occurrenceId===id)&&s.billStatuses[id]!=='skipped';
 const snapshots=Object.values(s.occurrenceSnapshots??{}).filter(o=>o.billId===b.id&&o.amountType==='variable'&&o.dueDate>=start&&unpaid(o.id)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
 const begin=[start,b.start,b.effectiveStart||b.start].sort().at(-1);
 let candidate=null;
 for(let i=firstCadenceIndex(b,begin),d=cadenceDate(b,i);d<='9999-12-31'&&(!b.end||d<=b.end);i++,d=cadenceDate(b,i)){
  if(unpaid(occurrenceId(b.id,d))){candidate=d;break;}
 }
 const earlier=snapshots[0];
 if(earlier&&(!candidate||earlier.dueDate<candidate))return confirmedVariableEstimate(s,copy(earlier),asOf);
 if(!candidate)return null;
 const snapshot=s.occurrenceSnapshots?.[occurrenceId(b.id,candidate)];
 const o=snapshot?confirmedVariableEstimate(s,copy(snapshot),asOf):occurrenceFromBill(s,b,candidate,asOf);
 return o.amountType==='variable'?o:null;
}
export function nextVariableBillEstimate(s,transactionId,asOf=stateDate(s)){
 const t=s.transactions.find(x=>x.id===transactionId);
 if(t?.type!=='expense'||t.occurrence?.amountType!=='variable')return null;
 const b=s.bills.find(x=>x.id===t.occurrence.billId),o=nextVariableSchedule(s,b,shiftDate(t.occurrence.dueDate,1),asOf);
 if(!o)return null;
 const count=b.estimateMethod==='manual'?0:variableBillEstimate(s,b,asOf,o.dueDate).count;
 return {...o,count,method:o.estimateConfirmed?'confirmed':b.estimateMethod==='manual'?'manual':count?'average':'initial'};
}
export function confirmNextVariableEstimate(s,transactionId,dueDate,amount){
 int(amount,'Next estimate');ensure(amount>0,'Enter a next estimate greater than zero.');
 const proposal=nextVariableBillEstimate(s,transactionId);
 ensure(proposal&&proposal.dueDate===dueDate,'The next bill has changed. Reopen and review it.');
 const tx=s.transactions.find(t=>t.id===transactionId);
 tx.nextVariableEstimate={dueDate,amount,currency:proposal.currency};
 return tx.nextVariableEstimate;
}
// Preserve written payee labels, but use one consistent case-insensitive comparison key.
export const payeeKey = value => text(value).normalize('NFC').toLowerCase();
// A duplicate is an advisory match only. Never suppress a legitimate repeated payment.
export function possibleDuplicateTransactions(s,candidate){
  if(!candidate||!['expense','income','transfer','refund'].includes(candidate.type))return [];
  const accounts=t=>JSON.stringify((t.payments?.length?t.payments.map(p=>[p.accountId,p.amount]):[[t.accountId]]).map(r=>JSON.stringify(r)).sort());
  // Compare complete category allocations, independent of their display order.
  const categories=t=>{
    if(t.type==='income')return JSON.stringify([t.incomeCategoryId||'',t.incomeSubcategory||'']);
    if(!['expense','refund'].includes(t.type))return '';
    const rows=t.allocations?.length?t.allocations:[t];
    const totals=new Map();
    for(const a of rows){const key=JSON.stringify([a.categoryId||'',a.subcategory||'']);totals.set(key,(totals.get(key)||0)+a.amount);}
    return JSON.stringify([...totals].sort(([a],[b])=>a.localeCompare(b)));
  };
  const source=accounts(candidate),category=categories(candidate),payee=payeeKey(candidate.payee);
  return s.transactions.filter(t=>t.id!==candidate.id&&!t.transferFeeOf&&t.type===candidate.type&&t.date===candidate.date&&t.amount===candidate.amount&&t.currency===candidate.currency&&accounts(t)===source&&categories(t)===category&&payeeKey(t.payee)===payee&&
    (t.type!=='transfer'||t.toAccountId===candidate.toAccountId)&&(t.type!=='refund'||(t.refundOf||'')===(candidate.refundOf||'')));
}

// Only compare like-for-like purchases, not refunds or whole multi-category bills.
export function lastPaidExpense(s,{payee,categoryId,subcategory='',date=stateDate(s),excludeId}={}){
  const key=payeeKey(payee);if(!key||!categoryId)return null;
  return s.transactions.filter(t=>t.type==='expense'&&!t.transferFeeOf&&!t.allocations?.length&&t.id!==excludeId&&t.date<=date&&t.categoryId===categoryId&&(t.subcategory||'')===subcategory&&payeeKey(t.payee)===key)
    .sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||'').localeCompare(a.createdAt||''))[0]||null;
}

export function uniquePayees(names){const seen=new Set(), result=[];for(const value of names){const label=text(value),key=payeeKey(label);if(key&&!seen.has(key)){seen.add(key);result.push(label);}}return result;}
function addPayee(s,entry){if(entry.payee&&!s.payees.some(p=>payeeKey(p)===payeeKey(entry.payee)))s.payees.push(entry.payee);}
export function addTransaction(s,input){return addTransactionInternal(s,input);}
function addTransactionInternal(s,input,guard=true){
  const e=normaliseEntry(s,input);
  ensure(!s.transactions.some(t=>t.id===e.id),'Transaction ID already exists.');
  if(e.receipts?.length)checkReceiptBudget(s,e.receipts);
  if(e.transferFeeOf)ensure(!s.transactions.some(t=>t.transferFeeOf===e.transferFeeOf),'This transfer already has a linked fee.');
  if(e.occurrenceId){
    const previous=s.transactions.find(t=>t.occurrenceId===e.occurrenceId);if(previous)return previous;
    e.occurrence=occurrenceRaw(s,e.occurrenceId);
    ensure(s.billStatuses[e.occurrenceId]!=='skipped','Restore the skipped occurrence before recording payment.');
  }
  if(guard)guardClosedTransactionChange(s,()=>[...s.transactions,e]);
  if(e.occurrenceId)delete s.billStatuses[e.occurrenceId];
  s.transactions.push(e);addPayee(s,e);registerTags(s,e.tags);return e;
}
export function updateTransaction(s,id,input){return updateTransactionInternal(s,id,input);}
function updateTransactionInternal(s,id,input,guard=true){
  const idx=s.transactions.findIndex(t=>t.id===id);ensure(idx!==-1,'Transaction not found.');const old=s.transactions[idx];
  ensure(!old.transferFeeOf&&!s.transactions.some(t=>t.transferFeeOf===id),'Edit a transfer and its linked fee together.');
  ensure(input.occurrenceId===undefined||input.occurrenceId===old.occurrenceId,'Cannot move a linked bill payment to another occurrence.');
  const combined={...input,id,occurrenceId:old.occurrenceId,occurrence:old.occurrence};
  // Recompute saved original-account amount whenever transaction amount/currency/rate changes.
  if((input.amount!==undefined||input.currency!==undefined||input.fx!==undefined||input.accountId!==undefined||input.payments!==undefined)&&input.accountAmount===undefined)combined.accountAmount=undefined;
  if((input.amount!==undefined||input.currency!==undefined||input.fx!==undefined||input.accountId!==undefined||input.toAccountId!==undefined)&&input.toAmount===undefined)combined.toAmount=undefined;
  const e=normaliseEntry(s,combined,old);
  if(e.receipts?.length)checkReceiptBudget(s,e.receipts,id);
  if(guard)guardClosedTransactionChange(s,()=>s.transactions.map((t,i)=>i===idx?e:t));
  const refunds=s.transactions.filter(t=>t.refundOf===id);
  if(refunds.length){
    ensure(e.type==='expense'&&refunds.every(r=>r.date>=e.date),'This expense has linked returns. Review the linked records first.');
    ensure(sum(refunds.map(postedUSD))<=e.usdMinor,'Amount cannot be below linked refunds and reimbursements.');
    if(old.allocations?.length||e.allocations?.length){ensure(e.allocations?.length||!refunds.some(r=>r.allocations?.length),'Keep the original split while it has linked split returns.');validateSplitReturns(e,refunds);}
    else{
      // A single-category linked return follows its original expense, whether
      // it was a merchant refund or insurance reimbursement. Never change the
      // return's actual date, native amount, account, currency or payer.
      for(const r of refunds){
        r.categoryId=e.categoryId;if(e.subcategory)r.subcategory=e.subcategory;else delete r.subcategory;
      }
    }
  }
  s.transactions[idx]=e;addPayee(s,e);registerTags(s,e.tags);return e;
}
// A transfer and its actual fee are posted in a single state change. The fee
// remains an ordinary category expense for budgets and reports.
export function saveTransferWithFee(s,input,fee=null,existingId=null){
  ensure(input.type==='transfer','Choose a transfer.');
  const work=copy(s),oldFee=existingId?work.transactions.find(t=>t.transferFeeOf===existingId):null;
  if(oldFee){ensure(!work.transactions.some(t=>t.refundOf===oldFee.id),'Resolve refunds linked to this fee before editing the transfer.');work.transactions=work.transactions.filter(t=>t.id!==oldFee.id);}
  const transfer=existingId?updateTransactionInternal(work,existingId,input,false):addTransactionInternal(work,input,false);
  if(fee){
    const source=findAcc(work,transfer.accountId);
    ensure(fee.amount>0,'Enter a positive transfer fee.');
    const postedFee=addTransactionInternal(work,{id:oldFee?.id||uid(),createdAt:oldFee?.createdAt,type:'expense',date:transfer.date,accountId:transfer.accountId,currency:source.currency,amount:fee.amount,fx:source.currency==='USD'?1:fxRate(transfer.fx,source.currency),categoryId:fee.categoryId,subcategory:fee.subcategory||'',payee:fee.payee||source.name,note:'Transfer fee',transferFeeOf:transfer.id},false);
    const index=work.transactions.findIndex(t=>t.id===transfer.id);work.transactions.pop();work.transactions.splice(index+1,0,postedFee);
  }
  validateState(work);assertAccountChangesAllowed(s,work);Object.assign(s,work);return transfer;
}
export function deleteTransaction(s,id){
  const idx=s.transactions.findIndex(t=>t.id===id);ensure(idx!==-1,'Transaction not found.');
  ensure(!s.transactions[idx].transferFeeOf,'Edit the linked transfer to remove its fee.');
  const feeIds=s.transactions.filter(t=>t.transferFeeOf===id).map(t=>t.id);
  ensure(!s.transactions.some(t=>t.refundOf===id||feeIds.includes(t.refundOf)),'Delete or unlink associated refunds and reimbursements first.');
  guardClosedTransactionChange(s,()=>s.transactions.filter(t=>t.id!==id&&!feeIds.includes(t.id)));
  const [removed]=s.transactions.splice(idx,1);
  if(feeIds.length)s.transactions=s.transactions.filter(t=>!feeIds.includes(t.id));
  if(removed.occurrence){s.occurrenceSnapshots??={};s.occurrenceSnapshots[removed.occurrenceId]=copy(removed.occurrence);if(removed.occurrence.autoRecordFrom)s.billStatuses[removed.occurrenceId]='failed';}
  return removed;
}
// Explicit reconciliation is deliberately separate from recording a new debit.
function eligibleExpense(t,asOf){return t.type==='expense'&&!t.occurrenceId&&!t.transferFeeOf&&t.date<=asOf;}
function occurrenceCategoryMatches(t,o){return transactionAllocations(t).some(a=>a.categoryId===o.categoryId&&(a.subcategory||'')===(o.subcategory||''));}
function payingAccountMatches(t,o){return t.accountId===o.accountId||!!t.payments?.some(p=>p.accountId===o.accountId);}
function closeMatch(t,o){return (payingAccountMatches(t,o)||occurrenceCategoryMatches(t,o))&&t.currency===o.currency&&(o.amountType==='variable'||t.amount===o.amount)&&payeeKey(t.payee)===payeeKey(o.payee)&&Math.abs(days(t.date,o.dueDate))<=(o.matchWindow??7);}
// A likely manually paid bill may have a different account, amount, or currency.
// Pause automatic recording for review instead of duplicating the actual payment.
function possibleAutoMatch(t,o){return occurrenceCategoryMatches(t,o)&&payeeKey(t.payee)===payeeKey(o.payee)&&Math.abs(days(t.date,o.dueDate))<=(o.matchWindow??7);}
export function existingBillExpenses(s,id,asOf=stateDate(s)){
  const o=occurrenceRaw(s,id);
  if(s.billStatuses[id]==='skipped'||s.transactions.some(t=>t.occurrenceId===id))return [];
  return s.transactions.filter(t=>eligibleExpense(t,asOf)).map(t=>({...t,likelyMatch:closeMatch(t,o)}))
    .sort((a,b)=>Number(b.likelyMatch)-Number(a.likelyMatch)||Math.abs(days(a.date,o.dueDate))-Math.abs(days(b.date,o.dueDate))||b.date.localeCompare(a.date));
}
export function matchingBillOccurrences(s,t,asOf=stateDate(s)){
  if(!eligibleExpense(t,asOf))return [];
  return occurrences(s,shiftDate(t.date,-7),shiftDate(t.date,7),asOf)
    .filter(o=>!['paid','skipped'].includes(o.status)&&!s.transactions.some(x=>x.occurrenceId===o.id)&&closeMatch(t,o));
}
export function linkExistingExpense(s,id,txId){
  const o=occurrenceRaw(s,id);
  ensure(s.billStatuses[id]!=='skipped','Restore the skipped occurrence first.');
  ensure(!s.transactions.some(t=>t.occurrenceId===id),'This bill already has a linked payment.');
  const t=s.transactions.find(t=>t.id===txId);
  ensure(t&&eligibleExpense(t,stateDate(s)),'Choose an existing, unlinked, posted expense.');
  // Do not modify the real account movement, category, price or historical payee.
  t.occurrenceId=id;t.occurrence=o;t.updatedAt=new Date().toISOString();
  delete s.billStatuses[id];return t;
}
export function unlinkBillExpense(s,txId){
  const t=s.transactions.find(t=>t.id===txId);ensure(t?.occurrenceId,'No linked bill payment.');
  const id=t.occurrenceId,o=occurrenceRaw(s,id);
  s.occurrenceSnapshots??={};s.occurrenceSnapshots[id]=o;
  if(o.autoRecordFrom)s.billStatuses[id]='failed';delete t.occurrenceId;delete t.occurrence;delete t.autoRecorded;delete t.nextVariableEstimate;t.updatedAt=new Date().toISOString();
  return t;
}
export function payOccurrence(s,id,input={}){
  const existing=s.transactions.find(t=>t.occurrenceId===id);if(existing)return existing;
  const o=occurrenceRaw(s,id);ensure(s.billStatuses[id]!=='skipped','Restore the skipped occurrence first.');
  return addTransaction(s,{type:'expense',date:stateDate(s),amount:o.amount,currency:o.currency,fx:o.fx,accountId:o.accountId,categoryId:o.categoryId,subcategory:o.subcategory,payee:o.payee, ...input, occurrenceId:id,type:'expense'});
}
export function setOccurrenceStatus(s,id,status){
  const o=occurrenceRaw(s,id);ensure(!s.transactions.some(t=>t.occurrenceId===id),'Remove the linked payment before changing bill status.');
  ensure([null,'','upcoming','pending','skipped','failed'].includes(status),'Invalid bill status.');
  s.occurrenceSnapshots??={};s.occurrenceSnapshots[id]=o;
  if(status==='skipped'||status==='failed')s.billStatuses[id]=status;
  else delete s.billStatuses[id];
  return occurrenceStatus(s,o,stateDate(s));
}
export function accountBalances(s,date=stateDate(s)){
  dateObj(date);const b=new Map(s.accounts.map(a=>[a.id,int(a.opening??0,'Opening balance',true)]));
  const move=(id,n)=>b.set(id,int((b.get(id)??0)+n,'Account balance',true));
  for(const t of s.transactions.filter(t=>t.date<=date)){
    const account=findAcc(s,t.accountId),a=t.accountAmount??convertMoney(t.amount,t.currency,account.currency,t.fx);
    if(t.type==='transfer'){move(t.accountId,-a);move(t.toAccountId,t.toAmount);}
    else if(t.type==='income'||t.type==='refund'||(t.type==='adjustment'&&t.direction==='increase'))move(t.accountId,a);
    else if(t.payments){for(const p of t.payments)move(p.accountId,-p.amount);}
    else {move(t.accountId,-a);if(t.cashChange)move(t.cashChange.accountId,t.cashChange.receivedAmount);}
  }
  return s.accounts.map(a=>({...a,balance:b.get(a.id)}));
}
// Account history is in the account's own currency, including transfers and corrections.
export function accountLedger(s,accountId,asOf=stateDate(s)){
  const account=findAcc(s,accountId);dateObj(asOf);
  let balance=int(account.opening??0,'Opening balance',true);
  // Recorded date first and stable ledger insertion order for same-day entries.
  return s.transactions.map((t,index)=>({t,index})).filter(({t})=>t.date<=asOf&&transactionUsesAccount(t,accountId)).sort((a,b)=>a.t.date.localeCompare(b.t.date)||a.index-b.index).map(({t})=>{
    const incoming=t.toAccountId===accountId||t.cashChange?.accountId===accountId||t.type==='income'||t.type==='refund'||(t.type==='adjustment'&&t.direction==='increase');
    const amount=t.payments?.find(p=>p.accountId===accountId)?.amount??(t.cashChange?.accountId===accountId?t.cashChange.receivedAmount:t.toAccountId===accountId?t.toAmount:t.accountAmount??convertMoney(t.amount,t.currency,account.currency,t.fx));
    const delta=incoming?amount:-amount;balance=int(balance+delta,'Running balance',true);return {transaction:t,delta,balance};
  });
}
const accountClosed=a=>!!a&&(a.archived||a.active===false);
// An account with a saved movement, recurring/bill snapshot, favourite, or
// recorded verification is history-bearing. Preserve those references.
export function accountHasReferences(s,id){
  const a=s.accounts.find(a=>a.id===id);
  return !!(a?.verification||a?.checkedMovements?.length||
    s.transactions.some(t=>transactionUsesAccount(t,id)||t.occurrence?.accountId===id)||
    s.bills.some(b=>b.accountId===id)||
    Object.values(s.occurrenceSnapshots||{}).some(o=>o.accountId===id)||
    (s.favouriteTransactions||[]).some(f=>transactionUsesAccount(f.template,id)));
}
// Compare the final native ledger state atomically, not intermediate
// movements. Existing older closed accounts with a nonzero balance can
// load unchanged or be reconciled to zero; changing their nonzero balance
// requires reopening first. Ordinary historical zero-impact edits remain valid.
export function assertAccountChangesAllowed(previous,next){
  const nextById=new Map(next.accounts.map(a=>[a.id,a]));
  const previousById=new Map(previous.accounts.map(a=>[a.id,a]));
  const removed=previous.accounts.filter(a=>!nextById.has(a.id));
  const closed=next.accounts.filter(accountClosed);
  if(!removed.length&&!closed.length)return true;
  const asof=stateDate(next);
  const oldBalances=new Map(accountBalances(previous,asof).map(a=>[a.id,a.balance]));
  const newBalances=new Map(accountBalances(next,asof).map(a=>[a.id,a.balance]));
  for(const a of removed){
    ensure(oldBalances.get(a.id)===0,'Settle the remaining balance in '+a.name+' before permanently deleting it.');
    ensure(!accountHasReferences(previous,a.id),'This account has financial history or saved references. Close it instead of deleting it.');
  }
  for(const a of closed){
    const balance=newBalances.get(a.id),wasClosed=accountClosed(previousById.get(a.id));
    // Preserve legacy nonzero closed balances only if they remain unchanged.
    ensure(balance===0||(wasClosed&&oldBalances.get(a.id)===balance),'Reopen '+a.name+' before changing its balance. Closed accounts must have a zero balance.');
  }
  return true;
}
function guardClosedTransactionChange(s,makeTransactions){
  if(s.accounts.some(accountClosed))assertAccountChangesAllowed(s,{...s,transactions:makeTransactions()});
}

export function accountNetWorth(s,asOf=stateDate(s)){
  let assets=0,liabilities=0;const unvalued=[];
  for(const a of accountBalances(s,asOf)){
    if(!a.balance)continue;
    let usd;try{usd=usdValue(a.balance,a.currency,a.fx||currencyRate(s,a.currency));}catch{unvalued.push(a.id);continue;}
    if(usd>=0)assets=int(assets+usd,'Recorded assets');else liabilities=int(liabilities-usd,'Recorded liabilities');
  }
  return {assets,liabilities,netWorth:int(assets-liabilities,'Recorded net worth',true),unvalued,complete:unvalued.length===0};
}
const postedUSD=t=>t.usdMinor??usdValue(t.amount,t.currency,t.fx);
const spending=t=>t.type==='expense'?postedUSD(t):t.type==='refund'?-postedUSD(t):0;
function claimForExpense(expense,returns){
 const receipts=returns.filter(t=>t.reimbursement).sort((a,b)=>b.date.localeCompare(a.date));
 const paid=postedUSD(expense),expected=expense.reimbursementExpectedUSD??0;
 const received=sum(receipts.map(postedUSD)),refunds=sum(returns.filter(t=>!t.reimbursement).map(postedUSD));
 const netCost=Math.max(0,paid-received-refunds),outstanding=Math.max(0,Math.min(expected-received,netCost));
 return {expense,paid,expected,received,refunds,netCost,outstanding,receipts};
}
export function reimbursementClaim(s,id,date=stateDate(s)){
 const expense=s.transactions.find(t=>t.id===id&&t.type==='expense'&&t.date<=date);
 if(!expense)return null;
 return claimForExpense(expense,s.transactions.filter(t=>t.type==='refund'&&t.refundOf===id&&t.date<=date));
}
export function reimbursementClaims(s,date=stateDate(s)){
 const grouped=new Map();
 for(const t of s.transactions)if(t.type==='refund'&&t.refundOf&&t.date<=date){
   if(!grouped.has(t.refundOf))grouped.set(t.refundOf,[]);grouped.get(t.refundOf).push(t);
 }
 return s.transactions.filter(t=>t.type==='expense'&&t.date<=date&&(t.reimbursementExpectedUSD>0||grouped.get(t.id)?.some(r=>r.reimbursement)))
 .map(t=>claimForExpense(t,grouped.get(t.id)||[]))
 .sort((a,b)=>Number(b.outstanding>0)-Number(a.outstanding>0)||b.expense.date.localeCompare(a.expense.date));
}
function fixed(s,t){const original=t.type==='refund'&&t.refundOf?s.transactions.find(x=>x.id===t.refundOf):null;return !!(t.occurrenceId||t.fixed||original?.occurrenceId||original?.fixed);}
function between(s,start,end){return s.transactions.filter(t=>inRange(t.date,start,end));}
// Linked returns reduce the original merchant's net spending, while the
// actual payer remains available on the ledger, reimbursement page and search.
export function reportingPayee(s,t){
  if(t.type==='refund'&&t.refundOf){const original=s.transactions.find(x=>x.id===t.refundOf);if(original?.payee)return original.payee;}
  return t.payee;
}
export function spendingReport(s,{start,end,categoryId,accountId,payee,subcategory,flexibleOnly=false}={}){
  const date=stateDate(s),cycle=cycleFor(date,s.settings.payday);start??=cycle.start;end??=date;dateObj(start);dateObj(end);ensure(start<=end,'Invalid report date range.');
  const source=between(s,start,end).filter(t=>(!accountId||t.accountId===accountId||t.toAccountId===accountId||t.payments?.some(p=>p.accountId===accountId))&&(!payee||payeeKey(reportingPayee(s,t))===payeeKey(payee))&&(!flexibleOnly||!fixed(s,t))).sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt?.localeCompare(a.createdAt??'')||0);
  const allocationRows=[],transactions=[];
  for(const t of source){
    const rows=accountCategoryAllocations(t).filter(a=>(!accountId||a.accountId===accountId)&&(!categoryId||a.categoryId===categoryId)&&(!subcategory||a.subcategory===subcategory));
    if((categoryId||subcategory)&&!rows.length)continue;
    transactions.push(t);
    for(const a of rows)allocationRows.push({...a,transactionId:t.id,type:t.type,accountId:a.accountId,payee:reportingPayee(s,t),reimbursement:!!t.reimbursement,fixed:fixed(s,t)});
  }
  const income=sum(transactions.filter(t=>t.type==='income').map(postedUSD));
  const signed=a=>a.type==='refund'?-a.usdMinor:a.usdMinor;
  const expenses=sum(allocationRows.map(signed));
  const flexibleSpent=sum(allocationRows.filter(a=>!a.fixed).map(signed));
  const categories=s.categories.map(c=>({...c,spent:sum(allocationRows.filter(a=>a.categoryId===c.id).map(signed))}));
  const grossExpenses=sum(allocationRows.filter(a=>a.type==='expense').map(a=>a.usdMinor));
  const reimbursements=sum(allocationRows.filter(a=>a.type==='refund'&&a.reimbursement).map(a=>a.usdMinor));
  const refunds=sum(allocationRows.filter(a=>a.type==='refund'&&!a.reimbursement).map(a=>a.usdMinor));
  return {start,end,income,expenses,net:income-expenses,flexibleSpent,categories,transactions,allocationRows,grossExpenses,reimbursements,refunds};
}
// Real posted income only. Reimbursements are shown separately as recovered
// cash, never included in the income or category totals.
export function incomeReport(s,{start,end,categoryId,accountId,payer,subcategory}={}){
 const date=stateDate(s),cycle=cycleFor(date,s.settings.payday);start??=cycle.start;end??=date;dateObj(start);dateObj(end);ensure(start<=end,'Invalid income report date range.');
 const source=between(s,start,end).filter(t=>(!accountId||t.accountId===accountId)&&(!payer||payeeKey(t.payee)===payeeKey(payer))).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||'').localeCompare(a.createdAt||''));
 const all=source.filter(t=>t.type==='income');
 const transactions=all.filter(t=>(categoryId===undefined||(t.incomeCategoryId||'')===categoryId)&&(!subcategory||t.incomeSubcategory===subcategory));
 const categories=[...incomeCategories(s),{id:'',name:'Uncategorised',subcategories:[]}].map(c=>{
  const rows=all.filter(t=>(t.incomeCategoryId||'')===c.id);
  const totals=c.subcategories.map(name=>({name,received:sum(rows.filter(t=>t.incomeSubcategory===name).map(postedUSD))}));
  return {...c,received:sum(rows.map(postedUSD)),count:rows.length,subcategoryTotals:totals};
 });
 const recovered=categoryId===undefined&&!subcategory?source.filter(t=>t.type==='refund'&&t.reimbursement):[];
 const income=sum(transactions.map(postedUSD)),reimbursements=sum(recovered.map(postedUSD));
 return {start,end,transactions,categories,income,reimbursements,recovered,cashInflows:int(income+reimbursements,'Cash inflows')};
}
export function priorCycles(s,date=stateDate(s),count=6,sameElapsed=true){
  const cycle=cycleFor(date,s.settings.payday);ensure(Number.isInteger(count)&&count>0&&count<=120,'Invalid comparison range.');
  return Array.from({length:count},(_,i)=>{
    const start=monthOffset(cycle.start,-i-1,s.settings.payday);
    const cycleEnd=shiftDate(monthOffset(start,1,s.settings.payday),-1);
    const end=sameElapsed?([cycleEnd,shiftDate(start,cycle.elapsedDays-1)].sort()[0]):cycleEnd;
    return {...spendingReport(s,{start,end}),cycleEnd,sameElapsed};
  });
}
// The same six favourites drive the overview and the quick-entry sheet.
// One visual palette for Home circles, account list, detail cards and editor swatches.
// Keep stored colour identifiers stable, including old blue fill and legacy colour names.
export const ACCOUNT_PALETTE=Object.freeze([
 ['#83b4e5','#3274b3','Blue'],['#e6dcf9','#7950ae','Lavender'],
 ['#f8e2d1','#b7723b','Peach'],['#d9efe3','#35835b','Mint'],
 ['#f8dce9','#b34f7e','Rose'],['#f7edbe','#977b2e','Gold'],
 ['#d4eff1','#378a95','Teal'],['#e5def5','#8667ab','Lilac']
].map(Object.freeze));
export function accountColors(a={},index=0){
 const value=String(a.color??'').toLowerCase();
 const aliases={blue:0,purple:1,lavender:1,peach:2,green:3,mint:3,pink:4,rose:4,gold:5,teal:6,lilac:7,'#bdd7f6':0};
 const fallback=Number.isInteger(a.colorIndex)?a.colorIndex:index;
 return ACCOUNT_PALETTE.find(row=>row[0]===value||row[1]===value)||ACCOUNT_PALETTE[Object.hasOwn(aliases,value)?aliases[value]:Math.max(0,Number.isInteger(fallback)?fallback:0)%ACCOUNT_PALETTE.length];
}
export function defaultAccount(s,{categoryId,incomeCategoryId}={}){
 const active=s.accounts.filter(a=>!a.archived&&a.active!==false);
 const category=incomeCategoryId?incomeCategories(s).find(c=>c.id===incomeCategoryId):s.categories.find(c=>c.id===categoryId);
 const override=category&&!category.archived&&category.active!==false?active.find(a=>a.id===category.defaultAccountId):null;
 return override||active.find(a=>a.id===s.settings.defaultAccountId)||active[0]||null;
}
export function setCategoryDefaultAccount(s,categoryId,accountId){
 const category=[...s.categories,...incomeCategories(s)].find(c=>c.id===categoryId);
 ensure(category&&!category.archived&&category.active!==false,'Choose an active category.');
 if(accountId){ensure(typeof accountId==='string'&&s.accounts.some(a=>a.id===accountId&&!a.archived&&a.active!==false),'Choose an active account.');category.defaultAccountId=accountId;}
 else{ensure(accountId===''||accountId==null,'Invalid default account.');delete category.defaultAccountId;}
 return s;
}
export function favoriteCategories(s,categories=s.categories){
  const active=categories.filter(c=>!c.archived&&c.active!==false);
  const wanted=Array.isArray(s.settings.favoriteCategoryIds)?s.settings.favoriteCategoryIds:[];
  const selected=[...new Set(wanted)].map(id=>active.find(c=>c.id===id)).filter(Boolean).slice(0,6);
  for(const c of active){if(selected.length>=6)break;if(!selected.some(x=>x.id===c.id))selected.push(c);}
  return selected;
}
export function setFavoriteCategories(s,ids){
  const active=s.categories.filter(c=>!c.archived&&c.active!==false);
  ensure(Array.isArray(ids)&&ids.length===Math.min(6,active.length)&&new Set(ids).size===ids.length&&ids.every(id=>active.some(c=>c.id===id)),'Choose six available categories (or all if fewer than six).');
  s.settings.favoriteCategoryIds=[...ids];return s;
}
// Explicit overall flexible ceiling takes precedence over the optional category allocations.
export function cycleSpendingPlan(s,start){
 const plan=s.budgetPeriods?.[start]??{},budgets=plan.budgets??s.budgets??{};
 const value=key=>Object.hasOwn(plan,key)?plan[key]:s.settings[key];
 const explicit=null,plannedBills=null; // legacy aggregate bill estimates are replaced by recurring bill schedules
 const categoryAllocated=sum(Object.values(budgets));
 return {explicit,plannedBills,categoryAllocated,limit:explicit??categoryAllocated,configured:explicit!==null||Object.keys(budgets).length>0};
}
// Category allocations are envelopes within the allowance, not a second spending cap.
export function categoryReserve(allowance,budgets={},categories=[]){
 int(allowance,'Spending allowance');
 const allocated=sum(Object.values(budgets).map(n=>int(n,'Category estimate')));
 let overBudgetSpent=0,unallocatedSpent=0,allocatedSpent=0;
 for(const c of categories){
  const spent=Math.max(0,int(c.spent??0,'Category spending',true));
  if(Object.hasOwn(budgets,c.id)){overBudgetSpent=int(overBudgetSpent+Math.max(0,spent-budgets[c.id]),'Over-budget spending');allocatedSpent=int(allocatedSpent+Math.min(spent,budgets[c.id]),'Allocated spending');}
  else unallocatedSpent=int(unallocatedSpent+spent,'Unallocated spending');
 }
 const reserveUsed=int(overBudgetSpent+unallocatedSpent,'Reserve used'),plannedUnallocated=int(allowance-allocated,'Unallocated amount',true),remaining=int(plannedUnallocated-reserveUsed,'Reserve remaining',true);
 return {allocated,allocatedSpent,plannedUnallocated,overBudgetSpent,unallocatedSpent,reserveUsed,remaining,shortfall:Math.max(0,-remaining),overAllocated:Math.max(0,-plannedUnallocated),uncoveredOverspend:Math.max(0,reserveUsed-Math.max(0,plannedUnallocated))};
}
export function categoryBudgetWarnings(before,after,date,asOf=stateDate(after)){
 const cycle=cycleFor(date,after.settings.payday),reportDate=asOf<cycle.end?asOf:cycle.end;
 const old=derive(before,reportDate),next=derive(after,reportDate),previous=new Map(old.categories.map(c=>[c.id,c.spent]));
 const warnings=next.categories.filter(c=>c.limitConfigured&&c.spent>c.limit&&c.spent>(previous.get(c.id)??0)).map(c=>({categoryId:c.id,name:c.name,spent:c.spent,limit:c.limit,over:c.spent-c.limit}));
 const newShortfall=next.budgetConfigured&&next.categoryReserve.shortfall>old.categoryReserve.shortfall&&next.flexibleSpent>old.flexibleSpent;
 const globalOver=0; // no separate overall cap: the allowance is authoritative
 return {warnings,newShortfall,globalOver,reserve:next.categoryReserve};
}
// Carry the prior cycle's actual unspent funds forward. Paid amounts are never
// carried; unpaid scheduled obligations travel with their cash and are reserved again.
export function carryoverForCycle(s,start){
 const current=s.budgetPeriods?.[start];
 if(current?.carryover!==undefined)return current.carryover;
 if((s.settings.carryover??0)>0)return s.settings.carryover; // preserve a legacy manual seed until next plan save
 const anchor=Object.keys(s.budgetPeriods??{}).filter(k=>k<start&&s.budgetPeriods[k].carryover!==undefined).sort().at(-1);
 if(!anchor&&s.demo)return 0; // preserve existing demo's approved starting example
 const firstIncome=s.transactions.filter(t=>t.type==='income'&&t.date<start).map(t=>t.date).sort()[0];
 if(!anchor&&!firstIncome)return 0;
 let cycle=cycleFor(anchor||firstIncome,s.settings.payday),amount=anchor?s.budgetPeriods[anchor].carryover:0;
 while(cycle.start<start){
  const previous=derive(s,cycle.end,{carryoverOverride:amount,skipPrior:true});
  // Old unpaid scheduled bills remain in the next cycle. Carry their cash
  // with the leftover to avoid reserving the same money twice.
  amount=previous.cashKnown?Math.max(0,Math.min(previous.cashPlan+previous.remainingBills,previous.cashAfterReservations+previous.remainingBills)):0;
  cycle=cycleFor(cycle.next,s.settings.payday);
 }
 return int(amount,'Carryover');
}
// Shared across Budget and Insights: actual net flows into savings/reserve,
// excluding carryover moved to savings and balance/FX adjustments.
export function savingsMovements(s,current){
  const savingsAccount=id=>['savings','reserve'].includes(s.accounts.find(a=>a.id===id)?.kind);
  const saves=current.transactions.filter(t=>t.type==='transfer');
  // Transfers into protected accounts are savings by destination, not a manual checkbox.
  // Carryover transfers are accounted for separately. Direct expenses/refunds and
  // income in protected accounts count too, including split payments. Negative
  // net savings deliberately exposes use of previous cycles' savings.
  const contributionTotal=sum(saves.filter(t=>!t.carryoverSavings&&!savingsAccount(t.accountId)&&savingsAccount(t.toAccountId)).map(postedUSD));
  const withdrawals=sum(saves.filter(t=>savingsAccount(t.accountId)&&!savingsAccount(t.toAccountId)).map(postedUSD));
  const directIncome=sum(current.transactions.filter(t=>t.type==='income'&&savingsAccount(t.accountId)).map(postedUSD));
  const directSavingsExpenses=sum(current.allocationRows.filter(a=>savingsAccount(a.accountId)).map(a=>a.type==='refund'?-a.usdMinor:a.usdMinor));
  // Cash change crossing the savings boundary is an additional movement of
  // cash (the reported expense already excludes the change).
  let changeMovement=0;
  for(const t of current.transactions.filter(t=>t.type==='expense'&&t.cashChange)){
    const from=savingsAccount(t.accountId),to=savingsAccount(t.cashChange.accountId);
    if(from===to)continue;
    const amount=usdValue(t.cashChange.tenderedAmount-t.amount,t.currency,t.fx);
    changeMovement+=to?amount:-amount;
  }

  const net=int(contributionTotal-withdrawals+directIncome-directSavingsExpenses+changeMovement,'Net savings',true);
  return {net,contributions:contributionTotal+directIncome+Math.max(0,-directSavingsExpenses)+Math.max(0,changeMovement),withdrawals:withdrawals+Math.max(0,directSavingsExpenses)+Math.max(0,-changeMovement),directSavingsExpenses};
}
export function derive(s,date=stateDate(s),options={}){
  const cycle=cycleFor(date,s.settings.payday),current=spendingReport(s,{start:cycle.start,end:date});
  const previous=options.skipPrior?{transactions:[],expenses:0,flexibleSpent:0}:priorCycles(s,date,1,true)[0], priorFlex=options.skipPrior?{categories:[]}:spendingReport(s,{start:previous.start,end:previous.end,flexibleOnly:true}), currentFlex=spendingReport(s,{start:cycle.start,end:date,flexibleOnly:true});
  const plan=s.budgetPeriods?.[cycle.start]??{},budgets=plan.budgets??s.budgets;
  const priorKnown=previous.transactions.length>0;
  const categories=s.categories.map(c=>({...c,spent:currentFlex.categories.find(x=>x.id===c.id)?.spent??0,limit:Object.hasOwn(budgets,c.id)?budgets[c.id]:0,limitConfigured:Object.hasOwn(budgets,c.id),prior:priorFlex.categories.find(x=>x.id===c.id)?.spent??0,priorKnown}));
  const earliest=[cycle.start,...s.bills.filter(b=>b.active!==false||b.end).map(b=>b.start||cycle.start),...Object.values(s.occurrenceSnapshots??{}).map(o=>o.dueDate)].sort()[0];
  const bills=occurrences(s,earliest,cycle.end,date).filter(o=>o.dueDate>=cycle.start||!['paid','skipped'].includes(o.status));
  const possibleUnlinkedBills=bills.filter(o=>!['paid','skipped'].includes(o.status)&&s.transactions.some(t=>eligibleExpense(t,date)&&closeMatch(t,o))).length;
  const unpaid=bills.filter(o=>!['paid','skipped'].includes(o.status));
  const fixedBillsRemaining=sum(unpaid.filter(o=>o.amountType!=='variable').map(o=>o.usdMinor));
  const variableBillsRemaining=sum(unpaid.filter(o=>o.amountType==='variable').map(o=>o.usdMinor));
  const remainingBills=fixedBillsRemaining+variableBillsRemaining;
  const spendingPlan=cycleSpendingPlan(s,cycle.start);
  const flexibleBudget=spendingPlan.limit,budgetConfigured=spendingPlan.configured;
  const flexibleSpent=current.flexibleSpent,flexibleRemaining=flexibleBudget-flexibleSpent;
  // Known bill envelope is total (not additional). Posted fixed expenses reduce it.
  // Scheduled unpaid obligations remain fully reserved, even if the plan is too low.
  const fixedSpent=current.expenses-flexibleSpent,confirmedBills=fixedSpent+fixedBillsRemaining;
  const plannedBillLeft=spendingPlan.plannedBills===null?0:Math.max(0,spendingPlan.plannedBills-Math.max(0,fixedSpent));
  const billReserveRemaining=Math.max(remainingBills,plannedBillLeft);
  const additionalBillReserve=billReserveRemaining-remainingBills;
  const savingsTarget=plan.savingsTarget??s.settings.savingsTarget??0;
  const saves=current.transactions.filter(t=>t.type==='transfer');
  const savingsAccount=id=>['savings','reserve'].includes(s.accounts.find(a=>a.id===id)?.kind);
  const savingsFlow=savingsMovements(s,current),savingsContributed=savingsFlow.net;
  const contributionTotal=savingsFlow.contributions,withdrawals=savingsFlow.withdrawals,directSavingsExpenses=savingsFlow.directSavingsExpenses;
  const savingsRemaining=Math.max(0,savingsTarget-savingsContributed);
  const expectedIncome=plan.expectedIncome??s.settings.expectedIncome??0;
  const carryoverGross=options.carryoverOverride??carryoverForCycle(s,cycle.start),carryoverMoved=sum(saves.filter(t=>t.carryoverSavings&&!savingsAccount(t.accountId)&&savingsAccount(t.toAccountId)).map(postedUSD)),carryover=carryoverGross-carryoverMoved,buffer=0;
  // Savings contributions are real cash out of the income plan, but not expenses.
  // Replace the reservation with the contribution rather than adding spending capacity.
  const savingsUsed=Math.max(savingsTarget,savingsContributed);
  const cashPlan=current.income+carryover-current.expenses-billReserveRemaining-savingsUsed-buffer;
  // Actual income is the basis of the estimated allowance, independent of cash balances.
  const allowanceBeforeSpending=cashPlan+flexibleSpent;
  const spendingAllowance=Math.max(0,allowanceBeforeSpending);
  const allowanceRemaining=spendingAllowance-flexibleSpent;
  const effectiveSpendingLimit=spendingAllowance;
  const reserve=categoryReserve(spendingAllowance,budgets,categories);
  const reserveBreakdown=categories.flatMap(c=>{
    const spent=Math.max(0,c.spent),configured=Object.hasOwn(budgets,c.id);
    const amount=configured?Math.max(0,spent-budgets[c.id]):spent;
    return amount?[{id:c.id,name:c.name,amount,kind:configured?'over':'unbudgeted'}]:[];
  });
  const totalFunds=int(current.income+carryover,'Total funds',true);
  const totalBills=int(fixedSpent+remainingBills,'Bills this cycle',true);
  const totalExpenseBudget=int(totalBills+spendingAllowance,'Expense budget',true);
  const overdueBills=sum(unpaid.filter(o=>o.status==='overdue'||o.status==='failed').map(o=>o.usdMinor));

  const effectiveSpendingRemaining=effectiveSpendingLimit-flexibleSpent;
  const accounts=accountBalances(s,date);
  let spendableCash=0;const unknownFXAccounts=[];
  for(const a of accounts){
    if(a.includeInSpendable===false||a.archived||a.active===false||a.kind==='savings'||a.kind==='reserve'||a.balance===0)continue;
    let converted;try{converted=usdValue(a.balance,a.currency,a.fx||currencyRate(s,a.currency));}catch{unknownFXAccounts.push(a.id);continue;}
    spendableCash=int(spendableCash+converted,'Spendable account balance',true);
  }
  const cashKnown=unknownFXAccounts.length===0;
  // The total cannot be asserted when a nonzero spendable balance lacks a valuation rate.
  const cashAfterReservations=cashKnown?spendableCash-billReserveRemaining-savingsRemaining-buffer:null;
  const available=cashKnown?Math.max(0,Math.min(cashPlan,cashAfterReservations)):null;
  // Actual cycle funding is not an account's total balance: unassigned older
  // money must not automatically fund this budget. Net recorded savings flows
  // reconcile the current cycle's cash, without treating withdrawals as income.
  const cycleCashRemaining=int(totalFunds-current.expenses-savingsContributed,'Cycle funds remaining',true);
  const cycleCashAvailable=cashKnown?Math.max(0,Math.min(cycleCashRemaining,spendableCash)):null;
  const billFundsCovered=cashKnown?Math.min(remainingBills,cycleCashAvailable):null;
  const cashNeededForBills=cashKnown?Math.max(0,remainingBills-billFundsCovered):null;
  const savingsCashShortfall=cashKnown?Math.max(0,savingsRemaining-Math.max(0,cycleCashAvailable-remainingBills)):null;
  const savingsPlanShortfall=Math.max(0,savingsRemaining>0?-cashPlan:0);
  const savingsStatus=savingsRemaining===0?'complete':(savingsCashShortfall>0||savingsPlanShortfall>0||(date===cycle.end&&date<stateDate(s))?'shortfall':'in-progress');

  return {cycle,today:date,totalFunds,totalBills,totalExpenseBudget,overdueBills,cycleCashRemaining,cycleCashAvailable,billFundsCovered,cashNeededForBills,savingsCashShortfall,savingsStatus,reserveBreakdown,savingsUsed,contributionTotal,withdrawals,directSavingsExpenses,income:current.income,expectedIncome,carryover,carryoverGross,carryoverMoved,expenses:current.expenses,grossExpenses:current.grossExpenses,refunds:current.refunds,reimbursements:current.reimbursements,remainingBills,fixedBillsRemaining,variableBillsRemaining,confirmedBills,billReserveRemaining,additionalBillReserve,fixedSpent,spendingAllowance,allowanceRemaining,allowanceBeforeSpending,effectiveSpendingLimit,effectiveSpendingRemaining,plannedBillsTotal:spendingPlan.plannedBills,explicitSpendingLimit:spendingPlan.explicit,categoryAllocated:spendingPlan.categoryAllocated,categoryReserve:reserve,possibleUnlinkedBills,savingsTarget,savingsContributed,savingsRemaining,available,cashPlan,cashKnown,unknownFXAccounts,spendableCash:cashKnown?spendableCash:null,cashAfterReservations,deficit:cashKnown?Math.max(0,-Math.min(cashPlan,cashAfterReservations)):null,budgetConfigured,flexibleBudget,flexibleSpent,flexibleRemaining,priorExpenses:previous.expenses,priorKnown,priorFlexibleSpent:previous.flexibleSpent,categories,accounts,bills,unassigned:expectedIncome+carryover-current.expenses+flexibleSpent-billReserveRemaining-savingsUsed-flexibleBudget-buffer};
}

// Editing a recurrence takes effect prospectively; stable past occurrences are snapshots.
function validateBill(s,b){
  nonempty(b.id,'Bill ID');ensure(!b.id.includes('@'),'Bill ID cannot contain @.');
  nonempty(b.name,'Bill name');curr(b.currency);int(b.amount);ensure(b.amount>0,'Bill amount must be greater than zero.');
  const acc=findAcc(s,b.accountId);requireFx(b.fx,[b.currency,acc.currency]);if(b.fx!==undefined&&b.fx!=='')validateFxData(b.fx);
  const cat=findCat(s,b.categoryId);if(b.subcategory)ensure(cat.subcategories.includes(b.subcategory),'Invalid bill subcategory.');
  dateObj(b.start);if(b.end)dateObj(b.end);if(b.effectiveStart)dateObj(b.effectiveStart);
  cadenceOf(b);
  if(b.frequency!=='custom')ensure(b.interval===undefined,'Only custom frequencies use a custom interval.');
  ensure(['manual','auto'].includes(b.mode??'manual'),'Invalid payment mode.');
  ensure(b.amountType===undefined||['fixed','variable'].includes(b.amountType),'Invalid bill amount type.');
  ensure(b.estimateMethod===undefined||['manual','average'].includes(b.estimateMethod),'Invalid estimate method.');
  if(b.amountType==='variable')ensure(b.mode==='manual'&&!b.autoRecordFrom&&b.kind!=='installment','Variable bills require confirmation of actual payment.');
  if(b.day!==undefined)ensure(Number.isInteger(b.day)&&b.day>=1&&b.day<=31,'Invalid bill day.');
  if(b.active!==undefined)ensure(typeof b.active==='boolean','Invalid bill active value.');
  if(b.paused!==undefined)ensure(b.paused===true&&b.active===false,'Invalid paused bill.');
  ensure(['repeat','subscription','installment'].includes(b.kind??'repeat'),'Invalid recurrence type.');
  if(b.autoRecordFrom!==undefined){dateObj(b.autoRecordFrom);ensure(b.mode==='auto','Automatic recording requires automatic mode.');}
  if(b.kind==='installment'){
    const p=b.installmentPlan;ensure(p&&typeof p==='object','Installment plan is required.');
    int(p.total,'Total purchase amount');int(p.firstAmount,'First payment');int(p.regularAmount,'Regular installment');int(p.finalAmount,'Final installment');
    ensure(Number.isInteger(p.remainingCount)&&p.remainingCount>=1&&p.remainingCount<=360,'Choose 1–360 remaining installments.');
    ensure(p.firstAmount>0&&p.regularAmount>0&&p.finalAmount>0,'Installment amounts must be positive.');
    ensure(sum([p.firstAmount,p.finalAmount,...Array.from({length:p.remainingCount-1},()=>p.regularAmount)])===p.total,'First, regular and final payments must add up to the purchase total.');
    if(b.installmentDates===undefined)installmentSchedule(b);
    if(b.installmentDates!==undefined){
      ensure(Array.isArray(b.installmentDates)&&b.installmentDates.length===p.remainingCount+1,'Rescheduled installment count does not match purchase plan.');
      const dates=new Set();
      for(const row of b.installmentDates){ensure(row&&typeof row==='object','Invalid rescheduled installment.');dateObj(row.date);int(row.amount);ensure(row.amount>0&&!dates.has(row.date),'Rescheduled installments require distinct dates and positive amounts.');dates.add(row.date);}
      const amounts=b.installmentDates.map(x=>x.amount).sort((a,b)=>a-b),expected=[p.firstAmount,p.finalAmount,...Array.from({length:p.remainingCount-1},()=>p.regularAmount)].sort((a,b)=>a-b);
      ensure(amounts.every((n,i)=>n===expected[i]),'Rescheduled installments must preserve all original payment amounts.');
    }

  }
  return b;
}
function snapshotPrior(s,b,effectiveDate){
  const end=shiftDate(effectiveDate,-1);
  if(b.start>end)return;
  s.occurrenceSnapshots??={};
  for(const o of occurrences(s,b.start,end,effectiveDate).filter(o=>o.billId===b.id)){
    const {status,transactionId,paidDate,paidAmount,paidCurrency,autoRecorded,...planned}=o;
    if(o.dueDate>=stateDate(s)&&o.mode==='auto'&&o.autoRecordFrom&&o.autoRecordFrom<=o.dueDate&&!['paid','skipped','failed'].includes(o.status))planned.futureAuto=true;
    s.occurrenceSnapshots[o.id]=planned;
  }
}
export function upsertBill(s,input,effectiveDate=stateDate(s)){
  dateObj(effectiveDate);
  const idx=s.bills.findIndex(b=>b.id===input.id);
  const old=idx<0?null:s.bills[idx];
  const b={frequency:'monthly',mode:'manual',active:true,...old,...input,id:input.id||uid()};
  if(b.frequency!=='custom')delete b.interval;
  if(b.amountType==='variable'){
    ensure(b.kind!=='installment','Installment plans must use fixed payment amounts.');
    b.mode='manual';b.estimateMethod=b.estimateMethod||'average';
  }else delete b.estimateMethod;
  if(b.mode!=='auto')delete b.autoRecordFrom;
  if(input.autoRecordFrom===null)delete b.autoRecordFrom;
  if(old?.kind==='installment'){
    const oldSchedule=installmentSchedule(old);
    const paidIds=new Set(s.transactions.filter(t=>t.occurrence?.billId===old.id).map(t=>t.occurrenceId));
    const historical=!!old.installmentDates||oldSchedule.some(term=>term.date<effectiveDate||paidIds.has(occurrenceId(old.id,term.date)));
    const sameTerms=b.kind==='installment'&&b.currency===old.currency&&['total','firstAmount','regularAmount','finalAmount','remainingCount'].every(k=>b.installmentPlan?.[k]===old.installmentPlan[k]);
    if(historical){
      ensure(sameTerms,'This installment plan has historical obligations. Keep its purchase terms; edit individual actual payments or end it and create a new plan.');
      const reschedule=b.start!==old.start||(b.day??dateObj(b.start).getUTCDate())!==(old.day??dateObj(old.start).getUTCDate())||!sameCadence(b,old);
      if(reschedule){
        ensureInstallmentReschedulable(s,old);
        // Keep already-due terms and prepaid future terms distinct. Only the
        // unpaid future terms move onto the newly selected cadence.
        const keep=oldSchedule.filter(term=>term.date<effectiveDate||paidIds.has(occurrenceId(old.id,term.date)));
        const move=oldSchedule.filter(term=>term.date>=effectiveDate&&!paidIds.has(occurrenceId(old.id,term.date)));
        const used=new Set(keep.map(term=>term.date));
        let i=firstCadenceIndex(b,effectiveDate>b.start?effectiveDate:b.start);
        const moved=move.map(term=>{
          let date=cadenceDate(b,i++);while(used.has(date))date=cadenceDate(b,i++);
          used.add(date);return {...term,date};
        });
        b.installmentDates=[...keep,...moved].sort((a,b)=>a.date.localeCompare(b.date));
        // A reviewed/skipped future occurrence belonged to the old schedule.
        // Remove those markers only after all validation succeeds below.
      }
    }
  }
  if(b.kind!=='installment'){delete b.installmentPlan;delete b.installmentDates;}
  validateBill(s,b);
  if(!old){s.bills.push(b);return b;}
  // An already-paid future occurrence keeps its original due date. Changing its
  // scheduled day would create another due occurrence alongside that payment.
  for(const t of s.transactions.filter(t=>t.occurrence?.billId===old.id&&t.occurrence.dueDate>=effectiveDate)){
    const due=t.occurrence.dueDate;
    ensure(billDates(b,due,due).includes(due),'A future occurrence is already paid. Choose a change date after '+due+' to avoid a duplicate bill.');
  }
  // If the same recurrence has already been settled in this monthly/yearly
  // period, a due-day change must not silently schedule a second payment.
  if(sameCadence(b,old)&&(b.kind??'repeat')===(old.kind??'repeat')&&b.kind!=='installment'){
    const frequency=b.frequency??'monthly';
    for(const t of s.transactions.filter(t=>t.occurrence?.billId===old.id&&t.occurrence.dueDate<effectiveDate)){
      const due=t.occurrence.dueDate,end=frequency==='custom'?(cadenceDate(old,1,due)==='9999-12-32'?'9999-12-31':shiftDate(cadenceDate(old,1,due),-1)):frequency==='weekly'?shiftDate(due,6):frequency==='yearly'?due.slice(0,4)+'-12-31':monthOffset(due,0,31);
      if(end<effectiveDate)continue;
      ensure(!billDates(b,effectiveDate,end).length,'This recurrence is already paid for the period containing '+due+'. Choose a later change date to avoid a duplicate bill.');
    }
  }
  snapshotPrior(s,old,effectiveDate);
  if(old.kind==='installment'&&b.installmentDates&&b.installmentDates!==old.installmentDates){
    const paidIds=new Set(s.transactions.filter(t=>t.occurrence?.billId===old.id).map(t=>t.occurrenceId));
    for(const term of installmentSchedule(old))if(term.date>=effectiveDate&&!paidIds.has(occurrenceId(old.id,term.date))){
      const id=occurrenceId(old.id,term.date);delete s.occurrenceSnapshots?.[id];delete s.billStatuses[id];
    }
  }
  b.effectiveStart=effectiveDate;
  s.bills[idx]=b;return b;
}
export function archiveBill(s,id,effectiveDate=stateDate(s)){
  const b=s.bills.find(x=>x.id===id);ensure(b,'Bill not found.');
  snapshotPrior(s,b,effectiveDate);
  const paid=new Set(s.transactions.filter(t=>t.occurrence?.billId===id).map(t=>t.occurrenceId));
  // Prospective edits can contain not-yet-due snapshots; ending or pausing
  // invalidates these unpaid future dates too.
  for(const [key,o] of Object.entries(s.occurrenceSnapshots??{}))if(o.billId===id&&o.dueDate>=effectiveDate&&!paid.has(key)){delete s.occurrenceSnapshots[key];delete s.billStatuses[key];}
  b.active=false;const end=shiftDate(effectiveDate,-1);b.end=b.end&&b.end<end?b.end:end;delete b.paused;return b;
}
// A prospectively edited finite plan may retain historical occurrence IDs
// from earlier contract terms. Do not reschedule ambiguous historical terms.
function ensureInstallmentReschedulable(s,b){
  if(b.kind!=='installment')return;
  const ids=new Set(installmentSchedule(b).map(x=>occurrenceId(b.id,x.date)));
  ensure(s.transactions.filter(t=>t.occurrence?.billId===b.id).every(t=>ids.has(t.occurrenceId))&&Object.values(s.occurrenceSnapshots??{}).filter(o=>o.billId===b.id).every(o=>ids.has(o.id)),'This installment plan has earlier schedule changes. Edit its future schedule instead of pausing or resuming ambiguous payments.');
}
export function pauseBill(s,id,effectiveDate=stateDate(s)){
  const existing=s.bills.find(x=>x.id===id);ensure(existing,'Bill not found.');ensureInstallmentReschedulable(s,existing);
  const b=archiveBill(s,id,effectiveDate);b.paused=true;return b;
}
export function resumeBill(s,id,effectiveDate=stateDate(s)){
  const b=s.bills.find(x=>x.id===id);ensure(b?.paused&&b.active===false,'Bill is not paused.');
  dateObj(effectiveDate);
  if(b.kind==='installment'){
    ensureInstallmentReschedulable(s,b);
    // Unlike repeat bills, a finite purchase still owes all unpaid terms.
    // Preserve paid occurrences, and relocate every unpaid scheduled term
    // (including previously skipped terms) to cadence dates on/after resume.
    // Remove obsolete unpaid snapshots so nothing is reserved twice.
    const schedule=installmentSchedule(b),paidIds=new Set(s.transactions.filter(t=>t.occurrence?.billId===b.id).map(t=>t.occurrenceId));
    const paid=schedule.filter(x=>paidIds.has(occurrenceId(b.id,x.date))),remaining=schedule.filter(x=>!paidIds.has(occurrenceId(b.id,x.date)));
    const used=new Set(paid.map(x=>x.date));
    const cadence={...b,kind:'repeat',active:true};delete cadence.end;delete cadence.effectiveStart;
    const first=cadenceDate(cadence,firstCadenceIndex(cadence,effectiveDate>b.start?effectiveDate:b.start));
    if(remaining.length)ensure(first,'Cannot resolve the next installment date.');
    const moved=[];let next=first,i=0;
    for(const term of remaining){
      while(used.has(next)){i++;next=cadenceDate(b,i,first);}
      moved.push({date:next,amount:term.amount});used.add(next);
    }
    const dates=[...paid,...moved].sort((a,b)=>a.date.localeCompare(b.date));
    const resumed={...b,installmentDates:dates,active:true,effectiveStart:effectiveDate};delete resumed.paused;delete resumed.end;
    if(resumed.autoRecordFrom)resumed.autoRecordFrom=effectiveDate;
    validateBill(s,resumed);
    for(const term of remaining){const oldId=occurrenceId(b.id,term.date);delete s.occurrenceSnapshots?.[oldId];delete s.billStatuses[oldId];}
    Object.assign(b,resumed);delete b.paused;delete b.end;return b;
  }
  b.active=true;b.effectiveStart=effectiveDate;delete b.paused;delete b.end;
  if(b.autoRecordFrom)b.autoRecordFrom=effectiveDate;
  return b;
}
// Explicit opt-in only: legacy automatic bank charges have no autoRecordFrom.
export function recordDueBills(s,asOf=stateDate(s)){
  dateObj(asOf);ensure(asOf<=stateDate(s),'Cannot record future transactions.');
  let recorded=0,review=0;
  for(const b of s.bills){
    if(b.active===false)continue;
    const scheduled=new Set();
    if(b.mode==='auto'&&b.autoRecordFrom&&b.autoRecordFrom<=asOf){
      const begin=b.autoRecordFrom>b.start?b.autoRecordFrom:b.start;
      for(const d of billDates(b,begin,asOf))scheduled.add(d);
    }
    // Dates before a future effective edit retain their old opt-in and terms.
    // Snapshot only explicitly eligible future auto rows, not arbitrary old history.
    for(const o of Object.values(s.occurrenceSnapshots??{}))if(o.billId===b.id&&o.futureAuto&&b.effectiveStart&&o.dueDate<b.effectiveStart&&o.dueDate<=asOf&&(!b.autoRecordFrom||o.dueDate>=b.autoRecordFrom))scheduled.add(o.dueDate);
    for(const d of [...scheduled].sort()){
      const id=occurrenceId(b.id,d);
      if(s.billStatuses[id]||s.transactions.some(t=>t.occurrenceId===id))continue;
      const o=occurrenceRaw(s,id);
      if(o.amountType==='variable'||!o.autoRecordFrom||o.autoRecordFrom>d)continue;
      const a=findAcc(s,o.accountId),c=findCat(s,o.categoryId);
      if(a.archived||a.active===false||c.archived||c.active===false||s.transactions.some(t=>eligibleExpense(t,asOf)&&(closeMatch(t,o)||possibleAutoMatch(t,o)))){
        setOccurrenceStatus(s,id,'failed');review++;continue;
      }
      try{const fx=defaultFxFor(s,[o.currency,a.currency],[a.id],o.fx,[o.currency,a.currency]);payOccurrence(s,id,{date:d,autoRecorded:true,fx});recorded++;}
      catch(error){setOccurrenceStatus(s,id,'failed');review++;}
    }
  }
  return {recorded,review};
}
// Turn today's actual expense into a recurring settlement without a second debit.
export function createRecurringFromExpense(s,transactionId,input={}){
  const t=s.transactions.find(x=>x.id===transactionId);
  ensure(t?.type==='expense'&&!t.occurrenceId&&!t.transferFeeOf,'Choose an unlinked, posted expense.');
  ensure(!t.allocations?.length,'A split expense cannot be made a recurring bill.');
  const id=uid(),name=text(input.name)||t.payee||findCat(s,t.categoryId).name,frequency=input.frequency??'monthly';
  const kind=input.kind??'repeat',amountType=input.amountType==='variable'?'variable':'fixed',mode=amountType==='variable'?'manual':input.mode==='auto'?'auto':'manual';
  const start=input.dueDate??t.date;dateObj(start);
  ensure(!t.payments,'Set up recurring bills separately from split payments.');
  const b={id,name,payee:t.payee||name,amount:t.amount,currency:t.currency,fx:t.fx,accountId:t.accountId,categoryId:t.categoryId,subcategory:t.subcategory||'',day:Number(start.slice(8)),start,frequency,kind,mode,amountType,...(amountType==='variable'?{estimateMethod:input.estimateMethod||'average'}:{}),active:true,...(frequency==='custom'?{interval:input.interval}:{})};
  if(mode==='auto')b.autoRecordFrom=stateDate(s);
  if(kind==='installment'){
    ensure(input.installmentPlan?.firstAmount===t.amount,'The expense amount has changed. Review the installment plan.');
    b.installmentPlan={...input.installmentPlan};
    b.amount=b.installmentPlan.regularAmount;
  }
  // Schedule the paid transaction on its real date, then subsequent recurring dates.
  // A unique match is already offered by the entry form; avoid duplicate identical schedules here.
  const existing=s.bills.find(x=>x.active!==false&&x.accountId===b.accountId&&x.categoryId===b.categoryId&&(x.subcategory||'')===b.subcategory&&payeeKey(x.payee||x.name)===payeeKey(b.payee)&&x.currency===b.currency&&sameCadence(x,b)&&(x.kind??'repeat')===kind&&(payeeKey(x.name)===payeeKey(b.name)||x.amount===b.amount));
  ensure(!existing,'A similar recurring bill already exists. Link the expense to its existing occurrence instead.');
  upsertBill(s,b,stateDate(s));linkExistingExpense(s,occurrenceId(b.id,start),t.id);
  return b;
}
export function installmentProgress(s,b,asOf=stateDate(s)){
  ensure(b.kind==='installment','Not an installment plan.');
  const schedule=installmentSchedule(b), dates=[...schedule.map(x=>x.date),...Object.values(s.occurrenceSnapshots??{}).filter(o=>o.billId===b.id).map(o=>o.dueDate),...s.transactions.filter(t=>t.occurrence?.billId===b.id).map(t=>t.occurrence.dueDate)].sort();
  const rows=occurrences(s,dates[0],dates.at(-1),asOf).filter(x=>x.billId===b.id);
  const paid=rows.filter(x=>x.status==='paid');
  const actual=sum(paid.map(x=>{const t=s.transactions.find(t=>t.id===x.transactionId);if(t.currency===b.currency)return t.amount;if(b.currency==='USD')return postedUSD(t);const codes=foreignCurrencies(t.currency,findAcc(s,t.accountId).currency);const saved=b.currency===t.currency||codes.length===1&&codes[0]===b.currency||t.fx&&typeof t.fx==='object'&&Object.hasOwn(t.fx,b.currency)?fxRate(t.fx,b.currency):fxRate(x.fx,b.currency);return convertMoney(postedUSD(t),'USD',b.currency,saved)}));
  return {paidCount:paid.length,count:b.installmentPlan.remainingCount+1,total:b.installmentPlan.total,paid:actual,outstanding:Math.max(0,b.installmentPlan.total-actual),remainingScheduled:rows.filter(x=>!['paid','skipped'].includes(x.status)).length};
}
export const usdMinor = entry=>postedUSD(entry);
// Reconciliation metadata is kept on the account, never on the ledger. A
// transaction can consequently be checked independently in each account.
function verificationMovement(row){
  const t=row.transaction;
  return {id:t.id,date:t.date,delta:row.delta,stamp:JSON.stringify([t.updatedAt??t.createdAt??'',t.type,t.payee??'',t.note??'',t.categoryId??'',t.subcategory??'',t.accountId,t.toAccountId??'',t.refundOf??'',t.transferFeeOf??''])};
}
function sameMovement(a,b){
  return !!a&&!!b&&a.id===b.id&&a.date===b.date&&a.delta===b.delta&&a.stamp===b.stamp;
}
function verificationDate(s,date){
  dateObj(date);ensure(date<=stateDate(s),'A statement date cannot be in the future.');return date;
}
export function accountVerificationReview(s,accountId,date=stateDate(s)){
  const a=findAcc(s,accountId);verificationDate(s,date);
  const rows=accountLedger(s,accountId,date);
  const checkedById=new Map((a.checkedMovements??[]).map(x=>[x.id,x]));
  return {date,balance:rows.at(-1)?.balance??int(a.opening??0,'Opening balance',true),rows:rows.map(row=>({...row,checked:sameMovement(checkedById.get(row.transaction.id),verificationMovement(row))}))};
}
export function accountVerificationStatus(s,accountId){
  const a=findAcc(s,accountId),v=a.verification;
  if(!v)return null;
  const rows=accountLedger(s,accountId,v.date).map(verificationMovement);
  const stale=v.currency!==a.currency||v.opening!==int(a.opening??0,'Opening balance',true)||v.rows.length!==rows.length||rows.some((r,i)=>!sameMovement(r,v.rows[i]));
  return {date:v.date,balance:v.balance,currency:v.currency,recordedAt:v.recordedAt,stale};
}
function reviewedMovements(s,accountId,date,checkedIds){
  const a=findAcc(s,accountId),review=accountVerificationReview(s,accountId,date);
  ensure(Array.isArray(checkedIds)&&checkedIds.every(id=>typeof id==='string')&&new Set(checkedIds).size===checkedIds.length,'Invalid checked transactions.');
  const ids=new Set(checkedIds),available=new Set(review.rows.map(r=>r.transaction.id));
  ensure(checkedIds.every(id=>available.has(id)),'Only transactions in this account through the statement date can be checked.');
  const newChecks=review.rows.filter(r=>ids.has(r.transaction.id)).map(verificationMovement);
  // Preserve individually checked, unchanged later movements if reviewing an older statement.
  const later=new Map((a.checkedMovements??[]).filter(r=>r.date>date).map(r=>[r.id,r]));
  for(const row of accountLedger(s,accountId,stateDate(s))){
    const mov=verificationMovement(row);if(row.transaction.date>date&&sameMovement(mov,later.get(mov.id)))newChecks.push(mov);
  }
  return {a,review,newChecks};
}
export function saveAccountChecks(s,accountId,date,checkedIds){
  const {a,newChecks}=reviewedMovements(s,accountId,date,checkedIds);a.checkedMovements=newChecks;return a.checkedMovements;
}
export function verifyAccountBalance(s,accountId,date,actualBalance,checkedIds=[]){
  const {a,review,newChecks}=reviewedMovements(s,accountId,date,checkedIds);
  int(actualBalance,'Statement balance',true);
  ensure(actualBalance===review.balance,'The balances do not match. Review missing or incorrect transactions first; verification never adjusts balances.');
  a.checkedMovements=newChecks;
  a.verification={date,balance:actualBalance,currency:a.currency,opening:int(a.opening??0,'Opening balance',true),rows:review.rows.map(verificationMovement),recordedAt:new Date().toISOString()};
  return accountVerificationStatus(s,accountId);
}
function validateVerificationMovements(rows,cutoff){
  ensure(Array.isArray(rows),'Invalid account review movements.');
  const seen=new Set();
  for(const r of rows){
    ensure(r&&typeof r==='object'&&!Array.isArray(r),'Invalid account review movement.');
    nonempty(r.id,'Reviewed transaction ID');ensure(!seen.has(r.id),'Duplicate reviewed transaction ID.');seen.add(r.id);
    dateObj(r.date);if(cutoff)ensure(r.date<=cutoff,'Verified movement after the statement date.');
    int(r.delta,'Reviewed movement',true);ensure(typeof r.stamp==='string'&&r.stamp.length>0,'Invalid reviewed transaction snapshot.');
  }
}
function validateAccountVerification(a){
  if(a.checkedMovements!==undefined)validateVerificationMovements(a.checkedMovements);
  if(a.verification===undefined)return;
  const v=a.verification;
  ensure(v&&typeof v==='object'&&!Array.isArray(v),'Invalid balance verification.');
  dateObj(v.date);curr(v.currency);int(v.opening,'Verified opening balance',true);int(v.balance,'Verified balance',true);
  ensure(typeof v.recordedAt==='string'&&Number.isFinite(Date.parse(v.recordedAt)),'Invalid verification timestamp.');
  validateVerificationMovements(v.rows,v.date);
  ensure(v.rows.every((r,i)=>i===0||r.date>=v.rows[i-1].date),'Invalid verified statement chronology.');
  ensure(int(v.opening+sum(v.rows.map(r=>r.delta)),'Verified statement balance',true)===v.balance,'Inconsistent verified balance.');
  // Missing or changed historical movements are not corrupt records: the saved
  // verification is historical evidence and is shown as requiring review.
}

export function validateState(s){
  ensure(s&&typeof s==='object'&&!Array.isArray(s),'Invalid backup.');
  ensure(s.version===VERSION,'Unsupported backup version.');
  ensure(s.settings&&typeof s.settings==='object','Missing settings.');
  const settings=s.settings;
  if(s.favouriteTransactions!==undefined)validateFavourites(s.favouriteTransactions);
  ensure(Number.isInteger(settings.payday)&&settings.payday>=1&&settings.payday<=31,'Invalid payday.');
  for(const key of ['expectedIncome','savingsTarget','carryover','buffer'])if(settings[key]!==undefined)int(settings[key],key);
  for(const key of ['plannedBillsTotal','flexibleSpendingLimit'])if(settings[key]!=null)int(settings[key],key);
  validateCurrencySettings(s);
  if(settings.privacy!==undefined)ensure(['standard','private'].includes(settings.privacy),'Invalid privacy option.');
  if(settings.defaultAccountId!==undefined)ensure(typeof settings.defaultAccountId==='string','Invalid default account.');
  if(settings.favoriteCategoryIds!==undefined)ensure(Array.isArray(settings.favoriteCategoryIds)&&settings.favoriteCategoryIds.length<=6&&settings.favoriteCategoryIds.every(id=>typeof id==='string'&&id.trim())&&new Set(settings.favoriteCategoryIds).size===settings.favoriteCategoryIds.length,'Invalid favourite categories.');
  if(settings.demoDate!==undefined){ensure(s.demo===true,'Demo date applies to demo data only.');dateObj(settings.demoDate);}
  if(s.demo!==undefined)ensure(typeof s.demo==='boolean','Invalid demo mode.');
  const accountIds=ids(s.accounts,'account'),catIds=ids(s.categories,'category'),billIds=ids(s.bills,'bill'),txIds=ids(s.transactions,'transaction');
  for(const a of s.accounts){
    nonempty(a.name,'Account name');curr(a.currency);int(a.opening??0,'Opening balance',true);
    if(a.fx!==undefined&&a.fx!=='')rateRatio(a.fx,a.currency);
    if(a.includeInSpendable!==undefined)ensure(typeof a.includeInSpendable==='boolean','Invalid spendable account flag.');
    if(a.note!==undefined)ensure(typeof a.note==='string'&&a.note.length<=1000,'Invalid account note.');
    validateAccountVerification(a);
  }
  for(const c of s.categories){
    nonempty(c.name,'Category name');
    ensure(Array.isArray(c.subcategories),'Subcategories must be a list.');
    if(c.spendingType!==undefined)ensure(['fixed','variable','discretionary','unclassified'].includes(c.spendingType),'Invalid category spending type.');
   if(c.defaultAccountId!==undefined)ensure(typeof c.defaultAccountId==='string','Invalid category default account.');
    const set=new Set();for(const ss of c.subcategories){const item=nonempty(ss,'Subcategory');ensure(!set.has(item.toLowerCase()),'Duplicate subcategory.');set.add(item.toLowerCase());}
  }
  validateIncomeCategories(s);
  for(const f of s.favouriteTransactions||[])normaliseIncomeClassification(s,{...f.template},f.template);
  validateTags(s.tags,100000);
  ensure(Array.isArray(s.payees)&&s.payees.every(p=>typeof p==='string'&&p.trim()),'Invalid payees.');
  function validateBudgets(value){
    ensure(value&&typeof value==='object'&&!Array.isArray(value),'Invalid budget.');
    for(const [id,total] of Object.entries(value)){ensure(catIds.has(id),'Budget refers to missing category.');int(total,'Category budget');}
  }
  validateBudgets(s.budgets);
  if(s.budgetPeriods!==undefined){
    ensure(s.budgetPeriods&&typeof s.budgetPeriods==='object'&&!Array.isArray(s.budgetPeriods),'Invalid budget periods.');
    for(const [start,plan] of Object.entries(s.budgetPeriods)){
      dateObj(start);ensure(plan&&typeof plan==='object','Invalid budget plan.');
      if(plan.budgets!==undefined)validateBudgets(plan.budgets);
      for(const key of ['expectedIncome','savingsTarget','carryover','buffer'])if(plan[key]!==undefined)int(plan[key],key);
      for(const key of ['plannedBillsTotal','flexibleSpendingLimit'])if(plan[key]!=null)int(plan[key],key);
    }
  }
  for(const b of s.bills)validateBill(s,b);
  ensure(s.billStatuses&&typeof s.billStatuses==='object'&&!Array.isArray(s.billStatuses),'Invalid occurrence status list.');
  function validateOccurrence(o,id){
    ensure(o&&typeof o==='object'&&o.id===id&&typeof o.billId==='string'&&o.id===occurrenceId(o.billId,o.dueDate),'Invalid occurrence snapshot.');
    dateObj(o.dueDate);nonempty(o.name,'Bill name');curr(o.currency);int(o.amount);ensure(o.amount>0,'Invalid planned amount.');
    requireFx(o.fx,[o.currency,findAcc(s,o.accountId).currency]);ensure(o.usdMinor===usdValue(o.amount,o.currency,o.fx),'Invalid recorded bill conversion.');
    ensure(accountIds.has(o.accountId)&&catIds.has(o.categoryId),'Bill refers to missing account/category.');
    if(o.subcategory)ensure(findCat(s,o.categoryId).subcategories.includes(o.subcategory),'Invalid occurrence subcategory.');
    ensure(['auto','manual'].includes(o.mode),'Invalid planned payment mode.');
    ensure(o.amountType===undefined||['fixed','variable'].includes(o.amountType),'Invalid planned bill amount type.');
    ensure(o.estimateMethod===undefined||['manual','average'].includes(o.estimateMethod),'Invalid planned estimate method.');
    if(o.amountType==='variable')ensure(o.mode==='manual'&&!o.autoRecordFrom&&o.kind!=='installment','Variable bill estimates cannot be automatically posted.');
    if(o.estimateConfirmed!==undefined){ensure(o.amountType==='variable'&&o.estimateConfirmed===true,'Invalid confirmed estimate.');int(o.estimateBaseAmount,'Original estimate');ensure(o.estimateBaseAmount>0,'Invalid original estimate.');}
    if(o.autoRecordFrom!==undefined){dateObj(o.autoRecordFrom);ensure(o.mode==='auto','Invalid automatic recording snapshot.');}
    if(o.futureAuto!==undefined)ensure(o.futureAuto===true&&o.mode==='auto'&&o.autoRecordFrom&&o.dueDate>=o.autoRecordFrom,'Invalid future automatic snapshot.');
    if(o.matchWindow!==undefined)ensure(Number.isInteger(o.matchWindow)&&o.matchWindow>=0&&o.matchWindow<=7,'Invalid occurrence matching window.');
    if(o.kind!==undefined)ensure(['repeat','subscription','installment'].includes(o.kind),'Invalid occurrence recurrence type.');
  }
  for(const [id,o] of Object.entries(s.occurrenceSnapshots??{}))validateOccurrence(o,id);
  const linkedIds=new Set(),feeParents=new Set();
  for(const t of s.transactions){
    validateTags(t.tags);
    const normal=normaliseEntry(s,t,t);
    if(t.transferFeeOf){ensure(!feeParents.has(t.transferFeeOf),'Duplicate linked transfer fee.');feeParents.add(t.transferFeeOf);}
    if(t.allocations?.length)ensure(normal.categoryId===t.categoryId&&(normal.subcategory||'')===(t.subcategory||''),'Split primary category does not match allocations.');
    if(t.usdMinor!==undefined)ensure(t.usdMinor===normal.usdMinor,'Invalid historical currency conversion.');
    if(t.payments)ensure(t.accountAmount===normal.accountAmount&&t.payments.every((p,i)=>p.value===normal.payments[i].value),'Invalid saved split payments.');
    if(t.cashChange)ensure(t.cashChange.fx===normal.cashChange.fx&&t.accountAmount===normal.accountAmount,'Invalid saved cash change details.');
    if(!t.occurrenceId)ensure(!t.occurrence&&!t.nextVariableEstimate,'Unexpected bill snapshot on unlinked entry.');
    if(t.occurrenceId){
      ensure(!linkedIds.has(t.occurrenceId),'Duplicate bill payment.');linkedIds.add(t.occurrenceId);
      const o=t.occurrence??occurrenceRaw(s,t.occurrenceId);validateOccurrence(o,t.occurrenceId);
      ensure(!s.billStatuses[t.occurrenceId],'Paid bill cannot have another status.');
      if(t.nextVariableEstimate!==undefined){
        const estimate=t.nextVariableEstimate;
        ensure(o.amountType==='variable'&&estimate&&typeof estimate==='object'&&!Array.isArray(estimate),'Invalid next variable estimate.');
        dateObj(estimate.dueDate);curr(estimate.currency);int(estimate.amount,'Next estimate');
        ensure(estimate.dueDate>o.dueDate&&estimate.amount>0,'Invalid next variable estimate date or amount.');
      }
    }
    if(t.refundOf)ensure(txIds.has(t.refundOf),'Refund refers to missing expense.');
  }
  checkReceiptBudget(s);
  for(const [id,status] of Object.entries(s.billStatuses)){
    ensure(['skipped','failed'].includes(status),'Invalid bill status.');
    validateOccurrence(occurrenceRaw(s,id),id);
    ensure(!linkedIds.has(id),'Paid bill has another status.');
  }
  // Calculate balances and cycle totals to reject aggregate integer overflow.
  accountBalances(s,stateDate(s));derive(s,stateDate(s));
  return true;
}
let demoTemplate=null;
export function demoState(){
  if(demoTemplate)return copy(demoTemplate);
  const s=createState();s.demo=true;
  Object.assign(s.settings,{demoDate:'2026-12-28',expectedIncome:320000,savingsTarget:65000,fx:'89500'});
  const demoDate=s.settings.demoDate;
  // Eight fictional accounts, including actual LBP cash. IDs are stable and
  // distinct from bank and account names used in the user's personal ledger.
  const defs=[
    ['bank','Bank','bank','#3274b3','checking',160000,'USD'],
    ['card','Card account','card','#7950ae','checking',61600,'USD'],
    ['wallet','Wallet','wallet','#b7723b','cash',12600,'USD'],
    ['cash','Cash','wallet','#35835b','cash',20000,'USD'],
    ['savings','Savings','diamond','#b34f7e','savings',250000,'USD'],
    ['reserve','Reserve','bank','#977b2e','reserve',80000,'USD'],
    ['emergency','Emergency','diamond','#378a95','savings',35000,'USD'],
    ['demo-cash-lbp','Cash LBP','wallet','#8667ab','cash',13425000,'LBP']
  ];
  s.accounts=defs.map(([id,name,icon,color,kind,,currency])=>({id,name,icon,color,currency,kind,opening:0,includeInSpendable:!['savings','reserve'].includes(kind)}));
  const customCategories=[
    {id:'demo-pets',name:'Pets',icon:'other',color:'#946bb6',subcategories:['Food','Vet','Supplies'],spendingType:'variable'},
    {id:'demo-transport',name:'Transport',icon:'fuel',color:'#6899a7',subcategories:['Taxi','Parking','Maintenance'],spendingType:'variable'},
    {id:'demo-gifts',name:'Gifts',icon:'other',color:'#ba6c8d',subcategories:['Birthday','Holiday','Occasion'],spendingType:'discretionary'},
    {id:'demo-leisure',name:'Entertainment',icon:'other',color:'#77965e',subcategories:['Cinema','Books','Outings'],spendingType:'discretionary'}
  ];
  s.categories.push(...customCategories);
  s.categories.find(c=>c.id==='personal').subcategories.push('Barber','Wellness');
  s.categories.find(c=>c.id==='bills').subcategories.push('Mobile','Insurance','Bank fees','Memberships');
  s.incomeCategories=[
    {id:'demo-salary',name:'Salary',subcategories:['Monthly salary','Bonus']},
    {id:'demo-freelance',name:'Freelance',subcategories:['Project work','Consulting']},
    {id:'demo-extra',name:'Other income',subcategories:['Interest','Occasional income']}
  ];
  const cats=['groceries','dining-out','fuel','home','health','personal'];
  const limits=[35000,20000,20000,15000,15000,15000];
  s.budgets=Object.fromEntries(cats.map((c,i)=>[c,limits[i]]));
  const post=e=>addTransaction(s,{currency:'USD',accountId:'bank',...e});
  const recurring=(id,name,amount,day,start,categoryId,subcategory,extra={})=>({
    id,name,payee:name,amount,day,start,categoryId,subcategory,mode:'manual',accountId:'bank',currency:'USD',frequency:'monthly',kind:'repeat',active:true,...extra
  });
  const auto=(start)=>({mode:'auto',autoRecordFrom:start});
  s.bills=[
    recurring('rent','Rent',90000,28,'2026-01-28','home','Rent'),
    recurring('internet','Internet',4500,2,'2026-01-02','bills','Internet'),
    recurring('netflix','Netflix',1600,4,'2026-01-04','personal','Subscriptions',{kind:'subscription',accountId:'card',...auto('2026-01-04')}),
    recurring('utilities','Utilities',8900,12,'2026-01-12','home','Utilities',{amountType:'variable',estimateMethod:'manual'}),
    recurring('demo-building','Demo Building Maintenance',5500,5,'2026-01-05','home','Maintenance',{amountType:'variable',estimateMethod:'manual'}),
    recurring('demo-mobile','Demo Mobile Plan',2500,8,'2026-01-08','bills','Mobile',{accountId:'card',...auto('2026-01-08')}),
    recurring('demo-insurance','Demo Insurance Premium',8000,15,'2026-01-15','bills','Insurance'),
    recurring('demo-bankfee','Demo Bank Monthly Fee',400,20,'2026-01-20','bills','Bank fees',auto('2026-01-20')),
    recurring('demo-cloud','Demo Cloud Storage',600,13,'2026-01-13','personal','Subscriptions',{kind:'subscription',accountId:'card',...auto('2026-01-13')}),
    recurring('demo-gym','Demo Fitness Club',3200,18,'2026-01-18','bills','Memberships',{kind:'subscription',accountId:'card'}),
    recurring('demo-music','Demo Music Service',1200,9,'2026-01-09','personal','Subscriptions',{kind:'subscription',accountId:'card',...auto('2026-01-09')}),
    recurring('demo-domain','Demo Domain Renewal',2400,14,'2026-01-14','bills','Memberships',{kind:'subscription',frequency:'yearly',accountId:'card',...auto('2026-01-14')}),
    recurring('demo-quarterly','Demo Quarterly Service',6000,10,'2026-03-10','home','Maintenance',{frequency:'custom',interval:{count:3,unit:'months'}}),
    recurring('demo-cleaning','Demo Cleaning Service',1800,6,'2026-01-06','home','Maintenance',{frequency:'custom',interval:{count:2,unit:'weeks'},accountId:'cash'}),
    recurring('demo-carservice','Demo Vehicle Service',12000,3,'2026-03-03','demo-transport','Maintenance',{frequency:'custom',interval:{count:6,unit:'months'}}),
    recurring('demo-membership','Demo Annual Library',5500,10,'2026-11-10','demo-leisure','Books',{kind:'subscription',frequency:'yearly'}),
    recurring('demo-laptop','Demo Laptop Installments',7500,16,'2026-04-16','home','Appliances',{kind:'installment',accountId:'card',installmentPlan:{total:50000,firstAmount:12500,regularAmount:7500,finalAmount:7500,remainingCount:5}}),
    recurring('demo-phone','Demo Phone Installments',6500,17,'2026-08-17','personal','Subscriptions',{kind:'installment',accountId:'card',installmentPlan:{total:45000,firstAmount:12000,regularAmount:6500,finalAmount:7000,remainingCount:5}})
  ];
  const salary=(id,date,amount,subcategory='Monthly salary')=>post({id,date,type:'income',amount,payee:'Demo employer',incomeCategoryId:'demo-salary',incomeSubcategory:subcategory});
  salary('salary-current','2026-12-27',300000);
  salary('salary-current-bonus','2026-12-27',15000,'Bonus');
  post({id:'demo-current-freelance',date:'2026-12-28',type:'income',amount:5000,payee:'Demo Studio',incomeCategoryId:'demo-freelance',incomeSubcategory:'Project work'});
  payOccurrence(s,'rent@2026-12-28',{id:'rent-current',date:'2026-12-27'});
  const payees=['Demo supermarket','Demo cafe','Demo fuel station','Demo home shop','Demo pharmacy','Demo retailer'];
  const subcats=['Supermarket','Coffee','Petrol','Maintenance','Pharmacy','Clothes'];
  const current=[3200,1800,1400,500,300,200],prior=[4300,2500,2000,500,300,200];
  cats.forEach((c,i)=>{
    post({id:'current-'+i,type:'expense',date:'2026-12-28',amount:current[i],categoryId:c,subcategory:subcats[i],payee:payees[i],accountId:i===0?'card':i===1?'wallet':'bank'});
    post({id:'prior-'+i,type:'expense',date:'2026-11-28',amount:prior[i],categoryId:c,subcategory:subcats[i],payee:payees[i],accountId:'bank'});
  });
  salary('salary-prior','2026-11-27',320000);
  payOccurrence(s,'rent@2026-11-28',{id:'rent-prior',date:'2026-11-27'});
  // Current period covers just two days; add purchases that are plausible in
  // those two days and give the dashboard meaningful category/subcategory detail.
  const currentExtras=[
    ['groceries','Market','Demo produce stand',1100,'cash'],
    ['dining-out','Restaurant','Demo bistro',2300,'card'],
    ['fuel','Diesel','Demo service station',2100,'bank'],
    ['home','Appliances','Demo appliance shop',1800,'card'],
    ['health','Doctor','Demo family clinic',900,'cash'],
    ['personal','Barber','Demo barber',2200,'wallet'],
    ['demo-pets','Food','Demo pet supply',1200,'card'],
    ['demo-transport','Parking','Demo car park',400,'demo-cash-lbp'],
    ['demo-gifts','Holiday','Demo gift boutique',1500,'card'],
    ['demo-leisure','Books','Demo bookshop',1300,'wallet']
  ];
  currentExtras.forEach(([categoryId,subcategory,payee,amount,accountId],i)=>post({
    id:'demo-current-extra-'+i,type:'expense',date:i%3===0?'2026-12-27':'2026-12-28',categoryId,subcategory,payee,accountId,
    ...(accountId==='demo-cash-lbp'?{currency:'LBP',amount:convertMoney(amount,'USD','LBP','89500'),fx:'89500'}:{amount}),...(subcategory==='Barber'?{tipAmount:200}:{})
  }));
  for(let m=0;m<=9;m++){
    const month=String(m+1).padStart(2,'0'),period='2026-'+month+'-27';
    salary('salary-hist-'+m,period,m<6?305000+(m%3)*9500:320000);
    payOccurrence(s,'rent@2026-'+month+'-28',{id:'rent-hist-'+m,date:period});
    cats.forEach((c,i)=>post({id:'hist-'+m+'-'+i,type:'expense',date:'2026-'+month+'-28',amount:prior[i]+(m+1)*100*(i+1),categoryId:c,subcategory:subcats[i],payee:payees[i]}));
    s.budgetPeriods[period]={budgets:Object.fromEntries(cats.map((c,i)=>[c,limits[i]+(m%3)*1000]))};
  }
  // Each full prior pay cycle has dozens of ordinary purchases distributed
  // across real civil dates, with stable deterministic amounts and payees.
  const shopping=[
    ['groceries','Supermarket','Demo supermarket',2800,'card',10],
    ['groceries','Market','Demo produce stand',1300,'cash',5],
    ['dining-out','Coffee','Demo cafe',600,'wallet',5],
    ['dining-out','Restaurant','Demo bistro',1900,'card',5],
    ['fuel','Petrol','Demo fuel station',3200,'bank',4],
    ['home','Maintenance','Demo hardware',2200,'bank',2],
    ['home','Utilities','Demo water supplier',1800,'cash',1],
    ['health','Pharmacy','Demo pharmacy',1600,'card',2],
    ['health','Doctor','Demo family clinic',3000,'cash',1],
    ['personal','Clothes','Demo retailer',2800,'card',2],
    ['personal','Barber','Demo barber',2000,'wallet',1],
    ['personal','Wellness','Demo Wellness',1500,'wallet',1],
    ['demo-pets','Food','Demo pet supply',2200,'card',2],
    ['demo-pets','Supplies','Demo pet supply',900,'cash',1],
    ['demo-transport','Taxi','Demo taxi service',700,'cash',2],
    ['demo-transport','Parking','Demo car park',500,'demo-cash-lbp',3],
    ['demo-gifts','Birthday','Demo gift boutique',2500,'card',1],
    ['demo-leisure','Cinema','Demo cinema',1200,'wallet',1],
    ['demo-leisure','Books','Demo bookshop',1600,'wallet',1],
    ['other','','Demo local shop',900,'cash',2]
  ];
  for(let m=0;m<=10;m++){
    const start='2026-'+String(m+1).padStart(2,'0')+'-27',cy=cycleFor(start,27);
    const fx=m<4?'89000':m<8?'90000':'89500';
    let i=0;
    for(const [categoryId,subcategory,payee,base,accountId,count] of shopping)for(let n=0;n<count;n++){
      const date=shiftDate(start,2+((i*7+m*3)%(cy.totalDays-2)));
      const amount=Math.max(100,base+((m*11+i*7)%9-4)*Math.round(base/9));
      post({id:'demo-daily-'+m+'-'+i,type:'expense',date,categoryId,subcategory,payee,accountId,
        ...(accountId==='demo-cash-lbp'?{currency:'LBP',amount:convertMoney(amount,'USD','LBP',fx),fx}:{amount}),...(subcategory==='Barber'?{tipAmount:200}:{})
      });i++;
    }
    // Diverse income streams, account funding, real exchange and savings
    // movements; none is presented as bank-synced or as an invented personal transaction.
    post({id:'demo-freelance-'+m,type:'income',date:shiftDate(start,11),amount:7500+(m%4)*2500,payee:'Demo Studio',incomeCategoryId:'demo-freelance',incomeSubcategory:m%2?'Consulting':'Project work'});
    post({id:'demo-interest-'+m,type:'income',date:shiftDate(start,17),amount:300+(m%4)*100,payee:'Demo Bank',incomeCategoryId:'demo-extra',incomeSubcategory:'Interest'});
    post({id:'demo-fund-card-'+m,type:'transfer',date:shiftDate(start,2),amount:72000,toAccountId:'card'});
    post({id:'demo-fund-wallet-'+m,type:'transfer',date:shiftDate(start,2),amount:8500,toAccountId:'wallet'});
    post({id:'demo-fund-cash-'+m,type:'transfer',date:shiftDate(start,2),amount:23000,toAccountId:'cash'});
    post({id:'demo-exchange-'+m,type:'transfer',date:shiftDate(start,3),amount:3000,toAccountId:'demo-cash-lbp',fx,toAmount:convertMoney(3000,'USD','LBP',fx)});
    post({id:'hist-save-'+m,type:'transfer',date:shiftDate(start,4),amount:30000+(m%4)*2500,toAccountId:'savings',savingsContribution:true});
    post({id:'demo-reserve-'+m,type:'transfer',date:shiftDate(start,5),amount:9000,toAccountId:'reserve'});
    post({id:'demo-emergency-'+m,type:'transfer',date:shiftDate(start,6),amount:4000,toAccountId:'emergency'});
    if(m%3===0){
      const id='demo-split-'+m,amount=6000;
      post({id,type:'expense',date:shiftDate(start,16),amount,accountId:'cash',categoryId:'groceries',subcategory:'Supermarket',payee:'Demo supermarket',allocations:[{categoryId:'groceries',subcategory:'Supermarket',amount:4500},{categoryId:'home',subcategory:'Maintenance',amount:1500}],payments:[{accountId:'cash',amount:4000},{accountId:'demo-cash-lbp',amount:convertMoney(2000,'USD','LBP',fx),fx}]});
      post({id:'demo-change-'+m,type:'expense',date:shiftDate(start,19),amount:1400,accountId:'cash',categoryId:'dining-out',subcategory:'Restaurant',payee:'Demo bistro',cashChange:{accountId:'demo-cash-lbp',tenderedAmount:2000,receivedAmount:convertMoney(600,'USD','LBP',fx)}});
    }
  }
  // Settle all historical recurring terms (including opted-in auto bills).
  // This avoids an unexpected first-open automatic posting. Manual examples
  // have realistic actual differences while fixed schedules retain their terms.
  for(const bill of s.bills.filter(b=>b.id!=='rent')){
    for(const o of occurrences(s,bill.start,demoDate,demoDate).filter(o=>o.billId===bill.id)){
      const amount=bill.id==='utilities'?o.amount+((Number(o.dueDate.slice(5,7))%4)-1)*600:o.amount;
      payOccurrence(s,o.id,{id:'demo-paid-'+o.id,date:o.dueDate,amount,...(bill.mode==='auto'?{autoRecorded:true}:{})});
    }
  }
  // Examples of completed, partial and outstanding insurance claims, ordinary
  // refunds, a linked transfer fee, and tagged occasions. All are fictional.
  for(const [i,date,amount,expected,received,receiptDate] of [
    [0,'2026-03-08',11000,8000,8000,'2026-04-05'],
    [1,'2026-06-11',15000,12000,8500,'2026-07-04'],
    [2,'2026-10-13',9500,6500,6500,'2026-11-02'],
    [3,'2026-12-16',12000,9000,0,null]
  ]){
    const e=post({id:'demo-claim-'+i,type:'expense',date,amount,accountId:'cash',categoryId:'health',subcategory:'Doctor',payee:'Demo specialist',reimbursementExpectedUSD:expected});
    if(received)post({id:'demo-claim-receipt-'+i,type:'refund',date:receiptDate,amount:received,refundOf:e.id,reimbursement:true,categoryId:'health',subcategory:'Doctor',payee:'Demo Health Insurer'});
  }
  const returnOriginal=post({id:'demo-return-original',type:'expense',date:'2026-08-14',amount:7800,categoryId:'personal',subcategory:'Clothes',payee:'Demo retailer'});
  post({id:'demo-return',type:'refund',date:'2026-08-20',amount:2800,refundOf:returnOriginal.id,categoryId:'personal',subcategory:'Clothes',payee:'Demo retailer'});
  const transfer=saveTransferWithFee(s,{id:'demo-withdrawal',type:'transfer',date:'2026-09-05',currency:'USD',accountId:'bank',toAccountId:'cash',amount:12000},{amount:200,categoryId:'bills',subcategory:'Bank fees',payee:'Demo Bank'});
  s.transactions.find(t=>t.transferFeeOf===transfer.id).id='demo-withdrawal-fee';
  post({id:'demo-occasion',type:'expense',date:'2026-02-14',amount:4500,categoryId:'demo-gifts',subcategory:'Occasion',payee:'Demo gift boutique',tags:['Valentine']});
  post({id:'demo-anniversary',type:'expense',date:'2026-07-19',amount:5200,categoryId:'dining-out',subcategory:'Restaurant',payee:'Demo bistro',tags:['Wedding Anniversary']});
  s.budgetPeriods['2026-11-27']={budgets:{...s.budgets}};
  s.budgetPeriods['2026-12-27']={budgets:{...s.budgets}};
  for(const c of s.categories){if(['groceries','fuel','health'].includes(c.id))c.spendingType='variable';else if(['dining-out','personal'].includes(c.id))c.spendingType='discretionary';else if(['home','bills'].includes(c.id))c.spendingType='fixed';}
  // Choose fictional opening balances, never negative or booked as income.
  // Retain the older current account targets where the denser ledger permits.
  const balances=accountBalances(s,demoDate);
  for(let i=0;i<defs.length;i++){
    const minimum=s.accounts[i].currency==='LBP'?895000:1000;
    const history=accountLedger(s,s.accounts[i].id,demoDate);
    const lowest=history.reduce((n,row)=>Math.min(n,row.balance),0);
    s.accounts[i].opening=Math.max(minimum-lowest,defs[i][5]-balances[i].balance);
  }
  // Stable fictional timestamps; independent callers get independent copies.
  for(const t of s.transactions){t.createdAt=t.date+'T12:00:00.000Z';t.updatedAt=t.createdAt;}
  validateState(s);demoTemplate=copy(s);return s;
}
