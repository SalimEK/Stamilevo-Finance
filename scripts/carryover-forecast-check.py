"""Test carryover transfer, savings target, and forecast-only income through phone UI."""
import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 pg=b.new_page(viewport={'width':430,'height':932},device_scale_factor=1,is_mobile=True,has_touch=True)
 pg.on('dialog',lambda d:d.accept());errors=[];pg.on('pageerror',lambda error:errors.append(str(error)))
 pg.goto(os.environ.get('FINANCE_TEST_URL','http://127.0.0.1:4173/'))
 pg.get_by_role('button',name='Settings',exact=True).click()
 pg.locator('details[data-detail="settings:demo"] > summary').click()
 pg.get_by_role('button',name='Explore demo',exact=True).click()
 pg.locator('#nav [data-route="budget"]').click();pg.locator('[data-edit-plan]').click()
 plan=pg.locator('[data-plan-form]')
 expect(plan.locator('[name=carryover]')).to_have_value('0')
 expect(plan.locator('[data-plan-preview-amount]')).to_have_text('$1,156')
 for name in ('expectedIncome','buffer','flexibleSpendingLimit'):
  assert plan.locator('[name='+name+']').count()==0
 assert pg.get_by_text('Advanced plan settings',exact=True).count()==0
 plan.locator('[name=carryover]').fill('100')
 expect(plan.locator('[data-plan-preview-amount]')).to_have_text('$1,256')
 plan.get_by_role('button',name='Save plan',exact=True).click();pg.locator('[data-edit-plan]').click()
 expect(plan.locator('[name=carryover]')).to_have_value('100')
 pg.get_by_role('button',name='Move carryover to savings →',exact=True).click()
 expect(pg.locator('[name=amount]')).to_have_value('100')
 expect(pg.locator('[name=toAccountId]')).to_have_value('savings')
 expect(pg.get_by_text('Move carryover to savings.',exact=False)).to_be_visible()
 pg.locator('[name=amount]').fill('40')
 pg.locator('.pf-calc-save').click()
 pg.locator('#nav [data-route="budget"]').click();pg.locator('[data-edit-plan]').click()
 expect(plan.locator('[name=carryover]')).to_have_value('60')
 expect(plan.locator('[name=savingsTarget]')).to_have_value('650')
 expect(plan.locator('[data-plan-preview-amount]')).to_have_text('$1,216')
 state=pg.evaluate("JSON.parse(localStorage.getItem('personal-finance.v1.demo')).state")
 assert state['transactions'][-1]['carryoverSavings'] is True
 assert state['transactions'][-1]['savingsContribution'] is False
 assert state['transactions'][-1]['amount']==4000
 plan.get_by_role('button',name='Save plan',exact=True).click();pg.locator('[data-edit-plan]').click()
 expect(plan.locator('[name=carryover]')).to_have_value('60') # not subtracted twice
 pg.locator('[data-plan-form]').locator('..').evaluate('e=>e.scrollIntoView({block:"center"})')
 pg.wait_for_timeout(2000);pg.locator('[data-plan-form]').locator('..').screenshot(path='/tmp/finance101-final-plan.png')
 pg.locator('#nav [data-route="more"]').click()
 pg.get_by_text('Cash-flow forecast',exact=True).click()
 expect(pg.locator('[data-forecast-income-estimate]')).to_have_value('3200')
 pg.locator('[data-forecast-income-estimate]').fill('3500')
 pg.get_by_role('button',name='Recalculate forecast',exact=True).click()
 expect(pg.locator('[data-forecast-income-estimate]')).to_have_value('3500')
 assert pg.evaluate("JSON.parse(localStorage.getItem('personal-finance.v1.demo')).state.settings.expectedIncome")==320000
 pg.get_by_role('button',name='Save as forecast default',exact=True).click()
 assert pg.evaluate("JSON.parse(localStorage.getItem('personal-finance.v1.demo')).state.settings.expectedIncome")==350000
 pg.locator('#nav [data-route="budget"]').click();pg.locator('[data-edit-plan]').click()
 expect(plan.locator('[data-plan-preview-amount]')).to_have_text('$1,216')
 assert not errors,errors
 print('Carryover savings transfer, non-duplication, forecast scenario/default, and simplified plan passed.')
 b.close()
