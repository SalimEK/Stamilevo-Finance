import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from './core.js';
const clone=s=>structuredClone(s);
function setup(date='2026-12-28'){
 const s=C.createState();s.demo=true;s.settings.demoDate=date;
 s.accounts=[
  {id:'cash',name:'Cash',currency:'USD',opening:0,kind:'cash'},
  {id:'lb',name:'LBP cash',currency:'LBP',opening:0,kind:'cash',fx:'89500'},
  {id:'saving',name:'Savings',currency:'USD',opening:0,kind:'savings'}
 ];return s;
}
const tx=(s,e)=>C.addTransaction(s,{date:s.settings.demoDate,type:'expense',accountId:'cash',currency:'USD',amount:1000,categoryId:'groceries',...e});
const bill=(s,extra={})=>C.upsertBill(s,{id:'rent',name:'Rent',amount:20000,currency:'USD',day:28,start:'2026-12-28',mode:'manual',categoryId:'home',subcategory:'Rent',accountId:'cash',...extra});
test('demo reconciles every approved homepage value',()=>{
 const s=C.demoState();const d=C.derive(s);
 assert.equal(d.income,320000);assert.equal(d.expenses,112200);assert.equal(d.available,93400);assert.equal(d.priorExpenses,99800);
 assert.equal(d.remainingBills,49400);assert.equal(d.flexibleBudget,120000);assert.equal(d.flexibleSpent,22200);assert.equal(d.unassigned,-4400);
 assert.deepEqual(d.accounts.map(a=>a.balance),[394016,61600,12600,20000,368500,100000,45000,13425000]);
 assert.deepEqual(d.categories.slice(0,6).map(c=>[c.spent,c.limit,c.prior]),[[4300,35000,4300],[4100,20000,2500],[3500,20000,2000],[2300,15000,500],[1200,15000,300],[2400,15000,200]]);
 assert.equal(d.bills[0].dueDate,'2026-12-28');assert.equal(d.bills[0].paidDate,'2026-12-27');
});
test('27th pay cycle boundaries and month/day clamping',()=>{
 assert.deepEqual(C.cycleFor('2026-12-28'),{start:'2026-12-27',end:'2027-01-26',next:'2027-01-27',daysRemaining:30,elapsedDays:2,totalDays:31});
 assert.equal(C.cycleFor('2027-01-26').start,'2026-12-27');assert.equal(C.cycleFor('2027-01-27').start,'2027-01-27');
 assert.equal(C.cycleFor('2024-02-28',31).end,'2024-02-28');assert.equal(C.cycleFor('2024-02-29',31).start,'2024-02-29');
 assert.equal(C.cycleFor('2025-02-28',31).next,'2025-03-31');assert.equal(C.cycleFor('2027-01-01',1).end,'2027-01-31');
 assert.throws(()=>C.cycleFor('2025-02-29'));assert.throws(()=>C.cycleFor('2026-12-01',0));
});
test('minor units and precise historical FX rounding',()=>{
 assert.equal(C.parseMoney('12.34'),1234);assert.equal(C.parseMoney('89,500','LBP'),89500);
 assert.throws(()=>C.parseMoney('0.001'));assert.throws(()=>C.parseMoney('1.1','LBP'));assert.throws(()=>C.parseMoney('-1'));
 assert.equal(C.convertMoney(89500,'LBP','USD','89500'),100);
 assert.equal(C.convertMoney(101,'USD','LBP','89500'),90395);
 assert.equal(C.convertMoney(1,'USD','LBP','1.5'),0);assert.equal(C.formatMoney(1250),'$12.50');
 const s=setup();tx(s,{type:'income',amount:100000});
 const e=tx(s,{amount:89500,currency:'LBP',accountId:'lb',fx:'89500'});
 assert.equal(e.usdMinor,100);s.accounts[1].fx='90000';assert.equal(C.derive(s).expenses,100);
 assert.throws(()=>tx(s,{currency:'LBP',accountId:'lb',fx:0}));
});
test('expected income is not spendable before received',()=>{
 const s=setup();s.settings.expectedIncome=100000;s.accounts[0].opening=100000;assert.equal(C.derive(s).available,0);
 tx(s,{type:'income',amount:100000});assert.equal(C.derive(s).available,100000);
});
test('bill reservation clears exactly once and payment does not double deduct',()=>{
 const s=setup();tx(s,{type:'income',amount:100000});s.budgets.groceries=50000;s.settings.savingsTarget=10000;bill(s);
 const before=C.derive(s);assert.equal(before.remainingBills,20000);
 const first=C.payOccurrence(s,'rent@2026-12-28',{date:'2026-12-27'});
 const second=C.payOccurrence(s,'rent@2026-12-28',{date:'2026-12-28'});
 assert.equal(first.id,second.id);assert.equal(s.transactions.length,2);
 const after=C.derive(s);assert.equal(after.remainingBills,0);assert.equal(after.expenses,20000);assert.equal(after.available,before.available);
 assert.equal(after.bills[0].paidDate,'2026-12-27');
 const edited=C.updateTransaction(s,first.id,{amount:21000,date:'2026-12-28'});assert.equal(edited.occurrenceId,first.occurrenceId);assert.equal(C.derive(s).expenses,21000);
 C.deleteTransaction(s,first.id);assert.equal(C.derive(s).remainingBills,20000);assert.equal(C.derive(s).expenses,0);assert.equal(C.validateState(s),true);
});
test('transfer and savings earmark accounting never treat movement as expense',()=>{
 const s=setup();tx(s,{type:'income',amount:100000});s.settings.savingsTarget=20000;
 const before=C.derive(s);assert.equal(before.available,80000);
 tx(s,{type:'transfer',amount:20000,toAccountId:'saving',savingsContribution:true});
 let d=C.derive(s);assert.equal(d.available,before.available);assert.equal(d.savingsRemaining,0);assert.equal(d.expenses,0);assert.equal(d.accounts[2].balance,20000);
 tx(s,{type:'transfer',amount:10000,toAccountId:'lb',fx:'89500',toAmount:8950000});
 d=C.derive(s);assert.equal(d.expenses,0);assert.equal(d.income,100000);assert.equal(d.accounts[1].balance,8950000);
 assert.throws(()=>tx(s,{type:'transfer',toAccountId:'cash'}));
 assert.throws(()=>tx(s,{type:'transfer',toAccountId:'saving',toAmount:12}));
});
test('expense/refund links preserve ledger and reject excessive refunds',()=>{
 const s=setup();tx(s,{type:'income',amount:100000});s.budgets.groceries=50000;
 const e=tx(s,{amount:1000,payee:'Test'});
 tx(s,{type:'refund',refundOf:e.id,amount:600});
 assert.equal(C.derive(s).expenses,400);assert.equal(C.derive(s).flexibleSpent,400);
 assert.throws(()=>tx(s,{type:'refund',refundOf:e.id,amount:500}));
 assert.throws(()=>C.deleteTransaction(s,e.id));assert.throws(()=>C.updateTransaction(s,e.id,{amount:500}));
 assert.equal(C.validateState(s),true);
});
test('separate automatic verification, overdue, failed and skipped occurrence states',()=>{
 const s=setup('2026-12-29');bill(s,{mode:'auto'});let o=C.occurrences(s,'2026-12-27','2027-01-26')[0];
 assert.equal(o.status,'pending');assert.equal(C.derive(s).expenses,0);
 C.setOccurrenceStatus(s,o.id,'failed');assert.equal(C.derive(s).remainingBills,20000);
 C.setOccurrenceStatus(s,o.id,'skipped');assert.equal(C.derive(s).remainingBills,0);
 assert.throws(()=>C.payOccurrence(s,o.id));C.setOccurrenceStatus(s,o.id,null);
 assert.equal(C.derive(s).remainingBills,20000);
 const b=C.upsertBill(s,{...s.bills[0],id:'manual',mode:'manual'});assert.equal(C.occurrences(s,'2026-12-28','2026-12-28').find(o=>o.billId===b.id).status,'overdue');
});
test('monthly day 31 clamps, weekly/yearly anchors and prospective edits retain past occurrence',()=>{
 const s=setup('2027-03-15');bill(s,{start:'2026-12-31',day:31});
 assert.deepEqual(C.occurrences(s,'2026-12-01','2027-03-31').map(o=>o.dueDate),['2026-12-31','2027-01-31','2027-02-28','2027-03-31']);
 C.upsertBill(s,{...s.bills[0],day:15,amount:25000},'2027-03-15');
 const old=C.occurrences(s,'2027-02-01','2027-03-31');assert.deepEqual(old.map(o=>[o.dueDate,o.amount]),[['2027-02-28',20000],['2027-03-15',25000]]);
 C.archiveBill(s,'rent','2027-03-16');assert.equal(C.occurrences(s,'2027-04-01','2027-05-01').length,0);
 C.upsertBill(s,{...s.bills[0],id:'weekly',name:'Weekly',frequency:'weekly',start:'2027-03-01',active:true,end:undefined,effectiveStart:undefined});
 assert.deepEqual(C.occurrences(s,'2027-03-17','2027-03-30').filter(x=>x.billId==='weekly').map(o=>o.dueDate),['2027-03-22','2027-03-29']);
 C.upsertBill(s,{...s.bills[0],id:'yearly',name:'Annual',frequency:'yearly',start:'2024-02-29',day:29,active:true,end:undefined,effectiveStart:undefined});
 assert.deepEqual(C.occurrences(s,'2025-01-01','2027-12-31').filter(x=>x.billId==='yearly').map(o=>o.dueDate),['2025-02-28','2026-02-28','2027-02-28']);
 assert.equal(C.validateState(s),true);
});
test('prior comparison uses same number of elapsed days, and full optional period',()=>{
 const s=setup('2026-12-28');tx(s,{date:'2026-11-27',amount:1000});tx(s,{date:'2026-11-29',amount:2000});
 const prior=C.priorCycles(s,undefined,1,true)[0];assert.equal(prior.end,'2026-11-28');assert.equal(prior.expenses,1000);
 assert.equal(C.priorCycles(s,undefined,1,false)[0].expenses,3000);
});
test('strict backup validation, duplicate payments and malformed date integrity',()=>{
 const s=C.demoState();assert.equal(C.validateState(s),true);
 let bad=clone(s);bad.transactions.push({...bad.transactions.find(t=>t.id==='rent-current'),id:'duplicate-rent'});assert.throws(()=>C.validateState(bad),/Duplicate bill payment/);
 bad=clone(s);bad.transactions[0].accountId='missing';assert.throws(()=>C.validateState(bad));
 bad=clone(s);bad.transactions[0].date='2026-02-31';assert.throws(()=>C.validateState(bad));
 bad=clone(s);bad.transactions[0].usdMinor=1;assert.throws(()=>C.validateState(bad),/conversion/);
 bad=clone(s);bad.budgets.missingCategory=100;assert.throws(()=>C.validateState(bad));
});
test('actual account balances cap spendable cash and budget deficit is explicit',()=>{
 const s=setup();tx(s,{type:'income',amount:100000});bill(s);s.settings.savingsTarget=10000;s.budgets.groceries=100000;
 s.accounts.push({id:'held',name:'Held',currency:'USD',opening:0,kind:'checking',includeInSpendable:false});
 tx(s,{type:'transfer',amount:60000,toAccountId:'held'});
 let d=C.derive(s);assert.equal(d.available,10000);assert.equal(d.cashAfterReservations,10000);
 tx(s,{amount:15000});d=C.derive(s);assert.equal(d.available,0);assert.ok(d.deficit>0);
});
test('savings contribution cannot inflate income-plan availability even with large past balance and no allocation',()=>{
 const s=setup();s.accounts[0].opening=500000;tx(s,{type:'income',amount:100000});s.settings.savingsTarget=20000;
 const before=C.derive(s);assert.equal(before.available,80000);assert.equal(before.cashPlan,80000);assert.equal(before.flexibleBudget,0);assert.equal(before.budgetConfigured,false);
 tx(s,{type:'transfer',amount:20000,toAccountId:'saving',savingsContribution:true});
 const after=C.derive(s);assert.equal(after.available,before.available);assert.equal(after.cashPlan,before.cashPlan);assert.equal(after.savingsRemaining,0);
 tx(s,{type:'transfer',amount:5000,toAccountId:'saving',savingsContribution:true});assert.equal(C.derive(s).available,75000);
 s.budgets.groceries=0;assert.equal(C.derive(s).budgetConfigured,true);assert.equal(C.derive(s).available,75000);s.settings.flexibleSpendingLimit=0;assert.equal(C.derive(s).available,75000);
});
test('prior-cycle unpaid bills stay reserved until late payment; early payment settles future occurrence without duplicate',()=>{
 const s=setup('2026-12-29');s.accounts[0].opening=500000;tx(s,{type:'income',amount:200000});
 bill(s,{day:26,start:'2026-12-26'});
 const before=C.derive(s);
 assert.equal(before.remainingBills,40000);assert.equal(before.bills[0].status,'overdue');
 C.payOccurrence(s,'rent@2026-12-26',{date:'2026-12-29'});
 const late=C.derive(s);assert.equal(late.remainingBills,20000);assert.equal(late.expenses,20000);assert.equal(late.available,before.available);
 const history=C.occurrences(s,'2026-12-26','2026-12-26')[0];assert.equal(history.paidDate,'2026-12-29');assert.equal(history.status,'paid');
 C.payOccurrence(s,'rent@2027-01-26',{date:'2026-12-29'});
 assert.equal(C.derive(s).remainingBills,0);assert.equal(C.derive(s).available,before.available);
 assert.equal(C.occurrences(s,'2027-01-26','2027-01-26')[0].paidDate,'2026-12-29');assert.equal(s.transactions.filter(t=>t.occurrenceId).length,2);
 assert.equal(C.validateState(s),true);
});

test('merchant reports unify casing and preserve original written labels and branch distinctions',()=>{
 const s=setup();tx(s,{amount:1000,payee:'Demo Mart'});tx(s,{amount:1500,payee:'demo mart'});tx(s,{amount:200,payee:'Demo Mart West'});
 assert.equal(C.spendingReport(s,{payee:'DEMO MART'}).expenses,2500);assert.equal(C.spendingReport(s,{payee:'Demo Mart West'}).expenses,200);assert.equal(C.spendingReport(s).expenses,2700);
 assert.deepEqual(s.payees,['Demo Mart','Demo Mart West']);assert.deepEqual(s.transactions.map(t=>t.payee),['Demo Mart','demo mart','Demo Mart West']);
 const restored=structuredClone(s);C.validateState(restored);assert.equal(C.spendingReport(restored,{payee:'demo mart'}).expenses,2500);
});
test('zero LBP balance needs no rate; unknown nonzero spendable FX never yields definite available',()=>{
 const s=setup();delete s.accounts[1].fx;tx(s,{type:'income',amount:100000});
 tx(s,{type:'transfer',amount:100000,toAccountId:'saving',savingsContribution:false});
 let d=C.derive(s);assert.equal(d.available,0);assert.equal(d.cashKnown,true);
 s.accounts[1].opening=89500;d=C.derive(s);
 assert.equal(d.available,null);assert.equal(d.cashKnown,false);assert.equal(d.cashAfterReservations,null);assert.deepEqual(d.unknownFXAccounts,['lb']);assert.equal(C.validateState(s),true);
 s.accounts[1].opening=-89500;assert.equal(C.derive(s).available,null);
 s.accounts[1].fx='89500';assert.equal(C.derive(s).available,0);
 delete s.accounts[1].fx;s.accounts[1].active=false;assert.equal(C.derive(s).cashKnown,true);assert.equal(C.derive(s).available,0);
});
test('savings internal moves do not count twice, withdrawals offset contributions',()=>{
 const s=setup();s.settings.savingsTarget=60000;
 s.accounts.push({id:'reserve',name:'Reserve',currency:'USD',opening:0,kind:'reserve'});
 tx(s,{type:'income',amount:200000});
 tx(s,{type:'transfer',amount:60000,toAccountId:'saving',savingsContribution:true});
 let d=C.derive(s);assert.equal(d.savingsContributed,60000);assert.equal(d.available,140000);
 // Accept legacy records containing an erroneously checked internal transfer without counting it.
 tx(s,{type:'transfer',amount:60000,accountId:'saving',toAccountId:'reserve',savingsContribution:true});
 d=C.derive(s);assert.equal(d.savingsContributed,60000);assert.equal(d.available,140000);
 tx(s,{type:'transfer',amount:20000,accountId:'reserve',toAccountId:'cash'});
 d=C.derive(s);assert.equal(d.savingsContributed,40000);assert.equal(d.savingsRemaining,20000);assert.equal(d.available,140000);
 assert.equal(C.validateState(s),true);
});
test('ambiguous comma money cannot silently become inflated amount',()=>{
 for(const value of ['1,25','1,2,3','12,34.56','1.234,50','1234,000','1,234,5'])assert.throws(()=>C.parseMoney(value,'USD'),/decimal point/);
 assert.equal(C.parseMoney('1,234.50','USD'),123450);assert.equal(C.parseMoney('12.50','USD'),1250);assert.equal(C.parseMoney('1,234','LBP'),1234);
 assert.throws(()=>C.parseMoney('1.50','LBP'),/decimal places/);
});
test('refunds on manually fixed expenses never distort the flexible budget',()=>{
 const s=setup();
 const expense=tx(s,{type:'expense',amount:10000,fixed:true});
 tx(s,{type:'refund',amount:4000,refundOf:expense.id});
 const d=C.derive(s);assert.equal(d.expenses,6000);assert.equal(d.flexibleSpent,0);assert.equal(d.categories.find(c=>c.id==='groceries').spent,0);
});
test('unset budget and absent history remain distinct from explicit zero allocations',()=>{
 const s=setup();let d=C.derive(s);assert.equal(d.budgetConfigured,false);assert.equal(d.priorKnown,false);assert.equal(d.categories[0].limitConfigured,false);
 s.budgets.groceries=0;d=C.derive(s);assert.equal(d.budgetConfigured,true);assert.equal(d.categories.find(c=>c.id==='groceries').limitConfigured,true);
 tx(s,{type:'income',date:'2026-11-27',amount:10000});d=C.derive(s);assert.equal(d.priorKnown,true);assert.equal(d.priorExpenses,0);
});

test('reconcile already posted automatic bill without duplicate debit or reservation',()=>{
 const s=setup();tx(s,{type:'income',amount:100000});bill(s,{name:'Netflix',amount:1299,mode:'auto',payee:'Netflix'});
 const e=tx(s,{amount:1299,payee:'Netflix',categoryId:'home'});
 const id='rent@2026-12-28';
 assert.equal(C.derive(s).available,97402);assert.equal(C.derive(s).possibleUnlinkedBills,1);
 assert.equal(C.existingBillExpenses(s,id)[0].id,e.id);assert.equal(C.existingBillExpenses(s,id)[0].likelyMatch,true);
 assert.deepEqual(C.matchingBillOccurrences(s,e).map(o=>o.id),[id]);
 C.linkExistingExpense(s,id,e.id);
 assert.equal(s.transactions.length,2);assert.equal(C.derive(s).available,98701);assert.equal(C.derive(s).expenses,1299);assert.equal(C.derive(s).remainingBills,0);assert.equal(C.derive(s).flexibleSpent,0);
 assert.equal(C.accountBalances(s)[0].balance,98701);assert.equal(C.derive(s).possibleUnlinkedBills,0);
 assert.throws(()=>C.linkExistingExpense(s,id,e.id));assert.equal(C.existingBillExpenses(s,id).length,0);
 assert.equal(C.validateState(s),true);
 C.updateTransaction(s,e.id,{amount:1399});assert.equal(C.derive(s).available,98601);assert.equal(C.derive(s).remainingBills,0);
 C.unlinkBillExpense(s,e.id);assert.equal(C.derive(s).expenses,1399);assert.equal(C.derive(s).remainingBills,1299);
 C.linkExistingExpense(s,id,e.id);C.deleteTransaction(s,e.id);assert.equal(C.derive(s).expenses,0);assert.equal(C.derive(s).remainingBills,1299);assert.equal(C.validateState(s),true);
});
test('manual bill reconciliation accepts explicit changed amount and rejects non-expenses, duplicates and skipped',()=>{
 const s=setup();const income=tx(s,{type:'income',amount:100000});bill(s);
 const e=tx(s,{amount:19900,payee:'Landlord',categoryId:'home'});
 const id='rent@2026-12-28';
 C.upsertBill(s,{...s.bills[0],id:'rent2',name:'Other bill'});
 assert.throws(()=>C.linkExistingExpense(s,id,income.id));assert.equal(C.matchingBillOccurrences(s,e).length,0);
 C.setOccurrenceStatus(s,id,'skipped');assert.throws(()=>C.linkExistingExpense(s,id,e.id));C.setOccurrenceStatus(s,id,null);
 assert.equal(C.existingBillExpenses(s,id)[0].likelyMatch,false);
 const original=structuredClone(e);C.linkExistingExpense(s,id,e.id);
 assert.equal(e.amount,original.amount);assert.equal(e.payee,original.payee);assert.equal(e.accountAmount,original.accountAmount);
 assert.throws(()=>C.linkExistingExpense(s,'rent2@2026-12-28',e.id));
 tx(s,{type:'refund',amount:100,categoryId:'home',refundOf:e.id});
 assert.equal(C.derive(s).flexibleSpent,0);
 C.unlinkBillExpense(s,e.id);assert.equal(C.derive(s).flexibleSpent,19800);assert.equal(C.validateState(s),true);
});

test('duplicate advisory requires matching date, amount, account, currency, type, category, subcategory and payee',()=>{
 const s=C.demoState(),input={type:'expense',date:'2026-12-28',currency:'USD',accountId:'cash',categoryId:'groceries',amount:5177,payee:''};
 const t=C.addTransaction(s,input);
 assert.deepEqual(C.possibleDuplicateTransactions(s,input).map(x=>x.id),[t.id]);
 for(const changes of [{categoryId:'home'},{date:'2026-12-27'},{amount:5178},{accountId:'bank'},{currency:'LBP'},{type:'refund'},{subcategory:'Supermarket'},{payee:'Different shop'}])assert.equal(C.possibleDuplicateTransactions(s,{...input,...changes}).length,0,JSON.stringify(changes));
 const income={type:'income',date:input.date,currency:'USD',accountId:'cash',amount:6333,incomeCategoryId:'demo-salary',incomeSubcategory:'',payee:''};
 const ic=C.addTransaction(s,income);
 assert.deepEqual(C.possibleDuplicateTransactions(s,income).map(x=>x.id),[ic.id]);
 assert.equal(C.possibleDuplicateTransactions(s,{...income,incomeCategoryId:'demo-freelance'}).length,0);
 assert.equal(C.possibleDuplicateTransactions(s,{...income,incomeSubcategory:'Bonus'}).length,0);
 const split=C.addTransaction(s,{...input,amount:7391,allocations:[{categoryId:'groceries',amount:5000},{categoryId:'home',amount:2391}]});
 const reversed={...input,amount:7391,categoryId:'home',allocations:[...split.allocations].reverse()};
 assert.deepEqual(C.possibleDuplicateTransactions(s,reversed).map(x=>x.id),[split.id]);
 assert.equal(C.possibleDuplicateTransactions(s,{...reversed,allocations:[{categoryId:'home',amount:7391}]}).length,0);
 assert.equal(C.possibleDuplicateTransactions(s,{...reversed,allocations:[{categoryId:'home',amount:3000},{categoryId:'groceries',amount:4391}]}).length,0);
});

test('old caps and aggregate reserves are retained as data but not applied to the simplified plan',()=>{
 const s=setup();tx(s,{type:'income',amount:200000});bill(s);s.settings.savingsTarget=20000;s.settings.plannedBillsTotal=50000;s.settings.flexibleSpendingLimit=60000;s.settings.buffer=10000;
 s.budgets={groceries:20000};
 let d=C.derive(s);assert.equal(d.flexibleBudget,20000);assert.equal(d.billReserveRemaining,20000);assert.equal(d.additionalBillReserve,0);assert.equal(d.available,160000);
 C.payOccurrence(s,'rent@2026-12-28',{date:'2026-12-28',accountId:'cash',currency:'USD',amount:20000});
 d=C.derive(s);assert.equal(d.billReserveRemaining,0);assert.equal(d.available,160000);assert.equal(d.fixedSpent,20000);
 const paid=tx(s,{amount:10000,fixed:true,categoryId:'bills'});
 d=C.derive(s);assert.equal(d.fixedSpent,30000);assert.equal(d.available,150000);
 tx(s,{amount:12000});d=C.derive(s);assert.equal(d.available,138000);
 C.addTransaction(s,{type:'refund',refundOf:paid.id,date:'2026-12-28',amount:1000,categoryId:'bills',accountId:'cash',currency:'USD'});
 d=C.derive(s);assert.equal(d.fixedSpent,29000);assert.equal(d.available,139000);assert.equal(s.settings.flexibleSpendingLimit,60000);assert.equal(C.validateState(s),true);
});
test('legacy explicit values no longer affect active allocation or bills',()=>{
 const s=setup();s.budgets={groceries:25000};s.settings.flexibleSpendingLimit=50000;s.settings.plannedBillsTotal=10000;
 s.budgetPeriods['2026-12-27']={flexibleSpendingLimit:0,plannedBillsTotal:null};
 const d=C.derive(s);assert.equal(d.flexibleBudget,25000);assert.equal(d.budgetConfigured,true);assert.equal(d.plannedBillsTotal,null);
 assert.equal(C.cycleSpendingPlan(s,'2027-01-27').limit,25000);assert.equal(C.validateState(s),true);
 s.settings.flexibleSpendingLimit=-1;assert.throws(()=>C.validateState(s));
});

test('variable recurring bill reserves estimate, moves actual into confirmed bills and recomputes allowance',()=>{
 const s=setup('2026-12-28');tx(s,{type:'income',amount:200000});s.settings.savingsTarget=20000;
 bill(s);bill(s,{id:'electricity',name:'Electricity',amount:10000,amountType:'variable',estimateMethod:'average',day:10,start:'2027-01-10',mode:'auto',autoRecordFrom:'2026-12-28'});
 let d=C.derive(s);assert.equal(d.confirmedBills,20000);assert.equal(d.variableBillsRemaining,10000);assert.equal(d.spendingAllowance,150000);assert.equal(s.bills.find(b=>b.id==='electricity').mode,'manual');
 C.payOccurrence(s,'electricity@2027-01-10',{date:'2026-12-28',amount:8500});
 d=C.derive(s);assert.equal(d.confirmedBills,28500);assert.equal(d.variableBillsRemaining,0);assert.equal(d.spendingAllowance,151500);assert.equal(d.flexibleSpent,0);assert.equal(d.available,151500);
 const future=C.occurrences(s,'2027-02-10','2027-02-10')[0];assert.equal(future.amount,8500);assert.equal(future.amountType,'variable');assert.equal(future.autoRecordFrom,undefined);
 const paid=C.occurrences(s,'2027-01-10','2027-01-10')[0];assert.equal(paid.amount,10000);assert.equal(paid.paidAmount,8500);assert.equal(paid.status,'paid');
 const txid=paid.transactionId;assert.equal(C.payOccurrence(s,paid.id).id,txid);assert.equal(s.transactions.filter(t=>t.occurrenceId===paid.id).length,1);
 C.deleteTransaction(s,txid);d=C.derive(s);assert.equal(d.variableBillsRemaining,10000);assert.equal(d.confirmedBills,20000);assert.equal(d.spendingAllowance,150000);assert.equal(C.validateState(s),true);
});
test('smart variable estimates average last three posted actuals only; manual override and no automatic posting',()=>{
 const s=setup('2027-04-20');s.accounts[0].opening=1000000;
 const b=bill(s,{id:'electricity',name:'Electricity',amount:10000,amountType:'variable',estimateMethod:'average',start:'2026-12-10',day:10});
 for(const [date,amount] of [['2026-12-10',6000],['2027-01-10',9000],['2027-02-10',12000],['2027-03-10',15000]])C.payOccurrence(s,'electricity@'+date,{date,amount});
 assert.equal(C.variableBillEstimate(s,b).amount,12000);assert.equal(C.variableBillEstimate(s,b,'2027-02-20').amount,9000);
 assert.equal(C.occurrences(s,'2027-04-10','2027-04-10')[0].amount,12000);
 assert.equal(C.recordDueBills(s).recorded,0);
 C.upsertBill(s,{...b,estimateMethod:'manual',amount:11000},'2027-04-21');
 assert.equal(C.occurrences(s,'2027-05-10','2027-05-10')[0].amount,11000);
 assert.equal(C.occurrences(s,'2027-04-10','2027-04-10')[0].amount,12000);
 assert.equal(C.validateState(s),true);
});
test('a differing variable bill payment entered manually is linkable without a duplicate expense',()=>{
 const s=setup('2027-01-10');const b=bill(s,{id:'electricity',name:'Electricity',amount:10000,amountType:'variable',start:'2027-01-10',day:10});
 const expense=tx(s,{amount:13000,categoryId:b.categoryId,subcategory:b.subcategory,payee:'Electricity'});
 const matches=C.matchingBillOccurrences(s,expense);assert.equal(matches.length,1);assert.equal(matches[0].billId,b.id);
 C.linkExistingExpense(s,matches[0].id,expense.id);const d=C.derive(s);assert.equal(d.fixedSpent,13000);assert.equal(d.flexibleSpent,0);assert.equal(d.variableBillsRemaining,0);assert.equal(s.transactions.length,1);assert.equal(C.validateState(s),true);
});

test('confirmation overrides only the next variable occurrence, without changing later smart estimates',()=>{
 const s=setup('2027-04-20');s.accounts[0].opening=1000000;
 const b=bill(s,{id:'electricity',name:'Electricity',amount:10000,amountType:'variable',estimateMethod:'average',start:'2027-01-10',day:10});
 const t=C.payOccurrence(s,'electricity@2027-01-10',{date:'2027-01-10',amount:8500});
 let proposed=C.nextVariableBillEstimate(s,t.id);
 assert.equal(proposed.dueDate,'2027-02-10');assert.equal(proposed.amount,8500);assert.equal(proposed.count,1);
 assert.throws(()=>C.confirmNextVariableEstimate(s,t.id,'2027-03-10',9500));
 assert.throws(()=>C.confirmNextVariableEstimate(s,t.id,proposed.dueDate,0));
 C.confirmNextVariableEstimate(s,t.id,proposed.dueDate,9500);
 assert.equal(C.occurrences(s,'2027-02-10','2027-02-10')[0].amount,9500);
 assert.equal(C.occurrences(s,'2027-03-10','2027-03-10')[0].amount,8500);
 const second=C.payOccurrence(s,'electricity@2027-02-10',{date:'2027-02-10',amount:7500});
 assert.equal(second.occurrence.amount,9500);
 proposed=C.nextVariableBillEstimate(s,second.id);assert.equal(proposed.amount,8000);assert.equal(proposed.count,2);
 C.confirmNextVariableEstimate(s,second.id,proposed.dueDate,8000);
 assert.equal(C.occurrences(s,'2027-03-10','2027-03-10')[0].amount,8000);
 assert.equal(C.validateState(s),true);
 C.deleteTransaction(s,second.id);assert.equal(C.occurrences(s,'2027-03-10','2027-03-10')[0].amount,8500);
 assert.equal(C.validateState(s),true);
});
test('confirmed next amount follows neither a rescheduled date nor another currency, and unlink removes it',()=>{
 const s=setup('2027-01-15');const b=bill(s,{id:'electricity',name:'Electricity',amount:10000,amountType:'variable',estimateMethod:'manual',start:'2027-01-10',day:10});
 const t=C.payOccurrence(s,'electricity@2027-01-10',{date:'2027-01-10',amount:8500});
 assert.equal(C.nextVariableBillEstimate(s,t.id).amount,10000);
 C.confirmNextVariableEstimate(s,t.id,'2027-02-10',9500);
 C.upsertBill(s,{...b,day:11},'2027-02-01');
 assert.equal(C.occurrences(s,'2027-02-11','2027-02-11')[0].amount,10000);
 C.unlinkBillExpense(s,t.id);assert.equal(t.nextVariableEstimate,undefined);assert.equal(C.validateState(s),true);
});
test('fixed, ended and skipped future schedules do not trigger incorrect estimate confirmations',()=>{
 const s=setup('2027-01-15');const fixedBill=bill(s,{id:'rent',start:'2027-01-10',day:10});
 const t=C.payOccurrence(s,'rent@2027-01-10',{date:'2027-01-10'});assert.equal(C.nextVariableBillEstimate(s,t.id),null);
 const b=bill(s,{id:'electricity',name:'Electricity',amount:10000,amountType:'variable',start:'2027-01-10',day:10});
 const v=C.payOccurrence(s,'electricity@2027-01-10',{date:'2027-01-10',amount:8500});
 C.setOccurrenceStatus(s,'electricity@2027-02-10','skipped');assert.equal(C.nextVariableBillEstimate(s,v.id).dueDate,'2027-03-10');
 C.archiveBill(s,b.id);assert.equal(C.nextVariableBillEstimate(s,v.id),null);
});

test('unallocated allowance funds over-budget and unestimated categories without capping available cash',()=>{
 const s=setup();tx(s,{type:'income',amount:100000});s.budgets={groceries:40000,fuel:50000};
 let d=C.derive(s);assert.equal(d.available,100000);assert.equal(d.categoryReserve.remaining,10000);
 const before=clone(s);tx(s,{amount:45000,categoryId:'groceries'});d=C.derive(s);
 assert.equal(d.categoryReserve.overBudgetSpent,5000);assert.equal(d.categoryReserve.remaining,5000);assert.equal(d.categoryReserve.shortfall,0);assert.equal(d.available,55000);
 const w=C.categoryBudgetWarnings(before,s,'2026-12-28');assert.equal(w.warnings[0].over,5000);assert.equal(w.newShortfall,false);
 const previous=clone(s);tx(s,{amount:7000,categoryId:'other'});d=C.derive(s);
 assert.equal(d.categoryReserve.unallocatedSpent,7000);assert.equal(d.categoryReserve.remaining,-2000);assert.equal(d.categoryReserve.shortfall,2000);
 assert.equal(C.categoryBudgetWarnings(previous,s,'2026-12-28').newShortfall,true);
 assert.equal(d.available,48000);assert.equal(d.spendingAllowance,100000);assert.equal(d.categoryAllocated,90000);
});
test('category warning is advisory, excludes bills, and ignores obsolete total cap',()=>{
 const s=setup();tx(s,{type:'income',amount:100000});s.budgets={groceries:40000,fuel:50000};s.settings.flexibleSpendingLimit=60000;
 const before=clone(s);tx(s,{amount:43000,categoryId:'groceries',fixed:true});
 assert.deepEqual(C.categoryBudgetWarnings(before,s,'2026-12-28').warnings,[]);
 const prev=clone(s);tx(s,{amount:65000,categoryId:'fuel'});let w=C.categoryBudgetWarnings(prev,s,'2026-12-28');
 assert.equal(w.warnings[0].over,15000);assert.equal(w.globalOver,0);
});

test('carryover rolls actual unused money across multiple cycles once, and savings movement is separate',()=>{
 const s=setup('2027-02-28');s.settings.savingsTarget=20000;s.budgetPeriods['2026-12-27']={carryover:0,savingsTarget:20000};
 tx(s,{date:'2026-12-27',type:'income',amount:100000});tx(s,{date:'2026-12-30',amount:30000});
 tx(s,{date:'2026-12-31',type:'transfer',amount:20000,toAccountId:'saving',savingsContribution:true});
 assert.equal(C.carryoverForCycle(s,'2027-01-27'),50000);
 tx(s,{date:'2027-01-27',type:'income',amount:100000});tx(s,{date:'2027-01-29',amount:60000});
 tx(s,{date:'2027-01-30',type:'transfer',amount:20000,toAccountId:'saving',savingsContribution:true});
 assert.equal(C.carryoverForCycle(s,'2027-02-27'),70000);
 tx(s,{date:'2027-02-27',type:'income',amount:100000});
 let d=C.derive(s);assert.equal(d.carryover,70000);assert.equal(d.available,150000);
 tx(s,{date:'2027-02-28',type:'transfer',amount:10000,toAccountId:'saving',carryoverSavings:true,savingsContribution:true});
 d=C.derive(s);assert.equal(d.carryover,60000);assert.equal(d.carryoverMoved,10000);assert.equal(d.savingsContributed,0);assert.equal(d.savingsRemaining,20000);assert.equal(d.available,140000);
 assert.equal(C.validateState(s),true);
});
test('carryover carries cash for unpaid prior bills without reserving the same funds twice',()=>{
 const s=setup('2027-01-27');s.budgetPeriods['2026-12-27']={carryover:0};tx(s,{date:'2026-12-27',type:'income',amount:100000});
 bill(s,{id:'rent',start:'2026-12-28',day:28,amount:20000});tx(s,{date:'2026-12-29',amount:30000});
 assert.equal(C.carryoverForCycle(s,'2027-01-27'),70000);
 const d=C.derive(s);assert.equal(d.carryover,70000);assert.equal(d.remainingBills,40000);assert.equal(d.available,30000);
});

test('budget overview reconciles the cycle, tracks automatic savings and old savings spent',()=>{
 const s=setup('2027-01-10');s.accounts[0].opening=28500;s.accounts[2].opening=200000;
 s.settings.savingsTarget=80000;s.budgetPeriods['2026-12-27']={carryover:28500};
 s.budgets={fuel:21000,groceries:50000,home:97000};
 tx(s,{type:'income',date:'2026-12-27',amount:375000});
 tx(s,{type:'transfer',amount:64500,toAccountId:'saving'});
 tx(s,{fixed:true,amount:92300,categoryId:'home'});
 for(const [id,amount,day,amountType] of [['fixed',18700,15,'fixed'],['variable',14800,18,'variable']])
   C.upsertBill(s,{id,name:id,amount,currency:'USD',day,start:'2027-01-'+day,amountType,categoryId:'home',accountId:'cash',mode:'manual'});
 tx(s,{amount:26400,categoryId:'fuel'});tx(s,{amount:52300});tx(s,{amount:42500,categoryId:'home'});tx(s,{amount:1200,categoryId:'other'});
 let d=C.derive(s);
 assert.equal(d.totalFunds,403500);assert.equal(d.totalBills,125800);assert.equal(d.totalExpenseBudget,323500);
 assert.equal(d.spendingAllowance,197700);assert.equal(d.available,75300);assert.equal(d.savingsContributed,64500);assert.equal(d.savingsStatus,'in-progress');
 assert.equal(d.categoryReserve.reserveUsed,8900);assert.equal(d.reserveBreakdown.reduce((a,x)=>a+x.amount,0),8900);
 tx(s,{amount:75300,categoryId:'home'});tx(s,{amount:20000,accountId:'saving',categoryId:'home'});
 d=C.derive(s);assert.equal(d.available,0);assert.equal(d.savingsContributed,44500);assert.equal(d.allowanceRemaining,-20000);assert.equal(d.savingsStatus,'shortfall');
 tx(s,{amount:44500,accountId:'saving',categoryId:'home'});assert.equal(C.derive(s).savingsContributed,0);
 tx(s,{amount:10000,accountId:'saving',categoryId:'home'});d=C.derive(s);
 assert.equal(d.savingsContributed,-10000);assert.equal(d.savingsRemaining,90000);assert.equal(d.allowanceRemaining,-74500);assert.equal(d.deficit,74500);assert.equal(d.expenses,364500);
 assert.equal(C.validateState(s),true);
});
test('a withdrawal from old savings is not income; a bill paid from savings consumes its existing reservation',()=>{
 const s=setup('2026-12-28');s.accounts[2].opening=100000;s.settings.savingsTarget=20000;tx(s,{type:'income',amount:100000});bill(s);
 const before=C.derive(s);C.payOccurrence(s,'rent@2026-12-28',{accountId:'saving'});
 const after=C.derive(s);assert.equal(after.savingsContributed,-20000);assert.equal(after.remainingBills,0);assert.equal(after.fixedSpent,20000);
 assert.equal(after.spendingAllowance,before.spendingAllowance);assert.equal(after.income,before.income);
 tx(s,{type:'transfer',amount:5000,accountId:'saving',toAccountId:'cash'});const next=C.derive(s);assert.equal(next.savingsContributed,-25000);assert.equal(next.income,100000);assert.equal(next.expenses,20000);
});

test('automatic carryover survives a cycle without new income',()=>{
 const s=setup('2027-02-28');s.demo=false;
 tx(s,{type:'income',date:'2026-12-28',amount:50000});
 tx(s,{date:'2026-12-28',amount:10000});
 assert.equal(C.carryoverForCycle(s,'2027-01-27'),40000);
 assert.equal(C.carryoverForCycle(s,'2027-02-27'),40000);
});

test('unbudgeted opening cash does not silently fund unpaid bills',()=>{
 const s=setup('2027-01-10');s.accounts[0].opening=128500;s.accounts[2].opening=200000;
 s.settings.savingsTarget=80000;s.budgetPeriods['2026-12-27']={carryover:28500};
 tx(s,{type:'income',date:'2026-12-27',amount:375000});
 tx(s,{type:'transfer',amount:64500,toAccountId:'saving'});
 tx(s,{fixed:true,amount:92300,categoryId:'home'});
 C.upsertBill(s,{id:'future',name:'Future',amount:33500,currency:'USD',day:20,start:'2027-01-20',mode:'manual',categoryId:'home',accountId:'cash'});
 tx(s,{amount:237700,categoryId:'home'});tx(s,{amount:74500,accountId:'saving'});
 const d=C.derive(s);
 assert.equal(d.spendableCash,109000);assert.equal(d.cycleCashRemaining,9000);
 assert.equal(d.billFundsCovered,9000);assert.equal(d.cashNeededForBills,24500);
 assert.equal(d.savingsContributed,-10000);assert.equal(d.allowanceRemaining,-114500);assert.equal(d.available,0);
});

test('cycle overview reconciles a matrix of normal, short, depleted and old-savings scenarios',()=>{
 let checked=0;
 for(const income of [180000,375000,500000])for(const target of [0,80000])for(const remainingCash of [0,9000,65000])for(const draw of [0,20000,74500]){
  const s=setup('2027-01-10'),carry=28500,paid=92300,due=33500,deposit=Math.min(64500,income+carry-paid),outside=100000;
  s.accounts[0].opening=carry+outside;s.accounts[2].opening=200000;
  s.settings.savingsTarget=target;s.budgetPeriods['2026-12-27']={carryover:carry};s.budgets={home:168000};
  tx(s,{type:'income',date:'2026-12-27',amount:income});
  if(deposit)tx(s,{type:'transfer',amount:deposit,toAccountId:'saving'});
  tx(s,{fixed:true,amount:paid,categoryId:'home'});
  C.upsertBill(s,{id:'due',name:'Due',amount:due,currency:'USD',day:20,start:'2027-01-20',mode:'manual',categoryId:'home',accountId:'cash'});
  const cashSpent=Math.max(0,income+carry-paid-deposit-remainingCash);
  if(cashSpent)tx(s,{amount:cashSpent,categoryId:'home'});
  if(draw)tx(s,{amount:draw,accountId:'saving',categoryId:'other'});
  const d=C.derive(s),funds=income+carry,net=deposit-draw,used=Math.max(target,net),spent=cashSpent+draw,actual=paid+spent,allowance=Math.max(0,funds-paid-due-used),cycleCash=funds-actual-net,cash=outside+funds-paid-deposit-cashSpent,remaining=Math.max(0,Math.min(cycleCash,cash)),covered=Math.min(due,remaining);
  const expected={totalFunds:funds,totalBills:paid+due,totalExpenseBudget:paid+due+allowance,savingsContributed:net,savingsRemaining:Math.max(0,target-net),spendingAllowance:allowance,flexibleSpent:spent,allowanceRemaining:allowance-spent,expenses:actual,cycleCashRemaining:cycleCash,cycleCashAvailable:remaining,billFundsCovered:covered,cashNeededForBills:due-covered,available:Math.max(0,Math.min(funds-actual-due-used,cash-due-Math.max(0,target-net)))};
  for(const [k,v] of Object.entries(expected))assert.equal(d[k],v,'case '+checked+': '+k);
  assert.equal(d.reserveBreakdown.reduce((n,x)=>n+x.amount,0),d.categoryReserve.reserveUsed);
  assert.equal(d.categoryReserve.allocatedSpent+d.categoryReserve.reserveUsed,spent);
  assert.equal(C.validateState(s),true);checked++;
 }
 assert.equal(checked,54);
});
test('second salary funds allocations without inventing an overspending warning or changing limits',()=>{
 const s=setup('2027-01-10');s.settings.savingsTarget=20000;s.settings.expectedIncome=200000;s.budgets={groceries:110000};s.budgetPeriods['2026-12-27']={carryover:0};
 tx(s,{date:'2026-12-27',type:'income',amount:100000});C.upsertBill(s,{id:'future',name:'Future',amount:20000,currency:'USD',day:20,start:'2027-01-20',mode:'manual',categoryId:'home',accountId:'cash'});
 let d=C.derive(s);assert.equal(d.spendingAllowance,60000);assert.equal(d.categoryReserve.overAllocated,50000);assert.equal(d.flexibleSpent,0);assert.equal(d.available,60000);
 tx(s,{type:'income',amount:50000});d=C.derive(s);assert.equal(d.income,150000);assert.equal(d.spendingAllowance,110000);assert.equal(d.categoryReserve.overAllocated,0);assert.deepEqual(s.budgets,{groceries:110000});assert.equal(d.flexibleSpent,0);
});
