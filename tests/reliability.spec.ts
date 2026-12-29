import {test,expect} from '@playwright/test'
const csv='OrderID,Region,Status,Order Date,Sales\n01,East,Delivered,2025-02-01,1200\n02,East,Delivered,2025-05-05,2800\n03,East,Cancelled,2025-04-01,400\n04,East,Delivered,2024-10-01,600\n05,East,Delivered,invalid,300\n06,East,Pending,,300\n07,West,Delivered,2025-03-01,3800'
const sum=(rows:string[][])=>rows.reduce((n,r)=>n+Number(r[4]),0)
test('synthetic control totals',()=>{
 const rows=csv.split('\n').slice(1).map(s=>s.split(','))
 const east=rows.filter(r=>r[1]==='East')
 expect([sum(rows),sum(east),east.length,sum(east.filter(r=>r[2]==='Delivered'&&r[3].startsWith('2025-')))]).toEqual([9400,5600,6,4000])
})
for(const lang of ['SQL','Python']){
 test(lang+' explicit routing and fresh scope',async({page:p})=>{
  test.setTimeout(90000)
  await p.goto('/')
  await p.getByLabel('Message').drop({files:[{name:'ledger.csv',mimeType:'text/csv',buffer:Buffer.from(csv)}]})
  await p.getByLabel('Preview ledger.csv').waitFor()
  async function ask(q:string,expected:string[]){
   await p.getByLabel('Message').fill(q)
   await p.getByLabel('Send',{exact:true}).click()
   await expect(p.locator('.live-results tbody tr td:nth-child(2)')).toHaveText(expected,{timeout:8000})
   await expect(p.locator('.live-panel details')).toContainText('Running '+lang)
  }
  await ask('Using '+lang+', total East Sales for delivered orders in 2025',['4,000'])
  await ask('Total East Sales',['5,600'])
  await ask('Average instead',['933.33333'])
  await ask('East order count',['6'])
  await ask('Total Sales and average Sales where Region = East',['5,600','933.33333'])
  await ask('Top 1 regions by total Sales',['5,600'])
  await ask('Total Sales where Order Date >= 2025-01-01 and Order Date < 2025-03-01',['1,200'])
  await ask('Count rows where Sales > 9000',['0'])
 })
}

import {route,continuation,structured,contract} from '../src/agent/intent'
import {checkReference} from '../src/agent/reference'
import {inspect} from '../src/agent/plan'
import {defaults} from '../src/cleaning/clean'
import {pythonPair,pythonSchema,sqlSchema,independentCheck} from '../src/agent/custom'
import {correction} from '../src/agent/verification'

test('routing separates explanations, ambiguous engines and new turns',()=>{
 expect(route('Show me the Python code to total Costs','SQL').education).toBe(true)
 expect(route('Explain SQL aggregation','Python').education).toBe(true)
 expect(route('Compute volume in SQL','Python').engine).toBe('SQL')
 expect(route('Use Python to calculate total volume','SQL').engine).toBe('Python')
 expect(route('Use SQL and Python','Python').conflict).toBe(true)
 expect(continuation('Show all coastal revenue')).toBe(false)
 expect(continuation('Double that result')).toBe(true)
 expect(continuation('Average instead')).toBe(true)
})
test('static references and duplicate checks fail before running programs',()=>{
 expect(()=>sqlSchema('SELECT a.c0 FROM t0 a JOIN t1 b ON a.c0=b.c0',1,0,false)).toThrow()
 expect(()=>sqlSchema('SELECT c0 FROM prev',1,0,false)).toThrow()
 expect(()=>pythonSchema('result=[x[1] for x in tables[1]]',[2],[],undefined)).toThrow()
 expect(()=>pythonSchema('result=[x[2] for x in rows]',[2],[],undefined)).toThrow()
 expect(()=>pythonSchema('result=rows[0][2]',[2],[],undefined)).toThrow()
 expect(()=>pythonPair('result = sum(float(r[2]) for r in rows)','result = [sum(float(r[2]) for r in rows)]')).toThrow()
 expect(()=>independentCheck('SELECT SUM(c0) FROM t0','SELECT SUM(v) FROM (SELECT SUM(c0) AS v FROM t0)')).toThrow()
 expect(correction(Error('Unsupported date function.'),false)).toContain('strftime')
})
test('unfamiliar fixture, nullable metrics, invalid dates, grouping, ranking and equal-but-wrong answers',()=>{
 const table={name:'Telemetry',columns:3,rows:[['Station','Flux','Logged'],['A','2','2024-02-29'],['B','8','2024-02-30'],['C',null,'2024-01-01'],['A','3',null]]}
 const sheets=[inspect({file:'Readings.csv',table,options:defaults(table)})]
 const verify=(q:string,output:(string|number|null)[][])=>{
   const steps=structured(q,sheets)!
   contract('SQL',sheets,steps)
   checkReference(q,sheets,steps,output)
 }
 verify('Average Flux',[[13/3]])
 verify('Total Flux in 2024',[[2]])
 verify('Top 1 stations by total Flux where Flux > 0',[['B',8]])
 expect(()=>verify('Total Flux in 2024',[[10]])).toThrow()
 expect(()=>verify('Top 1 stations by total Flux where Flux > 0',[['A',5]])).toThrow()
 expect(()=>verify('Total Flux and average Flux',[[13]])).toThrow()
 expect(()=>verify('Total Flux where Station = Unknown',[[13]])).toThrow()
 expect(()=>verify('Total Flux where Logged >= 2024-02-30',[[8]])).toThrow()
 expect(structured('Give me a forecast',sheets)).toBeUndefined()
 expect(()=>contract('Python',sheets,[])).toThrow()
})

for(const lang of ['SQL','Python'])test(lang+' custom schema recovery and standalone prompt isolation',async({page:p})=>{
 test.setTimeout(75000)
 const prompts:string[]=[]
 const b=(name:string)=>p.getByRole('button',{name,exact:true})
 await p.route('http://127.0.0.1:11434/api/**',r=>{
   const url=r.request().url()
   if(url.endsWith('/tags'))return r.fulfill({json:{models:[{name:'coder',size:1}]}})
   if(url.endsWith('/show'))return r.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
   prompts.push(r.request().postData()!)
   const t=prompts.length===1?1:0
   const filter=prompts.length<=2?'Closed':'West'
   const i=filter==='Closed'?0:2
   const exp='x[1] for x in tables['+t+'] if x['+i+']=='+"'"+filter+"'"
   const from=" FROM t"+t+" WHERE c"+i+"='"+filter+"'"
   const program=lang==='SQL'?{sql:'SELECT SUM(c1)'+from,check:'SELECT TOTAL(c1)'+from}:
     {python:'result=[[sum('+exp+')]]',check:'result=[[sum(['+exp+'])]]'}
   return r.fulfill({json:{message:{content:JSON.stringify({plan:'Aggregate',...program})}}})
 })
 await p.goto('/')
 await b('Settings').click()
 await p.getByLabel('Connect to Ollama').check()
 await p.locator('.model-choice').filter({hasText:'coder'}).click()
 await b('Done').click()
 await p.getByLabel('Message').drop({files:[{name:'Gauges.csv',mimeType:'text/csv',buffer:Buffer.from('State,Usage,Basin\nClosed,8,West\nOpen,6,West\nClosed,7,North')}]})
 await p.getByLabel('Preview Gauges.csv').waitFor()
 await b('Analyze').click()
 await b(lang).click()
 for(const [q,value] of [['Sum Usage for Closed only','15'],['Sum Usage for West only','14']]){
   await p.getByLabel('Message').fill(q)
   await b('Send').click()
   await b('Close analysis').waitFor()
   await expect(p.locator('.live-results td')).toHaveText(value)
   await expect(p.locator('.live-results small')).toContainText('Checked against cleaned data')
 }
 expect(prompts).toHaveLength(3)
 expect(prompts[1]).toContain('Invalid schema reference')
 expect(prompts[2]).not.toContain('Closed')
 expect(prompts[2]).not.toContain('Previous requests')
 if(lang==='Python')expect(prompts[0]).not.toContain('Table t0')
})

test('non-executable model check prompts a targeted repair',async()=>{
 const {readQuery}=await import('../src/agent/custom')
 const prose='The result should be one row.'
 expect(()=>readQuery(prose)).toThrow()
 try{readQuery(prose)}catch(e){
   const feedback=correction(e,false)
   expect(feedback).toContain('Both sql and check')
   expect(feedback).not.toContain(prose)
 }
})

test('blocked file operations give a safe in-memory repair instruction',()=>{
 const source="import csv\nresult = csv.reader(open('private-marker.csv'))"
 expect(()=>pythonSchema(source,[3],[])).toThrow()
 try{pythonSchema(source,[3],[])}catch(error){
   const feedback=correction(error,false)
   expect(feedback).toContain('in-memory rows')
   expect(feedback).toContain('executable Python')
   expect(feedback).not.toContain('private-marker')
 }
})
