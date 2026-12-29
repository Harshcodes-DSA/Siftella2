import {test,expect} from '@playwright/test'

const audit='Zone,Sales\nEast,17\nWest,40\nEast,6'
const freight='Depot,Route,Weight,Shipped\nRed Bay,Ferry,8,2025-04-01\nOak,Ferry,29,2025-04-02\nred bay,Rail,12,2025-04-03'
const cases:[string,string,number|string|null,string?][]=[
  [audit,'Total East Sales',23,'Zone = East'],
  [audit,'Total West Sales',40,'Zone = West'],
  [audit,'Total Sales',63,'All rows'],
  [audit,'Average East Sales',11.5,'Zone = East'],
  [audit,'tOtAl eAsT sALeS',23,'Zone = East'],
  [audit,'Total North Sales',null],
  [audit,'Total East and West Sales',null],
  [audit,'Total Sales excluding West',null],
  [audit,'Total Sales > 10',null],
  [audit,'Total Sales by Zone','East23|West40'],
  [freight,'Total Red Bay Weight',20,'Depot = Red Bay'],
  [freight,'Average Weight for Ferry',18.5,'Route = Ferry'],
  [freight,'Total Weight after 2025-04-01',null],
  [freight,'Total Weight before April',null],
  [freight,'Total Oak Ferry Weight',null],
  ['Origin,Destination,Cost\nLake,Hill,7\nHill,Lake,9','Total Lake Cost',null],
  ['City,Cost,Cost\nLake,7,4\nHill,9,3','Total Lake Cost',null]
]
for(const language of ['SQL','Python'])test(language+' guided scope matrix',async({page})=>{
  test.setTimeout(180000)
  const b=(name:string)=>page.getByRole('button',{name,exact:true})
  let previous=''
  for(const [csv,q,expected,scope] of cases){
    if(previous!==csv){
      await page.goto('/')
      await page.getByLabel('Message').drop({files:{name:'Synthetic.csv',mimeType:'text/csv',buffer:Buffer.from(csv)}})
      await page.getByLabel('Preview Synthetic.csv').waitFor()
      await b('Analyze').click()
      await b(language).click()
      previous=csv
    }
    await page.getByLabel('Message').fill(q)
    await b('Send').click()
    await b('Close analysis').waitFor()
    const result=page.locator('.live-results')
    const rows=await result.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.querySelectorAll('td')].slice(0,2).map(c=>c.textContent).join('')))
    const actual=rows.length===1?Number(await result.locator('tbody td').nth(1).textContent()):rows.join('|')||null
    const alert=await page.locator('.live [role=alert]').allTextContents()
    console.log('SCOPE '+JSON.stringify({language,q,expected,actual,alert}))
    expect.soft(actual,q).toEqual(expected)
    if(expected===null)expect.soft(alert.join(' '),q).toMatch(/clarify|different plan|unsupported/i)
    if(scope)expect.soft((await result.allTextContents()).join(' '),q).toContain(scope)
  }
})

for(const language of ['SQL','Python'])test(language+' guided model cannot omit a local filter',async({page})=>{
  await page.route('http://127.0.0.1:11434/api/**',route=>{
    const endpoint=route.request().url().split('/').pop()
    if(endpoint==='tags')return route.fulfill({json:{models:[{name:'test:local',size:42}]}})
    if(endpoint==='show')return route.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    const plan={steps:[{sheet:0,group:-1,metric:1,month:false,op:'sum',order:'source',limit:100}]}
    return route.fulfill({json:{message:{content:JSON.stringify(plan)}}})
  })
  await page.goto('/')
  const b=(name:string)=>page.getByRole('button',{name,exact:true})
  await b('Settings').click()
  await page.getByLabel('Connect to Ollama').check()
  await page.locator('.model-choice').filter({hasText:'test:local'}).click()
  await b('Done').click()
  await page.getByLabel('Message').drop({files:{name:'Sales.csv',mimeType:'text/csv',buffer:Buffer.from(audit)}})
  await page.getByLabel('Preview Sales.csv').waitFor()
  await b('Analyze').click()
  await b(language).click()
  await page.getByLabel('Generate custom '+language).uncheck()
  await page.getByLabel('Message').fill('Total East Sales')
  await b('Send').click()
  await b('Close analysis').waitFor()
  await expect(page.locator('.live-results tbody td').nth(1)).toHaveText('23')
  await expect(page.locator('.live-results')).toContainText('Zone = East')
})

import {localPlan,inspect} from '../src/agent/plan'
import {verifyPopulation} from '../src/agent/guidedScope'
import {defaults} from '../src/cleaning/clean'

test('scope verification rejects dropped predicates and different rows even at equal sums',()=>{
  const table={name:'Trips',columns:2,rows:[['Carrier','Distance'],['Solar','8'],['Lunar','8']]}
  const sheets=[inspect({file:'Trips.csv',table,options:defaults(table)})]
  const q='Total Solar Distance'
  const [plan]=localPlan(q,sheets)
  expect(plan.filter).toEqual({column:0,value:'Solar'})
  expect(verifyPopulation(q,sheets,plan,[0])).toEqual([0])
  expect(()=>verifyPopulation(q,sheets,plan,[1])).toThrow()
  expect(()=>verifyPopulation(q,sheets,{...plan,filter:undefined},[0,1])).toThrow()
  expect(()=>verifyPopulation(q,sheets,plan,[0,0])).toThrow()
  expect(()=>verifyPopulation('Total Distance',sheets,plan,[0])).toThrow()
})
