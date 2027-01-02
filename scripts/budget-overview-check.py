"""Verify the revised Budget view in isolated mobile demo storage."""
import os, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
url=os.environ.get('FINANCE_TEST_URL','http://127.0.0.1:4204/finance102/')
out=Path(os.environ.get('BUDGET_SCREENSHOT_DIR','/tmp'))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 pg=b.new_page(viewport={'width':430,'height':932},device_scale_factor=2,is_mobile=True,has_touch=True)
 errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.goto(url)
 pg.get_by_role('button',name='Settings',exact=True).click()
 pg.locator('details[data-detail="settings:demo"] > summary').click()
 pg.get_by_role('button',name='Explore demo',exact=True).click()
 pg.locator('#nav [data-route="budget"]').click()
 expect(pg.locator('.budget-hero .large-amount')).to_have_text('$934')
 expect(pg.locator('[data-plan-form]')).to_have_count(0)
 pg.locator('[data-edit-plan]').click()
 expect(pg.locator('[name=savingsTarget]')).to_have_value('650')
 pg.locator('[name=savingsTarget]').fill('700')
 expect(pg.locator('[data-plan-preview-amount]')).to_have_text('$1,106')
 pg.locator('[data-plan-form] [name=scope]').select_option('once')
 pg.get_by_role('button',name='Save plan',exact=True).click()
 expect(pg.locator('.budget-hero .large-amount')).to_have_text('$884')
 expect(pg.locator('[data-plan-form]')).to_have_count(0)
 pg.locator('[data-edit-plan]').click()
 pg.locator('[name=savingsTarget]').fill('650')
 pg.get_by_role('button',name='Save plan',exact=True).click()
 expect(pg.locator('.budget-hero .large-amount')).to_have_text('$934')
 pg.locator('[data-budget-prev]').click()
 expect(pg.get_by_text('Past payday cycle',exact=True)).to_be_visible()
 pg.locator('[data-budget-next]').click()
 expect(pg.get_by_text('Current payday cycle',exact=True)).to_be_visible()
 # Replace only the isolated test browser demo with the exact agreed scenario.
 async_setup="""async () => {
 const C=await import('./core.js');const s=C.createState();s.demo=true;s.settings.demoDate='2027-01-10';s.settings.savingsTarget=80000;
 s.accounts=[{id:'bank',name:'Bank USD',currency:'USD',opening:28500,kind:'checking'},{id:'saving',name:'Savings USD',currency:'USD',opening:200000,kind:'savings'}];
 s.budgetPeriods={'2026-12-27':{carryover:28500}};
 s.budgets={fuel:21000,groceries:50000,home:97000};
 const tx=(x)=>C.addTransaction(s,{date:'2027-01-10',type:'expense',accountId:'bank',currency:'USD',categoryId:'groceries',...x});
 tx({type:'income',date:'2026-12-27',amount:375000});tx({type:'transfer',amount:64500,toAccountId:'saving'});
 tx({fixed:true,amount:92300,categoryId:'home'});
 for(const [id,name,amount,day,amountType] of [['fixed','Fixed',18700,15,'fixed'],['variable','Variable',14800,18,'variable']]) C.upsertBill(s,{id,name,amount,currency:'USD',day,start:'2027-01-'+day,mode:'manual',categoryId:'home',accountId:'bank',amountType});
 // 1,135 allocated spend, 89 reserve usage across two overages and gifts.
 tx({amount:26400,categoryId:'fuel'});tx({amount:52300,categoryId:'groceries'});tx({amount:42500,categoryId:'home'});tx({amount:1200,categoryId:'other'});
 const d=C.derive(s);const k='personal-finance.v1.demo';const wrapper=JSON.parse(localStorage.getItem(k));wrapper.state=s;localStorage.setItem(k,JSON.stringify(wrapper));return {available:d.available,allowance:d.spendingAllowance,spent:d.flexibleSpent,reserve:d.categoryReserve,savings:d.savingsContributed};
 }"""
 data=pg.evaluate(async_setup);print(data)
 assert data['available']==75300 and data['spent']==122400 and data['reserve']['reserveUsed']==8900,data
 pg.reload();pg.locator('#nav [data-route="budget"]').click()
 expect(pg.locator('.budget-hero .large-amount')).to_have_text('$753')
 expect(pg.locator('.budget-ring b')).to_have_text('38%')
 expect(pg.locator('.budget-reserve-details')).to_be_hidden()
 pg.locator('[data-reserve-toggle]').click();expect(pg.locator('.budget-reserve-details')).to_be_visible()
 expect(pg.locator('.budget-reserve-row')).to_have_count(3)
 pg.locator('[data-reserve-toggle]').click();expect(pg.locator('.budget-reserve-details')).to_be_hidden()
 pg.screenshot(path=str(out/'budget-normal-actual.png'))
 # Spend remaining allowance, then this month's savings, then $100 of old savings.
 result=pg.evaluate("""async()=>{const C=await import('./core.js'),k='personal-finance.v1.demo',wrapper=JSON.parse(localStorage.getItem(k)),s=wrapper.state;
 const tx=(x)=>C.addTransaction(s,{date:'2027-01-10',type:'expense',currency:'USD',categoryId:'home',...x});
 tx({accountId:'bank',amount:75300});tx({accountId:'saving',amount:64500});tx({accountId:'saving',amount:10000});
 const d=C.derive(s);localStorage.setItem(k,JSON.stringify(wrapper));return {available:d.available,savings:d.savingsContributed,savingsRemaining:d.savingsRemaining,remaining:d.allowanceRemaining,deficit:d.deficit};}""")
 print(result);assert result==dict(available=0,savings=-10000,savingsRemaining=90000,remaining=-74500,deficit=74500),result
 pg.reload();pg.locator('#nav [data-route="budget"]').click()
 expect(pg.locator('.budget-hero .large-amount')).to_have_text('$0')
 expect(pg.get_by_text(re.compile(r'[-−]\$100 net saved'))).to_be_visible()
 expect(pg.get_by_text('$900 to save',exact=True)).to_be_visible()
 expect(pg.get_by_text('$745 over',exact=True).first).to_be_visible()
 pg.screenshot(path=str(out/'budget-depleted-actual.png'))
 assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 print('Budget edit, cycle navigation, expanded reserve, reconciled data and negative savings all verified.')
 b.close()
