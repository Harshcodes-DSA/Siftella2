import {test,expect,type Page} from '@playwright/test'
const audit='Zone,Sales\nEast,17\nWest,40\nEast,6'
const b=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
async function setup(p:Page,lang:string,inputs=[audit]){
  const calls:string[]=[]
  let replies:unknown[]=[]
  await p.route('http://127.0.0.1:11434/api/**',r=>{
    if(r.request().url().endsWith('/tags'))return r.fulfill({json:{models:[{name:'coder',size:1}]}})
    if(r.request().url().endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    calls.push(r.request().postData()!)
    return r.fulfill({json:{message:{content:JSON.stringify(replies.length>1?replies.shift():replies[0])}}})
  })
  await p.goto('/')
  await b(p,'Settings').click()
  await p.getByLabel('Connect to Ollama').check()
  await p.locator('.model-choice').filter({hasText:'coder'}).click()
  await b(p,'Done').click()
  await p.getByLabel('Message').drop({files:inputs.map((csv,i)=>({name:'Batch'+i+'.csv',buffer:Buffer.from(csv),mimeType:'text/csv'}))})
  await p.getByLabel('Preview Batch'+(inputs.length-1)+'.csv').waitFor()
  await b(p,'Analyze').click()
  await b(p,lang).click()
  return async(q:string,...programs:unknown[])=>{
    calls.length=0
    replies=programs
    await p.getByLabel('Message').fill(q)
    await b(p,'Send').click()
    await b(p,'Close analysis').waitFor({timeout:20000})
    const text=await p.locator('.live').innerText()
    const rows=await p.locator('.live-results tbody tr').allTextContents()
    console.log('CASE '+JSON.stringify({lang,q,calls:calls.length,rows,status:await p.locator('.live [role=status]').innerText(),cards:await p.locator('.live-results small').allTextContents(),verified:text.includes('Verified ·')}))
    return {text,rows,calls:[...calls]}
  }
}
import {pythonPair} from '../src/agent/custom'
import {continuation} from '../src/agent/intent'
const explicit='Multiply the previous verified total result by 2. Use the previous analysis result, not the original dataset. Return a single numerical value.'
test('scalar routing and superficial metrics',()=>{
 expect.soft(continuation(explicit)).toBe(true)
 expect(()=>pythonPair('result = [[sum(r[1] for r in rows), len(rows)]]','a = sum(x[1] for x in rows)\nb = len(rows)\nresult = [[a,b]]')).toThrow()
})
for(const lang of ['SQL','Python']){
 const sql=lang==='SQL'
 const pair=(a:string,check:string)=>({plan:'Compute',[sql?'sql':'python']:a,check})
 const sum=sql?pair('SELECT SUM(c1) AS total_amount FROM t0','SELECT (AVG(c1) * COUNT(c1)) AS total_amount FROM t0'):
 pair('result = [[sum(r[1] for r in rows)]]','value = 0\nfor r in rows:\n    value += r[1]\nresult = [[value]]')
 const twice=sql?pair('SELECT prev.c0 * 2 AS doubled FROM prev','SELECT c0+c0 FROM prev'):pair('result = [[prev[0][0] * 2]]','result = [[prev[0][0]+prev[0][0]]]')
 const wrong=sql?pair('SELECT c1*2 FROM t0','SELECT c1+c1 FROM t0'):pair('result = [[r[1]*2] for r in rows]','result = [[r[1]+r[1]] for r in rows]')
 test(lang+' live sum and scalar recovery',async({page})=>{
  test.setTimeout(80000)
  const ask=await setup(page,lang,['Site,Amount\nA,9007199254740992\nB,1'])
  for(const q of ['Double that',explicit]){
   expect((await ask('Sum Amount',sum)).rows).toEqual(['9007199254740993'])
   const r=await ask(q,wrong,twice)
   expect(r.rows).toEqual(['18014398509481986'])
   expect(r.text).toContain('Checked against previous result')
   expect(r.calls).toHaveLength(2)
   await b(page,'Activity').click()
   await page.getByText('Local diagnostics',{exact:false}).first().click()
   await expect(page.locator('.diagnostics')).toContainText(sql?'SELECT c1*2':'r[1]*2')
  }
 })
 test(lang+' independent metrics, ambiguous reference and changed data',async({page})=>{
  test.setTimeout(80000)
  const ask=await setup(page,lang,['Region,Sales\nEast,1200\nEast,2800\nEast,400\nEast,600\nEast,300\nEast,300\nWest,3800'])
  const metrics=sql?pair("SELECT SUM(c1),COUNT(*),AVG(c1) FROM t0 WHERE c0='East'","SELECT TOTAL(c1),COUNT(1),TOTAL(c1)/COUNT(*) FROM t0 WHERE c0='East'"):
   pair("xs = [r[1] for r in rows if r[0]=='East']\nresult = [[sum(xs),len(xs),sum(xs)/len(xs)]]","s = 0\nn = 0\nfor r in rows:\n    if r[0]=='East':\n        s += r[1]\n        n += 1\nresult = [[s,n,s/n]]")
  const r=await ask('Total Sales and count rows and average Sales where Region = East',metrics)
  expect(r.rows).toEqual(['5,6006933.33333'])
  expect(r.text).toContain('Total Sales')
  expect(r.text).toContain('Row count')
  expect(r.text).toContain('Average Sales')
  expect(r.text).toContain('rounded')
  expect((await ask('Double that',wrong)).rows).toEqual([])
  await b(page,'Close analysis').click()
  await page.getByLabel('Message').drop({files:[{name:'Other.csv',mimeType:'text/csv',buffer:Buffer.from('A,B\nx,3')}]})
  await page.getByLabel('Preview Other.csv').waitFor()
  expect((await ask(explicit,wrong)).rows).toEqual([])
 })
}

import {multiplier,structured} from '../src/agent/intent'
import {inspect} from '../src/agent/plan'
import {defaults} from '../src/cleaning/clean'
import {priorFactor} from '../src/agent/semantic'
import {metricChecks} from '../src/agent/reference'
test('fronted filter, independent exact metric and shape rejection',()=>{
 const table={name:'Transactions',columns:3,rows:[['OrderID','Region','Sales'],['X','East','14'],['Y','West','30'],['Z','East','4']]}
 const sheets=[inspect({file:'records',table,options:defaults(table)})]
 const steps=structured('For East region, calculate total sales, number of orders, and average sales',sheets)!
 expect(metricChecks(steps,sheets,[[18,2,9]])).toHaveLength(3)
 for(const wrong of [[[18,2]],[[18],[2],[9]],[[18,3,9]],[[19,2,9]],[[18,2,8]]])
   expect(()=>metricChecks(steps,sheets,wrong)).toThrow()
 expect(multiplier('Multiply the last result by 7')).toBe(7)
 expect(multiplier('Double that for West')).toBeUndefined()
 expect(multiplier('Multiply the previous result by 2.5')).toBeUndefined()
 for(const sql of [true,false]){
   const program={single:true,final:true,sql:sql?'SELECT 2*c0 FROM prev':'',python:sql?'':'result = [[2*prev[0][0]]]',check:sql?'SELECT c0+c0 FROM prev':'result = [[prev[0][0]+prev[0][0]]]'}
   expect(priorFactor(explicit,program)).toBe(2)
   expect(priorFactor(explicit,{...program,check:sql?'SELECT c0,c0 FROM prev':'result = [[prev[0][0]],[prev[0][0]]]'})).toBeUndefined()
 }
})

test('SQL duplicate precision recovery and exact memory',async({page})=>{
 test.setTimeout(120000)
 const ask=await setup(page,'SQL',['Site,Amount\nA,9007199254740992\nB,1'])
 const sql='SELECT SUM(c1) AS total_amount FROM t0;'
 for(const check of [sql,'SELECT SUM(c1) AS different FROM t0;','SELECT AVG(c1)*COUNT(c1) FROM t0','SELECT TOTAL(c1) FROM t0']){
   const r=await ask('Sum Amount',{plan:'Total',sql,check})
   expect(r.rows,r.text).toEqual(['9007199254740993'])
   expect(r.text).toContain('Verified · Checked against cleaned data')
   expect(r.calls).toHaveLength(1)
   if(check.includes('SUM(')){
     await b(page,'Activity').click()
     await expect(page.locator('.run-timeline')).toContainText('Duplicate SQL')
     await page.locator('.diagnostics summary').click()
     await expect(page.locator('.diagnostics')).toContainText(check)
   }
   const next=await ask('Double that',{plan:'Scale',sql:'SELECT 2*c0 FROM prev',check:'SELECT c0+c0 FROM prev'})
   expect(next.rows).toEqual(['18014398509481986'])
   expect(next.text).toContain('Verified · Checked against previous result')
 }
})

test('SQL rejects wrong fields, filters and agreeing wrong totals before memory reuse',async({page})=>{
 test.setTimeout(100000)
 const ask=await setup(page,'SQL',['Site,Amount,Cost\nA,9007199254740992,7\nB,1,8'])
 const sum='SELECT SUM(c1) FROM t0'
 for(const [sql,check] of [[sum,'SELECT TOTAL(c2) FROM t0'],[sum,"SELECT TOTAL(c1) FROM t0 WHERE c0='B'"],['SELECT SUM(c1)+100 FROM t0','SELECT TOTAL(c1)+100 FROM t0']]){
   const r=await ask('Sum Amount',{plan:'Total',sql,check})
   expect(r.rows).toEqual([])
   expect(r.text).not.toContain('Verified ·')
 }
 const missing=await ask('Double that',{plan:'Scale',sql:'SELECT 2*c0 FROM prev',check:'SELECT c0+c0 FROM prev'})
 expect(missing.rows).toEqual([])
 expect(missing.text).toContain('No verified scalar')
})
