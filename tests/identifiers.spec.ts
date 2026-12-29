import {test,expect} from '@playwright/test'
import {clean,defaults,exportCsv} from '../src/cleaning/clean'
import {profile} from '../src/cleaning/profile'
import {inspect} from '../src/imports/schema'
import type {Table} from '../src/imports/data'

const names=['CustomerID','CustomerId','Customer_ID','customer_id','Order ID','ProductCode','SKU','AccountNumber','EmployeeID','TransactionID','Fleet-Key','WarehouseRef']
const ids=['2024-1-2','2024-01-02','000123','123','001','1','12345678901234567890','12345678901234567891','ABC-001','abc-001','1E10','','null',null,' A ','A',' A','A ','   ','$012','£23.50','23.50','X,"Y"']
test('B02 audit identifiers before and after default cleaning',()=>{
  const table={name:'Original',columns:3,rows:[['CustomerID','Zone','Sales'],['2024-1-2','East','17'],['2024-01-02','West','40'],['001','East','6']]}
  const values=profile(table,true,clean(table,defaults(table))).rows.map(r=>r[0])
  console.log('AUDIT',JSON.stringify(values))
  expect(values).toEqual(['2024-1-2','2024-01-02','001'])
})
test('identifier spelling, missing states, duplicate identity and ordinary transformations',()=>{
  for(const name of names){
    const table:Table={name:'Parcels',columns:3,rows:[[name,'Date','Amount'],...[...ids,ids[0]].map(id=>[id,'2025-1-2',' $20.00 '])]}
    const before=structuredClone(table)
    const result=clean(table,{...defaults(table),fill:true,duplicates:true})
    const data=profile(table,true,result)
    expect(data.rows.map(r=>r[0]),name).toEqual(ids)
    expect(data.rows.every(r=>r[1]==='2025-01-02'&&r[2]==='20.00')).toBe(true)
    expect(result.counts.duplicates).toBe(1)
    expect(data.columns.map(c=>c.numeric)).toEqual([false,false,true])
    expect(inspect(table,true).types[0]).toBe('Identifier')
    expect(table).toEqual(before)
  }
})

import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {utils,write} from 'xlsx'
import {exportCleaned} from '../src/cleaning/clean'
import type {Page} from '@playwright/test'

test('numeric-only keys stay text with or without an explicit key name',async()=>{
  for(const name of [...names,'Locator']){
    const table={name:'Lots',columns:2,rows:[[name,'Units'],...ids.slice(2,8).map(v=>[v,'2'])]}
    const opts=defaults(table),result=clean(table,opts)
    expect(profile(table,true,result).columns.map(c=>c.numeric)).toEqual([false,true])
    expect((await exportCsv(table,opts,result).text()).split('\r\n').slice(1)).toEqual(ids.slice(2,8).map(v=>v+',2'))
  }
})

test('formula-like identifiers use a safe, exact JSON export',async()=>{
  const table={name:'Tags',columns:2,rows:[['ProductCode','Fee'],['=A1','2'],['+XY','3'],[' @hi','4']]}
  const opts=defaults(table),result=clean(table,opts)
  expect(()=>exportCsv(table,opts,result)).toThrow(/JSON/)
  expect(JSON.parse(await exportCleaned(table,opts,result).text())).toEqual(table.rows)
})

const button=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const hash=(input:Buffer)=>createHash('sha256').update(input).digest('hex')
for(const ext of ['csv','xlsx','json']){
  test(ext+' comparison, reset, export, reimport and source integrity',async({page},info)=>{
    const values=ext==='json'?['2024-1-2','2024-01-02','12345678901234567890',' A ','',null,'null','1E10','@X']:
      ['2024-1-2','2024-01-02','12345678901234567890',' A ','','000123','abc-001','ABC-001','1E10']
    const records=values.map(TransactionID=>({TransactionID,Date:'2025-2-1',Fee:'$3'}))
    const workbook=utils.book_new()
    utils.book_append_sheet(workbook,utils.json_to_sheet(records),'Ledger')
    const input:Buffer=ext==='xlsx'?write(workbook,{type:'buffer',bookType:'xlsx'}):
      Buffer.from(ext==='json'?JSON.stringify(records).replace('"12345678901234567890"','12345678901234567890'):
        ['TransactionID,Date,Fee',...values.map(v=>'"'+v+'",2025-2-1,$3')].join('\r\n'))
    const file=info.outputPath('Ledger.'+ext)
    await writeFile(file,input)
    const check=async(name:string)=>{
      const cells=page.getByRole('table',{name}).locator('tbody tr td:first-of-type')
      await expect(cells).toHaveCount(values.length)
      expect(await cells.evaluateAll(nodes=>nodes.map(n=>n.querySelector('i')?null:n.textContent))).toEqual(values)
    }
    await page.goto('/')
    await page.getByLabel('Message').drop({files:file})
    await button(page,'Clean data').click()
    await check('Original data')
    await check('Cleaned data')
    const cleaned=page.getByRole('table',{name:'Cleaned data'})
    await page.getByLabel('Standardize dates').uncheck()
    await expect(cleaned).toContainText('2025-2-1')
    await check('Cleaned data')
    await button(page,'Reset defaults').click()
    await expect(cleaned).toContainText('2025-02-01')
    await check('Cleaned data')
    const downloading=page.waitForEvent('download')
    await button(page,'Export cleaned').click()
    const download=await downloading
    expect(download.suggestedFilename()).toMatch(ext==='json'?/\.json$/:/\.csv$/)
    const output=info.outputPath(download.suggestedFilename())
    await download.saveAs(output)
    await page.goto('/')
    await page.getByLabel('Message').drop({files:output})
    await button(page,'Clean data').click()
    await check('Original data')
    await check('Cleaned data')
    const after=await readFile(file)
    expect(after.equals(input)).toBe(true)
    console.log('INTEGRITY '+JSON.stringify({ext,bytes:input.length,before:hash(input),after:hash(after),values,export:download.suggestedFilename()}))
  })
}

test('unfamiliar header keeps colliding date keys and explicit null survives blank removal',()=>{
  const table={name:'Dock',columns:1,rows:[['Berth'],['2024-1-2'],['2024-01-02'],[null],['   ']]}
  expect(profile(table,true,clean(table,defaults(table))).rows).toEqual(table.rows.slice(1))
})

for(const numeric of [true,false])for(const lang of ['SQL','Python']){
  test(lang+(numeric?' digit-only':' mixed')+' exact cross-file key join with real engine and stubbed model',async({page:p})=>{
    const keys=numeric?ids.slice(2,8):[...ids.slice(0,10),' A ','A']
    const step=lang==='SQL'?{plan:'Total fees by region',sql:'SELECT b.c1,SUM(a.c1) FROM t0 a JOIN t1 b ON a.c0=b.c0 GROUP BY b.c1 ORDER BY b.c1',check:'SELECT b.c1,TOTAL(a.c1) FROM t1 b JOIN t0 a ON a.c0=b.c0 GROUP BY b.c1 ORDER BY b.c1'}:
      {plan:'Total fees by region',python:'result = [[g,sum(a[1] for a in rows for b in tables[1] if a[0]==b[0] and b[1]==g)] for g in ["Alpha","Beta"]]',check:'result = [[g,sum([r[1] for c in tables[1] for r in tables[0] if c[1]==g and c[0]==r[0]])] for g in ["Alpha","Beta"]]'}
    await p.route('http://127.0.0.1:11434/api/**',r=>{
      if(r.request().url().endsWith('/tags'))return r.fulfill({json:{models:[{name:'coder',size:1}]}})
      if(r.request().url().endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
      return r.fulfill({json:{message:{content:JSON.stringify(step)}}})
    })
    await p.goto('/')
    await button(p,'Settings').click()
    await p.getByLabel('Connect to Ollama').check()
    await p.locator('.model-choice').filter({hasText:'coder'}).click()
    await button(p,'Done').click()
    await p.getByLabel('Message').drop({files:[
      {name:'Fees.csv',mimeType:'text/csv',buffer:Buffer.from(['AccountNumber,Fee',...keys.map((v,i)=>v+','+(i+1))].join('\n'))},
      {name:'Regions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(keys.map((AccountNumber,i)=>({AccountNumber,Region:i%2?'Beta':'Alpha'})).reverse()))}
    ]})
    await p.getByLabel('Preview Regions.json').waitFor()
    await button(p,'Analyze').click()
    await button(p,lang).click()
    await p.getByLabel('Message').fill('Total Fee by Region')
    await button(p,'Send').click()
    await button(p,'Close analysis').waitFor()
    await expect(p.locator('.live-results tbody tr')).toHaveText(numeric?['Alpha9','Beta12']:['Alpha36','Beta42'])
    console.log('JOIN '+JSON.stringify({lang,keys,rows:await p.locator('.live-results tbody tr').allTextContents()}))
  })
}
