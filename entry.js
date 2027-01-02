import {tagKey,tagName,normaliseTags,listTags,inheritedTags} from './tags-data.js';
import * as core from './core.js';
import {favouriteStar} from './favourites.js';
import {addSubcategory,renameSubcategory,deleteSubcategory,addPayee,renamePayee,deletePayee} from './settings.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const copy=s=>structuredClone(s);
const today=ctx=>ctx.date||core.today();
const currencyDecimals=c=>core.currencyDecimals(c);
const hasPositiveAmount=(value,c)=>{try{return core.parseMoney(String(value||'0'),c)>0}catch{return false}};
const moneyInput=(n,c)=>core.currencyInput(n,c||'USD');
const money=(n,c,privacy)=>privacy?'••••':core.formatMoney(n,c);
const id=()=>core.uid();
const kinds={expense:'Expense',income:'Income',transfer:'Transfer',refund:'Refund',adjustment:'Adjustment'};
const palette=[
 ['#bdd7f6','#3274b3','Blue'],['#e6dcf9','#7950ae','Lavender'],
 ['#f8e2d1','#b7723b','Peach'],['#d9efe3','#35835b','Mint'],
 ['#f8dce9','#b34f7e','Rose'],['#f7edbe','#977b2e','Gold'],
 ['#d4eff1','#378a95','Teal'],['#e5def5','#8667ab','Lilac']
];
const accountTypes=[{id:'checking',name:'Bank'},{id:'cash',name:'Cash'},{id:'digital',name:'Digital wallet'},{id:'savings',name:'Savings'},{id:'card',name:'Credit card / independent prepaid card'},{id:'reserve',name:'Reserve'},{id:'other',name:'Other'}];
const iconText={bank:'Bank',wallet:'Wallet',card:'Card',cash:'Cash',diamond:'Savings',travel:'Travel',shield:'Reserve',other:'Other'};
const iconSVG={bank:'<path d="M3 8l9-5 9 5M4 9h16M6 11v7m6-7v7m6-7v7M3 21h18"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 10h18M15 15h4"/>',card:'<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 11h18m-6 4h3"/>',cash:'<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',diamond:'<path d="m12 2 10 10-10 10L2 12 12 2Z"/>',travel:'<path d="m3 10 18-5-7 16-3-7-8-4Zm8 4 7-7"/>',shield:'<path d="m12 2 8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6l8-4Z"/>',other:'<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',};
const picture=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+(iconSVG[k]||iconSVG.wallet)+'</svg>';
function colors(a){const p=palette.find(x=>x[0]===a.color||x[1]===a.color)||palette[Math.max(0,(a.colorIndex??0)%palette.length)];return p;}
function heading(title,sub='',back='Back'){return '<div class="pf-entry-head"><button class="pf-back" type="button" data-entry-back aria-label="'+esc(back)+'">‹ <span>'+esc(back)+'</span></button><h1>'+esc(title)+'</h1>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>';}
function options(items,chosen,placeholder='Choose…'){return (placeholder?'<option value="">'+esc(placeholder)+'</option>':'')+items.map(a=>'<option value="'+esc(a.id??a)+'" '+(String(a.id??a)===String(chosen)?'selected':'')+'>'+esc(a.name??a)+'</option>').join('')}
function error(el,msg){el.textContent=msg||'';el.hidden=!msg;if(msg)el.scrollIntoView?.({block:'nearest'});}
function label(text,control,help=''){return '<label class="pf-field"><span>'+text+'</span>'+control+(help?'<small>'+help+'</small>':'')+'</label>'}
// Preserve the editable calculator value. Style only the decimal digits in
// the visual mirror, without parsing, rounding or changing the stored amount.
function amountPresentation(value,c){
 const raw=String(value||('0'+(currencyDecimals(c)?'.'+'0'.repeat(currencyDecimals(c)):'')));
 const m=/^([0-9,]*[.])([0-9]*)$/.exec(raw);
 const whole=m?m[1]:raw,cents=m?m[2]:'';
 const units=Math.max(1,(whole.length+(c==='USD'?1:c.length)+cents.length*.72)*.70+.35);
 return {html:esc(whole)+(cents?'<span class="pf-amount-cents">'+esc(cents)+'</span>':''),units};
}
// Share the transaction typography with read-only prominent balances.
export function styledMoneyText(value){
 const raw=String(value),m=/^(.*\.)([0-9]+)$/.exec(raw);
 return m?esc(m[1])+'<span class="pf-amount-cents">'+esc(m[2])+'</span>':esc(raw);
}
function scopedFX(s,fx,oldCodes,newCodes,accountIds=[]){
 const old=core.foreignCurrencies(oldCodes),required=core.foreignCurrencies(newCodes);
 const rates=Object.fromEntries(required.map(c=>[c,(old.includes(c)&&(core.isFxMap(fx)||old.length===1)?core.fxRate(fx,c):'')||core.currencyRate(s,c,...accountIds)||'']));
 return required.length===0?1:required.length===1?rates[required[0]]:rates;
}
function fxInputs(fx,codes,prefix='fx',description='Actual exchange rate'){
 const required=core.foreignCurrencies(codes);
 return required.map(c=>label(description+' ('+esc(c)+' per $1 USD)','<input name="'+prefix+(required.length>1?c:'')+'" type="text" inputmode="decimal" required value="'+esc(core.fxRate(fx,c)??'')+'" placeholder="Enter the rate used">','Prefilled when available. Saved actual rates are never recalculated.')).join('');
}
function activeAccounts(s,include=[]){return s.accounts.filter(a=>(!a.archived&&a.active!==false)||include.includes(a.id))}
function activeCats(s,include=[]){return s.categories.filter(a=>(!a.archived&&a.active!==false)||include.includes(a.id))}
function dateSafe(v){return /^\d{4}-\d{2}-\d{2}$/.test(v||'')}
function occurrenceById(s,oid,ctxDate){if(!oid)return null;const m=String(oid).match(/\d{4}-\d{2}-\d{2}$/);const d=m?.[0]||ctxDate;const date=new Date(d+'T12:00:00Z');if(Number.isNaN(date.getTime()))return null;const start=new Date(date);start.setUTCDate(start.getUTCDate()-35);const end=new Date(date);end.setUTCDate(end.getUTCDate()+35);return core.occurrences(s,start.toISOString().slice(0,10),end.toISOString().slice(0,10)).find(o=>o.id===oid)||null;}
function txLabel(t){return t.payee||kinds[t.type]||'Transaction';}
// Evaluate only numbers and four arithmetic operators. Fractional results are
// rounded once to the transaction currency's smallest unit, not via floating point.
export function calculatorAmount(expression,currency='USD'){
 const raw=String(expression).trim().replace(/,/g,'').replace(/[×]/g,'*').replace(/[÷]/g,'/').replace(/[−]/g,'-');
 if(!/[+*/-]/.test(raw)){core.parseMoney(expression,currency);return String(expression).trim();}
 if(raw.length>100||!/^\d+(?:\.\d+)?(?:[+*/-]\d+(?:\.\d+)?)+$/.test(raw))throw Error('Complete the calculation before saving.');
 const parts=raw.match(/\d+(?:\.\d+)?|[+*/-]/g);
 const rat=str=>{const [a,b='']=str.split('.');return [BigInt(a+b),10n**BigInt(b.length)]};
 const combine=([a,b],[c,d],op)=>{if(op==='/'&&c===0n)throw Error('Cannot divide by zero.');return op==='*'?[a*c,b*d]:op==='/'?[a*d,b*c]:op==='+'?[a*d+c*b,b*d]:[a*d-c*b,b*d]};
 let term=rat(parts[0]),total=[0n,1n],last='+';
 for(let i=1;i<parts.length;i+=2){const op=parts[i],next=rat(parts[i+1]);if(op==='*'||op==='/')term=combine(term,next,op);else{total=combine(total,term,last);term=next;last=op;}}
 const [n,d]=combine(total,term,last),scale=10n**BigInt(currencyDecimals(currency));
 if(n<0n)throw Error('Amount cannot be negative.');
 const result=(n*scale*2n+d)/(2n*d);
 if(result>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Amount is too large.');
 const digits=currencyDecimals(currency),base=10n**BigInt(digits);return String(result/base)+(digits&&result%base?'.'+String(result%base).padStart(digits,'0'):'');
}
const cog='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="m9.5 2.5h5l.5 2.7 1.5.9 2.6-.9 2.5 4.3-2.1 1.8v1.4l2.1 1.8-2.5 4.3-2.6-.9-1.5.9-.5 2.7h-5L9 18.8l-1.5-.9-2.6.9L2.4 14.5l2.1-1.8v-1.4L2.4 9.5l2.6-4.3 2.6.9L9 5.2z"/><circle cx="12" cy="12" r="3.2"/></svg>';
const categoryGlyphs={home:'<path d="M2 11l10-8 10 8M5 10v11h14V10M10 21v-7h4v7"/>',food:'<path d="M5 2v8m-3-8v6a3 3 0 0 0 6 0V2M5 10v12M18 2c-5 4-5 12 0 10v10M18 2v10"/>',fuel:'<rect x="3" y="3" width="12" height="18" rx="2"/><path d="M6 6h6v6H6m9 2h3v-3l3 3v6h-3"/>',heart:'<path d="M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5Z"/>',bag:'<path d="M5 8h14l2 13H3L5 8M9 8V6a3 3 0 0 1 6 0v2"/>',gift:'<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M3 12h18m-9-4v13m0-13C4 8 3 2 8 3c3 1 4 5 4 5Zm0 0c8 0 9-6 4-5-3 1-4 5-4 5Z"/>'};
Object.assign(categoryGlyphs,{
 restaurant:'<path d="M4 18h16M3 21h18M5 15a7 7 0 0 1 14 0M12 5V3"/>',
 health:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="M9 6V3h6v3m-3 4v7m-3-3.5h6"/>',
 personal:'<path d="M8 3 3 7l3 6 3-2v10h6V11l3 2 3-6-5-4a4 4 0 0 1-8 0Z"/>',
 bill:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Zm3 5h8m-8 5h8"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 transfer:'<path d="M3 8h17m-5-5 5 5-5 5M21 16H4m5-5-5 5 5 5"/>',
 adjust:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="#fff"/><circle cx="16" cy="12" r="2" fill="#fff"/><circle cx="10" cy="18" r="2" fill="#fff"/>',
 verify:'<path d="m12 3 8 4v5c0 4-3 7-8 9-5-2-8-5-8-9V7l8-4Z"/><path d="m8 12 3 3 5-6"/>',
 edit:'<path d="m4 15 11-11 5 5L9 20H4v-5Z"/><path d="m13 6 5 5"/>',
 income:'<path d="M12 3v12m-5-5 5 5 5-5M4 21h16"/>',
 refund:'<path d="M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2"/>',
 change:'<circle cx="12" cy="12" r="9"/><path d="M15 8h-5a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H9m3-11v14"/>'
});
const categoryIcon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+(categoryGlyphs[k]||iconSVG[k]||iconSVG.wallet)+'</svg>';
const calculatorKeys=['C','÷','×','⌫','7','8','9','−','4','5','6','+','1','2','3','=','currency','0','.','save'];

// Read and optionally downsize photos locally; data is never transmitted.
const receiptTypeForName=type=>({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'})[type];
export async function prepareReceiptFile(file){
 if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>20*1024*1024)throw Error('Choose an image or PDF smaller than 20 MB.');
 let bytes=new Uint8Array(await file.arrayBuffer()),type=core.detectReceiptType(bytes);
 if(!type)throw Error('Choose a JPEG, PNG, WebP image or PDF. For HEIC photos, export as JPEG first.');
 if(bytes.length>core.MAX_RECEIPT_BYTES&&type==='application/pdf')throw Error('PDF receipts must be 512 KB or smaller. Choose a compressed copy.');
 if(bytes.length>core.MAX_RECEIPT_BYTES){
   if(typeof document==='undefined')throw Error('Choose an image smaller than 512 KB.');
   const url=URL.createObjectURL(new Blob([bytes],{type}));let img;
   try{
     img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('This image could not be opened.'));image.src=url;});
     if(!img.naturalWidth||!img.naturalHeight)throw Error('This image could not be opened.');
     const canvas=document.createElement('canvas');
     let max=1800;
     for(let i=0;i<6;i++){
       const factor=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
       canvas.width=Math.max(1,Math.round(img.naturalWidth*factor));canvas.height=Math.max(1,Math.round(img.naturalHeight*factor));
       const context=canvas.getContext('2d');if(!context)throw Error('Could not resize this image.');
       context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(img,0,0,canvas.width,canvas.height);
       const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.82-i*0.065));
       if(blob?.size&&blob.size<=core.MAX_RECEIPT_BYTES){bytes=new Uint8Array(await blob.arrayBuffer());type='image/jpeg';break;}
       max=Math.floor(max*0.82);
     }
   }finally{URL.revokeObjectURL(url);}
   if(bytes.length>core.MAX_RECEIPT_BYTES)throw Error('Could not reduce the image enough. Choose a smaller photo.');
 }
 let binary='';for(let offset=0;offset<bytes.length;offset+=16384)binary+=String.fromCharCode(...bytes.subarray(offset,offset+16384));
 const base=String(file.name||'Receipt').replace(/[\x00-\x1f\x7f/\\]/g,'_').replace(/\.[^.]*$/,'').trim().slice(0,150)||'Receipt';
 return core.validateReceiptAttachment({name:base+'.'+receiptTypeForName(type),type,size:bytes.length,data:btoa(binary)});
}
function receiptBlob(receipt){
 const r=core.validateReceiptAttachment(receipt);
 return new Blob([Uint8Array.from(atob(r.data),c=>c.charCodeAt(0))],{type:r.type});
}
function downloadReceipt(receipt){
 const url=URL.createObjectURL(receiptBlob(receipt)),a=document.createElement('a');
 a.href=url;a.download=receipt.name;a.rel='noopener';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function previewReceipt(receipt){
 if(receipt.type==='application/pdf'){downloadReceipt(receipt);return;}
 const url=URL.createObjectURL(receiptBlob(receipt)),dialog=document.createElement('dialog'),image=document.createElement('img'),title=document.createElement('h2'),close=document.createElement('button');
 dialog.className='pf-receipt-preview';title.textContent=receipt.name;image.src=url;image.alt='Receipt preview';close.type='button';close.className='pf-primary';close.textContent='Close';close.onclick=()=>dialog.close();
 dialog.append(title,image,close);dialog.addEventListener('close',()=>{URL.revokeObjectURL(url);dialog.remove();},{once:true});document.body.append(dialog);dialog.showModal();
}
export function incomeEntryContext(s,{date,payee='',excludeId}={}){
 const cycle=core.cycleFor(date,s.settings.payday),rows=s.transactions.filter(t=>t.type==='income'&&t.date>=cycle.start&&t.date<=date);
 const received=rows.reduce((n,t)=>n+core.usdMinor(t),0),expected=s.budgetPeriods?.[cycle.start]?.expectedIncome??s.settings.expectedIncome??0;
 const last=payee?s.transactions.filter(t=>t.type==='income'&&t.id!==excludeId&&t.date<=date&&core.payeeKey(t.payee)===core.payeeKey(payee)).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||'').localeCompare(a.createdAt||''))[0]:null;
 return {received,expected,outstanding:expected>0?Math.max(0,expected-received):null,last:last||null};
}
export function refundEntryContext(s,expense,excludeId){
 const original=core.usdMinor(expense);
 // Include all posted returns, including reimbursements, exactly as the ledger cap does.
 const prior=s.transactions.filter(t=>t.type==='refund'&&t.refundOf===expense.id&&t.id!==excludeId).reduce((n,t)=>n+core.usdMinor(t),0);
 return {original,prior,remaining:Math.max(0,original-prior)};
}
function confirmCategoryBudget(root,info,privacy,finish){
 if(!info.warnings.length&&!info.newShortfall&&!info.globalOver){finish();return;}
 const value=n=>privacy?'••••':core.formatMoney(n,'USD');
 const messages=info.warnings.map(x=>x.name+': '+value(x.over)+' over its estimate.');
 if(info.newShortfall)messages.push('Your unallocated reserve cannot cover all extra spending.');
 if(info.globalOver)messages.push('Overall spending cap exceeded by '+value(info.globalOver)+'.');
 // Non-DOM callers cannot display an app dialog; the interactive browser always does.
 if(!globalThis.document?.createElement){if(globalThis.window?.confirm?.(messages.join('\n')+'\nSave anyway?')!==false)finish();return;}
 if(root.querySelector('[data-category-warning-dialog]'))return;
 const dialog=document.createElement('dialog');dialog.className='pf-payee-dialog pf-recurrence-dialog pf-category-warning-dialog';dialog.dataset.categoryWarningDialog='';dialog.setAttribute('aria-labelledby','category-warning-title');
 const reserveNote=info.reserve.shortfall?'Plan shortfall: '+value(info.reserve.shortfall):'Unallocated reserve remaining: '+value(info.reserve.remaining);
 dialog.innerHTML='<form class="v-form" data-category-warning-form><header><h2 id="category-warning-title">Spending warning</h2><button type="button" data-budget-warning-cancel aria-label="Close">×</button></header><div class="pf-recurrence-body"><p class="pf-inline-note">This transaction exceeds your planned allocation.</p>'+info.warnings.map(x=>'<div class="pf-category-warning-row"><strong>'+esc(x.name)+'</strong><p>'+esc(value(x.spent))+' spent of '+esc(value(x.limit))+' estimated</p><b>'+esc(value(x.over))+' over</b></div>').join('')+(info.globalOver?'<p class="pf-category-warning-text">Overall spending cap exceeded by '+esc(value(info.globalOver))+'.</p>':'')+'<p class="'+(info.reserve.shortfall?'pf-category-warning-text':'pf-inline-note')+'">'+esc(reserveNote)+'</p><p class="pf-inline-note">You can still save this expense. Your category estimates will not change.</p><p role="alert" data-error></p></div><footer><button type="button" class="pf-secondary" data-budget-warning-cancel>Cancel</button><button type="submit" class="pf-primary">Save anyway</button></footer></form>';
 root.append(dialog);
 const close=()=>{if(dialog.open)dialog.close();dialog.remove();};
 dialog.querySelectorAll('[data-budget-warning-cancel]').forEach(b=>b.onclick=close);
 dialog.addEventListener('cancel',ev=>{ev.preventDefault();close();});
 dialog.querySelector('form').onsubmit=ev=>{ev.preventDefault();const submit=dialog.querySelector('[type=submit]');submit.disabled=true;try{close();finish();}catch(e){const err=root.querySelector('.pf-entry-error');if(err)error(err,e.message||'Could not save transaction.');}};
 dialog.showModal();
}
// The actual debit and confirmed next estimate are committed together.
function confirmVariablePayment(root,next,transaction,finish){
 const proposal=transaction&&core.nextVariableBillEstimate(next,transaction.id);
 if(!proposal){finish();return;}
 if(root.querySelector('[data-next-estimate-dialog]'))return;
 const dialog=document.createElement('dialog');dialog.className='pf-payee-dialog pf-recurrence-dialog pf-next-estimate-dialog';dialog.dataset.nextEstimateDialog='';dialog.setAttribute('aria-labelledby','next-estimate-title');
 const source=proposal.method==='average'?'Average of '+proposal.count+' actual payment'+(proposal.count===1?'':'s'):proposal.method==='confirmed'?'Previously confirmed for this date':proposal.method==='manual'?'From your manual estimate':'From your initial estimate';
 const date=new Date(proposal.dueDate+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 dialog.innerHTML='<form class="v-form" data-next-estimate-form><header><h2 id="next-estimate-title">Next bill estimate</h2><button type="button" data-next-estimate-cancel aria-label="Close">×</button></header><div class="pf-recurrence-body"><div class="pf-next-estimate-summary"><span>'+esc(proposal.name)+'</span><p>Actual payment: <strong>'+esc(core.formatMoney(transaction.amount,transaction.currency))+'</strong></p><p>Next due: <strong>'+esc(date)+'</strong></p></div><div class="pf-next-estimate-suggestion"><small>'+esc(source)+'</small><strong>'+esc(core.formatMoney(proposal.amount,proposal.currency))+'</strong></div>'+label('Next estimate ('+esc(proposal.currency)+')','<input name="nextEstimate" inputmode="decimal" required value="'+esc(moneyInput(proposal.amount,proposal.currency))+'">')+'<p class="pf-inline-note">Accept the suggested amount or enter your own. This applies only to the next bill.</p><p role="alert" data-error></p></div><footer><button type="button" class="pf-secondary" data-next-estimate-cancel>Cancel</button><button type="submit" class="pf-primary">Confirm</button></footer></form>';
 root.append(dialog);
 const form=dialog.querySelector('form'),close=()=>{if(dialog.open)dialog.close();dialog.remove();};
 dialog.querySelectorAll('[data-next-estimate-cancel]').forEach(b=>b.onclick=close);
 dialog.addEventListener('cancel',ev=>{ev.preventDefault();close();});
 form.onsubmit=ev=>{
  ev.preventDefault();if(!form.reportValidity())return;
  const submit=form.querySelector('[type=submit]');submit.disabled=true;
  try{
   const amount=core.parseMoney(form.elements.namedItem('nextEstimate').value,proposal.currency);
   core.confirmNextVariableEstimate(next,transaction.id,proposal.dueDate,amount);
   finish();
   if(dialog.isConnected)close();
  }catch(e){submit.disabled=false;dialog.querySelector('[data-error]').textContent=e.message||'Could not save the payment.';}
 };
 dialog.showModal();
}
export function renderEntry(root,ctx,opts={}){
 const s=ctx.state, asof=today(ctx);
 const original=opts.transactionId?s.transactions.find(t=>t.id===opts.transactionId):null;
 if(original?.transferFeeOf)return renderEntry(root,ctx,{...opts,transactionId:original.transferFeeOf,openedFee:true});
 const existingFee=original?.type==='transfer'?s.transactions.find(t=>t.transferFeeOf===original.id):null;
 const favTemplate=!original&&opts.favoriteId?core.favouriteTemplate(s,opts.favoriteId):null;
 const template=favTemplate||(!original&&opts.duplicateFrom?s.transactions.find(t=>t.id===opts.duplicateFrom&&['expense','income','transfer'].includes(t.type)):null);
 if((opts.duplicateFrom||opts.favoriteId)&&!template){root.innerHTML=heading(opts.favoriteId?'Favourite not found':'Transaction not found')+'<p class="pf-entry-note">Choose a saved expense, income or transfer to use as a new entry.</p>';root.querySelector('[data-entry-back]').onclick=()=>ctx.closeEntry();return;}

 const occurrenceId=opts.occurrenceId||original?.occurrenceId;
 const occ=occurrenceById(s,occurrenceId,asof);
 const bill=occ?s.bills.find(b=>b.id===occ.billId):null;
 if(opts.transactionId&&!original){root.innerHTML=heading('Transaction not found')+'<p class="pf-entry-note">This record may have been removed.</p>';root.querySelector('[data-entry-back]').onclick=()=>ctx.closeEntry();return;}
 if(occurrenceId&&!occ&&!original){root.innerHTML=heading('Scheduled bill not found')+'<p class="pf-entry-note">Check the bill schedule before recording payment.</p>';root.querySelector('[data-entry-back]').onclick=()=>ctx.closeEntry();return;}
 if(occ?.transactionId&&!original){ctx.openEntry({transactionId:occ.transactionId});return;}
 const linkedExpenseId=opts.refundOf||original?.refundOf;
 let src=linkedExpenseId?s.transactions.find(t=>t.id===linkedExpenseId):null;
 const reimbursement=original?.reimbursement===true||(!original&&opts.reimbursement===true&&!!src);
 if((opts.reimbursement||original?.reimbursement)&&src?.type!=='expense'){root.innerHTML=heading('Original expense not found')+'<p class="pf-entry-note">Reopen the original expense before recording a reimbursement.</p>';root.querySelector('[data-entry-back]').onclick=()=>ctx.closeEntry();return;}
 const claim=original?.type==='expense'?core.reimbursementClaim(s,original.id,asof):reimbursement&&src?core.reimbursementClaim(s,src.id,asof):null;
 // View-only privacy does not prevent entry, but prefilled amounts are shown
 // only after deliberately revealing the edit form.
 if(ctx.privacy&&!opts.revealPrivate&&(original||occ||src||template)){
   root.innerHTML='<section class="pf-entry">'+heading('Private mode','Recorded amounts are hidden. Reveal them only if you want to edit or verify this record.','Back')+'<button type="button" class="pf-primary" data-reveal-entry>Reveal amounts to edit</button></section>';
   root.querySelector('[data-entry-back]').onclick=()=>ctx.closeEntry();
   root.querySelector('[data-reveal-entry]').onclick=()=>renderEntry(root,ctx,{...opts,revealPrivate:true});return;
 }
 let type=original?.type||(occ?'expense':template?.type||opts.type||'expense');
 if(!kinds[type])type='expense';
 const firstAcc=core.defaultAccount(s,{categoryId:type==='expense'?opts.categoryId:undefined,incomeCategoryId:type==='income'?opts.incomeCategoryId:undefined})||activeAccounts(s,[original?.accountId,src?.accountId,bill?.accountId])[0];
 const templateAccount=template&&activeAccounts(s).find(a=>a.id===template.accountId);
 const templateCat=template&&activeCats(s).find(a=>a.id===template.categoryId);
 const initialSource=!!src;
 let splitSource=!!src?.allocations?.length;
 let sourceParts=splitSource?[...new Map(core.transactionAllocations(src).map(a=>[JSON.stringify([a.categoryId,a.subcategory]),a])).values()]:[];
 const existingParts=original?core.transactionAllocations(original):[];
 const splitRows=splitSource?sourceParts.map(a=>({categoryId:a.categoryId,subcategory:a.subcategory||'',amount:moneyInput(existingParts.filter(b=>b.categoryId===a.categoryId&&(b.subcategory||'')===(a.subcategory||'')).reduce((n,b)=>n+b.amount,0)||null,original?.currency||src.currency)})):
  (original?.allocations||template?.allocations)?.map(a=>({categoryId:template&&!activeCats(s).some(c=>c.id===a.categoryId)?'':a.categoryId,subcategory:template&&!activeCats(s).find(c=>c.id===a.categoryId)?.subcategories?.includes(a.subcategory)?'':a.subcategory||'',amount:moneyInput(a.amount,original?.currency||template.currency)}))||null;

 let model={
  type,date:original?.date||opts.date||asof,
  accountId:original?.accountId||opts.accountId||(reimbursement?'':src?.accountId||occ?.accountId||bill?.accountId||templateAccount?.id||(favTemplate?'':firstAcc?.id)||''),
  currency:original?.currency||occ?.currency||src?.currency||template?.currency||s.accounts.find(a=>a.id===(opts.accountId||occ?.accountId||firstAcc?.id))?.currency||'USD',
  accountAmount:(original||favTemplate)?.accountAmount!=null?moneyInput((original||favTemplate).accountAmount,s.accounts.find(a=>a.id===(original||favTemplate).accountId)?.currency):'',direction:original?.direction||'increase',
  toAccountId:original?.toAccountId||opts.toAccountId||(template&&activeAccounts(s).some(a=>a.id===template.toAccountId)?template.toAccountId:''), amount:original?moneyInput(original.amount,original.currency):occ?moneyInput(occ.amount,occ.currency):template?moneyInput(template.amount,template.currency):opts.carryoverTransfer&&s.accounts.find(a=>a.id===opts.accountId)?.currency==='USD'?moneyInput(opts.carryoverTransfer,'USD'):'',
  toAmount:(original||favTemplate)?.toAmount!=null?moneyInput((original||favTemplate).toAmount,s.accounts.find(a=>a.id===(original||favTemplate).toAccountId)?.currency):'',
  fx:original?.fx??(occ?core.defaultFxFor(s,[occ.currency,s.accounts.find(a=>a.id===occ.accountId)?.currency],[occ.accountId],occ.fx,[occ.currency,s.accounts.find(a=>a.id===occ.accountId)?.currency]):favTemplate?core.defaultFxFor(s,[favTemplate.currency,s.accounts.find(a=>a.id===favTemplate.accountId)?.currency,s.accounts.find(a=>a.id===favTemplate.toAccountId)?.currency],[favTemplate.accountId,favTemplate.toAccountId],favTemplate.fx,[favTemplate.currency,s.accounts.find(a=>a.id===favTemplate.accountId)?.currency,s.accounts.find(a=>a.id===favTemplate.toAccountId)?.currency]):''),categoryId:original?.categoryId||src?.categoryId||occ?.categoryId||bill?.categoryId||opts.categoryId||templateCat?.id||'',
  subcategory:original?.subcategory||src?.subcategory||occ?.subcategory||bill?.subcategory||opts.subcategory||(templateCat?.subcategories.includes(template.subcategory)?template.subcategory:'')||'',payee:original?(original.payee||''):(reimbursement?'':src?.payee||occ?.payee||bill?.payee||occ?.name||template?.payee||''),
  note:original?.note||template?.note||'',knownBill:!!(original?.fixed||template?.fixed||opts.knownBill),refundOf:original?.refundOf||src?.id||'',savingsContribution:original?.savingsContribution||favTemplate?.savingsContribution||false,carryoverSavings:!!(original?.carryoverSavings||opts.carryoverTransfer),
  withTransferFee:!!(existingFee||favTemplate?.transferFee),feeAmount:moneyInput((existingFee||favTemplate?.transferFee)?.amount,(existingFee||favTemplate?.transferFee)?.currency||'USD'),feeCategoryId:(existingFee||favTemplate?.transferFee)?.categoryId||'',feeSubcategory:(existingFee||favTemplate?.transferFee)?.subcategory||'',feePayee:(existingFee||favTemplate?.transferFee)?.payee||'',
  tipAmount:moneyInput((original||favTemplate)?.tipAmount,(original||favTemplate)?.currency||'USD'),cashChange:!!(original?.cashChange||favTemplate?.cashChange&&activeAccounts(s).some(a=>a.id===favTemplate.cashChange.accountId)),changeAccountId:(original||favTemplate)?.cashChange?.accountId||'',changeTender:moneyInput((original||favTemplate)?.cashChange?.tenderedAmount,(original||favTemplate)?.currency||'USD'),changeReceived:moneyInput((original||favTemplate)?.cashChange?.receivedAmount,(original||favTemplate)?.cashChange?.receivingCurrency||s.accounts.find(a=>a.id===(original||favTemplate)?.cashChange?.accountId)?.currency||'LBP'),changeRate:(original||favTemplate)?.cashChange?.fx||'',
  payments:(original?.payments||template?.payments)?.map(p=>({accountId:original||activeAccounts(s).some(a=>a.id===p.accountId)?p.accountId:'',amount:moneyInput(p.amount,s.accounts.find(a=>a.id===p.accountId)?.currency||'USD'),fx: original?(p.fx===1?'':p.fx):core.defaultFxFor(s,[s.accounts.find(a=>a.id===p.accountId)?.currency,template?.currency],[p.accountId,template?.accountId],p.fx,[s.accounts.find(a=>a.id===p.accountId)?.currency,template?.currency])}))||null,
  tags:[...(original?.tags||template?.tags||[])],tagSearch:'',
  reimbursementExpected:moneyInput((original||favTemplate)?.reimbursementExpectedUSD,'USD'),split:splitRows
 };
 // Every entry starts with a real account and date when one is available.
 if(!model.accountId||!activeAccounts(s,[original?.accountId]).some(a=>a.id===model.accountId))model.accountId=firstAcc?.id||'';
 if(model.payments?.length)model.payments[0].accountId=model.accountId;
 if(!dateSafe(model.date))model.date=asof;
 let receiptDraft=copy(original?.receipts||[]),receiptBusy=false,currentReceiptForm=null,readReceiptForm=null;
 model.incomeCategoryId=original?.incomeCategoryId||opts.incomeCategoryId||template?.incomeCategoryId||'';
 if(!original&&!core.incomeCategories(s).some(c=>c.id===model.incomeCategoryId&&!c.archived))model.incomeCategoryId='';
 model.incomeSubcategory=original?.incomeSubcategory||opts.incomeSubcategory||template?.incomeSubcategory||'';
 if(!core.incomeCategories(s).find(c=>c.id===model.incomeCategoryId)?.subcategories.includes(model.incomeSubcategory))model.incomeSubcategory='';
 const recurrenceEligible=()=>model.type==='expense'&&!occ&&!src&&!original?.occurrenceId&&!model.split&&!model.payments;
 // Explicit account choices (including linked bills and favourites) are never
 // overwritten by subsequent category selection within the same draft.
 let accountExplicit=!!(original||occ||src||template||opts.accountId),currencyExplicit=!!(original||occ||src||template);
 function applyCategoryDefault(){
  if(accountExplicit||model.payments||model.cashChange||!['expense','income'].includes(model.type))return;
  const selected=core.defaultAccount(s,{categoryId:model.type==='expense'?model.categoryId:undefined,incomeCategoryId:model.type==='income'?model.incomeCategoryId:undefined});
  if(!selected||selected.id===model.accountId)return;
  const previous=s.accounts.find(a=>a.id===model.accountId);
  model.accountId=selected.id;
  if(previous?.currency!==selected.currency){
   if(!currencyExplicit&&!String(model.amount||'').trim())model.currency=selected.currency;
   model.accountAmount='';model.fx='';
  }
 }
 let calculatorEvaluated=false;
  let activePopup='',noteSnapshot='',knownBillSnapshot=false,detailStage=null;
  const stagedKeys=['split-category','split-payment','cash-change','transfer-fee'];
  const optionValue=(m,k)=>k==='split-category'?m.split:k==='split-payment'?m.payments:k==='cash-change'?m.cashChange:m.withTransferFee;
  const beginDetail=k=>{if(stagedKeys.includes(k)&&detailStage?.key!==k)detailStage={key:k,before:copy(model)};};
  const optionCommitted=k=>!!optionValue(detailStage?.key===k?detailStage.before:model,k);
 const candidates=occ&&!original?core.existingBillExpenses(s,occ.id,asof):[];
 const lockKind=!!(original||occ||src||['adjustment','transfer'].includes(type));
 const title=original?'Edit '+(reimbursement?'reimbursement':kinds[type].toLowerCase()):reimbursement?'Record reimbursement':occ?(occ.mode==='auto'?'Verify charge':'Mark bill paid'):src?'Record a refund':type==='adjustment'?'Adjust balance':type==='transfer'?'Transfer':'New transaction';
 function draw(){
  const shownSplit=optionCommitted('split-category'),shownPayments=optionCommitted('split-payment'),shownCashChange=optionCommitted('cash-change');
  const showRecurring=model.type==='expense'&&!occ&&!src&&!original?.occurrenceId&&!shownSplit&&!shownPayments;
  const acct=s.accounts.find(a=>a.id===model.accountId),dest=s.accounts.find(a=>a.id===model.toAccountId);
  const mainAccountId=detailStage?.key==='split-payment'&&!shownPayments?detailStage.before.accountId:model.accountId;
  const native=acct?.currency||'USD';
  const c=['transfer','adjustment'].includes(model.type)?native:model.currency||native;
  const cx=model.type==='transfer'&&dest&&dest.currency!==c;
  const fxCodes=core.foreignCurrencies(c,...(!model.payments?[native]:[]),...(model.type==='transfer'&&dest?[dest.currency]:[]));
  const needFX=fxCodes.length>0;
  if(needFX&&(!model.fx||fxCodes.length>1&&!core.isFxMap(model.fx)))model.fx=core.defaultFxFor(s,fxCodes,[model.accountId,model.toAccountId,...(model.payments||[]).map(p=>p.accountId)]);
  if(needFX&&fxCodes.length===1&&core.isFxMap(model.fx))model.fx=core.fxRate(model.fx,fxCodes[0])||core.currencyRate(s,fxCodes[0],model.accountId,model.toAccountId);

  const cats=activeCats(s,[model.categoryId,...(model.split||[]).map(a=>a.categoryId)]);
  const cat=cats.find(a=>a.id===model.categoryId);
  const incomeCats=core.incomeCategories(s).filter(c=>!c.archived||c.id===original?.incomeCategoryId),incomeCat=incomeCats.find(c=>c.id===model.incomeCategoryId);
  const categoryBudget=!ctx.privacy&&cat&&!shownSplit&&model.type==='expense'?core.derive(s,asof).categories.find(x=>x.id===cat.id):null;
  const feeCats=activeCats(s,[existingFee?.categoryId]);
  if(model.withTransferFee&&!model.feeCategoryId){const prior=s.transactions.filter(t=>t.transferFeeOf&&t.accountId===model.accountId&&feeCats.some(c=>c.id===t.categoryId)).sort((a,b)=>b.date.localeCompare(a.date))[0];const bank=feeCats.find(c=>/^bank(?:ing)?$/i.test(c.name));model.feeCategoryId=prior?.categoryId||bank?.id||'';model.feeSubcategory=prior?.subcategory||bank?.subcategories?.find(v=>/^withdrawal fee$/i.test(v))||'';if(!model.feePayee)model.feePayee=prior?.payee||'';}
  if(model.withTransferFee&&!model.feePayee&&acct)model.feePayee=acct.name.replace(new RegExp('\\s+'+acct.currency+'$','i'),'');
  const changeEligible=model.type==='expense'&&c===native&&!model.payments;
  const changeAccounts=activeAccounts(s,[original?.cashChange?.accountId]).filter(a=>a.currency!==native);
  if(model.cashChange&&!changeAccounts.some(a=>a.id===model.changeAccountId)){model.changeAccountId='';const cash=changeAccounts.filter(a=>a.kind==='cash');if(cash.length===1)model.changeAccountId=cash[0].id;else if(changeAccounts.length===1)model.changeAccountId=changeAccounts[0].id;}
  const changeCurrency=changeAccounts.find(a=>a.id===model.changeAccountId)?.currency||'';
  if(model.cashChange&&changeCurrency&&!model.changeRate)model.changeRate=core.cashChangeDefaultRate(s,native,changeCurrency,model.accountId,model.changeAccountId);
  const compact=false;
  const standard=['expense','income','refund'].includes(model.type);
  const recurrenceReady=(amount,category)=>{try{return !!(category&&core.parseMoney(calculatorAmount(String(amount||'0'),c),c)>0)}catch{return false}};
  const recurrenceHint='Enter the amount and choose a category first.';
  const income=model.type==='income';
  const subScroll=root.innerHTML?root.querySelector('.pf-subchips')?.scrollTop||0:0;
  const sub=((income?incomeCat:cat)?.subcategories||[]).map(x=>typeof x==='string'?{id:x,name:x}:{id:x.id||x.name,name:x.name||x.id});
  const subValue=income?model.incomeSubcategory:model.subcategory;
  const subOrdered=[...sub].sort((a,b)=>Number(b.id===subValue)-Number(a.id===subValue));
  const miniIcon=(path)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
  const listIcon=miniIcon('<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>');
  const noteIcon=miniIcon('<path d="M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8M8 12h6"/>');
  const tagIcon=miniIcon('<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1.2"/>');
  const repeatIcon=miniIcon('<path d="M20 8A8 8 0 0 0 6 5L3 9m0 0h5M3 9V4M4 16a8 8 0 0 0 14 3l3-4m0 0h-5m5 0v5"/>');
  const clipIcon=miniIcon('<path d="M8 12l7-7a3 3 0 0 1 4 4l-9 9a5 5 0 0 1-7-7l9-9M7 14l8-8"/>');
  const payees=core.uniquePayees(s.payees||[]).sort((a,b)=>a.localeCompare(b));
  const suggestedKeys=new Set(payees.map(core.payeeKey));
  const sameCurrencyTransfer=model.type==='transfer'&&!!dest&&!cx;
  const history=s.transactions.filter(t=>t.type===model.type&&t.payee&&suggestedKeys.has(core.payeeKey(t.payee))).sort((a,b)=>b.date.localeCompare(a.date));
  const matchesCategory=t=>!model.categoryId||core.transactionAllocations(t).some(a=>a.categoryId===model.categoryId);
  const recent=reimbursement?[]:core.uniquePayees([...history.filter(matchesCategory),...history.filter(t=>!matchesCategory(t))].map(t=>t.payee)).slice(0,5);
  const lastPaid=model.type==='expense'&&!shownSplit&&!ctx.privacy?core.lastPaidExpense(s,{payee:model.payee,categoryId:model.categoryId,subcategory:model.subcategory||'',date:dateSafe(model.date)&&model.date<asof?model.date:asof,excludeId:original?.id}):null;
  const shortDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',...(d.slice(0,4)!==asof.slice(0,4)?{year:'numeric'}:{}),timeZone:'UTC'});
  const lastTip=model.type==='expense'&&model.payee&&!ctx.privacy?s.transactions.filter(t=>t.type==='expense'&&t.id!==original?.id&&t.tipAmount>0&&core.payeeKey(t.payee)===core.payeeKey(model.payee)&&t.date<=asof).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||'').localeCompare(a.createdAt||''))[0]:null;
  const splitLabel=model.split?'Split allocations':'Category allocations';
  const distinctAllocationCategories=rows=>new Set(rows.map(a=>a.categoryId)).size===rows.length;
  const splitHtml=model.type==='expense'||model.type==='refund'&&splitSource
   ?'<div class="pf-form-card pf-split-card"><div class="pf-split-heading"><h2>'+splitLabel+'</h2>'+''+'</div>'
    +(model.split?'<p class="pf-entry-note">'+(splitSource?'Allocate the actual receipt to the original categories. Leave unused allocations blank.':'Choose a different category for each allocation. The next row unlocks when money remains.')+'</p>'
    +model.split.map((a,i)=>'<div class="pf-split-row"><div class="pf-split-row-head"><strong>Allocation '+(i+1)+'</strong>'+(!splitSource&&model.split.length>2?'<button type="button" class="pf-split-remove" data-split-remove="'+i+'" aria-label="Remove allocation '+(i+1)+'">×</button>':'')+'</div>'
      +label('Category','<select name="splitCategory'+i+'" '+(splitSource?'disabled':'required')+'>'+options(splitSource?cats:cats.filter(x=>x.id===a.categoryId||!model.split.some((q,j)=>j!==i&&q.categoryId===x.id)),a.categoryId)+'</select>')
      +label('Subcategory','<select name="splitSubcategory'+i+'" '+(splitSource?'disabled':'')+'>'+options(s.categories.find(c=>c.id===a.categoryId)?.subcategories||[],a.subcategory||'','None')+'</select>')
      +label('Amount '+esc(c),'<input name="splitAmount'+i+'" type="text" inputmode="decimal" '+(splitSource?'':'required')+' placeholder="0" value="'+esc(a.amount)+'">')+(i>0&&i===model.split.length-1?'<button type="button" class="pf-secondary" data-split-fill="'+i+'">Use remaining amount</button>':'')+'</div>').join('')
    +(!splitSource?'<button type="button" class="pf-secondary" data-split-add>+ Add allocation</button>':'')
    +'<p class="pf-split-total" data-split-total aria-live="polite"></p>':'')+'</div>':'';

  const paymentAccounts=activeAccounts(s,(original?.payments||[]).map(p=>p.accountId));
  const paymentHtml=model.type==='expense'&&model.payments?'<div class="pf-payment-card pf-form-card">'+
    (model.payments?'<p class="pf-entry-note">Enter each payment in order; the next row unlocks when money remains. One expense, separate account debits.</p>'+model.payments.map((p,i)=>{
      const a=s.accounts.find(x=>x.id===p.accountId),cur=a?.currency||c,cross=cur!==c;
      if(cross&&(!p.fx||core.foreignCurrencies(cur,c).length>1&&!core.isFxMap(p.fx)))p.fx=core.defaultFxFor(s,[cur,c],[p.accountId,model.accountId]);
      return '<div class="pf-split-row"><div class="pf-split-row-head"><strong>Payment '+(i+1)+'</strong>'+(i>0&&model.payments.length>2?'<button type="button" class="pf-split-remove" data-payment-remove="'+i+'" aria-label="Remove payment '+(i+1)+'">×</button>':'')+'</div>'+
        label('Account','<select name="paymentAccount'+i+'" required>'+options(paymentAccounts.filter(x=>x.id===p.accountId||!model.payments.some(q=>q.accountId===x.id)).map(x=>({...x,name:x.name+' · '+x.currency})),p.accountId)+'</select>')+
        label('Paid · '+esc(cur),'<input name="paymentAmount'+i+'" type="text" inputmode="decimal" required value="'+esc(p.amount)+'" placeholder="0">')+
        (cross?fxInputs(p.fx,[cur,c],'paymentFx'+i,'Actual rate'):'')+(i>0&&i===model.payments.length-1?'<button type="button" class="pf-secondary" data-payment-fill="'+i+'">Use remaining amount</button>':'')+'</div>';
    }).join('')+(model.payments.length<paymentAccounts.length?'<button type="button" class="pf-secondary" data-payment-add>+ Add payment account</button>':'')+
    '<p class="pf-split-total" data-payment-total aria-live="polite"></p>':'')+'</div>':'';
  const knownTags=listTags(s),inherited=src&&model.type==='refund'?inheritedTags(s,{type:'refund',refundOf:src.id}):[];
  const selectedKeys=new Set([...model.tags,...inherited].map(tagKey));
  const suggestions=knownTags.filter(t=>!selectedKeys.has(tagKey(t)));
  const tagHtml='<div class="pf-form-card pf-tags-entry"><h2>Tags <span class="pf-optional">optional</span></h2>'+
   '<p class="pf-entry-note">Group related transactions without changing their category, payee or accounts.</p>'+
   (model.tags.length?'<div class="pf-tag-chips">'+model.tags.map(t=>'<button type="button" class="selected" data-tag-remove="'+esc(t)+'" aria-label="Remove tag '+esc(t)+'">'+esc(t)+' ×</button>').join('')+'</div>':'')+
   (inherited.length?'<p class="pf-entry-note">Inherited from the original expense: '+esc(inherited.join(' · '))+'</p>':'')+
   '<div class="pf-tag-search-row"><input name="tagSearch" type="search" autocomplete="off" aria-label="Search or create tags" maxlength="80" placeholder="Search or create a tag…" value="'+esc(model.tagSearch)+'"><button type="button" class="pf-secondary" data-tag-add>Add</button></div>'+
   '<div class="pf-tag-chips pf-tag-suggestions">'+suggestions.map(t=>'<button type="button" data-tag-pick="'+esc(t)+'"'+(tagKey(t).includes(tagKey(model.tagSearch))?'':' hidden')+'>+ '+esc(t)+'</button>').join('')+'</div></div>';
  const contextDate=dateSafe(model.date)&&model.date<=asof?model.date:asof;
  const ctxMoney=n=>esc(money(n,'USD',ctx.privacy));
  const metric=(label,value)=>'<div><small>'+label+'</small><strong>'+value+'</strong></div>';
  function incomeCard(){
   const x=incomeEntryContext(s,{date:contextDate,payee:model.payee,excludeId:original?.id});
   return '<div class="pf-form-card pf-entry-context" data-income-context><h2>Income this cycle</h2><div class="pf-context-metrics two">'+metric('Received',ctxMoney(x.received))+metric('Still expected',x.outstanding===null?'Not set':ctxMoney(x.outstanding))+'</div><div class="pf-context-last"><span>Last received'+(model.payee?' from this source':'')+'</span><strong>'+(x.last?esc(money(x.last.amount,x.last.currency,ctx.privacy))+' · '+esc(shortDate(x.last.date)):model.payee?'No previous income':'Choose a payee')+'</strong></div></div>';
  }
  function refundCard(){
   const x=src?refundEntryContext(s,src,original?.id):null;
   return '<div class="pf-form-card pf-entry-context" data-refund-context><div class="pf-context-head"><h2>'+(reimbursement?'Original expense':'Refund details')+'</h2>'+(!reimbursement&&src?'<button type="button" class="pf-context-link" data-refund-link>Change</button>':'')+'</div>'+
     (src?'<div class="pf-context-source"><strong>'+esc(txLabel(src))+'</strong><small>'+esc(shortDate(src.date))+' · '+esc(s.categories.find(c=>c.id===src.categoryId)?.name||'Expense')+'</small></div><div class="pf-context-metrics">'+metric('Original · USD',ctxMoney(x.original))+metric('Other returns',ctxMoney(x.prior))+metric('Refundable · USD',ctxMoney(x.remaining))+'</div>'+(!reimbursement?'<button type="button" class="pf-context-unlink" data-refund-unlink>Remove link</button>':''):'<button type="button" class="pf-entry-action pf-context-link-button" data-refund-link>'+miniIcon('<path d="M10 13l4-4m-6 6-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 2 2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(2 1) scale(.85)"/>')+'Link original expense</button><p class="pf-entry-note">Optional. Link a purchase to track refunds against it, or save a standalone refund.</p>')+(splitSource?'<button type="button" class="pf-entry-action" data-open-entry-popup="split-category">Edit allocations</button>':'')+'</div>';
  }
  function amountCard(){
   const a=amountPresentation(model.amount,c),budget=standard&&categoryBudget?.limitConfigured?categoryBudget:null;
   const percent=budget?.limit>0?Math.max(0,Math.round(budget.spent/budget.limit*100)):null;
   const total=budget?core.formatMoney(budget.spent,'USD')+' / '+core.formatMoney(budget.limit,'USD'):'';
   const desc=budget?cat.name+' · '+core.formatMoney(budget.spent,'USD')+' spent of '+core.formatMoney(budget.limit,'USD')+' budget':'';
   const ring=budget?'<div class="pf-amount-budget" title="'+esc(desc)+'" role="img" aria-label="'+esc(desc+(percent===null?'':' · '+percent+'% used'))+'"><div class="pf-amount-ring" style="--budget-progress:'+Math.min(100,percent??0)+'%"><b>'+esc(percent===null?'—':percent>999?'999%+':percent+'%')+'</b></div><small>'+esc(total)+'</small></div>':'';
   return '<div class="pf-amount-card pf-calc-amount pf-amount-dashboard'+(!standard?' pf-amount-standalone':'')+'">'+label(esc(kinds[model.type].toUpperCase())+' AMOUNT','<div class="pf-calc-display" data-amount-display style="--amount-units:'+a.units+'"><span class="pf-amount-currency">'+esc(c==='USD'?'$':c)+'</span><div class="pf-amount-edit"><span data-amount-preview aria-hidden="true">'+a.html+'</span><input name="amount" id="pf-amount" type="text" inputmode="none" autocomplete="off" required aria-label="Amount '+esc(c)+'" placeholder="0'+(currencyDecimals(c)?'.'+'0'.repeat(currencyDecimals(c)):'')+'" value="'+esc(model.amount)+'"></div></div>')+ring+(!standard?'<p>'+(model.type==='transfer'?'Enter the transfer principal. Include transfer fee records any additional charge.':'Use only to reconcile a balance discrepancy, not ordinary income or spending.')+'</p>':'')+'</div>';
  }
  const detailPopup=(key,title,body,remove='')=>'<dialog class="pf-entry-popup pf-detail-popup" data-entry-popup="'+key+'" aria-label="'+esc(title)+'"><header><h2>'+esc(title)+'</h2><button type="button" data-popup-'+(stagedKeys.includes(key)?'cancel':'done')+'="'+key+'" aria-label="Close">×</button></header><div class="pf-detail-popup-body">'+body+'<p class="pf-entry-error" data-detail-error="'+key+'" role="alert" hidden></p></div><footer>'+(remove?'<button type="button" class="pf-secondary" data-option-remove="'+key+'">'+esc(remove)+'</button>':'')+'<button type="button" class="pf-primary" data-popup-done="'+key+'">Done</button></footer></dialog>';
  root.innerHTML='<section class="pf-entry pf-calculator-entry pf-redesigned-entry'+(standard?' pf-standard-entry':'')+(original?' pf-edit-transaction':'')+(!original&&!occ&&!initialSource&&!favTemplate&&standard?' pf-fresh-entry':'')+'"><header class="pf-transaction-header"><button type="button" data-entry-back aria-label="'+(original||occ?'Back':'Cancel')+'">‹</button><h1>'+esc(title)+'</h1><button type="button" class="pf-entry-action pf-receipt-button'+(receiptDraft.length?' filled':'')+'" data-open-entry-popup="receipt">'+clipIcon+'Receipt'+(receiptDraft.length?' · '+receiptDraft.length:'')+'</button>'+(original&&core.canFavourite(original)?favouriteStar(s,original,'data-favourite-entry'):'')+'</header>'
  +(!lockKind?'<div class="pf-kind-tabs" role="group" aria-label="Transaction type">'+['expense','income','refund'].map(k=>'<button type="button" class="'+(k===model.type?'selected':'')+'" data-kind="'+k+'" aria-pressed="'+(k===model.type)+'">'+kinds[k]+'</button>').join('')+'</div>':'')
  +(opts.openedFee?'<p class="pf-entry-note">This fee belongs to the transfer below. Both are edited together.</p>':'')
  
  +(favTemplate?'<div class="pf-favourite-draft">★ Favourite · New transaction. Review the amount, account, and any exchange rate before saving.</div>':'')
  +(occ?'<div class="pf-entry-alert"><strong>'+esc(occ.name||bill?.name)+'</strong><span>Scheduled due '+esc(occ.dueDate)+' · '+(occ.amountType==='variable'?'Estimated ':'')+esc(money(occ.amount,occ.currency,ctx.privacy))+'</span><small>'+(occ.mode==='auto'?'This bank charge has not necessarily happened. Verify the actual amount, date and account before posting.':'Record what was actually paid, including any date or amount change.')+'</small></div>':'')
  +'<form class="pf-entry-form" novalidate>'
  +(candidates.length?'<div class="pf-form-card"><h2>Already recorded?</h2><p class="pf-entry-note">Select the existing expense if this bill was already entered. Linking it will not add another debit.</p>'+label('Existing expense','<select name="existingExpense">'+options(candidates.map(t=>({id:t.id,name:(t.likelyMatch?'Likely match · ':'')+t.date+' · '+txLabel(t)+' · '+money(t.amount,t.currency,ctx.privacy)+' · '+(s.accounts.find(a=>a.id===t.accountId)?.name||'Account')})),model.existingExpense,'Choose an existing expense…')+'</select>')+'<button class="pf-secondary" type="button" data-link-existing>Use existing expense</button></div>':'')
  +amountCard()
  +(standard?'<div class="pf-form-card pf-unified-category"><div class="pf-entry-cols"><div class="pf-field pf-category-select">'+(income?label('Category','<select name="incomeCategoryId" aria-label="Income category">'+options(incomeCats,model.incomeCategoryId,'Choose…')+'</select>'):shownSplit?'<span>Category</span><div class="pf-entry-readonly">Split categories</div>':label('Category','<select name="categoryId" aria-label="Category" required'+(reimbursement?' disabled':'')+'>'+options(cats,model.categoryId)+'</select>'))+'</div>'+((!['transfer','adjustment'].includes(model.type)?'<div class="pf-payee-card"><div class="pf-field"><span>'+'Payee'+'</span><button type="button" class="pf-payee-select" data-payee-picker aria-label="Choose '+(model.type==='income'||reimbursement?'payer':'payee')+'">'+esc(model.payee||'Choose payee…')+'<span aria-hidden="true">⌄</span></button><input name="payee" type="text" hidden value="'+esc(model.payee)+'"></div>'+((lastPaid||lastTip)?'<p class="pf-last-tip pf-payee-history">'+(lastPaid?'Last paid '+esc(core.formatMoney(lastPaid.amount,lastPaid.currency))+' · '+esc(shortDate(lastPaid.date)):'')+(lastPaid&&lastTip?' <span aria-hidden="true">·</span> ':'')+(lastTip?'Last tip: '+esc(core.formatMoney(lastTip.tipAmount,lastTip.currency))+' · '+esc(shortDate(lastTip.date)):'')+'</p>':'')+(!original&&!occ&&!src&&recent.length?'<div class="pf-recent" hidden><span>Recent payees</span><div>'+recent.map(p=>'<button type="button" data-recent="'+esc(p)+'">'+esc(p)+'</button>').join('')+'</div></div>':'')+'</div>':''))+'</div>'+
    '<div class="pf-unified-sub"><strong>Subcategory</strong>'+((income?incomeCat:cat)&&!shownSplit?'<select name="'+(income?'incomeSubcategory':'subcategory')+'" aria-label="Subcategory" class="pf-sub-select"'+(reimbursement?' disabled':'')+'>'+options(sub,subValue,'None')+'</select><div class="pf-subchips" role="group" aria-label="Subcategories">'+subOrdered.map(x=>'<button type="button" aria-pressed="'+(x.id===subValue)+'" class="'+(x.id===subValue?'selected':'')+'" data-sub-chip="'+esc(x.id)+'"'+(reimbursement?' disabled':'')+'>'+esc(x.name)+'</button>').join('')+(sub.length?'':'<small>No subcategories yet</small>')+'</div>':'<div class="pf-subchips"><small>'+(shownSplit?'See allocations':'Choose category first')+'</small></div>')+
    (!reimbursement&&!shownSplit?'<button type="button" class="pf-subgear" data-sub-picker aria-label="All subcategories">'+listIcon+'</button>':'')+'</div></div>':'')
  +'<div class="pf-form-card pf-account-fields"><div class="pf-account-date">'+(shownPayments?label('Account','<div class="pf-entry-readonly" data-split-account-summary>Split accounts</div><input name="accountId" type="hidden" value="'+esc(model.accountId)+'">'):label(reimbursement?'Receiving account':model.type==='transfer'?'From account':'Account','<select name="accountId" required>'+options(activeAccounts(s,[mainAccountId]).map(a=>({...a,name:a.name+' · '+a.currency})),mainAccountId,'')+'</select>'))+label(occ?'Actual payment date':'Transaction date','<input name="date" type="date" required max="'+esc(asof)+'" value="'+esc(model.date)+'">')+'</div>'
  +'</div>'+(standard?detailPopup('currency','Transaction currency',
  (!['transfer','adjustment'].includes(model.type)?label('Transaction currency','<select name="currency">'+options(core.availableCurrencies(s),c,'')+'</select>'):'')
  +(c!==native&&!model.payments?label('Actual amount posted to account · '+esc(native),'<input name="accountAmount" type="text" inputmode="decimal" required placeholder="Amount debited or credited" value="'+esc(model.accountAmount)+'">','Enter the amount actually posted to the account. This preserves the bank’s real transaction value.'):'')
  +(needFX?fxInputs(model.fx,fxCodes):'')): '<div class="pf-entry-advanced-account">'
  +(model.type==='adjustment'?label('Direction','<select name="direction">'+options([{id:'increase',name:'Increase balance'},{id:'decrease',name:'Decrease balance'}],model.direction,'')+'</select>'):'')
  +(model.type==='transfer'?label('To account','<select name="toAccountId" required>'+options(activeAccounts(s,[model.toAccountId]).filter(a=>a.id!==model.accountId).map(a=>({...a,name:a.name+' · '+a.currency})),model.toAccountId)+'</select>'):'')
  +(cx?label('Received amount · '+esc(dest.currency),'<input name="toAmount" type="text" inputmode="decimal" required placeholder="Amount credited" value="'+esc(model.toAmount)+'">','Enter the actual amount credited to the other account.'):sameCurrencyTransfer?'<p class="pf-inline-note">Both accounts have the same currency, so the received amount matches the transfer.</p>':'')
  +(model.type==='transfer'&&model.carryoverSavings?'<p class="pf-entry-note">Move carryover to savings. This does not count toward the current cycle’s desired savings target.</p>':model.type==='transfer'&&dest&&!['savings','reserve'].includes(acct?.kind)&&['savings','reserve'].includes(dest.kind)?'<p class="pf-entry-note">Counts toward this cycle’s savings target.</p>':'')
  +(needFX?fxInputs(model.fx,fxCodes):'')
  +'</div>')
  +(model.type==='expense'?'<div class="pf-split-switches"><button type="button" class="pf-entry-action'+(optionCommitted('split-category')?' filled':'')+'" data-split-toggle aria-pressed="'+optionCommitted('split-category')+'">'+miniIcon('<path d="M5 4v4a5 5 0 0 0 5 5h9m-4-4 4 4-4 4M5 20v-4a5 5 0 0 1 5-5"/>')+'Split category</button>'+
  (!shownCashChange&&(paymentAccounts.length>=2||shownPayments)?'<label class="pf-entry-action pf-highlight-toggle'+(optionCommitted('split-payment')?' filled':'')+'"><input name="splitPayment" aria-label="Split payment across accounts" type="checkbox" '+(model.payments?'checked':'')+'> Split payment</label>':'')+
  (model.type==='expense'&&c===s.accounts.find(a=>a.id===mainAccountId)?.currency&&!shownPayments&&(activeAccounts(s,[original?.cashChange?.accountId]).some(a=>a.currency!==c)||shownCashChange)?'<label class="pf-entry-action pf-highlight-toggle'+(optionCommitted('cash-change')?' filled':'')+'"><input name="cashChange" type="checkbox" '+(model.cashChange?'checked':'')+'> Change received</label>':'')+'</div>':'')
  +(model.split?detailPopup('split-category','Split category',splitHtml,splitSource?'':'Remove split'):'')+(model.payments?detailPopup('split-payment','Split payment',paymentHtml,'Remove split'):'')+(changeEligible&&model.cashChange?detailPopup('cash-change','Change received','<div class="pf-form-card pf-cash-change'+(model.cashChange?' expanded':'')+'">'+(model.cashChange?'<p class="pf-entry-note">The calculator is the actual expense. Enter the cash you handed over and the change received in a different currency.</p>'+label('Change receiving account','<select name="changeAccountId" required>'+options(changeAccounts.map(a=>({...a,name:a.name+' · '+a.currency})),model.changeAccountId)+'</select>')+'<div class="pf-account-date">'+label(native+' cash tendered','<input name="changeTender" type="text" inputmode="decimal" required value="'+esc(model.changeTender)+'">')+label('Change received'+(changeCurrency?' · '+changeCurrency:''),'<input name="changeReceived" type="text" inputmode="decimal" required '+(!changeCurrency?'disabled ':'')+'value="'+esc(model.changeReceived)+'">')+'</div>'+label(changeCurrency?'Exchange rate ('+changeCurrency+' per 1 '+native+')':'Exchange rate','<input name="changeRate" type="text" inputmode="decimal" '+(!changeCurrency?'disabled ':'')+'value="'+esc(model.changeRate)+'" placeholder="Default or actual rate">','Actual received change determines the actual rate.')+'<button type="button" class="pf-secondary pf-change-calc" data-change-calculate '+(!changeCurrency?'disabled':'')+'>Calculate change from rate</button>'+'<p data-change-preview class="pf-reconcile-preview" aria-live="polite"></p>':'')+'</div>','Remove change'):'')
  +(model.type==='expense'?'<div class="pf-form-card pf-inline-extras"><div class="pf-inline-amount'+(hasPositiveAmount(model.tipAmount,c)?' filled':'')+'" data-tip-row><label for="pf-tip">Tip included<small>Part of expense amount · '+esc(c)+'</small></label><input id="pf-tip" name="tipAmount" type="text" inputmode="none" readonly value="'+esc(model.tipAmount)+'" aria-describedby="pf-tip-warning"></div><p id="pf-tip-warning" data-tip-warning role="alert" hidden></p><div class="pf-inline-amount'+(hasPositiveAmount(model.reimbursementExpected,'USD')?' filled':'')+'" data-reimburse-row><button type="button" class="pf-inline-reimb" data-reimburse-full aria-pressed="'+hasPositiveAmount(model.reimbursementExpected,'USD')+'"><span>Reimbursable<small>Expected receipt · USD</small></span></button><input name="reimbursementExpected" aria-label="Expected reimbursement (USD)" type="text" inputmode="none" readonly value="'+esc(model.reimbursementExpected)+'"></div>'+(claim&&(claim.expected>0||claim.received>0)?'<div class="pf-reimbursement-summary"><div><small>Paid</small><strong>'+esc(money(claim.paid,'USD',ctx.privacy))+'</strong></div><div><small>Received</small><strong>'+esc(money(claim.received,'USD',ctx.privacy))+'</strong></div><div><small>Outstanding</small><strong>'+esc(money(claim.outstanding,'USD',ctx.privacy))+'</strong></div><div><small>Net cost</small><strong>'+esc(money(claim.netCost,'USD',ctx.privacy))+'</strong></div></div>':'')
   +(claim?.receipts?.length?'<div class="pf-reimbursement-receipts"><strong>Linked reimbursements</strong>'+claim.receipts.map(r=>'<button type="button" class="pf-account-row" data-reimbursement-receipt="'+esc(r.id)+'"><span><strong>'+esc(r.payee||'Reimbursement')+'</strong><small>'+esc(r.date)+' · '+esc(s.accounts.find(a=>a.id===r.accountId)?.name||'Account')+'</small></span><strong class="pf-positive">'+esc(money(r.amount,r.currency,ctx.privacy))+' ›</strong></button>').join('')+'</div>':'')+'</div>':'')
  +(model.type==='transfer'?'<div class="pf-form-card pf-transfer-fee"><label class="pf-check-field"><input name="withTransferFee" type="checkbox" '+(model.withTransferFee?'checked':'')+'> Include transfer fee</label></div>'+(model.withTransferFee?detailPopup('transfer-fee','Transfer fee','<p class="pf-entry-note">The fee is a separate linked expense charged to the source account; the destination receives only the transfer.</p>'+label('Fee amount · '+esc(native),'<input name="feeAmount" type="text" inputmode="decimal" required placeholder="0.00" value="'+esc(model.feeAmount)+'">')+label('Fee category','<select name="feeCategoryId" required>'+options(feeCats,model.feeCategoryId)+'</select>')+label('Fee subcategory','<select name="feeSubcategory">'+options(feeCats.find(c=>c.id===model.feeCategoryId)?.subcategories||[],model.feeSubcategory,'None')+'</select>')+label('Fee payee','<input name="feePayee" list="fee-payees" type="text" maxlength="100" value="'+esc(model.feePayee)+'"><datalist id="fee-payees">'+core.uniquePayees(s.payees).map(p=>'<option value="'+esc(p)+'"></option>').join('')+'</datalist>')+'<p data-fee-preview class="pf-reconcile-preview" aria-live="polite"></p>','Remove fee'):''):'')
  +(income?incomeCard():model.type==='refund'?refundCard():'')
  +'<div class="pf-entry-option-actions'+((showRecurring||model.recurrence)?' has-recurring':'')+'"><button type="button" class="pf-entry-action'+(model.note.trim()||model.knownBill?' filled':'')+'" data-open-entry-popup="note">'+noteIcon+'<span><strong>Notes</strong>'+(model.knownBill?'<small>Known bill</small>':model.note.trim()?'<small>'+esc(model.note.trim())+'</small>':'')+'</span></button><button type="button" class="pf-entry-action'+(selectedKeys.size?' filled':'')+'" data-open-entry-popup="tags">'+tagIcon+'<span><strong>'+esc(model.tags[0]||inherited[0]||'Tags')+'</strong>'+(selectedKeys.size?'<small>'+selectedKeys.size+' tag'+(selectedKeys.size===1?'':'s')+'</small>':'')+'</span>'+(selectedKeys.size>1?'<b class="pf-option-count">+'+(selectedKeys.size-1)+'</b>':'')+'</button>'+
  ((showRecurring||model.recurrence)?'<button class="pf-entry-action'+(model.recurrence?' filled':'')+'" type="button" data-entry-recurrence'+(recurrenceReady(model.amount,model.categoryId)?'':' disabled title="'+esc(recurrenceHint)+'"')+'>'+repeatIcon+'<span><strong>Recurring</strong>'+(model.recurrence?'<small>'+esc(core.recurrenceFrequencyLabel(model.recurrence))+'</small>':'')+'</span></button>':'')+'</div>'
  +'<dialog class="pf-entry-popup" data-entry-popup="note"><header><h2>Notes</h2><button type="button" data-popup-cancel="note" aria-label="Close">×</button></header>'+label('Note <span class="pf-optional">optional</span>','<textarea name="note" rows="4" maxlength="1000" placeholder="Add a detail">'+esc(model.note)+'</textarea>')+'<small data-note-count>'+model.note.length+' / 1,000</small>'+(model.type==='expense'&&!occurrenceId?'<label class="v-check"><input type="checkbox" name="knownBill"'+(model.knownBill?' checked':'')+'> Count as known bill</label><p class="pf-entry-note">Reduces your planned bill reserve, not flexible spending.</p>':'')+'<footer><button type="button" class="pf-secondary" data-popup-cancel="note">Cancel</button><button type="button" class="pf-primary" data-popup-done="note">Done</button></footer></dialog>'
  +'<dialog class="pf-entry-popup" data-entry-popup="tags"><header><h2>Tags</h2><button type="button" data-popup-done="tags" aria-label="Close">×</button></header>'+tagHtml+'<p data-popup-error class="pf-entry-error" hidden></p><button type="button" class="pf-primary" data-popup-done="tags">Done</button></dialog>'
  +'<dialog class="pf-entry-popup" data-entry-popup="receipt"><header><h2>Receipt</h2><button type="button" data-popup-done="receipt" aria-label="Close">×</button></header>'+'<div class="pf-form-card pf-receipt-card"><div class="pf-receipt-head"><strong>Receipt attachments</strong><small>Optional · local only</small></div>'
  +(receiptDraft.length?'<div class="pf-receipt-list">'+receiptDraft.map((r,i)=>'<div class="pf-receipt-row"><span><strong>'+esc(r.name)+'</strong><small>'+Math.ceil(r.size/1024)+' KB</small></span><button type="button" class="pf-secondary" data-receipt-view="'+i+'">'+(r.type==='application/pdf'?'Download':'View')+'</button><button type="button" data-receipt-remove="'+i+'" class="pf-receipt-remove" aria-label="Remove '+esc(r.name)+'">×</button></div>').join('')+'</div>':'')
  +(receiptDraft.length<core.MAX_RECEIPTS_PER_TRANSACTION?'<label class="pf-receipt-picker">＋ Attach image or PDF<input type="file" data-receipt-file accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" aria-label="Attach receipt"></label>':'')
  +'<input type="text" data-receipt-draft hidden aria-hidden="true" tabindex="-1" value="'+receiptDraft.length+'"><small class="pf-entry-note">Up to 3 files · 512 KB each, 1 MB total in this ledger. Larger photos are reduced locally; PDFs must already fit. Backups include receipts.</small><p data-receipt-status role="status" class="pf-entry-note" hidden></p></div>'+'<button type="button" class="pf-primary" data-popup-done="receipt">Done</button></dialog>'
  +(standard&&!reimbursement&&!shownSplit?'<dialog class="pf-entry-popup" data-entry-popup="subs"><header><h2>Subcategories</h2><button type="button" data-popup-done="subs" aria-label="Close">×</button></header><p class="pf-entry-note">'+esc((income?incomeCat:cat)?.name||'Choose a category first')+'</p><div class="pf-tag-search-row"><input data-sub-search type="search" placeholder="Search subcategories" aria-label="Search subcategories"><button type="button" class="pf-secondary" data-sub-manager '+(!(income?incomeCat:cat)?'disabled':'')+'>Edit</button></div><div class="pf-tag-chips">'+subOrdered.map(x=>'<button type="button" class="'+(x.id===subValue?'selected':'')+'" data-sub-list-value="'+esc(x.id)+'">'+esc(x.name)+'</button>').join('')+'<button type="button" data-sub-list-value="">None</button></div>'+(income?'<div class="pf-entry-cols"><button type="button" class="pf-secondary" data-income-category-new>+ New category</button>'+(incomeCat?'<button type="button" class="pf-secondary" data-income-subcategory-new>+ New subcategory</button>':'')+'</div>':'')+(!income&&cat?'<button type="button" class="pf-secondary" data-entry-history>Category history</button>':'')+'<button type="button" class="pf-primary" data-popup-done="subs">Done</button></dialog>':'')
  +'<div class="pf-entry-error" data-transaction-error role="alert" hidden></div>'
  +(!firstAcc?'<p class="pf-entry-note">Create an account before recording transactions.</p><button class="pf-primary" type="button" data-create-account>Create account</button>':'<div class="pf-calculator" role="group" aria-label="Calculator">'+calculatorKeys.map(k=>k==='save'?'<button class="pf-calc-save" type="submit" aria-label="'+(occ&&!original?'Confirm actual payment':original?'Save changes':reimbursement?'Save reimbursement':'Save '+kinds[model.type].toLowerCase())+'">Save</button>':k==='currency'?'<button type="button" data-calc-currency class="'+(standard&&(c!==native||needFX)?'filled':'')+'" aria-label="Change currency"'+(!['transfer','adjustment'].includes(model.type)?'':' disabled')+'>'+esc(c)+'</button>':'<button type="button" data-calc-key="'+esc(k)+'" class="'+(/[0-9.]/.test(k)?'digit':'operator')+'" aria-label="'+esc(k==='⌫'?'Backspace':k==='C'?'Clear':k==='='?'Calculate':k)+'">'+esc(k)+'</button>').join('')+'</div>')
  +(!original&&!occ&&!initialSource&&firstAcc?'<button class="pf-secondary" type="submit" data-save-another>Save &amp; add another</button>':'')
  +(original?'<div class="pf-entry-actions">'+(['expense','income','transfer'].includes(original.type)?'<button type="button" class="pf-secondary" data-duplicate>Use as new transaction</button>':'')+(original.occurrenceId?'<button type="button" class="pf-secondary" data-unlink-bill>Unlink bill (keep expense)</button>':'')+(original.type==='expense'&&claim?.netCost>0?'<button type="button" class="pf-secondary" data-reimbursement>Record reimbursement</button><button type="button" class="pf-secondary" data-refund>Record refund</button>':'')+'<button type="button" class="pf-danger" data-delete>Delete transaction</button></div>':'')
  +'</form></section>';
  const f=root.querySelector('form'), err=root.querySelector('[data-transaction-error]');
  function read(){
   
   for(const el of f.elements){if(el.name&&!/^(split(Category|Subcategory|Amount|Payment)|payment(Account|Amount|Fx)|fx[A-Z]{3}$)/.test(el.name))model[el.name]=el.type==='checkbox'?el.checked:el.value;}
   if(fxCodes.length>1)model.fx=Object.fromEntries(fxCodes.map(code=>[code,f['fx'+code]?.value??core.fxRate(model.fx,code)]));
   if(model.payments)model.payments.forEach((p,i)=>{const oldCurrency=s.accounts.find(a=>a.id===p.accountId)?.currency;const codes=core.foreignCurrencies(oldCurrency,c);p.accountId=f['paymentAccount'+i]?.value??p.accountId;if(i===0)model.accountId=p.accountId||model.accountId;p.amount=f['paymentAmount'+i]?.value??p.amount;p.fx=codes.length>1?Object.fromEntries(codes.map(code=>[code,f['paymentFx'+i+code]?.value??core.fxRate(p.fx,code)])):f['paymentFx'+i]?.value??p.fx;});
   if(model.split)model.split.forEach((a,i)=>{a.categoryId=f['splitCategory'+i]?.value??a.categoryId;a.subcategory=f['splitSubcategory'+i]?.value??a.subcategory;a.amount=f['splitAmount'+i]?.value??a.amount});
  }
  currentReceiptForm=f;readReceiptForm=read;
  const receiptMarker=()=>root.querySelector('[data-receipt-draft]')?.dispatchEvent(new Event('input',{bubbles:true}));
  const receiptFile=root.querySelector('[data-receipt-file]'),receiptStatus=root.querySelector('[data-receipt-status]');
  if(receiptBusy&&receiptFile)receiptFile.disabled=true;
  if(receiptBusy&&receiptStatus){receiptStatus.hidden=false;receiptStatus.textContent='Preparing receipt…';}
  if(receiptFile)receiptFile.onchange=async()=>{
   const file=receiptFile.files?.[0];if(!file||receiptBusy)return;
   receiptMarker();receiptBusy=true;receiptFile.disabled=true;
   if(receiptStatus){receiptStatus.hidden=false;receiptStatus.textContent='Preparing receipt…';}
   try{
    const receipt=await prepareReceiptFile(file);
    // A discarded draft must never be attached to a later screen.
    if(root.querySelector('form')!==currentReceiptForm)return;
    readReceiptForm();const updated=[...receiptDraft,receipt];core.checkReceiptBudget(s,updated,original?.id||null);receiptDraft=updated;activePopup='receipt';receiptBusy=false;draw();receiptMarker();
   }catch(e){if(root.querySelector('form')===currentReceiptForm){const status=root.querySelector('[data-receipt-status]');if(status){status.hidden=false;status.textContent=e.message||'Could not attach this file.';}}}
   finally{receiptBusy=false;receiptFile.disabled=false;receiptFile.value='';}
  };
  root.querySelectorAll('[data-receipt-view]').forEach(b=>b.onclick=()=>{try{previewReceipt(receiptDraft[Number(b.dataset.receiptView)])}catch(e){error(err,e.message)}});
  root.querySelectorAll('[data-receipt-remove]').forEach(b=>b.onclick=()=>{read();receiptDraft.splice(Number(b.dataset.receiptRemove),1);activePopup='receipt';draw();receiptMarker();});
  const addTag=value=>{try{read();model.tags=normaliseTags([...model.tags,tagName(value)],knownTags);model.tagSearch='';activePopup='tags';f.tagSearch?.dispatchEvent?.(new Event('input',{bubbles:true}));draw();}catch(e){error(root.querySelector('[data-popup-error]')||err,e.message)}};
  const tagSearch=f.tagSearch;
  tagSearch?.addEventListener('input',()=>{root.querySelectorAll('[data-tag-pick]').forEach(b=>b.hidden=!tagKey(b.dataset.tagPick).includes(tagKey(tagSearch.value)));});
  tagSearch?.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();addTag(tagSearch.value)}});
  root.querySelector('[data-tag-add]')?.addEventListener('click',()=>addTag(tagSearch.value));
  root.querySelectorAll('[data-tag-pick]').forEach(b=>b.onclick=()=>addTag(b.dataset.tagPick));
  root.querySelectorAll('[data-tag-remove]').forEach(b=>b.onclick=()=>{read();model.tags=model.tags.filter(t=>tagKey(t)!==tagKey(b.dataset.tagRemove));activePopup='tags';f.tagSearch?.dispatchEvent?.(new Event('input',{bubbles:true}));draw()});
  const popup=k=>root.querySelector('[data-entry-popup="'+k+'"]');
  function closePopup(k,cancel=false){
   if(k==='note'&&cancel){f.note.value=noteSnapshot;model.note=noteSnapshot;if(f.knownBill)f.knownBill.checked=knownBillSnapshot;model.knownBill=knownBillSnapshot;}
   else read();
   if(detailStage?.key===k){
    const before=detailStage.before,existing=!!optionValue(before,k);
    const typed=k==='split-category'?model.split.some((a,i)=>i?!!(a.categoryId||a.subcategory||a.amount.trim()):a.categoryId!==before.categoryId||a.subcategory!==before.subcategory||a.amount!==detailStage.firstAmount):k==='split-payment'?model.payments.some(p=>p.amount.trim()):k==='cash-change'?!!(model.changeTender.trim()||model.changeReceived.trim()):!!model.feeAmount.trim();
    if(cancel||(!existing&&!typed)){model=copy(before);}
    else try{
     const total=core.parseMoney(calculatorAmount(model.amount,c),c);if(!(total>0))throw Error('Enter the expense amount first.');
     if(k==='split-category'){
      const rows=model.split.filter(a=>!splitSource||String(a.amount).trim()&&core.parseMoney(a.amount,c)>0);
      if(rows.length<(splitSource?1:2)||rows.some(a=>!a.categoryId||!(core.parseMoney(a.amount,c)>0)))throw Error('Choose categories and enter a positive amount for each allocation.');
      if(!splitSource&&!distinctAllocationCategories(rows))throw Error('Choose a different category for each allocation.');
      if(rows.reduce((n,a)=>n+core.parseMoney(a.amount,c),0)!==total)throw Error('Split amounts must equal the expense amount.');
     }else if(k==='split-payment'){
      const rows=paymentRows();if(rows.length<2||rows.some(p=>!(p.amount>0))||new Set(rows.map(p=>p.accountId)).size!==rows.length)throw Error('Enter a positive payment from each separate account.');
      if(rows.reduce((n,p)=>n+core.paymentValue(s,p,c),0)!==total)throw Error('Split payments must equal the expense amount.');
     }else if(k==='cash-change'){
      if(!changeAccounts.some(a=>a.id===model.changeAccountId))throw Error('Choose the account receiving the change in a different currency.');
      core.cashChangeDetails(total,core.parseMoney(model.changeTender,native),core.parseMoney(model.changeReceived,changeCurrency),native,changeCurrency);
     }else if(k==='transfer-fee'){
      if(!(core.parseMoney(model.feeAmount,native)>0)||!feeCats.some(a=>a.id===model.feeCategoryId))throw Error('Enter a fee and choose its category.');
     }
     if((k==='split-category'||k==='split-payment')&&model.recurrence){if(!window.confirm('A split expense cannot automatically repeat. Remove the recurring setup?'))return;model.recurrence=null;}
     if(k==='split-category'&&!splitSource){model.categoryId=model.split[0].categoryId;model.subcategory=model.split[0].subcategory||'';}
     if(k==='split-payment'){model.accountId=model.payments[0].accountId;accountExplicit=true;}
    }catch(e){detailError(e.message);return;}
    detailStage=null;
   }
   activePopup='';popup(k)?.close?.();draw();
  }
  function openPopup(k){
   read();if(k==='note'){noteSnapshot=model.note;knownBillSnapshot=model.knownBill;}
   beginDetail(k);activePopup=k;popup(k)?.showModal?.();
  }
  root.querySelectorAll('[data-open-entry-popup]').forEach(b=>b.onclick=()=>openPopup(b.dataset.openEntryPopup));
  root.querySelectorAll('[data-popup-cancel]').forEach(b=>b.onclick=()=>closePopup(b.dataset.popupCancel,true));
  root.querySelectorAll('[data-popup-done]').forEach(b=>b.onclick=()=>closePopup(b.dataset.popupDone));
  for(const k of ['note','receipt','tags','subs','currency','split-category','split-payment','cash-change','transfer-fee'])popup(k)?.addEventListener('cancel',e=>{e.preventDefault();closePopup(k,k==='note'||stagedKeys.includes(k));});
  root.querySelectorAll('.pf-detail-popup').forEach(d=>d.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.matches?.('input,select'))ev.preventDefault()}));
  const detailError=message=>error(activePopup?root.querySelector('[data-detail-error="'+activePopup+'"]')||err:err,message);
  f.note?.addEventListener('input',()=>{const n=root.querySelector('[data-note-count]');if(n)n.textContent=f.note.value.length+' / 1,000';});
  root.querySelector('[data-sub-picker]')?.addEventListener('click',()=>openPopup('subs'));
  root.querySelector('[data-sub-search]')?.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()});
  root.querySelector('[data-sub-search]')?.addEventListener('input',e=>root.querySelectorAll('[data-sub-list-value]').forEach(b=>b.hidden=!!b.dataset.subListValue&&!b.dataset.subListValue.toLowerCase().includes(e.target.value.toLowerCase())));
  const pickSub=(value,toggle)=>{read();const key=income?'incomeSubcategory':'subcategory';model[key]=toggle&&model[key]===value?'':value;activePopup='';draw();root.querySelector('[name=amount]')?.dispatchEvent?.(new Event('input',{bubbles:true}));};
  root.querySelectorAll('[data-sub-list-value]').forEach(b=>b.onclick=()=>pickSub(b.dataset.subListValue,false));
  if(activePopup)popup(activePopup)?.showModal?.();
  const chips=root.querySelector('.pf-subchips');if(chips)chips.scrollTop=subScroll;
  root.querySelector('[data-entry-history]')?.addEventListener('click',()=>ctx.navigate('categories',{categoryId:model.categoryId}));
  root.querySelectorAll('[data-sub-chip]').forEach(b=>b.onclick=()=>pickSub(b.dataset.subChip,true));
  f.amount.addEventListener('input',()=>{
   const preview=root.querySelector('[data-amount-preview]'),display=root.querySelector('[data-amount-display]');
   if(preview&&display){const a=amountPresentation(f.amount.value,c);preview.innerHTML=a.html;display.style.setProperty('--amount-units',a.units);if(preview.parentElement)preview.parentElement.scrollLeft=preview.parentElement.scrollWidth;}
   else if(f.amount.style)f.amount.style.width=Math.max(3,Math.min(14,(f.amount.value||'0.00').length+.3))+'ch';
  });
  let auxiliaryAmount=null,auxReplace=false;
  const calcSave=root.querySelector('.pf-calc-save'),calcSaveLabel=calcSave?.getAttribute?.('aria-label')||'Save transaction';
  const auxFields=[f.tipAmount,f.reimbursementExpected].filter(Boolean);
  function chooseAuxiliary(field){
   if(field?.disabled)return;
   if(auxiliaryAmount===field)return;
   auxiliaryAmount=field;auxReplace=!!field;
   for(const el of auxFields){el.classList?.toggle('pf-keypad-target',el===field);}
   if(calcSave){calcSave.textContent=field?'Done':'Save';calcSave.setAttribute?.('aria-label',field?'Done editing '+(field===f.tipAmount?'tip':'reimbursement'):calcSaveLabel);}
   for(const b of root.querySelectorAll('[data-calc-key]'))if(['+','−','×','÷','='].includes(b.dataset.calcKey))b.disabled=!!field;
   const currencyKey=root.querySelector('[data-calc-currency]');if(currencyKey&&field){currencyKey.textContent=field===f.tipAmount?c:'USD';currencyKey.disabled=true;}else if(currencyKey&&auxFields.length){currencyKey.textContent=c;currencyKey.disabled=false;}
   refreshSave();
  }
  for(const el of auxFields){el.addEventListener('focus',()=>chooseAuxiliary(el));el.addEventListener('click',()=>chooseAuxiliary(el));el.addEventListener('keydown',e=>{const key=e.key==='Backspace'?'⌫':e.key==='Delete'?'C':e.key;if(/^[0-9.]$/.test(key)||['⌫','C'].includes(key)){e.preventDefault();[...root.querySelectorAll('[data-calc-key]')].find(b=>b.dataset.calcKey===key)?.click();}else if(key==='Enter'){e.preventDefault();calcSave?.click();}else if(key==='Escape'){e.preventDefault();el.blur?.();chooseAuxiliary(null);}});}
  f.amount.addEventListener('focus',()=>chooseAuxiliary(null));
  f.amount.addEventListener('click',()=>chooseAuxiliary(null));
  root.querySelectorAll('[data-calc-key]').forEach(b=>b.onclick=()=>{try{
   const key=b.dataset.calcKey;
   if(auxiliaryAmount){
    const target=auxiliaryAmount,cur=target===f.tipAmount?c:'USD';let value=target.value;
    if(key==='C'){value='';auxReplace=false;}
    else if(key==='⌫'){value=value.slice(0,-1);auxReplace=false;}
    else if(/^[0-9.]$/.test(key)){
     if(auxReplace){value='';auxReplace=false;}
     if(key==='.'){if(!currencyDecimals(cur)||value.includes('.'))return;value+=(value?'':'0')+'.';}
     else{if(value.includes('.')&&value.split('.')[1].length>=currencyDecimals(cur))return;value=value.replace(/^0$/,'')+key;}
     if(value.length>18)return;
    }else return;
    target.value=value;target.dispatchEvent?.(new Event('input',{bubbles:true}));return;
   }
   let v=f.amount.value;
   if(key==='C'){v='';calculatorEvaluated=false;}else if(key==='⌫'){v=v.slice(0,-1);calculatorEvaluated=false;}else if(key==='='){v=calculatorAmount(v||'0',c);calculatorEvaluated=true;}
   else if(/[+×÷−]/.test(key)){calculatorEvaluated=false;if(!v)v='0';v=v.replace(/[+×÷−*/-]$/,'')+key;}
   else if(key==='.') {if(calculatorEvaluated)v='';calculatorEvaluated=false;const tail=v.split(/[+×÷−*/-]/).at(-1);if(!tail.includes('.'))v+=(tail?'':'0')+'.';}
   else if(v.length<96){if(calculatorEvaluated)v='';calculatorEvaluated=false;v=v.replace(/(^|[+×÷−])0$/,'$1')+key;}
   f.amount.value=v;if(standard)f.amount.blur?.();if(!standard&&f.amount.style)f.amount.style.width=Math.max(3,Math.min(14,(v||'0.00').length+.3))+'ch';f.amount.dispatchEvent?.(new Event('input',{bubbles:true}));error(err,'');
  }catch(e){error(err,e.message)}});
  const saveButtons=[root.querySelector('.pf-calc-save'),root.querySelector('[data-save-another]')].filter(Boolean);
  const refreshSave=()=>{
   const categoryReady=!standard||(income?incomeCats.some(x=>x.id===f.incomeCategoryId?.value):shownSplit?model.split.every((a,i)=>cats.some(x=>x.id===(f['splitCategory'+i]?.value??a.categoryId))):cats.some(x=>x.id===f.categoryId?.value));
   let validAmount=false;try{validAmount=core.parseMoney(calculatorAmount(f.amount.value,c),c)>0}catch{}
   for(const button of [root.querySelector('[data-split-toggle]'),f.splitPayment,f.cashChange,f.withTransferFee].filter(Boolean)){button.disabled=!validAmount;button.title=validAmount?'':'Enter the amount first.';}
   const enabled=validAmount&&categoryReady&&!!f.accountId?.value&&dateSafe(f.date?.value);
   for(const button of saveButtons){const done=button===calcSave&&!!auxiliaryAmount;button.disabled=done?false:!!auxiliaryAmount||!enabled;button.title=done?'Finish editing amount':enabled?'':'Enter the amount and choose a category first.';}
  };
  f.amount.addEventListener('input',refreshSave);refreshSave();
  const recurrenceButton=root.querySelector('[data-entry-recurrence]');
  const refreshRecurring=()=>{if(!recurrenceButton)return;recurrenceButton.disabled=!recurrenceReady(f.amount.value,f.categoryId?.value);recurrenceButton.title=recurrenceButton.disabled?recurrenceHint:'';};
  f.amount.addEventListener('input',refreshRecurring);
  refreshRecurring();
  recurrenceButton?.addEventListener('click',async()=>{read();try{
    if(!recurrenceReady(model.amount,model.categoryId))return;
    const amount=core.parseMoney(calculatorAmount(model.amount,c),c);
    const {chooseRecurrence}=await import('./recurrence.js');
    if(root.querySelector('form')!==f||root.querySelector('.pf-recurrence-dialog[open]'))return;
    chooseRecurrence(root,{date:model.date||asof,amount,currency:c,payee:model.payee,defaults:model.recurrence,onSelect:next=>{model.recurrence=next;draw();root.querySelector('[name=amount]')?.dispatchEvent?.(new Event('input',{bubbles:true}));}});
  }catch(e){error(err,e.message)}});
  root.querySelector('[data-calc-currency]')?.addEventListener('click',()=>{if(f.currency)openPopup('currency')});
  if(f.withTransferFee)f.withTransferFee.onchange=event=>{if(event&&!f.withTransferFee.checked&&model.withTransferFee){f.withTransferFee.checked=true;openPopup('transfer-fee');return;}const checked=f.withTransferFee.checked;if(checked){f.withTransferFee.checked=false;read();beginDetail('transfer-fee');f.withTransferFee.checked=true;read();}else{read();model.feeAmount='';detailStage=null;}activePopup=model.withTransferFee?'transfer-fee':'';draw();};
  if(f.feeCategoryId)f.feeCategoryId.onchange=()=>{read();model.feeSubcategory='';draw();};
  function refreshFee(){const p=root.querySelector('[data-fee-preview]');if(!p)return;try{const x=core.parseMoney(calculatorAmount(f.amount.value,c),c),fee=core.parseMoney(f.feeAmount.value,native),total=x+fee;if(!Number.isSafeInteger(total))throw Error('Total debit is too large.');p.textContent='Total leaving '+acct.name+': '+core.formatMoney(total,native)+' (includes '+core.formatMoney(fee,native)+' fee).';}catch(e){p.textContent='Enter the transfer and fee amounts to see the total debit.';}}
  if(model.withTransferFee){f.amount.addEventListener('input',refreshFee);f.feeAmount?.addEventListener('input',refreshFee);refreshFee();}
  if(f.splitPayment)f.splitPayment.onchange=event=>{
    const checked=f.splitPayment.checked;if(event&&!checked&&model.payments){f.splitPayment.checked=true;openPopup('split-payment');return;}read();
    if(checked){beginDetail('split-payment');model.fx=scopedFX(s,model.fx,fxCodes,[c],[model.accountId]);model.payments=[{accountId:model.accountId,amount:'',fx:core.defaultFxFor(s,[native,c],[model.accountId])},{accountId:paymentAccounts.find(a=>a.id!==model.accountId)?.id||'',amount:'',fx:''}];}
    else {if(original?.payments&&!window.confirm('Replace this expense with a single-account payment? Balances will change after saving.')){f.splitPayment.checked=true;return;}model.fx=scopedFX(s,model.fx,fxCodes,[native,c],[model.accountId]);model.payments=null;model.accountAmount='';detailStage=null;}
    activePopup=checked?'split-payment':'';draw();
  };
  function paymentRows(){
    return model.payments.map(p=>{const a=s.accounts.find(x=>x.id===p.accountId);if(!a)throw Error('Choose a payment account.');return {accountId:a.id,amount:core.parseMoney(p.amount,a.currency),fx:a.currency===c?1:core.normalizeFx(p.fx,[a.currency,c])};});
  }
  // Only unlock the next row when every prior row has a valid positive allocation
  // and some of the transaction remains. Preserve values when a prior row is edited.
  function refreshSplitSequence(rows,prefix,total,valueOf){
    let ready=total>0,used=0;
    rows.forEach((row,i)=>{
      const pattern=new RegExp('^'+prefix+(prefix==='payment'?'(?:Account|Amount|Fx)':'(?:Category|Subcategory|Amount)')+i+'(?:[A-Z]{3})?$');
      for(const field of f.elements)if(pattern.test(field.name||'')){field.disabled=i>0&&!ready;}
      root.querySelectorAll('[data-'+prefix+'-fill]').forEach(button=>{if(Number(button.dataset[prefix+'Fill'])===i)button.disabled=!ready;});
      if(ready){try{const value=valueOf(row);if(!(value>0))ready=false;else{used+=value;ready=used<total;}}catch{ready=false;}}
    });
    const add=root.querySelector('[data-'+prefix+'-add]');if(add)add.disabled=!ready;
  }
  function refreshPayments(){
    const el=root.querySelector('[data-payment-total]');if(!el)return;
    read();let sequenceTotal=0;try{sequenceTotal=core.parseMoney(calculatorAmount(model.amount||'0',c),c)}catch{}
    refreshSplitSequence(model.payments,'payment',sequenceTotal,p=>{const a=s.accounts.find(x=>x.id===p.accountId);if(!a||!p.amount.trim())return 0;return core.paymentValue(s,{accountId:a.id,amount:core.parseMoney(p.amount,a.currency),fx:a.currency===c?1:core.normalizeFx(p.fx,[a.currency,c])},c);});
    try{read();const total=core.parseMoney(calculatorAmount(model.amount||'0',c),c),paid=model.payments.filter(p=>p.amount.trim()).reduce((n,p)=>{const a=s.accounts.find(x=>x.id===p.accountId);if(!a)throw Error('Choose an account.');const amount=core.parseMoney(p.amount,a.currency);return n+(amount?core.paymentValue(s,{accountId:p.accountId,amount,fx:a.currency===c?1:core.normalizeFx(p.fx,[a.currency,c])},c):0);},0);
      el.textContent='Paid '+core.formatMoney(paid,c)+' · '+(paid===total&&total>0?'Balanced':paid<total?'Remaining '+core.formatMoney(total-paid,c):'Over by '+core.formatMoney(paid-total,c));}
    catch(e){el.textContent='Enter amounts and rates for every payment.';}
  }
  root.querySelector('[data-payment-add]')?.addEventListener('click',()=>{read();const a=paymentAccounts.find(x=>!model.payments.some(p=>p.accountId===x.id));if(a){model.payments.push({accountId:a.id,amount:'',fx:''});draw();}});
  root.querySelectorAll('[data-payment-fill]').forEach(b=>b.onclick=()=>{try{
    read();const i=Number(b.dataset.paymentFill),p=model.payments[i],a=s.accounts.find(x=>x.id===p.accountId);
    if(!a)throw Error('Choose the payment account.');
    const total=core.parseMoney(calculatorAmount(model.amount,c),c),others=model.payments.reduce((n,q,j)=>{if(i===j||!q.amount.trim())return n;const ac=s.accounts.find(x=>x.id===q.accountId);if(!ac)throw Error('Choose all payment accounts.');const v=core.parseMoney(q.amount,ac.currency);return n+(v?core.paymentValue(s,{accountId:q.accountId,amount:v,fx:ac.currency===c?1:core.normalizeFx(q.fx,[ac.currency,c])},c):0);},0);
    const remaining=total-others;if(remaining<=0)throw Error('No positive amount remains.');
    const nativeAmount=core.convertMoney(remaining,c,a.currency,a.currency===c?1:core.normalizeFx(p.fx,[a.currency,c]));
    if(nativeAmount<=0||core.paymentValue(s,{accountId:a.id,amount:nativeAmount,fx:a.currency===c?1:core.normalizeFx(p.fx,[a.currency,c])},c)!==remaining)throw Error('The remaining amount cannot be represented exactly at this rate. Enter the actual payment.');
    p.amount=moneyInput(nativeAmount,a.currency);draw();
  }catch(e){detailError(e.message);}});
  root.querySelectorAll('[data-payment-remove]').forEach(b=>b.onclick=()=>{read();model.payments.splice(Number(b.dataset.paymentRemove),1);draw();});
  if(model.payments){model.payments.forEach((p,i)=>{
    const select=f['paymentAccount'+i];if(select)select.onchange=()=>{if(!select.value){select.value=p.accountId;return;}read();p.amount='';p.fx='';draw();};
    f['paymentAmount'+i]?.addEventListener('input',refreshPayments);f['paymentFx'+i]?.addEventListener('input',refreshPayments);for(const code of core.foreignCurrencies(c,s.accounts.find(a=>a.id===p.accountId)?.currency))f['paymentFx'+i+code]?.addEventListener('input',refreshPayments);
  });f.amount.addEventListener('input',refreshPayments);refreshPayments();}
  if(f.cashChange)f.cashChange.onchange=event=>{if(event&&!f.cashChange.checked&&model.cashChange){f.cashChange.checked=true;openPopup('cash-change');return;}const checked=f.cashChange.checked;if(checked){f.cashChange.checked=false;read();beginDetail('cash-change');f.cashChange.checked=true;read();}else{read();model.changeTender='';model.changeReceived='';model.changeRate='';detailStage=null;}activePopup=model.cashChange?'cash-change':'';draw();};
  function refreshChange(){
   const preview=root.querySelector('[data-change-preview]');if(!preview)return;
   try{
    const cost=core.parseMoney(calculatorAmount(f.amount.value,c),c),tender=core.parseMoney(f.changeTender.value,native);
    if(tender<=cost)throw Error('Cash tendered must exceed the expense.');
    if(!f.changeReceived.value.trim()){
      const rate=f.changeRate.value.trim().replace(/,/g,'');
      const expected=core.cashChangeConvert(tender-cost,native,changeCurrency,rate);
      preview.textContent='Expected change: '+core.formatMoney(expected,changeCurrency)+' · enter actual change or calculate from rate.';return;
    }
    const d=core.cashChangeDetails(cost,tender,core.parseMoney(f.changeReceived.value,changeCurrency),native,changeCurrency);
    f.changeRate.value=d.fx;model.changeRate=d.fx;
    preview.textContent='Debit '+core.formatMoney(d.tenderedAmount,native)+' · Receive '+core.formatMoney(d.receivedAmount,changeCurrency)+' · Rate '+d.fx+' '+changeCurrency+'/'+native;
   }catch(e){preview.textContent=f.amount.value&&f.changeTender?.value&&f.changeReceived?.value?e.message:'Enter the expense, tendered cash and change to see the breakdown.';}
  }
  function calculateChange(){
    try{const cost=core.parseMoney(calculatorAmount(f.amount.value,c),c),tender=core.parseMoney(f.changeTender.value,native);if(tender<=cost)throw Error('Cash tendered must exceed the expense.');
    const amount=core.cashChangeConvert(tender-cost,native,changeCurrency,f.changeRate.value.trim().replace(/,/g,''));if(!amount)throw Error('Calculated change is zero.');f.changeReceived.value=moneyInput(amount,changeCurrency);f.changeReceived.dispatchEvent?.(new Event('input',{bubbles:true}));refreshChange();detailError('');
    }catch(e){detailError(e.message);}
  }
  if(model.cashChange){if(f.changeAccountId)f.changeAccountId.onchange=()=>{read();const selected=changeAccounts.find(a=>a.id===model.changeAccountId)?.currency||'';if(selected!==changeCurrency){model.changeReceived='';model.changeRate='';}draw();};f.amount.addEventListener('input',refreshChange);f.changeTender?.addEventListener('input',refreshChange);f.changeReceived?.addEventListener('input',refreshChange);f.changeRate?.addEventListener('change',()=>{if(f.amount.value&&f.changeTender?.value&&f.changeRate.value)calculateChange();});root.querySelector('[data-change-calculate]')?.addEventListener('click',calculateChange);refreshChange();}
  function refreshSplit(){
   const el=root.querySelector('[data-split-total]');if(!model.split||!el)return;
   read();let sequenceTotal=0;try{sequenceTotal=core.parseMoney(calculatorAmount(model.amount||'0',c),c)}catch{}
   if(!splitSource){refreshSplitSequence(model.split,'split',sequenceTotal,a=>cats.some(cat=>cat.id===a.categoryId)&&model.split.filter(q=>q.categoryId===a.categoryId).length===1&&a.amount.trim()?core.parseMoney(a.amount,c):0);const add=root.querySelector('[data-split-add]');if(add&&(!cats.some(x=>!model.split.some(a=>a.categoryId===x.id))||model.split.length>=Math.min(100,cats.length)))add.disabled=true;}
   try{read();let total=core.parseMoney(calculatorAmount(model.amount||'0',c),c),allocated=model.split.reduce((n,a)=>n+core.parseMoney(a.amount||'0',c),0);el.textContent='Allocated '+core.formatMoney(allocated,c)+' · '+(allocated===total&&total>0?'Balanced':allocated<total?'Remaining '+core.formatMoney(total-allocated,c):'Over by '+core.formatMoney(allocated-total,c));}catch{el.textContent='Enter valid amounts to balance the split.';}
  }
  root.querySelector('[data-split-toggle]')?.addEventListener('click',()=>{read();if(model.split){openPopup('split-category');return;}beginDetail('split-category');model.split=[{categoryId:model.categoryId,subcategory:model.subcategory,amount:''},{categoryId:'',subcategory:'',amount:''}];detailStage.firstAmount=model.split[0].amount;activePopup='split-category';draw()});
  root.querySelectorAll('[data-option-remove]').forEach(b=>b.onclick=()=>{
   read();const kind=b.dataset.optionRemove;
   if(kind==='split-category'){if(original?.allocations&&!window.confirm('Replace the split with a single category? The total account movement stays unchanged.'))return;model.categoryId=model.split[0]?.categoryId||model.categoryId;model.subcategory=model.split[0]?.subcategory||'';model.split=null;detailStage=null;activePopup='';draw();}
   else if(kind==='split-payment'){f.splitPayment.checked=false;f.splitPayment.onchange();}
   else if(kind==='cash-change'){f.cashChange.checked=false;f.cashChange.onchange();}
   else if(kind==='transfer-fee'){f.withTransferFee.checked=false;f.withTransferFee.onchange();}
  });
  root.querySelector('[data-split-add]')?.addEventListener('click',()=>{read();if(model.split.length<Math.min(100,cats.length)&&cats.some(x=>!model.split.some(a=>a.categoryId===x.id))){model.split.push({categoryId:'',subcategory:'',amount:''});draw()}});
  root.querySelectorAll('[data-split-fill]').forEach(b=>b.onclick=()=>{try{
   read();const i=Number(b.dataset.splitFill),total=core.parseMoney(calculatorAmount(model.amount,c),c);
   const others=model.split.reduce((n,a,j)=>n+(i===j||!a.amount.trim()?0:core.parseMoney(a.amount,c)),0);
   const remaining=total-others;if(remaining<=0)throw Error('No positive amount remains.');
   model.split[i].amount=moneyInput(remaining,c);f['splitAmount'+i].value=model.split[i].amount;f['splitAmount'+i].dispatchEvent?.(new Event('input',{bubbles:true}));refreshSplit();detailError('');
  }catch(e){detailError(e.message);}});
  root.querySelectorAll('[data-split-remove]').forEach(b=>b.onclick=()=>{read();if(model.split.length>2){model.split.splice(Number(b.dataset.splitRemove),1);draw()}});
  if(model.split){for(let i=0;i<model.split.length;i++){const cat=f['splitCategory'+i],amt=f['splitAmount'+i];if(cat&&!splitSource)cat.onchange=()=>{read();model.split[i].subcategory='';draw()};if(amt)amt.addEventListener('input',refreshSplit)}f.amount.addEventListener('input',refreshSplit);refreshSplit()}
  root.querySelector('[data-duplicate]')?.addEventListener('click',()=>ctx.openEntry({duplicateFrom:original.id,revealPrivate:true}));
  root.querySelector('[data-favourite-entry]')?.addEventListener('click',()=>{try{
   read();const next=copy(s);const favourite=core.toggleFavourite(next,original.id);core.validateState(next);
   if(!ctx.onListChange)throw Error('Favourite editing is unavailable on this screen.');
   ctx.onListChange(next);Object.assign(s,next);draw();ctx.announce?.(favourite?'Added to favourites.':'Removed from favourites.');
  }catch(e){error(err,e.message);}});

  root.querySelector('[data-entry-back]').onclick=()=>ctx.closeEntry();
  root.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{if(model.type===b.dataset.kind)return;read();model.type=b.dataset.kind;model.knownBill=false;model.reimbursementExpected='';model.fx='';model.withTransferFee=false;model.tipAmount='';model.cashChange=false;model.recurrence=null;model.split=null;model.payments=null;model.categoryId='';model.subcategory='';model.incomeCategoryId='';model.incomeSubcategory='';model.refundOf='';src=null;splitSource=false;sourceParts=[];if(model.type==='transfer')model.currency=acct?.currency||'USD';if(model.type!=='transfer'){model.toAccountId='';model.toAmount=''}applyCategoryDefault();draw();});
  root.querySelector('[name=accountId]').onchange=e=>{if(!f.accountId.value){f.accountId.value=model.accountId||firstAcc?.id||'';refreshSave();return;}if(model.payments){const selected=f.accountId.value;if(model.payments.slice(1).some(p=>p.accountId===selected)){f.accountId.value=model.accountId;error(err,'Choose an account not already used in this payment.');return;}read();accountExplicit=true;model.payments[0].amount='';model.payments[0].fx='';draw();return;}const old=acct?.currency;const next=s.accounts.find(a=>a.id===f.accountId.value)?.currency;if(next!==c&&model.cashChange&&!window.confirm('Changing the paying account currency removes the cash-change details. Continue?')){f.accountId.value=model.accountId;return}if(next!==old&&(f.accountAmount?.value||f.fx?.value||(['transfer','adjustment'].includes(model.type)&&f.amount.value))&&!window.confirm('Changing account currency clears amounts or rates that no longer apply. Continue?')){f.accountId.value=model.accountId;return}read();accountExplicit=true;if(s.accounts.find(a=>a.id===model.accountId)?.currency!==old){if(['transfer','adjustment'].includes(model.type)){model.amount='';model.currency=s.accounts.find(a=>a.id===model.accountId)?.currency||'USD';}model.accountAmount='';model.fx='';model.feeAmount='';if(next!==c)model.cashChange=false;}if(model.toAccountId===model.accountId)model.toAccountId='';draw();};
  if(f.toAccountId)f.toAccountId.onchange=()=>{if(f.toAmount?.value&&!window.confirm('Changing destination clears the entered received amount. Continue?')){f.toAccountId.value=model.toAccountId;return}read();model.toAmount='';model.fx=scopedFX(s,model.fx,fxCodes,[native,s.accounts.find(a=>a.id===model.toAccountId)?.currency],[model.accountId,model.toAccountId]);model.savingsContribution=!['savings','reserve'].includes(s.accounts.find(a=>a.id===model.accountId)?.kind)&&['savings','reserve'].includes(s.accounts.find(a=>a.id===model.toAccountId)?.kind);draw();};
  if(f.currency)f.currency.onchange=()=>{if(f.amount.value&&!window.confirm('Changing transaction currency clears the entered amount and rate. Continue?')){f.currency.value=model.currency;return}read();currencyExplicit=true;model.amount='';model.tipAmount='';model.cashChange=false;model.recurrence=null;if(model.payments)model.payments.forEach(p=>{p.amount='';p.fx='';});if(model.split)model.split.forEach(a=>a.amount='');model.accountAmount='';model.fx='';draw();};
  if(f.incomeCategoryId)f.incomeCategoryId.onchange=()=>{read();model.incomeSubcategory='';applyCategoryDefault();draw();};
  if(f.categoryId)f.categoryId.onchange=()=>{read();model.subcategory='';applyCategoryDefault();draw();};
  if(f.date){const restoreDate=()=>{if(!dateSafe(f.date.value))f.date.value=model.date||asof;refreshSave();};f.date.addEventListener('input',restoreDate);f.date.addEventListener('blur',restoreDate);f.date.onchange=()=>{restoreDate();read();draw();};}
  const reimbursementButton=root.querySelector('[data-reimburse-full]');
  const reimbursementRow=root.querySelector('[data-reimburse-row]');
  const expenseTotal=()=>{try{return core.parseMoney(calculatorAmount(f.amount.value,c),c)}catch{return 0}};
  const paintReimbursement=()=>{const active=!f.reimbursementExpected?.disabled&&hasPositiveAmount(f.reimbursementExpected?.value,'USD');reimbursementRow?.classList.toggle('filled',active);reimbursementRow?.classList.toggle('amount-disabled',!!f.reimbursementExpected?.disabled);reimbursementButton?.setAttribute?.('aria-pressed',String(active));};
  const updateReimbursementAvailability=()=>{if(!f.reimbursementExpected)return;const disabled=!(expenseTotal()>0);f.reimbursementExpected.disabled=disabled;if(reimbursementButton)reimbursementButton.disabled=disabled;paintReimbursement();};
  f.reimbursementExpected?.addEventListener('input',paintReimbursement);
  updateReimbursementAvailability();
  reimbursementButton?.addEventListener('click',()=>{
   if(reimbursementButton.disabled)return;
   if(auxiliaryAmount)chooseAuxiliary(null);
   read();try{
    if(hasPositiveAmount(model.reimbursementExpected,'USD')){f.reimbursementExpected.value='';model.reimbursementExpected='';f.reimbursementExpected.dispatchEvent?.(new Event('input',{bubbles:true}));paintReimbursement();error(err,'');return;}
    const raw=String(model.amount||'').trim();
    if(!raw||!hasPositiveAmount(calculatorAmount(raw,c),c))throw Error('Enter transaction amount first.');
    const expense=core.parseMoney(calculatorAmount(raw,c),c);
    const expected=core.usdValue(expense,c,model.fx);
    if(!expected)throw Error('The expense is less than one USD cent. Enter a valid reimbursement amount.');
    f.reimbursementExpected.value=moneyInput(expected,'USD');model.reimbursementExpected=f.reimbursementExpected.value;
    f.reimbursementExpected.dispatchEvent?.(new Event('input',{bubbles:true}));paintReimbursement();error(err,'');
   }catch(e){const msg=e.message;if(globalThis.window?.alert)window.alert(msg);else error(err,msg);}
  });
  if(f.tipAmount){
   const tip=f.tipAmount,row=root.querySelector('[data-tip-row]'),warning=root.querySelector('[data-tip-warning]');
   let previousTip=tip.value;
   // A trailing decimal point is a normal intermediate edit, not a larger tip.
   const tipValue=raw=>{const v=String(raw||'').trim();return v?core.parseMoney(v.replace(/\.$/,''),c):0};
   const showTipWarning=message=>{if(warning){warning.textContent=message;warning.hidden=!message;}};
   const paintTip=()=>{row?.classList.toggle('filled',!tip.disabled&&hasPositiveAmount(tip.value,c));row?.classList.toggle('amount-disabled',tip.disabled);};
   const updateTipAvailability=()=>{
    updateReimbursementAvailability();
    const total=expenseTotal();tip.disabled=!(total>0);tip.title=tip.disabled?'Enter the expense amount first.':'';
    let exceeds=false;try{exceeds=total>0&&tipValue(tip.value)>total}catch{}
    showTipWarning(exceeds?'Included tip exceeds the expense. Reduce the tip.':'');tip.setAttribute?.('aria-invalid',String(exceeds));paintTip();
   };
   tip.addEventListener('input',()=>{
    const total=expenseTotal();let rejected='';
    try{const amount=tipValue(tip.value);if(amount>0&&(!(total>0)||amount>total))rejected=total>0?'Tip cannot exceed '+core.formatMoney(total,c)+'.':'Enter the expense amount first.';}catch{}
    if(rejected){let restore=previousTip;try{if(tipValue(restore)>total)restore=''}catch{restore=''}tip.value=restore;showTipWarning(rejected);}
    else{previousTip=tip.value;showTipWarning('');}
    tip.setAttribute?.('aria-invalid','false');paintTip();
    if(!rejected&&!err.hidden)error(err,'');
   });
   f.amount.addEventListener('input',updateTipAvailability);updateTipAvailability();
  }
  function applyPrevious(p){
   if(f.payee){f.payee.value=p;f.payee.dispatchEvent?.(new Event('change',{bubbles:true}));}read();model.payee=p;
   const records=p?s.transactions.filter(t=>t.type===model.type&&core.payeeKey(t.payee)===core.payeeKey(p)).sort((a,b)=>b.date.localeCompare(a.date)):[];
   if(!model.split&&!reimbursement&&records.length){
     if(!model.categoryId&&cats.some(a=>a.id===records[0].categoryId)){model.categoryId=records[0].categoryId;applyCategoryDefault();}
     const previous=records.flatMap(core.transactionAllocations).find(a=>a.categoryId===model.categoryId&&a.subcategory);
     if(!model.subcategory&&previous?.subcategory&&cats.find(a=>a.id===model.categoryId)?.subcategories.includes(previous.subcategory))model.subcategory=previous.subcategory;
   }
   draw();root.querySelector('[name=amount]')?.dispatchEvent?.(new Event('input',{bubbles:true}));
  }
  function commitList(mutate,updateDraft){
   read();const next=copy(s);mutate(next);core.validateState(next);
   if(!ctx.onListChange)throw Error('List editing is unavailable on this screen.');
   ctx.onListChange(next);Object.assign(s,next);updateDraft?.();draw();root.querySelector('[name=amount]')?.dispatchEvent?.(new Event('input',{bubbles:true}));
  }
  root.querySelector('[data-income-category-new]')?.addEventListener('click',()=>{try{
    const name=window.prompt('New income category');if(name===null)return;let created;
    commitList(next=>{created=core.addIncomeCategory(next,name);},()=>{model.incomeCategoryId=created.id;model.incomeSubcategory='';applyCategoryDefault();});
  }catch(e){error(err,e.message)}});
  root.querySelector('[data-income-subcategory-new]')?.addEventListener('click',()=>{try{
    const name=window.prompt('New income subcategory');if(name===null)return;
    commitList(next=>core.addIncomeSubcategory(next,model.incomeCategoryId,name),()=>{model.incomeSubcategory=name.trim();});
  }catch(e){error(err,e.message)}});
  function manageList(kind,onDone){
   read();const isSub=kind==='subcategory', isIncome=isSub&&model.type==='income',categoryId=isIncome?model.incomeCategoryId:model.categoryId;
   const d=document.createElement('dialog');d.className='pf-payee-dialog pf-list-dialog';d.setAttribute('aria-label',isSub?'Manage subcategories':'Manage payees');
   const items=isSub?((isIncome?core.incomeCategories(s):s.categories).find(x=>x.id===categoryId)?.subcategories||[]):core.uniquePayees(s.payees||[]);
   const field=isSub?'subcategory':'payee';let selected='',editing=false;
   d.innerHTML='<header><h2>'+ (isSub?'Subcategories':'Payees')+'</h2><button type="button" data-list-close aria-label="Close">×</button></header><div class="pf-list-mode"><button type="button" data-list-add class="pf-secondary">Add</button><button type="button" data-list-edit class="pf-secondary">Edit</button></div><div class="pf-payee-results" data-list-items></div><label class="pf-field"><span data-list-label>New '+field+'</span><input data-list-name maxlength="100" type="text" autocomplete="off"></label><p data-list-error class="pf-entry-error" role="alert" hidden></p><footer><button type="button" class="pf-primary" data-list-save>Add &amp; select</button><button type="button" class="pf-danger" data-list-remove hidden>Remove</button></footer>';
   root.append(d);const inp=d.querySelector('[data-list-name]'), list=d.querySelector('[data-list-items]'),save=d.querySelector('[data-list-save]'),remove=d.querySelector('[data-list-remove]'),label=d.querySelector('[data-list-label]'),errList=d.querySelector('[data-list-error]');
   const preset=isSub&&!isIncome?(core.createState().categories.find(x=>x.id===categoryId)?.subcategories||[]):[];
   const drawList=()=>{list.innerHTML=items.map(n=>'<button type="button" class="pf-payee-row'+(selected===n?' selected':'')+'" data-list-item="'+esc(n)+'">'+esc(n)+(preset.includes(n)?'<small>Preset</small>':'')+'</button>').join('')||'<p>No '+field+'s yet.</p>';save.textContent=editing?'Rename':'Add & select';label.textContent=editing?'Rename '+field:'New '+field;remove.hidden=!editing||!selected||preset.includes(selected);save.disabled=editing&&!selected;};
   const close=()=>{d.close();d.remove()};d.querySelector('[data-list-close]').onclick=close;d.addEventListener('cancel',()=>d.remove());
   d.querySelector('[data-list-add]').onclick=()=>{editing=false;selected='';inp.value='';drawList();inp.focus()};
   d.querySelector('[data-list-edit]').onclick=()=>{editing=true;selected='';inp.value='';drawList()};
   list.addEventListener('click',e=>{const b=e.target.closest('[data-list-item]');if(b){editing=true;selected=b.dataset.listItem;inp.value=selected;drawList()}});
   const finish=(removeItem=false)=>{try{
     const name=inp.value.trim();if(!removeItem&&!name)throw Error('Enter a name.');
     if(editing&&!selected)throw Error('Choose an item first.');
     if(removeItem&&!window.confirm(isSub?'Remove this custom subcategory? Existing records keep their parent category, and no transactions are deleted.':'Remove this payee from suggestions? Historical transactions keep their payee.'))return;
     commitList(next=>{if(isIncome){if(removeItem)core.removeIncomeSubcategory(next,categoryId,selected);else if(editing)core.renameIncomeSubcategory(next,categoryId,selected,name);else core.addIncomeSubcategory(next,categoryId,name);}else if(isSub){if(removeItem)deleteSubcategory(next,categoryId,selected);else if(editing)renameSubcategory(next,categoryId,selected,name);else addSubcategory(next,categoryId,name);}else{if(removeItem)deletePayee(next,selected);else if(editing)renamePayee(next,selected,name);else addPayee(next,name);}},()=>{
       if(isIncome){if(!editing||model.incomeSubcategory===selected)model.incomeSubcategory=removeItem?'':name;}else if(isSub){if(!editing||model.subcategory===selected)model.subcategory=removeItem?'':name;for(const row of model.split||[])if(row.categoryId===categoryId&&row.subcategory===selected)row.subcategory=removeItem?'':name;}
       else if(!editing||core.payeeKey(model.payee)===core.payeeKey(selected))model.payee=removeItem?'':name;
     });
     close();ctx.announce?.(removeItem?'Removed from list.':editing?'Name updated.':'Added to list.');onDone?.();
   }catch(e){error(errList,e.message)}};
   save.onclick=()=>finish(false);remove.onclick=()=>finish(true);drawList();d.showModal();
  }
  root.querySelector('[data-sub-manager]')?.addEventListener('click',()=>{activePopup='';popup('subs')?.close?.();manageList('subcategory');});
  function choosePayee(){
   read();
   const d=document.createElement('dialog');d.className='pf-payee-dialog';d.setAttribute('aria-labelledby','pf-payee-title');
   d.innerHTML='<header><h2 id="pf-payee-title">Choose '+(model.type==='income'||reimbursement?'payer':'payee')+'</h2><div class="pf-payee-dialog-actions"><button type="button" data-payee-manage aria-label="Manage payees">'+cog+'</button><button type="button" data-payee-close aria-label="Close">×</button></div></header><label class="pf-field"><span>Search or enter a new name</span><input type="search" maxlength="100" autocomplete="off" data-payee-search placeholder="Search payees"></label>'+(lastPaid||lastTip?'<p class="pf-entry-note">'+(lastPaid?'Last paid '+esc(core.formatMoney(lastPaid.amount,lastPaid.currency))+' · '+esc(shortDate(lastPaid.date)):'')+(lastPaid&&lastTip?' · ':'')+(lastTip?'Last tip '+esc(core.formatMoney(lastTip.tipAmount,lastTip.currency))+' · '+esc(shortDate(lastTip.date)):'')+'</p>':'')+'<div class="pf-payee-results pf-payee-chips"></div><footer><button type="button" class="pf-primary" data-payee-new>Add &amp; select new payee</button><button type="button" class="pf-secondary" data-payee-clear>No payee</button></footer>';
   root.append(d);const input=d.querySelector('[data-payee-search]'),results=d.querySelector('.pf-payee-results'),newButton=d.querySelector('[data-payee-new]');
   const sorted=core.uniquePayees([...recent,...payees,...(model.payee?[model.payee]:[])]);
   const refresh=()=>{const term=core.payeeKey(input.value);const shown=sorted.filter(p=>!term||core.payeeKey(p).includes(term));results.innerHTML=shown.map(p=>'<button class="pf-payee-row'+(model.payee&&core.payeeKey(p)===core.payeeKey(model.payee)?' selected':'')+'" type="button" data-payee-value="'+esc(p)+'">'+esc(p)+'</button>').join('')||'<p class="pf-entry-note">No matching payees. Enter the name and add it.</p>';newButton.disabled=!input.value.trim()||sorted.some(p=>core.payeeKey(p)===term);};
   const select=p=>{d.close();d.remove();applyPrevious(p)};
   input.addEventListener('input',refresh);d.querySelector('[data-payee-close]').onclick=()=>{d.close();d.remove()};
   d.addEventListener('cancel',()=>d.remove());results.addEventListener('click',e=>{const b=e.target.closest('[data-payee-value]');if(b)select(b.dataset.payeeValue)});
   newButton.onclick=()=>{const name=input.value.trim();if(name)select(name)};
   d.querySelector('[data-payee-clear]').onclick=()=>select('');
   d.querySelector('[data-payee-manage]').onclick=()=>{d.close();d.remove();manageList('payee')};
   refresh();d.showModal();
  }
  function setRefundSource(next){
   read();
   if(src?.id===next?.id)return;
   if(model.split?.some(a=>a.amount.trim())&&!window.confirm('Changing the original expense clears the refund allocations. Continue?'))return;
   src=next;model.refundOf=next?.id||'';splitSource=!!next?.allocations?.length;
   sourceParts=splitSource?[...new Map(core.transactionAllocations(next).map(a=>[JSON.stringify([a.categoryId,a.subcategory]),a])).values()]:[];
   model.split=splitSource?sourceParts.map(a=>({categoryId:a.categoryId,subcategory:a.subcategory||'',amount:''})):null;
   if(next){model.categoryId=next.categoryId;model.subcategory=next.subcategory||'';if(!model.payee)model.payee=next.payee||'';}
   draw();root.querySelector('[name=amount]')?.dispatchEvent?.(new Event('input',{bubbles:true}));
  }
  function chooseRefundSource(){
   read();const d=document.createElement('dialog');d.className='pf-entry-popup pf-refund-picker';d.setAttribute('aria-label','Link original expense');
   d.innerHTML='<header><h2>Link original expense</h2><button type="button" data-refund-close aria-label="Close">×</button></header><input type="search" data-refund-search placeholder="Search payee, date or category" aria-label="Search expenses"><div class="pf-refund-results"></div><p class="pf-entry-note" data-refund-result-count></p>';
   root.append(d);
   const input=d.querySelector('[data-refund-search]'),results=d.querySelector('.pf-refund-results'),count=d.querySelector('[data-refund-result-count]');
   const limitDate=dateSafe(model.date)&&model.date<=asof?model.date:asof;
   const eligible=s.transactions.filter(t=>t.type==='expense'&&t.date<=limitDate&&refundEntryContext(s,t,original?.id).remaining>0).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||'').localeCompare(a.createdAt||''));
   const refresh=()=>{const term=input.value.trim().toLowerCase(),shown=eligible.filter(t=>[t.payee,t.date,s.categories.find(c=>c.id===t.categoryId)?.name,t.subcategory,t.note,...(!ctx.privacy?[core.formatMoney(t.amount,t.currency),String(t.amount/10**core.currencyDecimals(t.currency))]:[])].filter(Boolean).join(' ').toLowerCase().includes(term));
    results.innerHTML=shown.slice(0,60).map(t=>'<button type="button" class="pf-refund-source'+(src?.id===t.id?' selected':'')+'" data-refund-source="'+esc(t.id)+'"><span><strong>'+esc(txLabel(t))+'</strong><small>'+esc(t.date)+' · '+esc(s.categories.find(c=>c.id===t.categoryId)?.name||'Expense')+'</small></span><b>'+esc(money(t.amount,t.currency,ctx.privacy))+'</b></button>').join('')||'<p class="pf-entry-note">No refundable expenses match.</p>';
    count.textContent=shown.length>60?'Showing 60 of '+shown.length+' · search to narrow':shown.length+' matching expense'+(shown.length===1?'':'s');
   };
   const close=()=>{d.close();d.remove()};
   input.addEventListener('input',refresh);d.querySelector('[data-refund-close]').onclick=close;d.addEventListener('cancel',()=>d.remove());results.addEventListener('click',e=>{const b=e.target.closest('[data-refund-source]');if(b){const next=eligible.find(t=>t.id===b.dataset.refundSource);if(next){close();setRefundSource(next)}}});
   refresh();d.showModal();
  }
  root.querySelector('[data-refund-link]')?.addEventListener('click',chooseRefundSource);
  root.querySelector('[data-refund-unlink]')?.addEventListener('click',()=>setRefundSource(null));
  root.querySelector('[data-payee-picker]')?.addEventListener('click',choosePayee);
  root.querySelectorAll('[data-recent]').forEach(b=>b.onclick=()=>applyPrevious(b.dataset.recent));
  root.querySelector('[data-create-account]')?.addEventListener('click',()=>ctx.navigate('accounts'));
  root.querySelector('[data-refund]')?.addEventListener('click',()=>ctx.openEntry({type:'refund',refundOf:original.id}));
  root.querySelector('[data-reimbursement]')?.addEventListener('click',()=>ctx.openEntry({type:'refund',refundOf:original.id,reimbursement:true}));
  root.querySelectorAll('[data-reimbursement-receipt]').forEach(b=>b.onclick=()=>ctx.openEntry({transactionId:b.dataset.reimbursementReceipt}));
  root.querySelector('[data-link-existing]')?.addEventListener('click',()=>{try{
   const selected=candidates.find(t=>t.id===f.existingExpense?.value);if(!selected)throw Error('Choose the existing expense first.');
   if(!window.confirm('Link this expense to '+occ.name+'? The original debit stays unchanged; no extra transaction is created.'))return;
   const next=copy(s),linked=core.linkExistingExpense(next,occ.id,selected.id);confirmVariablePayment(root,next,linked,()=>{ctx.onChange(next);ctx.closeEntry();ctx.announce?.('Existing expense linked to bill.');});
  }catch(e){error(err,e.message);}});
  root.querySelector('[data-unlink-bill]')?.addEventListener('click',()=>{if(!window.confirm('Unlink this bill and keep its actual expense? The scheduled bill becomes unpaid again.'))return;try{const next=copy(s);core.unlinkBillExpense(next,original.id);ctx.onChange(next);ctx.closeEntry();ctx.announce?.('Bill unlinked; expense kept.');}catch(e){error(err,e.message);}});
  root.querySelector('[data-delete]')?.addEventListener('click',()=>{if(!window.confirm(original.occurrenceId?'Delete this payment? Its bill will become unpaid again.':existingFee?'Delete this transfer and its linked fee? Both entries will be removed and balances recalculated.':'Delete this transaction? Balances and reports will be recalculated.'))return;try{const next=copy(s);core.deleteTransaction(next,original.id);ctx.onChange(next);ctx.closeEntry();}catch(e){error(err,e.message);}});
  f.onsubmit=ev=>{ev.preventDefault();if(auxiliaryAmount){const field=auxiliaryAmount;if(field.value.endsWith('.')){field.value=field.value.slice(0,-1);field.dispatchEvent?.(new Event('input',{bubbles:true}));}field.blur?.();chooseAuxiliary(null);return;}read();const invalid=[...f.elements].find(el=>el.willValidate&&el.validity&&!el.validity.valid);const invalidPopup=invalid?.closest?.('dialog[data-entry-popup]');if(invalidPopup&&!invalidPopup.open){openPopup(invalidPopup.dataset.entryPopup);detailError(invalid.validationMessage||'Complete the required details.');invalid.reportValidity?.();return;}if(!f.reportValidity())return;try{
    if(receiptBusy)throw Error('Wait until the receipt has finished preparing.');
    if(!acct)throw Error('Choose an account.');
    if(!original&&(acct.archived||acct.active===false||dest?.archived||dest?.active===false))throw Error('Choose an active account for a new transaction.');
    if(!dateSafe(model.date)||model.date>asof)throw Error('Use today or an earlier date for actual transactions. Schedule future bills separately.');
    const amount=core.parseMoney(calculatorAmount(model.amount,c),c);
    if(!(amount>0))throw Error('Enter an amount greater than zero.');
    const entry={type:model.type,date:model.date,amount,currency:c,accountId:model.accountId,payee:['transfer','adjustment'].includes(model.type)?'':model.payee.trim(),note:model.note.trim()};
    if(receiptDraft.length||original?.receipts){core.checkReceiptBudget(s,receiptDraft,original?.id||null);entry.receipts=receiptDraft.length?receiptDraft:null;}
    entry.tags=model.tags;
    if(model.type==='income'){if(!incomeCats.some(x=>x.id===model.incomeCategoryId))throw Error('Choose a category.');entry.incomeCategoryId=model.incomeCategoryId;entry.incomeSubcategory=model.incomeSubcategory||null;}
    if(needFX)entry.fx=core.normalizeFx(model.fx,fxCodes);else entry.fx=1;
    if(model.payments){entry.payments=paymentRows();entry.accountAmount=entry.payments[0].amount;}else if(c!==native){entry.accountAmount=core.parseMoney(model.accountAmount,native);if(entry.accountAmount<=0)throw Error('Enter the actual amount posted to the account.');}else entry.accountAmount=amount;
    if(!model.payments&&original?.payments)entry.payments=null;
    if(model.cashChange){
      if(!changeEligible||!changeAccounts.some(a=>a.id===model.changeAccountId))throw Error('Choose an account in a different currency for change received.');
      const detail=core.cashChangeDetails(amount,core.parseMoney(model.changeTender,native),core.parseMoney(model.changeReceived,changeCurrency),native,changeCurrency);
      entry.cashChange={accountId:model.changeAccountId,...(native==='USD'&&changeCurrency==='LBP'?{}:{receivingCurrency:changeCurrency}),...detail};entry.accountAmount=detail.tenderedAmount;
    }else if(original?.cashChange)entry.cashChange=null;
    if(['expense','refund'].includes(model.type)){
      if(model.split){
       let rows=model.split.filter(a=>!splitSource||a.amount.trim()&&core.parseMoney(a.amount,c)>0).map(a=>({categoryId:a.categoryId,subcategory:a.subcategory||'',amount:core.parseMoney(a.amount,c)}));
       if(rows.length<(splitSource?1:2)||rows.some(a=>!a.categoryId||a.amount<=0))throw Error(splitSource?'Allocate the receipt to at least one original category.':'Choose at least two categories and positive allocation amounts.');
       if(!splitSource&&!distinctAllocationCategories(rows))throw Error('Choose a different category for each allocation.');
       if(rows.reduce((n,a)=>n+a.amount,0)!==amount)throw Error('Split amounts must equal the transaction amount.');
       entry.allocations=rows;entry.categoryId=rows[0].categoryId;entry.subcategory=rows[0].subcategory;
      }else{if(!cats.some(a=>a.id===model.categoryId))throw Error('Choose a category.');entry.categoryId=model.categoryId;entry.subcategory=model.subcategory||'';if(original?.allocations)entry.allocations=null;}
    }
    if(model.type==='transfer'){if(!dest||dest.id===acct.id)throw Error('Choose a different destination account.');entry.toAccountId=dest.id;entry.toAmount=cx?core.parseMoney(model.toAmount,dest.currency):amount;if(!(entry.toAmount>0))throw Error('Received amount must be positive.');entry.savingsContribution=!!(!model.carryoverSavings&&!['savings','reserve'].includes(acct.kind)&&['savings','reserve'].includes(dest.kind));if(model.carryoverSavings)entry.carryoverSavings=true;}
    if(model.type==='adjustment')entry.direction=model.direction;
    if(model.type==='expense'){
      entry.fixed=!!model.knownBill;
      const tip=model.tipAmount.trim()?core.parseMoney(model.tipAmount,c):0;if(tip>amount)throw Error('The included tip cannot exceed the expense amount.');if(tip||original?.tipAmount)entry.tipAmount=tip;
      const expected=model.reimbursementExpected.trim()?core.parseMoney(model.reimbursementExpected,'USD'):0;
      entry.reimbursementExpectedUSD=expected;
    }
    if(reimbursement){entry.reimbursement=true;if(!splitSource){entry.categoryId=src.categoryId;entry.subcategory=src.subcategory||'';}}
    if(model.refundOf){entry.refundOf=model.refundOf;const ref=s.transactions.find(t=>t.id===model.refundOf);if(ref&&!ref.allocations?.length&&entry.categoryId!==ref.categoryId)throw Error('Refund category must match the original expense.');}
    if(original?.refundOf&&!model.refundOf)entry.refundOf=null;
    if(occurrenceId)entry.occurrenceId=occurrenceId;
    if(model.recurrence&&!recurrenceEligible())throw Error('Recurring setup is not available for split or linked expenses. Remove the split or recurring setup.');
    if(model.recurrence?.installmentPlan&&amount!==model.recurrence.installmentPlan.firstAmount)throw Error('The amount changed after setting up installments. Open Recurring and review the first payment.');
    // Advisory only: check the final calculated amount, in the actual selected
    // transaction currency, before making any changes to the ledger.
    // Transfers and balance adjustments are intentionally not expense entries.
    const currencyChanged=!original||original.currency!==entry.currency||original.amount!==entry.amount;
    if(currencyChanged&&['expense','income','refund'].includes(entry.type)&&core.usdValue(entry.amount,entry.currency,entry.fx)>=1000000){
      const formatted=core.formatMoney(entry.amount,entry.currency,{compact:false});
      const otherCurrency=entry.currency==='USD'||entry.currency==='EUR'?' Did you mean LBP?':' Check that the selected currency is correct.';
      if(!window.confirm('Currency check: '+(entry.currency==='USD'?'USD '+formatted.replace(/^\$/,''):formatted)+' is an unusually large amount.'+otherCurrency+'\n\nOK: Save in '+entry.currency+'. Cancel: Return to edit the currency or amount.'))return;
    }
    const next=copy(s);let savedMessage='',variablePayment=null;
    const duplicateApproved=transaction=>{
      const matches=core.possibleDuplicateTransactions(s,transaction);
      if(!matches.length)return true;
      return window.confirm('Possible duplicate: '+(matches.length===1?'a matching transaction already exists':matches.length+' matching transactions already exist')+' with the same date, amount, currency'+(transaction.type==='transfer'?' and accounts':', account and category'+((transaction.subcategory||transaction.incomeSubcategory)?'/subcategory':'')+(transaction.payee?', and payee':''))+'. Save another anyway?');
    };

    if(model.type==='transfer'){
      let fee=null;if(model.withTransferFee){const feeAmount=core.parseMoney(model.feeAmount,native);if(!feeAmount||!feeCats.some(c=>c.id===model.feeCategoryId))throw Error('Enter the fee and choose a fee category.');fee={amount:feeAmount,categoryId:model.feeCategoryId,subcategory:model.feeSubcategory||'',payee:model.feePayee.trim()};}
      const transfer=core.saveTransferWithFee(next,entry,fee,original?.id||null);if(entry.carryoverSavings&&core.derive(next,asof).carryover<0)throw Error('This transfer exceeds your available carryover.');if(!original&&!duplicateApproved(transfer))return;savedMessage=fee?'Transfer and linked fee saved.':'Transfer saved.';
    }else if(original){const tx=core.updateTransaction(next,original.id,entry);if(model.recurrence&&recurrenceEligible()){core.createRecurringFromExpense(next,tx.id,model.recurrence);variablePayment=tx;savedMessage='Transaction updated and recurring plan created.';}}
    else if(occ){
      if(f.existingExpense?.value)throw Error('Select Use existing expense to link without creating another debit.');
      if(candidates.some(t=>t.likelyMatch)&&!window.confirm('A likely matching expense is already recorded. Create a separate new debit anyway? Choose Cancel, then Use existing expense if this is the same charge.'))return;
      variablePayment=core.payOccurrence(next,occ.id,entry);
    }else{
      const tx=core.addTransaction(next,entry);
      if(!duplicateApproved(tx))return;
      if(model.recurrence&&recurrenceEligible()){core.createRecurringFromExpense(next,tx.id,model.recurrence);variablePayment=tx;savedMessage='Expense saved and recurring plan created.';}
      const matches=model.recurrence?[]:core.matchingBillOccurrences(next,tx,asof);
      if(matches.length===1&&window.confirm('This expense matches '+matches[0].name+' due '+matches[0].dueDate+'. Link it to this bill? (No extra debit.)')){variablePayment=core.linkExistingExpense(next,matches[0].id,tx.id);savedMessage='Expense saved and linked to bill.';}
      else if(matches.length) savedMessage='Expense recorded. Matching bill remains unverified; link it from Bills.';
    }

    const budgetWarning=['expense','transfer'].includes(entry.type)?core.categoryBudgetWarnings(s,next,entry.date,asof):null;
    const commit=()=>confirmVariablePayment(root,next,variablePayment,()=>{ctx.onChange(next);if(ev.submitter?.dataset?.saveAnother!==undefined&&!original&&!occ&&!initialSource){ctx.openEntry({type:model.type,...(model.type==='expense'&&entry.categoryId?{categoryId:entry.categoryId}:model.type==='income'&&entry.incomeCategoryId?{incomeCategoryId:entry.incomeCategoryId}:{})})}else ctx.closeEntry();ctx.announce?.(savedMessage||(occ&&!original?'Payment recorded.':original?'Transaction updated.':reimbursement?'Reimbursement recorded.':'Transaction saved.'));});
    if(budgetWarning)confirmCategoryBudget(root,budgetWarning,ctx.privacy,commit);else commit();
  }catch(e){error(err,e?.message||'Could not save this transaction.');}};
 }
 draw();
}
export function renderAccounts(root,ctx,accountId,resume={}){
 const s=ctx.state, asof=today(ctx), bals=core.accountBalances(s,asof);
 const balances=Array.isArray(bals)?Object.fromEntries(bals.map(a=>[a.id,a.balance])):bals;
 let selected=accountId?s.accounts.find(a=>a.id===accountId):null, grouping='day';
 const precise=(n,c)=>ctx.privacy?'••••':core.formatMoney(n,c,{compact:false});
 const typeName=a=>accountTypes.find(x=>x.id===a.kind)?.name||'Other';
 const net=core.accountNetWorth(s,asof);
 const balance=a=>typeof balances?.[a.id]==='number'?balances[a.id]:balances?.[a.id]?.balance??a.opening??0;
 function back(){ctx.navigate('home');}
 function list(){
  root.innerHTML='<section class="pf-entry pf-account-list">'+heading('All accounts','Your recorded assets and liabilities.','Home')+'<div class="pf-worth-card"><span>Net worth'+(net.complete?'':' · partial')+'</span><strong>'+styledMoneyText(precise(net.netWorth,'USD'))+'</strong><div><span>Assets <b>'+esc(precise(net.assets,'USD'))+'</b></span><span>Liabilities <b>'+esc(precise(net.liabilities,'USD'))+'</b></span></div>'+(net.complete?'':'<small>Some nonzero foreign-currency accounts have no valuation rate. Set a rate in Edit account to complete these totals.</small>')+'</div><div class="pf-account-grid">' +s.accounts.filter(a=>!a.archived&&a.active!==false).map(a=>{const [bg,fg]=core.accountColors(a,s.accounts.findIndex(x=>x.id===a.id));return '<button type="button" class="pf-account-orb" style="--orb-bg:'+bg+';--orb-fg:'+fg+'" data-account="'+esc(a.id)+'">'+picture(a.icon)+'<span>'+esc(a.name)+'</span><strong>'+esc(money(balance(a),a.currency,ctx.privacy))+'</strong><small>'+esc(a.currency)+'</small></button>';}).join('')+'</div>'
  +'<button type="button" class="pf-primary" data-new-account>+ Add account</button>'
  +(s.accounts.some(a=>a.archived||a.active===false)?'<div class="pf-form-card"><h2>Closed accounts</h2>'+s.accounts.filter(a=>a.archived||a.active===false).map(a=>'<button type="button" class="pf-account-row" data-account="'+esc(a.id)+'"><span>'+esc(a.name)+' · '+esc(a.currency)+'</span><strong>'+esc(money(balance(a),a.currency,ctx.privacy))+'</strong></button>').join('')+'</div>':'')
  +'<p class="pf-entry-note">Transfers between your accounts are not income or expenses. Opening balances are separate from your salary.</p></section>';
  root.querySelector('[data-entry-back]').onclick=back;
  root.querySelector('[data-new-account]').onclick=()=>edit(null);
  root.querySelectorAll('[data-account]').forEach(b=>b.onclick=()=>ctx.navigate('accounts',{accountId:b.dataset.account}));
 }
 function detail(a){
  if(!a)return list();selected=a;
  const verification=core.accountVerificationStatus(s,a.id);
  const [bg,fg]=core.accountColors(a,s.accounts.findIndex(x=>x.id===a.id));const rows=core.accountLedger(s,a.id,asof).reverse(), groups=new Map();
  for(const row of rows){const key=grouping==='month'?row.transaction.date.slice(0,7):row.transaction.date;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
  const headingDate=key=>new Date((key.length===7?key+'-01':key)+'T12:00:00').toLocaleDateString('en-GB',grouping==='month'?{month:'long',year:'numeric'}:{weekday:'short',day:'numeric',month:'short',year:'numeric'});
  const summary=items=>{let inTotal=0,outTotal=0;for(const row of items){if(row.delta>0)inTotal+=row.delta;else outTotal-=row.delta;}return '<span class="pf-ledger-totals">'+(inTotal?'<span class="pf-ledger-in">IN <b>'+esc(precise(inTotal,a.currency))+'</b></span>':'')+(outTotal?'<span class="pf-ledger-out">OUT <b>'+esc(precise(outTotal,a.currency))+'</b></span>':'')+'</span>'};
  const ledgerPresentation=t=>{
   const cat=s.categories.find(c=>c.id===t.categoryId),income=core.incomeCategoryName(s,t.incomeCategoryId),[catBg,catFg]=colors({...cat,colorIndex:Math.max(0,s.categories.findIndex(c=>c.id===t.categoryId))});
   const other=s.accounts.find(x=>x.id===(t.accountId===a.id?t.toAccountId:t.accountId))?.name;
   let name=cat?.name||'Expense',glyph=cat?.icon||'wallet',bg=catBg,fg=catFg,subcategory=t.subcategory||'',payee=t.payee||'',extras=[];
   if(t.type==='income'){name=income==='Uncategorised'?'Income':income;glyph='income';bg='#d9efe3';fg='#35835b';subcategory=t.incomeSubcategory||'';}
   if(t.type==='refund'){name=t.reimbursement?'Reimbursement':'Refund';glyph='refund';bg='#d9efe3';fg='#35835b';subcategory=[cat?.name,t.subcategory].filter(Boolean).join(' · ');}
   if(t.type==='transfer'){name='Transfer';glyph='transfer';bg='#f7edbe';fg='#977b2e';subcategory=(t.accountId===a.id?'To ':'From ')+(other||'account');payee='';}
   if(t.type==='adjustment'){name='Balance adjustment';glyph='adjust';bg='#e6dcf9';fg='#7950ae';subcategory=t.direction==='decrease'?'Balance decrease':'Balance increase';payee='';}
   if(t.transferFeeOf){name='Transfer fee';glyph='bank';subcategory=[cat?.name,t.subcategory].filter(Boolean).join(' · ');}
   if(t.cashChange?.accountId===a.id){name='Change received';glyph='change';bg='#d9efe3';fg='#35835b';subcategory='Change from '+(s.accounts.find(x=>x.id===t.accountId)?.name||'Paying account');}
   else if(t.cashChange)extras.push('Expense '+precise(t.amount,t.currency)+' · Change received '+precise(t.cashChange.receivedAmount,s.accounts.find(x=>x.id===t.cashChange.accountId)?.currency||t.cashChange.receivingCurrency||'LBP'));
   if(t.allocations?.length){const allocationNames=[...new Set(core.transactionAllocations(t).map(v=>s.categories.find(c=>c.id===v.categoryId)?.name).filter(Boolean))];if(t.type==='expense')name='Split expense';extras.push(allocationNames.join(' · '));}
   if(t.payments?.length)extras.push('Split payment · total '+precise(t.amount,t.currency));
   if(t.note)extras.push(t.note);
   return {name,glyph,bg,fg,subcategory,payee,extras};
  };
  const ledgerRow=({transaction:t,delta,balance:running})=>{
   const x=ledgerPresentation(t);
   const meta=[grouping==='month'?t.date:'',x.subcategory].filter(Boolean).map(esc).join(' · ');
   const badges=(t.occurrenceId?'<span class="pf-ledger-chip">↻ Recurring</span>':'')+(core.favouriteFor(s,t.id)?'<span class="pf-ledger-chip pf-ledger-favourite">★ Favourite</span>':'');
   return '<button class="pf-account-row pf-ledger-row" type="button" data-tx="'+esc(t.id)+'"><span class="pf-ledger-icon" style="--ledger-bg:'+x.bg+';--ledger-ink:'+x.fg+'">'+categoryIcon(x.glyph)+'</span><span class="pf-ledger-info"><strong>'+esc(x.name)+'</strong>'+((meta||x.payee)?'<small class="pf-ledger-meta">'+meta+(meta&&x.payee?' · ':'')+(x.payee?'<span class="pf-ledger-payee">'+esc(x.payee)+'</span>':'')+'</small>':'')+(x.extras.length?'<small class="pf-ledger-extra">'+esc(x.extras.filter(Boolean).join(' · '))+'</small>':'')+(badges?'<span class="pf-ledger-chips">'+badges+'</span>':'')+'</span><span class="pf-ledger-money"><strong class="'+(delta>0?'pf-positive':'pf-negative')+'">'+(ctx.privacy?'••••':(delta>0?'+':'−')+esc(precise(Math.abs(delta),a.currency)))+'</strong><small>Balance '+esc(precise(running,a.currency))+'</small></span></button>';
  };
  const closed=a.archived||a.active===false;
  const action=(label,key,glyph,tone='')=>'<button class="pf-ledger-action '+tone+'" type="button" data-'+key+'>'+categoryIcon(glyph)+'<span>'+esc(label)+'</span></button>';
  const verifyClass=!verification?'unverified':verification.stale?'stale':'verified';
  const statusLabel=!verification?'Not yet verified':verification.stale?'Review required':'Verified';
  const verifyMarkup='<div class="pf-card-verification '+verifyClass+'" role="status"><strong>'+(!verification?'○ ':verification.stale?'! ':'✓ ')+statusLabel+'</strong>'+(verification?'<small>'+esc((verification.stale?'Previously verified ':'Last verified ')+verification.date)+'</small><small>'+esc(precise(verification.balance,verification.currency))+'</small>':'')+'</div>';
  root.innerHTML='<section class="pf-entry pf-account-ledger"><div class="pf-entry-head pf-ledger-back"><button class="pf-back" type="button" data-entry-back aria-label="Accounts">‹ <span>Accounts</span></button></div><div class="pf-account-detail" data-account-color="'+bg+'" style="--orb-bg:'+bg+';--orb-fg:'+fg+'"><div class="pf-account-card-name"><h1>'+esc(a.name)+'</h1><p>'+esc(typeName(a)+' · '+a.currency+(closed?' · Closed':''))+'</p></div><span class="pf-account-emblem">'+picture(a.icon)+'</span><div class="pf-account-balance-copy"><span>Current balance</span><strong>'+esc(precise(balance(a),a.currency))+'</strong><small>Opening balance '+esc(precise(a.opening??0,a.currency))+'</small></div>'+verifyMarkup+(a.note?'<small class="pf-account-note">'+esc(a.note)+'</small>':'')+'</div><div class="pf-account-detail-actions'+(closed?' closed':'')+'">'+(!closed?'<div class="pf-ledger-primary-actions">'+action('Add transaction','account-expense','plus','primary')+action('Transfer','account-transfer','transfer','transfer')+'</div>':'')+'<div class="pf-ledger-secondary-actions">'+action(ctx.privacy?'Reveal and edit account':'Edit account','edit-account','edit')+(!closed?action('Adjust balance','account-adjustment','adjust'):'')+action(ctx.privacy?'Reveal & verify balance':'Verify balance','account-verify','verify')+'</div></div>'
  +((a.archived||a.active===false)&&balance(a)!==0?'<p class="pf-entry-error" role="status">This closed account has a nonzero balance from older records. Reopen it to review or correct its balance.</p>':'')
  +'<div class="pf-ledger-title"><h2>Transactions</h2><div class="pf-ledger-segment"><button type="button" data-ledger-group="day" aria-pressed="'+(grouping==='day')+'">Day</button><button type="button" data-ledger-group="month" aria-pressed="'+(grouping==='month')+'">Month</button></div></div>'
  +(rows.length?[...groups].map(([key,items])=>'<div class="pf-form-card pf-ledger-group"><header><strong>'+esc(headingDate(key))+'</strong>'+summary(items)+'</header>'+items.map(ledgerRow).join('')+'</div>').join(''):'<div class="pf-form-card"><p class="pf-entry-note">No recorded activity yet.</p></div>')+'</section>';
  root.querySelectorAll('[data-ledger-group]').forEach(b=>b.onclick=()=>{grouping=b.dataset.ledgerGroup;detail(a);});
  root.querySelector('[data-entry-back]').onclick=()=>ctx.navigate('accounts');
  root.querySelector('[data-edit-account]').onclick=()=>{edit(a);globalThis.window?.scrollTo?.(0,0)};
  root.querySelector('[data-account-expense]')?.addEventListener('click',()=>ctx.openEntry({type:'expense',accountId:a.id}));
  root.querySelector('[data-account-transfer]')?.addEventListener('click',()=>ctx.openEntry({type:'transfer',accountId:a.id}));
  root.querySelector('[data-account-adjustment]')?.addEventListener('click',()=>{adjust(a);globalThis.window?.scrollTo?.(0,0)});
  root.querySelector('[data-account-verify]')?.addEventListener('click',()=>{verify(a);globalThis.window?.scrollTo?.(0,0)});
  root.querySelectorAll('[data-tx]').forEach(b=>b.onclick=()=>ctx.openEntry({transactionId:b.dataset.tx}));
 }
 function verify(a){
  const c=a.currency;
  function draw(date=asof,actual=''){
   const review=core.accountVerificationReview(s,a.id,date);
   const reviewRows=[...review.rows].reverse();
   const rowName=t=>t.transferFeeOf?'Transfer fee':t.cashChange?.accountId===a.id?'Change received':t.type==='transfer'?'Transfer':t.type==='adjustment'?'Balance adjustment':txLabel(t);
   root.innerHTML='<section class="pf-entry pf-account-reconcile pf-account-verification">'+heading('Verify balance',a.name+' · '+c,'Back')+
   '<form class="pf-entry-form" novalidate><div class="pf-form-card">'+label('Statement / count date','<input name="statementDate" type="date" required max="'+esc(asof)+'" value="'+esc(date)+'">','Use the statement closing date.')+
   '<div class="pf-reconcile-current"><span>Recorded balance on<time datetime="'+esc(date)+'">'+esc(new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}))+'</time></span><strong>'+styledMoneyText(core.formatMoney(review.balance,c,{compact:false}))+'</strong></div>'+
   label('Actual statement / counted balance','<input name="statementBalance" type="text" inputmode="decimal" required placeholder="Enter actual amount" value="'+esc(actual)+'">','Use a minus sign if you owe money.')+
   '<p class="pf-reconcile-preview" data-verification-preview aria-live="polite">Enter the actual balance to compare.</p><p class="pf-entry-note">Verification only reviews records; it never changes transactions or balances.</p></div>'+
   '<div class="pf-form-card"><div class="pf-verification-heading"><h2>Review transactions</h2>'+(!(a.archived||a.active===false)?'<button type="button" class="pf-secondary pf-review-add" data-review-add>+ Add transaction</button>':'')+'</div><p class="pf-entry-note">Tap any entry to edit or delete it. Add missing transactions if needed.</p>'+
   '<div class="pf-verification-rows">'+(reviewRows.length?reviewRows.map(r=>'<button type="button" class="pf-verification-row" data-tx="'+esc(r.transaction.id)+'"><span><strong>'+esc(rowName(r.transaction))+'</strong><small>'+esc(new Date(r.transaction.date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}))+'</small></span><b class="'+(r.delta>0?'pf-positive':'pf-negative')+'">'+(r.delta>=0?'+':'−')+esc(core.formatMoney(Math.abs(r.delta),c,{compact:false}))+'</b><span class="pf-review-chevron" aria-hidden="true">›</span></button>').join(''):'<p class="pf-entry-note">No transactions through this date.</p>')+'</div></div>'+
   '<div class="pf-entry-error" role="alert" hidden></div><button type="submit" class="pf-primary" data-verify-submit disabled>Mark balance verified</button><p class="pf-entry-note">Correct any discrepancy before marking the balance verified.</p></form></section>';
   const f=root.querySelector('form'),err=root.querySelector('.pf-entry-error'),preview=root.querySelector('[data-verification-preview]'),submit=root.querySelector('[data-verify-submit]');
   const target=()=>{const raw=f.statementBalance.value.trim(),negative=raw.startsWith('-');return core.parseMoney(negative?raw.slice(1):raw,c)*(negative?-1:1)};
   const refreshBalance=()=>{submit.disabled=true;try{
     if(!f.statementBalance.value.trim()){preview.textContent='Enter the actual balance to compare.';preview.classList?.remove('match','mismatch');return;}
     const difference=target()-review.balance;if(!Number.isSafeInteger(difference))throw Error('Balance difference is too large.');
     preview.textContent=difference===0?'Balances match. You can verify.':'Discrepancy: statement is '+core.formatMoney(Math.abs(difference),c,{compact:false})+(difference>0?' higher':' lower')+' than Finance.';
     preview.classList?.toggle('match',difference===0);preview.classList?.toggle('mismatch',difference!==0);submit.disabled=difference!==0;
   }catch(e){preview.textContent=e.message;preview.classList?.remove('match','mismatch');}};
   f.statementBalance.oninput=refreshBalance;
   const openReviewEntry=options=>ctx.openEntry(options,{name:'accounts',accountId:a.id,verifyDate:date,verifyActual:f.statementBalance.value});
   root.querySelectorAll('[data-tx]').forEach(b=>b.onclick=()=>openReviewEntry({transactionId:b.dataset.tx}));
   root.querySelector('[data-review-add]')?.addEventListener('click',()=>openReviewEntry({type:'expense',accountId:a.id,date}));
   f.statementDate.onchange=()=>{try{
     const nextDate=f.statementDate.value;core.accountVerificationReview(s,a.id,nextDate);
     draw(nextDate,f.statementBalance.value);
   }catch(e){f.statementDate.value=date;error(err,e.message);}};
   root.querySelector('[data-entry-back]').onclick=()=>{if(ctx.confirmDiscard?.()!==false){if(resume.verifyDate)ctx.navigate('accounts',{accountId:a.id},true);else detail(a);}};
   f.onsubmit=e=>{e.preventDefault();try{
     if(!f.reportValidity())return;
     const next=copy(s);core.verifyAccountBalance(next,a.id,date,target(),review.rows.filter(r=>r.checked).map(r=>r.transaction.id));ctx.onChange(next);if(resume.verifyDate)ctx.navigate('accounts',{accountId:a.id},true);ctx.announce?.('Balance verified for '+date+'. No balance was adjusted.');
   }catch(e){error(err,e.message);}};
   refreshBalance();
  }
  draw(resume.verifyDate||asof,resume.verifyActual||'');
 }
 function adjust(a){
  const current=balance(a),c=a.currency;
  root.innerHTML='<section class="pf-entry pf-account-reconcile">'+heading('Adjust balance',a.name+' · '+c,'Back')+'<form class="pf-entry-form" novalidate><div class="pf-form-card pf-adjust-recorded"><div class="pf-reconcile-current"><span>Recorded balance</span><strong>'+styledMoneyText(core.formatMoney(current,c,{compact:false}))+'</strong></div></div><div class="pf-form-card pf-adjust-actual">'+label('Actual current balance','<input name="actualBalance" type="text" inputmode="decimal" required placeholder="Enter actual balance" value="">','Enter the balance you see in your account now; use a minus sign if you owe money.')+'<p class="pf-reconcile-preview" data-reconcile-preview aria-live="polite">Enter the actual balance to calculate the difference.</p>'+ (c!=='USD'?label('Exchange rate ('+esc(c)+' per $1 USD)','<input name="adjustFx" type="text" inputmode="decimal" value="'+esc(core.currencyRate(s,c,a.id))+'" required>','Used for this adjustment only; no income or expense is created.'):'')+'</div><div class="pf-form-card pf-adjust-reason">'+label('Reason / note','<textarea name="adjustNote" rows="2" maxlength="1000" placeholder="Optional reason for correction"></textarea>')+'<p class="pf-entry-note">The app records only the difference as a balance adjustment dated '+esc(asof)+'. It does not change historical transactions or count as income or spending.</p></div><div class="pf-entry-error" role="alert" hidden></div><button type="submit" class="pf-primary">Save balance adjustment</button></form></section>';
  const f=root.querySelector('form'),err=root.querySelector('.pf-entry-error'),preview=root.querySelector('[data-reconcile-preview]');
  const target=()=>{const raw=f.actualBalance.value.trim();const negative=raw.startsWith('-');return core.parseMoney(negative?raw.slice(1):raw,c)*(negative?-1:1)};
  f.actualBalance.oninput=()=>{if(!preview)return;try{const difference=target()-current;if(!Number.isSafeInteger(difference))throw Error('Balance difference is too large.');preview.textContent=difference===0?'No adjustment needed.':(difference>0?'Increase by ':'Decrease by ')+core.formatMoney(Math.abs(difference),c,{compact:false});}catch(e){preview.textContent=f.actualBalance.value?e.message:'Enter the actual balance to calculate the difference.';}};
  root.querySelector('[data-entry-back]').onclick=()=>{if(ctx.confirmDiscard?.()!==false)detail(a);};
  f.onsubmit=e=>{e.preventDefault();if(!f.reportValidity())return;try{
    const actual=target(),difference=actual-current;
    if(!Number.isSafeInteger(difference))throw Error('Balance difference is too large.');
    if(!difference){ctx.clearDraft?.();detail(a);ctx.announce?.('Balance already matches. Nothing was recorded.');return;}
    const next=copy(s);core.addTransaction(next,{type:'adjustment',date:asof,accountId:a.id,currency:c,amount:Math.abs(difference),direction:difference>0?'increase':'decrease',fx:c==='USD'?1:core.normalizeFx(f.adjustFx.value,[c]),note:f.adjustNote.value.trim()||'Balance reconciliation'});ctx.onChange(next);ctx.announce?.('Balance adjusted to '+core.formatMoney(actual,c,{compact:false})+'.');
  }catch(e){error(err,e.message);}};
 }
 function edit(a){
  const hasHistory=a&&s.transactions.some(t=>core.transactionUsesAccount(t,a.id)),hasBills=a&&s.bills.some(b=>b.accountId===a.id&&b.active!==false),hasReferences=a&&core.accountHasReferences(s,a.id);
  const lock=!!(hasHistory||hasReferences),canDelete=a&&!lock&&balance(a)===0;
  let c=a?.currency||'USD',col=core.accountColors(a||{},a?s.accounts.findIndex(x=>x.id===a.id):s.accounts.length)[1];
  root.innerHTML='<section class="pf-entry pf-account-editor">'+heading(a?'Edit account':'New account','Choose any currency in Currency manager.','Back')+'<form class="pf-entry-form" novalidate><div class="pf-form-card">'+label('Account name','<input name="name" required maxlength="60" placeholder="e.g. Main bank" value="'+esc(a?.name||'')+'">')
  +label('Currency','<select name="currency" '+(lock?'disabled':'')+'>'+options(core.availableCurrencies(s),c,'')+'</select>',lock?'Locked once records or scheduled bills exist.':'')
  +label('Opening balance','<input name="opening" inputmode="decimal" type="text" required value="'+esc(moneyInput(a?.opening??0,c))+'">','Balance before recorded transactions. Negative for debt; not income.')
  +label('Account type','<select name="kind">'+options(accountTypes,a?.kind||'checking','')+'</select>')
  +label('Icon','<select name="icon">'+options(Object.entries(iconText).map(([id,name])=>({id,name})),a?.icon||'bank','')+'</select>')
  +label('Account note','<textarea name="accountNote" rows="2" maxlength="1000" placeholder="Optional note">'+esc(a?.note||'')+'</textarea>')
  +'<label class="pf-check-field"><input type="checkbox" name="excludeFromSpendable" '+(a?.includeInSpendable===false||['savings','reserve'].includes(a?.kind)?'checked':'')+(['savings','reserve'].includes(a?.kind)?' disabled':'')+'> Exclude from Available to spend</label><p class="pf-entry-note">Savings and reserve are always excluded. Balances and history stay recorded.</p>'
  +'<div data-account-fx '+(c!=='USD'?'':'hidden')+'>'+label('Account valuation override ('+esc(c)+' per $1 USD)','<input name="accountFx" inputmode="decimal" type="text" value="'+esc(a?.fx??'')+'" placeholder="'+esc(c!=='USD'&&core.currencyRate(s,c)?'Default '+core.currencyRate(s,c):'Use Settings default')+'">','Blank uses Settings rate. Current valuation only; does not change historical rates.')+'</div>'
  +'<fieldset class="pf-color-select"><legend>Color</legend>'+core.ACCOUNT_PALETTE.map(([bg,fg,n])=>'<label style="--orb-bg:'+bg+';--orb-fg:'+fg+'" title="'+n+'"><input type="radio" name="color" value="'+fg+'" '+(fg===col?'checked':'')+'><span aria-label="'+n+'"></span></label>').join('')+'</fieldset></div>'
  +'<div class="pf-entry-error" hidden role="alert"></div><button type="submit" class="pf-primary">'+(a?'Save account':'Create account')+'</button>'
  +(a&&!lock&&!canDelete?'<p class="pf-entry-note">Permanent deletion is only available for unused zero-balance accounts.</p>':'')
  +(a?'<div class="pf-entry-actions">'+((a.archived||a.active===false)?'<button class="pf-secondary" type="button" data-restore-account>Reopen account</button>':'<button class="pf-secondary" type="button" data-archive-account>Close account</button>')+(canDelete?'<button type="button" class="pf-danger" data-delete-account>Delete empty account</button>':'')+'</div>':'')+'</form></section>';
  root.querySelector('[data-entry-back]').onclick=()=>{if(ctx.confirmDiscard?.()===false)return;a?detail(a):list()};
  const f=root.querySelector('form'),err=root.querySelector('.pf-entry-error');
  f.currency.onchange=()=>{if(f.opening.value!==moneyInput(a?.opening??0,c)&&!window.confirm('Changing currency resets the unsaved opening balance. Continue?')){f.currency.value=c;return}c=f.currency.value;f.opening.value='0';f.accountFx.value='';const fxWrap=root.querySelector('[data-account-fx]');fxWrap.hidden=c==='USD';const caption=fxWrap.querySelector?.('.pf-field>span');if(caption)caption.textContent='Account valuation override ('+c+' per $1 USD)';f.accountFx.placeholder=core.currencyRate(s,c)?'Default '+core.currencyRate(s,c):'Use Settings default';};
  f.kind.onchange=()=>{const reserved=['savings','reserve'].includes(f.kind.value);if(reserved||f.excludeFromSpendable.disabled)f.excludeFromSpendable.checked=reserved;f.excludeFromSpendable.disabled=reserved;};
  f.onsubmit=e=>{e.preventDefault();if(!f.reportValidity())return;try{
   const name=f.elements.namedItem('name').value.trim();if(!name)throw Error('Enter an account name.');if(s.accounts.some(x=>x.id!==a?.id&&x.name.toLowerCase()===name.toLowerCase()))throw Error('An account already has that name.');
   const raw=f.opening.value.trim(),negative=raw.startsWith('-');const opening=core.parseMoney(negative?raw.slice(1):raw,c)*(negative?-1:1);if(!Number.isSafeInteger(opening))throw Error('Enter a valid opening balance.');
   if(a&&opening!==a.opening&&hasHistory&&!window.confirm('Changing the opening balance changes the historical and current balance. Continue?'))return;
   const updated={...a,id:a?.id||id(),name,currency:c,opening,note:f.accountNote.value.trim(),icon:f.icon.value,color:f.color.value,kind:f.kind.value,includeInSpendable:!f.excludeFromSpendable.checked&&!['savings','reserve'].includes(f.kind.value),archived:!!a?.archived};if(c!=='USD'&&f.accountFx.value.trim())updated.fx=core.normalizeRate(f.accountFx.value,c);else delete updated.fx;
   const next=copy(s);if(a)next.accounts[next.accounts.findIndex(x=>x.id===a.id)]=updated;else next.accounts.push(updated);core.assertAccountChangesAllowed(s,next);ctx.onChange(next);
  }catch(e){error(err,e?.message||'Could not save account.');}};
  const retire=(archive)=>{try{if(archive&&hasBills)throw Error('Move or deactivate recurring bills assigned to this account before closing it.');if(archive&&balance(a)!==0)throw Error('Settle the remaining account balance before closing. Transfer the money or reconcile the actual closing balance.');if(archive&&!window.confirm('Close this account? Its transaction history stays available, but it will not appear in active account selection.'))return;const next=copy(s),x=next.accounts.find(x=>x.id===a.id);x.archived=archive;if('active' in x)x.active=!archive;core.assertAccountChangesAllowed(s,next);ctx.onChange(next);}catch(e){error(err,e.message);}};
  root.querySelector('[data-archive-account]')?.addEventListener('click',()=>retire(true));
  root.querySelector('[data-restore-account]')?.addEventListener('click',()=>retire(false));
  root.querySelector('[data-delete-account]')?.addEventListener('click',()=>{if(!canDelete)return;if(!confirm('Permanently delete this unused zero-balance account?'))return;try{const next=copy(s);next.accounts=next.accounts.filter(x=>x.id!==a.id);if(next.settings.defaultAccountId===a.id)delete next.settings.defaultAccountId;for(const cat of [...next.categories,...core.incomeCategories(next)])if(cat.defaultAccountId===a.id)delete cat.defaultAccountId;core.assertAccountChangesAllowed(s,next);ctx.onChange(next);}catch(e){error(err,e.message);}});
 }
 if(selected&&resume.verifyDate)verify(selected);else if(selected)detail(selected);else list();
}
