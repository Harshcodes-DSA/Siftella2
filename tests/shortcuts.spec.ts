import {test,expect} from '@playwright/test'

test('local shortcuts work directly on uploaded data offline',async({page,context})=>{
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await page.evaluate(()=>document.fonts.ready)
  await context.setOffline(true)
  await page.getByLabel('Message').fill('My draft')
  await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
  await page.getByText('Clean data',{exact:true}).waitFor()
  for(const action of ['Compare trends','Summarize data','Build a chart']){
    await page.getByRole('button',{name:action,exact:true}).click()
    const dialog=page.getByRole('dialog')
    await expect(dialog).not.toContainText('Analysis request')
    if(action==='Compare trends'){
      await expect(dialog).toContainText('Change 30,000')
      await expect(dialog.getByRole('row').filter({hasText:'March'})).toContainText('-5,000')
    }else if(action==='Summarize data'){
      await expect(dialog).toContainText('6 rows · 5 columns')
      await expect(dialog.getByRole('row').filter({hasText:'Sales'})).toContainText('320,000')
    }else{
      await expect(dialog.getByRole('img',{name:'Bar chart'})).toBeVisible()
      await dialog.getByLabel('Measure').selectOption({label:'Sum of Expenses'})
      await expect(dialog.getByRole('row').filter({hasText:'January'})).toContainText('30,000')
      await dialog.getByText('Line',{exact:true}).click()
      await expect(dialog.getByRole('img',{name:'Line chart'})).toBeVisible()
    }
    await page.screenshot({path:'test-results/'+action.split(' ')[0]+'.png'})
    await page.setViewportSize({width:390,height:844})
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    await page.getByLabel('Close').click()
    await expect(page.getByLabel('Message')).toHaveValue('My draft')
    await page.setViewportSize({width:1280,height:720})
  }
})
