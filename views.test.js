import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,demoState,addTransaction} from './core.js';
import {renderView,reportWindows,calendarHeatLevel,readMonthlyPlan,applyMonthlyPlan,categoryAllocationBalance} from './views.js';
function screen(){return {classList:{add(){}},querySelectorAll(){return []},querySelector(){return null},innerHTML:'',prepend(){throw Error('Rendering unexpectedly failed')}}}
function render(name,state,extra={}){const root=screen();renderView(name,root,{state,date:state.settings.demoDate||'2026-12-28',privacy:false,onChange(){},navigate(){},openEntry(){},...extra});return root.innerHTML}
test('all detail screens render using both empty and demo data',()=>{
 for(const state of [createState(),demoState()])for(const name of ['activity','trends','budget','bills','categories','dashboard','reports'])assert.ok(render(name,state).length>500)
});
test('same elapsed reports use current period and exactly requested prior periods',()=>{
 const windows=reportWindows('2026-12-28','cycle',3,'elapsed',27);
 assert.equal(windows.length,4);assert.deepEqual(windows.map(({start,end})=>[start,end]),[['2026-12-27','2026-12-28'],['2026-11-27','2026-11-28'],['2026-10-27','2026-10-28'],['2026-09-27','2026-09-28']]);
});
test('completed comparisons exclude open period; calendar months clamp leap days',()=>{
 const windows=reportWindows('2027-03-31','month',3,'closed',27);
 assert.equal(windows.length,3);assert.deepEqual(windows[0],{start:'2027-02-01',end:'2027-02-28',fullEnd:'2027-02-28'});
 const elapsed=reportWindows('2028-03-31','month',3,'elapsed',27);assert.equal(elapsed[1].end,'2028-02-29');assert.equal(elapsed[0].end,'2028-03-31');
});
test('calendar uses actual paid date, not rent due date; home day navigation preselects correct day',()=>{
 const html=render('activity',demoState(),{selectedDate:'2026-12-27'});
 const day=(d)=>html.match(new RegExp('data-day="'+d+'"[\\s\\S]*?<\\/button>'))?.[0];
 assert.match(day('2026-12-27'),/v-dot v-paid/);assert.doesNotMatch(day('2026-12-28'),/v-dot v-paid/);
 assert.match(day('2026-12-27'),/aria-pressed="true"/);assert.match(html,/Paid 27 Dec · Actual \$900/);
});
test('private budget view hides actual edit fields and amounts by default',()=>{
 const html=render('budget',demoState(),{privacy:true});
 assert.match(html,/Reveal plan to edit/);assert.doesNotMatch(html,/\$3,200|value="3200"/);
});
test('payee labels are escaped before HTML insertion',()=>{
 const state=demoState();state.transactions.find(t=>t.id==='rent-current').payee='<img src=x onerror=alert(1)>';
 const html=render('activity',state,{selectedDate:'2026-12-27'});
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);assert.doesNotMatch(html,/<img src=x/);
});

test('trends payee filter and grouping use one display label and sum spelling variants across periods',()=>{
 const state=demoState();for(const [date,amount,payee] of [['2026-12-28',1000,'Demo Mart'],['2026-12-28',1500,'demo mart'],['2026-11-28',500,'DEMO MART'],['2026-12-28',200,'Demo Mart West']])addTransaction(state,{date,type:'expense',accountId:'bank',currency:'USD',amount,categoryId:'groceries',payee});
 const root=screen(), handlers={};root.querySelectorAll=selector=>selector==='[data-filter]'?[{addEventListener(type,fn){handlers.change=fn},dataset:{filter:'group'},value:'payee'}]:[];
 const ctx={state,date:'2026-12-28',privacy:false,onChange(){},navigate(){},openEntry(){}};
 renderView('trends',root,ctx);assert.equal((root.innerHTML.match(/value="demo mart"/g)||[]).length,1);assert.match(root.innerHTML,/value="demo mart west"/);
 handlers.change({}); assert.match(root.innerHTML,/<strong>Demo Mart<\/strong><strong>\$25<\/strong>/);assert.doesNotMatch(root.innerHTML,/<strong>demo mart<\/strong>/);
 root.querySelectorAll=selector=>selector==='[data-filter]'?[{addEventListener(type,fn){handlers.change=fn},dataset:{filter:'payee'},value:'demo mart'}]:[];renderView('trends',root,ctx);handlers.change({});assert.match(root.innerHTML,/v-value">\$25<\/strong>/);assert.match(root.innerHTML,/Prior: \$5/);
});

test('category details are actual transactions, distinguish fixed bills and include subcategory breakdown',()=>{
 const html=render('categories',demoState(),{categoryId:'home'});
 assert.match(html,/<h1>Home<\/h1>/);assert.match(html,/Flexible spending<\/p><strong>\$23/);assert.match(html,/Fixed bill spending<\/p><strong>\$900/);
 assert.match(html,/Subcategories/);assert.match(html,/Transactions/);assert.doesNotMatch(html,/Monthly plan/);
});
test('dashboard charts reflect posted income and expenses, and hide monetary values and proportions in private mode',()=>{
 const state=demoState(),html=render('dashboard',state);
 assert.match(html,/conic-gradient/);assert.match(html,/\$3,200/);assert.match(html,/\$1,122/);
 const privateHtml=render('dashboard',state,{privacy:true});assert.doesNotMatch(privateHtml,/conic-gradient|\$3,200|\$1,122/);
});
test('reports support a dedicated date-range editor and show actual posted total, not the budget',()=>{
 const html=render('reports',demoState());assert.match(html,/name="start"/);assert.match(html,/name="end"/);assert.match(html,/\$1,122/);assert.match(html,/Matching transactions/);assert.doesNotMatch(html,/Monthly plan/);
});
test('relative Reports preset rolls forward across new day and payday cycle',()=>{
 const state=createState(),root=screen(),ctx={state,date:'2026-12-28',privacy:false,onChange(){},navigate(){},openEntry(){}};
 renderView('reports',root,ctx);assert.match(root.innerHTML,/name="start" required value="2026-12-27"/);
 ctx.date='2027-01-28';renderView('reports',root,ctx);
 assert.match(root.innerHTML,/name="start" required value="2027-01-27"/);assert.match(root.innerHTML,/name="end" required value="2027-01-28"/);
});
test('Activity following today moves to new month, but explicitly selected historical day is retained',()=>{
 const state=createState(),root=screen(),ctx={state,date:'2026-12-31',privacy:false,onChange(){},navigate(){},openEntry(){},selectedDate:'2026-12-31'};
 renderView('activity',root,ctx);delete ctx.selectedDate;ctx.date='2027-01-01';renderView('activity',root,ctx);
 assert.match(root.innerHTML,/data-day="2027-01-01" type="button"[^>]*aria-pressed="true"/);
 ctx.selectedDate='2026-12-15';renderView('activity',root,ctx);delete ctx.selectedDate;ctx.date='2027-01-02';renderView('activity',root,ctx);
 assert.match(root.innerHTML,/data-day="2026-12-15" type="button"[^>]*aria-pressed="true"/);
});
test('unknown current cash valuation is explicit in budget and dashboard; unset limits distinct',()=>{
 const state=createState();state.accounts=[{id:'lb',name:'LBP cash',currency:'LBP',opening:89500}];
 const budget=render('budget',state);assert.match(budget,/class="large-amount">—/);assert.match(budget,/Available spending is unknown/);assert.match(budget,/Spending allowance/);assert.match(budget,/No prior records/);
 const dashboard=render('dashboard',state);assert.match(dashboard,/Available to spend<\/p><strong>—/);assert.match(dashboard,/Available spending is unknown/);
});

test('reimbursements page shows outstanding, receipts and net cost, with private amounts hidden',()=>{
 const s=demoState();const e=addTransaction(s,{type:'expense',date:'2026-11-28',amount:10000,currency:'USD',accountId:'cash',categoryId:'health',subcategory:'Doctor',payee:'Test doctor',reimbursementExpectedUSD:8000});
 addTransaction(s,{type:'refund',refundOf:e.id,reimbursement:true,date:'2026-12-28',amount:6000,currency:'USD',accountId:'bank',categoryId:'health',subcategory:'Doctor',payee:'Test insurance'});
 const html=render('reimbursements',s);assert.match(html,/Test doctor/);assert.match(html,/Part-received/);assert.match(html,/Test insurance/);assert.match(html,/Record reimbursement/);assert.match(html,/\$20/);assert.match(html,/\$40/);
 assert.doesNotMatch(render('reimbursements',s,{privacy:true}),/\$100|\$80|\$60|\$40|\$20/);
 assert.match(render('dashboard',s),/Reimbursements received/);
 assert.match(render('reimbursements',createState()),/No reimbursements yet/);
});

test('split category details and dashboard show allocated amounts, not duplicate payment totals',()=>{
 const s=demoState();addTransaction(s,{date:'2026-12-28',type:'expense',accountId:'cash',currency:'USD',amount:10000,categoryId:'groceries',payee:'QA store',allocations:[{categoryId:'groceries',amount:7000},{categoryId:'home',subcategory:'Maintenance',amount:3000}]});
 const home=render('categories',s,{categoryId:'home'});assert.match(home,/QA store/);assert.match(home,/Maintenance/);assert.match(home,/Total transaction: \$100/);assert.match(home,/−\$30/);
 const groc=render('categories',s,{categoryId:'groceries'});assert.match(groc,/−\$70/);assert.match(groc,/Total transaction: \$100/);
 assert.doesNotMatch(render('categories',s,{categoryId:'home',privacy:true}),/\$100|\$30/);
});

test('category history defaults to all dates while current cycle budget remains separate',()=>{
 const s=demoState();addTransaction(s,{date:'2026-10-05',type:'expense',accountId:'cash',currency:'USD',amount:1287,categoryId:'groceries',payee:'Older market'});
 const html=render('categories',s,{categoryId:'groceries'});
 assert.match(html,/Category history/);assert.match(html,/value="all" selected>All time/);
 assert.match(html,/Older market/);assert.match(html,/12.87/);
 assert.match(html,/Current pay cycle/);
});

test('new recurring bill defaults follow chosen category until explicitly set; existing schedules stay assigned',async()=>{
 const C=await import('./core.js'),state=demoState();
 state.settings.defaultAccountId='cash';C.setCategoryDefaultAccount(state,'home','wallet');
 const original=structuredClone(state.bills);
 const control=value=>({value,handlers:{},addEventListener(type,fn){this.handlers[type]=fn},scrollIntoView(){}});
 const root=screen();let html='',fields={},buttons={},form=null,holder={innerHTML:''};
 Object.defineProperty(root,'innerHTML',{get(){return html},set(value){
  html=value;fields={};buttons={};form=null;
  const match=html.match(/<form[^>]*data-bill-form>[\s\S]*?<\/form>/);
  if(match){
   for(const m of match[0].matchAll(/<select name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)){
    const opts=[...m[2].matchAll(/<option value="([^"]*)"([^>]*)>/g)];
    fields[m[1]]=control((opts.find(x=>x[2].includes('selected'))||opts[0])?.[1]||'');
   }
   for(const m of match[0].matchAll(/<input name="([^"]+)"[^>]*>/g))fields[m[1]]=control(m[0].match(/value="([^"]*)"/)?.[1]||'');
   form=control('');form.elements={namedItem:n=>fields[n]||null};form.querySelector=s=>s==='[data-bill-rates]'?holder:null;
  }
  buttons['[data-new-bill]']=control('');
  buttons['[data-cancel-bill]']=control('');
  const edit=control('');edit.dataset={billEdit:'internet'};buttons['[data-bill-edit]']=edit;
 }});
 root.querySelector=selector=>selector==='[data-bill-form]'?form:fields[selector.match(/select\[name="([^"]+)"\]/)?.[1]]||null;
 root.querySelectorAll=selector=>selector==='[data-bill-form]'?(form?[form]:[]):selector==='[data-bill-form] select[name="categoryId"]'?(fields.categoryId?[fields.categoryId]:[]):buttons[selector]?[buttons[selector]]:[];
 const ctx={state,date:'2026-12-28',privacy:false,onChange(){throw Error('Draft selection must not write state.');},navigate(){},openEntry(){}};
 try{
  renderView('bills',root,ctx);buttons['[data-new-bill]'].handlers.click({});
  assert.equal(fields.accountId.value,C.defaultAccount(state,{categoryId:fields.categoryId.value}).id);
  fields.categoryId.value='home';fields.categoryId.handlers.change({});
  assert.equal(fields.accountId.value,'wallet');
  fields.accountId.value='bank';fields.accountId.handlers.change({});
  fields.categoryId.value='groceries';fields.categoryId.handlers.change({});
  assert.equal(fields.accountId.value,'bank');
  buttons['[data-cancel-bill]'].handlers.click({});
  buttons['[data-bill-edit]'].handlers.click({});
  const saved=original.find(x=>x.id==='internet');
  assert.equal(fields.accountId.value,saved.accountId);assert.equal(fields.currency.value,saved.currency);
  fields.categoryId.value='home';fields.categoryId.handlers.change({});
  assert.equal(fields.accountId.value,saved.accountId);
  assert.deepEqual(state.bills,original);
 }finally{buttons['[data-cancel-bill]']?.handlers.click?.({});}
});


test('calendar spending intensity uses exact posted USD net spending, not scheduled amounts or private data',()=>{
 assert.deepEqual([-100,0,1,4999,5000,14999,15000,29999,30000,999999].map(calendarHeatLevel),[0,0,1,1,2,2,3,3,4,4]);
 const s=demoState(),html=render('activity',s,{selectedDate:'2026-12-28'});
 assert.match(html,/data-day="2026-12-27"[^>]*data-heat="4"/);
 assert.match(html,/data-day="2026-12-28"[^>]*data-heat="3"/);
 assert.match(html,/data-day="2027-01-02"[^>]*data-heat="0"/); // scheduled bill only
 assert.match(html,/v-heat-legend/);
 const priv=render('activity',s,{privacy:true,selectedDate:'2026-12-28'});
 assert.doesNotMatch(priv,/data-heat=|v-heat-legend/);
});

test('calendar marks the current date independently from selection and privacy',()=>{
 const s=demoState();
 for(const privacy of [false,true]){
   const html=render('activity',s,{selectedDate:'2026-12-27',privacy});
   assert.match(html,/data-day="2026-12-28"[^>]*aria-pressed="false"[^>]*aria-current="date"[^>]*><span class="v-today-marker"/);
   assert.match(html,/data-day="2026-12-27"[^>]*aria-pressed="true"/);
   assert.equal((html.match(/aria-current="date"/g)||[]).length,1);
 }
});

test('budget removes obsolete settings and keeps amounts hidden in privacy mode',()=>{
 const s=demoState();s.settings.flexibleSpendingLimit=80000;s.settings.plannedBillsTotal=160000;s.settings.buffer=10000;
 const html=render('budget',s);
 assert.match(html,/data-edit-plan/);assert.doesNotMatch(html,/data-plan-form|name="(?:plannedBillsTotal|flexibleSpendingLimit|buffer|expectedIncome)"|Advanced plan settings/);
 assert.match(html,/class="large-amount">\$934/);
 assert.match(html,/Manage bills →/);assert.match(html,/Carryover<\/span><b>\$0/);
 assert.doesNotMatch(render('budget',s,{privacy:true}),/name="carryover"|\$934/);
});

test('Budget cycle selector precedes overview heading in both privacy modes',()=>{
 for(const privacy of [false,true])assert.match(render('budget',demoState(),{privacy}),/<b>27 Dec – 26 Jan 2027<\/b>[\s\S]*?<h2>Budget overview<\/h2>/);
});

test('monthly plan shows all calculated totals, preserves old manual overrides and scope',()=>{
 const s=demoState(),html=render('budget',s);
 assert.match(html,/Income received<\/span><b>\$3,200/);
 assert.match(html,/Bills this cycle<\/span><b>\$1,394/);
 assert.match(html,/Fixed unpaid \$350 · Variable unpaid \$144/);
 assert.match(html,/Savings target<\/span><b>\$650/);
 assert.match(html,/Spending allowance<\/span><b>\$1,156/);
 assert.match(html,/\$222 spent<\/span><span>\$934 left/);
 assert.doesNotMatch(html,/data-plan-form/);
 const f=new FormData();f.set('savingsTarget','650');f.set('carryover','100');
 const plan=readMonthlyPlan(f);assert.deepEqual(plan,{savingsTarget:65000,carryover:10000});
 applyMonthlyPlan(s,'2026-12-27',plan,'ongoing');assert.equal(s.settings.carryover,0);assert.equal(s.budgetPeriods['2026-12-27'].carryover,10000);assert.equal(s.settings.expectedIncome,320000);
 f.set('savingsTarget','700');f.set('carryover','200');
 applyMonthlyPlan(s,'2026-12-27',readMonthlyPlan(f),'once');assert.equal(s.settings.savingsTarget,65000);assert.equal(s.budgetPeriods['2026-12-27'].savingsTarget,70000);assert.equal(s.budgetPeriods['2026-12-27'].carryover,20000);
});
test('monthly plan updates confirmed bills and allowance when actual bills are paid',()=>{
 const s=demoState();
 addTransaction(s,{date:'2026-12-28',type:'expense',accountId:'cash',currency:'USD',amount:1000,fixed:true,categoryId:'bills'});
 s.budgetPeriods['2026-12-27'].budgets.groceries+=5000;
 let html=render('budget',s);assert.match(html,/Bills this cycle<\/span><b>\$1,404/);assert.match(html,/Variable unpaid \$144/);assert.match(html,/Spending allowance<\/span><b>\$1,146/);
 s.settings.plannedBillsTotal=150000;s.settings.flexibleSpendingLimit=0;html=render('budget',s);
 assert.doesNotMatch(html,/name="(?:plannedBillsTotal|flexibleSpendingLimit)"/);assert.match(html,/class="large-amount">\$924/);
});
test('variable estimates are distinguished on the calendar and bill list',()=>{
 const s=demoState(),html=render('activity',s,{selectedDate:'2027-01-05'});
 assert.match(html,/~ Includes variable estimate/);assert.match(html,/estimated variable bill/);assert.match(html,/Est\. \$55/);
 const bills=render('bills',s);assert.match(bills,/Variable recurring bills/);assert.match(bills,/Est\. \$89/);
});

test('monthly spending estimates expose the allowance, allocated total and unallocated remainder',()=>{
 const s=demoState(),html=render('budget',s);
 assert.match(html,/Monthly spending estimates/);assert.match(html,/data-allocation-total>\$1,200/);assert.match(html,/data-allocation-balance class="v-negative">-\$88/);
 assert.match(html,/Category allocations exceed the allowance by \$44/);assert.match(html,/Allocated<\/span><b>\$1,200/);assert.match(html,/Unallocated <span aria-hidden="true">⌄<\/span><\/button><b>\$0/);assert.match(html,/\$44 used<\/span><span class="v-negative">\$44 over/);assert.match(html,/data-reserve-toggle/);assert.match(html,/data-category-estimate-remaining[^>]*>\$307 remaining/);
 assert.deepEqual(categoryAllocationBalance(115600,{groceries:35000,fuel:20000,other:30000}),{allocated:85000,remaining:30600});
 assert.deepEqual(categoryAllocationBalance(115600,{groceries:40000,fuel:20000,other:30000}),{allocated:90000,remaining:25600});
 assert.deepEqual(categoryAllocationBalance(115600,{groceries:0}),{allocated:0,remaining:115600});
 assert.throws(()=>categoryAllocationBalance(115600,{groceries:-1}));
 assert.throws(()=>categoryAllocationBalance(115600,{groceries:Number.MAX_SAFE_INTEGER,fuel:1}));
 assert.doesNotMatch(render('budget',s,{privacy:true}),/data-allocation-total|\$1,200/);
});

test('depleted headline distinguishes overspending, unpaid bills and the actual cash needed',async()=>{
 const C=await import('./core.js'),s=C.createState();s.demo=true;s.settings.demoDate='2027-01-10';s.settings.savingsTarget=80000;
 s.accounts=[{id:'bank',name:'Bank',currency:'USD',opening:28500,kind:'checking'},{id:'saving',name:'Savings',currency:'USD',opening:200000,kind:'savings'}];s.budgetPeriods['2026-12-27']={carryover:28500};
 const tx=x=>C.addTransaction(s,{date:'2027-01-10',type:'expense',accountId:'bank',currency:'USD',categoryId:'groceries',...x});
 tx({type:'income',date:'2026-12-27',amount:375000});tx({type:'transfer',amount:64500,toAccountId:'saving'});
 tx({type:'expense',fixed:true,amount:92300});C.upsertBill(s,{id:'utility',name:'Utility',amount:33500,currency:'USD',start:'2027-01-20',day:20,mode:'manual',categoryId:'home',accountId:'bank'});
 tx({amount:197700});tx({accountId:'saving',amount:74500});
 let h=render('budget',s);assert.match(h,/Overspent<\/span><b>\$745/);assert.match(h,/Bills still to pay<\/span><b>\$335/);assert.match(h,/Bill funding<\/span><b>Covered/);
 tx({amount:40000});h=render('budget',s);
 assert.match(h,/Overspent<\/span><b>\$1,145/);assert.match(h,/Bills still to pay<\/span><b>\$335/);assert.match(h,/Cash needed for bills<\/span><b>\$245/);assert.match(h,/Already covered<\/span><b>\$90/);assert.match(h,/Old savings used<\/span><b>\$100/);
 assert.doesNotMatch(render('budget',s,{privacy:true}),/\$1,145|\$245|budget-hero-alert-row/);
});

test('zero available because savings are underfunded is not falsely displayed as overspending',()=>{
 const s=createState();s.demo=true;s.settings.demoDate='2027-01-10';s.settings.savingsTarget=80000;s.accounts=[{id:'bank',name:'Bank',currency:'USD',opening:0,kind:'checking'}];
 const h=render('budget',s);assert.match(h,/Cash needed for savings<\/span><b>\$800/);assert.doesNotMatch(h,/Overspent<\/span>/);
});
