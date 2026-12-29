import {expect,test} from '@playwright/test'
import {assess} from '../src/agent/semantic'
import {describeColumns} from '../src/cleaning/profile'

const rows=[['A','8','2'],['B','2','8']]
const sheets=[{name:'Run',rows,columns:describeColumns({name:'Run',keys:['Site','Load','Mass'],columns:3,rows},false,rows)}]
for(const language of ['SQL','Python']){
  test(language+' binds independent calculations to the requested column',()=>{
    const sql=language==='SQL'?'SELECT SUM(t0.c1) AS total FROM t0':''
    const python=sql?'':'result = [[sum(r[1] for r in rows)]]'
    const check=sql?'SELECT TOTAL(t0.c1) FROM t0':'amount = 0\nfor r in rows:\n    amount += r[1]\nresult = [[amount]]'
    const verify=(candidate:string,n=10)=>assess('Sum Load',sheets,[],{sql,python,check:candidate,single:true,final:true},[[n]],undefined,[],true)
    expect(verify(check)).toBe('source')
    expect(()=>verify(check.replace(sql?'c1':'[1]',sql?'c2':'[2]'))).toThrow('Verification failed')
    expect(()=>verify(check,11)).toThrow('Verification failed')
    expect(verify(sql?'SELECT TOTAL(t1.c1) FROM t0':check+'\nresult = [[10]]')).toBe('incomplete')
  })
}

test('workspace views show scoped KPIs, chronological activity and executed code',async({page})=>{
  test.setTimeout(60000)
  const b=(name:string)=>page.getByRole('button',{name,exact:true})
  await page.goto('/')
  await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
  await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
  await b('Analyze').click()
  await page.getByLabel('Message').fill('Total Sales by Month')
  await b('Send').click()
  await b('Close analysis').waitFor()
  await expect(b('Results')).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.run-kpis dd')).toHaveText(['320,000','70,000','40,000'])
  await expect(page.locator('.result-table th')).toHaveText(['Month','Total Sales','Share of total'])
  await expect(page.locator('.run-insight')).toContainText('June')
  for(const name of ['Results','Code','Activity','Overview']){
    await page.setViewportSize({width:1440,height:1060})
    await b(name).click()
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
    await page.waitForTimeout(350)
    await page.screenshot({path:'test-results/workspace-'+name+'.png'})
    if(name==='Code')await expect(page.locator('.editor-source')).toContainText('SUM(amount)')
    if(name==='Activity'){
      const events=page.locator('.run-timeline li')
      await expect(events.first()).toContainText('Reading')
      await expect(events.last()).toContainText('Analysis complete')
      await page.locator('.live-log summary').click()
      await expect(page.locator('.live-log p').last()).toContainText('ms')
    }
    if(name==='Overview')await expect(page.locator('.run-overview')).toContainText('70,000')
    await page.setViewportSize({width:390,height:844})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
  }
  await page.getByLabel('Message').fill('Top 3 months by total Sales')
  await b('Send').click()
  await expect(page.locator('.run-kpis dd')).toHaveText(['70,000','55,000'],{timeout:12000})
})
