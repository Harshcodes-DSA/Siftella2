import {test,expect} from '@playwright/test'

// Simulate only model responses. Execute both programs in the production worker.
const fixtures=[
 ['F1',['9007199254740992','1'],'9007199254740993','18014398509481986'],
 ['F2',['100000000000000','0.01','-100000000000000'],'0.01','0.02'],
 ['F3',['0.10','0.20','-0.30'],'0','0'],
 ['ledger',['-3.145','5','-1.01'],'0.845','1.69'],
 ['carry',['9007199254740991','2','-9007199254740991'],'2','4']
] as const
for(const lang of ['SQL','Python'])for(const [id,amounts,sum,double] of fixtures){
 test(lang+' '+id+' exact guided, custom and prior',async({page})=>{
  test.setTimeout(90000)
  const b=(name:string)=>page.getByRole('button',{name,exact:true})
  let prior=false,calls=0
  const sql=lang==='SQL'
  await page.route('http://127.0.0.1:11434/api/**',r=>{
   if(r.request().url().endsWith('/tags'))return r.fulfill({json:{models:[{name:'coder',size:2}]}})
   if(r.request().url().endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
   calls++
   const pair=prior?(sql?{sql:'SELECT 2*c0 FROM prev',check:'SELECT c0+c0 FROM prev'}:
    {python:'result = [[2*prev[0][0]]]',check:'result = [[prev[0][0]+prev[0][0]]]'}):
    (sql?{sql:'SELECT SUM(c1) FROM t0',check:'SELECT TOTAL(c1) FROM t0'}:
    {python:'result = [[sum(r[1] for r in rows)]]',check:'value = 0\nfor r in rows:\n    value += r[1]\nresult = [[value]]'})
   return r.fulfill({json:{message:{content:JSON.stringify({plan:'Compute',...pair})}}})
  })
  await page.goto('/')
  await b('Settings').click()
  await page.getByLabel('Connect to Ollama').check()
  await page.locator('.model-choice').filter({hasText:'coder'}).click()
  await b('Done').click()
  await page.getByLabel('Message').drop({files:[{name:'Meter.csv',mimeType:'text/csv',buffer:Buffer.from('Site,Amount\n'+amounts.map((v,i)=>'S'+i+','+v).join('\n'))}]})
  await page.getByLabel('Preview Meter.csv').waitFor()
  await b('Analyze').click()
  await b(lang).click()
  for(const [q,want,n] of [['Using '+lang+', sum Amount',sum,0],['Sum Amount',sum,1],['Double that',double,2]] as const){
   prior=n===2
   await page.getByLabel('Message').fill(q)
   await b('Send').click()
   await b('Close analysis').waitFor()
   const cells=await page.locator('.live-results td').allTextContents()
   const status=await page.locator('.live-results small').allTextContents()
   console.log({lang,id,q,cells,status,calls})
   expect.soft(calls).toBe(n)
   expect.soft(cells[n?0:1]?.replaceAll(',','')).toBe(want)
   expect.soft(status[0]).toContain(n?'Verified':'Checked')
  }
 })
}

import {chunks,contribution,decimal,exactStats,plainToken} from '../src/agent/precision'
import {remember} from '../src/agent/context'
import {answer} from '../src/ai/answer'
import {defaults} from '../src/cleaning/clean'
import {structured,referencePopulation,matches} from '../src/agent/intent'
import {inspect} from '../src/agent/plan'

test('exact decimal boundaries, profiles, bounds and unsafe memory',()=>{
 const data=['-0.009000001',null,'+.000000001','9223372036854775807','1.009']
 const {scale,passes}=chunks(data)
 let total=0n
 for(const {lane,weight} of passes())total+=contribution(lane.reduce<number>((a,x)=>a+(x??0),0),weight)
 expect(decimal(total,scale)).toBe('9223372036854775808')
 expect(exactStats(data).sum).toBe('9223372036854775808')
 expect(plainToken('1.234567890123456789e-3')).toBe('0.001234567890123456789')
 expect(()=>chunks(['1'.repeat(121)])).toThrow('precision')
 expect(()=>contribution(2**53,1n)).toThrow()
 expect(()=>remember([],'prior',{approximate:true} as any)).toThrow()
 expect(()=>remember([],'prior',{evidence:'incomplete'} as any)).toThrow()
 const table={name:'Journal',columns:2,rows:[['Zone','Cost'],['A','$9007199254740992.01'],['B','9007199254740992.02']]}
 const source={file:'journal',table,options:defaults(table)}
 expect(answer({sources:[source],question:'Total Cost'}).findings[0].headline).toContain('18014398509481984.03')
 const sheet=inspect(source),q='Total Cost where Cost > 9007199254740992.01'
 const p=structured(q,[sheet])![0]
 const ids=sheet.rows.flatMap((r,i)=>matches(r[1],p.predicates![0])?[i]:[])
 expect(ids).toEqual([1])
 expect(referencePopulation(q,[sheet],p,ids)).toEqual([1])
})

for(const lang of ['SQL','Python'])test(lang+' exact grouped lookup and approximate arithmetic boundary',async({page})=>{
 test.setTimeout(110000)
 const b=(name:string)=>page.getByRole('button',{name,exact:true})
 const sql=lang==='SQL'
 let program={},requests:string[]=[]
 await page.route('http://127.0.0.1:11434/api/**',r=>{
   if(r.request().url().endsWith('/tags'))return r.fulfill({json:{models:[{name:'coder',size:2}]}})
   if(r.request().url().endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
   requests.push(r.request().postData()!)
   return r.fulfill({json:{message:{content:JSON.stringify({plan:'Compute',...program})}}})
 })
 await page.goto('/')
 await b('Settings').click()
 await page.getByLabel('Connect to Ollama').check()
 await page.locator('.model-choice').filter({hasText:'coder'}).click()
 await b('Done').click()
 const csv=(name:string,text:string)=>({name,mimeType:'text/csv',buffer:Buffer.from(text)})
 const ledger=csv('Charges.csv','VendorID,Fee,Units\nA,0.10,2\nB,0.20,4\nA,-0.05,1')
 await page.getByLabel('Message').drop({files:[ledger,csv('Vendors.csv','VendorID,Area\nA,Coast\nB,Hill')]})
 await page.getByLabel('Preview Vendors.csv').waitFor()
 await b('Analyze').click()
 await b(lang).click()
 async function ask(q:string,code?:string,check?:string){
  program={[sql?'sql':'python']:code,check}
  requests=[]
  await page.getByLabel('Message').fill(q)
  await b('Send').click()
  await b('Close analysis').waitFor()
  const status=await page.locator('.live-results small').allTextContents()
  const cells=await page.locator('.live-results td').allTextContents()
  console.log({lang,q,cells,status,requests:requests.length})
  expect(requests.length,await page.locator('.live').innerText()).toBe(code?1:0)
  expect(status[0]).toContain(code?'Numerical precision unverified':'Checked against cleaned rows')
  return cells
 }
 expect(await ask('Using '+lang+', total Fee by Area')).toEqual(['Coast','0.05','20.00%','Hill','0.2','80.00%'])
 expect(await ask('Sum Fee by Area',
  sql?'SELECT b.c1,SUM(a.c1) FROM t0 a JOIN t1 b ON a.c0=b.c0 GROUP BY b.c1 ORDER BY b.c1':'result = [[g,sum(a[1] for a in rows for b in tables[1] if a[0]==b[0] and b[1]==g)] for g in ["Coast","Hill"]]',
  sql?'SELECT b.c1,TOTAL(a.c1) FROM t1 b JOIN t0 a ON b.c0=a.c0 GROUP BY b.c1 ORDER BY b.c1':'result = [[g,sum([r[1] for c in tables[1] for r in tables[0] if c[1]==g and r[0]==c[0]])] for g in ["Coast","Hill"]]')).toEqual(['Coast','0.05','Hill','0.2'])
 for(const [q,op,want] of [['Sum products of Fee and Units','*','0.95'],['Sum valid ratios of Fee to Units','/','0.05']]){
  expect(await ask(q,sql?'SELECT SUM(c1'+op+'c2) FROM t0':'result = [[sum(x[1]'+op+'x[2] for x in rows)]]',
   sql?'SELECT TOTAL(c1'+op+'c2) FROM t0':'value = 0\nfor r in rows:\n    value += r[1]'+op+'r[2]\nresult = [[value]]')).toEqual([want])
 }
 expect(Number((await ask('Population variance of Fee',
  sql?'SELECT AVG(c1*c1)-AVG(c1)*AVG(c1) FROM t0':'x = [r[1] for r in rows]\nm = sum(x)/len(x)\nresult = [[sum((n-m)**2 for n in x)/len(x)]]',
  sql?'SELECT AVG((c1-m)*(c1-m)) FROM t0, (SELECT AVG(c1) AS m FROM t0)':'result = [[sum(r[1]*r[1] for r in rows)/len(rows)-(sum(r[1] for r in rows)/len(rows))**2]]'))[0])).toBeCloseTo(19/1800,4)
})

for(const lang of ['SQL','Python'])test(lang+' JSON decimal lexemes and grouped cancellation',async({page})=>{
 await page.goto('/')
 const raw='[{"Location":"A","Fee":9007199254740992.01},{"Location":"A","Fee":-9007199254740992},{"Location":"B","Fee":1.25e-7}]'
 await page.getByLabel('Message').drop({files:[{name:'Fees.json',mimeType:'application/json',buffer:Buffer.from(raw)}]})
 await page.getByLabel('Preview Fees.json').waitFor()
 await page.getByLabel('Message').fill('Using '+lang+', total Fee by Location')
 await page.getByRole('button',{name:'Send',exact:true}).click()
 await expect(page.locator('.live-results tbody tr td:nth-child(2)')).toHaveText(['0.01','0.000000125'],{timeout:12000})
 await expect(page.locator('.live-results small')).toContainText('Exact arithmetic')
})
