import {test,expect} from '@playwright/test'
import {independentCheck,isolatePython,readQuery} from '../src/agent/custom'
test('rejects host access, attributes and SQL side effects',()=>{
  for(const code of ['import js','open("file")','rows.__class__','exec("pass")','f"{rows}"','from js import fetch','globals()'])expect(()=>isolatePython(code)).toThrow()
  for(const sql of ['ATTACH x','SELECT 1;DELETE FROM t0','SELECT load_extension(1)','PRAGMA database_list','WITH x AS (SELECT 1) DELETE FROM t0'])expect(()=>readQuery(sql)).toThrow()
})
test('custom question uses model code and retries on disagreement',async({page})=>{
  const requests:string[]=[]
  await page.route('http://127.0.0.1:11434/api/**',route=>{
    const endpoint=route.request().url().split('/').pop()
    if(endpoint==='tags')return route.fulfill({json:{models:[{name:'local:coder',size:5}]}})
    if(endpoint==='show')return route.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    requests.push(route.request().postData()!)
    const program={plan:'Calculate monthly profit above the threshold',
      sql:'SELECT c0 AS Month,c1 '+(requests.length===1?'+':'-')+' c2 AS Profit FROM t0 WHERE c1 >= 60000 ORDER BY c1 DESC',
      python:'result = [[r[1], r[1] '+(requests.length===1?'+':'-')+' r[2]] for r in rows]',
      check:'SELECT c0,c1 + (-c2) FROM t0 WHERE 60000 <= c1 ORDER BY c1 DESC'}
    return route.fulfill({json:{message:{content:JSON.stringify(program)}}})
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
  await page.getByLabel('Message').fill('Profit in months with sales >= 60000, highest sales first')
  await b('Send').click()
  await expect(page.locator('.live-results')).toContainText('30,000',{timeout:15000})
  await expect(page.locator('.live-results')).toContainText('Profit')
  await expect(page.locator('.live-results tr')).toHaveCount(3)
  expect(requests).toHaveLength(2)
  expect(requests[1]).toContain('Verification failed')
  expect(requests.join('')).not.toContain('June')
  await b('Code').click()
  await expect(page.locator('.live-code')).toContainText('c1 - c2')
})

test('accepts a verified one-number Python vector',async({page})=>{
  await page.route('http://127.0.0.1:11434/api/**',route=>{
    const endpoint=route.request().url().split('/').pop()
    if(endpoint==='tags')return route.fulfill({json:{models:[{name:'local:coder',size:5}]}})
    if(endpoint==='show')return route.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    return route.fulfill({json:{message:{content:JSON.stringify({
      plan:'Calculate the sales range',
      python:'result = [max([r[1] for r in rows]) - min([r[1] for r in rows])]',
      check:'result = [[sorted(r[1] for r in rows)[-1] - sorted(r[1] for r in rows)[0]]]'
    })}}})
  })
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await button('Settings').click()
  await page.getByLabel('Connect to Ollama').check()
  await page.locator('.model-choice').filter({hasText:'local:coder'}).click()
  await button('Done').click()
  await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
  await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
  await button('Analyze').click()
  await button('Python').click()
  await page.getByLabel('Message').fill('Sales range')
  await button('Send').click()
  await expect(page.locator('.live-results')).toContainText('30,000',{timeout:15000})
  await button('Code').click()
  await expect(page.locator('.live-code')).toContainText('verify.py')
  await expect(page.locator('.live-code')).not.toContainText('analysis.sql')
})

test('rejects scalar aggregate before LIMIT and duplicate verification queries',()=>{
  expect(()=>readQuery('SELECT SUM(c3) FROM t0 ORDER BY c3 DESC LIMIT 2')).toThrow('subquery')
  const raw=readQuery('SELECT c3 FROM t0 ORDER BY c3 DESC LIMIT 2')
  const check=readQuery('SELECT SUM(c3) FROM (SELECT c3 FROM t0 ORDER BY c3 DESC LIMIT 2)')
  expect(()=>independentCheck(raw,check)).not.toThrow()
  expect(()=>independentCheck(raw,raw.toLowerCase())).toThrow('repeats')
})
test('repairs a scalar loop observed with the offline coder before verification',async({page})=>{
  await page.route('http://127.0.0.1:11434/api/**',route=>{
    const endpoint=route.request().url().split('/').pop()
    if(endpoint==='tags')return route.fulfill({json:{models:[{name:'local:coder',size:5}]}})
    if(endpoint==='show')return route.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
    return route.fulfill({json:{message:{content:JSON.stringify({
      plan:'Calculate the sales range',
      python:'result = [[max(r[1]) - min(r[1]) for r in rows]]',
      check:'result = [[sorted(r[1] for r in rows)[-1] - sorted(r[1] for r in rows)[0]]]'
    })}}})
  })
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await button('Settings').click()
  await page.getByLabel('Connect to Ollama').check()
  await page.locator('.model-choice').filter({hasText:'local:coder'}).click()
  await button('Done').click()
  await page.getByLabel('Message').drop({files:'tests/fixtures/Monthly_Sales.csv'})
  await page.getByLabel('Preview Monthly_Sales.csv').waitFor()
  await button('Analyze').click()
  await button('Python').click()
  await page.getByLabel('Message').fill('Sales range')
  await button('Send').click()
  await expect(page.locator('.live-results')).toContainText('30,000',{timeout:15000})
  await button('Code').click()
  await expect(page.locator('.live-code')).toContainText('verify.py')
  await expect(page.locator('.live-code')).not.toContainText('analysis.sql')
})

