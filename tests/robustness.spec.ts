import {test,expect} from '@playwright/test'
import {pythonSchema,pythonPair,independentCheck,sqlSchema} from '../src/agent/custom'
import {inspect} from '../src/agent/plan'
import {defaults} from '../src/cleaning/clean'
import {assess} from '../src/agent/semantic'
import {correction} from '../src/agent/verification'

const table={name:'Readings',columns:3,rows:[['Station','Flux','Loss'],['A','2','3'],['B','6','2'],['A','2',null],['C','10','0']]}
const sheets=[inspect({file:'Input',table,options:defaults(table)})]
test('schema preflight and retry guidance reject unresolved positions and bound parameters',()=>{
 expect.soft(()=>pythonSchema('result = tables[0][0][-1]',[3],[])).toThrow()
 expect.soft(()=>pythonSchema('result = rows[0][offset]',[3],[])).toThrow()
 expect.soft(()=>sqlSchema('SELECT sum(c1) FROM t0 WHERE c1 > ?',1,0,false)).toThrow()
 expect.soft(()=>sqlSchema('WITH t0 AS (SELECT 1 AS c1) SELECT c1 FROM t0',1,0,false)).toThrow()
 expect.soft(correction(Error('Python input too large. secret'),false)).toContain('Reduce')
 expect(correction(Error('ZeroDivisionError: secret'),false)).not.toContain('secret')
})
test('superficial variants cannot serve as independent programs',()=>{
 expect.soft(()=>independentCheck('SELECT SUM(c1) FROM t0','SELECT SUM(t0.c1) total FROM t0')).toThrow()
 expect.soft(()=>pythonPair('result=sum(a[1] for a in rows)','result=[[sum(b[1] for b in rows)]] # check')).toThrow()
 expect.soft(()=>pythonPair('result=sum(a[1] for a in rows)','result=sum([x[1] for x in rows])')).toThrow()
 expect(()=>pythonPair("result=['a b']","result=['ab']")).not.toThrow()
})
test('independent references reject wrong statistics, wrong grouping and hidden duplicates',()=>{
 const program={sql:'SELECT SUM(c1) FROM t0',python:'',check:'SELECT TOTAL(c1) FROM t0',final:true,single:true}
 const check=(q:string,rows:(number|string)[][])=>assess(q,sheets,[],program,rows,undefined,[],true)
 for(const [q,n] of [['Median Flux',4],['Count distinct Station',3],['Population variance of Flux',11],['Average Loss',5/3]] as const){
   expect.soft(()=>check(q,[[20]])).toThrow()
   expect(check(q,[[n]])).toBe('incomplete')
 }
 expect.soft(()=>check('Total Flux by Station having total Flux > 5',[['A',4]])).toThrow()
 expect(check('Total Flux by Station having total Flux > 5',[['B',6],['C',10]])).toBe('incomplete')
})

// Only the model endpoint is simulated. The UI, worker, SQLite, MicroPython,
// corrections, source checks and execution records are the production paths.
for(const lang of ['SQL','Python'])test(lang+' advanced worker, independent results and targeted recovery',async({page})=>{
 test.setTimeout(105000)
 const sql=lang==='SQL',field=sql?'sql':'python'
 const calls:string[]=[]
 const pair=(source:string,check:string)=>({plan:'Compute', [field]:source,check})
 let pending:ReturnType<typeof pair>[]=[]
 await page.route('http://127.0.0.1:11434/api/**',handler=>{
   const path=handler.request().url()
   if(path.endsWith('/tags'))return handler.fulfill({json:{models:[{name:'coder',size:1}]}})
   if(path.endsWith('/show'))return handler.fulfill({json:{model_info:{'general.architecture':'qwen2'}}})
   calls.push(handler.request().postData()!)
   return handler.fulfill({json:{message:{content:JSON.stringify(pending.length>1?pending.shift():pending[0])}}})
 })
 const b=(name:string)=>page.getByRole('button',{name,exact:true})
 await page.goto('/')
 await b('Settings').click()
 await page.getByLabel('Connect to Ollama').check()
 await page.locator('.model-choice').filter({hasText:'coder'}).click()
 await b('Done').click()
 await page.getByLabel('Message').drop({files:[{name:'Readings.csv',mimeType:'text/csv',buffer:Buffer.from('Station,Flux,Loss,Logged\nA,2,3,2024-01-01\nB,6,2,2024-03-01\nA,2,,2024-04-01\nC,10,0,2023-12-31')}]})
 await page.getByLabel('Preview Readings.csv').waitFor()
 await b('Analyze').click()
 await b(lang).click()
 async function run(question:string,expected:string[],...programs:ReturnType<typeof pair>[]){
   calls.length=0
   pending=programs.slice()
   await page.getByLabel('Message').fill(question)
   await b('Send').click()
   await b('Close analysis').waitFor()
   const actual=await page.locator('.live-results tbody tr').allTextContents()
   const status=await page.locator('.live-results small').allTextContents()
   console.log(JSON.stringify({lang,question,expected,actual,status,calls:calls.length}))
   expect(actual,await page.locator('.live').innerText()).toEqual(expected)
   expect(status[0]).toContain(lang+' ·')
   expect(calls).toHaveLength(programs.length)
   return status[0]
 }
 const bad=sql?pair('SELECT SUM("c99") FROM t0','SELECT TOTAL("c99") FROM t0'):
   pair('result = [[sum(x[1]/x[2] for x in rows if x[2] is not None)]]','result = [[sum(x[1] for x in rows)]]')
 const valid=sql?pair('SELECT SUM(c1) FROM t0','SELECT TOTAL(c1) FROM t0'):
   pair('result = [[sum(x[1] for x in rows)]]','result = [[sum([y[1] for y in rows])]]')
 expect(await run('Sum Flux',['20'],bad,valid)).toContain('Verified ·')
 expect(calls[1]).toContain(sql?'Invalid SQL identifiers':'zero denominators')
 const stat=sql?pair('SELECT AVG(c1*c1)-AVG(c1)*AVG(c1) FROM t0','SELECT AVG((c1-m)*(c1-m)) FROM t0, (SELECT AVG(c1) AS m FROM t0)'):
   pair('x = [r[1] for r in rows]\nm = sum(x)/len(x)\nresult = [[sum((n-m)**2 for n in x)/len(x)]]','result = [[sum(r[1]*r[1] for r in rows)/len(rows)-(sum(r[1] for r in rows)/len(rows))**2]]')
 expect(await run('Population variance of Flux',['11'],valid,stat)).toContain('Semantic verification incomplete')
 expect(calls[1]).toContain('Verification failed against cleaned data')
 const ranked=sql?pair(`WITH totals AS (SELECT c0, SUM(c1) AS amt FROM t0 WHERE strftime('%Y',c3)='2024' AND c1>=2 GROUP BY c0 HAVING SUM(c1)>3) SELECT c0,amt,ROW_NUMBER() OVER (ORDER BY amt DESC,c0) FROM totals ORDER BY amt DESC,c0`,
 `SELECT a.c0,a.amt,1+(SELECT COUNT(*) FROM (SELECT TOTAL(c1) AS v FROM t0 WHERE c3>='2024-01-01' AND c3<'2025-01-01' AND c1>=2 GROUP BY c0) WHERE v>a.amt) FROM (SELECT c0,TOTAL(c1) AS amt FROM t0 WHERE c3>='2024-01-01' AND c3<'2025-01-01' AND c1>=2 GROUP BY c0) a WHERE a.amt>3 ORDER BY a.amt DESC,a.c0`):
 pair(`keys = sorted([k for k in ["A","B","C"]])
sums = sorted([[-sum(r[1] for r in rows if r[0]==k and r[3][:4]=="2024" and r[1]>=2),k] for k in keys])
result = [[v[1],-v[0],i+1] for i,v in enumerate(sums) if v[0]<-3]`,
 `groups = []
for k in ["A","B","C"]:
    n = 0
    for r in rows:
        if r[0]==k and r[3]>="2024-01-01" and r[3]<"2025-01-01" and r[1]>=2:
            n += r[1]
    if n>3:
        groups += [[-n,k]]
result = [[v[1],-v[0],1+sum(1 for x in groups if x<v)] for v in sorted(groups)]`)
 expect(await run('Rank stations with total Flux above 3 in 2024 using Flux >= 2',['B61','A42'],ranked)).toContain('Semantic verification incomplete')
 const top=sql?pair('SELECT c1 FROM t0 ORDER BY c1 DESC LIMIT 2','SELECT c1 FROM (SELECT c1, ROW_NUMBER() OVER (ORDER BY c1 DESC) AS rn FROM t0) WHERE rn <= 2 ORDER BY rn'):
 pair('result = [[x] for x in sorted([r[1] for r in rows], reverse=True)[:2]]','result = [[n] for n in sorted([v[1] for v in rows])[-2:][::-1]]')
 expect(await run('Top 2 Flux values',['10','6'],top)).toContain('Verified ·')
 const ratio=sql?pair('SELECT SUM(c1/NULLIF(c2,0)) FROM t0','SELECT TOTAL(c1/c2) FROM t0 WHERE c2 IS NOT NULL AND c2<>0'):
 pair('result = [[sum(r[1]/r[2] for r in rows if r[2])]]','total = 0\nfor r in rows:\n    if r[2] is not None and r[2]!=0:\n        total += r[1]/r[2]\nresult = [[total]]')
 await run('Sum valid ratios of Flux to Loss',['3.66667'],ratio)
})

import {structured} from '../src/agent/intent'
test('ambiguous ranking, mixed input and a disguised filtered repeat fail closed',()=>{
 expect(()=>structured('Top 2 stations by total Flux and average Loss',sheets)).toThrow('clarify')
 expect(()=>independentCheck('SELECT SUM(c1) FROM t0 WHERE c1>2','SELECT SUM(t0.c1) AS x FROM t0 WHERE t0.c1 > 2')).toThrow()
 const raw={name:'Flow',columns:1,rows:[['Rate'],['6'],['invalid'],['4']]}
 const mixed=inspect({file:'Rates',table:raw,options:defaults(raw)})
 const pair={sql:'SELECT SUM(c0) FROM t0',python:'',check:'SELECT TOTAL(c0) FROM t0',single:true,final:true}
 expect(()=>assess('Sum Rate',[mixed],[],pair,[[10]],undefined,[],true)).toThrow('mixed numeric')
})
for(const lang of ['SQL','Python'])test(lang+' fractional predicate preserves membership and rejects wrong rank with equal values',()=>{
 const sql=lang==='SQL'
 const expr='r[1] for r in rows if r[1]>2.5'
 const program={single:true,final:true,sql:sql?'SELECT SUM(c1) FROM t0 WHERE c1>2.5':'',python:sql?'':'result=[[sum('+expr+')]]',
   check:sql?'SELECT TOTAL(c1) FROM t0 WHERE c1>2.5':'subtotal = 0\nfor r in rows:\n    if r[1]>2.5:\n        subtotal += r[1]\nresult = [[subtotal]]'}
 expect(assess('Sum Flux where Flux > 2.5',sheets,[],program,[[16]],undefined,[],true)).toBe('source')
 const wrong={...program,sql:sql?'SELECT c1 FROM t0 ORDER BY c1 DESC LIMIT 3':'',python:sql?'':'result = [[x] for x in sorted([r[1] for r in rows], reverse=True)[:3]]'}
 expect(()=>assess('Top 4 Flux values',sheets,[],wrong,[[10],[6],[2],[2]],undefined,[],true)).toThrow('Verification failed')
})
