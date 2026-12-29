import {test,expect} from '@playwright/test'
import {verifyRows,independentCheck} from '../src/agent/custom'
import {sourceCheck,correction} from '../src/agent/verification'
import {describeColumns} from '../src/cleaning/profile'

test('rejects empty widths, large integer errors and aliases masquerading as checks',()=>{
  expect(()=>verifyRows([[]],[[]])).toThrow()
  expect(()=>verifyRows([[1000000001]],[[1000000000]])).toThrow()
  expect(()=>verifyRows([[0.1+0.2]],[[0.3]])).not.toThrow()
  expect(()=>independentCheck('SELECT MAX(c0) AS X FROM t0','SELECT MAX(c0) FROM t0')).toThrow()
  expect(correction(Error('IndexError: PRIVATE'),false)).not.toContain('PRIVATE')
})
test('source checks only cover complete unambiguous requests',()=>{
  const rows=[['208'],['287'],['340']]
  const columns=describeColumns({name:'Orders',columns:1,rows,keys:['Orders']},false,rows)
  const sheet={columns,rows,name:'Orders'}
  const q='What is the sum of the two largest Orders values?'
  expect(sourceCheck(q,[sheet],[[627]])).toBe(true)
  expect(()=>sourceCheck(q,[sheet],[[835]])).toThrow('cleaned data')
  expect(sourceCheck('Total Orders for May',[sheet],[[1]])).toBe(false)
  expect(sourceCheck(q,[sheet,sheet],[[1]])).toBe(false)
})

for(const lang of ['SQL','Python']){
  test(lang+' retries invalid JSON and matching wrong calculations within a shared budget',async({page})=>{
    const calls:string[]=[]
    await page.route('http://127.0.0.1:11434/api/**',route=>{
      const endpoint=route.request().url().split('/').pop()
      if(endpoint==='tags')return route.fulfill({json:{models:[{name:'local:coder',size:5}]}})
      if(endpoint==='show')return route.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
      calls.push(route.request().postData()!)
      const i=calls.length===2?2:1
      const program=lang==='SQL'?{sql:'SELECT SUM(c'+i+') FROM t0',check:'SELECT TOTAL(c'+i+') FROM t0'}:
        {python:'result = [[sum(r['+i+'] for r in rows)]]',check:'result = [[sum([r['+i+'] for r in rows])]]'}
      return route.fulfill({json:{message:{content:calls.length===1?'{':JSON.stringify({plan:'Total',...program})}}})
    })
    await page.goto('/')
    const b=(name:string)=>page.getByRole('button',{name,exact:true})
    await b('Settings').click()
    await page.getByLabel('Connect to Ollama').check()
    await page.locator('.model-choice').filter({hasText:'local:coder'}).click()
    await b('Done').click()
    await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
    await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
    await b('Analyze').click()
    await b(lang).click()
    await page.getByLabel('Message').fill('What is the total Sales?')
    await b('Send').click()
    await expect(page.locator('.live-results')).toContainText('320,000',{timeout:15000})
    expect(calls).toHaveLength(3)
    expect(calls[2]).toContain('Verification failed against cleaned data')
    expect(calls.join('')).not.toContain('June')
  })
}

import {groupedReference,verifyGroups} from '../src/agent/verification'
import {relationships} from '../src/agent/relationships'
function source(keys:string[],rows:string[][]){
  const name=keys.join('-')
  return {name,rows,columns:describeColumns({name,columns:keys.length,keys,rows},false,rows)}
}
test('cross-file checks preserve ID text, reject dropped or repeated groups and handle reversed file order',()=>{
  const sheets=[source(['CustomerID','Region'],[['001','East'],['1','West']]),source(['CustomerId','Sales'],[['001','4'],['1','10'],['001','8']])]
  const ref=groupedReference('Average Sales by Region?',sheets,relationships(sheets))!
  verifyGroups([['West',10],['East',6]],ref)
  expect(()=>verifyGroups([['East',6]],ref)).toThrow()
  expect(()=>verifyGroups([['East',6],['East',6]],ref)).toThrow()
  expect(groupedReference('Total Sales by Region for February',sheets,relationships(sheets))).toBeUndefined()
})
test('reject ambiguous lookup rows and missing matches before analysis',()=>{
  for(const id of ['1','3']){
    const sheets=[source(['CustomerID','Region'],[['1','East'],[id,'West']]),source(['CustomerId','Sales'],[['1','4'],['2','10']])]
    expect(()=>groupedReference('Total Sales by Region',sheets,relationships(sheets))).toThrow('Cannot safely')
  }
})

import {checkFollowup} from '../src/agent/verification'
test('scalar follow-up checks use the prior answer and respect scope',()=>{
  expect(checkFollowup('Double that result.',[[25159]],[[50318]])).toBe(true)
  expect(()=>checkFollowup('Double that result.',[[25159]],[[25159]])).toThrow('Follow-up')
  expect(checkFollowup('Halve it',[[3]],[[1.5]])).toBe(true)
  expect(checkFollowup('Triple the previous total',[[4]],[[12]])).toBe(true)
  expect(checkFollowup('Double that result for West',[[4]],[[8]])).toBe(false)
  expect(checkFollowup('Double it',undefined,[[8]])).toBe(false)
  expect(checkFollowup('Double it',[[1],[2]],[[8]])).toBe(false)
})

import {requireBothTables} from '../src/agent/verification'
test('explicit two-file join cannot pass with a single source',()=>{
  expect(()=>requireBothTables("result = [sum(r[2] - r[3] for r in rows if r[4] == 'Paid' and r[1] == 'Gold')]","Python")).toThrow('both')
  expect(()=>requireBothTables("SELECT SUM(c2) FROM t0 WHERE c4='t1'",'SQL')).toThrow('both')
  requireBothTables('SELECT * FROM t0 JOIN t1 ON t0.c1=t1.c0','SQL')
  requireBothTables('result = [[a[2]] for a in rows for b in tables[1] if a[1]==b[0]]','Python')
})
