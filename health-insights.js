import * as C from './core.js';
const day=s=>new Date(s+'T12:00:00Z'),iso=d=>d.toISOString().slice(0,10);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const monthStart=d=>d.slice(0,7)+'-01';
const monthShift=(d,n)=>{const t=day(d);const dayNum=t.getUTCDate();t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()+n);const last=new Date(t);last.setUTCMonth(last.getUTCMonth()+1,0);t.setUTCDate(Math.min(dayNum,last.getUTCDate()));return iso(t)};
const monthEnd=d=>C.shiftDate(monthShift(monthStart(d),1),-1);
const label=d=>day(d).toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
const dateLabel=d=>day(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const add=xs=>xs.reduce((n,x)=>{const r=n+x;if(!Number.isSafeInteger(r))throw Error('Amount total is too large.');return r},0);
const money=(n,ctx,c='USD')=>n===null||n===undefined?'—':ctx.privacy?'•••':C.formatMoney(n,c,{compact:false});
const pct=(n,ctx)=>n===null?'—':ctx.privacy?'•••':n.toFixed(1)+'%';
const card=(s,extra='')=>'<section class="v-card '+extra+'">'+s+'</section>';
const row=(label,value)=>'<div class="v-row v-list-item"><span>'+e(label)+'</span><strong class="v-wrap">'+e(value)+'</strong></div>';
const metric=(label,value)=>'<div><p>'+e(label)+'</p><strong class="v-wrap">'+e(value)+'</strong></div>';
const details=(title,body,open=false)=>'<details class="v-health-details" '+(open?'open':'')+'><summary><strong>'+e(title)+'</strong></summary>'+body+'</details>';
const firstRecorded=s=>s.transactions.map(t=>t.date).sort()[0]||null;
const savingsAccount=(s,id)=>['savings','reserve'].includes(s.accounts.find(a=>a.id===id)?.kind);

// Reconstructed closing book balances, using one consistent current valuation
// basis. The app does not know an account's actual opening date or market FX
// on a historical day; do not invent either or claim historical market values.
export function netWorthHistory(s,date,count=6,accountId=''){
 const earliest=firstRecorded(s),points=[];
 for(let i=count-1;i>=0;i--){
  const start=monthShift(monthStart(date),-i),end=i===0?date:monthEnd(start);
  if(i>0&&(!earliest||end<earliest))continue;
  const w=C.accountNetWorth(s,end);
  const a=accountId?C.accountBalances(s,end).find(a=>a.id===accountId):null;
  points.push({start,end,assets:w.complete?w.assets:null,liabilities:w.complete?w.liabilities:null,netWorth:w.complete?w.netWorth:null,unvalued:w.unvalued,account:a?{name:a.name,currency:a.currency,balance:a.balance}:null,partial:i===0&&date<monthEnd(date)});
 }
 return points;
}
export function savingsActivity(s,start,end){
 const r=C.spendingReport(s,{start,end});
 const movements=C.savingsMovements(s,r),contributions=movements.contributions,withdrawals=movements.withdrawals;
 return {start,end,income:r.income,netSpend:r.expenses,surplus:r.net,rate:r.income>0?r.net/r.income*100:null,contributions,withdrawals,netContributions:movements.net,hasRecords:r.transactions.length>0};
}
export function savingsHistory(s,date,count=6){
 const earliest=firstRecorded(s),current=C.cycleFor(date,s.settings.payday),points=[];
 let cursor=date;
 for(let i=0;i<count;i++){
  const c=C.cycleFor(cursor,s.settings.payday),end=i===0?date:c.end,plan=s.budgetPeriods?.[c.start];
  if(i===0||earliest&&end>=earliest){
   const r=savingsActivity(s,c.start,end);
   points.unshift({...r,target:plan?.savingsTarget??(c.start===current.start?s.settings.savingsTarget??0:null),partial:i===0&&date<c.end});
  }
  cursor=C.shiftDate(c.start,-1);
 }
 return {points,ytd:savingsActivity(s,date.slice(0,4)+'-01-01',date)};
}
export function commitmentsAnalysis(s,date){
 const from=[date,...s.bills.map(b=>b.start),...Object.values(s.occurrenceSnapshots||{}).map(o=>o.dueDate),...s.transactions.filter(t=>t.occurrence).map(t=>t.occurrence.dueDate)].sort()[0];
 const nextMonth=C.shiftDate(date,29),nextYear=C.shiftDate(monthShift(date,12),-1);
 const rows=C.occurrences(s,from,nextYear,date).filter(o=>!['paid','skipped'].includes(o.status));
 const kinds=['repeat','subscription','installment'];
 const total=xs=>add(xs.map(o=>o.usdMinor));
 const overdue=rows.filter(o=>o.dueDate<date);
 const month=rows.filter(o=>o.dueDate>=date&&o.dueDate<=nextMonth);
 const year=rows.filter(o=>o.dueDate>=date&&o.dueDate<=nextYear);
 const byKind=kinds.map(kind=>({kind,month:total(month.filter(o=>(o.kind||'repeat')===kind)),year:total(year.filter(o=>(o.kind||'repeat')===kind))}));
 const installments=s.bills.filter(b=>b.kind==='installment').map(b=>({id:b.id,name:b.name,currency:b.currency,paused:!!b.paused,...C.installmentProgress(s,b,date)})).filter(b=>b.outstanding>0||b.remainingScheduled>0);
 return {date,nextMonth,nextYear,overdue:total(overdue),month:total(month),year:total(year),byKind,installments};
}
function lineChart(points,get,ctx,chartLabel){
 const values=points.map(get);if(ctx.privacy)return '<p>Chart hidden in Private mode.</p>';
 if(!values.some(n=>n!==null))return '<p>No recorded values to chart.</p>';
 const valid=values.filter(n=>n!==null),lo=Math.min(0,...valid),hi=Math.max(0,...valid),span=hi-lo||1;
 const x=i=>20+i*320/Math.max(1,points.length-1),y=v=>16+(hi-v)/span*108;
 const segments=[];let active=[];
 values.forEach((n,i)=>{if(n===null){if(active.length)segments.push(active);active=[];}else active.push([x(i),y(n)])});if(active.length)segments.push(active);
 const svg=segments.map(segment=>'<polyline fill="none" stroke="#4c82b8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="'+segment.map(p=>p.map(x=>x.toFixed(2)).join(',')).join(' ')+'"/>'+segment.map(([a,b])=>'<circle cx="'+a.toFixed(2)+'" cy="'+b.toFixed(2)+'" r="3.6" fill="#4c82b8"/>').join('')).join('');
 return '<svg class="v-health-plot" viewBox="0 0 360 150" role="img" aria-label="'+e(chartLabel)+'"><line x1="12" y1="'+y(0).toFixed(2)+'" x2="348" y2="'+y(0).toFixed(2)+'" stroke="#b9cadd" stroke-dasharray="4 3"/>'+svg+points.map((p,i)=>'<text x="'+x(i).toFixed(2)+'" y="143" font-size="'+(points.length>6?8:10)+'" fill="#516780" text-anchor="middle">'+e(label(p.end).split(' ')[0])+'</text>').join('')+'</svg>';
}
export function commitmentsMarkup(s,date,ctx){
 const d=commitmentsAnalysis(s,date),names={repeat:'Repeating bills',subscription:'Subscriptions',installment:'Installments'};
 return card(details('Recurring commitments', '<p>Scheduled and unpaid amounts, using saved bill exchange rates. Overdue amounts are separate from future dates.</p><div class="v-grid2">'+metric('Next 30 days',money(d.month,ctx))+metric('Next 12 months',money(d.year,ctx))+metric('Overdue',money(d.overdue,ctx))+'</div><div class="v-list">'+d.byKind.map(x=>'<div class="v-list-item"><strong>'+e(names[x.kind])+'</strong><div class="v-grid2">'+metric('30 days',money(x.month,ctx))+metric('12 months',money(x.year,ctx))+'</div></div>').join('')+'</div><h3>Remaining installments</h3>'+(d.installments.map(i=>'<div class="v-list-item"><div class="v-row"><strong>'+e(i.name+(i.paused?' · Paused':''))+'</strong><strong>'+e(money(i.outstanding,ctx,i.currency))+'</strong></div><p>'+e(i.remainingScheduled+' scheduled payment'+(i.remainingScheduled===1?'':'s')+' remaining')+'</p></div>').join('')||'<p>No outstanding installment plans.</p>')));
}
export function renderFinancialHealth(root,ctx){
 const date=ctx.date||ctx.state.settings.demoDate||C.today(),s=ctx.state;
 let count=6,accountId='';
 root.classList.add('pf-view');
 const draw=()=>{
  const worth=netWorthHistory(s,date,count,accountId),now=worth.at(-1),savings=savingsHistory(s,date,count),current=savings.points.at(-1),t=savings.ytd;
  const chart=lineChart(worth,p=>p.netWorth,ctx,'Reconstructed net worth history');
  const account=s.accounts.find(a=>a.id===accountId);
  const opts=(rows,value)=>rows.map(([key,label])=>'<option value="'+e(key)+'"'+(String(key)===String(value)?' selected':'')+'>'+e(label)+'</option>').join('');
  root.innerHTML='<header><button type="button" class="v-quiet" data-health-back>‹ Insights</button><h1>Financial health</h1><p>See how your wealth and savings develop over time.</p></header>'+
   card('<div class="v-row"><h2>History</h2><label>Show<select data-health-period>'+opts([[3,'3 months'],[6,'6 months'],[12,'12 months']],count)+'</select></label></div><p>Current period through '+e(dateLabel(date))+'. Earlier periods use their recorded closing balances.</p>')+
   card(details('Net worth & account balances','<div class="v-grid2">'+metric('Assets',money(now.assets,ctx))+metric('Liabilities',money(now.liabilities,ctx))+metric('Net worth',money(now.netWorth,ctx))+'</div>'+chart+
    '<p>Reconstructed from saved opening balances and ledger movements, valued using current account exchange rates (not historical market prices). Missing valuation rates are shown as unavailable.</p>'+
    details('Monthly closing values',worth.map(p=>row(dateLabel(p.end),money(p.netWorth,ctx))).join(''))+
    '<label>Account balance history<select data-health-account>'+opts([['','Choose an account'],...s.accounts.map(a=>[a.id,a.name+' · '+a.currency])],accountId)+'</select></label>'+
    (account?lineChart(worth,p=>p.account?.balance??null,ctx,'Account balance history')+worth.map(p=>row(dateLabel(p.end),money(p.account?.balance,ctx,account.currency))).join(''):''),true))+
   card(details('Savings performance','<p>Actual income less net spending is the cash-flow surplus, not necessarily cash transferred to savings. A savings contribution is counted once; withdrawals offset tracked contributions.</p><div class="v-grid2">'+metric('This pay cycle surplus',money(current.surplus,ctx))+metric('Savings rate',pct(current.rate,ctx))+metric('Tracked net contributions',money(current.netContributions,ctx))+metric('Savings target',money(current.target,ctx))+'</div>'+
    '<h3>Year to date</h3><div class="v-grid2">'+metric('Actual income',money(t.income,ctx))+metric('Net spending',money(t.netSpend,ctx))+metric('Surplus',money(t.surplus,ctx))+metric('Savings rate',pct(t.rate,ctx))+metric('Net contributions',money(t.netContributions,ctx))+'</div>'+
    lineChart(savings.points,p=>p.hasRecords?p.surplus:null,ctx,'Pay-cycle surplus history')+
    details('Pay-cycle history',savings.points.map(p=>'<div class="v-list-item"><strong>'+e(dateLabel(p.start)+' – '+dateLabel(p.end))+'</strong><div class="v-grid2">'+metric('Income',money(p.income,ctx))+metric('Net spending',money(p.netSpend,ctx))+metric('Surplus',money(p.surplus,ctx))+metric('Savings rate',pct(p.rate,ctx))+metric('Net contributions',money(p.netContributions,ctx))+metric('Recorded target',money(p.target,ctx))+'</div></div>').join(''))+'<p>Older savings targets appear only where a historical plan was recorded.</p>',true));
  root.querySelector('[data-health-back]')?.addEventListener('click',()=>ctx.navigate('more'));
  root.querySelector('[data-health-period]')?.addEventListener('change',ev=>{count=Number(ev.target.value);draw()});
  root.querySelector('[data-health-account]')?.addEventListener('change',ev=>{accountId=ev.target.value;draw()});
 };
 draw();
}
