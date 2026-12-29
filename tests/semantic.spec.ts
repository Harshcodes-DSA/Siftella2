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
for(const lang of ['SQL','Python']){
 const sql=lang==='SQL'
 const wrong={plan:'East sales',...sql?{sql:'SELECT SUM(c1) FROM t0',check:'SELECT TOTAL(c1) FROM t0'}:{python:'result = [[sum(r[1] for r in rows)]]',check:'result = [[sum([r[1] for r in rows])]]'}}
 test(lang+' B03 omitted filter exhausts budget',async({page})=>{
   const ask=await setup(page,lang)
   const result=await ask('Sum Sales for East only',wrong)
   expect(result.rows).toEqual([])
   expect(result.calls).toHaveLength(3)
   expect(result.text).toContain('Verification failed')
 })
}

const lots='Bay,Load,Depth,Date\nPier,12,3,2025-01-01\nHill,18,7,2025-01-04\nPier,6,8,2025-01-03'
for(const lang of ['SQL','Python']){
 const sql=lang==='SQL'
 const pair=(a:string,b:string)=>({plan:'Compute',...sql?{sql:a}:{python:a},check:b})
 function aggregate(where='',condition='',op='sum',t=0){
   const clause=where?' WHERE '+where:''
   const expr='r[1] for r in '+(t?'tables['+t+']':'rows')+(condition?' if '+condition:'')
   return sql?pair('SELECT '+op+'(c1) FROM t'+t+clause,'SELECT '+(op==='sum'?'TOTAL':op.toUpperCase())+'(c1)'+(op==='sum'?'':' + 0')+' FROM t'+t+clause):
     pair('result = [['+op+'('+expr+')]]','result = [['+op+'(['+expr+'])]]')
 }
 const all=aggregate(),east=aggregate("c0='East'","r[0]=='East'")
 const rejected=(r:{rows:string[],text:string,calls:string[]})=>{
   expect(r.calls).toHaveLength(3)
   expect(r.rows).toEqual([])
   expect(r.text).toContain('Verification failed')
   expect(r.text).not.toContain('Verified ·')
 }
 test(lang+' correct filter and automatic repair',async({page})=>{
   const ask=await setup(page,lang)
   for(const programs of [[east],[all,east]]){
     const r=await ask('Sum Sales for East only',...programs)
     expect(r.calls).toHaveLength(programs.length)
     expect(r.rows).toEqual(['23'])
     expect(r.text).toContain('Verified · Checked against cleaned data')
     if(programs.length>1)expect(r.calls[1]).toContain('Verification failed against cleaned data')
   }
 })
 test(lang+' rejects equal-sum wrong rows, wrong metric, wrong aggregation and limit',async({page})=>{
   test.setTimeout(65000)
   const ask=await setup(page,lang,[lots])
   rejected(await ask('Sum Load for Pier only',aggregate("c0='Hill'","r[0]=='Hill'")))
   rejected(await ask('Sum Load',sql?pair('SELECT SUM(c2) FROM t0','SELECT TOTAL(c2) FROM t0'):pair('result=[[sum(r[2] for r in rows)]]','result=[[sum([r[2] for r in rows])]]')))
   rejected(await ask('Sum Load',aggregate('','','max')))
   rejected(await ask('Top 2 Load values',aggregate('','','max')))
 })
 test(lang+' wrong source table despite equal output',async({page})=>{
   const ask=await setup(page,lang,[lots,'Tag,Size\na,36'])
   rejected(await ask('Sum Load',aggregate('','','sum',1)))
 })
 test(lang+' multiple, numeric and date predicates',async({page})=>{
   test.setTimeout(45000)
   const ask=await setup(page,lang,[lots])
   for(const [term,where,py,expected] of [
     ['Depth > 4','c2>4','r[2]>4','24'],
     ['Date >= 2025-01-04',"c3>='2025-01-04'","r[3]>='2025-01-04'",'18'],
     ['Bay = Pier and Depth > 4',"c0='Pier' AND c2>4","r[0]=='Pier' and r[2]>4",'6']
   ]){
     const r=await ask('Sum Load where '+term,all,aggregate(where,py))
     expect(r.rows).toEqual([expected])
     expect(r.calls).toHaveLength(2)
     expect(r.text).toContain('Verified · Checked against cleaned data')
   }
 })
 test(lang+' incomplete intent and follow-up isolation',async({page})=>{
   test.setTimeout(60000)
   const ask=await setup(page,lang,[lots])
   expect((await ask('Sum Load',all)).text).toContain('Verified ·')
   const complex=sql?pair('SELECT SUM(c1*c2) FROM t0','SELECT TOTAL(c2*c1) FROM t0'):
     pair('result = [[sum(r[1]*r[2] for r in rows)]]','result = [[sum([r[2]*r[1] for r in rows])]]')
   for(const [question,code,value] of [['Give me the important total',all,'36'],['Compute risk-adjusted throughput',all,'36'],['Sum the products of Load and Depth',complex,'210']] as const){
     const r=await ask(question,code)
     expect(r.rows).toEqual([value])
     expect(r.text).toContain('Semantic verification incomplete')
     expect(r.text).not.toContain('Verified ·')
     expect(r.text).toContain('Execution successful')
     expect(r.text).toContain('Calculations agree')
   }
   const next=await ask('Double that',all)
   expect(next.calls[0]).not.toContain('previous verified result')
   expect(next.calls[0]).not.toContain('Sum the products')
   expect(next.text).not.toContain('Verified ·')
 })
 test(lang+' incorrect grouping and incorrect intermediate cannot verify a chain',async({page})=>{
   test.setTimeout(45000)
   const ask=await setup(page,lang,[lots])
   rejected(await ask('Total Load by Bay',all))
   const r=await ask('Sum Load by Bay, then calculate the range',{steps:[all,all]},all)
   rejected(r)
   expect(r.calls[1]).toContain('Repair only step 0')
 })
 for(const [reason,data] of [['duplicate','K1,A\nK1,B\nK2,A'],['missing','K1,A\nK3,B']]){
   test(lang+' rejects '+reason+' join keys',async({page})=>{
     const ask=await setup(page,lang,['ParcelID,Weight\nK1,7\nK2,9','ParcelID,Route\n'+data])
     const r=await ask('Sum Weight by Route',all)
     expect(r.calls).toHaveLength(0)
     expect(r.text).toContain('Cannot safely')
     expect(r.rows).toEqual([])
   })
 }
}

for(const lang of ['SQL','Python']){
 test(lang+' inflated cross join and wrong grouping rejected on source data',async({page})=>{
   const ask=await setup(page,lang,['ParcelID,Weight\nK1,7\nK2,9','ParcelID,Route\nK1,A\nK2,B'])
   const code=lang==='SQL'?{sql:'SELECT b.c1,SUM(a.c1) FROM t0 a CROSS JOIN t1 b GROUP BY b.c1 ORDER BY b.c1',check:'SELECT b.c1,TOTAL(a.c1) FROM t1 b CROSS JOIN t0 a GROUP BY b.c1 ORDER BY b.c1'}:
     {python:'result = [[b[1],sum(r[1] for r in rows)] for b in tables[1]]',check:'result = [[c[1],sum([a[1] for a in tables[0]])] for c in tables[1]]'}
   const r=await ask('Sum Weight by Route',{plan:'Route totals',...code})
   expect(r.calls).toHaveLength(3)
   expect(r.calls[1]).toContain('Grouped verification failed')
   expect(r.rows).toEqual([])
 })
}

test('Python earlier customer request with region labels cannot seed verified follow-ups',async({page})=>{
  const ask=await setup(page,'Python',['OrderID,Customer_ID,Sales\nO1,C1,100\nO2,C2,90\nO3,C1,50\nO4,C3,20','CustomerID,Region\nC1,North\nC2,South\nC3,South'])
  const steps=[
    {plan:'Sum sales by customer',python:'result = [[b[1],sum(a[2] for a in rows if a[1]==b[0])] for b in tables[1]]',check:'result = [[c[1],sum([r[2] for r in tables[0] if r[1]==c[0]])] for c in tables[1]]'},
    {plan:'Calculate totals',python:'result = [[sum(r[1] for r in steps[0])]]',check:'result = [[sum([x[1] for x in steps[0]])]]'}
  ]
  const r=await ask('Sum Sales by customer, then calculate the total',{steps})
  expect(r.rows).toEqual(['North150','South90','South20','260'])
  expect(r.text).not.toContain('Verified ·')
  await expect(page.locator('.live-results small')).toHaveText([/Semantic verification incomplete/,/Semantic verification incomplete/])
})
